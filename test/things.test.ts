// Made things, described (src/page/things): objects put together from parts, vehicles and boats. Each test runs a short program in the page and
// asserts facts measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';
import { DATA, everything, written } from '../scripts/cookbook.ts';
import { COOKBOOK } from '../src/shared/cookbook.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-things-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let n = 0;
async function inPage(body: string, seed = 1): Promise<{ out: Out; error?: string; said: string[] }> {
  const url = `/programs/things-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { thing, vehicle, boat, aircraft, body, look } = arm.sdk, out = {}, box = o => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o, true); return { min: b.min.toArray(), max: b.max.toArray(), size: b.getSize(new THREE.Vector3()).toArray() }; };
  const count = o => { let k = 0; o.traverse(m => { if (m.isMesh) k += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3; }); return k; };
  const sum = o => { let s = 0; o.traverse(m => { if (m.isMesh) for (const x of m.geometry.attributes.position.array) s = (s * 31 + Math.round(x * 1e5)) % 1e9; }); return s; };
  const sound = o => { let bad = 0; o.traverse(m => { if (m.isMesh) for (const k of ['position', 'normal', 'skin']) for (const x of m.geometry.attributes[k]?.array ?? []) if (!Number.isFinite(x)) bad++; }); return bad; };
  ${body}
  globalThis.__out = out;
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed }), load = await page.call('load', url, seed, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {};
  await page.close(); return { out, error: load.error, said: ((load as { notes?: string[] }).notes ?? []) };
}
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('with a name and nothing else, a thing, a vehicle, a boat and an aircraft are each built whole and stand on the ground', async () => {
  const { out, error } = await inPage(`for (const [k, f] of Object.entries({ thing, vehicle, boat, aircraft })) { const o = f(k); out[k] = { ...box(o), tris: count(o), bad: sound(o) }; }`);
  assert.equal(error, undefined); for (const k of ['thing', 'vehicle', 'boat', 'aircraft']) { near(out[k].min[1], 0, 0.004, `${k} stands on the ground`); assert.equal(out[k].bad, 0, `${k} has a number that is none`); assert.ok(out[k].tris > 500 && out[k].tris < 260000, `${k}: ${out[k].tris} triangles`); }
  near(out.vehicle.size[2], 4.2, 0.35, 'the length of a vehicle that was given none');
});

test('what is asked for is measured: a vehicle has its length, width and height, its front looks along +Z and turns with facing', async () => {
  const { out, error } = await inPage(`const v = vehicle('van', { length: 5, width: 1.9, height: 2.2, mirrors: 'none', body: { screen: [0.01, 0.05] } }); out.v = box(v); out.wheel = v.places['wheel-1-left']; out.moves = Object.keys(v.moves);
const w = vehicle('side', { length: 5, width: 1.9, height: 2.2, facing: 90, at: [10, 0, 3] }); out.w = box(w); out.turned = w.places['wheel-1-left'];`);
  assert.equal(error, undefined); near(out.v.size[2], 5, 0.25, 'length'); near(out.v.size[0], 1.9, 0.12, 'width'); near(out.v.size[1], 2.2, 0.08, 'height'); assert.ok(out.wheel[2] > 1 && out.wheel[0] > 0.6, 'the first wheel is in front, on the left'); assert.deepEqual(out.moves.filter((k: string) => k.startsWith('wheel')).length, 4);
  near(out.w.size[0], 5, 0.25, 'length across, when it is turned a quarter'); assert.ok(out.turned[0] > 11, 'its front looks to +X then');
});

test('a part is set where it is said to be: on the face, at its shares, turned to the surface, as many times as asked', async () => {
  const { out, error } = await inPage(`const t = thing('set', { parts: [{ part: 'case', id: 'box', size: [0.4, 0.3, 0.2] }, { part: 'knob', id: 'a', on: 'box front', at: [0.5, -0.5], size: 0.03 }, { part: 'knob', id: 'b', on: 'box right', at: [0, 0], size: 0.03 }, { part: 'vessel', id: 'jar', at: [1, 0, 0], width: 0.2, height: 0.3, profile: [[1, 0], [1, 1]] }, { part: 'handle', id: 'ear', on: 'jar right', size: 0.12, style: 'ear' }, { part: 'leg', id: 'leg', on: 'jar bottom', at: 'corners' }] }); out.p = t.places;`);
  assert.equal(error, undefined); const p = out.p; const y0 = p.box[1] - 0.15; near(p.a[0], 0.1, 0.004, 'a quarter of the width to the right'); near(p.a[1] - y0, 0.075, 0.004, 'a quarter of the height up'); near(p.a[2], 0.1, 0.004, 'on the front'); near(p.b[0], 0.2, 0.004, 'on the right side'); near(p.ear[0], 1.1, 0.012, 'on the jar, not beside it'); assert.ok(['leg', 'leg-2', 'leg-3', 'leg-4'].every(k => p[k]), 'four legs at the corners');
});

test('a teapot written in metres is a teapot: its outline is read as shares, spout, handle and lid are fitted to it, on opposite sides, and it is seen from the side', async () => {
  const { out, error } = await inPage(`const t = thing('pot', { facing: 0, material: 'blue enamel', parts: [{ part: 'vessel', id: 'body', width: 0.35, height: 0.18, profile: [[0.14, 0], [0.17, 0.08], [0.175, 0.12], [0.14, 0.15], [0.13, 0.18]] }, { part: 'spout', on: 'body front', size: 0.028, path: [[0, 0, 0], [0.1, 0.01, 0]] }, { part: 'handle', on: 'body front', size: 0.028 }, { part: 'lid', on: 'body top', size: 0.05 }] }); out.box = box(t); out.p = t.places; out.said = arm.notes.filter(n => /put right/.test(n)).join(' | ');
const u = thing('cup', { parts: [{ part: 'vessel', id: 'cup', width: 90, height: 100 }, { part: 'handle', on: 'cup', size: 0.004 }] }); out.cup = box(u);`);
  assert.equal(error, undefined); const { spout, handle, body, lid } = out.p, [w, high, deep] = out.box.size; assert.ok(high > 0.2 && high < 0.36, `it is as high as it was said to be, and its lid: ${high}`); assert.ok(w > 0.35 * 1.25 && w < 0.35 * 2.2 && w > deep * 1.2, `spout and handle stand out on either side of it, across the view: ${w} by ${deep}`);
  assert.ok((spout[0] - body[0]) * (handle[0] - body[0]) + (spout[2] - body[2]) * (handle[2] - body[2]) < -0.01, 'they are on opposite sides'); assert.ok(Math.abs(spout[0] - body[0]) > 2 * Math.abs(spout[2] - body[2]), 'the spout does not point at the viewer'); assert.ok(Math.abs(lid[1] - 0.18) < 0.02, 'the lid lies on the mouth'); for (const w0 of ['in shares', 'fitted to body', 'from the side']) assert.ok(out.said.includes(w0), `${w0} is said: ${out.said}`);
  near(out.cup.size[1], 0.1, 0.01, 'a cup of 100 is one of 100 millimetres'); assert.ok(out.cup.size[0] > 0.09 * 1.2, 'and its handle can be held');
});

test('a vessel lies where it is laid and keeps its faces: across the view, towards the viewer, or leaning up from there', async () => {
  const { out, error } = await inPage(`const barrel = o => ({ part: 'vessel', id: 'barrel', solid: true, width: 0.2, height: 0.5, ...o });
for (const [k, o] of Object.entries({ across: { lie: true }, rolled: { roll: 90 }, ahead: { lie: 'front' }, turned: { turn: [90, 0, 0] } })) out[k] = box(thing(k, { parts: [barrel(o)] })).size;
const t = thing('set', { parts: [barrel({ lie: true }), { part: 'dial', id: 'dial', on: 'barrel front', size: 0.1 }, { part: 'knob', id: 'knob', on: 'barrel right', size: 0.05 }, { part: 'button', id: 'button', on: 'barrel top', at: [0.6, 0], size: 0.03 }] }); out.p = t.places;
const s = thing('stand', { parts: [{ part: 'vessel', id: 'post', solid: true, width: 0.04, height: 0.4 }, { part: 'vessel', id: 'pipe', on: 'post top', lie: 'front', tilt: 30, solid: true, width: 0.06, height: 0.5 }, { part: 'lens', id: 'lens', on: 'pipe front', size: 0.05 }, { part: 'vessel', id: 'can', on: 'post front', upright: true, solid: true, width: 0.1, height: 0.2 }] }); out.s = s.places;`);
  assert.equal(error, undefined); for (const k of ['across', 'rolled']) { near(out[k][0], 0.5, 0.01, `${k}: its length is across`); near(out[k][1], 0.2, 0.01, `${k}: it is as high as it is thick`); } for (const k of ['ahead', 'turned']) near(out[k][2], 0.5, 0.01, `${k}: its length is towards the viewer`);
  const p = out.p; near(p.dial[2], 0.1, 0.01, 'the dial is on the side that looks to the viewer'); near(p.dial[1], 0.1, 0.01, 'in the middle of it'); near(p.knob[0], 0.25, 0.01, 'the knob is at its right end'); near(p.button[1], 0.2, 0.01, 'the button is on top'); near(p.button[0], 0.15, 0.01, 'and to the right');
  const s = out.s; assert.ok(s.lens[2] > 0.18 && s.lens[1] > s.pipe[1] + 0.08, 'a pipe laid on a post and tilted looks up and forward'); near(s.can[2], 0.02 + 0.05, 0.004, 'what stands against a post touches it with its side'); near(s.can[1], 0.2, 0.01, 'at the height it was put');
});

test('what a name says is a roller, a knob or a dial is made as that part, and a sheet on a roller is its paper; what carries other parts stays as it is', async () => {
  const { out, error } = await inPage(`const t = thing('machine', { parts: [{ part: 'case', id: 'box', size: [0.3, 0.1, 0.3] }, { part: 'vessel', id: 'platen', on: 'box top', at: [0, 0.4], width: 0.3, height: 0.03, profile: [[1, 0], [0.5, 1]] }, { part: 'case', id: 'paper', on: 'platen top', size: [0.2, 0.001, 0.12] }, { part: 'text', on: 'paper front', text: 'Good morning' }, { part: 'vessel', id: 'knobL', on: 'box left', width: 0.03, height: 0.02 }, { part: 'case', id: 'dial', on: 'box front', size: [0.1, 0.1, 0.02] }, { part: 'dial', id: 'face', on: 'dial front', size: 0.08 }] });
out.box = box(t); out.moves = Object.keys(t.moves); out.said = arm.notes.filter(n => /put right/.test(n)).join(' | ');`);
  assert.equal(error, undefined); assert.ok(out.moves.includes('platen'), 'the platen is a roller, which turns'); assert.ok(out.box.size[0] > 0.31, `it lies across, with a knob at each end: ${out.box.size[0]}`); assert.ok(out.box.size[1] > 0.22 && out.box.size[1] < 0.5, `its paper stands up behind it: ${out.box.size[1]}`);
  for (const w of ['the kit has a roller', 'the kit has a knob', 'is the paper of "platen"']) assert.ok(out.said.includes(w), `${w} is said: ${out.said}`); assert.ok(!out.said.includes('"dial" was'), 'the box a dial is let into stays a box');
});

test('what is said once of a pair is made for both: arms with their hands, legs with their feet, pans at both ends of a beam; and a beam lies over both posts', async () => {
  const { out, error } = await inPage(`const t = thing('toy', { parts: [{ part: 'case', id: 'trunk', size: [0.2, 0.2, 0.1] }, { part: 'tube', id: 'arm', on: 'trunk right', at: [0, 0.6], path: [[0, 0, 0], [0.05, 0, 0], [0.06, -0.1, 0.02]], thick: 0.02, mirror: true }, { part: 'ball', id: 'hand', on: 'arm end', width: 0.04 }, { part: 'vessel', id: 'leg', on: 'trunk bottom', at: [0.5, 0], solid: true, width: 0.04, height: 0.1, mirror: true }, { part: 'case', id: 'shoe', on: 'leg bottom', size: [0.05, 0.02, 0.08] }] }); out.toy = t.places; out.box = box(t);
const b = thing('scales', { at: [2, 0, 0], parts: [{ part: 'vessel', id: 'post', solid: true, width: 0.05, height: 0.3 }, { part: 'cast', id: 'beam', on: 'post top', path: [[-0.2, 0, 0], [0.2, 0, 0]], thick: 0.02 }, { part: 'vessel', id: 'pan', on: 'beam end', hang: 0.15, width: 0.1, height: 0.02, mirror: true }] }); out.scales = b.places;
const g = thing('gate', { at: [4, 0, 0], parts: [{ part: 'vessel', id: 'post', at: [0.3, 0, 0], mirror: true, solid: true, width: 0.05, height: 0.4 }, { part: 'case', id: 'beam', on: 'post top', size: [0.8, 0.05, 0.06] }] }); out.gate = g.places; out.wide = box(g).size;`);
  assert.equal(error, undefined); const t = out.toy, both = (o: Record<string, number[]>, a: string, x = 0) => { assert.ok(o[a] && o[`${a}-2`], `there are two: ${a}`); near(o[a][0] - x, -(o[`${a}-2`][0] - x), 0.003, `${a} on either side`); near(o[a][1], o[`${a}-2`][1], 0.003, `${a} at one height`); }; for (const k of ['hand', 'leg', 'shoe']) both(t, k); near(out.box.min[1], 0, 0.002, 'it stands on its shoes');
  both(out.scales, 'pan', 2); near(out.scales['post-top'][1] - out.scales['pan-top'][1], 0.15, 0.012, 'the pans hang that far down'); near(out.gate.beam[0], 4, 0.004, 'the beam is in the middle between the posts'); near(out.wide[0], 0.8, 0.01, 'and as long as it was said to be');
});

test('three plain posts called legs, placed in metres, are a tripod that stands; a pipe narrows, and what is set on its end goes on the way it goes', async () => {
  const { out, error } = await inPage(`const leg = (id, x, y) => ({ part: 'vessel', id, on: 'plate bottom', at: [x, y], solid: true, width: 0.04, height: 0.75 });
const t = thing('rig', { parts: [{ part: 'case', id: 'plate', size: [0.16, 0.03, 0.16], material: 'brass' }, leg('leg1', 0.065, 0), leg('leg2', -0.0325, 0.0563), leg('leg3', -0.0325, -0.0563), { part: 'tube', id: 'tube', on: 'plate top', path: [[0, 0, 0], [0.4, 0.3, 0]], thick: [0.02, 0.05] }, { part: 'vessel', id: 'cell', on: 'tube end', solid: true, width: 0.06, height: 0.05 }] });
out.p = t.places; out.box = box(t); out.said = arm.notes.filter(n => /put right/.test(n)).join(' | ');`);
  assert.equal(error, undefined); const p = out.p; near(out.box.min[1], 0, 0.004, 'it stands on the ground'); near(p.plate[1] - 0.015, 0.75, 0.02, 'as high as its legs are long'); assert.ok(p.leg1[0] > 0.05 && p.leg2[0] < -0.02, 'the legs are apart, where the metres say'); assert.ok(-out.box.min[0] > 0.15, `they stand out to the left as well: ${out.box.min[0]}`);
  const run = [p.cell[0] - p['tube'][0], p.cell[1] - p['tube'][1]]; near(run[1] / run[0], 0.75, 0.12, 'what is on the end of the pipe goes on along it'); for (const w of ['the kit has a leg', 'was given in metres']) assert.ok(out.said.includes(w), `${w} is said: ${out.said}`);
});

test('a back higher than the seat it is on rises from it, arms at its sides look forward as the seat does, and what is round a post looks outwards', async () => {
  const { out, error } = await inPage(`const t = thing('rig', { parts: [{ part: 'case', id: 'seat', size: [0.5, 0.1, 0.5] }, { part: 'case', id: 'rest', on: 'seat back', at: [0, 1], size: [0.46, 0.6, 0.1] }, { part: 'case', id: 'arm', on: 'seat right', at: [0, 1], size: [0.06, 0.2, 0.48], mirror: true }, { part: 'vessel', id: 'post', on: 'seat bottom', solid: true, width: 0.06, height: 0.3 }, { part: 'cast', id: 'spoke', on: 'post bottom', around: 5, path: [[0, 0, 0], [0, -0.02, 0.3]], thick: 0.03 }] }); out.p = t.places; out.box = box(t);`);
  assert.equal(error, undefined); const p = out.p, seat = p.seat[1]; near(p.rest[1], seat + 0.3, 0.02, 'the back begins at the level of the seat'); assert.ok(p.rest[2] < -0.25, 'behind it'); near(p.arm[0], 0.28, 0.01, 'an arm lies along the side, not across it'); near(p['arm-2'][0], -0.28, 0.01, 'and one at the other'); near(out.box.size[1], 0.3 + 0.05 + 0.6 + 0.035, 0.05, 'how high it is'); assert.ok(out.box.max[0] > 0.27 && out.box.max[2] > 0.27, 'the spokes reach out all round');
});

test('a word that is not the kit\'s own is made as what it means, an unknown one by the size it has, and a size that dwarfs the whole is brought down', async () => {
  const { out, error } = await inPage(`const t = thing('machine', { parts: [{ part: 'case', id: 'box', size: [0.3, 0.1, 0.25] }, { part: 'bail', id: 'bail', on: 'box top', at: [0, 0.3], size: [0.28, 0.015] }, { part: 'lever', on: 'box top', at: [-0.4, 0.2], size: 0.05 }, { part: 'ribbon', on: 'box top', at: [0, 0.5], size: [0.2, 0.008] }] }); out.box = box(t);
const u = thing('gadget', { at: [2, 0, 0], parts: [{ part: 'base', id: 'base', size: [0.3, 0.05, 0.2] }, { part: 'column', id: 'column', on: 'base top', size: [0.5, 0.04] }, { part: 'gubbins', id: 'gubbins', on: 'base front', size: [0.2, 0.01] }, { part: 'knob', id: 'knob', on: 'base top', at: [0.6, 0], size: 5 }, { part: 'handel', on: 'base right' }] }); out.u = box(u);
out.said = arm.notes.filter(n => /put right/.test(n)).join(' | ');`);
  assert.equal(error, undefined); assert.ok(out.box.size[1] < 0.18, `a bail is a thin bar over the box, no ball: ${out.box.size[1]} m high`); assert.ok(out.box.size[0] < 0.33); near(out.u.size[1], 0.55, 0.06, 'a column stands up as long as it is, and nothing is higher');
  for (const w of ['bail: a thin bar on two posts 0.28 long is made', 'ribbon: a flat band 0.2 long is made', 'column: a round post 0.5 long and 0.04 thick is made', 'there is no part "gubbins"; by its size a round bar 0.2 long and 0.01 thick', 'is more than the whole it is on']) assert.ok(out.said.includes(w), `"${w}" is said: ${out.said}`); assert.ok(!/handel/.test(out.said) || /handle/.test(out.said));
  const { KNOWN, meaning } = await import('../src/page/things/words.ts'); assert.ok(KNOWN > 300, `${KNOWN} words are known`); for (const w of ['hob', 'oven', 'door', 'pedal', 'hopper', 'platen', 'spool', 'funnel', 'axle', 'shelf', 'hook']) assert.ok(meaning(w, ['door', 'hob', 'hook', 'pedal', 'spool']), `${w} means something`); assert.equal(meaning('bal', ['ball', 'dial']), null, 'a short word is not matched by its spelling');
});

/** Calls as they are printed, each run by itself: what it measures, and what the kit said of it. */
async function printed(calls: { name: string; code: string }[]): Promise<Out> {
  const { out, error } = await inPage(`let had = 0; const one = (name, make) => { const o = make(); out[name] = { ...box(o), tris: count(o), bad: sound(o), said: arm.notes.slice(had).filter(n => /put right/.test(n)) }; had = arm.notes.length; };\n${calls.map(c => `one(${JSON.stringify(c.name)}, () => ${c.code});`).join('\n')}`);
  assert.equal(error, undefined); for (const { name } of calls) { const o = out[name]; assert.deepEqual(o.said, [], `${name} has something to put right`); near(o.min[1], 0, 0.004, `${name} stands on the ground`); assert.equal(o.bad, 0, `${name} has a number that is none`); assert.ok(o.tris > 500 && o.tris < 150000, `${name}: ${o.tris} triangles`); } return out;
}
test('every pattern of the page is built as it is printed, with nothing to put right, within the cost of a thing', async () => {
  const all = [...readFileSync(new URL('../docs/calls/patterns.txt', import.meta.url), 'utf8').matchAll(/^ {2}(thing\('([^']+)'.*\))$/gm)].map(m => ({ name: m[2], code: m[1] })); assert.ok(all.length >= 3, `${all.length} patterns are read`); await printed(all);
});
test('the cookbook a build picks from is what its page says, and no two in it have one name', () => {
  const all = everything(); assert.equal(readFileSync(DATA, 'utf8'), written(all), 'run node scripts/cookbook.ts'); assert.deepEqual(all.map(r => r.code), COOKBOOK.map(r => r.code)); assert.ok(all.length > 80); assert.equal(new Set(all.map(r => r.name)).size, all.length); for (const r of all) { assert.ok(r.about.split(' ').length <= 12, `${r.name}: ${r.about}`); assert.ok(r.code.length < 720, `${r.name}: ${r.code.length} characters`); }
});
for (let k = 0; k < 3; k++) test(`every way to build in the cookbook runs as it is shown, with nothing to put right (${k + 1} of 3)`, async () => { await printed(COOKBOOK.filter(r => r.family === 'things').filter((_, i) => i % 3 === k)); });

test('odd arguments are put right and said, and nothing throws where the meaning is plain', async () => {
  const { out, error } = await inPage(`const v = vehicle('odd', { length: '4', width: 1.7, hieght: 1.5, wheels: { diameter: 0.6, rim: 'aloy', width: -3 }, axles: [0.2, 'back'], body: { screen: 'steep', bonnet: 9 }, doors: 'many', paint: 'worn duck egg blue', lamps: { style: 'oval' } }); out.v = box(v);
const t = thing('odd-thing', { parts: [{ part: 'box', size: [0.3, 0.2, 0.2] }, { part: 'dail', on: 'box frnt', at: [9, 0], size: 'big' }, { part: 'gubbins', on: 'nowhere' }, 7, null] }); out.t = box(t);
const b = boat('odd-boat', { length: 5, bow: 'pointy', sails: 'red canvas', mast: true, cabins: { from: 0.4, to: 0.6 } }); out.b = box(b); const c = body('float', { wheels: { diameter: 0.5 }, length: 3.5, width: 1.4, height: 1.8 }); out.c = Object.keys(c.moves ?? {}).length;`);
  assert.equal(error, undefined); for (const k of ['v', 't', 'b']) assert.ok(out[k].size.every((x: number) => Number.isFinite(x) && x > 0.05), `${k} was built`); near(out.v.size[1], 1.5, 0.1, 'a misspelt height is still the height'); assert.ok(out.c >= 4, 'what has wheels is a vehicle, whichever function was called');
});

test('a boat floats at its depth where there is water and stands on chocks where there is none', async () => {
  const { out, error } = await inPage(`const dry = boat('dry', { length: 6, draft: 0.5, rudder: false }); out.dry = box(dry); out.keel = [...dry.places.waterline]; /* as it is now: with the water that comes it is afloat as well */
look.outdoor({ ground: { kind: 'water' } }); const wet = boat('wet', { length: 6, draft: 0.5, rudder: false, at: [12, 0, 0] }); out.wet = box(wet); out.line = wet.places.waterline;`);
  assert.equal(error, undefined); near(out.dry.min[1], 0, 0.004, 'ashore it stands on the ground'); assert.ok(out.keel[1] > 0.5, 'and its waterline is above it'); near(out.line[1], 0, 0.06, 'afloat its waterline is at the water'); near(out.wet.min[1], -0.5, 0.09, 'and it reaches down as deep as it draws');
});

test('water that was asked for with the light is there for a boat without a land, and is in the land when one comes after it', async () => {
  const { out, error } = await inPage(`look.outdoor({ ground: { kind: 'water' } }); const b = boat('b', { length: 6, draft: 0.5, rudder: false }); out.open = b.places.waterline; out.discs = arm.scene.children.filter(o => o.name === 'land').length;
arm.sdk.land({ relief: 'level' }); b.updateMatrixWorld(true); out.after = box(b); out.left = arm.scene.children.filter(o => o.name === 'land' && o.geometry && o.geometry.type === 'CylinderGeometry').length; out.moved = b.position.y;`);
  assert.equal(error, undefined); near(out.open[1], 0, 0.06, 'it floats on open water'); assert.equal(out.discs, 1); assert.equal(out.left, 0, 'the open water is gone when there is a land'); assert.ok(out.after.min[1] < 0, 'and the boat lies in the water of the land');
});

test('the example on the page of boats ends on the water: no meadow is laid over it when the scene is finished', async () => {
  const lines = readFileSync(path.join(import.meta.dirname, '../docs/calls/boats.txt'), 'utf8').split('\n').filter(l => /^ {2}(const|look\.|photo\()/.test(l) && !/aircraft\(/.test(l)); assert.equal(lines.length, 4, 'the example is there');
  const s = h.session('boat-page') as ReturnType<Harness['session']> & { described?: boolean }; s.assist = true; s.described = true; const r = await s.run(`export default async function (arm) {\n${lines.join('\n')}\n  await solve();\n}`);
  assert.ok(r.facts, `it runs: ${r.notes.join(' | ').slice(0, 400)}`); assert.ok(!r.notes.some(n => /nothing was said of the place/.test(n)), 'the water is the place'); const low = Math.min(...r.facts!.objects.filter(o => /trawler/.test(`${o.id} ${o.assembly}`)).map(o => o.min[1])); assert.ok(low < -0.3, `its keel is ${low} under the water`);
});

test('what is put at the middle of something of wire is in it, on its floor, and is no overlap; what the picture says is in it is put there', async () => {
  const s = h.session('wire') as ReturnType<Harness['session']> & { described?: boolean }; s.assist = true; s.described = true; const r = await s.run(`export default async function (arm) {
  const { thing, look, photo, solve } = arm.sdk; look.studio({ background: '#d8d7d3' });
  const basket = thing('wire-basket', { at: [0, 0, 0], material: 'steel', parts: [{ part: 'vessel', id: 'walls', width: 0.6, height: 0.5, profile: [[1, 0], [1, 1]], bars: 18, rings: 2, open: false }] });
  thing('loaf', { at: [0.05, 0, 0], parts: [{ part: 'case', id: 'crust', size: [0.2, 0.1, 0.12], material: 'bread' }] });
  thing('apple', { at: [1.1, 0, 0.2], parts: [{ part: 'ball', id: 'fruit', size: 0.09, material: 'fruit' }] });
  photo({ of: basket, shows: ['apple in wire basket'] }); await solve();\n}`);
  assert.ok(r.facts, `it runs: ${r.notes.join(' | ').slice(0, 400)}`); const all = r.facts!.objects, of = (n: string) => { const l = all.filter(o => o.assembly === n || o.id.startsWith(n)); assert.ok(l.length, `${n} is there`); return { min: [0, 1, 2].map(k => Math.min(...l.map(o => o.min[k]))), max: [0, 1, 2].map(k => Math.max(...l.map(o => o.max[k]))) }; };
  const loaf = of('loaf'), apple = of('apple'); assert.ok(loaf.min[1] > 0.004 && loaf.min[1] < 0.03, `the loaf stands on the floor of it, at ${loaf.min[1]}`); assert.ok(Math.abs((apple.min[0] + apple.max[0]) / 2) < 0.25 && apple.min[1] > 0.004 && apple.max[1] < 0.5, `the apple is in it, at ${apple.min}`);
  assert.deepEqual(r.gates.filter(g => !g.ok && /overlap|supported/.test(g.gate)).map(g => g.message), [], 'and nothing is said to stand in anything');
});

test('the same seed makes the same thing, and all of it is within the cost of a thing', async () => {
  const program = `const t = Date.now(), a = vehicle('a', { length: 7, width: 2.4, height: 3.2, box: { from: 0.3, style: 'planks' }, body: { to: 0.27 } }), b = thing('b', { parts: [{ part: 'case', id: 'c', size: [0.3, 0.2, 0.2], material: 'worn oak', screws: true }, { part: 'cord', from: 'c back', to: [0.4, 0, 0.2] }] }); out.sum = [sum(a), sum(b)]; out.tris = count(a) + count(b);`;
  const [a, b] = [await inPage(program, 7), await inPage(program, 7)]; assert.equal(a.error, undefined); assert.deepEqual(a.out.sum, b.out.sum); assert.ok(a.out.tris < 330000, `${a.out.tris} triangles`);
});
