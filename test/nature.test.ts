// A place in nature from its description: each test runs a short program in the page and asserts what is measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';
import { bookOfNature as book } from './support/nature-book.ts';

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-nature-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Run a program in a fresh page: what it left in `out`, once before and once after the scene was finished, and the notes. */
async function inPage(body: string, later = '', seed = 1): Promise<{ out: Out; notes: string[]; error?: string }> {
  const url = `/programs/nature-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { land, trees, plants, rocks, branch, flower, seat, table, vehicle, boat, building, street, fence, human, smoke, thing, part, geo, mat, look, shot, photo, solve } = arm.sdk, out = {}; globalThis.__out = out; globalThis.__notes = arm.notes;
  const mesh = id => arm.scene.getObjectByName(id), count = id => { const m = mesh(id); return m ? m.geometry.index.count / 3 : 0; };
  const box = id => { const b = new THREE.Box3().setFromObject(mesh(id)); return [...b.min.toArray(), ...b.max.toArray()]; };
  const sum = id => { const p = mesh(id).geometry.getAttribute('position').array; let s = 0; for (let i = 0; i < p.length; i += 7) s = (s * 31 + Math.round(p[i] * 1e4)) | 0; return s; };
  const eye = (x, y, z) => { const c = new THREE.PerspectiveCamera(40, 1.5, 0.05, 500); c.position.set(x, y, z); c.lookAt(0, y * 0.8, 0); arm.camera('hero', c); };
  ${body}
  await solve();
  ${later}
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed }), load = await page.call('load', url, seed, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {}, notes = (await page.page.evaluate(() => (globalThis as unknown as { __notes?: string[] }).__notes)) ?? []; await page.close(); return { out, notes, error: load.error };
}

test('a land, a wood, plants and rocks build with nothing said about them', async () => {
  const { out, error } = await inPage(`const g = land(); trees('wood'); plants('flowers'); rocks('stones'); look.outdoor(); eye(0, 1.6, 9); out.level = g.at(0, 0); out.water = g.water;`,
    `out.land = count('land'); out.wood = count('wood-wood') + count('wood-far'); out.flowers = count('flowers-plants'); out.stones = count('stones-rocks'); out.far = arm.cameras.get('hero').camera.far; let all = 0; arm.scene.traverse(o => { if (o.isMesh) all += (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3; }); out.all = all;`);
  assert.equal(error, undefined); assert.ok(Math.abs(out.level) < 0.1, `the middle is level: ${out.level}`); assert.equal(out.water, null);
  for (const k of ['land', 'wood', 'flowers', 'stones']) assert.ok(out[k] > 200, `${k} is there: ${out[k]} triangles`);
  assert.ok(out.all < 330_000, `${out.all} triangles in all`); assert.ok(out.far > 5000, 'the camera sees to the horizon');
});

test('odd words and numbers are put right, and nothing throws', async () => {
  const { out, error } = await inPage(`land({ relief: 'canyon', cover: ['turf', 'dirt'], colour: 'red', water: { kind: 'brook', wide: 'lots' }, far: 'peaks' }); trees('a', { leaf: 'conifer', height: [900, 3], crown: 'pyramidal', where: 'background' }); plants('b', { form: 'spike', height: -2, petals: 1e9, look: 1 }); rocks('c', { shape: 'basalt', size: 'big', at: [2, 1] }); plants('d', { form: 'vine' }); look.outdoor(); eye(0, 1.6, 9);`,
    `out.a = count('a-wood') + count('a-far'); out.b = count('b-plants') + count('b-far'); out.c = box('c');`);
  assert.equal(error, undefined); assert.ok(out.a > 0 && out.b > 0, `they were made all the same: ${out.a}, ${out.b}`); assert.ok(out.c.every(Number.isFinite));
});

test('one tree, one rock and one plant stand where they are said to, on the land, and say where something may sit', async () => {
  const { out } = await inPage(`const g = land({ relief: 'hills' }); const t = trees('oak', { at: [7, -5], height: 10 }), r = rocks('stone', { at: [[3, 2], [-4, 1]], size: 1 }), c = plants('agave', { form: 'rosette', at: [1.5, 3] }); look.outdoor(); eye(0, 1.6, 12); out.perch = t.perches.length; out.top = r.perches[0].at[1] - g.at(3, 2);`,
    `out.oak = box('oak'); out.g = g.at(7, -5); out.stone = box('stone-1'); out.gs = g.at(3, 2);`);
  assert.ok(out.oak[0] < 7 && out.oak[3] > 7 && out.oak[2] < -5 && out.oak[5] > -5, 'the tree is about its place'); assert.ok(Math.abs(out.oak[4] - out.oak[1] - 10) < 1.6, `ten metres high: ${out.oak[4] - out.oak[1]}`); assert.ok(out.oak[1] < out.g + 0.02 && out.oak[1] > out.g - 0.5, 'rooted in the land where that lies now');
  assert.ok(out.perch >= 3, 'boughs to sit on'); assert.ok(out.stone[1] < out.gs && out.stone[4] > out.gs + 0.3); assert.ok(out.top > 0.3 && out.top < 1.2);
});

test('what grows keeps clear of the subject and of the view to it', async () => {
  const { out } = await inPage(`land({ relief: 'rolling', cover: 'meadow' }); trees('wood', { from: 0, to: 40, height: 8 }); rocks('stones', { from: 0, to: 30, size: [0.3, 1.5] }); part('crate', geo.box(1, 1, 1), mat.surface('planks'), { at: [0, 0.5, 0] }); look.outdoor(); eye(0, 1.5, 7);`,
    `const p = new THREE.Vector3(), near = id => { const a = mesh(id).geometry.getAttribute('position'); let in1 = 0, view = 0; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); if (Math.abs(p.x) < 0.44 && Math.abs(p.z) < 0.44 && p.y > 0.02 && p.y < 1) in1++; if (p.z > 0.6 && p.z < 6.5 && Math.abs(p.x) < 0.35 && p.y > 0.75 && p.y < 1.5) view++; } return [in1, view]; }; out.wood = near('wood-wood'); out.stones = near('stones-rocks'); out.grass = near('land-blades');`);
  for (const k of ['wood', 'stones']) assert.deepEqual(out[k], [0, 0], `${k}: points in the crate, points before it`);
  assert.ok(out.grass[0] < 10 && out.grass[1] === 0, `a blade or two may lean in: ${out.grass}`);
});

test('the same seed gives the same place, another seed another', async () => {
  const body = `land({ relief: 'rolling', cover: ['grass', 'stones'] }); trees('wood', { to: 60 }); look.outdoor(); eye(0, 1.6, 9);`, later = `out.s = [sum('land'), sum('land-blades'), sum('wood-wood')];`, [a, b, c] = [await inPage(body, later, 3), await inPage(body, later, 3), await inPage(body, later, 4)];
  assert.deepEqual(a.out.s, b.out.s); assert.notDeepEqual(a.out.s, c.out.s);
});

test('a branch hangs where it is said to, a log lies and a stump stands on the land', async () => {
  const { out, error } = await inPage(`land({ relief: 'rolling', cover: 'moss' }); const b = branch('bough', { from: [-1, 1.4, 0], to: [1.2, 1.5, 0], thick: 0.1, leaf: 'broad' }), l = branch('log', { lying: true, length: 2, thick: 0.3, at: [2, 3] }), s = branch('stump', { stump: true, thick: 0.5, height: 0.4, at: [-3, 2] }); look.outdoor(); eye(0, 1.5, 6); out.top = b.places.top; out.end = b.at(1); out.log = l.places.top[1]; out.stump = s.places.top[1];`,
    `out.box = box('bough-wood'); out.logBox = box('log-wood'); out.g = arm.scene.getObjectByName('land') ? 1 : 0;`);
  assert.equal(error, undefined); assert.ok(Math.abs(out.top[0] - 0.1) < 0.4 && out.top[1] > 1.35 && out.top[1] < 1.75, `the place on it is on it: ${out.top}`); assert.ok(out.end[0] > 0.9, `its end: ${out.end}`);
  assert.ok(out.box[0] < -0.9 && out.box[3] > 1.1, 'it reaches from the one point to the other'); assert.ok(out.log > 0.15 && out.log < 0.7, `the log's upper side: ${out.log}`); assert.ok(out.stump > 0.25 && out.stump < 0.8, `the stump's: ${out.stump}`);
});

test('what stands on a cliff by the sea stands on top of it, with beds of rock below and the water at its foot', async () => {
  const { out, notes, error } = await inPage(`const g = land({ relief: { kind: 'cliff', height: 14 }, cover: 'grass', water: { kind: 'sea', side: 'behind' } }); part('crate', geo.box(2, 2, 2), mat.surface('planks'), { at: [0, 1, 0] }); look.outdoor(); photo({ of: 'crate' });`,
    `const e = arm.cameras.get('hero').camera.position, l = Math.hypot(e.x, e.z); out.here = g.at(0, 0); out.before = g.at((e.x / l) * 30, (e.z / l) * 30); out.rock = count('land-rock'); out.water = g.water; out.key = mesh('crate').material.customProgramCacheKey();`);
  assert.equal(error, undefined); assert.ok(notes.some(q => /headland/.test(q)), 'it is said'); assert.ok(Math.abs(out.here) < 0.2, `level under it: ${out.here}`); assert.ok(out.before < -8, `it falls away before it: ${out.before}`); assert.ok(out.water < -8, `the water lies below: ${out.water}`); assert.ok(out.rock > 1000, `beds of rock: ${out.rock}`);
  assert.match(out.key, /\|air$/, 'what stands there has the air of the land');
});

test('a flower has a head on its stem, a bed has as many as were said, and a bunch comes out of the mouth of its vase', async () => {
  const { out, error } = await inPage(`land({ relief: 'level', cover: 'grass' }); const f = flower('one', { form: 'rays', height: 0.4, size: 0.06, tilt: 20, at: [0, 0] }), b = flower('bed', { form: 'cup', count: 6, spread: 0.3, at: [1, 0], height: 0.35 }), v = part('vase', geo.lathe([[0.001, 0], [0.06, 0], [0.05, 0.2], [0.044, 0.2], [0.05, 0.01], [0.001, 0.01]]), mat.pbr({ color: '#ddd' }), { at: [-1, 0, 0] }), w = flower('bunch', { form: 'rings', in: v, count: 4, height: 0.25, size: 0.07 }), odd = flower('odd', { form: 'sunflower', petals: { count: 1e6, tip: 'spiky' }, open: 9, at: [2, 0] });
    look.outdoor(); eye(0, 0.6, 3); out.head = f.places.head; out.petal = f.places.petal; out.bed = b.feet.length; out.heads = Object.keys(b.places).filter(k => k.startsWith('head')).length; out.feet = w.feet.map(p => Math.hypot(p[0] + 1, p[2])); out.high = w.places.head[1]; let all = 0; for (const g of [f, b, w, odd]) g.traverse(o => { if (o.isMesh) all += o.geometry.index.count / 3; }); out.all = all;`,
    `out.box = box('one');`);
  assert.equal(error, undefined); assert.ok(out.head[1] > 0.33 && out.head[1] < 0.45, `the head is at the top: ${out.head}`); assert.ok(Math.hypot(out.petal[0] - out.head[0], out.petal[1] - out.head[1], out.petal[2] - out.head[2]) < 0.05, 'a petal is by the head'); assert.ok(Math.abs(out.box[4] - out.box[1] - 0.4) < 0.08, `as high as said: ${out.box[4] - out.box[1]}`);
  assert.equal(out.bed, 6); assert.equal(out.heads, 6); assert.ok(out.feet.every((d: number) => d < 0.045), `the stems stand in the vase: ${out.feet}`); assert.ok(out.high > 0.3, 'and rise out of it'); assert.ok(out.all < 260_000, `${out.all} triangles in all`);
});

test('a land that says nothing of the distance has something there, and none where that is said', async () => {
  const later = `out.trees = count('land-trees-far') + count('land-hedge-far'); out.wood = count('land-wood-wood') + count('land-wood-far');`, crate = `part('crate', geo.box(1, 1, 1), mat.surface('planks'), { at: [0, 0.5, 0] }); look.outdoor(); photo({ of: 'crate' });`;
  const a = await inPage(`land({ cover: 'grass' }); ${crate}`, later), b = await inPage(`land({ cover: ['leaves', 'moss'] }); ${crate}`, later), c = await inPage(`land({ cover: 'grass', far: 'none' }); ${crate}`, later);
  assert.ok(a.out.trees > 100, `a line of trees: ${a.out.trees}`); assert.ok(b.out.wood > 500, `the wood the leaves fell from: ${b.out.wood}`); assert.equal(c.out.trees + c.out.wood, 0, 'an empty horizon');
});

test('flowers nobody gave a place stand side by side, one on a pond floats on it, one set in a pot has earth round it, and a bell hangs', async () => {
  const { out, notes, error } = await inPage(`land({ relief: 'level', cover: 'grass', water: { kind: 'pond', side: 'middle', from: 6 } }); const lily = flower('lily', { form: 'rings', height: 0.12, size: 0.2, at: [0, 0] }); out.lily = lily.places.head[1]; look.outdoor(); eye(0, 1.2, 3);`, `out.box = box('lily-leaves');`);
  assert.equal(error, undefined); assert.ok(out.box[4] - out.box[1] < 0.2, `its leaves lie on the water: ${out.box[4] - out.box[1]}`); assert.ok(out.lily > out.box[1], 'its head stands above them'); assert.equal(notes.filter(q => /floating/.test(q)).length, 0);
  const b = await inPage(`const f = [0, 1, 2, 3].map(i => flower('f' + i, { form: 'bell', height: 0.2, size: 0.03, tilt: 60 })), a = flower('a', { form: 'cup', at: [1, 0], height: 0.4 }); out.feet = f.map(q => q.feet[0]); out.hang = f[0].places.head[1] < f[0].feet[0][1] + 0.2 && f[0].places.petal[1] < 0.2; part('pot', geo.lathe([[0.001, 0], [0.1, 0], [0.14, 0.2], [0.125, 0.2], [0.09, 0.02], [0.001, 0.02]]), mat.pbr({ color: '#b5633c' }), { at: [1, 0, 0] }); eye(0, 0.6, 3);`, `out.soil = box('a-soil');`);
  assert.equal(b.error, undefined); const feet = b.out.feet as number[][]; for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(feet[i][0] - feet[j][0], feet[i][2] - feet[j][2]) > 0.03, `${i} and ${j} stand apart`); assert.ok(b.out.hang, 'the bells hang'); assert.ok(b.notes.some(q => /a bell hangs/.test(q)) && b.notes.some(q => /nothing is said of where/.test(q)), 'and it is said');
  assert.ok(b.out.soil[4] > 0.1 && b.out.soil[4] < 0.2, `earth in the pot, under its edge: ${b.out.soil[4]}`);
});

test('shallow water stands over the bed all round, weed rises no higher than its surface, and what stands in it wets the water and is wetted', async () => {
  const { out, error } = await inPage(`const g = land({ relief: 'level', cover: ['sand', 'stones'], water: { kind: 'shallows', deep: 0.5 } }); plants('kelp', { form: 'kelp', height: 2, where: 'around', from: 1, to: 8 }); plants('grass', { form: 'eelgrass', where: 'around', from: 1, to: 8 }); rocks('stones', { size: [0.3, 0.8], from: 1, to: 6, count: 6 }); plants('wrack', { form: 'wrack', on: 'stones' }); part('post', geo.cylinder(0.1, 1.4), mat.surface('planks'), { at: [0, 0.7, 0] }); look.outdoor(); eye(0, 1.4, 5); out.water = g.water; out.bed = g.at(0, 0);`,
    `out.kelp = box('kelp-plants'); out.wrack = count('wrack-plants'); out.grass = count('grass-plants'); out.post = mesh('post').material.customProgramCacheKey(); const w = mesh('land-water'); out.rings = !!w;`);
  assert.equal(error, undefined); assert.ok(Math.abs(out.water - 0.5) < 0.01 && Math.abs(out.bed) < 0.1, `the bed is where the land is, ${out.bed}, and the water ${out.water} over it`); assert.ok(out.kelp[4] < 0.56, `the kelp lies over at the surface: ${out.kelp[4]}`); assert.ok(out.kelp[4] > 0.45, 'and comes up to it'); assert.ok(out.wrack > 100 && out.grass > 100, `weed on the stones ${out.wrack}, grass ${out.grass}`); assert.ok(out.rings); assert.match(out.post, /\|air\|wet$/, 'the post is wet at its foot');
});

test('behind something dark the air is pale, behind something light the wood is dark', async () => {
  const at = (c: string) => `land({ cover: 'grass' }); trees('wood', { where: 'behind', from: 8, to: 40 }); part('crate', geo.box(1, 1, 1), mat.pbr({ color: '${c}' }), { at: [0, 0.5, 0] }); look.outdoor({ time: 'day', haze: 0.3 }); photo({ of: 'crate' });`, later = `const m = mesh('wood-leaves') ?? mesh('wood-far'); out.leaf = m.material.color.g;`, dark = await inPage(at('#1c1612'), later), light = await inPage(at('#f2eee6'), later), mid = await inPage(at('#8a8478'), later);
  assert.ok(light.out.leaf < 0.7 * mid.out.leaf, `the wood behind the white crate is darker: ${light.out.leaf} to ${mid.out.leaf}`); assert.ok(dark.out.leaf >= mid.out.leaf, 'behind the black one it is not');
});

test('with wind everything that grows and all water moves and is back where it was after a round; without it nothing of that is there', async () => {
  const later = `const kit = arm.usedKit(), sway = m => !!mesh(m)?.geometry.getAttribute('sway'); out.blades = sway('land-blades'); out.leaves = sway('oak-leaves'); out.moves = kit.motion.motions.map(m => m.name + ' ' + m.duration + ' ' + m.loop); const at = t => { kit.motion.renderAt(t); let s = 0; arm.scene.traverse(o => { const v = o.material?.armatureMoment; if (typeof v === 'number') s += v; }); return s; }; out.t = [at(0), at(3), at(12), at(15)]; out.snow = count('land-snow'); kit.motion.renderAt(0); const shader = { vertexShader: '#include <common>\\n#include <begin_vertex>\\n#include <project_vertex>', fragmentShader: '#include <common>', uniforms: {} }; mesh('land-blades').material.onBeforeCompile(shader, arm.renderer); out.bends = shader.vertexShader.includes('transformed += gBlow('); out.power = shader.uniforms.bWind?.value.z ?? 0;`, place = (wind: string) => `land({ cover: 'grass', water: 'pond', falling: 'snow' }); trees('oak', { at: [4, -4], height: 6 }); look.outdoor({ ${wind} }); eye(0, 1.5, 7);`, a = await inPage(place('wind: 0.4'), later), b = await inPage(place(''), later);
  assert.equal(a.error, undefined); assert.equal(b.error, undefined); assert.ok(a.out.bends && Math.abs(a.out.power - 0.4) < 1e-6, `what draws the grass bends it, by the wind that was said: ${a.out.bends}, ${a.out.power}`); assert.ok(!b.out.bends); assert.ok(a.out.blades && a.out.leaves, 'grass and a tree made before the light was set both give'); assert.deepEqual(a.out.moves, ['wind 12 repeat']); assert.notEqual(a.out.t[0], a.out.t[1]); assert.ok(Math.abs(a.out.t[0] - a.out.t[2]) < 1e-9 && Math.abs(a.out.t[1] - a.out.t[3]) < 1e-9, `it comes round: ${a.out.t}`);
  assert.ok(!b.out.blades && !b.out.leaves && b.out.moves.length === 0, 'still air, still picture'); assert.ok(a.out.snow > 500 && b.out.snow > 500, 'snow hangs in the air of either');
});

test('level land stays level under what stands on it: nothing given a height lifts it, no far view sinks it, and who sits comes down with the seat', async () => {
  const { out, error } = await inPage(`look.outdoor(); const g = land({ relief: 'level', cover: 'sand', water: { kind: 'sea', side: 'behind', from: 60 }, path: { kind: 'asphalt', wide: 2.5, along: [[0, -5], [0, 25]] } }); vehicle('van', { at: [0, 0, 0], length: 5, width: 1.9, height: 2.2 });
