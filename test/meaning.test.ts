// What a description means where its words and its numbers say different things: sentences about the picture, names of things that are made later,
// a scene that says nothing of its light, calls by another name. Each test runs a short program in the page and asserts what is measured there.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { aloft, meaning } from '../src/page/meant.ts';

let h: Harness, work = '', n = 0;
const started = async (): Promise<Harness> => { if (!work) { work = mkdtempSync(path.join(os.tmpdir(), 'armature-meaning-')); h = await Harness.start({ workDir: work }); } return h; };
after(async () => { if (work) { await h.stop(); rmSync(work, { recursive: true, force: true }); } });
type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Runs a program as a described build does, and hands back what the harness said and what the program left in `out` once it was solved. */
async function built(body: string, after: string): Promise<{ said: string; out: Out }> {
  const s = (await started()).session(`meaning-${++n}`); s.assist = true; s.described = true;
  const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) {\n  const kit = arm.sdk, { body, human, bird, fish, land, thing, table, room, look, photo, solve } = kit, out = {}, box = id => { arm.scene.updateMatrixWorld(true); return new THREE.Box3().setFromObject(arm.scene.getObjectByName(id)); };\n  ${body}\n  await solve();\n  ${after}\n  globalThis.__out = out;\n}`);
  assert.ok(r.facts, r.digest.slice(0, 1200)); const page = await s.ensurePage(); return { said: `${r.digest}\n${(await page.call('pictured', 1.2)).lines.join('\n')}`, out: (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {} };
}
const CUP = "{ parts: [{ part: 'vessel', width: 0.08, height: 0.09, profile: [[0.8, 0], [1, 1]] }]", KITE = "{ parts: [{ part: 'case', size: [0.5, 0.6, 0.02] }]";

test('a sentence about a picture is taken apart by the word that says how two things stand', () => {
  const of = (s: string) => { const m = meaning(s); return m && [m.a, m.how, m.b]; };
  assert.deepEqual(of('cup on table'), ['cup', 'on', 'table']); assert.deepEqual(of('the kite is held by a girl'), ['girl', 'holds', 'kite']); assert.deepEqual(of('girl holds the kite'), ['girl', 'holds', 'kite']); assert.deepEqual(of('boat floating in the water'), ['boat', 'in', 'water']);
  assert.deepEqual(of('dog lying in front of the fire'), ['dog', 'front', 'fire']); assert.deepEqual(of('owl looks at the viewer'), ['owl', 'faces', 'viewer']); assert.equal(of('a bright morning'), null);
  assert.deepEqual(of('girl rides the bicycle'), ['girl', 'on', 'bicycle']); assert.deepEqual(of('moose wades through river'), ['moose', 'in', 'river']); assert.deepEqual(of('keeper lifts frame'), ['keeper', 'holds', 'frame']); assert.deepEqual(of('lamp stands to the right of sofa'), ['lamp', 'beside', 'sofa']); assert.deepEqual(of('potter sits at the wheel'), ['potter', 'at', 'wheel']); assert.deepEqual(of('clerk works at the counter'), ['clerk', 'at', 'counter']);
});

test('a sentence says what is in the air; what rises may be a tower, what flies is no steam and no boat', () => {
  assert.deepEqual(aloft('striped balloon rising'), { of: 'striped balloon', sure: false }); assert.deepEqual(aloft('the balloon rises over fields'), { of: 'balloon', sure: false }); assert.deepEqual(aloft('kite flying above the beach'), { of: 'kite', sure: true }); assert.deepEqual(aloft('drone hovers'), { of: 'drone', sure: true });
  for (const s of ['steam rising', 'boat floating in water', 'flag flies from pole', 'cup on table', 'sun rising over hills']) assert.equal(aloft(s), null, s);
});
test('what a picture is to show is held against where things are: a cup that is to be on the table is put there, and what cannot be is said', async () => {
  const { said, out } = await built(`look.studio(); table('table', { width: 1.2, depth: 0.7, height: 0.74 }); thing('cup', ${CUP}, at: [0.9, 0, 0.6] }); thing('ball', ${CUP}, at: [-3, 0, 0] }); photo({ of: ['table', 'cup'], shows: ['cup on table', 'ball in front of table'] });`,
    `const c = box('cup'), t = box('table'); out.cup = c.min.y; out.top = t.max.y; out.over = c.min.x > t.min.x - 0.02 && c.max.x < t.max.x + 0.02 && c.min.z > t.min.z - 0.02 && c.max.z < t.max.z + 0.02;`);
  assert.ok(out.over && Math.abs(out.cup - out.top) < 0.02, `the cup stands at ${out.cup}, the table's top at ${out.top}`); assert.match(said, /NOT SO: "ball in front of table"/); assert.doesNotMatch(said, /NOT SO: "cup on table"/);
});

