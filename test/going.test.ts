// What drives, sails, flies and turns (src/page/going.ts): the reckoning by itself, and scenes in which it happens. No test calls a real model.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { aircraftGoes, boatGoes, partsGo, vehicleGoes, type Craft } from '../src/page/going.ts';
import { Harness } from '../src/host/harness.ts';

const wheel = (x: number, y: number, z: number): THREE.Group => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const car = (over: Partial<Craft> = {}): Craft => ({ long: 4, wide: 1.7, tall: 1.4, rest: new THREE.Matrix4(), word: 'saloon car', moves: { 'wheel-1-left': wheel(0.7, 0.3, 1.3), 'wheel-1-right': wheel(-0.7, 0.3, 1.3), 'wheel-2-left': wheel(0.7, 0.3, -1.3), 'wheel-2-right': wheel(-0.7, 0.3, -1.3) }, ...over });
const at = (g: { root(t: number, p: THREE.Vector3, q: THREE.Quaternion): void }, t: number) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); g.root(t, p, q); const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return { p, yaw: THREE.MathUtils.radToDeg(e.y), pitch: THREE.MathUtils.radToDeg(e.x), roll: THREE.MathUtils.radToDeg(e.z) }; };
/** How far a wheel has turned forward about its own axle, in radians, in small steps so that whole turns count. */
const rolled = (g: { parts(t: number): void }, w: THREE.Group, to: number): number => { let sum = 0; const was = new THREE.Vector3(), now = new THREE.Vector3(), n = 400; const spoke = (v: THREE.Vector3) => v.set(0, 1, 0).applyQuaternion(w.quaternion); g.parts(0); spoke(was); for (let i = 1; i <= n; i++) { g.parts((to * i) / n); spoke(now); sum += was.angleTo(now); was.copy(now); } return sum; };

