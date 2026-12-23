// People from a description: each test runs a short program in the page and asserts facts measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-people-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });
type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** Runs a program and hands back what it left in `out`, with what the harness put right. */
async function inPage(body: string): Promise<Out> {
  const url = `/programs/people-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { human, part, geo } = arm.sdk, out = {};
  const box = o => new THREE.Box3().setFromObject(o), names = o => { const l = []; o.traverse(m => { if (m.isMesh) l.push(m.name); }); return l; }, triangles = o => { let k = 0; o.traverse(m => { if (m.isMesh) k += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return k; };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  ${body}
  out.notes = [...arm.notes]; globalThis.__out = out;
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed: 1 }), load = await page.call('load', url, 1, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {}; await page.close(); assert.equal(load.error, undefined); return out;
}

test('with nothing said there is a whole person, dressed, of a usual height, on the ground', async () => {
  const o = await inPage(`const m = human('somebody'), b = box(m); out.low = b.min.y; out.high = b.max.y; out.names = names(m); out.triangles = triangles(m); out.top = m.places['head-top'][1]; out.feet = [m.places['left-foot'][1], m.places['right-foot'][1]];`);
  assert.ok(Math.abs(o.low) < 0.02, `the soles are at ${o.low}`); assert.ok(o.high > 1.68 && o.high < 1.9, `the head is at ${o.high}`); assert.ok(Math.abs(o.top - o.high) < 0.06); assert.ok(o.feet.every((y: number) => Math.abs(y) < 0.05)); assert.ok(o.triangles < 160_000, `${o.triangles} triangles`);
  for (const w of ['head', 'hand-left', 'hand-right', 'shirt', 'trousers', 'shoe-left']) assert.ok(o.names.includes(`somebody-${w}`), `there is no ${w} in ${o.names}`);
});

test('nobody is without clothes, whatever is asked, and it is said', async () => {
  const o = await inPage(`const a = human('a', { wear: 'none' }), b = human('b', { sex: 'girl', age: 7, wear: [{ kind: 'skirt' }], at: [1, 0, 0] }); out.a = names(a); out.b = names(b);
    // Skin that is seen on the front of the trunk, between the hips and the chest.
    const bare = (m, id) => { let n = 0; const c = m.places.chest, w = m.places.waist; m.traverse(o => { if (o.name !== id + '-skin') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - c[0]) < .1 && p.getY(i) > w[1] - .12 && p.getY(i) < c[1] && p.getZ(i) > 0) n++; }); return n; }; out.bare = [bare(a, 'a'), bare(b, 'b')];`);
  assert.ok(o.a.includes('a-shirt') && o.a.includes('a-trousers')); assert.ok(o.b.some((k: string) => /^b-(t-shirt|shirt)$/.test(k)), 'a skirt alone gets a top'); assert.match(o.notes.join('\n'), /everybody here is dressed/); assert.deepEqual(o.bare, [0, 0], 'no skin of the trunk is to be seen');
});

test('slips are put right and said: numbers brought into range, words to the nearest there is', async () => {
  const o = await inPage(`const m = human('odd', { age: 400, pose: 'standng', build: { fat: 9 }, hair: { length: 'shrt' }, wear: [{ kind: 'jumpr', material: 'wol' }, 'trouser', 'wizard-boots'], arms: { left: { to: 'hipp' }, right: { to: [0, 9, 0] } } }); out.names = names(m);`), notes = o.notes.join('\n');
  assert.ok(o.names.includes('odd-jumper') && o.names.includes('odd-trousers')); for (const t of [/age is from 1 to 100/, /"standng"; "stand" is used/, /build\\.fat is from 0 to 1\\.2|build\.fat is from 0 to 1\.2/, /cannot reach/]) assert.match(notes, t);
});

test('a hand goes where it is sent and closes on what it is given', async () => {
  const o = await inPage(`const cane = part('cane', geo.cylinder(.011, .9)), to = [-.42, 1.05, .34], m = human('walker', { arms: { right: { to } }, hold: { right: cane }, at: [0, 0, 0] }); cane.updateWorldMatrix(true, false); const up = new THREE.Vector3(0, 1, 0).transformDirection(cane.matrixWorld), at = new THREE.Vector3().setFromMatrixPosition(cane.matrixWorld).toArray(); out.off = near(at, to); out.hand = near(m.places['right-hand'], at); out.up = up.y;`);
  assert.ok(o.off < 0.025, `the grip is ${o.off} m from where it was sent`); assert.ok(o.hand < 0.01); assert.ok(o.up > 0.9, 'what is held stands up');
});

test('the same description gives the same person; a bust ends in a level cut', async () => {
  const o = await inPage(`const mark = o => { let s = 0; o.traverse(m => { if (m.isMesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) s += p.getX(i) * 3 + p.getY(i) * 5 + p.getZ(i) * 7; } }); return s; }, spec = { sex: 'woman', age: 50, from: 'chest', hair: { length: 'bob' } }, a = human('one', spec), b = human('two', { ...spec, seed: undefined, face: { width: 1, length: 1, jaw: 1, chin: 1, cheekbones: 1, cheeks: 1, lips: 1, mouth: 1, brow: 1, nose: { length: 1, width: 1, bridge: 1, tip: 0 }, eyes: { tilt: 0, apart: 1, deep: 1 } } }), c = human('three', { ...spec, face: { width: 1, length: 1, jaw: 1, chin: 1, cheekbones: 1, cheeks: 1, lips: 1, mouth: 1, brow: 1, nose: { length: 1, width: 1, bridge: 1, tip: 0 }, eyes: { tilt: 0, apart: 1, deep: 1 } } }); out.same = Math.abs(mark(b) - mark(c)); out.other = Math.abs(mark(a) - mark(c)); out.low = box(a).min.y; out.chest = a.places.chest[1];`);
  assert.ok(o.same < 1e-6, 'the same words, the same person'); assert.ok(o.other > 1e-3, 'people who are not described are not all alike'); assert.ok(o.low > 1 && o.low < o.chest, `the bust ends at ${o.low}`);
});