test('a call that names something made further down waits for it', async () => {
  const { out } = await built(`look.studio(); human('girl', { sex: 'girl', age: 8, hold: { right: 'kite' } }); thing('cup', ${CUP}, on: 'bench top' }); thing('kite', ${KITE} }); table('bench', { width: 1.2, depth: 0.4, height: 0.5, at: [1.4, 0, 0] }); photo({ of: 'girl' });`,
    `const k = box('kite'), g = box('girl'), c = box('cup'), b = box('bench'); out.held = k.min.y > 0.1 && k.distanceToPoint(new THREE.Vector3(...arm.scene.getObjectByName('girl').places['right-hand'])) < 0.08; out.on = Math.abs(c.min.y - b.max.y) < 0.02;`);
  assert.ok(out.held, 'the kite is not in her hand'); assert.ok(out.on, 'the cup is not on the bench');
});

test('a scene that says nothing of its light is lit by what is in it', async () => {
  const lights = `let k = 0; arm.scene.traverse(o => { k += o.isLight ? 1 : 0; }); out.lights = k + (arm.scene.environment ? 1 : 0);`;
  const a = await built(`thing('cup', ${CUP} }); photo({ of: 'cup' });`, lights); assert.ok(a.out.lights > 0); assert.match(a.said, /nothing was said of the light: look\.studio\(\)/);
  const b = await built(`body('dog', { length: 0.9, height: 0.6 }); photo({ of: 'dog' });`, lights); assert.ok(b.out.lights > 0); assert.match(b.said, /nothing was said of the light: look\.outdoor\(\)/);
  const c = await built(`look.studio(); thing('cup', ${CUP} }); photo({ of: 'cup' });`, lights); assert.doesNotMatch(c.said, /nothing was said of the light/);
});

test('a describing call by another name is taken for the one it means; a name that means nothing is refused', async () => {
  const { said, out } = await built(`look.studio(); const { people, animal } = kit; people('chef', { sex: 'male' }); animal('cat', { length: 0.45, height: 0.25, at: [1, 0, 0] }); photo({ of: 'chef' });`, `out.high = box('chef').max.y;`); assert.ok(out.high > 1.5); assert.match(said, /people: the call is human\(\)/); assert.match(said, /animal: the call is body\(\)/);
  // The older call for somebody takes other words: in a described scene it is human() too.
  const p = await built(`look.studio(); const { person } = kit; person('gondolier', { height: 1.8, wear: ['hat'] }); photo({ of: 'gondolier' });`, `out.high = box('gondolier').max.y;`); assert.ok(p.out.high > 1.7); assert.match(p.said, /person\(\): somebody is described by human\(\)/);
  const s = (await started()).session('meaning-none'); s.assist = true; s.described = true; const r = await s.run(`export default async function (arm) {\n  const { wobble } = arm.sdk; wobble('x');\n}`); assert.match(r.digest, /wobble does not exist/);
});

test('everything is drawn only as fine as the picture shows it', async () => {
  // Two of the same thing, one before the lens and one forty metres off.
  const { said, out } = await built(`look.studio(); const spec = { parts: [{ part: 'vessel', width: 0.6, height: 0.9, profile: [[0.7, 0], [1, 0.3], [0.8, 0.7], [0.5, 0.9], [0.6, 1]] }, { part: 'handle', style: 'loop', on: 'vessel right', size: 0.3 }] }; thing('near', { ...spec }); thing('far', { ...spec, at: [3, 0, -40] }); photo({ of: 'near', side: 0 });`,
    `out.count = id => 0; const n = id => { let k = 0; arm.scene.getObjectByName(id).traverse(m => { if (m.isMesh) k += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return k; }; out.near = n('near'); out.far = n('far'); globalThis.__count = n; delete out.count;`);
  assert.equal(out.near, out.far, 'made alike'); void said;
  const s = (await started()).session(`meaning-${n}`), page = await s.ensurePage(), now = await page.page.evaluate(() => { const c = (globalThis as unknown as { __count(id: string): number }).__count; return { near: c('near'), far: c('far') }; }); assert.ok(now.far < 0.5 * now.near, `far ${now.far}, near ${now.near} of ${out.near}`); assert.ok(now.far > 40, 'and it is still there');
});

