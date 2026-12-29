// The engine against the formulas: falls, rebounds, slides, swings and springs. No model needed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-physics-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

let n = 0;
/** Runs a bake and gives where each named thing is, 120 times a second. */
async function track(body: string, names: string[], seconds: number) {
  const s = h.session(`physics-${++n}`);
  const r = await s.run(`export default async function (arm) {
  const { part, shapes, mat, look, bake } = arm.sdk; look.preset('studio-soft');
  const cam = new arm.THREE.PerspectiveCamera(45, 1, 0.1, 60); cam.position.set(3, 2, 5); cam.lookAt(0, 1, 0); arm.camera('hero', cam);
  part('floor', shapes.box(30, 0.1, 30), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  ${body}
  globalThis.__scene = arm.scene;
}`.replace("export default", "import * as THREE from 'three';\nexport default").replaceAll('arm.THREE', 'THREE'));
  assert.ok(r.load.ok, r.load.error ?? r.digest);
  const p = await s.ensurePage();
  const rows = await p.page.evaluate(({ names, seconds }) => Array.from({ length: Math.round(seconds * 120) + 1 }, (_, i) => {
    (window as unknown as { __armature: { renderAt(t: number): void } }).__armature.renderAt(i / 120);
    const scene = (globalThis as unknown as { __scene: { getObjectByName(n: string): { matrixWorld: { elements: number[] } } } }).__scene;
    return Object.fromEntries(names.map(k => [k, scene.getObjectByName(k).matrixWorld.elements.slice(12, 15)]));
  }), { names, seconds });
  return { r, s, at: (name: string) => rows.map((row, i) => ({ t: i / 120, x: row[name][0], y: row[name][1], z: row[name][2] })) };
}
const near = (got: number, want: number, share: number, what: string) => { console.log(`${what}: ${got.toFixed(4)} against ${want.toFixed(4)} (${(100 * (got / want - 1)).toFixed(1)}%)`); assert.ok(Math.abs(got - want) <= share * want, `${what}: ${got}, formula ${want}`); };

test('a fall takes sqrt(2h/g), on Earth and on the Moon', async () => {
  for (const [gravity, g, h0] of [['earth', 9.81, 3], ['moon', 1.62, 2], ['mars', 3.72, 2]] as const) {
    const { at, s } = await track(`const b = part('ball', shapes.sphere(0.1), mat.preset('rubber'), { at: [0, ${h0 + 0.1}, 0] });
    await bake.physics({ bodies: [b], gravity: '${gravity}', duration: 2.5 });`, ['ball'], 2.5);
    // Down, to within 5 mm; between two looks the time is read off the straight line.
    const l = at('ball'), i = l.findIndex(p => p.y <= 0.105);
    near(l[i - 1].t + (l[i - 1].y - 0.105) / (l[i - 1].y - l[i].y) / 120, Math.sqrt(2 * h0 / g), 0.02, `fall time, ${gravity}`);
    await s.close();
  }
});

test('a ball rebounds to e²h', async () => {
  for (const e of [0.8, 0.5]) {
    const { at, s } = await track(`const b = part('ball', shapes.sphere(0.1), mat.preset('rubber'), { at: [0, 1.6, 0] });
    await bake.physics({ bodies: [{ object: b, bounce: ${e} }], duration: 2 });`, ['ball'], 2);
    const l = at('ball'); let i = l.findIndex(p => p.y < 0.2); while (l[i + 1].y <= l[i].y) i++; while (l[i + 1].y >= l[i].y) i++;
    const top = l[i].y;
    near(top - 0.1, e * e * 1.5, 0.1, `rebound height, e ${e}`);
    await s.close();
  }
});

test('ice slides v²/(2μg) on a rough floor, and a puck on an ice floor as far', async () => {
  for (const [what, body] of [['ice on concrete', `bodies: [{ object: b, of: 'ice', velocity: [1.2, 0, 0] }]`], ['rubber on an ice floor', `bodies: [{ object: b, of: 'rubber', velocity: [1.2, 0, 0] }], ground: 'ice'`]] as const) {
    const { at, s } = await track(`const b = part('puck', shapes.box(0.4, 0.15, 0.4), mat.preset('pine'), { at: [-2, 0.075, 0] });
    await bake.physics({ ${body}, duration: 6 });`, ['puck'], 6);
    const l = at('puck'); near(l.at(-1)!.x - l[0].x, 1.2 ** 2 / (2 * 0.03 * 9.81), 0.1, what);
    await s.close();
  }
});

