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
    const t = building('tank', { at: [30, 0], plan: 'round', width: 5, storeys: 1, height: 4, walls: 'boards', windows: 'none', door: 'none', roof: 'cone', legs: { height: 8, made: 'steel' } }); out.tank = box(t); out.legs = t.places.top; const k = building('perch', { at: [50, 0], width: 5, depth: 5, storeys: 1, legs: 2 }); out.hut = [box(k), k.places.door];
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

test('a height that is the whole wall\'s is shared out among its storeys, and a ruin of a narrow tower stands in lumps and not in blades', async () => {
  const { out, error } = await inPage(`const k = building('k', { width: 9, depth: 9, storeys: 4, height: 12.5, roof: 'flat', chimneys: 0, green: 0, ground: 'none' }), hall = building('hall', { at: [30, 0], width: 9, depth: 14, storeys: 1, height: 9, roof: 'flat', chimneys: 0, green: 0, ground: 'none' }); out.k = box(k)[4]; out.hall = box(hall)[4];
    out.blades = []; for (const [i, ruin] of [0.4, 0.65, 0.9].entries()) { const R = 2.1, g = building('t' + i, { at: [60 + i * 20, 0], plan: 'round', width: 2 * R, storeys: 4, height: 3, walls: 'stone', roof: 'none', windows: 'none', door: 'none', green: 0, ground: 'none', ruin }), N = 88, h = [], ray = new THREE.Raycaster(), walls = []; g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && !/leaf|petal|fade/.test(o.name)) { o.material.side = THREE.DoubleSide; walls.push(o); } }); for (let a = 0; a < N; a++) { const t = (a / N) * 2 * Math.PI, r = R - 0.2; ray.set(new THREE.Vector3(60 + i * 20 + Math.sin(t) * r, 40, Math.cos(t) * r), new THREE.Vector3(0, -1, 0)); h.push(ray.intersectObjects(walls, false)[0]?.point.y ?? 0); }
      const step = (2 * Math.PI * R) / N; out.tall = Math.max(...h); for (let y = 1; y < 12; y += 0.5) { if (h.every(v => v > y)) continue; const from = h.findIndex(v => v <= y); let run = 0, peak = 0; for (let q = 1; q <= N; q++) { const v = h[(from + q) % N]; if (v > y) { run++; peak = Math.max(peak, v); } else { if (run && run * step < 0.55 && peak - y > 1) out.blades.push([ruin, y, run * step, peak]); run = 0; peak = 0; } } } }`);
  assert.equal(error, undefined); assert.ok(out.k > 12 && out.k < 15, `${out.k} high`); assert.match(out.notes.join('\n'), /12\.5 m with 4 storeys is the whole wall, so each is 3\.1 high/); assert.ok(out.hall > 8.8, 'a hall is as high as it was asked to be'); assert.ok(!/hall/.test(out.notes.join('\n'))); assert.deepEqual(out.blades, []);
});

test('furniture nobody gave a place goes where people put it: a laid table with chairs in the middle, the rest at its walls; a table is no larger than a table', async () => {
  const { out, error } = await inPage(`room({ size: [5, 4.4, 2.7], windows: [{ wall: 'left' }] }); const t = table('table', { width: 1.8, holds: ['plates', 'cups'] }), d = shelf('dresser', { holds: ['plates'] }), r = shelf('range', { oven: true }), k = hanging('pans', { kind: 'pans' }); await arm.sdk.solve(); for (const [n, g] of Object.entries({ t, d, r, k })) out[n] = box(g); out.chairs = arm.scene.children.filter(o => /^table-chair/.test(o.name)).length;`);
  const mid = (b: number[]) => [(b[0] + b[3]) / 2, (b[2] + b[5]) / 2], wall = (b: number[]) => Math.min(b[0] + 2.5, 2.5 - b[3], b[2] + 2.2);
  assert.equal(error, undefined); assert.ok(Math.hypot(...mid(out.t) as [number, number]) < 0.9, `the table is at ${mid(out.t)}`); assert.ok(out.chairs >= 4, `${out.chairs} chairs`); for (const n of ['d', 'r', 'k']) assert.ok(wall(out[n]) < 0.12, `${n} is ${wall(out[n])} m from a wall`); assert.ok(out.r[4] > 2.2, 'the range has its pipe'); assert.ok(Math.hypot(mid(out.k)[0] - mid(out.r)[0], mid(out.k)[1] - mid(out.r)[1]) < 2.4, 'the pans hang by the range');
  const o = await inPage(`room({ size: [5.2, 8.5, 3] }); out.t = box(table('t', { width: 2.8, depth: 5.5, at: [0, 0, 0] }));`); assert.equal(o.error, undefined); assert.ok(o.out.t[3] - o.out.t[0] < 1.3 && o.out.t[5] - o.out.t[2] > 5, `${o.out.t}`); assert.match(o.out.notes.join('\n'), /is no table/);
});

