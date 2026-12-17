import * as THREE from 'three';
import * as S from './shaders.js';
import { neuronLods, helixGeometry, haloGeometry, badgeGeometry } from './geometry.js';
import { NODE, EDGE, PORTAL, HELIX, LAND, armGeometry, ArmBatch, nearestArm, landing, P } from './arms.js';

const BIG = .255, SMALL = .115;       // emblem radii, in lattice cells
const MAX = 6;                        // strands a ring can have
const mod = (a, n) => ((a % n) + n) % n;
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RAND = Float32Array.from({ length: 997 }, (_, i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); });
// beyond the range: corridors this close to the eye go on, out to END cells, every ring up to THIN cells,
// then fewer and fewer (every 2nd, 4th, 8th ... by world index), so far rings stay apart on screen
const WIDE = 13.5, END = 120, THIN = 12;
const reach = d => d < 8 ? d : 8 + 6 * Math.tanh((d - 8) / 6); // as in shaders.js
const level = n => n === 0 ? 31 : 31 - Math.clz32(n & -n);        // how many times n halves evenly
const AXES = [                       // rotate local +z onto x, y, z
  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
  new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)),
  new THREE.Quaternion(),
];

class Batch {
  constructor(geometry, material, capacity, order) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index;
    for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    this.cap = capacity; this.n = 0; this.tris = geometry.index.count / 3;
    for (const [k, s] of [['iPos', 3], ['iQuat', 4], ['iData', 3]]) {
      const a = this[k] = new THREE.InstancedBufferAttribute(new Float32Array(capacity * s), s);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a);
    }
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  add(x, y, z, q, scale, phase, fade) {
    if (this.n >= this.cap) return;
    const i = this.n++, p = this.iPos.array, r = this.iQuat.array, d = this.iData.array;
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    r[i * 4] = q.x; r[i * 4 + 1] = q.y; r[i * 4 + 2] = q.z; r[i * 4 + 3] = q.w;
    d[i * 3] = scale; d[i * 3 + 1] = phase; d[i * 3 + 2] = fade;
  }
  flush() {
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const k of ['iPos', 'iQuat', 'iData']) {
      const a = this[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true;
    }
  }
}

