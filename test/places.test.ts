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
  const { building, street, fence, way, stairs, room, seat, table, shelf, bed, lamp, rug, hanging, potted, vehicle, thing } = arm.sdk, out = {};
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

test('what is put into a street by somebody who does not know where its houses stand goes to the nearest free place, a tram onto its rails', async () => {
  const { out, error } = await inPage(`street('s', { houses: 4, sides: 1, width: 5, washing: 1 }); const v = vehicle('tram', { at: [0, 0, -8], length: 7, width: 2.2, height: 3, wheels: { rim: 'rail', diameter: 0.7 } }), t = table('t', { at: [2, -5], shape: 'round', width: 0.7 }), w = way('path', { points: [[-3, 12], [-3, -9]], made: 'gravel' }), p = potted('p', { in: 's', along: 0.5, side: -1 }); out.v = box(v); out.t = box(t); out.w = box(w); out.p = box(p); out.rails = !!arm.scene.getObjectByName('s-rails'); out.washing = triangles(arm.scene.getObjectByName('s-washing'));`);
  assert.equal(error, undefined); const said = out.notes.join('\n'); assert.ok(out.v[3] - out.v[0] > 6.5 && Math.abs(out.v[2] + out.v[5]) < 0.4, `the tram lies along the road: ${out.v}`); assert.ok(out.rails && out.v[1] > -0.05 && out.v[1] < 0.12, 'on its rails'); assert.match(said, /vehicle "tram".*stood in s-a\d; it is put on the road/);
  assert.ok(out.t[2] > -4.3, 'the table is out of the house'); assert.ok(out.w[2] > -4.2, 'and the path ends at the front'); assert.match(said, /way "path" ran through/); assert.ok(out.p[2] > -4.2 && out.p[5] < -2 && out.p[0] > 2, `the pot stands at the wall, further along: ${out.p}`); assert.ok(out.washing > 500);
  const o = await inPage(`for (const [i, x] of [-4.5, 4.5].entries()) for (const z of [-3, -10]) building('b' + i + z, { at: [x, z], facing: i ? -90 : 90, width: 6.5, depth: 5 }); out.t = box(thing('crate', { at: [4, 0, -4], parts: [{ part: 'case', size: [0.8, 0.8, 0.8] }] })); const c = new THREE.PerspectiveCamera(40, 1, 0.1, 100); c.position.set(-3, 2, 6); c.lookAt(-1, 2, -8); arm.camera('hero', c); await arm.sdk.solve(); out.c = c.position.toArray();`);
  assert.equal(o.error, undefined); assert.ok(o.out.t[3] < 2.1, `two rows somebody built are a street too: ${o.out.t}`); assert.ok(Math.abs(o.out.c[0]) < 1.3, 'and who looks down it stands in the road');
});

test('a room has no wall on the viewer\'s side: what is tall goes to the far end, and the eye is above the table', async () => {
  const { out, error } = await inPage(`room({ size: [5, 4.4, 2.7], windows: [{ wall: 'left' }], camera: { height: 0.3 } }); const a = shelf('a', { at: [0, 0, 1.9], facing: 180, size: [1.4, 0.4, 2] }), t = thing('range', { at: [0.4, 0, 1.6], facing: 180, parts: [{ part: 'case', size: [1, 1.1, 0.6] }] }), c = seat('c', { at: [-1.4, 0.8], back: { height: 0.9 } }), p = arm.sdk.part('press', arm.sdk.geo.box(1.2, 1.5, 0.6), 'white', { at: [0, 0.75, 1.5] }); await arm.sdk.solve(); out.a = box(a); out.t = box(t); out.p = box(p); out.y = arm.cameras.get('hero').camera.position.y;`);
  assert.equal(error, undefined); assert.ok(out.a[5] < -1.7 && out.a[4] > 1.9 && out.a[4] < 2.2, `the shelf is at the back and as high as its size says: ${out.a}`); assert.ok(out.t[5] < 0 || out.t[3] > 1.8 || out.t[0] < -1.8, `so is the range: ${out.t}`); assert.ok(out.p[5] < 0, `and what was built by hand: ${out.p}`); assert.ok(out.y >= 0.9); assert.match(out.notes.join('\n'), /far end is at negative z/);
});

