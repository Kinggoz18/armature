// Whose face it is: how people differ (src/page/people/kin.ts), without a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faceOf, type Face } from '../src/page/people/head.ts';
import { bendOf, heritageOf, kinOf, slantOf } from '../src/page/people/kin.ts';
import type { V3 } from '../src/page/people/field.ts';

const face = (o: Partial<Face> = {}): Face => ({ width: 1, length: 1, jaw: 1, chin: 1, cheekbones: 1, cheeks: 1, nose: { length: 1, width: 1, bridge: 1, tip: 0, bump: 0, size: 1 }, lips: 1, mouth: 1, brow: 1, eyes: { size: 1, color: '#333', tilt: 0, open: 1, fold: 0.3, apart: 1, deep: 1 }, ears: 1, earsOut: 0, age: 30, woman: 0, child: 0, fat: 0.3, smile: 0, gape: 0, teeth: 0, frown: 0, press: 0, squint: 0, lift: 0, sad: 0, asym: 0, ...o });
const kin = (seed: number, o: Partial<Parameters<typeof kinOf>[1]> = {}) => kinOf(seed, { said: null, light: 0.5, set: new Set<string>(), own: 1.2, child: 0, ...o });
const off = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const KINDS = [face(), face({ woman: 1 }), face({ child: 1, age: 7 }), face({ age: 75 }), face({ woman: 1, age: 75 })].map(f => faceOf(f));
const PLACES: V3[] = [[0, -37, 118], [0, -66, 97], [0, -103, 90], [55, -12, 62], [0, 100, 40], [50, -64, 5]];

test('two people have two faces, and one has the same one each time', () => {
  const made = Array.from({ length: 12 }, (_, i) => { const b = bendOf(kin(i * 7919 + 3), KINDS[0]); return PLACES.map(p => b.at(p)); });
  for (let i = 0; i < made.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.max(...PLACES.map((_, q) => off(made[i][q], made[j][q]))) > 1.5, `${i} and ${j} are alike`);
  assert.deepEqual(PLACES.map(p => bendOf(kin(3), KINDS[0]).at(p)), made[0]);
});
test('nobody is bent so far that the skin folds over itself, and what was bent can be found again', () => {
  const e = 0.5; for (let i = 0; i < 200; i++) {
    const F = KINDS[i % KINDS.length], b = bendOf(kin(i * 104729 + 11, { said: i % 4 === 3 ? null : [0, 1, 2].map(q => (q === i % 3 ? 1 : 0)) as [number, number, number], child: F.face.child }), F);
    for (const p0 of [...PLACES, [13, -39, 100], [25, -66, 82], [20, -50, 88], [9, 2, 88], [31, 22, 86], [72, -10, 0], [46, 4, 72], [0, -120, 60]] as V3[]) { const p = F.warp(p0), c = b.at(p), X = ([[e, 0, 0], [0, e, 0], [0, 0, e]] as V3[]).map(d => b.at([p[0] + d[0], p[1] + d[1], p[2] + d[2]]).map((v, k) => (v - c[k]) / e)); const det = X[0][0] * (X[1][1] * X[2][2] - X[1][2] * X[2][1]) - X[0][1] * (X[1][0] * X[2][2] - X[1][2] * X[2][0]) + X[0][2] * (X[1][0] * X[2][1] - X[1][1] * X[2][0]); assert.ok(det > 0.2 && det < 3, `person ${i} at ${p0}: ${det.toFixed(2)}`); assert.ok(off(b.back(c), p) < 1.2, `person ${i} at ${p0}: found ${off(b.back(c), p).toFixed(2)} mm off`); }
  }
});
test('an eye goes along whole, and the neck stays where the body has it', () => {
  for (const F of KINDS) { const b = bendOf(kin(77, { said: [0, 1, 0] }), F), e = F.eyes[1], c = b.at(e.at); for (const d of [[e.r, 0, 0], [0, e.r, 0], [0, 0, e.r], [0, -e.r, 0]] as V3[]) assert.ok(Math.abs(off(b.at([e.at[0] + d[0], e.at[1] + d[1], e.at[2] + d[2]]), c) - e.r) < 1e-6); assert.deepEqual(b.at([30, -172, 20]), [30, -172, 20]); const l = b.at([-25, -66, 82]), r = b.at([25, -66, 82]); assert.ok(Math.abs(l[0] + r[0]) < 1e-9 && Math.abs(l[1] - r[1]) < 1e-9); }
});
test('where somebody is from can be said in a word or in shares; a feature that was asked for is left to chance no more', () => {
  assert.deepEqual(heritageOf('Japanese'), [0, 1, 0]); assert.deepEqual(heritageOf({ asian: 1, european: 1 }), [0, 0.5, 0.5]); assert.equal(heritageOf('martian'), null); assert.equal(heritageOf({ asian: -1 }), null); assert.equal(heritageOf('asiatic lily'), null);
  const F = KINDS[0], tip = (w: [number, number, number]) => bendOf(kin(5, { said: w, own: 0 }), F).at(F.tip)[2]; assert.ok(tip([0, 0, 1]) - tip([0, 1, 0]) > 3); assert.ok(slantOf(kin(5, { said: [0, 1, 0], own: 0 }), F.face) > slantOf(kin(5, { said: [0, 0, 1], own: 0 }), F.face));
  const a = kin(9), b = kin(9, { set: new Set(['nose']) }); assert.ok(a.ways.filter((v, i) => v !== b.ways[i]).length === 8 && b.ways.some(v => v !== 0));
});
