import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flatPlace } from '../src/page/footing.ts';

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, z); m.updateMatrixWorld(true); return m; };
/** A bed of planks with gaps between them, closed off in front by a thin high wall. */
const bed = (): THREE.Group => { const g = new THREE.Group(); for (let i = 0; i < 8; i++) g.add(box(0.16, 0.04, 2, -0.7 + i * 0.2, 0.68, -1)); g.add(box(1.6, 0.9, 0.04, 0, 1.15, 0)); g.updateMatrixWorld(true); return g; };

test('what is put half over an edge is set down flat beside it, and clear of what stands there', () => {
  const on = bed(), crate = box(0.5, 0.4, 0.5, 0, 1.8, -0.1), by = flatPlace(crate, on, 1.6)!; assert.ok(by, 'it is moved'); crate.position.add(by); crate.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(crate);
  assert.ok(Math.abs(b.min.y - 0.7) < 0.001, `it stands at ${b.min.y}`); assert.ok(b.max.z < -0.02, `it is clear of the wall: ${b.max.z}`); assert.ok(b.max.z > -0.25, 'and no further from it than it has to be');
});
test('what stands well stays where it is: on planks, half over the edge of a table, on a shelf with a board above', () => {
  assert.equal(flatPlace(box(0.4, 0.3, 0.4, 0.05, 0.85, -1), bed(), 0.7), null);
  const low = box(0.4, 0.3, 0.4, 0.05, 0.85, -0.2), off = flatPlace(low, bed(), 0.7)!; assert.ok(off && Math.abs(off.y) < 0.002 && off.z < -0.02 && off.z > -0.2, 'but not in the wall that closes the bed off, however high it is');
  const table = box(1.6, 0.04, 0.8, 0, 0.72, 0); assert.equal(flatPlace(box(0.14, 0.24, 0.14, 0.78, 0.86, 0), table, 0.74), null);
  const shelf = new THREE.Group(); shelf.add(box(1, 0.03, 0.3, 0, 0.5, 0), box(1, 0.03, 0.3, 0, 1, 0)); shelf.updateMatrixWorld(true); assert.equal(flatPlace(box(0.1, 0.2, 0.1, 0, 0.615, 0), shelf, 0.515), null);
  assert.equal(flatPlace(box(0.1, 0.2, 0.1, 0, 1.9, 0), table, 0.74), null, 'what hangs above it does not stand on it');
});
test('beside what it was put on there is nothing to stand on: nothing at all is no level place, however even', () => {
  // A plate whose whole floor slopes: nowhere on it is flat enough for the cake, and round it there is only air.
  const plate = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.05, 0.012), new THREE.Vector2(0.13, 0.1)], 32)); (plate.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; plate.updateMatrixWorld(true);
  const cake = box(0.18, 0.09, 0.18, -0.03, 0.055, -0.03), by = flatPlace(cake, plate, 0.01); assert.ok(!by || by.y > -0.2, `it is moved ${by?.y} m up`);
});
