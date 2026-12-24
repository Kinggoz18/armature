// What falls lies on what stands in the open, in plain Node: on what faces up and is seen from the sky, thinner where that slopes, nowhere underneath.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { fromSky, lain, lieOf, littered, spread } from '../src/page/nature/lying.ts';

const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0): THREE.Mesh => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial()); m.position.set(x, y, z); m.rotation.z = tilt; m.updateMatrixWorld(true); return m; };
const sky = (l: THREE.Mesh[], turn = 0, cell = 0.03) => { const b = spread(l, turn), e = 9 * cell; return { b: { a0: b.a0 - e, a1: b.a1 + e, b0: b.b0 - e, b1: b.b1 + e }, k: fromSky(l, turn, cell, { a0: b.a0 - e, a1: b.a1 + e, b0: b.b0 - e, b1: b.b1 + e }) }; };
const corners = (g: THREE.BufferGeometry): THREE.Vector3[] => { const P = g.getAttribute('position'); return Array.from({ length: P.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i)); };

test('snow lies on a table top, thick in its middle and thin at its edge, and not under it or on its legs', () => {
  for (const turn of [0, 0.6]) { const parts = [box(1.4, 0.04, 0.8, 0, 0.72, 0), box(0.06, 0.7, 0.06, 0.6, 0.35, 0.3), box(0.5, 0.04, 0.3, 0, 0.3, 0)]; const g = new THREE.Group(); g.add(...parts); g.rotation.y = turn; g.updateMatrixWorld(true); const { k } = sky(parts, turn), { heap, area } = lain(k, null, { kind: 'snow', amount: 0.5 }, 3); assert.ok(heap.triangles > 200); const P = corners(heap.geometry()); assert.ok(P.every(p => p.y > 0.7), 'nothing on the shelf under it'); const top = Math.max(...P.map(p => p.y)); assert.ok(top > 0.78 && top < 0.95, `as thick as snow is: ${(top - 0.74).toFixed(3)}`); assert.ok(area > 0.9 && area < 1.2, `over the whole top: ${area.toFixed(2)}`); const q = new THREE.Vector3(); for (const p of P) { q.copy(p).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn); assert.ok(Math.abs(q.x) < 0.75 && Math.abs(q.z) < 0.45, 'and not beyond it'); if (Math.abs(q.x) > 0.71) assert.ok(p.y < 0.8, 'thin at the edge'); } const N = heap.geometry().getAttribute('normal'); for (let i = 0; i < N.count; i++) assert.ok(N.getY(i) > 0, 'it faces up'); }
});
test('it slides off what is steep, keeps off what stands under something, and lies against a wall', () => {
  const on = (t: number): number => { const l = [box(2, 0.05, 1, 0, 1, 0, t)], { area } = lain(sky(l).k, null, { kind: 'snow', amount: 0.5 }, 1); return area; }; assert.ok(on(0.2) > 1.8, 'a gentle slope is covered'); assert.ok(on(1) < 0.4, 'a steep one hardly'); assert.ok(on(1.35) < 0.08, 'a wall only on its top edge');
  const bench = [box(1.6, 0.05, 0.5, 0, 0.45, 0)], s = sky(bench), roof = [box(1, 0.05, 2, -0.5, 2.4, 0)], over = fromSky(roof, 0, 0.03, s.b).top, P = corners(lain(s.k, over, { kind: 'snow', amount: 0.5 }, 1).heap.geometry()); assert.ok(P.length > 50 && P.every(p => p.x > -0.05), 'only what is under the open sky');
  const step = [box(1, 1, 1, 0, 0.5, 0), box(1, 0.3, 1, 1, 0.15, 0)], Q = corners(lain(sky(step).k, null, { kind: 'snow', amount: 0.5 }, 1).heap.geometry()).filter(p => p.y < 0.6 && Math.abs(p.z) < 0.2 && p.x < 0.58); assert.ok(Math.max(...Q.map(p => p.y)) > 0.36, 'it is not thinner at the foot of the wall');
});
test('moss is thin, dust thinner, leaves lie one by one, and glass that is wiped stays clear', () => {
  const l = [box(2, 0.1, 2, 0, 1, 0)], { k } = sky(l), high = (kind: 'moss' | 'dust' | 'sand'): number => Math.max(...corners(lain(k, null, { kind, amount: 0.8 }, 2).heap.geometry()).map(p => p.y)) - 1.05; assert.ok(high('moss') < 0.04 && high('dust') < 0.01 && high('sand') < 0.06); assert.ok(littered(k, null, 0.5, 2, [[0.4, 0.2, 0.05]]).heap.triangles > 300); l[0].name = 'car-glass'; assert.equal(lain(sky(l).k, null, { kind: 'snow', amount: 0.2 }, 2).heap.triangles, 0); assert.ok(lain(sky(l).k, null, { kind: 'snow', amount: 0.8 }, 2).heap.triangles > 0);
});
test('what is said to lie on a thing is understood', () => {
  assert.deepEqual(lieOf({ snow: 0.4 }), [{ kind: 'snow', amount: 0.4 }]); assert.deepEqual(lieOf({ covered: 'moss' }), [{ kind: 'moss', amount: 0.5 }]); assert.deepEqual(lieOf({ covered: { kind: 'autumn leaves', amount: 0.8 } }), [{ kind: 'leaves', amount: 0.8 }]); assert.deepEqual(lieOf({ covered: ['snow', 'ivy'] })?.map(q => q.kind), ['snow', 'ivy']); assert.deepEqual(lieOf({ snow: false }), [{ kind: 'snow', amount: 0 }]); assert.equal(lieOf({}), null); assert.equal(lieOf({ covered: 'chocolate' }), null);
});

test('moss that has grown right over a thing covers its sides as well as its top, and lies close on it', async () => {
  const { coat } = await import('../src/page/nature/lying.ts'), post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.4)), h = coat([post], 0.95, 1, 3, 12_000), g = h.geometry(), P = g.getAttribute('position'), side = [0, 0, 0]; for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)), y = P.getY(i), z = Math.abs(P.getZ(i)); if (y > 0.502) side[0]++; else if (x > 0.202) side[1]++; else if (z > 0.202) side[2]++; assert.ok(x < 0.27 && z < 0.27 && y < 0.57, 'close on it'); } assert.ok(side.every(n => n > 60), `top and sides: ${side}`); assert.ok(h.triangles > 2000 && h.triangles < 20_000, `${h.triangles}`);
});