test('a car goes along its points at the speed it is given, its wheels roll as far as it drives, and the front ones steer into a bend', () => {
  const c = car(), g = vehicleGoes('car', { along: [[0, 0], [0, 20], [12, 34], [30, 36]], speed: 8 } as never, c); assert.ok(!g.loop); assert.ok(Math.abs(at(g, 0).p.z) < 0.01 && Math.abs(at(g, 0).yaw) < 4); assert.ok(at(g, g.seconds).p.distanceTo(new THREE.Vector3(30, 0, 36)) < 0.01);
  const long = 8 * g.seconds; assert.ok(Math.abs(rolled(g, c.moves['wheel-2-left'], g.seconds) - long / 0.3) < 0.02 * (long / 0.3), 'a hind wheel turns by the way over its radius');
  // In the bend to its left the front wheels point further left than the hind ones, which stay in line.
  g.parts(g.seconds * 0.45); const way = (w: THREE.Group) => { const x = new THREE.Vector3(1, 0, 0).applyQuaternion(w.quaternion); return THREE.MathUtils.radToDeg(Math.atan2(-x.z, x.x)); }; assert.ok(way(c.moves['wheel-1-left']) > 3, `${way(c.moves['wheel-1-left'])}`); assert.ok(Math.abs(way(c.moves['wheel-2-left'])) < 0.01);
  // With no way given it goes straight on from where it stands, the way it looks.
  const on = vehicleGoes('car', 'drive', car({ rest: new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(3, 0, 1) })); assert.ok(at(on, 0).p.distanceTo(new THREE.Vector3(3, 0, 1)) < 1e-6); assert.ok(at(on, 2).p.x > 15 && Math.abs(at(on, 2).p.z - 1) < 1e-6);
});
test('what goes round for ever comes back to where it was, wheels and all', () => {
  const c = car(), g = vehicleGoes('car', { circle: 12, speed: 6 } as never, c); assert.ok(g.loop); const a = at(g, 0), b = at(g, g.seconds - 1e-6); assert.ok(a.p.distanceTo(b.p) < 0.01); g.parts(0); const q0 = c.moves['wheel-1-right'].quaternion.clone(); g.parts(g.seconds - 1e-7); assert.ok(q0.angleTo(c.moves['wheel-1-right'].quaternion) < 0.01);
  // On rails nothing steers.
  const t = car({ rails: true, word: 'tram' }), r = vehicleGoes('tram', { circle: 12 } as never, t); r.parts(r.seconds * 0.3); assert.ok(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(t.moves['wheel-1-left'].quaternion).z) < 1e-6);
});
test('a boat lies over and comes back, a small one further than a ship, and starts as it was said to lie', () => {
  const lies = (long: number, wide: number) => { const g = boatGoes('boat', 'rock', { long, wide, tall: 1, rest: new THREE.Matrix4(), moves: {}, word: 'boat', waves: 0.3 }); let most = 0; for (let t = 0; t < g.seconds; t += 0.1) most = Math.max(most, Math.abs(at(g, t).roll)); const s = at(g, 0), e = at(g, g.seconds - 1e-6); assert.ok(Math.abs(s.roll) < 1e-6 && s.p.length() < 1e-6 && Math.abs(e.roll - s.roll) < 0.01); return most; }, small = lies(4, 1.5), ship = lies(60, 10); assert.ok(small > 1.5 && small < 12, `${small}`); assert.ok(ship < 0.6 * small, `${ship} against ${small}`);
});
test('an aircraft leans into its turn, keeps its height, and what turns on it turns', () => {
  const rest = new THREE.Matrix4().makeTranslation(0, 40, 0), prop = wheel(0, 40, 3), g = aircraftGoes('plane', { circle: 90, speed: 34 } as never, { long: 8, wide: 10, tall: 2.5, rest, moves: { propeller: prop }, word: 'biplane', flying: true }), a = at(g, 2); assert.ok(Math.abs(a.p.y - 40) < 1e-6); assert.ok(a.roll < -25, `turning to its left its left wing goes down: ${a.roll}`);   // left is +x: the roll about +z is negative
  g.parts(0); const was = prop.quaternion.clone(); g.parts(0.05); assert.ok(was.angleTo(prop.quaternion) > 0.5); const balloon = aircraftGoes('balloon', { along: [[0, 40, 0], [30, 44, 10]] } as never, { long: 12, wide: 12, tall: 18, rest, moves: {}, word: 'hot air balloon', flying: true }); assert.ok(Math.abs(at(balloon, 3).roll) < 1e-6 && Math.abs(at(balloon, 3).pitch) < 1e-6);
});
test('the parts of a machine that are named turn, swing, open or slide, and all of it comes round together', () => {
  const disc = new THREE.Group(); disc.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.004, 32))); const lid = wheel(0, 1, 0), m = partsGo('player', { disc: 33, lid: { open: 40, every: 4 }, nothing: 5 }, { disc, lid }, undefined, new THREE.Matrix4())!; assert.equal(m.objects.length, 2);
  m.at(0); const q = disc.quaternion.clone(); m.at(0.5); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(disc.quaternion); assert.ok(up.y > 0.9999, 'a flat round thing turns about the way it is thinnest'); assert.ok(q.angleTo(disc.quaternion) > 1.2);
  const face = { 'hour-hand': wheel(0, 0, 0), 'minute-hand': wheel(0, 0, 0) }, k = partsGo('clock', { hands: 2 }, face, undefined, new THREE.Matrix4())!; k.at(0); k.at(3); const turned = (g: THREE.Group) => THREE.MathUtils.radToDeg(g.quaternion.angleTo(new THREE.Quaternion())); assert.ok(Math.abs(turned(face['minute-hand']) - 36) < 1.5, `${turned(face['minute-hand'])}`); assert.ok(turned(face['hour-hand']) < 6, 'the short hand goes a twelfth of it');
  m.at(2); assert.ok(Math.abs(THREE.MathUtils.radToDeg(lid.quaternion.angleTo(new THREE.Quaternion())) - 40) < 0.5); m.at(m.seconds); assert.ok(q.angleTo(disc.quaternion) < 1e-3 && lid.quaternion.angleTo(new THREE.Quaternion()) < 1e-3);
});