export class Net {
  constructor({ neuronB64, neuronMeta, ink, partners, team = null, range = 8 }) {
    this.scene = new THREE.Scene(); this.range = range; this.mode = 'native';
    this.partnersTex = partners; this.teamTex = team;
    this.uniforms = {
      uTime: { value: 0 }, uTwist: { value: 0 }, uBend: { value: 0 }, uBreath: { value: 1 }, uFar: { value: range }, uDeep: { value: 72 },
      uHelix: { value: HELIX }, uStrands: { value: 3 }, uWind: { value: 12 }, uBeat: { value: 0 }, uGlow: { value: 1 }, uPx: { value: .001 },
      uColor: { value: 0 }, uHue: { value: 0 }, uSurge: { value: 0 }, uSurgeR: { value: 0 }, uPrism: { value: 0 }, uAether: { value: 0 }, uVision: { value: 0 }, uNonEuclid: { value: 0 },
      uInk: { value: ink }, uPartners: { value: partners }, uInv: { value: new THREE.Matrix4() }, uRot: { value: new THREE.Matrix4() },
    };
    const mat = (vertexShader, fragmentShader, extra) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader, fragmentShader, ...extra });
    const neuron = mat(S.neuronVert, S.neuronFrag), arm = mat(S.armVert, S.armFrag, { side: THREE.DoubleSide }), helix = mat(S.helixVert, S.helixFrag);
    const halo = mat(S.haloVert, S.haloFrag, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const sky = mat(S.skyVert, S.skyFrag, { depthWrite: false, depthTest: false });

    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const bg = new THREE.Mesh(tri, sky); bg.frustumCulled = false; bg.renderOrder = -1; this.scene.add(bg);

    const lods = neuronLods(neuronB64, neuronMeta);
    this.neurons = [new Batch(lods[0], neuron, 64, 0), new Batch(lods[1], neuron, 400, 0), new Batch(lods[2], neuron, 1500, 0), new Batch(lods[3], neuron, 6000, 0)];
    this.arms = [
      new ArmBatch(armGeometry({ seg: 64, across: 6 }), arm, 1200),
      new ArmBatch(armGeometry({ seg: 32, across: 3 }), arm, 5000),
      new ArmBatch(armGeometry({ seg: 16, across: 2 }), arm, 12000),
    ];
    this.rings = [
      new Batch(helixGeometry({ seg: 360, sides: 8, strands: MAX }), helix, 120, 0),
      new Batch(helixGeometry({ seg: 240, sides: 4, strands: MAX }), helix, 500, 0),
      new Batch(helixGeometry({ seg: 144, sides: 3, strands: MAX }), helix, 2500, 0),
      new Batch(helixGeometry({ seg: 48, sides: 3, strands: 1 }), helix, 9000, 0),
    ];
    this.branches = neuronMeta.arms.map(([x, y, dx, dy, r], k) => { const l = Math.hypot(x, y); return { x, y, dx, dy, r, l, slope: -.4 * (x * dx + y * dy), k }; });
    this.grow = neuronMeta.lods.map(l => l.grow); this.bow = 1;
    // where every logo stands and faces this frame, looked up by half-cell position
    this.side = 4 * (range + 3) + 1; this.stamp = new Int32Array(this.side ** 3); this.frames = new Float64Array(this.side ** 3 * 13);
    this.tick = 0; this.row = new Float32Array(20); this.weights = new Float32Array(NODE.length);
    this.halos = new Batch(haloGeometry(), halo, 900, 1);
    this.badges = new Batch(badgeGeometry(), mat(S.badgeVert, S.badgeFrag, { transparent: true, depthWrite: false }), 1500, 2);
    this.far = new Batch(helixGeometry({ seg: 48, sides: 3, strands: 1 }), helix, 28000, 0);
    this.batches = [...this.neurons, this.badges, ...this.rings, this.far, ...this.arms, this.halos];
    for (const b of this.batches) this.scene.add(b.mesh);

    this.eye = new THREE.Vector3(); this.offsets = []; this._pickV = new THREE.Vector3();
    this.cell = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.time = 0; // free flight may ask before the first update
    const R = range + 2; // the eye can stand up to 1.7 off the home node
    for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++)
      if (x * x + y * y + z * z <= R * R) this.offsets.push([x, y, z]);
  }

  /** The logo at half-cell X, Y, Z: its axes, size with breath, phase and centre. Returns an index into `frames`. */
  #logo(X, Y, Z) {
    const h = (this.side - 1) / 2, n = ((X + h) * this.side + Y + h) * this.side + Z + h, o = n * 13, F = this.frames;
    if (this.stamp[n] === this.tick) return o;
    this.stamp[n] = this.tick;
    const e = this.eye, up = this.up, U = this.uniforms, odd = (X & 1) + (Y & 1) + (Z & 1);
    const x = X / 2, y = Y / 2, z = Z / 2;
    let zx = e.x - x, zy = e.y - y, zz = e.z - z; const d = Math.hypot(zx, zy, zz) || 1e-6; zx /= d; zy /= d; zz /= d;
    let xx = up.y * zz - up.z * zy, xy = up.z * zx - up.x * zz, xz = up.x * zy - up.y * zx; const l = Math.hypot(xx, xy, xz) || 1e-6; xx /= l; xy /= l; xz /= l;
    const ph = this.#phase(x, y, z);
    const size = odd ? SMALL * (1 - smooth(d, 3.4, 4.6)) : BIG;
    F[o] = xx; F[o + 1] = xy; F[o + 2] = xz;
    F[o + 3] = zy * xz - zz * xy; F[o + 4] = zz * xx - zx * xz; F[o + 5] = zx * xy - zy * xx;
    F[o + 6] = zx; F[o + 7] = zy; F[o + 8] = zz;
    F[o + 9] = size * (1 + U.uBreath.value * .055 * Math.sin(this.time * .85 - ph * 6.2832)); F[o + 10] = ph;
    F[o + 11] = d; return o;
  }
  #phase(x, y, z) { return (Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) / 6) % 1; }
  /** Radius of the opening whose lower corner is the node x, y, z */
  #opening(x, y, z) {
    const ph = this.#phase(x, y, z);
    return PORTAL * this.bow * (1 + this.uniforms.uBreath.value * .018 * Math.sin(this.time * .85 - ph * 6.2832));
  }
  #nodeInfo(wi, wj, wk) {
    if (this.mode === 'partners') {
      const s = mod(wi + wj * 3 + wk * 5, 13);
      return s >= 2 ? { pid: s - 2, slot: s - 2 } : { pid: -1, slot: -1 };
    }
    if (this.mode === 'team' && this.teamTex) {
      const s = mod(wi + wj * 3 + wk * 5, 10);
      return s >= 2 ? { pid: 11 + (s - 2), slot: s - 2 } : { pid: -1, slot: -1 };
    }
    return { pid: -1, slot: -1 };
  }
  /**
   * Lets the long branches of the logo at half-cell X, Y, Z run on into the openings around it. Where a branch
   * ends up follows from its direction alone: it shares itself out over the landings ahead, so as the logo turns
   * one fork thins away while another grows, and nothing ever jumps or comes loose.
   */
  #branch(X, Y, Z, spots, lod, near, far, D, pid = -1) {
    const o = this.#logo(X, Y, Z), F = this.frames, g = this.row, s = F[o + 9], ph = F[o + 10], d = F[o + 11], x = X / 2, y = Y / 2, z = Z / 2, e = this.eye;
    const wx = X + 2 * this.cell.x, wy = Y + 2 * this.cell.y, wz = Z + 2 * this.cell.z;
    const big = spots === NODE, salt = mod(wx * 73 + wy * 151 + wz * 283, 997), wave = this.uniforms.uBreath.value * .05, W = this.weights, nb = this.branches.length, strands = this.uniforms.uStrands.value;
    for (const b of this.branches) {
      const limit = near + (far - near) * (((b.k * 7) % nb) + 1) / nb, fade = 1 - smooth(d, limit * .8, limit); if (fade <= 0) continue;
      const r0 = RAND[(b.k * 31 + salt) % 997], r1 = RAND[(b.k * 53 + salt + 211) % 997], lean = r0 * .8 - .7;  // a few towards you, most of them away
      const px = b.x / b.l * .5 + b.dx * .5, py = b.y / b.l * .5 + b.dy * .5;
      const wx = F[o] * px + F[o + 3] * py + F[o + 6] * lean, wy = F[o + 1] * px + F[o + 4] * py + F[o + 7] * lean, wz = F[o + 2] * px + F[o + 5] * py + F[o + 8] * lean;
      let best = -9;
      for (let n = 0; n < spots.length; n++) {
        const v = spots[n].dir, q = W[n] = v[0] * wx + v[1] * wy + v[2] * wz + .10 * RAND[(b.k * 29 + n * 17 + salt) % 997]; if (q > best) best = q;
      }
      const w = -.2 * b.l * b.l + wave * b.l * b.l * Math.sin(Math.atan2(b.y, b.x) * 3 + this.time * .7 + ph * 6.2832), dl = Math.hypot(1, b.slope);
      for (let c = 0; c < 3; c++) {
        g[c] = (c ? c === 1 ? y : z : x) + (F[o + c] * b.x + F[o + 3 + c] * b.y + F[o + 6 + c] * w) * s;
        g[4 + c] = (F[o + c] * b.dx + F[o + 3 + c] * b.dy + F[o + 6 + c] * b.slope) / dl;
      }
      g[3] = (b.r + this.grow[lod]) * s; g[7] = b.l * .8 + ph; g[17] = big ? 1.35 : 1.1; g[19] = big ? (pid >= 0 ? (pid + 1) + Math.min(.979, fade * .98) : fade) : -fade;
      for (let n = 0; n < spots.length; n++) {
        const share = smooth(W[n], best - .15, best - .02); if (share < .03) continue;
        const t = spots[n], cx = x + t.off[0], cy = y + t.off[1], cz = z + t.off[2], a = t.axis;
        const dp = Math.hypot(cx - e.x, cy - e.y, cz - e.z), close = Math.min(d, dp), k = (b.k * 2 + n + salt) % strands;
        const R = this.#opening(cx, cy, cz);
        g[8] = cx; g[9] = cy; g[10] = cz; g[11] = a;
        // neighbours arrive one behind the other, each on its own strand
        const angle = g[12] = t.angle + t.sign * ((big ? .42 : .55) + .42 * ((b.k * .618 + r1 * .2) % 1)); landing(g, angle, R);
        g[13] = t.sign * Math.hypot(P[0] - g[0], P[1] - g[1], P[2] - g[2]) * 1.15 / (LAND * R);
        g[14] = R; g[15] = k / strands; g[16] = share; g[18] = this.#phase(cx, cy, cz);
        this.arms[close < .9 * D ? 0 : close < 1.9 * D ? 1 : 2].add(g);
      }
    }
  }
  /** Offset from p to the nearest strand or arm around the camera, for steering past it. Returns its distance. */
  nearest(p, out) {
    let best = Infinity; const c = [0, 0, 0], q = [p.x, p.y, p.z];
    for (let a = 0; a < 3; a++) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = 0; k < 2; k++) {
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3; c[a] = k; c[b1] = i + .5; c[b2] = j + .5;
      const R = this.#opening(...c), u = q[b1] - i - .5, v = q[b2] - j - .5, l = Math.hypot(u, v), cu = l > 1e-6 ? u / l : 1, cv = l > 1e-6 ? v / l : 0, du = cu * R - u, dv = cv * R - v, dn = k - q[a], h = Math.hypot(du, dv, dn);
      if (h < best) { best = h; c[a] = dn; c[b1] = du; c[b2] = dv; out.set(...c); }
    }
    return nearestArm(this.arms[0], p, out, best);
  }

  /**
   * Beyond the range only the corridors near the eye go on, one plain strand per ring. Which rings stay is decided
   * by world index, so the same ones stay while you move; each fades out by distance and by how far its corridor
   * lies to the side, so nothing pops. The near rings stop at exactly the distance where these begin.
   */
  #far(seen) {
    const e = [this.eye.x, this.eye.y, this.eye.z], c = [this.cell.x, this.cell.y, this.cell.z], R = this.range, b = this.far, p = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3;
      for (let i = -13; i <= 13; i++) for (let j = -13; j <= 13; j++) {
        const lat = Math.hypot(i + .5 - e[b1], j + .5 - e[b2]), side = 1 - smooth(lat, 8.5, WIDE);
        if (side <= 0) continue;
        p[b1] = i + .5; p[b2] = j + .5;
        const maxT = lat <= 6.5 ? END : 42;
        const skip = Math.sqrt(Math.max(R * R - lat * lat, 0)), thin = lat < 3.5 ? THIN : lat < 7.5 ? 10 : 8;
        for (const s of [-1, 1]) for (let t = Math.max(1, Math.floor(skip)); t <= maxT; t++) {
          const n = s > 0 ? Math.floor(e[a]) + t : Math.ceil(e[a]) - t, along = n - e[a], d = Math.hypot(along, lat);
          if (d < R || d > maxT) continue;
          const keep = 1 - smooth(2 * Math.log2(d / thin), level(n + c[a]), level(n + c[a]) + 1);
          const fade = side * keep * (1 - smooth(d, maxT * .7, maxT));
          if (fade < .02) continue;
          p[a] = n;
          if (!seen(p[0], p[1], p[2], .5)) continue;
          b.add(p[0], p[1], p[2], AXES[a], this.#opening(...p), this.#phase(...p), -fade);
        }
      }
    }
  }

  /** camera.position is kept inside the home cell; `cell` is the integer cell it stands for */
  update(camera, cell, time, aware) {
    this.uniforms.uTime.value = time;
    camera.updateMatrixWorld();
    this.uniforms.uRot.value.extractRotation(camera.matrixWorld);
    this.uniforms.uInv.value.copy(camera.projectionMatrixInverse);
    const e = camera.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const tanV = Math.tan(camera.fov * Math.PI / 360), half = Math.atan(tanV * Math.hypot(1, camera.aspect));
    const ne = this.uniforms.uNonEuclid.value;
    const sinH = Math.sin(half + ne * 0.14), cosH = Math.cos(half + ne * 0.14), bend = Math.abs(this.uniforms.uBend.value);
    const seen = (x, y, z, r) => {            // view cone, unaffected by the twist
      const dx = x - e.x, dy = y - e.y, dz = z - e.z, along = dx * f.x + dy * f.y + dz * f.z;
      const across = Math.sqrt(Math.max(dx * dx + dy * dy + dz * dz - along * along, 0));
      return across * cosH - along * sinH < r + bend * along * reach(Math.abs(along)) + ne * (2.0 + Math.abs(along) * 0.18);
    };
    for (const b of this.batches) b.n = 0;
    this.uniforms.uPartners.value = this.mode === 'team' && this.teamTex ? this.teamTex : this.partnersTex;
    for (const b of this.rings.slice(0, 3)) { const per = b.mesh.geometry.index.count / MAX, n = this.uniforms.uStrands.value; b.mesh.geometry.setDrawRange(0, per * n); b.tris = per * n / 3; }
    this.tick++; this.time = time; this.eye.copy(e); this.up = up; this.cell = cell;
    this.uniforms.uPx.value = 2 * tanV / innerHeight;
    const q = new THREE.Quaternion(), home = new THREE.Quaternion(), m = new THREE.Matrix4();
    const zero = new THREE.Vector3(), dir = new THREE.Vector3();
    const face = (x, y, z) => {               // neurons turn towards the visitor
      dir.set(e.x - x, e.y - y, e.z - z); m.lookAt(dir, zero, up); q.setFromRotationMatrix(m);
      return aware < 1 ? q.slerpQuaternions(home, q, aware) : q;
    };
    const halos = [], badges = [], R = this.range, D = Math.min(1, .28 + R * .09); // a shorter view also means simpler shapes
    const fine = d => d < .85 * D ? 0 : d < 1.75 * D ? 1 : d < 3.6 * D ? 2 : 3;
    for (const [x, y, z] of this.offsets) {
      const d = Math.hypot(x - e.x, y - e.y, z - e.z);
      if (d > R) continue;
      const phase = this.#phase(x, y, z);
      const { pid, slot } = this.#nodeInfo(x + cell.x, y + cell.y, z + cell.z);
      if (seen(x, y, z, .3)) {
        face(x, y, z);
        this.neurons[fine(d)].add(x, y, z, q, BIG, phase, pid >= 0 ? -(pid + 1) : 1);
        if (slot >= 0) badges.push([d, x, y, z, q.clone(), BIG, phase, slot]);
        if (d < 5) {
          const f = 1 - THREE.MathUtils.smoothstep(d, 3.2, 5);
          halos.push([d, x, y, z, q.clone(), BIG, phase, pid >= 0 ? -(pid + 1 + Math.min(.979, f * .98)) : f]);
        }
      }
      if (d < 4.4 * D && seen(x, y, z, 1.)) this.#branch(2 * x, 2 * y, 2 * z, NODE, fine(d), 2 * D, 4.4 * D, D, pid);
      for (let a = 0; a < 3; a++) {
        const px = x + (a === 0 ? 0 : .5), py = y + (a === 1 ? 0 : .5), pz = z + (a === 2 ? 0 : .5);
        const dp = Math.hypot(px - e.x, py - e.y, pz - e.z);
        // the corridor you look down keeps its strands apart up to the range (own() in shaders.js)
        const own = Math.hypot(a === 0 ? 0 : px - e.x, a === 1 ? 0 : py - e.y, a === 2 ? 0 : pz - e.z) < 1;
        if (dp < R && seen(px, py, pz, .5)) this.rings[dp < 1.2 * D ? 0 : dp < 2.4 * D ? 1 : dp < 4.6 || own ? 2 : 3].add(px, py, pz, AXES[a], this.#opening(px, py, pz), this.#phase(px, py, pz), 1);
        const mx = x + (a === 0 ? .5 : 0), my = y + (a === 1 ? .5 : 0), mz = z + (a === 2 ? .5 : 0);
        if (!seen(mx, my, mz, .8)) continue;
        const dm = Math.hypot(mx - e.x, my - e.y, mz - e.z);
        if (dm < 4.6) {                       // the net repeats itself one scale down
          const s = SMALL * (1 - THREE.MathUtils.smoothstep(dm, 3.4, 4.6)), mph = this.#phase(mx, my, mz);
          face(mx, my, mz);
          this.neurons[fine(dm * 2.2)].add(mx, my, mz, q, s, mph, 1);
          this.#branch(2 * mx, 2 * my, 2 * mz, EDGE[a], fine(dm * 2.2), .8 * D, 2.4 * D, D);
          if (dm < 2.6) halos.push([dm, mx, my, mz, q.clone(), s, mph, 1 - THREE.MathUtils.smoothstep(dm, 1.6, 2.6)]);
        }
      }
    }
    halos.sort((a, b) => b[0] - a[0]);
    for (const h of halos.slice(-this.halos.cap)) this.halos.add(...h.slice(1));
    badges.sort((a, b) => b[0] - a[0]);
    for (const bg of badges.slice(-this.badges.cap)) this.badges.add(...bg.slice(1));
    this.#far(seen);
    for (const b of this.batches) b.flush();
  }
  /** Return the nearest visible partner/team badge or PSNG hub under (ndcX, ndcY), accounting for world twist & bend. */
  pick(ndcX, ndcY, camera) {
    const v = this._pickV, tw = this.uniforms.uTwist.value, bd = this.uniforms.uBend.value, br = this.uniforms.uBreath.value;
    const ne = this.uniforms.uNonEuclid.value, tNow = this.uniforms.uTime.value;
    const px = camera.projectionMatrix.elements[0], py = camera.projectionMatrix.elements[5];
    let best = null, bestD = Infinity;
    const test = (x, y, z, scale, phase, radiusMul, mode, slot) => {
      v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      if (v.z >= -0.02 || -v.z > this.range * 0.92) return;
      const d = -v.z, r = reach(d), a = tw * r, c = Math.cos(a), s = Math.sin(a);
      let vx = c * v.x - s * v.y, vy = s * v.x + c * v.y + bd * d * r;
      if (ne > 0) {
        const sm = Math.min(Math.max(d / 1.8, 0), 1);
        const tn = 0.28 * (sm * sm * (3 - 2 * sm)) + 0.72 * (r / 14);
        const sad = (0.38 * Math.sin(r * 0.30 - tNow * 0.42) + 0.18 * Math.cos(tNow * 0.23)) * tn;
        const lt = (0.50 * Math.log(1 + r * 0.45) + 0.24 * Math.sin(r * 0.24 - tNow * 0.31)) * tn;
        let qx = vx * Math.exp(sad), qy = vy * Math.exp(-sad);
        const lc = Math.cos(lt), ls = Math.sin(lt);
        const rxn = lc * qx - ls * qy, ryn = ls * qx + lc * qy;
        const dn = Math.max(d, 0.65); let sx = rxn / dn, sy = ryn / dn;
        const sl = Math.hypot(sx, sy);
        if (sl > 1e-4) {
          const fk = Math.min(Math.max(sl * 0.85, 1e-4), 2.1);
          const sc = 1 + (0.5 * (Math.exp(fk) - Math.exp(-fk)) / fk - 1) * tn * 0.58;
          sx *= sc; sy *= sc;
        }
        vx += (sx * dn + 0.11 * Math.sin(tNow * 0.26) * d * tn - vx) * ne;
        vy += (sy * dn - 0.08 * Math.cos(tNow * 0.19) * d * tn - vy) * ne;
      }
      v.set(vx, vy, v.z).applyMatrix4(camera.projectionMatrix);
      if (v.z < -1 || v.z > 1) return;
      const radW = scale * (1 + br * 0.055 * Math.sin(this.time * 0.85 - phase * 6.2832)) * radiusMul;
      let rx = (radW / d) * px, ry = (radW / d) * py;
      if (d < this.range * 0.75) { rx = Math.max(rx, 24 / innerWidth); ry = Math.max(ry, 24 / innerHeight); }
      const dx = (ndcX - v.x) / rx, dy = (ndcY - v.y) / ry;
      if (dx * dx + dy * dy <= 1 && d < bestD) {
        bestD = d;
        best = { mode, slot, dist: d, x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
      }
    };
    if ((this.mode === 'partners' || this.mode === 'team') && this.badges.n > 0) {
      const pos = this.badges.iPos.array, data = this.badges.iData.array;
      for (let i = 0; i < this.badges.n; i++) {
        test(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], data[i * 3], data[i * 3 + 1], 0.84 * 1.08, this.mode, Math.round(data[i * 3 + 2]));
      }
    }
    for (const b of this.neurons) {
      const pos = b.iPos.array, data = b.iData.array;
      for (let i = 0; i < b.n; i++) {
        const scale = data[i * 3], ink = data[i * 3 + 2];
        if (scale > 0.2 && ink > 0.5) test(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], scale, data[i * 3 + 1], 0.90, 'psng', 0);
      }
    }
    return best;
  }
  get triangles() { return this.batches.reduce((s, b) => s + b.n * b.tris, 0); }
}
