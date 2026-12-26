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