// The browser is started by the first scene: the reckoning above needs none.
let h: Harness | null = null, work = '';
after(async () => { await h?.stop(); if (work) rmSync(work, { recursive: true, force: true }); });
const scene = async (id: string, body: string) => { if (!h) { work = mkdtempSync(path.join(os.tmpdir(), 'armature-going-')); h = await Harness.start({ workDir: work }); } const s = h.session(id); s.assist = true; s.described = true; s.shape = 1.5; const r = await s.run(`import * as THREE from 'three';\nexport default async function (arm) {\n  const { land, vehicle, boat, aircraft, thing, look, photo, solve } = arm.sdk;\n  ${body}\n  await solve();\n}`); assert.ok(r.facts, r.digest); return { s, r, page: await s.ensurePage() }; };
test('in a scene: a car drives over rolling land with its load and every check passes, and the picture goes along with it', async () => {
  const { r, page } = await scene('drives', "look.outdoor({ time: 'day' }); land({ relief: 'rolling', cover: 'grass', far: 'hills' }); const car = vehicle('pickup', { kind: 'pickup', at: [4, 0, 2], move: { kind: 'drive', along: [[-20, 0], [0, 3], [22, -2]], speed: 7 } }); thing('crate', { on: 'pickup', at: [0, -0.6], parts: [{ part: 'case', size: [0.5, 0.4, 0.5] }] }); photo({ of: car, fill: 0.5 });");
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
  const where = async (t: number) => { await page.call('renderAt', t); return page.call('facts'); };
  const mid = (f: { objects: { assembly: string; centre: number[]; min: number[] }[] }, name: string) => { const l = f.objects.filter(o => o.assembly === name); return { x: l.reduce((a, o) => a + o.centre[0], 0) / l.length, low: Math.min(...l.map(o => o.min[1])) }; }, a = await where(0), b = await where(3); assert.ok(mid(b, 'pickup').x - mid(a, 'pickup').x > 14, 'it has driven on'); assert.ok(Math.abs((mid(b, 'crate').x - mid(b, 'pickup').x) - (mid(a, 'crate').x - mid(a, 'pickup').x)) < 0.6, 'the crate goes with it');
});
test('in a scene: a train runs on a line that is laid along its way, and a boat rocks on its water', async () => {
  const t = await scene('runs', "look.outdoor({ time: 'day' }); land({ relief: 'level', cover: 'meadow' }); const tram = vehicle('tram', { kind: 'tram', facing: 90, move: 'drive' }); photo({ of: tram, fill: 0.6, side: 60 });"); assert.deepEqual(t.r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); assert.ok(t.r.facts!.objects.some(o => /tram-line/.test(o.id)), 'a line is there');
  const b = await scene('rocks', "look.outdoor({ time: 'day' }); land({ relief: 'level', cover: 'grass', water: { kind: 'lake', side: 'front', waves: 0.3 } }); const d = boat('dinghy', { length: 4.2, beam: 1.6, move: 'rock' }); photo({ of: d, fill: 0.6 });"); assert.deepEqual(b.r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []);
});
test('in a scene: steam comes out of the chimney of an engine, not out of its middle, and goes with it', async () => {
  const s = await scene('steams', "look.outdoor({ time: 'day' }); land({ relief: 'level', cover: 'grass' }); const e = vehicle('engine', { kind: 'steam engine', facing: 90, move: { kind: 'drive', speed: 6 } }), st = smoke('steam', { kind: 'steam', from: e, width: 1, height: 2 }); arm.notes.push('STEAM ' + JSON.stringify({ chimney: e.places.chimney, low: st.position.y - st.geometry.boundingBox.max.y, x: st.position.x })); photo({ of: e, fill: 0.6, side: 60 });".replace('const e = vehicle', 'const { smoke } = arm.sdk; const e = vehicle'));
  const f = JSON.parse(s.r.notes.find(n => n.startsWith('STEAM '))!.slice(6)) as { chimney: number[]; low: number; x: number }; assert.ok(f.chimney[1] > 2.5, `${f.chimney}`); assert.ok(Math.abs(f.low - f.chimney[1]) < 0.3, `it begins at ${f.low}, the chimney ends at ${f.chimney[1]}`);
});

test('in a scene that moves the sentence sets going whom the program left still: a twirl turns, a squid shoots along, and who stands over a pond is set down on it', async () => {
  const work = mkdtempSync(path.join(os.tmpdir(), 'armature-limp-')), h = await Harness.start({ workDir: work }); try {
    const s = h.session('limp'); s.described = true; s.assist = true; (s as unknown as { goes: string }).goes = 'A dancer twirls on a frozen pond while a jellyfish pulses in a tank';
    const r = await s.run(`export default async function (arm) { const { human, body, land, look, photo } = arm.sdk; globalThis.__kept = arm; look.outdoor({ time: 'day' }); land({ relief: 'level', cover: 'snow', water: { kind: 'pond', side: 'middle', wide: 12, from: 0, ice: 0.4 } });
      human('dancer', { at: [0, 0, 1], sex: 'female', age: 30, wear: ['dress', 'shoes'], pose: 'twirl', move: 'idle' }); human('keeper', { at: [1.6, 0, 0.6], sex: 'male', age: 50, wear: ['coat', 'trousers', 'boots'] }); body('jellyfish', { torso: { shape: 'bell' }, real: { bell: 0.3 }, threads: { count: 30 }, at: [-1.6, 1.4, 0.8] }); photo({ of: 'dancer' }); }`);
    assert.ok(r.facts, r.digest.slice(0, 600)); const p = await s.ensurePage(), page = (p as unknown as { page: { evaluate<T>(f: string): Promise<T> } }).page, look = async (t: number): Promise<{ yaw: number; feet: number; dress: number; bell: number }> => { await p.call('renderAt', t); return page.evaluate(`(() => { const A = globalThis.__kept, T = n => A.scene.getObjectByName(n), d = T('dancer'), k = T('keeper'), j = T('jellyfish'), w = d.position.clone().set(0, 0, 1).applyQuaternion(d.quaternion), rim = []; j.traverse(o => { if (o.isBone && o.name === 'rim') rim.push(o); }); return { yaw: Math.atan2(w.x, w.z), feet: Math.min(...['left-foot', 'right-foot'].map(n => k.places[n][1])), dress: d.position.y, bell: rim[0].scale.x }; })()`); };
    const a = await look(0), b = await look(0.4), c = await look(0.9); assert.ok(Math.abs(Math.sin((b.yaw - a.yaw) / 2)) > 0.3, `she has turned from ${a.yaw} to ${b.yaw}`); assert.ok(new Set([a, b, c].map(q => q.bell.toFixed(2))).size > 1, `the bell stays as it is: ${a.bell}`);
    const top = await page.evaluate<number>(`globalThis.__kept.sdk.natureInstance.waterAt(1.6, 0.6).top`); assert.ok(top < -0.08, `the ice lies at ${top}`); assert.ok(a.feet - top < 0.13, `he stands ${a.feet - top} m over the ice`); assert.ok(a.dress < 0.05 + top + 0.02, `she is at ${a.dress}, the ice at ${top}`);
  } finally { await h.stop(); rmSync(work, { recursive: true, force: true }); }
});

