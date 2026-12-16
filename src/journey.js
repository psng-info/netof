import * as THREE from 'three';
// The flight stays in the open corridors through cell centres. It ends exactly one
// lattice translation from where it began, so the loop has no visible cut.
const K = [ // seconds, position, look direction, up
  [0,  [.38, .38, .38],[-1, -1, -1],  [0, 1, 0]],
  [8,  [.41, .41, .44],[-1, -1, -1.05],[0, 1, 0]],
  [15, [.5, .5, 1.5],  [0, 0, -1],    [0, 1, 0]],
  [24, [.5, .5, 4.5],  [0, 0, -1],    [1, 0, 0]],
  [30, [.5, .5, 5.5],  [.5, 0, -1],   [1, .9, 0]],
  [35, [1.5, .5, 5.5], [1, 0, -.15],  [0, 1, 0]],
  [47, [5.5, .5, 5.5], [1, 0, 0],     [0, 1, 0]],
  [52, [6.5, .5, 5.5], [1, .6, 0],    [-.6, 1, 0]],
  [57, [6.5, 1.5, 5.5],[0, 1, 0],     [-1, 0, 0]],
  [63, [6.5, 3.6, 5.5],[0, 1, 0],     [0, 0, 1]],
  [69, [6.5, 5.6, 5.5],[0, 1, 0],     [1, 0, 0]],
  [75, [6.5, 6.5, 5.6],[-1, .2, -.1], [.2, 1, 0]],
  [82, [6.38, 6.38, 6.38],[-1, -1, -1],  [0, 1, 0]],
].map(([t, p, d, u]) => {
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...d), new THREE.Vector3(...u));
  return { t, p: new THREE.Vector3(...p), q: new THREE.Quaternion().setFromRotationMatrix(m) };
});
export const LOOP = K.at(-1).t;
const STEP = K.at(-1).p.clone().sub(K[0].p).round(), W = [1, 6, 15, 20, 15, 6, 1];

function raw(t, p, q) {
  const n = Math.floor(t / LOOP), s = t - n * LOOP;
  let i = 0; while (i < K.length - 2 && K[i + 1].t <= s) i++;
  const a = K[i], b = K[i + 1], u = (s - a.t) / (b.t - a.t);
  p.lerpVectors(a.p, b.p, u).addScaledVector(STEP, n); q.slerpQuaternions(a.q, b.q, u);
}
const p = new THREE.Vector3(), q = new THREE.Quaternion();
/** Smooth pose at time t, averaging nearby samples so turns have no corners. */
export function pose(t, outP, outQ) {
  const acc = [0, 0, 0, 0], ref = new THREE.Quaternion(); outP.set(0, 0, 0); raw(t, p, ref);
  for (let i = 0; i < 7; i++) {
    raw(t + (i - 3) * .95, p, q); const w = W[i] / 64, s = q.dot(ref) < 0 ? -w : w;
    outP.addScaledVector(p, w); acc[0] += q.x * s; acc[1] += q.y * s; acc[2] += q.z * s; acc[3] += q.w * s;
  }
  outQ.set(...acc).normalize();
}