seat('bench', { at: [-4, 0.42, 0], width: 1.5, made: 'wood' }); human('sitter', { pose: 'sit', at: [-4, 0.42, 0], on: 'bench' }); rocks('stone', { at: [0.3, 0.4], size: 1.2 }); photo({ of: 'van', fill: 0.4, height: 1.2 }); out.at = g.at;`,
    `const H = arm.sdk.land().at, van = box('van'), bench = box('bench'), who = box('sitter'), stone = box('stone'); out.round = [[4, 4], [-3, 3], [3, -4], [0, 6], [-6, 1]].map(q => H(...q)); out.under = H(0, 0); out.van = van; out.bench = bench[1] - H(-4, 0); out.who = who[1] - H(-4, 0.3); out.stone = stone; delete out.at;`);
  assert.equal(error, undefined); for (const y of [...out.round, out.under]) assert.ok(Math.abs(y) < 0.3, `the land is level about the van: ${out.round.map((v: number) => v.toFixed(2))}`);
  assert.ok(Math.max(...out.round) - Math.min(...out.round, out.under) < 0.35 && Math.abs(out.under - out.round[0]) < 0.3, 'and the van stands on no heap'); assert.ok(Math.abs(out.bench) < 0.05, `the bench stands on the land: ${out.bench}`); assert.ok(Math.abs(out.who) < 0.14, `and so do the feet of who sits on it: ${out.who}`);
  assert.ok(out.stone[0] > out.van[3] - 0.05 || out.stone[3] < out.van[0] + 0.05 || out.stone[2] > out.van[5] - 0.05 || out.stone[5] < out.van[2] + 0.05, 'the rock lies beside the van and not in it');
});

test('under a street the land stays below the road whatever stands there, and puddles in it are the street\'s own', async () => {
  const { out, notes, error } = await inPage(`look.outdoor(); street('lane', { houses: 4, sides: 2, road: 'cobbles', width: 7 }); land({ cover: 'earth', water: { kind: 'puddles' } }); vehicle('van', { at: [0, 0, 2], length: 5, width: 1.9, height: 2.2 }); photo({ of: 'van', fill: 0.5 });`,
    `const ray = new THREE.Raycaster(), road = []; arm.scene.traverse(o => { if (o.isMesh && /road/.test(o.name) && !/fade/.test(o.name)) road.push(o); }); const top = (o, x, z) => { ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObjects(o, true)[0]; return h ? h.point.y : null; }; out.gaps = [[0, 2], [0.6, 3.4], [0, -6], [1.5, 8]].map(q => [top(road, ...q), top([mesh('land')], ...q)]).filter(q => q[0] !== null && q[1] !== null).map(q => q[0] - q[1]); out.water = !!mesh('land-water');`);
  assert.equal(error, undefined); assert.ok(out.gaps.length >= 2, 'the road and the land under it are found'); for (const g of out.gaps) assert.ok(g > 0.04, `the land lies under the road: ${out.gaps.map((v: number) => v.toFixed(3))}`); assert.equal(out.water, false, 'no water of the land lies over the street'); assert.ok(notes.some(n => /puddles where a street/.test(n)));
});

test('a canal in the middle runs under its boat and between the houses on both sides; what was built into it stands back, the quays are level, and one looks along it', async () => {
  const { out, notes, error } = await inPage(`look.outdoor(); out.land = land({ relief: 'level', cover: 'cobbles', water: { kind: 'canal', side: 'middle', wide: 5 } }); building('left', { at: [-3.2, 0, -14], width: 6, depth: 5, storeys: 2 }); building('right', { at: [3.2, 0, -19], width: 6, depth: 5, storeys: 2 }); boat('barge', { kind: 'barge', length: 8 }); photo({ of: 'barge', side: 'left' });`,
    `const lies = out.land; delete out.land; const walls = id => { const b = new THREE.Box3(), q = new THREE.Box3(); mesh(id).traverse(m => { if (m.isMesh && !m.userData.armatureDecalOn && /plaster|brick|stone|dressed/.test(m.name)) b.union(q.setFromObject(m)); }); return [b.min.x, b.max.x]; }; out.bed = [-24, -12, 0, 8].map(z => lies.at(0, z)); out.quays = [-8, -2, 0, 3].flatMap(z => [lies.at(-3.4, z), lies.at(3.4, z)]); out.left = walls('left'); out.right = walls('right'); const c = arm.cameras.get('hero').camera, d = c.getWorldDirection(new THREE.Vector3()); out.eye = c.position.toArray(); out.way = [d.x, d.z]; out.barge = box('barge');`);
  assert.equal(error, undefined); for (const y of out.bed) assert.ok(y < -0.9, `water all along the middle: ${out.bed}`); for (const y of out.quays) assert.ok(Math.abs(y) < 0.12, `the quays are level: ${out.quays}`); assert.ok(out.left[1] < -2.7 && out.right[0] > 2.7, `the houses stand beside it: ${out.left} and ${out.right}`); assert.ok(notes.some(n => /stood in the canal; it stands back on the quay/.test(n)), 'and that is said');
  assert.ok(out.barge[0] > -2.5 && out.barge[3] < 2.5 && out.barge[2] < 0 && out.barge[5] > 0, `the boat lies where it was: ${out.barge}`); assert.ok(out.way[1] < -0.85 && out.eye[2] > 4, `seen along it, towards the houses: from ${out.eye} to ${out.way}`);
});

test('a cave is round whoever looks and what stands there, opens where that was said, and its rock overhead is no fault', async () => {
  const { out, error, notes } = await inPage(`land({ relief: { kind: 'cave', wide: 14, height: 6, opening: 'above' }, rock: 'limestone' }); part('crate', geo.box(0.8, 0.8, 0.8), mat.surface('planks'), { at: [0, 0.4, 0] }); look.outdoor({ sun: { azimuth: -40, elevation: 60 } }); eye(0, 1.5, 6);`,
    `const ray = new THREE.Raycaster(), shell = mesh('land-cave'), drips = mesh('land-cave-drips'), hit = (from, to) => { const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a); ray.set(a, d.clone().normalize()); ray.far = 60; const h = ray.intersectObject(shell, false)[0]; return h ? h.distance : null; };
     out.up = [[2.5, 1], [-2.5, -1], [0, 4], [3, -4]].map(([x, z]) => hit([x, 1, z], [x, 9, z])); out.side = [hit([0, 1, 0], [20, 1, 0]), hit([0, 1, 0], [-20, 1, 0]), hit([0, 1, 0], [0, 1, -60]), hit([0, 1, 5], [0, 1, 60])]; out.sight = hit([0, 1.5, 6], [0, 0.5, 0.5]);
     let sky = 0; for (let i = 0; i < 900; i++) { const a = i * 2.4, t = Math.sqrt((i + 0.5) / 900) * 1.3; if (hit([0, 1.2, 0], [Math.cos(a) * Math.sin(t), 1.2 + Math.cos(t), Math.sin(a) * Math.sin(t)]) === null) sky++; } out.sky = sky / 900;
     const p = drips.geometry.getAttribute('position'); out.near = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.7 && p.getY(i) < 1.4) out.near++; out.count = count('land-cave') + count('land-cave-drips'); out.lights = []; arm.scene.traverse(o => { if (o.isLight && !o.isLightProbeGrid && o.intensity > 0) out.lights.push(o.name); });`);
  assert.equal(error, undefined); assert.deepEqual(notes.filter(n => /put right/.test(n)), []); assert.ok(out.up.filter((v: number | null) => v !== null && v > 1.5 && v < 8).length >= 3, `rock overhead: ${out.up}`); for (const v of out.side) assert.ok(v !== null && v > 2 && v < 30, `rock on all sides: ${out.side}`);
  assert.ok(out.sight === null || out.sight > 6, 'nothing before what is looked at'); assert.ok(out.sky > 0.002 && out.sky < 0.12, `a hole in the roof and no more: ${out.sky}`); assert.equal(out.near, 0); assert.ok(out.count > 20_000 && out.count < 110_000, `${out.count} triangles`); assert.deepEqual(out.lights, ['look-sun-wide'], 'no light but what comes in');
});

test('a cave that is closed is lit by what burns in it, and one with nothing in it opens a little', async () => {
  const dark = await inPage(`land({ relief: { kind: 'cave', opening: 'none' }, rock: 'granite' }); look.outdoor(); eye(0, 1.5, 6);`, `out.open = !!mesh('land-cave');`); assert.equal(dark.error, undefined); assert.ok(dark.notes.some(n => /black unless a lamp or a fire burns/.test(n))); assert.equal(dark.out.open, true);
  const fire = await inPage(`const { lamp } = arm.sdk; land({ relief: 'mine' }); lamp('campfire', { kind: 'fire', at: [0, 0, 0] }); look.outdoor({ time: 'night' }); eye(0, 1.5, 5);`, `out.timber = count('land-cave-timber'); out.lights = []; arm.scene.traverse(o => { if (o.isPointLight && o.intensity > 0) out.lights.push(o.name); });`); assert.equal(fire.error, undefined); assert.ok(!fire.notes.some(n => /black unless/.test(n))); assert.ok(fire.out.timber > 300); assert.ok(fire.out.lights.length > 0);
});

test('a floe has its top where the ground would be and water on every side, others drift round it, and look.outdoor takes the words of what covers the ground', async () => {
  const { out, error } = await inPage(`out.land = land({ relief: 'level', cover: 'snow', water: { kind: 'sea', from: 8, ice: 0.4 } }); rocks('floe', { shape: 'floe', at: [0, 0], size: 3 }); part('crate', geo.box(0.5, 0.5, 0.5), mat.surface('planks'), { at: [0, 0.25, 0] }); look.outdoor(); eye(0, 1.5, 8);`,
    `const lies = out.land; delete out.land; out.floe = box('floe'); out.level = mesh('land-water').geometry.getAttribute('position').getY(0) + mesh('land-water').position.y; out.beds = [[2.1, 0], [-2.1, 0], [0, 2.2], [0, -2.2]].map(p => lies.at(...p)); out.ice = count('land-ice'); const p = mesh('land-ice').geometry.getAttribute('position'); out.near = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 1.1) out.near++;`);
  assert.equal(error, undefined); assert.ok(out.floe[4] > -0.03 && out.floe[4] < 0.16, `its top: ${out.floe[4]}`); assert.ok(out.level < -0.1 && out.level > -0.45, `the water: ${out.level}`); for (const y of out.beds) assert.ok(y < out.level - 0.08, `water beside it: ${out.beds} under ${out.level}`); assert.ok(out.ice > 2000); assert.equal(out.near, 0, 'none of the others lies in it');
  for (const kind of ['snow', 'leaves', 'mud']) { const q = await inPage(`look.outdoor({ ground: { kind: '${kind}' } }); part('post', geo.box(0.1, 1, 0.1), mat.surface('planks'), { at: [0, 0.5, 0] }); photo({ of: 'post' });`, `out.land = count('land');`); assert.equal(q.error, undefined); assert.ok(!q.notes.some(n => /there is no/.test(n)), `${kind}: ${q.notes.join(' | ')}`); assert.ok(q.out.land > 5000, `${kind} is laid as land: ${q.out.land}`); }
});

for (let k = 0; k < 3; k++) test(`what the book on nature has of single plants grows as it is written and stands on the ground (${k + 1} of 3)`, async () => {
  const list = book().filter(r => /(trees|plants|flower)\('/.test(r.code) && !/land\(|rows:|fence\(|along:|where:'(around|behind|sides|shore|water)'/.test(r.code)).filter((_, i) => i % 3 === k); let x = 0; const calls = list.map(({ code }, i) => { x += 5; const at = `[${x},0]`, potted = /in:'pot'/.test(code), own = code.replace(/thing\('pot',\{/, `thing('pot-${i}',{at:[${x},0,0],`).replace("in:'pot'", `in:'pot-${i}'`).replace(/(trees|plants|flower)\('[^']+',\{/, (_m, c) => `${c}('it-${i}',{`); return potted ? own : /at:\[/.test(own) ? own.replace(/at:\[\[.*?\]\]|at:\[[^\]]*\]/, `at:${at}`) : own.replace(`('it-${i}',{`, `('it-${i}',{at:${at},`); });
  const { out, error } = await inPage(`land({ relief: 'level', cover: 'lawn' }); look.outdoor();\n${calls.join(';\n')};\nphoto({ of: 'it-0' });`, `out.it = Array.from({ length: ${list.length} }, (_, i) => { const m = mesh('it-' + i); if (!m) return null; let t = 0; m.traverse(o => { if (o.isMesh) t += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3; }); return { b: box('it-' + i), t, y: arm.sdk.land().at(5 * (i + 1), 0) }; });`);
  assert.equal(error, undefined); const bad: string[] = []; list.forEach(({ name, code }, i) => { const q = out.it[i]; if (!q) { bad.push(`${name} is not there`); return; } if (!(q.t > 60 && q.t < 150_000)) bad.push(`${name}: ${q.t} triangles`); if (!(q.b[1] - q.y < (/in:'pot'/.test(code) ? 0.25 : 0.06) && q.b[1] - q.y > -0.35)) bad.push(`${name} stands ${(q.b[1] - q.y).toFixed(2)} m from the ground`); }); assert.deepEqual(bad, []); assert.ok(list.length > 6, `${list.length} are read`);
});
