const LOOK_SENSITIVITY = 0.0028;
const KEY_LOOK_SPEED = 1.45;
const WHEEL_SENSITIVITY = 0.0025;
const WHEEL_DECAY = 6;
const WHEEL_EPSILON = 1e-4;
const TOUCH_SPEED_MIN = 0.3;
const TOUCH_SPEED_MAX = 1;
const TOUCH_SPEED_DEFAULT = 0.65;

const BOUND_CODES = new Set([
  'KeyW',
  'KeyS',
  'ArrowUp',
  'ArrowDown',
  'KeyA',
  'KeyD',
  'ArrowLeft',
  'ArrowRight',
  'KeyR',
  'KeyF',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
]);

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

const IGNORED_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON']);

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isIgnoredKeyTarget(target) {
  if (!target || typeof target !== 'object') return false;
  return IGNORED_TAGS.has(target.tagName) || Boolean(target.isContentEditable);
}

export class FlightInput {
  #el;
  #doc;
  #win;
  #prevTouchAction;
  #enabled = true;
  #disposed = false;

  #keys = new Set();
  #pointers = new Map();

  #lookYaw = 0;
  #lookPitch = 0;
  #wheelImpulse = 0;

  #pinchBaseDist = 0;
  #pinchBaseSpeed = TOUCH_SPEED_DEFAULT;
  #touchSpeed = TOUCH_SPEED_DEFAULT;

  #hadInput = false;

  constructor(domElement) {
    if (!domElement) {
      throw new TypeError('FlightInput requires a domElement');
    }

    this.#el = domElement;
    this.#doc = domElement.ownerDocument || document;
    this.#win = this.#doc.defaultView || window;

    this.#prevTouchAction = this.#el.style.touchAction;
    this.#el.style.touchAction = 'none';

    this.#win.addEventListener('keydown', this.#onKeyDown);
    this.#win.addEventListener('keyup', this.#onKeyUp);
    this.#win.addEventListener('blur', this.#onBlur);
    this.#doc.addEventListener('visibilitychange', this.#onVisibilityChange);
    this.#doc.addEventListener('focusin', this.#onFocusIn);

    this.#el.addEventListener('pointerdown', this.#onPointerDown);
    this.#el.addEventListener('pointermove', this.#onPointerMove);
    this.#el.addEventListener('pointerup', this.#onPointerUp);
    this.#el.addEventListener('pointercancel', this.#onPointerCancel);
    this.#el.addEventListener('lostpointercapture', this.#onLostPointerCapture);
    this.#el.addEventListener('wheel', this.#onWheel, { passive: false });
  }

  get enabled() {
    return this.#enabled;
  }

  set enabled(value) {
    const next = Boolean(value);
    this.#enabled = next;
    if (!next) {
      this.#clearState();
    }
  }

