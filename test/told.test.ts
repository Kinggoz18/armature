// What a request and a plan say goes on, carried into the program and taken apart there (src/host/described.ts, src/page/meant.ts). No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { happenings, showing } from '../src/host/described.ts';
import { falseOf, meaning, saidOf } from '../src/page/meant.ts';

const PLAN = `# PLAN

**KNOWN BY:** a small boat with a red sail.

**HAPPENING:** The girl waves to her brother. He stands on the quay, holding the rope! Photo: from low down, lens 50. Shows: 'boat on water', 'girl waves to brother'.
- The dog sleeps in the bow

**THINGS:** a quay, a bollard.
\`\`\`js
`;

test('the sentences of a request and of a plan that say who does what are found, and notes for the camera are not among them', () => {
  assert.deepEqual(happenings('A girl sails away. Her brother stays behind on the quay.', PLAN), ['A girl sails away', 'Her brother stays behind on the quay', 'The girl waves to her brother', 'He stands on the quay, holding the rope', 'boat on water', 'girl waves to brother', 'The dog sleeps in the bow']);
  assert.deepEqual(happenings('A cup.', 'There is no plan here.'), []);
});

test('they go among what the picture is to show, where the program does not say them itself, and nothing else of it changes', () => {
  const plain = "photo({ of: boat, fill: 0.6 });\nawait solve();"; assert.equal(showing(plain, ["The girl's hand waves"]), "photo({ of: boat, fill: 0.6, shows: ['The girl\\'s hand waves'] });\nawait solve();");
  const has = "photo({ of: [boat, girl], shows: ['girl waves to brother', // [not here]\n 'boat on water'], side: 20 });"; assert.equal(showing(has, ['The girl waves to her brother', 'The dog sleeps in the bow']), "photo({ of: [boat, girl], shows: ['girl waves to brother', // [not here]\n 'boat on water', 'The dog sleeps in the bow'], side: 20 });");
  assert.equal(showing("photo({ of: boat, shows: [] });", ['The dog sleeps in the bow']), "photo({ of: boat, shows: ['The dog sleeps in the bow'] });");
  for (const c of ['await solve();', 'photo({ of: boat', "photo('of a boat')"]) assert.equal(showing(c, ['The dog sleeps in the bow']), c); assert.equal(showing(has, []), has);
});

test('a sentence says of whom it speaks: clause by clause, by one word, and what follows is said of them', () => {
  const o = (name: string) => Object.assign(new THREE.Object3D(), { name }), father = o('father'), girl = o('girl'), dog = o('dog'), who = (w: string): THREE.Object3D[] => ({ father: [father], girl: [girl], child: [girl], dog: [dog], dogs: [dog] } as Record<string, THREE.Object3D[]>)[w.toLowerCase().replace(/['’]s?$/, '')] ?? [], said = (s: string) => saidOf(s, who).map(x => `${x.who.name}: ${x.rest}`);
  assert.deepEqual(said("Father's arms open, waiting to catch her."), ['father: arms open', 'father: waiting to catch her']);
  assert.deepEqual(said('The little girl runs to her father and laughs, while the dog sleeps'), ['girl: runs to her father', 'girl: laughs', 'dog: sleeps']);
  assert.deepEqual(said('Golden light on the girl'), []); assert.deepEqual(said('A picture of the girl'), []);
});

test('what hangs from something and what comes down on something are taken apart, and the nearest before it is what hangs', () => {
  const said = (s: string) => { const m = meaning(s); return m && [m.a, m.how, m.b]; };
  assert.deepEqual(said('A hall with a big kite hanging from the ceiling'), ['big kite', 'hangs', 'ceiling']); assert.deepEqual(said('A bat hanging upside down from a branch, looking at us'), ['bat', 'hangs', 'branch']);
  assert.deepEqual(said('A drone descends slowly towards the roof'), ['drone', 'lands', 'roof']); assert.deepEqual(said('The plane takes off from the field'), ['plane', 'lands', 'field']); assert.deepEqual(said('coat hanging on the hook'), ['coat', 'on', 'hook']);
  const box = (x: number, y: number, z: number, s: [number, number, number]) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.set(x, y + s[1] / 2, z); g.add(m); g.updateMatrixWorld(true); return g; }, w = { water: () => null, shore: () => null, holds: () => [], eye: null }, tower = box(0, 0, 0, [10, 20, 8]), m = meaning('drone lands on tower')!;
  const f = falseOf(m, { o: box(20, 0, 5, [2, 1, 2]), at: null }, { o: tower, at: null }, w); assert.ok(f?.move); assert.ok(Math.abs(f.move.x + 20) < 0.01 && Math.abs(f.move.z + 5) < 0.01 && f.move.y > 20 && f.move.y < 20.5, String(f.move.toArray())); assert.equal(falseOf(m, { o: box(1, 20.3, 1, [2, 1, 2]), at: null }, { o: tower, at: null }, w), null);
});
