import * as THREE from 'three';
import neuronB64 from './generated/neuron.bin';
import neuronMeta from './generated/neuron.json';
import inkUrl from './generated/ink.png';
import { Net } from './world.js';
import { HELIX } from './arms.js';
import { FlightInput } from './controls.js';
import { pose } from './journey.js';
import { Gyro } from './gyro.js';

const $ = s => document.querySelector(s), params = new URLSearchParams(location.search);
const canvas = $('#net'), embed = params.has('embed'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('embed', embed);

const fail = () => { document.body.classList.add('failed'); };
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch { fail(); }
if (renderer) start();

async function start() {
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // shader colours are authored in display space
  const ink = await new THREE.TextureLoader().loadAsync(inkUrl);
  ink.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); ink.colorSpace = THREE.NoColorSpace;
  const net = new Net({ neuronB64, neuronMeta, ink, range: phone ? 5 : 8 });
  const camera = new THREE.PerspectiveCamera(62, 1, .015, 250), u = net.uniforms;
  const world = new THREE.Vector3(), cell = new THREE.Vector3(), look = new THREE.Quaternion();
  const tp = new THREE.Vector3(), tq = new THREE.Quaternion();
  const set = { speed: calm ? .35 : 1, breath: calm ? .3 : 1, twist: calm ? 0 : .15, pulse: calm ? .4 : 1, helix: 1, strands: 3, wind: 12, bow: 1, tilt: 1.4 };
  const input = new FlightInput(canvas), vel = new THREE.Vector3(), spin = new THREE.Vector3();
  // Phone: turning it looks around. In the film the view drifts back on course; in free flight it steers.
  const gyro = new Gyro(), turn = new THREE.Quaternion(), sway = new THREE.Quaternion(), still = new THREE.Quaternion();
  gyro.onlive = () => document.body.classList.add('gyro');
  const fingers = new Set();
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') fingers.add(e.pointerId); });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, ev => fingers.delete(ev.pointerId));
  let mode = 'film', clock = +(params.get('t') || 0), time = clock, blend = 1, last = 0, frozen = params.has('freeze'), glide = null;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, shift = new THREE.Vector3();
  pose(clock, world, look);

  const maxDpr = Math.min(devicePixelRatio || 1, phone ? 1.5 : 2); let dpr = Math.min(maxDpr, 1.5), slow = 0, fast = 0;
  const resize = () => {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 82 : 62; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const setMode = m => {
    glide = null;
    if (m === mode) return;
    if (m === 'free') sway.identity();
    mode = m; vel.set(0, 0, 0); spin.set(0, 0, 0);
    if (m === 'film') { // rejoin the route in the nearest identical cell
      pose(clock, tp, tq); shift.copy(world).sub(tp).round(); from.p.copy(world); from.q.copy(look); blend = 0;
    }
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === m);
    $('#hint').classList.toggle('on', m === 'free');
  };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  const start = { ...set }, ranges = [...document.querySelectorAll('input[type=range]')];
  const mark = () => { // a slider offers its reset only once it has been moved
    for (const r of ranges) r.closest('.row').classList.toggle('moved', set[r.name] !== start[r.name]);
    $('#reset').disabled = ranges.every(r => set[r.name] === start[r.name]);
  };
  const put = (r, value) => { set[r.name] = value; r.value = value; mark(); };
  for (const r of ranges) {
    r.value = set[r.name]; r.oninput = () => put(r, +r.value);
    r.closest('.row').querySelector('.reset').onclick = () => { put(r, start[r.name]); r.focus({ focusVisible: false }); };
  }
  $('#reset').onclick = () => { for (const r of ranges) put(r, start[r.name]); ranges[0].focus({ focusVisible: false }); };
  mark();
  $('#tune').onclick = () => {
    const open = $('#panel').toggleAttribute('data-open'); $('#panel').inert = !open; $('#tune').setAttribute('aria-expanded', open);
  };
  const center = () => {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(look);
    let a = 0;
    if (Math.abs(fwd.y) > Math.abs(fwd.x)) a = 1;
    if (Math.abs(fwd.z) > Math.abs(fwd.getComponent(a))) a = 2;
    const s = fwd.getComponent(a) >= 0 ? 1 : -1;
    const dir = new THREE.Vector3(); dir.setComponent(a, s);
    const curUp = new THREE.Vector3(0, 1, 0).applyQuaternion(look);
    const b1 = (a + 1) % 3, b2 = (a + 2) % 3;
    let bestUp = new THREE.Vector3(), bestDot = -2;
    for (const ax of [b1, b2]) for (const sg of [-1, 1]) {
      const c = new THREE.Vector3(); c.setComponent(ax, sg);
      const d = c.dot(curUp);
      if (d > bestDot) { bestDot = d; bestUp = c; }
    }
    const targetQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, bestUp));
    const targetP = world.clone();
    targetP.setComponent(b1, Math.floor(world.getComponent(b1)) + .5);
    targetP.setComponent(b2, Math.floor(world.getComponent(b2)) + .5);
    setMode('free'); vel.set(0, 0, 0); spin.set(0, 0, 0);
    glide = { p0: world.clone(), q0: look.clone(), p1: targetP, q1: targetQ, t: 0 };
  };
  $('#center').onclick = () => center();
  $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  let idle; const wake = () => {
    document.body.classList.remove('idle'); clearTimeout(idle);
    idle = setTimeout(() => { if (!$('#panel').hasAttribute('data-open')) document.body.classList.add('idle'); }, 4000);
  };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(e, wake); wake();
  addEventListener('keydown', e => {
    if (e.code === 'KeyC' && !e.metaKey && !e.ctrlKey && !e.altKey) setMode(mode === 'film' ? 'free' : 'film');
  });

  const v = new THREE.Vector3(), dq = new THREE.Quaternion(), eu = new THREE.Euler();
  function fly(dt, i) {
    const push = i.boost ? 2.6 : 1.1, k = 1 - Math.exp(-dt * 3.2);
    const ahead = gyro.live && fingers.size === 1 ? Math.max(i.move.z, .65) : i.move.z; // one finger flies when the phone steers
    v.set(i.move.x, i.move.y, -ahead).clampLength(0, 1).multiplyScalar(push * set.speed).applyQuaternion(look);
    vel.lerp(v, k);
    spin.x += i.look.pitch; spin.y += i.look.yaw; spin.z += -i.roll * dt * 1.1;
    const s = 1 - Math.exp(-dt * 11);
    look.multiply(dq.setFromEuler(eu.set(spin.x * s, spin.y * s, spin.z * s, 'YXZ'))).normalize(); spin.multiplyScalar(1 - s);
    world.addScaledVector(vel, dt);
    v.copy(world).round().sub(world); const d = v.length(); // glide around a core instead of through it
    if (d < .2 && d > 1e-5) world.addScaledVector(v, -(.2 - d) / d * (1 - Math.exp(-dt * 9)));
    const gap = net.nearest(camera.position, v), room = .075 + u.uHelix.value;  // and past the arms and the helices
    if (gap < room && gap > 1e-5) world.addScaledVector(v, -(room - gap) / gap * Math.max(1 - Math.exp(-dt * 14), 1 - gap / (room * .6)));
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    const real = Math.min((ms - last) / 1000, .25), dt = Math.min(real, .05); last = ms;
    if (!frozen) time += dt;
    const i = input.sample(dt); gyro.read(dt, set.tilt, turn);
    if (i.active && mode === 'film' && !embed && !frozen) setMode('free');
    if (mode === 'film') {
      if (!frozen) clock += dt * set.speed;
      pose(clock, tp, tq); tp.add(shift);
      if (blend < 1) {
        blend = Math.min(1, blend + dt / 3.5); const s = blend * blend * (3 - 2 * blend);
        world.lerpVectors(from.p, tp, s); look.slerpQuaternions(from.q, tq, s);
      } else { world.copy(tp); look.copy(tq); }
      sway.multiply(turn).slerp(still, 1 - Math.exp(-dt / 7)); look.multiply(sway);
    } else if (glide) {
      if (i.active) { glide = null; look.multiply(turn); fly(dt, i); }
      else {
        glide.t = Math.min(1, glide.t + dt / 1.2);
        const s = glide.t * glide.t * (3 - 2 * glide.t);
        world.lerpVectors(glide.p0, glide.p1, s);
        look.slerpQuaternions(glide.q0, glide.q1, s);
        vel.set(0, 0, 0); spin.set(0, 0, 0);
        if (glide.t >= 1) glide = null;
      }
    } else { look.multiply(turn); fly(dt, i); }
    cell.set(Math.floor(world.x), Math.floor(world.y), Math.floor(world.z));
    camera.position.copy(world).sub(cell); camera.quaternion.copy(look);
    u.uBreath.value = set.breath; u.uHelix.value = HELIX * set.helix; u.uStrands.value = set.strands; u.uWind.value = set.wind; net.bow = set.bow;
    if (!frozen) u.uBeat.value = (u.uBeat.value + dt * .24 * set.pulse) % 1; u.uGlow.value = Math.min(1, set.pulse * 3);
    u.uTwist.value = set.twist * .16 * Math.sin(time * .11); u.uBend.value = set.twist * .012 * Math.sin(time * .073);
    net.update(camera, cell, time, 1); renderer.render(net.scene, camera);
    if (!document.hidden && real < .25 && !frozen) adapt(real);
  }
  // Keep it smooth: trade resolution for frame rate, but only where that helps. Some screens and
  // battery modes cap the rate at 30; a lower resolution gains nothing there, so it is taken back.
  let avg = 1 / 60, pace = 1 / 42, trial = null;
  function adapt(real) {
    avg += (real - avg) * .06;
    if (trial) {
      if (--trial.left > 0) return;
      if (avg > trial.avg * .92) {
        dpr = trial.dpr; resize();
        // far below 30 and not limited by pixels: the world itself is too heavy, so see less far
        if (avg > 1 / 26 && net.range > 4) u.uFar.value = net.range = Math.max(4, net.range - 1.5);
        else pace = trial.avg * 1.25;
      }
      trial = null; slow = fast = 0; return;
    }
    slow = real > pace ? slow + 1 : Math.max(0, slow - .5); fast = real < 1 / 56 ? fast + 1 : 0;
    if (slow > 45 && dpr > .7) { trial = { avg, dpr, left: 75 }; dpr = Math.max(.7, dpr * .78); resize(); }
    else if (fast > 500 && dpr < maxDpr) { dpr = Math.min(maxDpr, dpr * 1.1); fast = 0; resize(); }
  }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  window.psngNet = { net, set, pose, renderer, setMode, center, go: t => { glide = null; clock = time = t; shift.set(0, 0, 0); setMode('film'); blend = 1; },
    at: (p, t) => { glide = null; setMode('free'); vel.set(0, 0, 0); world.set(...p); look.setFromRotationMatrix(new THREE.Matrix4().lookAt(world, v.set(...t), camera.up)); },
    renderAt: (p, t, timeSec, beatVal, up) => {
      glide = null; frozen = true; setMode('free'); vel.set(0, 0, 0); spin.set(0, 0, 0);
      world.set(...p); look.setFromRotationMatrix(new THREE.Matrix4().lookAt(world, v.set(...t), up ? tp.set(...up) : camera.up));
      time = timeSec; u.uBeat.value = ((beatVal % 1) + 1) % 1;
      cell.set(Math.floor(world.x), Math.floor(world.y), Math.floor(world.z));
      camera.position.copy(world).sub(cell); camera.quaternion.copy(look);
      u.uBreath.value = set.breath; u.uHelix.value = HELIX * set.helix; u.uStrands.value = set.strands; u.uWind.value = set.wind; net.bow = set.bow;
      u.uGlow.value = Math.min(1, set.pulse * 3);
      u.uTwist.value = set.twist * .16 * Math.sin(time * .11); u.uBend.value = set.twist * .012 * Math.sin(time * .073);
      net.update(camera, cell, time, 1); renderer.render(net.scene, camera);
    },
    freeze: f => { frozen = f; }, get state() { return { mode, clock, dpr, world: world.toArray(), tris: net.triangles, calls: renderer.info.render.calls }; } };
  requestAnimationFrame(ms => { last = ms; frame(ms); document.body.classList.add('ready'); });
  // ?at=x,y,z,tx,ty,tz : start in free flight at a point, looking at a target (for checking views)
  const at = params.get('at')?.split(',').map(Number);
  if (at?.length === 6 && at.every(Number.isFinite)) window.psngNet.at(at.slice(0, 3), at.slice(3));
}
