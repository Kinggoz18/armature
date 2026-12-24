// The picture that is handed over (src/page/darkroom.ts): many looks with a lens, lights that have a size and a sky that things keep out. And what
// the harness puts right by itself among described things (src/page/apart.ts), and what it says of a program that forgets what it wrote (guard.ts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createHost, type Host } from '../src/host/tools.ts';
import { exportRevision } from '../src/host/export.ts';
import { decodePng } from '../src/eval/png.ts';
import { clearBy, outline } from '../src/page/apart.ts';
import { forgotten } from '../src/page/guard.ts';

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-developed-')); host = createHost({ workDir: work, files: true }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });
const WHITE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', rgb = (f: { width: number; height: number; channels: number; data: Uint8Array }) => { const out = new Uint8Array(f.width * f.height * 3); for (let i = 0; i < f.width * f.height; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = f.data[f.channels * i + k]; return { width: f.width, height: f.height, rgb: out }; }, png = (s: string) => rgb(decodePng(Buffer.from(s.replace(/^data:image\/png;base64,/, ''), 'base64')) as never);
type Pic = ReturnType<typeof png>;

test('how far one outline has to go to come clear of another, along any way', () => {
  const box = (x: number, z: number, w: number, d: number): [number, number][] => outline([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x, z]]);
  assert.equal(box(0, 0, 2, 1).length, 4, 'a place inside is no corner'); assert.equal(clearBy(box(0, 0, 1, 1), box(3, 0, 1, 1), [1, 0]), 0);
  assert.ok(Math.abs(clearBy(box(0, 0, 2, 2), box(1.5, 0, 2, 2), [-1, 0]) - 0.5) < 1e-9); assert.ok(Math.abs(clearBy(box(0, 0, 2, 2), box(1.5, 0, 2, 2), [1, 0]) - 3.5) < 1e-9); assert.ok(Math.abs(clearBy(box(0, 0, 2, 2), box(1.5, 0, 2, 2), [0, 1]) - 2) < 1e-9);
});

test('what is written down and never made is told, with the call that makes it; what is used is not', () => {
  const l = forgotten("export default async function (arm) {\n const { room, human } = arm.sdk;\n const kitchen = { size: [4, 3, 2.6], floor: { made: 'stone' }, walls: { made: 'brick' } };\n const who = { sex: 'female', age: 30, wear: ['dress'] };\n human('ann', who); // kitchen\n const small = { a: 1 };\n}");
  assert.equal(l.length, 1); assert.match(l[0], /"kitchen" is written down and never used.*room\(kitchen\) makes it/);
});