  sample(dt = 0) {
    if (!this.#enabled || this.#disposed) {
      return {
        move: { x: 0, y: 0, z: 0 },
        look: { yaw: 0, pitch: 0 },
        roll: 0,
        boost: false,
        active: false,
      };
    }

    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;

    const x =
      (this.#keys.has('KeyD') ? 1 : 0) -
      (this.#keys.has('KeyA') ? 1 : 0);
    const y =
      (this.#keys.has('KeyR') ? 1 : 0) -
      (this.#keys.has('KeyF') ? 1 : 0);
    const keyZ =
      (this.#keys.has('KeyW') ? 1 : 0) -
      (this.#keys.has('KeyS') ? 1 : 0);

    const touchZ = this.#getTouchPointers().length >= 2 ? this.#touchSpeed : 0;
    const z = clamp(keyZ + touchZ + this.#wheelImpulse, -1, 1);

    const roll =
      (this.#keys.has('KeyE') ? 1 : 0) -
      (this.#keys.has('KeyQ') ? 1 : 0);
    const boost = this.#hasAnyKey('ShiftLeft', 'ShiftRight');

    const keyYaw =
      ((this.#keys.has('ArrowLeft') ? 1 : 0) - (this.#keys.has('ArrowRight') ? 1 : 0)) *
      KEY_LOOK_SPEED *
      safeDt;
    const keyPitch =
      ((this.#keys.has('ArrowUp') ? 1 : 0) - (this.#keys.has('ArrowDown') ? 1 : 0)) *
      KEY_LOOK_SPEED *
      safeDt;

    const yaw = this.#lookYaw + keyYaw;
    const pitch = this.#lookPitch + keyPitch;
    this.#lookYaw = 0;
    this.#lookPitch = 0;

    const now = performance.now();
    let pointerActive = this.#getTouchPointers().length >= 2;
    if (!pointerActive) {
      for (const pointer of this.#pointers.values()) {
        if (pointer.moved || (pointer.pointerType === 'touch' && now - pointer.startTime >= 220)) {
          pointerActive = true;
          break;
        }
      }
    }

    const active =
      this.#hadInput ||
      this.#keys.size > 0 ||
      pointerActive ||
      this.#wheelImpulse !== 0 ||
      yaw !== 0 ||
      pitch !== 0;

    this.#hadInput = false;

    if (this.#wheelImpulse !== 0 && safeDt > 0) {
      this.#wheelImpulse *= Math.exp(-WHEEL_DECAY * safeDt);
      if (Math.abs(this.#wheelImpulse) < WHEEL_EPSILON) {
        this.#wheelImpulse = 0;
      }
    }

    return {
      move: { x, y, z },
      look: { yaw, pitch },
      roll,
      boost,
      active,
    };
  }

  clear() {
    this.#clearState();
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#enabled = false;
    this.#clearState();

    this.#win.removeEventListener('keydown', this.#onKeyDown);
    this.#win.removeEventListener('keyup', this.#onKeyUp);
    this.#win.removeEventListener('blur', this.#onBlur);
    this.#doc.removeEventListener('visibilitychange', this.#onVisibilityChange);
    this.#doc.removeEventListener('focusin', this.#onFocusIn);

    this.#el.removeEventListener('pointerdown', this.#onPointerDown);
    this.#el.removeEventListener('pointermove', this.#onPointerMove);
    this.#el.removeEventListener('pointerup', this.#onPointerUp);
    this.#el.removeEventListener('pointercancel', this.#onPointerCancel);
    this.#el.removeEventListener('lostpointercapture', this.#onLostPointerCapture);
    this.#el.removeEventListener('wheel', this.#onWheel);

    this.#el.style.touchAction = this.#prevTouchAction;
  }

  #hasAnyKey(a, b) {
    return this.#keys.has(a) || this.#keys.has(b);
  }

  #getTouchPointers() {
    const touches = [];
    for (const pointer of this.#pointers.values()) {
      if (pointer.pointerType === 'touch') {
        touches.push(pointer);
      }
    }
    return touches;
  }

  #resetPinch() {
    this.#pinchBaseDist = 0;
    this.#pinchBaseSpeed = TOUCH_SPEED_DEFAULT;
    this.#touchSpeed = TOUCH_SPEED_DEFAULT;
  }

  #releaseCapture(pointerId) {
    if (this.#el.hasPointerCapture?.(pointerId)) {
      try {
        this.#el.releasePointerCapture(pointerId);
      } catch {
        // Ignore capture release errors on detached or synthetic pointers.
      }
    }
  }

  #clearState() {
    for (const pointerId of this.#pointers.keys()) {
      this.#releaseCapture(pointerId);
    }
    this.#keys.clear();
    this.#pointers.clear();
    this.#lookYaw = 0;
    this.#lookPitch = 0;
    this.#wheelImpulse = 0;
    this.#hadInput = false;
    this.#resetPinch();
  }

  #removePointer(pointerId) {
    const existed = this.#pointers.delete(pointerId);
    if (!existed) return;

    const touches = this.#getTouchPointers();
    if (touches.length < 2) {
      this.#resetPinch();
    } else if (touches.length === 2) {
      this.#pinchBaseDist = Math.max(
        Math.hypot(touches[1].x - touches[0].x, touches[1].y - touches[0].y),
        1,
      );
      this.#pinchBaseSpeed = this.#touchSpeed;
    }
  }

  #onKeyDown = (event) => {
    if (!this.#enabled) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isIgnoredKeyTarget(event.target)) return;

    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    if (BOUND_CODES.has(event.code)) {
      this.#keys.add(event.code);
      this.#hadInput = true;
    }
  };

  #onKeyUp = (event) => {
    this.#keys.delete(event.code);
  };

  #onBlur = () => {
    this.#clearState();
  };

  #onVisibilityChange = () => {
    if (this.#doc.visibilityState === 'hidden') {
      this.#clearState();
    }
  };

  #onFocusIn = (event) => {
    if (isIgnoredKeyTarget(event.target)) {
      this.#clearState();
    }
  };

  #onPointerDown = (event) => {
    if (!this.#enabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const prevTouchCount = this.#getTouchPointers().length;

    this.#pointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      startTime: performance.now(),
      moved: false,
      pointerType: event.pointerType,
    });

    try {
      this.#el.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore if pointer cannot be captured.
    }

    if (event.pointerType === 'touch') {
      const touches = this.#getTouchPointers();
      if (touches.length >= 2) {
        this.#hadInput = true;
      }
      if (prevTouchCount < 2 && touches.length === 2) {
        this.#pinchBaseDist = Math.max(
          Math.hypot(touches[1].x - touches[0].x, touches[1].y - touches[0].y),
          1,
        );
        this.#pinchBaseSpeed = TOUCH_SPEED_DEFAULT;
        this.#touchSpeed = TOUCH_SPEED_DEFAULT;
      }
    }
  };

