// One great wave in the sea, in plain Node: that the middle of the place lies on its face, that it curls over where it breaks and not where it is still open, and that its water gives way to what rides it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ground } from '../src/page/nature/ground.ts';
import { Breaker, isGreat } from '../src/page/nature/wave.ts';

/** How far its cut reaches back under itself at a place along it: 0 where it stands open. */
const curl = (b: Breaker, a: number): number => { const c = b.cut(a); let far = -Infinity, over = 0; for (const [p, y] of c) { if (p > far) far = p; else if (y > 0.05) over = Math.max(over, far - p); } return over; };

test('what is in the middle is on the face of the wave, wherever it lies and whichever way it runs', () => {
  const g = new Ground({ relief: 'level', water: { kind: 'sea', breaking: true, height: 4 } as never }, 3), b = g.breaker!; assert.ok(b); assert.equal(b.high, 4);
  for (const [x, z, way, along] of [[0, 0, 0, 1], [2, -3, 0.8, -1], [-5, 1, -2.4, 1]] as [number, number, number, 1 | -1][]) { b.put(x, z, way, along); assert.ok(Math.abs(g.height(x, z)) < 0.06, 'the middle is at 0, where things are put'); const s = Math.sin(way), c = Math.cos(way); assert.ok(g.height(x + s, z + c) < -0.3 && g.height(x - s, z - c) > 0.3, 'before it the water falls, behind it it rises'); assert.ok(Math.abs(g.height(x + 13 * s, z + 13 * c) - b.level) < 0.05, 'far before it lies the sea'); assert.ok(g.floor(x, z) < b.level - 5, 'and the ground far below'); }
});
test('it goes over behind whoever rides it and stands open before them', () => {
  const b = new Breaker({ height: 5 }, 1); assert.ok(curl(b, 6) < 0.05, 'open before them'); assert.ok(curl(b, -1.6) > 0.8, 'curled right over behind them'); assert.ok(curl(b, -5) < curl(b, -1.6), 'come down beyond that');
  const high = (a: number): number => Math.max(...b.cut(a).map(q => q[1])); assert.ok(high(0) > 0.9 && high(-6) < 0.6 && high(12) < 0.6, 'and it runs out to both sides'); assert.ok(b.skin().triangles < 60_000);
});
test('it lies lower for a boat, and it may still be coming', () => {
  const b = new Breaker({ height: 6 }, 1), was = b.level; b.sit(0.12); assert.ok(b.level > was, 'lower on its face the sea lies nearer under one'); const c = new Breaker({ height: 6, from: 8 }, 1); assert.equal(Math.abs(c.level), 0); assert.ok(Math.abs(c.height(0, 0)) < 0.12, 'the middle is on the flat sea'); const s = Math.sin(c.way), k = Math.cos(c.way); let top = 0; for (let d = 0; d < 20; d += 0.2) top = Math.max(top, c.height(-s * d, -k * d)); assert.ok(top > 4, 'it stands behind the middle');
});
test('its water gives way to a board, and the wall behind the board stays', () => {
  const b = new Breaker({ height: 3.6 }, 2); b.put(0, 0, 0, 1); b.rider = true; const at = (h: ReturnType<Breaker['skin']>, x: number, z: number): number => { const P = h.geometry().getAttribute('position'); let y = -Infinity; for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - x, P.getZ(i) - z) < 0.17 && /* the face, not the lip over it */ P.getY(i) < 1.2) y = Math.max(y, P.getY(i)); return y; };
  const free = b.skin(); b.hulls.push({ x: 0, y: -0.1, z: 0, long: 2, wide: 0.5, turn: Math.PI / 2, lean: [0, -0.3] }); const under = b.skin(); assert.ok(at(under, 0.2, -0.1) < at(free, 0.2, -0.1) - 0.05, 'under the board it lies lower'); assert.ok(Math.abs(at(under, 0, -0.75) - at(free, 0, -0.75)) < 1e-6, 'behind it as it was');
});
test('the words say it: a wave, surf, a swell are one, a sea with waves is not', () => {
  for (const w of ['wave', 'surf', { kind: 'sea', breaking: true }, { kind: 'big wave' }]) assert.ok(isGreat(w), JSON.stringify(w)); for (const w of ['sea', { kind: 'sea', waves: 0.9 }, { kind: 'lake' }, undefined]) assert.ok(!isGreat(w)); assert.equal(new Ground({ relief: 'level', water: { kind: 'sea', waves: 1 } as never }, 1).breaker, null);
});