test('what moves is where it was made when the time is nought, is at a time what it was at that time before, and comes round; nothing moves unasked', async () => {
  const { out, error } = await inPage(`building('a', { plan: 'round', width: 6, storeys: 3, taper: 0.2, sails: true, moves: true, windows: 'none' }); building('c', { at: [24, 0], width: 7, depth: 6, storeys: 1, smoke: true, moves: true, clock: true, wheel: true, roof: { finial: 'flag' }, door: { open: 0.6, moves: true, bridge: { moves: true } }, windows: { shutters: { moves: true } } }); building('still', { at: [48, 0], width: 7, depth: 6, storeys: 1, smoke: true, sails: true, door: { open: 0.6 } }); fence('f', { points: [[-5, 14], [5, 14]], gate: { open: 0, moves: true } });
    const M = arm.sdk.motion, all = []; out.names = M.motions.map(m => m.name); arm.scene.traverse(o => { if (o.isMesh) all.push(o); }); const v = new THREE.Vector3(), look = () => all.map(o => { o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position.array, l = [], by = 3 * Math.max(1, Math.floor(p.length / 600)); for (let i = 0; i < p.length; i += by) l.push(...v.fromArray(p, i).applyMatrix4(o.matrixWorld).toArray()); return l; }), far = (a, b, d) => all.map((o, i) => [o.name, Math.max(...a[i].map((x, k) => Math.abs(x - b[i][k])))]).filter(q => q[1] > d).map(q => q[0]);
    const made = look(); M.freeze(); M.renderAt(0); const zero = look(); M.renderAt(5); const five = look(); M.renderAt(2); M.renderAt(5); const again = look(); M.renderAt(12); const round = look(); M.renderAt(0); out.start = far(made, zero, 1e-4); out.moved = far(zero, five, 0.01).join(' '); out.again = far(five, again, 1e-6); out.round = far(zero, round, 0.002).filter(n => !/hand/.test(n));`);
  assert.equal(error, undefined); assert.deepEqual(out.start, []); assert.deepEqual(out.again, []); assert.deepEqual(out.round, []); assert.ok(out.names.some((q: string) => /smoke/.test(q)), `no smoke moves: ${out.names}`); for (const n of ['a-sails', 'c-wheel', 'c-race', 'c-door', 'c-bridge', 'c-chain', 'c-shutter', 'c-flag', 'c-minute-hand', 'f-gate']) assert.ok(out.moved.includes(n), `${n} does not move: ${out.moved}`); assert.ok(!out.names.some((q: string) => q.startsWith('still')), out.names.join(' ')); assert.ok(!/still/.test(out.moved));
});

test('what a building is called fills in what was not said of it and nothing else, and it is told so', async () => {
  const { out, error } = await inPage(`arm.sdk.look.outdoor({ time: 'day' }); arm.sdk.land({ relief: 'level', cover: 'grass', water: { kind: 'stream', side: 'right', from: 7, wide: 3 } });
    const m = building('mill', { at: [0, 0], width: 7, depth: 6, storeys: 2 }), dry = building('mill-2', { at: [-40, 0], width: 7, depth: 6, storeys: 2, wheel: false }), w = building('windmill', { at: [-20, 0] }), g = building('barn', { at: [-60, 0], walls: 'brick', width: 9 }), c = building('corner-bakery', { at: [-80, 0], width: 7 }), plain = building('house', { at: [-100, 0], width: 7, depth: 6 }), gate = building('castle-gate', { at: [-120, 0], width: 7, depth: 6 });
    const parts = b => b.children.map(o => o.name).join(' '); out.m = parts(m); out.dry = parts(dry); out.w = parts(w); out.g = [parts(g), box(g.children.find(o => /brick/.test(o.name)))]; out.c = parts(c); out.plain = parts(plain); out.wheel = box(m.children.find(o => /wheel/.test(o.name)));`);
  assert.equal(error, undefined); const said = out.notes.join('\n'); assert.match(out.m, /wheel/); assert.ok(out.wheel[0] > 2.9 && out.wheel[3] > 4.8, `the wheel is on the side of the water, its axle in the wall: ${out.wheel}`); assert.match(said, /"mill": a mill by the water has its wheel.*wheel: \{ side: 'right' \}/); assert.ok(!/wheel/.test(out.dry), 'it was said to have none'); assert.match(out.w, /sails/); assert.match(out.g[0], /brick/); assert.ok(!/battens/.test(out.g[0]), 'what was said of it stays'); assert.ok(Math.abs(out.g[1][3] - out.g[1][0] - 9) < 0.4, `and its width: ${out.g[1][3] - out.g[1][0]}`); assert.match(said, /"corner-bakery".*shop/); assert.ok(!/"house"|castle-gate/.test(said), said);
});

