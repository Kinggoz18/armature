// The mouth of a tunnel in a hillside, in plain Node: how the land lies about it, what covers the way in, and which words mean which view of a hollow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ground } from '../src/page/nature/ground.ts';
import { Mouth } from '../src/page/nature/mouth.ts';

const tones: [[number, number, number], [number, number, number]] = [[0.4, 0.37, 0.3], [0.27, 0.24, 0.2]];
/** How high and how wide a heap reaches, seen from before the mouth. */
const reach = (m: Mouth, h: { geometry(): { getAttribute(n: string): { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } }, near = Infinity) => { const P = h.geometry().getAttribute('position'); let top = -Infinity, side = 0, back = Infinity; for (let i = 0; i < P.count; i++) { const [l, t] = m.seen(P.getX(i), P.getZ(i)); assert.ok(Number.isFinite(P.getY(i)) && Number.isFinite(l + t), 'every corner is somewhere'); back = Math.min(back, t); if (Math.abs(l) > near) continue; top = Math.max(top, P.getY(i)); side = Math.max(side, Math.abs(l)); } return { top, side, back }; };

test('a tunnel is seen from outside: level until it is known where it lies, then a hill with a level way into it and a lid over that', () => {
  const g = new Ground({ relief: { kind: 'tunnel', wide: 6, height: 6 } as never }, 4), m = g.mouth!; assert.ok(m, 'there is a mouth'); assert.equal(g.cave, null); assert.ok(Math.abs(g.height(3, -30)) < 0.6, 'before it is known where, nothing rises');
  for (const way of [0, 0.7, -2]) { m.put(2, -5, way); const at = (l: number, t: number): number => { const [x, z] = m.place(l, t); return g.height(x, z); }; for (const t of [-12, -6, -2, 0.5, 4, 15]) for (const l of [-2.4, 0, 2.4]) assert.ok(Math.abs(at(l, t)) < 0.35, `the way is level at ${l}, ${t}: ${at(l, t).toFixed(2)}`); assert.ok(at(9, -6) > 6.5 && at(-9, -6) > 6.5, 'the hill stands to both sides of it'); assert.ok(at(0, -m.deep - 6) > 8, 'and behind it'); const lid = reach(m, m.lid()); assert.ok(lid.top > 7 && lid.side > m.half + 1, 'the way in is covered'); }
});
test('what stands round the mouth leaves it open and reaches over the hill behind it, whatever it is made of', () => {
  for (const made of ['stone', 'brick', 'concrete']) { const m = new Mouth({ wide: 5, height: 5, mouth: made }, 'tunnel', 7); m.put(0, 0, 0); const w = m.wall(tones), r = reach(m, w); assert.ok(r.top > m.top, `${made}: higher than the earth behind it`); assert.ok(r.side >= m.edge, 'as wide as the way that was cut'); assert.ok(w.triangles < 40_000, `${made}: ${w.triangles} triangles`); const P = w.geometry().getAttribute('position'); for (let i = 0; i < P.count; i++) assert.ok(!(Math.abs(P.getX(i)) < 2.2 && P.getY(i) > 0.3 && P.getY(i) < 2.8), 'nothing stands in the opening'); assert.ok(reach(m, m.lining(tones)).back < -4, 'one looks into it'); }
  for (const word of ['mine', 'cave']) { const m = new Mouth({}, word, 3); m.put(0, 0, 0.4); assert.ok(m.bare); assert.ok(reach(m, m.hole(tones)).top > m.high, 'rock over the opening'); assert.ok(m.frames(tones).triangles > 0); }
});
test('it is wide enough for what comes out, and grows dark behind', () => {
  const m = new Mouth({}, 'tunnel', 1); m.fit(9, 8); assert.ok(m.half * 2 > 9.4 && m.high > 8.2); const s = new Mouth({ wide: 6, height: 5 }, 'tunnel', 1); s.fit(2.6, 3.6); assert.deepEqual([s.half * 2, s.high], [6, 5], 'what was said is kept where that is room enough');
  m.put(0, 0, 0); const d = m.dark(); let left = 1; for (let i = 3; i < d.color.length; i += 16) { assert.ok(d.color[i] >= 0 && d.color[i] <= 1); left *= 1 - d.color[i]; } assert.equal(left, 0, 'at its end no light is left'); assert.ok(d.position[2] < d.position[d.position.length - 1], 'the furthest sheet is drawn first');
});
test('the words say from where a hollow is seen', () => {
  const of = (relief: object | string) => { const g = new Ground({ relief: relief as never }, 1); return g.mouth ? 'outside' : g.cave ? 'inside' : 'none'; }; assert.equal(of('tunnel'), 'outside'); assert.equal(of({ kind: 'tunnel', opening: 'end' }), 'inside'); assert.equal(of({ kind: 'mine', opening: 'front' }), 'outside'); assert.equal(of('mine'), 'inside'); assert.equal(of('cave'), 'inside'); assert.equal(of({ kind: 'cave', seen: 'outside' }), 'outside'); assert.equal(of({ kind: 'tunnel', seen: 'inside' }), 'inside'); assert.equal(of('cave-mouth'), 'outside'); assert.equal(of('rolling'), 'none');
});
