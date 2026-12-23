// Buildings, streets, rooms and furniture from their descriptions: each test runs a short program in the page and asserts what came of it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-places-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const source = (body: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { building, street, fence, way, stairs, room, seat, table, shelf, bed, lamp, rug, hanging, potted } = arm.sdk, out = {};
  const box = g => { const b = new THREE.Box3().setFromObject(g); return [...b.min.toArray(), ...b.max.toArray()]; };
  const triangles = g => { let t = 0; g.traverse(o => { if (o.isMesh) t += o.geometry.index.count / 3; }); return t; };
  const sum = g => { let s = 0; g.traverse(o => { if (o.isMesh) { const p = o.geometry.attributes.position.array, c = o.geometry.attributes.color.array; for (let i = 0; i < p.length; i += 7) s += p[i] * (i % 13 + 1); for (let i = 0; i < c.length; i += 11) s += c[i]; } }); return s; };
  ${body}
  out.notes = arm.notes.filter(t => t.startsWith('put right')); globalThis.__out = out;
}`;
async function inPage(body: string): Promise<{ out: Out; error?: string }> {
  const url = `/programs/places-${++n}.js`; h.server.put(url, source(body)); const page = await openRunPage(h.launched.browser, h.server.origin, { seed: 1 }), load = await page.call('load', url, 1, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {}; await page.close(); return { out, error: load.error };
}

test('every call makes something with nothing said about it, and nothing had to be put right', async () => {
  const { out, error } = await inPage(`room(); for (const [k, f] of Object.entries({ seat, table, shelf, bed, lamp, rug, potted })) { const g = f(k, { at: [(Object.keys(out).length - 3) * 0.5, 0.4] }); out[k] = [triangles(g), box(g)]; } out.hanging = [triangles(hanging('hanging', { against: 'back' })), box(arm.scene.getObjectByName('hanging'))];`);
  assert.equal(error, undefined); for (const k of ['seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'potted', 'hanging']) { assert.ok(out[k][0] > 30 && out[k][0] < 60000, `${k}: ${out[k][0]} triangles`); assert.ok(out[k][1].every(Number.isFinite), k); if (k !== 'hanging') assert.ok(out[k][1][1] > -0.02 && out[k][1][1] < 0.05, `${k} stands on the floor`); }
  const o = await inPage(`const b = building('b'), s = street('s', { houses: 4 }), f = fence('f'), w = way('w'); out.b = [triangles(b), box(b)]; out.s = s.houses.length; out.f = triangles(f); out.w = triangles(w); out.places = Object.keys(b.places);`);
  assert.equal(o.error, undefined); assert.deepEqual(o.out.notes, []); assert.ok(o.out.b[0] > 5000 && o.out.b[0] < 60000, `${o.out.b[0]} triangles`); assert.equal(o.out.s, 4); assert.ok(o.out.f > 100 && o.out.w > 100); for (const p of ['door', 'top', 'front']) assert.ok(o.out.places.includes(p), p);
});

test('a building has the size, the storeys and the parts it was given, and stands where it was put', async () => {
  const { out, error } = await inPage(`const b = building('b', { at: [10, -4], width: 6, depth: 5, storeys: 3, height: 3, roof: { kind: 'flat' }, chimneys: 0, green: 0, ground: 'none', door: 'none' }); out.box = box(b);
    const t = building('t', { at: [-20, 0], plan: 'round', width: 5, storeys: 4, height: 3, roof: 'cone', ground: 'none', green: 0 }); out.tower = box(t); out.top = t.places.top;`);
  assert.equal(error, undefined); const [x0, , z0, x1, y1, z1] = out.box; assert.ok(Math.abs((x0 + x1) / 2 - 10) < 0.2 && Math.abs((z0 + z1) / 2 + 4) < 0.2); assert.ok(x1 - x0 > 6 && x1 - x0 < 7.2, `${x1 - x0} wide`); assert.ok(y1 > 9 && y1 < 11, `${y1} high`);
  assert.ok(out.tower[4] > 13, 'a cone on four storeys'); assert.ok(Math.abs(out.top[0] + 20) < 0.01);
});

test('what cannot be meant is put right and said; other words for the same thing are understood without a word', async () => {
  const { out, error } = await inPage(`building('b', { storeys: 400, walls: { made: 'clapboard' }, roof: { kind: 'gabel', pitch: 200 }, windows: { shape: 'gothic' }, turret: [{ at: 'front-left' }], colour: 'puce' }); seat('s', { back: { shape: 'windsor' }, made: 'oak' }); table('t', { made: 'mahogany', legs: 'claw' });`);
  assert.equal(error, undefined); const said = out.notes.join('\n'); assert.match(said, /storeys is from 1 to 40/); assert.match(said, /pitch/); assert.match(said, /"gabel"/); assert.ok(!/clapboard|gothic|windsor|mahogany|claw/.test(said), said);
});

test('in a room, things keep to its walls and out of each other, and windows stay free', async () => {
  const { out, error } = await inPage(`room({ size: [5, 4, 2.7], windows: [{ wall: 'back', along: 0, curtains: { kind: 'open' } }] }); const a = shelf('a', { against: 'back', along: 0, width: 1, height: 2 }), b = shelf('b', { against: 'left', along: -1, width: 1, height: 2 }), t = table('t', { at: [0, 0.6], width: 1.6 }), c = seat('c', { at: [9, 9] }), d = seat('d', { around: 't', count: 4 });
    out.a = box(a); out.b = box(b); out.c = box(c); out.d = d.all.map(q => box(q)); const l = lamp('l', { on: 't' }); out.l = box(l); out.t = t.places.top;`);
  assert.equal(error, undefined); assert.ok(out.a[2] > -2.001 && out.a[2] < -1.9, 'the shelf is at the wall'); assert.ok(out.a[3] < -0.7 || out.a[0] > 0.7, 'and beside the window'); assert.ok(out.b[0] > -2.501 && out.b[0] < -2.4); assert.ok(out.b[2] > out.a[5] - 0.05 || out.b[3] < out.a[0] + 0.05 || out.b[0] > out.a[3] - 0.05, 'the two shelves do not share a corner');
  assert.ok(out.c[3] <= 2.5, 'what was put outside stands inside'); assert.equal(out.d.length, 4); assert.ok(Math.abs(out.l[1] - out.t[1]) < 0.01, 'the lamp stands on the table'); assert.match(out.notes.join('\n'), /shelf "a" would be in the (curtain|window)/);
});

test('the land rises under what is to stand high, stairs reach the gallery, and a door gives way to a window', async () => {
  const { out, error } = await inPage(`arm.sdk.look.outdoor({ ground: 'grass' }); const c = building('c', { at: [3, 4, 0], width: 6, depth: 8 }), f = fence('f', { points: [[-2, 9], [8, 9]], made: 'stone', height: 1 }); out.c = box(c); out.rise = box(arm.scene.getObjectByName('c-rise')); out.f = box(f);`);
  assert.equal(error, undefined); assert.ok(out.rise[4] > 3.9 && out.rise[4] < 4.4, `the rise is ${out.rise[4]} high`); assert.ok(out.rise[3] - out.rise[0] > 20, 'and falls off softly'); assert.ok(out.c[4] > 9, 'the house stands on it'); assert.ok(out.f[4] > 1.2, 'and the wall follows it');
  const o = await inPage(`const r = room({ size: [7, 7, 5.4], windows: [{ wall: 'back', along: 0, width: 2 }], door: { wall: 'back', along: 0 }, gallery: { height: 2.7, sides: ['back'] } }), s = stairs('s', { against: 'left' }), b = shelf('b', { on: 'gallery', against: 'back', along: -0.9, width: 1, height: 9 }); out.places = r.places; out.s = s.places.top; out.b = box(b);`);
  assert.equal(o.error, undefined); assert.ok(Math.abs(o.out.s[1] - 2.7) < 0.02, `the stairs end at ${o.out.s[1]}`); assert.ok(o.out.b[1] > 2.69 && o.out.b[4] < 5.4, 'the shelf stands on the gallery and under the ceiling'); assert.ok(Math.abs(o.out.places.door[0]) > 1.4 || Math.abs(o.out.places.door[2]) < 3, 'the door is beside the window'); assert.match(o.out.notes.join('\n'), /door/);
});

test('the same seed makes the same thing, another a different one', async () => {
  const make = (s: number) => `out.s = sum(building('b', { seed: ${s}, towers: [{ plan: 'round' }] })) + sum(shelf('s', { seed: ${s}, holds: ['books', 'jars'] }));`, [a, b, c] = [await inPage(make(5)), await inPage(make(5)), await inPage(make(6))];
  assert.equal(a.error, undefined); assert.equal(a.out.s, b.out.s); assert.notEqual(a.out.s, c.out.s);
});