test('ground that is wet, by the street, the day or what the picture is to show, mirrors; dry ground does not', async () => {
  const count = `let k = 0; arm.scene.traverse(m => { if (m.isMesh && [m.material].flat().some(q => /wet/.test(q.customProgramCacheKey?.() ?? ''))) k++; }); out.wet = k;`, thing1 = `thing('box', { parts: [{ part: 'case', size: [1, 1, 1] }] });`;
  const a = await built(`look.outdoor({ time: 'dusk', ground: 'paving', wet: true }); ${thing1} photo({ of: 'box' });`, count); assert.ok(a.out.wet > 0); assert.doesNotMatch(a.said, /it has no "wet"/);
  const b = await built(`look.outdoor({ time: 'dusk', ground: 'paving' }); ${thing1} photo({ of: 'box', shows: ['wet paving reflects the box'] });`, count); assert.ok(b.out.wet > 0);
  const c = await built(`look.outdoor({ time: 'dusk', ground: 'paving' }); ${thing1} photo({ of: 'box' });`, count); assert.equal(c.out.wet, 0);
});

test('on a land that falls away a thing stands on the land and not on the height it was given', async () => {
  const { out } = await built(`look.outdoor(); land({ relief: 'rolling', cover: 'sand', water: { kind: 'sea', side: 'front', from: 9 } }); thing('crate', { at: [0.5, 1.4, 1], parts: [{ part: 'case', size: [0.6, 0.5, 0.5], material: 'oak' }] }); photo({ of: 'crate' });`, ``); void out;
  const s = (await started()).session(`meaning-${n}`), rec = s.record(s.revisions().at(-1)!); assert.deepEqual(rec.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); const page = await s.ensurePage(), f = await page.call('facts', []), o = f.objects.filter((x: { id: string }) => x.id.startsWith('crate')); assert.ok(o.some((x: { restsOn: string[] }) => x.restsOn.some(q => /land/.test(q))), `it rests on ${o.map((x: { restsOn: string[] }) => x.restsOn.join('+')).join(', ')}`); assert.ok(Math.min(...o.map((x: { min: number[] }) => x.min[1])) < 0.6);
});

test('the side of a thing that is to be seen is said as a word, and goes by the way it faces', async () => {
  const from = `out.angle = (() => { const c = arm.cameras.values().next().value.camera, b = box('van').getCenter(new THREE.Vector3()); return Math.round(Math.atan2(c.position.x - b.x, c.position.z - b.z) * 180 / Math.PI); })();`, van = (facing: number) => `look.studio(); const { vehicle } = kit; vehicle('van', { kind: 'van', facing: ${facing} });`, off = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
  const a = await built(`${van(90)} photo({ of: 'van', side: 90, shows: ['van seen from its side'] });`, from); assert.ok(Math.min(off(a.out.angle, 0), off(a.out.angle, 180)) < 12, `turned by 90 it is seen from its side at ${a.out.angle}`);
  const b = await built(`${van(-30)} photo({ of: 'van', side: 'front' });`, from); assert.ok(off(b.out.angle, -30) < 12, `its front is at -30, the viewer at ${b.out.angle}`);
  const c = await built(`${van(0)} photo({ of: 'van', side: 'left' });`, from); assert.ok(off(c.out.angle, 90) < 12, `its left is at 90, the viewer at ${c.out.angle}`);
});

