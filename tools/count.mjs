// Counts instances and triangles per batch at a few views, without a browser: node tools/count.mjs
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { Net } from '../src/world.js';
import { pose } from '../src/journey.js';

globalThis.innerHeight = 800;
const meta = JSON.parse(readFileSync('src/generated/neuron.json', 'utf8'));
const b64 = readFileSync('src/generated/neuron.bin').toString('base64');
globalThis.atob ??= s => Buffer.from(s, 'base64').toString('binary');
for (const range of [8, 5]) {
  const net = new Net({ neuronB64: b64, neuronMeta: meta, ink: null, range });
  const cam = new THREE.PerspectiveCamera(range === 8 ? 62 : 82, range === 8 ? 1.6 : .5, .015, 250);
  cam.updateProjectionMatrix();
  const world = new THREE.Vector3(), cell = new THREE.Vector3(), q = new THREE.Quaternion();
  for (const t of [3, 24, 40, 60]) {
    pose(t, world, q); cell.set(Math.floor(world.x), Math.floor(world.y), Math.floor(world.z));
    cam.position.copy(world).sub(cell); cam.quaternion.copy(q);
    const t0 = performance.now(); net.update(cam, cell, t, 1); const ms = performance.now() - t0;
    const k = (net.triangles / 1e3).toFixed(0), farK = (net.far.n * net.far.tris / 1e3).toFixed(0);
    console.log(`range ${range} t=${t}: ${k}k tris total, far rings ${net.far.n} (${farK}k tris), update ${ms.toFixed(1)} ms`);
  }
}
