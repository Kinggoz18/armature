// Water round everything, in plain Node: an open sea has no ground and stands level with the middle, an island has sea on every side, and what is said to be in a river or a shallow pool stands on its bed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ground, isOpen } from '../src/page/nature/ground.ts';
import { churn, thrown } from '../src/page/nature/churn.ts';

const at = (water: object, more: object = {}, amid: [number, number][] | null = null): Ground => { const g = new Ground({ relief: 'level', water: water as never, ...more }, 5); if (amid) { g.amid = amid; g.face(0, [0, 0]); } return g; };

test('an open sea has no ground, and its swell grows with what is said of the waves', () => {
  for (const w of [{ kind: 'open sea' }, { kind: 'ocean' }, { kind: 'sea', open: true }, { kind: 'sea', side: 'all' }]) { const g = at(w); assert.ok(g.open, JSON.stringify(w)); assert.ok(g.floor(3, 4) < -5, 'no ground near its surface'); }
  const high = (waves: number): number => { const g = at({ kind: 'sea', open: true, waves }); let lo = 0, hi = 0; for (let x = -90; x < 90; x += 1.7) for (let z = -90; z < 90; z += 1.7) { const y = g.height(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
  assert.equal(high(0), 0, 'a mirror'); assert.ok(high(0.3) > 0.15 && high(0.3) < 0.9, 'a breeze'); assert.ok(high(1) > 3 && high(1) < 7, 'a storm'); assert.ok(!at({ kind: 'sea' }).open, 'a sea alone has a shore');
});
test('land with the sea on all sides is an island', () => {
  assert.ok(isOpen({ kind: 'sea', side: 'all' }, false)); assert.ok(!isOpen({ kind: 'sea', side: 'all' }, true)); const g = at({ kind: 'sea', side: 'all', from: 12 }, { covered: true }); assert.ok(!g.open); assert.ok(g.water!.edge(0, 0) > 5, 'dry in the middle'); for (let a = 0; a < 6.2; a += 0.4) assert.ok(g.water!.edge(22 * Math.sin(a), 22 * Math.cos(a)) < 0 && g.height(26 * Math.sin(a), 26 * Math.cos(a)) < g.water!.level, 'and the sea round it');
});
test('what stands in the middle of a river or a shallow pool stands on its bed, and its banks are higher', () => {
  const pool = at({ kind: 'shallows', side: 'middle', wide: 6, deep: 0.4 }), w = pool.water!; assert.ok(w.wade); assert.equal(w.level, 0.4); assert.ok(Math.abs(pool.height(0, 0)) < 0.05); assert.ok(w.edge(8, 0) > 0 && pool.height(12, 0) > 0.4, 'dry beside it'); assert.ok(!at({ kind: 'shallows', deep: 0.4 }).water!.wade, 'without a width it goes on to the horizon');
  const run = at({ kind: 'river', side: 'middle', wide: 18 }, {}, [[-8, 20], [0, 5], [8, -8]]), r = run.water!; assert.ok(r.wade); for (const [x, z] of run.amid!) { assert.ok(r.edge(x, z) < -2, 'it runs along the row of what stands in it'); assert.ok(run.height(x, z) < 0.05); } assert.ok(!at({ kind: 'river', side: 'left' }, {}, [[0, 0]]).water!.wade, 'beside the middle it is an ordinary river');
});
test('a hull that goes leaves white water behind it and not before it, and a leap a ring of it', () => {
  const c = churn([{ x: 0, z: 0, way: 0, long: 20, beam: 5, fast: 1 }], [], 3)!, D = c.map.image.data as unknown as Uint16Array, foam = (x: number, z: number): number => { const i = Math.floor((x - c.at[0]) * c.at[2] * 512), j = Math.floor((z - c.at[1]) * c.at[2] * 512); let m = 0; for (let e = -3; e < 4; e++) for (let f = -3; f < 4; f++) m = Math.max(m, D[4 * ((j + e) * 512 + i + f)]); return m; };
  assert.ok(foam(0, -18) > 0, 'behind'); assert.equal(foam(0, 13.5), 0, 'before'); assert.equal(foam(12, 6), 0, 'beside the bow'); assert.equal(churn([], [], 1), null); assert.ok(thrown([], [{ x: 0, z: 0, r: 0.5, k: 1 }], () => 0, 1).triangles > 1000);
});