test('somebody who is to be at a thing and was put into the middle of it comes before it, with the stool they sit on', async () => {
  const { said, out } = await built(`look.studio(); thing('wheel', { parts: [{ part: 'turned', id: 'post', width: 0.3, height: 0.7 }, { part: 'turned', id: 'head', on: 'post top', width: 0.6, height: 0.04 }] }); kit.seat('stool', { made: 'wood', height: 0.45, width: 0.4, depth: 0.4, back: { height: 0 }, arms: 0 }); human('potter', { at: [0, 0.45, 0], pose: 'sit', sex: 'female', height: 1.68 }); photo({ of: ['potter', 'wheel'], shows: ['potter sits at wheel'] });`,
    `const p = box('potter').getCenter(new THREE.Vector3()), w = box('wheel'), s = box('stool').getCenter(new THREE.Vector3()), c = w.getCenter(new THREE.Vector3()); out.before = c.z - p.z; out.beside = Math.abs(c.x - p.x); { const q = arm.scene.getObjectByName('potter').places?.seat ?? [p.x, 0, p.z]; out.stool = Math.hypot(s.x - q[0], s.z - q[2]); } out.gap = w.min.z - box('stool').max.z;`);
  assert.match(said, /potter: to be at wheel, and potter is in the middle of it; potter is put before it, with stool/); assert.ok(out.before > 0.15 && out.before < 1.2, `the wheel is ${out.before} m before her middle, legs and all`); assert.ok(out.beside < 0.15); assert.ok(out.stool < 0.16, `she sits ${out.stool} m from the middle of the stool`);
});

test('a cow that is to wade stands in the river to its knees; a jug past the edge of a table, as high as its top, stands on it', async () => {
  const { said, out } = await built(`look.outdoor(); land({ relief: 'level', cover: 'grass', water: { kind: 'river', side: 'middle', from: 7, wide: 9 } }); body('cow', { at: [0, 0, 0], real: { body: 2, height: 1.4, weight: 550 } }); kit.table('board', { at: [4, 0, 2], width: 1.4, depth: 0.8, height: 0.75, made: 'wood' }); thing('jug', { at: [5.1, 0.78, 2], parts: [{ part: 'vessel', width: 0.14, height: 0.24, material: 'ceramic' }] }); thing('trough', { at: [-4, -3, 0], parts: [{ part: 'case', size: [1.2, 0.5, 0.5], material: 'stone' }] }); photo({ of: 'cow', shows: ['cow wades through river'] });`,
    `const cow = box('cow'), jug = box('jug'), board = box('board'), c = cow.getCenter(new THREE.Vector3()); out.low = cow.min.y; out.water = kit.natureInstance.waterAt(c.x, c.z); out.jug = jug.min.y - board.max.y; out.on = jug.min.x < board.max.x; const tr = box('trough'); out.trough = [tr.min.y, tr.getCenter(new THREE.Vector3()).z];`);
  /* whichever of the two went to the other */ assert.ok(out.water, 'there is water where the cow stands'); assert.ok(out.water.top - out.low > 0.2 && out.water.top - out.low < 0.75, `it is ${out.water.top - out.low} m deep there`); assert.match(said, /jug: 0\.78 m up with nothing under it, [\d.]+ m from board, whose top is as high; it is put on it/); assert.ok(Math.abs(out.jug) < 0.03, `the jug is ${out.jug} m over the table`); assert.ok(out.on);
  assert.match(said, /thing "trough": at \[-4, -3, 0\] would be 3 m under the ground; it is taken for \[x, z\]/); assert.ok(out.trough[0] > -0.3 && Math.abs(out.trough[1] + 3) < 0.3, `${out.trough}`);
});

test('a place of two numbers is one on the ground for whatever lives, on top of what it is on, and a height only for what flies', async () => {
  const { out } = await built(`look.outdoor(); thing('keg', { at: [2.4, 1.5], parts: [{ part: 'turned', width: 0.3, height: 0.4 }] }); body('calf', { at: [2, 1.4], real: { body: 1.3, height: 0.9, weight: 90 } }); human('keeper', { at: [-1.5, 1.2], height: 1.7 }); bird('gull', { at: [0.8, 2.2], real: { length: 0.6, span: 1.3, weight: 1 } }); bird('swift', { at: [-0.5, 2.4], real: { length: 0.3, span: 0.7, weight: 0.3 }, pose: 'glide' }); thing('crate', { at: [-3, 0, 2], parts: [{ part: 'case', size: [0.8, 0.5, 0.8], material: 'wood' }] }); bird('crow', { on: 'crate', at: [0.15, -0.1], real: { length: 0.45, span: 0.9, weight: 0.5 } }); photo({ of: 'calf' });`,
    `for (const k of ['calf', 'keeper', 'gull', 'swift', 'crow']) { const b = box(k), c = b.getCenter(new THREE.Vector3()); out[k] = [c.x, b.min.y, c.z]; } out.crate = box('crate').max.y;`);
  const at = (k: string, x: number, y: number, z: number, by = 0.25): void => assert.ok(Math.abs(out[k][0] - x) < by && Math.abs(out[k][1] - y) < 0.12 && Math.abs(out[k][2] - z) < by, `${k} is at ${out[k].map((v: number) => v.toFixed(2))}, and not at ${[x, y, z]}`);
  at('keeper', -1.5, 0, 1.2); at('gull', 0.8, 0, 2.2); at('crow', -2.85, out.crate, 1.9); assert.ok(out.calf[1] < 0.5 && Math.abs(out.calf[2] - 1.4) < 0.4, `the calf is at ${out.calf}`); assert.ok(out.swift[1] > 1.9 && Math.abs(out.swift[2]) < 0.3, `the swift is at ${out.swift}`);
});

