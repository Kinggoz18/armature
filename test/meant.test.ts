// What was said is what is done, though it was said in few words: the hands go to a pot where it stands, a town lies far off, a bottle topples. Each is run in the page and measured there.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { kindOf } from '../src/page/people/move.ts';

let h: Harness, work = '', n = 0; after(async () => { if (work) { await h.stop(); rmSync(work, { recursive: true, force: true }); } });
type Fact = { id: string; min: number[]; max: number[] };
/** What is there at some moments, and what the harness said and found wrong. */
async function scene(body: string, times = [0]): Promise<{ at: Fact[][]; said: string; failing: string[] }> {
  if (!work) { work = mkdtempSync(path.join(os.tmpdir(), 'armature-meant-')); h = await Harness.start({ workDir: work }); }
  const s = h.session(`meant-${++n}`); s.assist = true; s.described = true; const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) { const { human, thing, seat, land, look, photo, solve } = arm.sdk; void THREE; ${body} await solve(); }`); assert.ok(r.facts, r.digest.slice(0, 900));
  const page = await s.ensurePage(), at: Fact[][] = []; for (const t of times) { await page.call('renderAt', t); at.push((await page.call('facts')).objects as Fact[]); } await s.close(); return { at, said: `${r.digest}\n${(r.notes ?? []).join('\n')}`, failing: r.gates.filter(g => !g.ok).map(g => g.gate) };
}
const box = (l: Fact[], name: string): { min: number[]; max: number[] } => { const own = l.filter(o => o.id === name || o.id.startsWith(`${name}-`)); assert.ok(own.length, `${name} is there`); return { min: [0, 1, 2].map(i => Math.min(...own.map(o => o.min[i]))), max: [0, 1, 2].map(i => Math.max(...own.map(o => o.max[i]))) }; };

test('a verb is understood as people write it', () => {
  const said = (w: string): string | undefined => kindOf(w, false, () => {})?.kind; assert.deepEqual(['jogs', 'jogging', 'strolls', 'strolling', 'sprints', 'dances', 'dancing', 'waves', 'walk'].map(said), ['run', 'run', 'walk', 'walk', 'run', 'dance', 'dance', 'wave', 'walk']);
});

test('what is worked on stays where it stands, with the hands round it, and whoever sits there is held by the seat', async () => {
  const { at: [l], failing } = await scene(`look.studio(); thing('wheel', { parts: [{ part: 'case', id: 'tray', at: [0, 0.52, 0], size: [0.5, 0.06, 0.5], material: 'painted steel' }, { part: 'case', id: 'post', at: [0, 0, 0.18], size: [0.12, 0.52, 0.12], material: 'painted steel' }] }); /* with room for the knees */ thing('clay-pot', { on: 'wheel', parts: [{ part: 'vessel', id: 'pot', width: 0.18, height: 0.2, profile: [[0.7, 0], [1, 0.5], [0.8, 1]], open: true, material: 'terracotta' }] }); seat('stool', { kind: 'stool', at: [0, 0, -0.6] }); human('potter', { at: [0, 0, -0.5], facing: 0, on: 'stool', doing: { what: 'pull', with: 'both hands', at: 'clay-pot' } }); photo({ of: ['potter', 'clay-pot'], touches: ['potter left hand > clay-pot inside', 'potter right hand > clay-pot outside'] });`);
  const pot = box(l, 'clay-pot'), wheel = box(l, 'wheel'); assert.ok(Math.abs(pot.min[1] - wheel.max[1]) < 0.01, `the pot is on the wheel: ${pot.min[1]} over ${wheel.max[1]}`); for (const s of ['right', 'left']) { const q = box(l, `potter-hand-${s}`); assert.ok([0, 1, 2].every(i => q.min[i] < pot.max[i] + 0.05 && q.max[i] > pot.min[i] - 0.05), `the ${s} hand is at it: ${JSON.stringify([q, pot])}`); } assert.ok(!failing.includes('supported'), failing.join(', '));
});

test('a town far off is one, on grass as on asphalt', async () => {
  for (const cover of ['lawn', 'tarmac']) { const { at: [l], said } = await scene(`look.outdoor(); land({ relief: 'level', cover: '${cover}', far: { kind: 'city', height: 90 } }); thing('kiosk', { parts: [{ part: 'case', id: 'body', size: [1.6, 2.4, 1.6], material: 'red enamel' }] }); photo({ of: 'kiosk' });`); assert.ok(l.some(o => o.id.startsWith('town-beyond')), cover); assert.doesNotMatch(said, /there is no "city"/); }
});

test('a bottle that topples stands at first and lies at the end, to the side that was said, and nothing else is moved', async () => {
  const { at: [l, m], failing } = await scene(`look.studio(); thing('crate', { parts: [{ part: 'case', id: 'body', at: [-1, 0, 0], size: [0.6, 0.5, 0.5], material: 'pine' }] }); thing('bottle', { at: [0.4, 0.2], parts: [{ part: 'vessel', id: 'glass', width: 0.3, height: 1, material: 'green glass' }], move: { kind: 'topples', towards: 'right', after: 0.2 } }); photo({ of: ['crate', 'bottle'] });`, [0, 8]);
  const a = box(l, 'bottle'), b = box(m, 'bottle'); assert.ok(a.max[1] > 0.95 && b.max[1] < 0.45 && b.max[0] > a.max[0] + 0.4, `it lies, to the right: ${JSON.stringify([a, b])}`); assert.ok(b.min[1] > -0.04, `on the ground, as near as the box round something that lies aslant can say: ${b.min[1]}`); assert.deepEqual(box(l, 'crate'), box(m, 'crate')); assert.deepEqual(failing, []);
});

test('a pot is held with the end of its spout over the cup, and an animal puts its head down to what lies there', async () => {
  const pot = await scene(`look.studio(); thing('board', { parts: [{ part: 'case', id: 'top', size: [1.2, 0.05, 0.7], material: 'oak' }] }); thing('teapot', { on: 'board', at: [-0.3, 0], parts: [{ part: 'vessel', id: 'pot', size: [0.16, 0.14], material: 'white porcelain' }, { part: 'spout', on: 'pot right' }, { part: 'handle', style: 'ear', on: 'pot left', size: [0.07, 0.09] }] }); thing('cup', { on: 'board', at: [0.25, 0], parts: [{ part: 'vessel', id: 'bowl', size: [0.08, 0.09], material: 'glass' }] }); photo({ of: 'teapot', touches: ['teapot spout > cup inside'], story: ['Tea is poured from a teapot into a cup'] });`);
  const p = box(pot.at[0], 'teapot'), c = box(pot.at[0], 'cup'); assert.match(pot.said, /held up to pour/); assert.ok(p.max[0] > c.min[0] && p.max[0] < c.max[0], `the spout ends over the cup: ${p.max[0]} between ${c.min[0]} and ${c.max[0]}`); assert.ok(p.max[1] > c.max[1] + 0.02, `the spout is above the cup: ${p.max[1]} over ${c.max[1]}`);
  const goat = await scene(`land({ relief: 'level', cover: 'grass' }); look.outdoor({ time: 'morning' }); arm.sdk.body('goat', { real: { body: 1.3, height: 0.75, tail: 0.15, weight: 60 }, at: [0, 0, 0], facing: 80, pose: 'stand', legs: { feet: 'hooves' }, coat: 'hair', color: '#c9b89a' }); thing('apple', { on: 'ground', at: [0.9, 0.1], parts: [{ part: 'ball', id: 'apple', size: 0.08, material: 'red skin' }] }); photo({ of: 'goat', touches: ['goat mouth > apple'], story: ['A goat eats a fallen apple'] });`);
  const a = box(goat.at[0], 'apple'); assert.match(goat.said, /its head goes down to apple/); assert.ok(a.min[1] < 0.05 && a.max[1] < 0.2, `the apple lies on the ground: ${a.min[1]}`);
});

test('cloth that was laid over something stays over it, and is neither tipped nor lifted to its top', async () => {
  const r = await scene(`look.studio(); thing('press', { parts: [{ part: 'case', id: 'bed', size: [0.5, 0.05, 0.3], material: 'painted steel' }, { part: 'case', id: 'post', on: 'bed top', at: [0.8, 0], size: [0.06, 0.25, 0.1], material: 'painted steel' }, { part: 'case', id: 'head', on: 'post top', size: [0.3, 0.05, 0.08], material: 'painted steel' }] }); thing('fabric', { real: [0.35, 0.004, 0.18], on: 'press bed', at: [-0.3, 0], looks: 'blue cotton #3a6bbf', build(g, mat) { const q = new THREE.PlaneGeometry(0.35, 0.18, 28, 20); q.rotateX(-Math.PI / 2); const P = q.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, 0.008 * Math.sin(P.getX(i) * 28)); q.computeVertexNormals(); g.add(new THREE.Mesh(q, mat('woven blue cotton #3a6bbf'))); } }); photo({ of: 'press', touches: ['press head > fabric'], story: ['A press with a length of blue fabric on it', 'the fabric lies on the bed'] });`);
  const f = box(r.at[0], 'fabric'), p = box(r.at[0], 'press'); assert.ok(f.min[1] < p.max[1] + 0.005, `the cloth is at the press, not over it: ${f.min[1]} of ${p.max[1]}\n${r.said.slice(0, 1500)}`); assert.doesNotMatch(r.said, /fabric: it is said to lie/);
});
