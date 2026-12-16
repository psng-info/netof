import * as THREE from 'three';

const RAD = Math.PI / 180, Z = new THREE.Vector3(0, 0, 1);
const BACK = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // the camera looks out of the phone's back

/** Reports how the phone has turned since the last frame, as a camera-space rotation. */
export class Gyro {
  #now = new THREE.Quaternion(); #smooth = new THREE.Quaternion(); #prev = new THREE.Quaternion();
  #e = new THREE.Euler(); #q = new THREE.Quaternion(); #fresh = false; #asked = false;
  live = false;                                   // true once real sensor values arrive
  onlive = () => {};

  constructor() {
    if (typeof DeviceOrientationEvent === 'undefined') return;
    const listen = () => { removeEventListener('deviceorientation', this.#sense); addEventListener('deviceorientation', this.#sense); };
    listen();
    // after a rotation or a pause, start again from wherever the phone is now
    const reset = () => { this.#fresh = false; };
    screen.orientation?.addEventListener?.('change', reset); addEventListener('orientationchange', reset);
    document.addEventListener('visibilitychange', reset);
    if (typeof DeviceOrientationEvent.requestPermission !== 'function') return;
    // iPhones only hand over the sensor after a tap, so ask on the first one
    const ask = async () => {
      if (this.live || this.#asked) return; this.#asked = true;
      try { if (await DeviceOrientationEvent.requestPermission() === 'granted') listen(); } catch { this.#asked = false; return; }
      removeEventListener('click', ask); removeEventListener('touchend', ask);
    };
    addEventListener('click', ask); addEventListener('touchend', ask);
  }
  #sense = e => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const turn = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD;
    this.#now.setFromEuler(this.#e.set(e.beta * RAD, e.alpha * RAD, -e.gamma * RAD, 'YXZ'))
      .multiply(BACK).multiply(this.#q.setFromAxisAngle(Z, -turn));
    if (!this.#fresh) { this.#smooth.copy(this.#now); this.#prev.copy(this.#now); this.#fresh = true; }
    if (!this.live) { this.live = true; this.onlive(); }
  };
  /** Writes the turn since the last call into `out`, scaled by `gain`. Returns false when still. */
  read(dt, gain, out) {
    out.identity(); if (!this.#fresh) return false;
    this.#smooth.slerp(this.#now, 1 - Math.exp(-dt * 28)); // quick, but without sensor jitter
    out.copy(this.#prev).invert().multiply(this.#smooth); this.#prev.copy(this.#smooth);
    if (out.w < 0) out.set(-out.x, -out.y, -out.z, -out.w);
    const s = Math.hypot(out.x, out.y, out.z), a = 2 * Math.atan2(s, out.w);
    if (s < 1e-6 || a > .6) { out.identity(); return false; } // still, or a compass jump
    const h = a * gain / 2, k = Math.sin(h) / s; out.set(out.x * k, out.y * k, out.z * k, Math.cos(h));
    return true;
  }
}