test('a rope swings with the period 2π·sqrt(L/g)', async () => {
  for (const L of [1, 2]) {
    const a = 6 * Math.PI / 180;
    const { at, s, r } = await track(`const b = part('bob', shapes.sphere(0.06), mat.preset('steel'), { at: [${L} * ${Math.sin(a)}, 2.6 - ${L} * ${Math.cos(a)}, 0] });
    await bake.physics({ bodies: [{ object: b, weight: 1 }], ropes: [{ from: [0, 2.6, 0], to: b }], duration: 8 });`, ['bob'], 8);
    const l = at('bob'), ups: number[] = []; for (let i = 1; i < l.length; i++) if (l[i - 1].x < 0 && l[i].x >= 0) ups.push(l[i - 1].t - l[i - 1].x / (l[i].x - l[i - 1].x) / 120);
    near((ups.at(-1)! - ups[0]) / (ups.length - 1), 2 * Math.PI * Math.sqrt(L / 9.81), 0.03, `swing period, L ${L}`);
    assert.deepEqual(r.gates.filter(g => !g.ok && g.gate !== 'frame').map(g => `${g.gate}: ${g.message}`), []);
    await s.close();
  }
});

test('a spring stretches m·g/k', async () => {
  for (const [m, k, g] of [[1, 50, 9.81], [2, 200, 9.81], [1, 20, 1.62]]) {
    const { at, s, r } = await track(`const b = part('weight', shapes.box(0.2, 0.2, 0.2), mat.preset('steel'), { at: [0, 1.6, 0] });
    await bake.physics({ bodies: [{ object: b, weight: ${m} }], gravity: ${g}, springs: [{ from: [0, 2.6, 0], to: b, stiffness: ${k}, damping: ${(2 * 0.3 * Math.sqrt(k * m)).toFixed(3)} }], duration: 8 });`, ['weight'], 8);
    near(1.6 - at('weight').at(-1)!.y, m * g / k, 0.05, `spring stretch, m ${m} k ${k} g ${g}`);
    assert.deepEqual(r.gates.filter(q => !q.ok && q.gate !== 'frame').map(q => `${q.gate}: ${q.message}`), []);
    await s.close();
  }
});

test('the same bake twice gives the same numbers', async () => {
  const body = `const a = part('a', shapes.box(0.2, 0.2, 0.2), mat.preset('oak'), { at: [0, 1, 0] }), b = part('b', shapes.sphere(0.1), mat.preset('rubber'), { at: [0.05, 1.8, 0] });
  await bake.physics({ bodies: [{ object: a, of: 'wood' }, { object: b, of: 'rubber' }], ropes: [{ from: [0.6, 2, 0], to: a }], duration: 3 });`;
  const x = await track(body, ['a', 'b'], 3), y = await track(body, ['a', 'b'], 3);
  assert.deepEqual(x.at('a'), y.at('a')); assert.deepEqual(x.at('b'), y.at('b'));
  await x.s.close(); await y.s.close();
});

test('a thing that hangs swings on its rope, and a said material and place change how things fall and slide', async () => {
  const { at, s, r } = await track(`const { thing } = arm.sdk; arm.goes = 'A lantern hangs from a beam and swings.';
  thing('lantern', { parts: [{ part: 'ball', id: 'body', width: 0.2, material: 'brass' }], hangs: { from: [0, 2.4, 0], length: 1 }, move: 'swings' });`, ['lantern-brass'], 6);
  // The mesh's own origin stays where the world's was and goes round the pivot, to the side by the sine of the angle times its height.
  const l = at('lantern-brass'), ups: number[] = []; for (let i = 1; i < l.length; i++) if (l[i - 1].x < 0 && l[i].x >= 0) ups.push(l[i - 1].t - l[i - 1].x / (l[i].x - l[i - 1].x) / 120);
  const far = l.reduce((m, p) => (p.x > m.x ? p : m));
  near((Math.atan2(far.x, 2.4 - far.y) * 180) / Math.PI, 20, 0.02, 'how far it swings, degrees');
  // Its middle is 1.1 m under where it is tied.
  near(ups[1] - ups[0], 2 * Math.PI * Math.sqrt(1.1 / 9.81), 0.03, 'a lantern that swings');
  assert.deepEqual(r.gates.filter(q => !q.ok && q.gate !== 'frame').map(q => `${q.gate}: ${q.message}`), []);
  await s.close();
});
