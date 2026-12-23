// Made things, described (src/page/things): objects put together from parts, vehicles and boats. Each test runs a short program in the page and
// asserts facts measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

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

test('odd arguments are put right and said, and nothing throws where the meaning is plain', async () => {
  const { out, error } = await inPage(`const v = vehicle('odd', { length: '4', width: 1.7, hieght: 1.5, wheels: { diameter: 0.6, rim: 'aloy', width: -3 }, axles: [0.2, 'back'], body: { screen: 'steep', bonnet: 9 }, doors: 'many', paint: 'worn duck egg blue', lamps: { style: 'oval' } }); out.v = box(v);
const t = thing('odd-thing', { parts: [{ part: 'box', size: [0.3, 0.2, 0.2] }, { part: 'dail', on: 'box frnt', at: [9, 0], size: 'big' }, { part: 'gubbins', on: 'nowhere' }, 7, null] }); out.t = box(t);
const b = boat('odd-boat', { length: 5, bow: 'pointy', sails: 'red canvas', mast: true, cabins: { from: 0.4, to: 0.6 } }); out.b = box(b); const c = body('float', { wheels: { diameter: 0.5 }, length: 3.5, width: 1.4, height: 1.8 }); out.c = Object.keys(c.moves ?? {}).length;`);
  assert.equal(error, undefined); for (const k of ['v', 't', 'b']) assert.ok(out[k].size.every((x: number) => Number.isFinite(x) && x > 0.05), `${k} was built`); near(out.v.size[1], 1.5, 0.1, 'a misspelt height is still the height'); assert.ok(out.c >= 4, 'what has wheels is a vehicle, whichever function was called');
});

test('a boat floats at its depth where there is water and stands on chocks where there is none', async () => {
  const { out, error } = await inPage(`const dry = boat('dry', { length: 6, draft: 0.5, rudder: false }); out.dry = box(dry); out.keel = dry.places.waterline;
look.outdoor({ ground: { kind: 'water' } }); const wet = boat('wet', { length: 6, draft: 0.5, rudder: false, at: [12, 0, 0] }); out.wet = box(wet); out.line = wet.places.waterline;`);
  assert.equal(error, undefined); near(out.dry.min[1], 0, 0.004, 'ashore it stands on the ground'); assert.ok(out.keel[1] > 0.5, 'and its waterline is above it'); near(out.line[1], 0, 0.06, 'afloat its waterline is at the water'); near(out.wet.min[1], -0.5, 0.09, 'and it reaches down as deep as it draws');
});

test('the same seed makes the same thing, and all of it is within the cost of a thing', async () => {
  const program = `const t = Date.now(), a = vehicle('a', { length: 7, width: 2.4, height: 3.2, box: { from: 0.3, style: 'planks' }, body: { to: 0.27 } }), b = thing('b', { parts: [{ part: 'case', id: 'c', size: [0.3, 0.2, 0.2], material: 'worn oak', screws: true }, { part: 'cord', from: 'c back', to: [0.4, 0, 0.2] }] }); out.sum = [sum(a), sum(b)]; out.tris = count(a) + count(b);`;
  const [a, b] = [await inPage(program, 7), await inPage(program, 7)]; assert.equal(a.error, undefined); assert.deepEqual(a.out.sum, b.out.sum); assert.ok(a.out.tris < 330000, `${a.out.tris} triangles`);
});
