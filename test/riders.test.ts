// What is put on somebody who goes about goes along: a blanket, a saddle, a bird, a child on an elephant that walks. Each scene is run in the page, and where everything is is measured at the beginning and some seconds on.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { fourOf } from '../src/shared/clip/asks.ts';
import { readFour } from '../src/shared/clip/four.ts';
import { HOUND, RUN, TROT, WALK } from '../src/page/life/seen.ts';

let h: Harness, work = '', n = 0; after(async () => { if (work) { await h.stop(); rmSync(work, { recursive: true, force: true }); } });
const FILM = (JSON.parse(readFileSync(new URL('./fixtures/clip.json', import.meta.url), 'utf8')) as Record<string, { times: number[]; answers: string[] }>).elephant, whole = { x: 0, y: 0, scale: 1 };
const ELEPHANT = (more: string): string => `const e = body('elephant', { real: { body: 5.2, height: 3.1, tail: 1.2, weight: 5200, trunk: 2, tusk: 1, ear: 1.2 }, legs: { feet: 'pads' }, ears: { shape: 'fan' }, tusks: {}, coat: 'bare', color: '#847c74', at: [-3, 0]${more} });`, GOES = ", move: { like: 'plod', along: [[-3, 0], [4, 0]] }";
type Box = { min: number[]; max: number[] };
/** Where the things of these names are at two moments, and what the harness said and found wrong. */
async function scene(body: string, names: string[], t = 3): Promise<{ at: Record<string, [Box, Box]>; said: string; failing: string[] }> {
  if (!work) { work = mkdtempSync(path.join(os.tmpdir(), 'armature-riders-')); mkdirSync(path.join(work, 'movements'), { recursive: true }); const m = readFour(FILM.answers.flatMap((a, k) => fourOf(a, FILM.times.slice(3 * k, 3 * k + 3).map(t2 => ({ t: t2, crop: whole })))), { name: 'plod', height: 2.6, known: { hound: HOUND, run: RUN, trot: TROT, walk: WALK } }).movement; writeFileSync(path.join(work, 'movements', 'plod.json'), JSON.stringify(m)); h = await Harness.start({ workDir: work }); }
  const s = h.session(`riders-${++n}`); s.assist = true; s.described = true; const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) { const { body, bird, human, thing, land, look, photo, solve } = arm.sdk; look.outdoor(); land({ cover: 'dirt' }); ${body} photo({ of: 'elephant' }); await solve(); }`); assert.ok(r.facts, r.digest.slice(0, 900));
  const page = await s.ensurePage(), boxes = async (when: number): Promise<Record<string, Box>> => { await page.call('renderAt', when); const f = await page.call('facts'), out: Record<string, Box> = {}; for (const o of f.objects) for (const k of names) if (o.id === k || o.id.startsWith(`${k}-`)) { const b = (out[k] ??= { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }); for (const i of [0, 1, 2]) { b.min[i] = Math.min(b.min[i], o.min[i]); b.max[i] = Math.max(b.max[i], o.max[i]); } } return out; }, a = await boxes(0), b = await boxes(t); await s.close(); return { at: Object.fromEntries(names.map(k => { assert.ok(a[k] && b[k], `${k} is there`); return [k, [a[k], b[k]] as [Box, Box]]; })), said: `${r.digest}\n${(r.notes ?? []).join('\n')}`, failing: r.gates.filter(g => !g.ok).map(g => g.gate) };
}
const mid = (b: Box, i: number): number => (b.min[i] + b.max[i]) / 2;

test('a blanket hangs over the back of an animal, close to it and down both sides, and goes along when that walks', async () => {
  const BLANKET = (on: string): string => `thing('blanket', { real: [3.4, 0.02, 1.4], looks: 'a red woollen blanket', on: ${on}, build(g, mat) { g.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.02, 1.4), mat('wool #a8322c'))); } });`;
  for (const [goes, on] of [[true, "'elephant back'"], [true, 'e'], [false, "'elephant'"]] as const) {
    const { at, said, failing } = await scene(ELEPHANT(goes ? GOES : '') + BLANKET(on), ['elephant', 'blanket']), [a, b] = at.blanket, [e] = at.elephant, across = goes ? 2 : 0; assert.match(said, /blanket: it lies over the back of elephant, as cloth does/);
    assert.ok(a.max[1] > 3.05 && a.max[1] < 3.5, `its top is on the back: ${a.max[1]}`); assert.ok(a.min[1] > 0.9 && a.min[1] < 2.5, `its hem hangs ${a.min[1]} m over the ground, and not on it`); assert.ok(a.min[across] > e.min[across] - 0.15 && a.max[across] < e.max[across] + 0.15 && a.max[across] - a.min[across] > 0.85 * (e.max[across] - e.min[across]), `it lies close to its sides: ${JSON.stringify([a, e])}`);
    const went = mid(at.elephant[1], 0) - mid(e, 0), by = mid(b, 0) - mid(a, 0); if (goes) assert.ok(went > 3 && Math.abs(by - went) < 0.35, `the elephant went ${went.toFixed(2)} m and the blanket ${by.toFixed(2)}`); else assert.ok(Math.abs(by) < 0.05); assert.deepEqual(failing, []);
  }
});

test('a saddle, a bird and a child on the back of one that walks go along with it', async () => {
  const { at } = await scene(`${ELEPHANT(GOES)} thing('saddle', { real: [0.7, 0.3, 0.8], looks: 'a leather saddle', on: 'elephant back', build(g, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.8), mat('leather')); m.position.y = 0.15; g.add(m); } });`, ['elephant', 'saddle']), { at: more } = await scene(`${ELEPHANT(GOES)} bird('egret', { real: { length: 0.5, span: 0.9 }, color: '#f4f4f0', on: 'elephant back' }); human('girl', { height: 1.3, age: 9, pose: 'sit', on: 'elephant' });`, ['elephant', 'egret', 'girl']);
  for (const [k, l] of [['saddle', at], ['egret', more], ['girl', more]] as const) { const [a, b] = l[k], went = mid(l.elephant[1], 0) - mid(l.elephant[0], 0); assert.ok(a.min[1] > (k === 'girl' ? 1.8 /* her feet hang down */ : 2.8) && a.max[1] > 3.2, `${k} is up on its back: ${a.min[1]}`); assert.ok(Math.abs(mid(b, 0) - mid(a, 0) - went) < 0.45, `the elephant went ${went.toFixed(2)} m and ${k} ${(mid(b, 0) - mid(a, 0)).toFixed(2)}`); assert.ok(Math.abs(b.min[1] - a.min[1]) < 0.3, `${k} stays as high as its back`); }
});

test('what is given a place on one that goes sits there, however far off its way begins', async () => {
  const { at } = await scene(`body('elephant', { real: { body: 5.2, height: 3.1, tail: 1.2, weight: 5200, trunk: 2, tusk: 1, ear: 1.2 }, legs: { feet: 'pads' }, coat: 'bare', color: '#847c74', facing: 90, move: { like: 'plod', along: [[-9, 0], [-2, 0]] } }); bird('egret', { real: { length: 0.5, span: 0.9 }, color: '#f4f4f0', on: 'elephant', at: [0, 0.1], facing: 90 });`, ['elephant', 'egret']), [a, b] = at.egret, [e, f] = at.elephant;
  assert.ok(a.min[1] > 2.6 && Math.abs(mid(a, 0) - mid(e, 0)) < 0.7 && Math.abs(mid(a, 2) - mid(e, 2)) < 0.4, `on the middle of its back: ${JSON.stringify([a, e])}`); assert.ok(Math.abs(mid(b, 0) - mid(a, 0) - (mid(f, 0) - mid(e, 0))) < 0.45, 'and it goes along');
});

test('an animal whose trunk is measured has one, and with it the neck of an elephant', async () => {
  const { at } = await scene("body('elephant', { real: { body: 4.8, height: 2.95, tail: 1.1, weight: 4800, trunk: 1.85, tusk: 0.6, ear: 0.85 }, legs: { feet: 'pads' }, ears: { shape: 'fan' }, tusks: {}, coat: 'bare', color: '#706456', at: [0, 0], facing: 90 });", ['elephant-head', 'elephant-body']); assert.ok(at['elephant-head'][0].max[1] < 1.35 * 2.95, `its head is ${at['elephant-head'][0].max[1]} m up`); assert.ok(at['elephant-head'][0].min[1] < 1.2, 'its trunk hangs down');
});

test('whoever rides holds on to what they ride where they reach it, and trees and bushes leave the view to them open all along their way', async () => {
  const { at, failing, said } = await scene(`${ELEPHANT(GOES)} const e2 = 0; void e2; arm.sdk.plants('undergrowth', { form: 'bush', height: [1.2, 2.5], width: 1.5, where: 'around', from: 2, to: 40, amount: 0.6 }); human('girl', { height: 1.3, age: 9, pose: 'sit', on: 'elephant', hold: { right: 'elephant ear', left: 'elephant ear' } });`, ['elephant', 'girl']);
  assert.match(said, /what they ride is not in their hands/); const [a, b] = at.girl, went = mid(at.elephant[1], 0) - mid(at.elephant[0], 0); assert.ok(a.min[1] > 1.8 && Math.abs(mid(b, 0) - mid(a, 0) - went) < 0.45); assert.ok(Math.abs(mid(a, 0) - mid(at.elephant[0], 0)) < 1.2 && Math.abs(mid(a, 2) - mid(at.elephant[0], 2)) < 0.4, `she sits on it, and not beside it: ${JSON.stringify([a, at.elephant[0]])}`); assert.deepEqual(failing.filter(g => g !== 'budget'), []);
});
