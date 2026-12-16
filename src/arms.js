import * as THREE from 'three';

/**
 * The long branches of a logo, grown on into the helices. Each one starts inside the branch it continues,
 * with that branch's width and direction, swings through space in a single curve, and arrives along a strand
 * of a ring-shaped helix: from there on it is that strand.
 */
export const PORTAL = .37, HELIX = .026;         // radius of a ring, and of the helix that runs around it
export const LAND = .8;                          // share of an arm after which it lies exactly on its strand

// In-plane axes of an opening whose normal is x, y or z, as [component, sign]
const E1 = [[2, -1], [0, 1], [0, 1]], E2 = [[1, 1], [2, -1], [1, 1]];

/** Every place where an arm can join a helix: opening (offset, normal), angle, direction around it. */
function landings(openings, spread) {
  const out = [];
  for (const { off, axis } of openings) for (const sign of [-1, 1]) {
    const [c1, s1] = E1[axis], [c2, s2] = E2[axis], angle = Math.atan2(-off[c2] * s2, -off[c1] * s1), a = angle + sign * spread;
    const d = [...off]; d[c1] += s1 * Math.cos(a) * PORTAL; d[c2] += s2 * Math.sin(a) * PORTAL;
    const l = Math.hypot(...d); out.push({ off, axis, angle, sign, dir: d.map(v => v / l) });
  }
  return out;
}
const unit = (a, v) => [0, 1, 2].map(i => i === a ? v : 0);
// around a node: the twelve openings that meet there
const node = []; for (let a = 0; a < 3; a++) for (const s of [-.5, .5]) for (const t of [-.5, .5]) { const o = [0, 0, 0]; o[(a + 1) % 3] = s; o[(a + 2) % 3] = t; node.push({ off: o, axis: a }); }
export const NODE = landings(node, .55);
// around the middle of an edge: the four openings beside it
export const EDGE = [0, 1, 2].map(g => landings([1, 2].flatMap(k => [-.5, .5].map(s => ({ off: unit((g + k) % 3, s), axis: (g + 3 - k) % 3 }))), .6));

/** One arm as a half round that always shows its front: position = (along, across, 0). */
export function armGeometry({ seg, across }) {
  const pos = [], index = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= across; j++) {
    pos.push(i / seg, j / across * 2 - 1, 0);
    if (i < seg && j < across) { const a = i * (across + 1) + j, c = a + across + 1; index.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index); return g;
}

/** Instance: start+radius, direction+pulse phase, opening+normal, (landing angle, arc, radius, strand 0 to 1), (share, waves, seed, fade) */
export const STRIDE = 20;
export class ArmBatch {
  constructor(geometry, material, capacity) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geometry.index;
    for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    this.cap = capacity; this.n = 0; this.tris = geometry.index.count / 3;
    this.data = new Float32Array(capacity * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE); this.buffer.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iD', 'iC', 'iR', 'iS'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false;
  }
  add(src) { if (this.n < this.cap) this.data.set(src, this.n++ * STRIDE); }
  flush() {
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.n * STRIDE); this.buffer.needsUpdate = true;
  }
}

/** Point of the ring in row g at the given angle, written to P */
export const P = [0, 0, 0];
export function landing(g, angle, r) {
  const a = g[11], [c1, s1] = E1[a], [c2, s2] = E2[a];
  P[0] = g[8]; P[1] = g[9]; P[2] = g[10]; P[c1] += s1 * Math.cos(angle) * r; P[c2] += s2 * Math.sin(angle) * r;
}
const G = [0, 0, 0];
/** Middle line of the arm stored at d[o], without the winding; the shader's `along` in plain numbers, u up to LAND. */
export function armPoint(d, o, u, out) {
  const a = d[o + 11], [c1, s1] = E1[a], [c2, s2] = E2[a], r = d[o + 14], C = Math.cos(d[o + 12]), S = Math.sin(d[o + 12]), T = d[o + 13] * LAND * r;
  const s = Math.min(1, u / LAND), q = 1 - s, h0 = (1 + 2 * s) * q * q, h1 = s * q * q, h2 = s * s * (3 - 2 * s), h3 = -s * s * q, l = Math.abs(T);
  for (let c = 0; c < 3; c++) { out[c] = d[o + c] * h0 + d[o + 4 + c] * l * h1 + d[o + 8 + c] * h2; G[c] = 0; }
  G[c1] += s1 * (C * r * h2 - S * T * h3); G[c2] += s2 * (S * r * h2 + C * T * h3);
  for (let c = 0; c < 3; c++) out[c] += G[c];
  return out;
}
/** Offset from p to the nearest arm in a batch, written to `out`. Returns its distance. */
export function nearestArm(batch, p, out, best = Infinity, steps = 8) {
  const d = batch.data, a = [0, 0, 0], b = [0, 0, 0]; best *= best;
  for (let i = 0; i < batch.n; i++) {
    const o = i * STRIDE; if (d[o + 16] < .3) continue;
    for (let s = 0; s <= steps; s++) {
      armPoint(d, o, s / steps * LAND, b); b[0] -= p.x; b[1] -= p.y; b[2] -= p.z;
      if (s) {
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l = ex * ex + ey * ey + ez * ez || 1e-9;
        const t = Math.min(1, Math.max(0, -(a[0] * ex + a[1] * ey + a[2] * ez) / l));
        const x = a[0] + ex * t, y = a[1] + ey * t, z = a[2] + ez * t, q = x * x + y * y + z * z;
        if (q < best) { best = q; out.set(x, y, z); }
      }
      a[0] = b[0]; a[1] = b[1]; a[2] = b[2];
    }
  }
  return Math.sqrt(best);
}
