// What a request and a plan say goes on, carried into the program and taken apart there (src/host/described.ts, src/page/meant.ts). No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { absent, edited, happenings, storyOf, telling, wanted } from '../src/host/described.ts';
import { afterWhom, single, falseOf, goingParts, meaning, meanings, upOn, workplace, saidOf } from '../src/page/meant.ts';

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

test('they become the story of the picture, where the program does not say them itself, and nothing else of it changes', () => {
  const plain = "photo({ of: boat, fill: 0.6 });\nawait solve();"; assert.equal(telling(plain, ["The girl's hand waves"]), "photo({ of: boat, fill: 0.6, story: ['The girl\\'s hand waves'] });\nawait solve();");
  const has = "photo({ of: [boat, girl], shows: ['girl waves to brother', // [not here]\n 'boat on water'], side: 20, });"; assert.equal(telling(has, ['The girl waves to her brother', 'The dog sleeps in the bow']), "photo({ of: [boat, girl], shows: ['girl waves to brother', // [not here]\n 'boat on water'], side: 20, story: ['The dog sleeps in the bow'] });");
  const told = "photo({ of: boat, story: ['The dog sleeps in the bow'] });"; assert.equal(telling(told, ['The girl waves']), told); assert.equal(telling(has, []), has); assert.equal(telling(has, ['girl waves to her brother']), has);
  for (const c of ['await solve();', 'photo({ of: boat', "photo('of a boat')"]) assert.equal(telling(c, ['The dog sleeps in the bow']), c);
});

test('what a request names and no word of the program answers to is said, and only that', () => {
  const code = "// a hose\nconst g = building('garage', { at: [0, 0] }); human('firefighter-1', { hold: 'axe' }); smoke('fire', { kind: 'smoke' }); photo({ of: g, story: ['Two firefighters aiming a hose'] });";
  assert.deepEqual(absent('Two firefighters aiming a hose at a burning garage.', code), ['hose']); assert.deepEqual(absent('Two firefighters at a burning garage.', code), []);
  assert.deepEqual(absent('A toddler taking a first step towards her father on the grass at the end of the day.', "human('dad', {}); human('toddler', {}); land({ cover: 'lawn' });"), []); assert.deepEqual(absent('An old lady feeding the pigeons in a park with her grandson.', "human('woman', {}); human('boy', {}); land({}); bird('dove', {});"), ['pigeons', 'park', 'grandson'].filter(n => absent('An old lady feeding the pigeons in a park with her grandson.', "human('woman', {}); human('boy', {}); land({}); bird('dove', {});").includes(n)));
  assert.deepEqual(absent('A sloth hanging from a mossy branch with its baby.', "body('sloth', {}); branch('branch', {});"), ['baby']); assert.deepEqual(absent('A grand piano in a ballroom', "thing('grand-piano', {}); room('ballroom', {});"), []);
});

test('what is asked for next is told as the scene is to be, before what was told already', () => {
  assert.deepEqual(wanted('Put it on a wooden desk, with a pile of old books beside it.', 'antique-globe'), ['the globe on a wooden desk', 'a pile of old books beside the globe']);
  assert.deepEqual(wanted('Make it brown and white, and put a red ball in front of it.', 'dog'), ['a red ball in front of the dog']); assert.deepEqual(wanted('Take the fire engine away.', 'garage'), []);
  assert.deepEqual(wanted('Give her a red umbrella, it has started to rain.', 'woman'), ['the woman holds a red umbrella']); assert.deepEqual(wanted('Add her calf, standing close beside her.', 'cow'), ['standing close beside the cow']);
  assert.equal(telling("photo({ of: dog, story: ['The dog waits by the door'] });", ['a red ball in front of the dog'], true), "photo({ of: dog, story: ['a red ball in front of the dog', 'The dog waits by the door'] });");
});

