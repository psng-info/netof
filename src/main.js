import * as THREE from 'three';
import neuronB64 from './generated/neuron.bin';
import neuronMeta from './generated/neuron.json';
import inkUrl from './generated/ink.png';
import partnersUrl from './generated/partners.webp';
import teamUrl from './generated/team.webp';
import partnersInfo from './generated/partners.json';
import teamInfo from './generated/team.json';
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
  const loader = new THREE.TextureLoader(), maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const [ink, partners, team] = await Promise.all([
    loader.loadAsync(inkUrl),
    loader.loadAsync(partnersUrl),
    __TEAM__ && teamUrl ? loader.loadAsync(teamUrl) : Promise.resolve(null),
  ]);
  for (const tex of [ink, partners, team]) { if (tex) { tex.anisotropy = maxAniso; tex.colorSpace = THREE.NoColorSpace; } }
  const net = new Net({ neuronB64, neuronMeta, ink, partners, team, range: phone ? 5 : 8 });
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

  const baseFov = () => (innerWidth < innerHeight ? 82 : 62) + (innerWidth < innerHeight ? 10 : 14) * u.uVision.value + (innerWidth < innerHeight ? 6 : 8) * u.uNonEuclid.value;
  const maxDpr = Math.min(devicePixelRatio || 1, phone ? 1.5 : 2); let dpr = Math.min(maxDpr, 1.5), slow = 0, fast = 0;
  const resize = () => {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = baseFov(); camera.updateProjectionMatrix();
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
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = e => { setMode(b.dataset.mode); if (e.detail) b.blur(); });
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
  $('#panel').addEventListener('submit', e => e.preventDefault());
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
  const THEMES = new Set(__TEAM__ ? ['native', 'colorful', 'partners', 'visionary', 'noneuclid', 'team'] : ['native', 'colorful', 'partners', 'visionary', 'noneuclid']);
  if (__TEAM__) {
    const opt = document.createElement('option');
    opt.value = 'team'; opt.textContent = 'PSNG Team';
    $('#theme').appendChild(opt);
  }
  let theme = THEMES.has(params.get('theme')) ? params.get('theme') : 'native';
  let pinnedHue = params.has('hue') && Number.isFinite(+params.get('hue')) ? +params.get('hue') : null;
  let surge = null, prismOn = false, aetherOn = false, typed = '', taps = [];
  let tap = null, suppressPickUntil = 0;
  const activePtrs = new Set();
  const stopInput = () => { input.clear(); vel.set(0, 0, 0); spin.set(0, 0, 0); tap = null; activePtrs.clear(); };
  const lang = params.get('lang') === 'de' || params.get('lang') === 'en' ? params.get('lang') : (navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en');
  const CATS = { network: { de: 'Netzwerk', en: 'Network' }, 'student-group': { de: 'Hochschulgruppe', en: 'Student group' }, foundation: { de: 'Stiftung', en: 'Foundation' }, community: { de: 'Community & Medien', en: 'Community & media' } };
  const PSNG_INFO = {
    name: 'Psychedelic Student Network Germany (PSNG)',
    meta: { de: '450+ Mitglieder · 13+ Städte · Seit März 2026', en: '450+ members · 13+ cities · Since March 2026' },
    desc: {
      de: 'Das Psychedelic Student Network Germany (PSNG) ist ein bundesweites Netzwerk von Studierenden an deutschen Hochschulen, die ein gemeinsames Interesse an psychedelischer Wissenschaft verbindet. Unser Ziel ist es, engagierte Studierende zusammenzubringen und eine starke Community aufzubauen, die gemeinsam an einer verantwortungsvollen Zukunft dieses Forschungsfeldes arbeitet.',
      en: 'The Psychedelic Student Network Germany (PSNG) is a nationwide network of students at German universities who share an interest in psychedelic science. Our aim is to bring committed students together and build a strong community that works towards a responsible future for this field of research.',
    },
    links: [
      { label: { de: 'Website', en: 'Website' }, url: 'https://psng.info' },
      { label: { de: 'Über uns', en: 'About us' }, url: 'https://psng.info/ueber-uns' },
    ],
    accent: '#e82b5c',
  };
  const info = $('#info'), infoTitle = $('#info-title'), infoMeta = $('#info-meta'), infoBody = $('#info-body'), infoLinks = $('#info-links');
  const hideInfo = () => {
    if (info.contains(document.activeElement)) document.activeElement.blur();
    info.removeAttribute('data-open'); info.setAttribute('aria-hidden', 'true'); info.inert = true;
  };
  const showInfo = (infoMode, slot) => {
    const item = infoMode === 'psng' ? PSNG_INFO : infoMode === 'team' && __TEAM__ ? teamInfo[slot] : infoMode === 'partners' ? partnersInfo[slot] : null;
    if (!item) return hideInfo();
    info.style.setProperty('--accent', item.accent || '#ff6f86');
    infoTitle.textContent = item.name;
    infoMeta.textContent = infoMode === 'psng' ? item.meta[lang] : infoMode === 'team' ? [item.roles?.[lang], item.meta?.[lang]].filter(Boolean).join(' · ') : (CATS[item.category]?.[lang] || '');
    infoBody.textContent = (infoMode === 'team' ? item.bio?.[lang] : item.desc?.[lang]) || '';
    infoLinks.textContent = '';
    for (const l of item.links || []) {
      const a = document.createElement('a');
      a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = l.label?.[lang] || l.label?.en || l.url;
      infoLinks.appendChild(a);
    }
    info.inert = false; info.setAttribute('aria-hidden', 'false'); info.setAttribute('data-open', '');
  };
  $('#info-close').onclick = hideInfo;
  canvas.addEventListener('pointerdown', e => {
    if (performance.now() < suppressPickUntil) { tap = null; return; }
    activePtrs.add(e.pointerId);
    if (activePtrs.size > 1) { tap = null; return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  });
  canvas.addEventListener('pointermove', e => {
    if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap.moved = true;
    if (e.buttons === 0 && e.pointerType === 'mouse' && performance.now() >= suppressPickUntil) {
      canvas.classList.toggle('can-pick', Boolean(net.pick((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, camera)));
    }
  });
  canvas.addEventListener('pointerup', e => {
    activePtrs.delete(e.pointerId);
    const cur = tap;
    if (tap && tap.id === e.pointerId) tap = null;
    if (performance.now() < suppressPickUntil) return;
    if (cur && cur.id === e.pointerId && !cur.moved && performance.now() - cur.t < 450) {
      const hit = net.pick((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1, camera);
      if (hit) showInfo(hit.mode, hit.slot); else hideInfo();
    }
  });
  canvas.addEventListener('pointercancel', e => { activePtrs.delete(e.pointerId); tap = null; });
  const triggerSurge = () => { surge = { t: 0 }; };
  const setTheme = t => {
    hideInfo(); stopInput(); suppressPickUntil = performance.now() + 350; canvas.classList.remove('can-pick');
    if (!THEMES.has(t)) return;
    theme = t;
    net.mode = t === 'partners' || t === 'team' ? t : 'native';
    $('#theme').value = t;
  };
  $('#theme').value = theme;
  for (const ev of ['pointerdown', 'focus']) $('#theme').addEventListener(ev, () => {
    stopInput(); hideInfo(); suppressPickUntil = performance.now() + 350;
  });
  const onThemePick = e => { setTheme(e.target.value); e.target.blur(); };
  $('#theme').addEventListener('input', onThemePick);
  $('#theme').addEventListener('change', onThemePick);
  $('#theme').addEventListener('blur', () => { suppressPickUntil = Math.max(suppressPickUntil, performance.now() + 250); });
  u.uColor.value = theme === 'colorful' ? 1 : 0;
  u.uVision.value = theme === 'visionary' ? 1 : 0;
  u.uNonEuclid.value = theme === 'noneuclid' ? 1 : 0;
  u.uHue.value = pinnedHue ?? (((time / 16) % 4) + 4) % 4;
  camera.fov = baseFov(); camera.updateProjectionMatrix();
  net.mode = theme === 'partners' || theme === 'team' ? theme : 'native';
  $('#center').onclick = e => {
    const now = performance.now();
    taps = taps.filter(t => now - t < 1100);
    taps.push(now);
    if (taps.length >= 3) { taps = []; aetherOn = !aetherOn; }
    center();
    if (e.detail) e.currentTarget.blur();
  };
  $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  let idle; const wake = () => {
    document.body.classList.remove('idle'); clearTimeout(idle);
    idle = setTimeout(() => { if (!$('#panel').hasAttribute('data-open')) document.body.classList.add('idle'); }, 4000);
  };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(e, wake); wake();
  addEventListener('keydown', e => {
    if (e.code === 'Escape') { hideInfo(); return; }
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'TEXTAREA') return;
    if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === 'KeyC') setMode(mode === 'film' ? 'free' : 'film');
      if (e.code === 'Space' && !e.repeat) { e.preventDefault(); triggerSurge(); }
      if (e.key && e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-8);
        if (typed.endsWith('prism')) { prismOn = !prismOn; typed = ''; }
      }
    }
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
    const targetColor = theme === 'colorful' ? 1 : 0;
    u.uColor.value += (targetColor - u.uColor.value) * (frozen ? 1 : 1 - Math.exp(-dt * 2.5));
    if (Math.abs(targetColor - u.uColor.value) < 1e-4) u.uColor.value = targetColor;
    const targetVision = theme === 'visionary' ? 1 : 0;
    u.uVision.value += (targetVision - u.uVision.value) * (frozen ? 1 : 1 - Math.exp(-dt * 2.5));
    if (Math.abs(targetVision - u.uVision.value) < 1e-4) u.uVision.value = targetVision;
    const targetNE = theme === 'noneuclid' ? 1 : 0;
    u.uNonEuclid.value += (targetNE - u.uNonEuclid.value) * (frozen ? 1 : 1 - Math.exp(-dt * 2.5));
    if (Math.abs(targetNE - u.uNonEuclid.value) < 1e-4) u.uNonEuclid.value = targetNE;
    const nextFov = baseFov();
    if (Math.abs(nextFov - camera.fov) > 0.02) { camera.fov = nextFov; camera.updateProjectionMatrix(); }
    u.uHue.value = pinnedHue ?? (((time / 16) % 4) + 4) % 4;
    const rate = frozen ? 1 : 1 - Math.exp(-dt * 3);
    u.uPrism.value += ((prismOn ? 1 : 0) - u.uPrism.value) * rate;
    u.uAether.value += ((aetherOn ? 1 : 0) - u.uAether.value) * rate;
    if (surge) {
      surge.t += dt;
      if (surge.t >= 2.4) { surge = null; u.uSurge.value = 0; }
      else {
        const k = surge.t / 2.4;
        u.uSurge.value = (calm ? .45 : 1) * Math.sin(k * Math.PI) * (1 - .35 * k);
        u.uSurgeR.value = surge.t * 7.5;
      }
    } else u.uSurge.value = 0;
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
  window.psngNet = { net, set, pose, renderer, setMode, setTheme, setHue: h => { pinnedHue = h === null || h === undefined ? null : +h; }, triggerSurge, center, go: t => { glide = null; clock = time = t; shift.set(0, 0, 0); setMode('film'); blend = 1; },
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
      u.uColor.value = theme === 'colorful' ? 1 : 0; u.uVision.value = theme === 'visionary' ? 1 : 0; u.uNonEuclid.value = theme === 'noneuclid' ? 1 : 0; u.uHue.value = pinnedHue ?? (((time / 16) % 4) + 4) % 4;
      camera.fov = baseFov(); camera.updateProjectionMatrix();
      net.update(camera, cell, time, 1); renderer.render(net.scene, camera);
    },
    freeze: f => { frozen = f; }, pick: (x, y) => net.pick((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1, camera), showInfo, hideInfo, get state() { return { mode, theme, clock, dpr, world: world.toArray(), tris: net.triangles, badges: net.badges.n, calls: renderer.info.render.calls }; } };
  requestAnimationFrame(ms => { last = ms; frame(ms); document.body.classList.add('ready'); });
  // ?at=x,y,z,tx,ty,tz : start in free flight at a point, looking at a target (for checking views)
  const at = params.get('at')?.split(',').map(Number);
  if (at?.length === 6 && at.every(Number.isFinite)) window.psngNet.at(at.slice(0, 3), at.slice(3));
}