test('in a scene: a man said to run does, upright, to the place he is said to run to or straight along, and only who hangs over the ground is told so', async () => {
  const work = mkdtempSync(path.join(os.tmpdir(), 'armature-runs-')), h = await Harness.start({ workDir: work }); try {
    const run = async (id: string, goes: string, body: string) => {
      const s = h.session(id); s.described = true; s.assist = true; (s as unknown as { goes: string }).goes = goes;
      const r = await s.run(`export default async function (arm) { const { human, land, look, photo, solve } = arm.sdk; globalThis.__kept = arm; look.outdoor({ time: 'sunset' }); land({ relief: 'level', cover: 'sand' }); ${body} photo({ of: 'runner', fill: 0.5 }); await solve(); }`); assert.ok(r.facts, r.digest.slice(0, 600));
      const p = await s.ensurePage(), page = (p as unknown as { page: { evaluate<T>(f: string): Promise<T> } }).page, at = async (t: number): Promise<{ x: number; z: number; hips: number }> => { await p.call('renderAt', t); return page.evaluate(`(() => { const g = globalThis.__kept.scene.getObjectByName('runner'); let hips = null; g.updateMatrixWorld(true); g.traverse(o => { if (o.isBone && o.name === 'hips') hips = o; }); return { x: g.position.x, z: g.position.z, hips: hips ? hips.matrixWorld.elements[13] : -1 }; })()`); };
      return { r, at, bad: r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`) };
    };
    const who = "sex: 'male', age: 30, height: 1.78, wear: ['t-shirt', 'shorts', 'trainers']";
    // A place to run to is no work for the hands: he went down on his knees to reach for it.
    const to = await run('to', 'A man running along a beach at sunset.', `human('runner', { at: [0, 0, 6], ${who}, pose: 'run', doing: { what: 'run', at: [3, 0, -40] } });`), a = await to.at(0), b = await to.at(3); assert.ok(b.z < a.z - 7 && Math.abs(b.x - a.x) < 2, `from ${a.x}, ${a.z} to ${b.x}, ${b.z}`); assert.deepEqual(to.bad, []);
    for (const t of [0, 0.4, 0.9, 1.7]) { const q = await to.at(t); assert.ok(q.hips > 0.75, `his hips are at ${q.hips}`); }
    // Nothing said of how he goes: along a beach is straight on, the way he looks, for as long as the scene lasts.
    const along = await run('along', 'A man running along a beach at sunset.', `human('runner', { at: [0, 0, 0], facing: 90, ${who}, pose: 'run' });`), c = await along.at(0), d = await along.at(8); assert.ok(d.x - c.x > 18 && Math.abs(d.z - c.z) < 1.5, `from ${c.x}, ${c.z} to ${d.x}, ${d.z}`); assert.deepEqual(along.bad, []);
    // Fast, he is off the ground at the first moment and at the last, and stands on it in between.
    const fast = await run('fast', 'A man sprints along a beach.', `human('runner', { at: [-10, 0, 12], ${who}, pose: 'run', move: { kind: 'run', along: [[-10, 12], [6, -6]], speed: 5.8 } });`); assert.deepEqual(fast.bad, []);
    const hangs = await run('hangs', 'A man sprints along a beach.', `const g = human('runner', { at: [-10, 0, 12], ${who}, pose: 'run', move: { kind: 'run', along: [[-10, 12], [6, -6]], speed: 5.8 } }); arm.sdk.animate('lifted', () => { g.position.y += 0.3; }, { objects: [g] });`); assert.match(hangs.bad.join(' '), /supported: runner: 0\.\d+ m above land/);
  } finally { await h.stop(); rmSync(work, { recursive: true, force: true }); }
});