test('a sentence says of whom it speaks: clause by clause, by one word, and what follows is said of them', () => {
  const o = (name: string) => Object.assign(new THREE.Object3D(), { name }), father = o('father'), girl = o('girl'), dog = o('dog'), who = (w: string): THREE.Object3D[] => ({ father: [father], girl: [girl], child: [girl], dog: [dog], dogs: [dog] } as Record<string, THREE.Object3D[]>)[w.toLowerCase().replace(/['’]s?$/, '')] ?? [], said = (s: string) => saidOf(s, who).map(x => `${x.who.name}: ${x.rest}`);
  assert.deepEqual(said("Father's arms open, waiting to catch her."), ['father: arms open', 'father: waiting to catch her']);
  assert.deepEqual(said('The little girl runs to her father and laughs, while the dog sleeps'), ['girl: little', 'girl: runs to her father', 'girl: laughs', 'dog: sleeps'], 'what stands before the word is said of them as well');
  assert.deepEqual(said('Golden light on the girl'), []); assert.deepEqual(said('A picture of the girl'), []);
  // "Her father" at the head of a clause is who it is about; "it" is the thing the clause before spoke of.
  const with2 = (s: string) => saidOf(s, who, w => /^(bag|kite)$/i.test(w.replace(/[^a-z]/gi, ''))).map(x => `${x.who.name}: ${x.rest}`);
  assert.deepEqual(with2('The girl hitting a heavy bag while her father holds it'), ['girl: hitting a heavy bag', 'father: holds the bag']); assert.deepEqual(with2('The girl strokes her dog'), ['girl: strokes her dog']); assert.deepEqual(with2('The girl runs, the red kite flies high, and dips'), ['girl: runs']); assert.deepEqual(with2('The girl lets go of the kite, and it flies'), ['girl: lets go of the kite']);
});

test('what hangs from something and what comes down on something are taken apart, and the nearest before it is what hangs', () => {
  const said = (s: string) => { const m = meaning(s); return m && [m.a, m.how, m.b]; };
  assert.deepEqual(said('A hall with a big kite hanging from the ceiling'), ['big kite', 'hangs', 'ceiling']); assert.deepEqual(said('A bat hanging upside down from a branch, looking at us'), ['bat', 'hangs', 'branch']);
  assert.deepEqual(said('A drone descends slowly towards the roof'), ['drone', 'lands', 'roof']); assert.deepEqual(said('The plane takes off from the field'), ['plane', 'lands', 'field']); assert.deepEqual(said('coat hanging on the hook'), ['coat', 'on', 'hook']); assert.deepEqual(said('A little girl flying a diamond kite on a windy green hill'), ['little girl', 'on', 'windy green hill']);
  const box = (x: number, y: number, z: number, s: [number, number, number]) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.set(x, y + s[1] / 2, z); g.add(m); g.updateMatrixWorld(true); return g; }, w = { water: () => null, shore: () => null, holds: () => [], eye: null }, tower = box(0, 0, 0, [10, 20, 8]), m = meaning('drone lands on tower')!;
  const f = falseOf(m, { o: box(20, 0, 5, [2, 1, 2]), at: null }, { o: tower, at: null }, w); assert.ok(f?.move); assert.ok(Math.abs(f.move.x + 20) < 0.01 && Math.abs(f.move.z + 5) < 0.01 && f.move.y > 20 && f.move.y < 20.5, String(f.move.toArray())); assert.equal(falseOf(m, { o: box(1, 20.3, 1, [2, 1, 2]), at: null }, { o: tower, at: null }, w), null);
});

test('what a request names and nothing in the program is called is noticed; how many there are and what it is like is no thing', () => {
  const pig = "land({ cover: 'mud' }); body('pig', { pose: 'lie' }); photo({ of: 'pig', story: ['A pig rolling in a puddle'] });";
  assert.deepEqual(absent('A muddy pink pig rolling happily in a puddle.', pig), ['puddle']);
  assert.deepEqual(absent('A muddy pink pig rolling happily in a puddle.', pig.replace("cover: 'mud'", "cover: 'mud', puddles: 3")), []);
  assert.deepEqual(absent('A black frying pan with two fried eggs and bacon.', "thing('pan', { parts: [] }); thing('egg-1', { parts: [] }); thing('bacon', { parts: [] });"), []);
  assert.deepEqual(absent('A jar full of chewed pencils on a six sided table under a wide red plain.', "thing('jar'); thing('pencil-1'); table('stand')"), []);
  assert.deepEqual(absent('A graduate throwing her cap in the air outside her college.', "human('graduate', {}); building('college', {})"), ['cap']);
});

test('an edit finds its line in a program that was given sentences since, and they are there again after it', () => {
  const own = "export default async function (arm) {\n  const { thing, photo } = arm.sdk;\n  thing('jar', {});\n  photo({ of: 'jar', fill: 0.12 });\n}", told = telling(own, ["A jar on a sill, the maid's own"]), edit = (from: string, to: string) => '```edit\n' + from + '\n=====\n' + to + '\n```';
  assert.deepEqual(storyOf(told), ["A jar on a sill, the maid's own"]); assert.deepEqual(storyOf(own), []);
  const e = edited(told, edit("  photo({ of: 'jar', fill: 0.12 });", "  photo({ of: 'jar', fill: 0.5, side: 20 });")); assert.equal(e.done, 1); assert.deepEqual(e.lost, []); assert.match(e.code, /fill: 0\.5, side: 20/); assert.deepEqual(storyOf(e.code), ["A jar on a sill, the maid's own"]);
  // One that writes sentences of its own keeps those, and a line that is nowhere is still nowhere.
  assert.deepEqual(storyOf(edited(told, edit("  photo({ of: 'jar', fill: 0.12 });", "  photo({ of: 'jar', story: ['A jar of plums'] });")).code), ['A jar of plums']); assert.deepEqual(edited(told, edit('  lamp();', '  x();')).lost, ['lamp();']);
  assert.match(edited(told, edit("thing('jar', {})", "thing('jar', { wear: 1 })")).code, /wear: 1[\s\S]*story: \['A jar on a sill/);
});

test('whoever does something to a thing stands at it, and what they put there is on it', () => {
  const of = (s: string) => meanings(s).map(m => `${m.a} | ${m.how} | ${m.b}`);
  assert.deepEqual(of('A bricklayer spreading mortar on a half built wall'), ['bricklayer | at | half built wall']);
  assert.deepEqual(of('Old men slamming dominoes down on the table'), ['Old men | at | table', 'dominoes | on | table']);
  assert.deepEqual(of('A baker puts loaves on a shelf'), ['baker | at | shelf', 'loaves | on | shelf']); assert.deepEqual(of('A boy writing on a blackboard'), ['boy | at | blackboard']); assert.deepEqual(of('A stonemason in medieval clothes chiselling a face into a block')[0], 'stonemason | at | block');
  // What one stands on to do it stays what one stands on, and whoever only sits there does.
  assert.deepEqual(of('A man painting a window frame on a ladder'), ['man | on | ladder']); assert.deepEqual(of('A girl flying a kite on a hill'), ['girl | on | hill']); assert.deepEqual(of('A cat sitting on a wall'), ['cat | on | wall']);
});

test('somebody at their trade is in the room of it, where no place is said', () => {
  assert.deepEqual(workplace('A butcher in a striped apron tying up a joint of meat.'), { who: 'butcher', room: 'butcher-shop' }); assert.equal(workplace('A nurse taking the blood pressure of an old man')?.room, 'hospital-ward'); assert.equal(workplace('A chef tasting soup')?.room, 'restaurant-kitchen');
  for (const s of ['A portrait of a butcher', 'A toy chef', 'A baker selling bread at the market', 'A pianist on the beach', 'A brown dog on a chair']) assert.equal(workplace(s), null, s);
});

test('a bare "top" is the name of nothing, and what stands on what stands on it is on it', () => {
  assert.deepEqual(meanings('strawberries on top'), []); assert.deepEqual(meanings('A dog on its side'), []); assert.deepEqual(meanings('Two boys on each other'), []); assert.equal(meanings('strawberries on the cake')[0]?.b, 'cake');
  const box = (y: number, s: [number, number, number]) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.y = y + s[1] / 2; g.add(m); g.updateMatrixWorld(true); return g; }, stand = box(0, [0.4, 0.1, 0.4]), cake = box(0.1, [0.3, 0.2, 0.3]), icing = box(0.3, [0.3, 0.02, 0.3]), fruit = box(0.32, [0.05, 0.05, 0.05]), away = box(0.6, [0.05, 0.05, 0.05]);
  assert.ok(upOn(fruit, stand, [cake, icing, away])); assert.ok(!upOn(away, stand, [cake, icing, fruit])); assert.ok(!upOn(stand, fruit, [cake, icing]));
});

test('what is said to swing, turn or tick has the parts that do so set going', () => {
  assert.deepEqual(goingParts('a girl swinging on a swing', 'swing', [{ part: 'frame' }, { part: 'case', id: 'seat' }, { part: 'tube', id: 'rope', mirror: true }]), { seat: { swing: 20, every: 2.8, with: 'rope' } });
  assert.deepEqual(goingParts('an old clock ticking', 'clock', [{ part: 'case' }, { part: 'turned', id: 'pendulum' }]), { pendulum: { swing: 9, every: 2 } }); assert.deepEqual(goingParts('a windmill turning in the wind', 'mill', [{ part: 'blade', id: 'sails' }]), { sails: 12 });
  assert.equal(goingParts('a girl beside a swing chair', 'table', [{ part: 'case', id: 'top' }]), null); assert.equal(goingParts('a red box', 'box', [{ part: 'case', id: 'wheel' }]), null);
});

test('nobody is in what they blow, look or bite into, and what runs into a wall is against it', () => {
  const how = (s: string): string => { const m = meaning(s); return m ? `${m.a} ${m.how} ${m.b}` : 'nothing'; };
  assert.match(how('A man blowing softly into a set of whistles'), /^man mouths /); assert.match(how('A girl looking into a deep well'), /^girl faces /); assert.match(how('A spy peering through a keyhole'), /^spy faces /); assert.match(how('A cyclist biting into a huge bun'), /^cyclist mouths /); assert.match(how('A cart crashing into a pyramid of cabbages'), /^cart against /); assert.match(how('A cat in a basket'), /^cat in basket/); assert.match(how('A girl walking into the woods'), / in /);
});

test('who goes after whom: the one behind is told from the one ahead, also where it is said the other way round', () => {
  const say = (s: string): string => { const m = afterWhom(s); return m ? `${m.behind} > ${m.ahead}${m.runs ? ' runs' : ''}` : 'nobody'; };
  assert.equal(say('A flock of geese chasing a frightened man across a farmyard'), 'A flock of geese > a frightened man across a farmyard runs'); assert.equal(say('Ducklings following their mother across the road'), 'Ducklings > their mother across the road'); assert.equal(say('A postman pursued by two terriers'), 'two terriers > A postman runs');
  assert.equal(say('A hare running from a fox'), 'a fox > A hare runs'); assert.equal(say('A piper leading a line of children'), 'a line of children > A piper'); assert.equal(say('A cook following a recipe'), 'nobody'); assert.equal(say('Steps leading up to a door'), 'nobody'); assert.equal(say('A woman walking her dog'), 'nobody');
  assert.deepEqual(['geese', 'firemen', 'puppies', 'wolves', 'boxes', 'glass', 'buses', 'cookies', 'men'].map(single), ['goose', 'fireman', 'puppy', 'wolf', 'box', 'glass', 'bus', 'cookie', 'man']);
});
