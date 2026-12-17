import * as THREE from 'three';

const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

/** Decode the sculpted logo (see tools/sculpt.py) into one geometry per detail level. */
export function neuronLods(b64, meta) {
  const buf = fromB64(b64);
  return meta.lods.map(({ verts, tris, offset }) => {
    const q = new Int16Array(buf, offset, verts * 4), n = new Int8Array(buf, offset + verts * 8, verts * 4);
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3);
    for (let i = 0; i < verts; i++) for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = q[i * 4 + k] / 32767 * meta.ext; nor[i * 3 + k] = n[i * 4 + k] / 127;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aNormal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, offset + verts * 12, tris * 3), 1));
    return g;
  });
}

/** A ring of neurons wound into a helix, shaped in the shader: position = (way around, side of the tube, strand number). */
export function helixGeometry({ seg, sides, strands }) {
  const pos = [], index = [];
  for (let k = 0; k < strands; k++) {            // strand after strand, so the draw range decides how many there are
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) for (let j = 0; j < sides; j++) {
      pos.push(i / seg, j / sides, k);
      const j1 = (j + 1) % sides, A = base + i * sides + j, C = base + i * sides + j1;
      if (i < seg) index.push(A, A + sides, C, C, A + sides, C + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index); return g;
}

export function haloGeometry() {
  const g = new THREE.RingGeometry(.02, 1.06, 48, 6);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  return g;
}

/** Smooth 3D domed medallion + tapered outer motif skirt so partner & team emblems integrate with neuron branches. */
export function badgeGeometry() {
  const R = .84, RC = .52, h = .08, z0 = .25, segs = 48, rings = 8;
  const pos = [0, 0, z0 + h], nor = [0, 0, 1], index = [];
  for (let i = 1; i <= rings; i++) {
    const r = R * i / rings;
    let z, kr;
    if (r <= RC) {
      const u = r / RC;
      z = z0 + h * (1 - u * u);
      kr = 2 * h / (RC * RC);
    } else {
      const s = (r - RC) / (R - RC);
      z = z0 - .19 * s * s * (3 - 2 * s);
      kr = (.19 * 6 * s * (1 - s) / (R - RC)) / r;
    }
    for (let j = 0; j < segs; j++) {
      const th = j / segs * Math.PI * 2, x = r * Math.cos(th), y = r * Math.sin(th);
      const nx = kr * x, ny = kr * y, nl = Math.hypot(nx, ny, 1);
      pos.push(x, y, z); nor.push(nx / nl, ny / nl, 1 / nl);
    }
  }
  const idx = (i, j) => 1 + (i - 1) * segs + (j % segs);
  for (let j = 0; j < segs; j++) index.push(0, idx(1, j), idx(1, j + 1));
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = idx(i, j), b = idx(i, j + 1), c = idx(i + 1, j), d = idx(i + 1, j + 1);
    index.push(a, c, d, a, d, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aNormal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}