test('what somebody does something to is where a sentence says it is; who sits in a chair with a book is in the chair', async () => {
  const { said, out } = await built(`look.studio(); kit.table('bench', { at: [0, 0, 0], width: 1.2, depth: 0.6, height: 0.8, made: 'wood' }); thing('clay-bowl', { at: [1.4, 0, 0.6], parts: [{ part: 'vessel', width: 0.2, height: 0.12, material: 'terracotta' }] }); human('potter', { at: [0, 0, 0.7], facing: 180, sex: 'female', height: 1.65 }); kit.seat('armchair', { at: [-2, 0, 0], facing: 0 }); human('reader', { at: 'armchair', sex: 'male', height: 1.75 }); thing('book', { at: [-1.2, 0, 0.8], parts: [{ part: 'case', size: [0.16, 0.03, 0.22], material: 'red leather' }] }); photo({ of: ['potter', 'reader'], shows: ['potter shapes clay-bowl on bench', 'reader reads book in armchair'] });`,
    `out.bowl = box('clay-bowl').min.y - box('bench').max.y; out.potter = box('potter').min.y; out.reader = Math.abs(box('reader').getCenter(new THREE.Vector3()).x + 2);`);
  assert.ok(Math.abs(out.bowl) < 0.03, `the bowl is ${out.bowl} m over the bench: ${said}`); assert.ok(out.potter < 0.05, `the potter stands ${out.potter} m up`); assert.ok(out.reader < 0.4, `the reader is ${out.reader} m from the chair`); assert.doesNotMatch(said, /NOT SO: "reader reads book/);
});

test('what is to be in something and is not goes in; a bird told of a perch inside a thing sits on that perch', async () => {
  const { said, out } = await built(`const { bird } = arm.sdk; look.studio(); const frame = (id, x) => thing(id, { at: [x, 0, 0], parts: [{ part: 'case', id: 'floor', size: [0.6, 0.03, 0.6], material: 'pine' }, { part: 'frame', id: 'posts', bars: [[[-0.28, 0, -0.28], [-0.28, 0.8, -0.28]], [[0.28, 0, -0.28], [0.28, 0.8, -0.28]], [[-0.28, 0, 0.28], [-0.28, 0.8, 0.28]], [[0.28, 0, 0.28], [0.28, 0.8, 0.28]]], thick: 0.02 }, { part: 'tube', id: 'perch', path: [[-0.28, 0.45, 0], [0.28, 0.45, 0]], thick: 0.014, material: 'pine' }, { part: 'case', id: 'roof', at: [0, 0.8, 0], size: [0.62, 0.03, 0.62], material: 'pine' }] });
    frame('aviary', 0); frame('hutch', 1.4); bird('finch', { on: 'perch', real: { length: 0.13 }, pose: 'perched' }); thing('ball', { at: [2.4, 0, 0.8], parts: [{ part: 'ball', width: 0.14, material: 'rubber' }] }); photo({ of: ['aviary', 'hutch'], shows: ['ball in hutch', 'finch on perch'] });`,
    `const f = box('finch'), b = box('ball'), h = box('hutch'); out.finch = f.min.y; out.x = f.getCenter(new THREE.Vector3()).x; out.ball = [b.getCenter(new THREE.Vector3()).x - h.getCenter(new THREE.Vector3()).x, b.min.y];`);
  assert.ok(out.finch > 0.36 && out.finch < 0.56, `the finch's feet are ${out.finch} m up: ${said}`); assert.ok(Math.abs(out.x) < 0.3); assert.match(said, /ball: it is to be in hutch/); assert.ok(Math.abs(out.ball[0]) < 0.1 && out.ball[1] < 0.1, `${out.ball}`);
});
test('a bird on a cage is in it, on its perch, and the cage is in the picture; a balloon that rises is off the ground; a potter who throws at her wheel does not throw the wheel', async () => {
  const { said, out } = await built(`look.outdoor({ time: 'day' }); land({ relief: 'level', cover: 'grass' });
    const cage = thing('cage', { metal: 'brass', parts: [{ part: 'turned', id: 'body', width: 0.3, height: 0.4, bars: 20 }, { part: 'tube', id: 'perch', path: [[-0.14, 0.18, 0], [0.14, 0.18, 0]], thick: 0.01 }] }); kit.bird('canary', { on: cage, at: [0, 1, 0], real: { length: 0.13 }, pose: 'perched', color: '#f5d800' });
    thing('balloon', { material: 'cloth', at: [30, 9, -40], parts: [{ part: 'turned', id: 'envelope', width: 14, height: 18, solid: true, crisp: false, profile: [[0.12, 0], [0.8, 0.4], [1, 0.66], [0.5, 0.96], [0, 1]] }] });
    const wheel = thing('wheel', { at: [5, 0, 0], parts: [{ part: 'turned', id: 'post', width: 0.3, height: 0.62 }, { part: 'turned', id: 'head', on: 'post top', width: 0.5, height: 0.04 }] }); kit.seat('stool', { kind: 'stool', at: [5, 0, -0.7] }); human('potter', { on: 'stool', height: 1.68, sex: 'female', doing: { what: 'throw', with: wheel, at: wheel } });
    photo({ of: ['cage', 'canary'], fill: 0.7, shows: ['canary perches in cage', 'balloon rising over fields', 'potter sits on stool'] });`,
    `const c = box('cage'), b = box('canary'), w = box('wheel'), s = box('stool'), p = box('potter'); out.inside = b.min.y > c.min.y && b.max.y < c.max.y; out.up = box('balloon').min.y; out.wheel = w.min.y; out.feet = p.min.y; { const q = arm.scene.getObjectByName('potter').places?.seat ?? [9, 0, 9]; out.seat = Math.hypot(q[0] - (s.min.x + s.max.x) / 2, q[2] - (s.min.z + s.max.z) / 2); }`);
  assert.ok(out.inside, 'the bird is in the cage'); assert.doesNotMatch(said, /cage is what the others stand on/); assert.ok(out.up > 8.5, `the balloon is ${out.up} m up`); assert.ok(Math.abs(out.wheel) < 0.05, `the wheel stands at ${out.wheel}`); assert.ok(Math.abs(out.feet) < 0.05, `her feet are at ${out.feet}`); assert.ok(out.seat < 0.12, `she sits ${out.seat} m from the middle of the stool`);
});
test('parts that say they are on another thing stand on that, each where it says; what is shut in a crate it is to be on stands on it', async () => {
  const { said, out } = await built(`look.studio(); thing('game-table', { at: [1.5, 0, 0], parts: [{ part: 'case', id: 'leg', size: [0.1, 0.7, 0.1] }, { part: 'case', id: 'board', on: 'leg top', size: [0.7, 0.04, 0.7] }] });
    thing('pieces', { real: [0.03, 0.07, 0.03], parts: [{ part: 'turned', id: 'p1', on: 'table top', at: [-0.2, 0, 0.1], width: 0.03, height: 0.05 }, { part: 'turned', id: 'p2', on: 'table top', at: [0.2, 0, -0.1], width: 0.03, height: 0.05 }] });
    thing('crate', { parts: [{ part: 'case', id: 'box', size: [0.5, 0.4, 0.45], open: true, wall: 0.02, material: 'pine' }] }); thing('kettle', { parts: [{ part: 'vessel', width: 0.3, height: 0.3, material: 'copper' }] });
    photo({ of: ['crate', 'kettle'], fill: 0.6, shows: ['kettle on crate'] });`,
    `const t = box('game-table'), p = box('pieces'), c = box('crate'), k = box('kettle'); out.stand = p.min.y - t.max.y; out.wide = p.max.x - p.min.x; out.middle = (p.min.x + p.max.x) / 2; out.kettle = k.min.y - c.max.y;`);
  assert.match(said, /2 of its parts stand on game-table/); assert.ok(Math.abs(out.stand) < 0.01, `the pieces stand ${out.stand} m over the board`); assert.ok(out.wide > 0.38 && out.wide < 0.48, `they stand ${out.wide} m apart`); assert.ok(Math.abs(out.middle - 1.5) < 0.05); assert.ok(Math.abs(out.kettle) < 0.02, `the kettle is ${out.kettle} m over the crate`);
});

test('what is to be in a cup lies in its hollow, and a cup too small for who sleeps in it grows; a kite flies on a line from the hand, near enough to be seen; what is sniffed at is at the mouth', { timeout: 240_000 }, async () => {
  const at = "const at = id => { const b = box(id); return { lo: b.min.toArray(), hi: b.max.toArray() }; };";
  { const { out, said } = await built(`${at} look.studio(); const cup = thing('cup', { material: 'white porcelain', parts: [{ part: 'vessel', id: 'bowl', width: 0.5, height: 0.4, profile: [[0.4, 0], [0.6, 0.1], [0.95, 0.5], [1, 1]] }, { part: 'handle', style: 'ear', on: 'bowl right', size: [0.07, 0.25] }] }); body('dog', { real: { body: 0.7, height: 0.45, tail: 0.3, weight: 14 }, on: cup, pose: 'curled asleep', color: '#8a6a4a' }); photo({ of: ['cup', 'dog'], fill: 0.7, shows: ['dog asleep in cup'] });`, "out.cup = at('cup'); out.dog = at('dog');");
    const { cup, dog } = out, mid = (q: { lo: number[]; hi: number[] }, i: number) => (q.lo[i] + q.hi[i]) / 2; assert.ok(cup.hi[1] - cup.lo[1] > 0.42, 'the cup has not grown'); assert.ok(dog.lo[1] > cup.lo[1] && dog.lo[1] < cup.hi[1], `the dog lies at ${dog.lo[1]}, the cup is ${cup.lo[1]} to ${cup.hi[1]}`); assert.ok(Math.abs(mid(dog, 2) - mid(cup, 2)) < 0.12, 'the dog is not in the middle of it'); assert.match(said, /cup: dog is to be in it [^;]*it had not the room; it is [\d.]+ times as large/); }
  { const { out } = await built(`${at} look.outdoor(); human('girl', { sex: 'girl', age: 7, height: 1.2, arms: { right: { reach: 'up', bend: 40 } }, hold: { right: 'string' } }); thing('kite', { at: [2, 14, -9], air: true, parts: [{ part: 'sheet', corners: [[0, 0.8, 0], [0.3, 0.5, 0], [0, 0, 0], [-0.3, 0.5, 0]], material: 'red cloth' }] }); photo({ of: ['girl', 'kite'], fill: 0.7, shows: ['girl holds kite string', 'kite flies high above'] });`, "out.girl = at('girl'); out.kite = at('kite'); out.line = arm.scene.getObjectByName('kite-line') ? at('kite-line') : null;");
    const { girl, kite, line } = out; assert.ok(line, 'there is no line'); assert.ok(kite.lo[1] > girl.hi[1] + 0.8 && kite.hi[1] < 6, `the kite flies at ${kite.lo[1]}`); assert.ok(line.lo[1] < girl.hi[1] + 0.4 && line.hi[1] > kite.lo[1] - 0.1, 'the line does not reach from the one to the other'); }
  { const { out } = await built(`${at} land({ relief: 'level', cover: 'grass' }); const dog = body('dog', { real: { body: 0.7, height: 0.5, tail: 0.3, weight: 18 }, pose: 'stand' }); thing('ball', { at: [1.6, 0, 1.2], parts: [{ part: 'ball', width: 0.12 }] }); photo({ of: ['dog', 'ball'], fill: 0.7, shows: ['dog sniffs at ball'] });`, "out.ball = at('ball'); const q = arm.scene.getObjectByName('dog').places; out.mouth = q.mouth ?? q.nose;");
    const { ball, mouth } = out, c = [0, 2].map(i => (ball.lo[i] + ball.hi[i]) / 2); assert.ok(Math.hypot(c[0] - mouth[0], c[1] - mouth[2]) < 0.16, `the ball is ${Math.hypot(c[0] - mouth[0], c[1] - mouth[2])} m from its mouth`); }
});