  #onPointerMove = (event) => {
    if (!this.#enabled) return;
    const pointer = this.#pointers.get(event.pointerId);
    if (!pointer) return;

    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (!pointer.moved && Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 5) {
      pointer.moved = true;
    }

    if (pointer.pointerType === 'touch') {
      const touches = this.#getTouchPointers();
      if (touches.length === 1) {
        if (pointer.moved) {
          this.#lookYaw -= dx * LOOK_SENSITIVITY;
          this.#lookPitch -= dy * LOOK_SENSITIVITY;
          this.#hadInput = true;
        }
      } else if (touches.length >= 2) {
        this.#hadInput = true;
        const dist = Math.hypot(
          touches[1].x - touches[0].x,
          touches[1].y - touches[0].y,
        );
        if (this.#pinchBaseDist > 0) {
          this.#touchSpeed = clamp(
            this.#pinchBaseSpeed * (dist / this.#pinchBaseDist),
            TOUCH_SPEED_MIN,
            TOUCH_SPEED_MAX,
          );
        }
      }
    } else if (pointer.moved) {
      this.#lookYaw -= dx * LOOK_SENSITIVITY;
      this.#lookPitch -= dy * LOOK_SENSITIVITY;
      this.#hadInput = true;
    }
  };

  #onPointerUp = (event) => {
    this.#releaseCapture(event.pointerId);
    this.#removePointer(event.pointerId);
  };

  #onPointerCancel = () => {
    this.#clearState();
  };

  #onLostPointerCapture = (event) => {
    this.#removePointer(event.pointerId);
  };

  #onWheel = (event) => {
    if (!this.#enabled) return;
    event.preventDefault();

    let deltaY = event.deltaY;
    if (event.deltaMode === 1) {
      deltaY *= 16;
    } else if (event.deltaMode === 2) {
      deltaY *= this.#el.clientHeight || 400;
    }

    if (deltaY !== 0) {
      this.#wheelImpulse = clamp(
        this.#wheelImpulse - deltaY * WHEEL_SENSITIVITY,
        -1,
        1,
      );
      this.#hadInput = true;
    }
  };
}
