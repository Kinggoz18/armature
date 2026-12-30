// Cloth that hangs and blows, and glasses that fill: by the numbers. No model needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { pourSaid, swaySaid } from '../src/page/meant.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-cloth-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

let n = 0;
/** Runs a program, and gives the corners of every mesh whose name has `match` in it, at each of the times. */
async function corners(program: string, match: string, times: number[], goes?: string) {
  const s = h.session(`cloth-${++n}`); if (goes) { s.described = true; s.assist = true; s.goes = goes; }
  const r = await s.run(program.replace(/\n\}\s*$/, '\n  globalThis.__scene = arm.scene;\n}'), { seed: 1 });
  assert.ok(r.load.ok, r.load.error ?? r.digest);
  const p = await s.ensurePage();
  const looks = await p.page.evaluate(({ match, times }) => times.map(t => {
    (window as unknown as { __armature: { renderAt(t: number): void } }).__armature.renderAt(t);
    type M = { isMesh?: boolean; name: string; geometry: { getAttribute(n: string): { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } }; matrixWorld: { elements: number[] } };
    const out: number[][] = [];
    (globalThis as unknown as { __scene: { updateMatrixWorld(f: boolean): void; traverse(f: (o: M) => void): void } }).__scene.updateMatrixWorld(true);
    (globalThis as unknown as { __scene: { traverse(f: (o: M) => void): void } }).__scene.traverse(o => {
      if (!o.isMesh || !o.name.includes(match)) return; const a = o.geometry.getAttribute('position'), e = o.matrixWorld.elements;
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); out.push([e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]); }
    });
    return out;
  }), { match, times });
  await s.close();
  return { r, looks };
}
/** How far the corner that went furthest went. */
const moved = (a: number[][], b: number[][]): number => Math.max(0, ...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1], p[2] - b[i][2])));

const COLS = 24, ROWS = 16, W = 1.2, H = 0.8;
const sheet = (cloth: string, turn = '') => `import * as THREE from 'three';
export default async function (arm) {
  const { part, mat, look, bake } = arm.sdk; look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 60); cam.position.set(1, 2, 4); cam.lookAt(0, 1.5, 0); arm.camera('hero', cam);
  const s = part('sheet', new THREE.PlaneGeometry(${W}, ${H}, ${COLS}, ${ROWS})${turn}, mat.pbr({ color: '#b02a20' }), { at: [0, 1.8, 0], fixed: true, finish: false });
  await bake.cloth({ object: s, ${cloth} });
}`;
/** The longest a thread of the grid got, and the shortest, as shares of its length as it was made: along the edges of the sheet. */
function edges(at: number[][]): [number, number] {
  const id = (i: number, j: number) => j * (COLS + 1) + i, l: number[] = [], d = (a: number, b: number) => Math.hypot(...[0, 1, 2].map(k => at[a][k] - at[b][k]));
  for (let i = 0; i < COLS; i++) for (const j of [0, ROWS]) l.push(d(id(i, j), id(i + 1, j)) / (W / COLS));
  for (let j = 0; j < ROWS; j++) for (const i of [0, COLS]) l.push(d(id(i, j), id(i, j + 1)) / (H / ROWS));
  return [Math.max(...l), Math.min(...l)];
}

test('a pinned sheet hangs with its edges within 5% of their length', async () => {
  for (const [what, cloth, turn] of [['by its top edge', `pins: 'top', duration: 3`, ''], ['by two corners', `pins: 'corners', duration: 4`, ''], ['level, by two corners', `pins: [[-0.6, 1.8, -0.4], [0.6, 1.8, -0.4]], duration: 4`, '.rotateX(-Math.PI / 2)']]) {
    const { looks: [end] } = await corners(sheet(cloth, turn), 'sheet', [4]);
    const [most, least] = edges(end);
    console.log(`${what}: edges from ${(100 * least).toFixed(1)}% to ${(100 * most).toFixed(1)}%`);
    assert.ok(most < 1.05 && least > 0.95, `${what}: ${least} to ${most}`);
  }
});

test('wind moves a flag, its held edge stays, and the same bake twice is the same', async () => {
  const flag = sheet(`pins: 'left', wind: 6, duration: 4`), a = await corners(flag, 'sheet', [0, 0.5, 3.999, 4]), b = await corners(flag, 'sheet', [0, 0.5]);
  const [t0, t1, near, end] = a.looks, pins = t0.map((_, i) => i).filter(i => i % (COLS + 1) === 0);
  console.log(`moved ${moved(t0, t1).toFixed(2)} m in half a second; seam ${moved(t0, end).toFixed(4)} m, before it ${moved(near, end).toFixed(4)} m`);
  assert.ok(moved(t0, t1) > 0.05);
  assert.ok(moved(pins.map(i => t0[i]), pins.map(i => t1[i])) < 1e-6);
  assert.ok(moved(t0, end) < 1e-6);
  assert.deepEqual(b.looks, [t0, t1]);
  const [most] = edges(t1); console.log(`edges in the wind up to ${(100 * most).toFixed(1)}%`); assert.ok(most < 1.08);
});