test('a wheel, an easel or a range written as a thing() of its own is made as what it is; what only sounds like one is left alone', async () => {
  const { out, error } = await inPage(`arm.sdk.look.outdoor({ time: 'day' }); const b = building('works-1', { at: [0, 0], width: 7, depth: 6, storeys: 2 }), ring = { at: [4.4, 1.8, 0], parts: [{ part: 'case', id: 'a', size: [0.3, 3.6, 0.3] }] }, w = thing('water-wheel', ring), far = thing('wheel', { ...ring, at: [30, 1.8, 0] }); out.w = [box(w), w.children.map(o => o.name).join(' ')]; out.far = far.children.map(o => o.name).join(' ');`);
  assert.equal(error, undefined); assert.match(out.w[1], /race/); assert.ok(out.w[0][0] > 2.9 && out.w[0][3] > 4.8 && out.w[0][1] < 0.2 && out.w[0][4] > 3, `it stands in its race along the wall: ${out.w[0]}`); assert.ok(!/race/.test(out.far), 'a wheel away from any house is only a wheel'); assert.match(out.notes.join('\n'), /building\('works-1', \{ wheel: \{ side: 'right', diameter: 3\.6 \} \}\)/);
  const o = await inPage(`room({ size: [5, 5, 2.8], bare: true }); const leg = { parts: [{ part: 'case', id: 'a', size: [0.1, 1.6, 0.1] }] }, e = thing('easel', { at: [0.5, 0, -0.8], ...leg }), r = thing('kitchen-range', { parts: [{ part: 'case', id: 'a', size: [1.1, 0.9, 0.6] }] }), k = thing('stove-kettle', { at: [-1, 0, 0.5], parts: [{ part: 'vessel', id: 'a', width: 0.2, height: 0.2 }] }); out.e = box(e); out.r = box(r); out.k = box(k);`);
  assert.equal(o.error, undefined); assert.ok(o.out.e[4] > 1.4 && o.out.e[3] - o.out.e[0] > 0.6, `an easel with its canvas: ${o.out.e}`); assert.ok(Math.min(o.out.r[0] + 2.5, 2.5 - o.out.r[3], o.out.r[2] + 2.5) < 0.12, 'the range is at a wall'); assert.ok(o.out.k[4] < 0.4, 'a kettle is a kettle');
});

test('a room of which only the middle was said is dressed round its walls, one that is to be bare is not, and nothing stands in anything', async () => {
  const run = (more: string) => inPage(`const r = room({ size: [5.2, 4.6, 2.8], windows: [{ wall: 'left' }]${more} }); table('desk', { made: 'oak', width: 1.4, drawers: 2 }); await arm.sdk.solve(); out.made = arm.scene.children.filter(o => /^room-(books|shel|map|picture|clock|rug|radiator|plant|more|pictures|side)/.test(o.name)).map(o => [o.name, box(o)]);`), { out, error } = await run('');
  assert.equal(error, undefined); assert.ok(out.made.length >= 4, `${out.made.map((q: [string]) => q[0])}`); assert.match(out.notes.join('\n'), /dressed as a study.*bare: true/); const solid = out.made.filter(([n]: [string]) => !/rug/.test(n)); for (const [n, b] of solid) assert.ok(b[0] > -2.62 && b[3] < 2.62 && b[2] > -2.32 && b[1] > -0.01, `${n} is in the room: ${b}`);
  for (const [i, [n, a]] of solid.entries()) for (const [m, b] of solid.slice(i + 1)) assert.ok([0, 1, 2].some(k => a[k] > b[k + 3] - 0.03 || b[k] > a[k + 3] - 0.03), `${n} stands in ${m}`); const o = await run(', bare: true'); assert.equal(o.error, undefined); assert.deepEqual(o.out.made, []);
});

test('an attic has its sloping roof and a window in it, and what is said to lie about on a floor lies on it', async () => {
  const { out, error } = await inPage(`const r = room({ size: [5, 5, 3], attic: true, floor: { made: 'boards', holds: ['toys', 'papers'] } }); await arm.sdk.solve(); out.places = Object.keys(r.places); out.sky = r.places.skylight; const names = []; arm.scene.traverse(o => names.push(o.name)); out.names = names.filter(n => /litter|floor|beam|raft/.test(n)); const ray = new THREE.Raycaster(new THREE.Vector3(...r.places.skylight).add(new THREE.Vector3(0, -0.6, 0)), new THREE.Vector3(0, 1, 0)); const up = ray.intersectObjects(arm.scene.children, true)[0]; out.up = up ? up.distance : 99;`);
  assert.equal(error, undefined); assert.ok(out.places.includes('skylight'), out.places.join(' ')); assert.ok(out.sky[1] > 1.4 && out.sky[1] < 3.2, `${out.sky}`);
  const o = await inPage(`const r = room({ size: [5, 5, 2.8], windows: [{ wall: 'roof', along: 0 }] }); out.sky = r.places.skylight;`); assert.equal(o.error, undefined); assert.ok(o.out.sky && o.out.sky[1] > 2.6, `${o.out.sky}`);
});

test('the same seed makes the same thing, another a different one', async () => {
  const make = (s: number) => `out.s = sum(building('b', { seed: ${s}, towers: [{ plan: 'round' }] })) + sum(shelf('s', { seed: ${s}, holds: ['books', 'jars'] }));`, [a, b, c] = [await inPage(make(5)), await inPage(make(5)), await inPage(make(6))];
  assert.equal(a.error, undefined); assert.equal(a.out.s, b.out.s); assert.notEqual(a.out.s, c.out.s);
});