test('a ruin has lost its roof and part of its walls, what stands on legs leaves the ground under it free, and nothing of either is loose', async () => {
  const { out, error } = await inPage(`const spec = { width: 9, depth: 14, storeys: 1, height: 7, walls: 'blocks', windows: { across: 1, sides: 3, shape: 'pointed' }, roof: { kind: 'gable', pitch: 50, gables: 'front' }, green: 0, ground: 'none' }, w = building('whole', { ...spec, at: [-30, 0] }), r = building('ruin', { ...spec, at: [0, 0], ruin: 0.6 });
    const heights = (g, x0) => { const top = new Map(); g.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const k = Math.round((p[i] - x0) / 1.5) + ':' + Math.round(p[i + 2] / 1.5); top.set(k, Math.max(top.get(k) ?? 0, p[i + 1])); } }); return [...top.values()]; }; out.whole = box(w)[4]; out.ruin = box(r)[4]; const h = heights(r, 0); out.low = h.filter(y => y < 3).length / h.length; out.bad = [r, w].map(g => { let n = 0; g.traverse(o => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) n++; }); return n; });
    const t = building('tank', { at: [30, 0], plan: 'round', width: 5, storeys: 1, height: 4, walls: 'boards', windows: 'none', door: 'none', roof: 'cone', legs: { height: 8, made: 'steel' } }); out.tank = box(t); out.legs = t.places.top; const k = building('hut', { at: [50, 0], width: 5, depth: 5, storeys: 1, legs: 2 }); out.hut = [box(k), k.places.door];
    const c = building('c', { at: [70, 0], width: 4, depth: 4, storeys: 4, clock: true, sails: true, legs: false }); out.c = box(c); out.skins = c.children.map(m => m.name).join(' ');`);
  assert.equal(error, undefined); assert.deepEqual(out.bad, [0, 0]); assert.ok(out.ruin < out.whole - 0.3 || out.low > 0.35, `the ruin is ${out.ruin} high, the house ${out.whole}`); assert.ok(out.low > 0.25, `${out.low} of its plan is low`); assert.ok(out.tank[1] < 0.02 && out.tank[4] > 12.5, `the tank goes from ${out.tank[1]} to ${out.tank[4]}`); assert.ok(out.hut[1][1] > 1.9, 'the door is up there'); assert.ok(out.c[3] - out.c[0] > 12, 'the sails are wider than the house'); assert.match(out.skins, /clock/); assert.deepEqual(out.notes, []);
});

test('a house put together out of boxes is told the call that makes it whole, with its own sizes; what is no house is left alone', async () => {
  const { out, error } = await inPage(`const { part, geo, mat, solve, land } = arm.sdk; land({ relief: 'level', cover: 'grass' }); part('elevator', geo.box(4, 20, 4), mat.surface('planks', { color: '#8b7d6b' }), { at: [0, 11.5, -8] }); for (let i = 0; i < 4; i++) part('leg-' + i, geo.box(0.3, 1.5, 0.3), mat.preset('steel'), { at: [i % 2 ? 1.6 : -1.6, 0.75, i > 1 ? -9.6 : -6.4] }); for (let i = 0; i < 12; i++) part('sleeper-' + i, geo.box(2.4, 0.15, 0.25), mat.surface('planks', {}), { at: [6, 0.075, 4 - i * 0.7] }); part('statue', geo.box(1.5, 4, 1.5), mat.surface('stone-wall', {}), { at: [-9, 2, 0] }); arm.sdk.look.outdoor({ time: 'day' }); arm.sdk.photo({ of: 'elevator' }); await solve(); out.all = arm.notes.join('\\n');`);
  assert.equal(error, undefined); assert.match(out.all, /"elevator" is a bare shape: building\('elevator', \{ at: \[0, -8\], width: 4, depth: 4, storeys: 6/); assert.match(out.all, /walls: 'boards', legs: 1.5/); assert.match(out.all, /way\('line', \{ points: .*made: 'rails'/); assert.ok(!/statue/.test(out.all), out.all);
  const o = await inPage(`const { part, geo, mat, solve, photo, look } = arm.sdk; const b = building('mill', { at: [0, 0], width: 8, depth: 8, storeys: 2 }); part('dome-top', geo.sphere(1.6), mat.preset('steel'), { at: [0, 9.4, 0] }); arm.allow.floating('dome-top', 'a test'); look.outdoor({ time: 'day' }); photo({ of: b }); await solve(); out.all = arm.notes.join('\\n');`);
  assert.equal(o.error, undefined); assert.match(o.out.all, /"dome-top" is a member of building\('mill', .*at: 'middle', plan: 'round', width: 3.2, roof: \{ kind: 'dome' \}/);
});

test('a street may be closed by what looks down it, a tower rises clear of its roof, and a house in the snow is snowed up', async () => {
  const { out, error } = await inPage(`const s = street('q', { width: 20, houses: 4, end: { width: 14, storeys: 2, height: 4, clock: true } }), e = arm.scene.getObjectByName('q-end'); out.end = box(e); out.last = s.houses.length; const f = building('f', { at: [60, 0], width: 18, depth: 24, storeys: 3, height: 2.9, roof: { kind: 'gable', pitch: 45 }, towers: [{ at: 'middle', plan: 'round', width: 3, storeys: 1, height: 14, windows: 'none', roof: 'none' }] }); out.f = box(f)[4]; const c = building('c', { at: [90, 0], width: 6, depth: 5, storeys: 1, ground: 'snow' }); out.snow = c.children.map(m => m.name).join(' ');`);
  assert.equal(error, undefined); assert.equal(out.last, 5); assert.ok(out.end[5] < -5.5, `it stands at the far end, its front at z = ${out.end[5]}`); assert.ok(Math.abs(out.end[0] + out.end[3]) < 1, 'in the middle of the road'); assert.ok(out.f > 19, `the chimney goes up to ${out.f}`); assert.match(out.snow, /snow/); assert.match(out.notes.join('\n'), /its pitch is/); assert.match(out.notes.join('\n'), /under the roof it stands in/);
});

test('the same seed makes the same thing, another a different one', async () => {
  const make = (s: number) => `out.s = sum(building('b', { seed: ${s}, towers: [{ plan: 'round' }] })) + sum(shelf('s', { seed: ${s}, holds: ['books', 'jars'] }));`, [a, b, c] = [await inPage(make(5)), await inPage(make(5)), await inPage(make(6))];
  assert.equal(a.error, undefined); assert.equal(a.out.s, b.out.s); assert.notEqual(a.out.s, c.out.s);
});