test('a developed picture: dark under what stands close over the ground, out of focus far behind, the same twice, and the scene as it was', async () => {
  const h = await host.harness(), s = h.session('dark'); s.assist = true; s.shape = 1.5;
  const r = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, photo, solve } = arm.sdk; look.outdoor({ time: 'day', sun: { azimuth: -60, elevation: 60 }, ground: { kind: 'concrete' } });
  const legs = [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]].map(([x, z], i) => part('leg-' + i, geo.box(0.06, 0.12, 0.06), mat.pbr({ color: 0x555555 }), { at: [x, 0.06, z], fixed: true })), slab = part('slab', geo.box(2, 0.5, 1), mat.pbr({ color: 0xb04030, roughness: 0.7 }), { at: [0, 0.37, 0], fixed: true }); void legs;
  for (let i = -6; i <= 6; i++) part('post-' + (i + 6), geo.box(0.12, 3, 0.12), mat.pbr({ color: i % 2 ? 0x111111 : 0xeeeeee }), { at: [i * 0.9, 1.5, -22], fixed: true });
  photo({ of: slab, fill: 0.6, lens: 85, height: 'eye' }); await solve();
}`);
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); const p = await s.ensurePage(), before = await p.call('beauty', undefined, 128), take = async (looks: number) => png((await p.call('referenceFrame', WHITE, 60, 40, 480, looks)).png), plain = await take(1), dark = await take(24), again = await take(24);
  assert.deepEqual(Buffer.from(dark.rgb), Buffer.from(again.rgb), 'the same scene gives the same picture'); assert.equal((await p.call('beauty', undefined, 128)).hash, before.hash, 'nothing in the scene has changed');
  const lum = (f: Pic, x: number, y: number) => { const i = 3 * (Math.round(y) * f.width + Math.round(x)); return (0.3 * f.rgb[i] + 0.59 * f.rgb[i + 1] + 0.11 * f.rgb[i + 2]) / 255; };
  // Posts far behind: how much the light changes from one place to the next along a line over the slab.
  const rough = (f: Pic) => { let t = 0; for (let x = 1; x < f.width; x++) t = Math.max(t, Math.abs(lum(f, x, f.width / 1.5 * 0.12) - lum(f, x - 1, f.width / 1.5 * 0.12))); return t; }; assert.ok(rough(dark) < 0.8 * rough(plain), `far posts stay as sharp as they were: ${rough(dark)} against ${rough(plain)}`);
  let under = [1, 1]; for (let y = 0.4; y < 0.95; y += 0.01) { const Y = (y * dark.width) / 1.5, a = lum(dark, dark.width / 2, Y), b = lum(plain, plain.width / 2, Y); if (a < under[0]) under = [a, b]; } assert.ok(under[0] < under[1] * 0.92, `under the slab it is ${under[0]}, and was ${under[1]}`);
});

test('an exported page develops the same picture while nothing moves', async () => {
  const h = await host.harness(), s = h.session('page'); s.assist = true; s.shape = 1.5;
  const r = await s.run("export default async function (arm) {\n const { thing, look, photo, solve } = arm.sdk; look.studio({ background: '#cfd6d2' });\n const t = thing('pot', { parts: [{ part: 'vessel', width: 0.2, height: 0.24, material: 'ceramic', color: '#3a6a8a' }] });\n photo({ of: t, fill: 0.6 }); await solve();\n}"); assert.ok(r.facts, r.digest);
  const e = await exportRevision(s, { formats: ['html'], allowFailing: true }), want = png((await (await s.ensurePage()).call('referenceFrame', WHITE, 60, 40, 300)).png), b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const page = await (await b.newContext({ viewport: { width: 300, height: 200 }, offline: true })).newPage(), errors: string[] = []; page.on('pageerror', x => errors.push(String(x))); await page.goto('file://' + path.join(e.dir, 'scene.html')); let mean = Infinity;
    for (let i = 0; i < 60 && mean > 0.6; i++) { await page.waitForTimeout(500); const got = rgb(decodePng(await page.screenshot()) as never); let d = 0; for (let k = 0; k < want.rgb.length; k++) d += Math.abs(want.rgb[k] - got.rgb[k]); mean = d / want.rgb.length; } assert.deepEqual(errors, []); assert.ok(mean < 0.6, `the page is ${mean} off`);
  } finally { await b.close(); }
});

test('a scene with a wide land round a small thing can be turned from where its picture was taken, not from far off', async () => {
  const h = await host.harness(), s = h.session('wide'); s.assist = true; s.shape = 1.5;
  const r = await s.run("export default async function (arm) {\n const { thing, look, land, photo, solve } = arm.sdk; look.outdoor({ time: 'day' }); land({ cover: 'grass' });\n const t = thing('pot', { parts: [{ part: 'vessel', width: 0.2, height: 0.24, material: 'ceramic', color: '#3a6a8a' }] });\n photo({ of: t, fill: 0.6 }); await solve();\n}"); assert.ok(r.facts, r.digest);
  const e = await exportRevision(s, { formats: ['html'], allowFailing: true }), b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const eye = async (hash: string): Promise<number[]> => { const page = await (await b.newContext({ viewport: { width: 300, height: 200 }, offline: true })).newPage(); await page.goto('file://' + path.join(e.dir, 'scene.html') + hash); await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean }).armatureReady === true, null, { timeout: 60000 });
      return page.evaluate(() => { const a = (window as unknown as { armature: { renderAt(t: number): void; scene: { getObjectByName(n: string): { modelViewMatrix: { elements: number[] } } | undefined; traverse(f: (o: { isMesh?: boolean; name: string; modelViewMatrix: { elements: number[] } }) => void): void } } }).armature; a.renderAt(0); let at: number[] = []; a.scene.traverse(o => { if (o.isMesh && /^pot/.test(o.name)) at = o.modelViewMatrix.elements.slice(12, 15); }); return at; }); };
    const kept = await eye(''), free = await eye('#explore'); assert.equal(kept.length, 3); assert.ok(kept.every((v, k) => Math.abs(v - free[k]) < 0.01), `the pot is seen from ${kept} in the picture and from ${free} in the free view`);
  } finally { await b.close(); }
});

test('described things that stand in each other are set apart with what is on them, and what hangs over a table is put down on it', async () => {
  const h = await host.harness(), s = h.session('apart'); s.assist = true; s.shape = 1.5;
  const r = await s.run("export default async function (arm) {\n const { vehicle, table, thing, look, photo, solve } = arm.sdk; look.outdoor({ time: 'day', ground: { kind: 'grass' } });\n const van = vehicle('van', { length: 4.4, width: 1.8, height: 2, facing: 30, paint: '#d97e28' });\n table('picnic', { made: 'wood', width: 1.6, depth: 0.8, legs: 'trestle', at: [1.6, 0, 1.0] });\n thing('jug', { at: [1.7, 0.95, 1.1], parts: [{ part: 'vessel', width: 0.14, height: 0.24, material: 'ceramic', color: '#fff' }] });\n photo({ of: van, fill: 0.55 }); await solve();\n}");
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); assert.match(r.assisted!.join('\n'), /picnic [\d.]+ m aside, out of van/); const top = Math.max(...r.facts!.objects.filter(o => o.assembly === 'picnic').map(o => o.max[1])), foot = Math.min(...r.facts!.objects.filter(o => o.assembly === 'jug').map(o => o.min[1])); assert.ok(Math.abs(foot - top) < 0.012, `the jug stands at ${foot} m, the top of the table is at ${top} m`);
});
