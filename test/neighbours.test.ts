// What is held against what when a scene is measured: sorted first, so that only neighbours are compared, and yet the same as if each were held against each. Plain Node, with boxes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { beside, overOneAnother, type Body } from '../src/page/sense.ts';

/** Boxes strewn about by a rule that is the same every time: many small ones, some large, a ground under all of them. */
function strewn(n: number, seed: number): Body[] {
  let s = seed; const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647, crowd = { count: 200, name: 'grass' } as unknown as THREE.InstancedMesh; return Array.from({ length: n }, (_, i) => {
    const size = i === 0 ? new THREE.Vector3(30, 0.1, 30) : new THREE.Vector3(r(), r(), r()).multiplyScalar(i % 17 === 0 ? 4 : 0.4), at = i === 0 ? new THREE.Vector3(0, -0.05, 0) : new THREE.Vector3(20 * r() - 10, 2 * r(), 20 * r() - 10), grass = i % 3 === 0 && i > 0;
    return { id: `b${i}`, assembly: `b${i}`, mesh: grass ? crowd : new THREE.Mesh(), instance: grass ? i : -1, box: new THREE.Box3().setFromCenterAndSize(at, size), finite: i % 41 !== 5, backdrop: i % 53 === 7 } as unknown as Body;
  });
}
test('only neighbours are compared, and none that is one is left out', () => {
  for (const seed of [3, 71, 9001]) {
    const all = strewn(400, seed), live = all.filter(b => b.finite); for (const reach of [0.0061, 0.4]) { const got = beside(live, reach, true), want = live.map((a, i) => live.flatMap((b, j) => (j > i && a.box.clone().expandByScalar(reach).intersectsBox(b.box) ? [j] : []))); assert.deepEqual(got, want); assert.ok(want.flat().length > 60, `${want.flat().length} pairs`); }
    // Copies in one crowd are not held against each other, and everything else is.
    const crowds = beside(live, 0.0061), whole = beside(live, 0.0061, true); assert.deepEqual(crowds, whole.map((l, i) => l.filter(j => !(live[i].mesh === live[j].mesh)))); assert.ok(crowds.flat().length < whole.flat().length);
    // Each with a reach of its own: two are near when one of them reaches the other.
    const own = (i: number): number => (i % 7) * 0.05, each = beside(live, own, true); assert.deepEqual(each, live.map((a, i) => live.flatMap((b, j) => (j > i && a.box.clone().expandByScalar(Math.max(own(i), own(j))).intersectsBox(b.box) ? [j] : []))));
    const over = overOneAnother(all); all.forEach((a, i) => { const want = !a.finite || a.backdrop ? [] : all.filter(b => b !== a && b.finite && !b.backdrop && b.box.min.x <= a.box.max.x + 0.01 && b.box.max.x >= a.box.min.x - 0.01 && b.box.min.z <= a.box.max.z + 0.01 && b.box.max.z >= a.box.min.z - 0.01), got = over[i].filter(b => b.box.min.x <= a.box.max.x + 0.01 && b.box.max.x >= a.box.min.x - 0.01 && b.box.min.z <= a.box.max.z + 0.01 && b.box.max.z >= a.box.min.z - 0.01); assert.deepEqual(got.map(b => b.id), want.map(b => b.id)); });
  }
});
