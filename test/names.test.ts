// What a program's text alone tells was meant, put right before it runs (src/host/names.ts). No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { putRight } from '../src/host/names.ts';
import { syntaxAt } from '../src/host/syntax.ts';

test('names used too early, never made or taken twice, and quotes left out, are put right', async () => {
  const r = await putRight(`export default async function (arm) {
  const { look } = arm.sdk;
  const { human, look, thing, photo, solve } = arm.sdk;
  look.outdoor({ time: 'day' });
  const woman = human('woman', { hold: { left: { part: violin, to: 'chin' }, right: bow } });
  const violin = thing('violin', { material: amber', parts: [{ part: 'case', wing-bar: '#fff', size: [1, 2 - 1, 3] }] });
  const bow = thing('bow', { parts: [] });
  photo({ of: [woman, wheel, cupLeft], fill: 0.5 });
  let a, b, c; const d = a - b;
  await solve();
}`);
  assert.match(r.code, /const \{ human, look: look2, thing, photo, solve \} = arm\.sdk/); assert.match(r.code, /left: \{ part: 'violin', to: 'chin' \}, right: 'bow'/); assert.match(r.code, /material: 'amber', parts/); assert.match(r.code, /'wing-bar': '#fff', size: \[1, 2 - 1, 3\]/);
  assert.match(r.code, /of: \[woman, 'wheel', 'cup-left'\]/); assert.match(r.code, /let a, b, c; const d = a - b;/); assert.equal(r.said.length, 4);
});
test('a program that is right is left as it is', async () => {
  const fine = `export default async function (arm) {\n  const { thing, photo, solve } = arm.sdk;\n  // the cup's place, and an apostrophe that is nobody's\n  const cup = thing('cup', { parts: [{ part: 'vessel' }] });\n  const at = cup.places.top; photo({ of: cup, side: at[0] });\n  await solve();\n}`; const r = await putRight(fine); assert.equal(r.code, fine); assert.deepEqual(r.said, []);
});

test('a call of the kit asked of arm itself is asked of the kit; what is arm\'s own is left', async () => {
  const r = await putRight("export default async function (arm) {\n  const { thing } = arm.sdk; thing('a', { parts: [] }); arm.photo({ of: 'a' }); arm.allow.floating('a', 'x'); await arm.solve();\n}");
  assert.match(r.code, /arm\.sdk\.photo\(/); assert.match(r.code, /await arm\.sdk\.solve\(\)/); assert.match(r.code, /arm\.allow\.floating/); assert.doesNotMatch(r.code, /sdk\.sdk/); assert.ok(r.said.some(s => /arm\.photo|arm\.solve/.test(s)), r.said.join('; '));
});

test('three.js is brought in where a program uses it and says nothing of where it comes from, and only there', async () => {
  const uses = "export default async function (arm) { const { thing, solve } = arm.sdk; thing('a', { build(g, mat) { g.add(new THREE.Mesh(new BoxGeometry(1, 1, 1), mat('brass'))); } }); await solve(); }", r = await putRight(uses);
  assert.match(r.code, /^import \* as THREE from 'three';\nexport default/); assert.match(r.code, /new THREE\.BoxGeometry/); assert.equal(await syntaxAt(r.code), '');
  assert.equal((await putRight(r.code)).code, r.code); const plain = "export default async function (arm) { const { thing, solve } = arm.sdk; thing('a', { looks: 'a jar' }); await solve(); }"; assert.equal((await putRight(plain)).code, plain);
});

test('a word that a function or a loop has for its own is not taken for one that is made further down', async () => {
  const fine = `export default async function (arm) {
  const { thing, movement, solve } = arm.sdk;
  const box = (w, h, d) => [w, h, d], all = () => [d, cup];
  for (const [w, h, d] of [[1, 2, 3]]) box(w, h, d);
  for (const d of [1, 2]) { box(d, d, d); }
  { const cup = 3; box(cup, cup, cup); }
  const later = { build(g) { g.add(cup); } }, one = [1].map(d => d + 1);
  const d = movement('serve').drive({}), cup = thing('cup', { looks: 'a cup' });
  await solve([d, cup, all, later, one]);
}`, r = await putRight(fine); assert.equal(r.code, fine, r.said.join('; ')); assert.deepEqual(r.said, []);
  // What would stop it is still put right, also beside a word of a function's own.
  const early = await putRight(fine.replace('const box =', "thing('table', { on: cup, by: [cup] }); const box =")); assert.match(early.code, /on: 'cup', by: \['cup'\]/); assert.match(early.code, /all = \(\) => \[d, cup\]/); assert.match(early.code, /box\(cup, cup, cup\)/); assert.match(early.code, /g\.add\(cup\)/); assert.equal(early.said.length, 1, early.said.join('; '));
});