const FLAG = `export default async function (arm) {
  const { land, look, photo, solve, thing } = arm.sdk;
  look.outdoor({ time: 'day' }); land({ relief: 'level' });
  const f = thing('flag', { parts: [{ part: 'post', id: 'pole', height: 4 }, { part: 'banner', on: 'pole', size: [1.4, 0.9], color: '#b02a20' }] });
  photo({ of: f, fill: 0.8 });
  await solve();
}`;
const WASHING = `export default async function (arm) {
  const { land, look, photo, solve, thing } = arm.sdk;
  look.outdoor({ time: 'day' }); land({ relief: 'level' });
  const l = thing('washing-line', { parts: [{ part: 'post', id: 'a', height: 2, at: [-1.5, 0, 0] }, { part: 'post', id: 'b', height: 2, at: [1.5, 0, 0] }, { part: 'rope', from: [-1.5, 1.95, 0], to: [1.5, 1.95, 0] }, { part: 'banner', id: 'sheet', at: [-0.6, 1.0, 0], size: [0.9, 0.9], color: '#e8e4da' }, { part: 'garment', id: 'shirt', kind: 'shirt', at: [0.6, 1.2, 0] }] });
  photo({ of: l, fill: 0.8 });
  await solve();
}`;
const JUICE = (said: string) => `export default async function (arm) {
  const { look, photo, solve, thing } = arm.sdk;
  look.studio({});
  const table = thing('table', { parts: [{ part: 'table', width: 1, height: 0.75 }] });
  const g = thing('glass', { ${said}, on: table });
  photo({ of: g, fill: 0.7 });
  await solve();
}`;

test('a flag that is said to flutter waves from its pole', async () => {
  const { looks: [a, b] } = await corners(FLAG, 'flies', [0, 0.4], 'A red flag flutters on a tall pole.');
  console.log(`flag: ${moved(a, b).toFixed(2)} m in 0.4 s`); assert.ok(moved(a, b) > 0.05);
});

test('washing that is said to flap swings on its line, and the line stays up', async () => {
  const { looks: [a, b] } = await corners(WASHING, 'hangs', [0, 0.8], 'Washing flaps on a line in the wind.');
  console.log(`washing: ${moved(a, b).toFixed(2)} m in 0.8 s, from ${Math.max(...a.map(p => p[1])).toFixed(2)} m up`);
  assert.ok(moved(a, b) > 0.05);
  assert.ok(Math.max(...a.map(p => p[1])) > 1.7, 'the washing is up on its line');
});

test('poured juice rises from nothing to its level and never falls; a level said on the part is heard', async () => {
  const times = Array.from({ length: 17 }, (_, i) => i / 2);
  for (const said of [`parts: [{ part: 'glass', size: [0.08, 0.13], material: 'glass', fill: 'orange juice', level: 0.6 }]`, `parts: [{ part: 'glass', size: [0.08, 0.13], material: 'glass' }], fill: 'orange juice', level: 0.6`]) {
    const { looks, r } = await corners(JUICE(said), 'fills', times, 'Orange juice pours into a glass on a table.');
    // The stream is named after the liquid, and is left out of its height.
    const heights = looks.map(l => { const own = l.slice(0, l.length - 13 * 49); return Math.max(...own.map(p => p[1])) - Math.min(...own.map(p => p[1])); });
    console.log(`juice: ${heights.map(x => (1000 * x).toFixed(0)).join(' ')} mm`);
    for (let i = 1; i < heights.length; i++) assert.ok(heights[i] >= heights[i - 1] - 1e-6);
    assert.ok(heights[0] < 0.005 && heights.at(-1)! > 0.05 && heights.at(-1)! < 0.09);
    assert.ok(!r.notes.some(x => /has no "level"|has no "fill"/.test(x)));
  }
});

test('a program that says so itself is heard, whatever words the request has', async () => {
  const flag = FLAG.replace("thing('flag', { parts", "thing('flag', { sways: 1, parts"), { looks: [a, b] } = await corners(flag, 'flies', [0, 0.4], 'A red flag on a tall pole.');
  assert.ok(moved(a, b) > 0.05, 'the flag waves');
  const { looks } = await corners(JUICE(`parts: [{ part: 'glass', size: [0.08, 0.13], material: 'glass', fill: 'apple juice' }], pours: 'pour'`), 'fills', [0, 7], 'An alchemist has a glass on the table.');
  const [empty, full] = looks.map(l => { const own = l.slice(0, l.length - 13 * 49); return Math.max(...own.map(p => p[1])) - Math.min(...own.map(p => p[1])); });
  assert.ok(empty < 0.005 && full > 0.05, `from ${empty} m to ${full} m`);
});

test('where the request says nothing of it, nothing moves', async () => {
  for (const [program, goes] of [[FLAG, 'A red flag on a tall pole.'], [JUICE(`parts: [{ part: 'glass', fill: 'water' }]`), 'A glass of water stands on a table.'], [FLAG, undefined]] as const) {
    const s = h.session(`cloth-still-${++n}`); if (goes) { s.described = true; s.assist = true; s.goes = goes; }
    const r = await s.run(program, { seed: 1 }); assert.ok(r.load.ok, r.load.error ?? r.digest);
    assert.equal((await (await s.ensurePage()).call('renderAt', 0)).moves, false, goes ?? 'a still scene');
    await s.close();
  }
});

test('a drink that is poured or a vessel that is named fills; light, rain and a flap on a bag move nothing', () => {
  const glass = [{ part: 'glass', fill: 'water' }];
  for (const [said, want] of [['Somebody pours coffee.', 'pour'], ['A waiter fills a glass.', 'fill'], ['A glass fills with water.', 'fill'], ['A glass fills the frame.', null],
    ['Light pours through the window onto a vase of flowers.', null], ['Rain pours down outside while a glass of water waits on the sill.', null], ['Steam pours from the kettle next to a mug of coffee.', null]] as const)
    assert.equal(pourSaid(said, 'glass', glass), want, said);
  assert.ok(swaySaid('Flags flap over the gate.') > 0);
  for (const said of ['A satchel with a leather flap sits by a shirt on a chair.', 'Smoke billows from the chimney behind the cottage.']) assert.equal(swaySaid(said), 0, said);
});
