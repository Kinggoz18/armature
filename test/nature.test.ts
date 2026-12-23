// A place in nature from its description: each test runs a short program in the page and asserts what is measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-nature-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Run a program in a fresh page: what it left in `out`, once before and once after the scene was finished, and the notes. */
async function inPage(body: string, later = '', seed = 1): Promise<{ out: Out; notes: string[]; error?: string }> {
  const url = `/programs/nature-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { land, trees, plants, rocks, part, geo, mat, look, shot, solve } = arm.sdk, out = {}; globalThis.__out = out;
  const mesh = id => arm.scene.getObjectByName(id), count = id => { const m = mesh(id); return m ? m.geometry.index.count / 3 : 0; };
  const box = id => { const b = new THREE.Box3().setFromObject(mesh(id)); return [...b.min.toArray(), ...b.max.toArray()]; };
  const sum = id => { const p = mesh(id).geometry.getAttribute('position').array; let s = 0; for (let i = 0; i < p.length; i += 7) s = (s * 31 + Math.round(p[i] * 1e4)) | 0; return s; };
  const eye = (x, y, z) => { const c = new THREE.PerspectiveCamera(40, 1.5, 0.05, 500); c.position.set(x, y, z); c.lookAt(0, y * 0.8, 0); arm.camera('hero', c); };
  ${body}
  await solve();
  ${later}
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed }), load = await page.call('load', url, seed, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {}; await page.close(); return { out, notes: (load as { notes?: string[] }).notes ?? [], error: load.error };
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
