// Birds from a description: that one stands with nothing said, that what was said amiss is put right and told of, that its places are where
// a hat, a fish or a branch would look for them, and that the same words give the same bird.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-wings-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });
/** Runs a program in a fresh page and hands back what it left in `out`. */
async function inPage(body: string, seed = 1): Promise<{ out: Record<string, any>; error?: string }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const url = `/programs/wings-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { bird, part, geo, mat } = arm.sdk, out = {}, pieces = g => { const m = []; g.traverse(o => { if (o.isMesh) m.push(o); }); return m; }, named = (g, k) => pieces(g).find(o => o.name.endsWith('-' + k)), box = o => { const b = new THREE.Box3().setFromObject(o); return { min: b.min.toArray(), max: b.max.toArray() }; };
  const triangles = g => pieces(g).reduce((t, m) => t + m.geometry.index.count / 3, 0), sound = g => pieces(g).every(m => m.geometry.getAttribute('position').array.every(Number.isFinite) && m.geometry.getAttribute('normal').array.every(Number.isFinite));
  const sum = g => pieces(g).map(m => m.geometry.getAttribute('position').array.reduce((t, v, i) => t + v * ((i % 97) + 1), 0));
  ${body}
  out.notes = arm.notes.filter(n => !/photo\\(\\)|^shot "/.test(n)); globalThis.__out = out;
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed }), load = await page.call('load', url, seed, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Record<string, unknown> }).__out)) ?? {}; await page.close(); return { out, error: load.error };
}

test('a bird with nothing said about it stands on the ground, whole and within its means', async () => {
  const { out, error } = await inPage(`const b = bird('plain'); out.box = box(b); out.tris = triangles(b); out.sound = sound(b); out.names = pieces(b).map(m => m.name); out.places = b.places; out.up = [b.up.x, b.up.y];`);
  assert.equal(error, undefined); assert.ok(out.sound); assert.deepEqual(out.notes, []);
  assert.ok(out.tris > 20000 && out.tris < 150000, `${out.tris} triangles`);
  assert.ok(Math.abs(out.box.min[1]) < 0.004, `its lowest place is at ${out.box.min[1]}`);
  for (const k of ['feathers', 'bill', 'eyes', 'legs', 'claws']) assert.ok(out.names.includes(`plain-${k}`), k);
  // Head over the back, back over the belly, the bill before and the tail behind: it faces a little to its left when nothing is said.
  const p = out.places, ahead = (k: string) => Math.sin(Math.PI / 6) * p[k][0] + Math.cos(Math.PI / 6) * p[k][2]; assert.ok(p.head[1] > p.back[1] && p.back[1] > p.belly[1]); assert.ok(ahead('bill-tip') > ahead('head') && ahead('head') > ahead('back') && ahead('back') > ahead('tail-tip'));
});

test('what is out of range, misspelt or said to be none is put right, and said', async () => {
  const { out, error } = await inPage(`const b = bird('odd', { length: '0.4', pose: 'crowing', head: { size: 9, look: 'viewer' }, bill: { shape: 'hoked', open: 1 }, tail: 'forkd', wings: 'closed', paint: { chest: '#cc4422', bely: '#ffffff', wheels: '#000000' }, color: 'no colour', pattern: { kind: 'none' }, crest: { shape: 'none' }, legs: { feet: 'web', len: 0.6 } }); out.sound = sound(b); out.names = pieces(b).map(m => m.name);
    const c = bird('quiet', { at: [2, 0, 0], pattern: 'none', crest: false, comb: 'none', gloss: null }); out.quiet = sound(c);`);
  assert.equal(error, undefined); assert.ok(out.sound && out.quiet); const told = out.notes.join('\n');
  for (const k of [/head\.size/, /hoked.*hooked/, /forkd.*forked/, /wheels/, /colour/, /len is taken as length/]) assert.match(told, k);
  assert.doesNotMatch(told, /none|crowing|chest/);
});

test('on a branch its toes are round it, on a wall they lie on top, and it stands on what is really there', async () => {
  const { out, error } = await inPage(`const bough = part('bough', geo.tube([[-1, 1, 0], [1, 1.1, 0]], 0.006), mat.pbr({ color: 0x6a5040 }), { fixed: true }), b = bird('small', { length: 0.15, on: bough, at: [0.2, 1, 0], facing: 30 });
    out.legs = box(named(b, 'legs')); out.foot = b.places['foot-left']; const wall = part('wall', geo.box(1, 0.7, 0.3), mat.pbr({ color: 0x888888 }), { at: [4, 0.35, 0], fixed: true }); part('cap', geo.box(1.1, 0.05, 0.36), mat.pbr({ color: 0x777777 }), { at: [4, 0.725, 0], fixed: true });
    const c = bird('big', { length: 0.6, on: wall, at: [4, 0.7, 0], pose: 'standing' }); out.stands = box(c).min[1];
    const lake = part('lake', geo.cylinder(2, 0.04), mat.surface('water'), { at: [8, 0.3, 0], fixed: true }), d = bird('swimmer', { length: 0.5, at: [8, 0, 0], pose: 'swimming', tail: 0.3 }); out.swims = [box(d).min[1], d.places.back[1]];`);
  assert.equal(error, undefined); const top = 1.06 + 0.006;
  assert.ok(Math.abs(out.foot[1] - top) < 0.004, `the foot is at ${out.foot[1]}, the top of the branch at ${top}`); assert.ok(out.legs.min[1] < top - 0.006, 'toes reach below the middle of it');
  assert.ok(Math.abs(out.stands - 0.75) < 0.006, `stands at ${out.stands}`); assert.ok(out.swims[0] < 0.32 && out.swims[1] > 0.36, `swims at ${out.swims}`);
});

test('every pose comes out sound, and those in the air are off the ground', async () => {
  const { out, error } = await inPage(`out.bad = []; out.low = {}; for (const [i, pose] of ['perched', 'one-leg', 'walking', 'sitting', 'gliding', 'hovering', 'landing', 'pecking', 'sleeping'].entries()) { const b = bird('p' + i, { length: 0.4, at: [i, 2, 0], pose, fluff: 0.1, neck: i % 2 ? 0.8 : 0.1, wings: { tip: ['pointed', 'rounded', 'fingered', 'flipper'][i % 4], hold: i % 3 ? undefined : 'spread' }, tail: ['square', 'forked', 'wedge', 'fan', 'streamers', 'sickle', 'train', 'round'][i % 8] }); if (!sound(b)) out.bad.push(pose); out.low[pose] = box(b).min[1]; }`);
  assert.equal(error, undefined); assert.deepEqual(out.bad, []); for (const k of ['gliding', 'hovering', 'landing']) assert.ok(out.low[k] > 1 && out.low[k] < 2.2, `${k}: ${out.low[k]}`);
});

test('the same words give the same bird', async () => {
  const body = `out.sum = sum(bird('same', { length: 0.3, pattern: { kind: 'speckles', color: '#221a12' }, crest: 'swept' }));`, a = await inPage(body, 5), b = await inPage(body, 5); assert.equal(a.error, undefined); assert.deepEqual(a.out.sum, b.out.sum);
});

test('a fish with nothing said swims whole; a shark, an eel and a ray come of the same words; one that lies rests on its side', async () => {
  const { out, error } = await inPage(`const { fish } = arm.sdk, f = fish('plain', { at: [0, 1, 0], facing: 90 }); out.sound = [sound(f)]; out.box = box(f); out.tris = triangles(f); out.nose = f.places.nose; out.tail = f.places['tail-tip'];
    const more = [{ scales: 'none', mouth: { at: 'under', open: 0.6, teeth: 0.8 }, fins: { dorsal: { shape: 'blade' } }, tail: 'crescent' }, { body: { deep: 0.08, wide: 0.06 }, scales: 'none', fins: { dorsal: 'ribbon', anal: 'ribbon', pectoral: 'none', pelvic: 'none' }, tail: 'pointed' }, { body: { deep: 0.14, wide: 0.42 }, scales: 'none', fins: { pectoral: { shape: 'wing' } }, tail: 'whip' }, { pose: 'upright', body: { taper: 1, rings: 30 }, head: { beak: 0.1 }, tail: 'none' }, { tail: 'fluke', pose: 'leaping', scales: 'none' }];
    more.forEach((g, i) => out.sound.push(sound(fish('f' + i, { ...g, length: 1, at: [2 + 2 * i, 1, 0] })))); part('board', geo.box(1, 0.04, 0.6), mat.pbr({ color: 0x9a7a50 }), { at: [0, 0.4, 4], fixed: true }); const l = fish('caught', { length: 0.5, at: [0, 0.4, 4], pose: 'lying' }); out.lies = box(l);
    const s = fish('many', { length: 0.1, at: [0, 3, 0], school: { count: 40 } }); out.many = [sound(s), triangles(s)]; out.other = arm.sdk.body('mistaken', { at: [20, 1, 0], fins: { dorsal: 0.2 }, scales: 0.03, length: 0.4 }).children.map(o => o.name);`);
  assert.equal(error, undefined); assert.ok(out.sound.every(Boolean), `${out.sound}`); assert.ok(out.tris > 5000 && out.tris < 60000); assert.ok(Math.abs(out.box.max[0] - out.box.min[0] - 0.3) < 0.03, 'as long as it was said to be'); assert.ok(out.nose[0] > out.tail[0] + 0.25, 'its nose to the right');
  assert.ok(Math.abs(out.lies.min[1] - 0.42) < 0.003 && out.lies.max[1] < 0.58, `lies from ${out.lies.min[1]} to ${out.lies.max[1]}`); assert.ok(out.many[0] && out.many[1] < 150000, `${out.many[1]} triangles in a school`); assert.ok(out.other.some((n: string) => n.endsWith('-fins')), `${out.other}`);
});

test('an insect with nothing said stands on its six feet; a beetle, a butterfly and a spider come of the same words', async () => {
  const { out, error } = await inPage(`const { insect } = arm.sdk, a = insect('plain'); out.sound = [sound(a)]; out.box = box(a); out.tris = triangles(a); out.feet = Object.keys(a.places).filter(k => k.startsWith('foot')).map(k => a.places[k][1]);
    const more = [{ wings: 'shell', jaws: 'antlers', horn: 0.3 }, { wings: { kind: 'scaled', shape: 'tailed', hold: 'raised' }, antennae: 'club', pattern: [{ kind: 'veins', color: '#000000' }, { kind: 'eyes', color: '#3344aa', at: [0.6, 0.7] }] }, { legs: { pairs: 4, length: 1.8 }, abdomen: 'round', jaws: 'fangs', fur: 0.05 }, { pose: 'flying', wings: 'clear', abdomen: 'waisted', at: [4, 1, 0] }];
    more.forEach((g, i) => { const b = insect('i' + i, { length: 0.03, at: [1 + i, i === 3 ? 1 : 0, 0], ...g }); out.sound.push(sound(b)); if (i === 2) out.eight = Object.keys(b.places).filter(k => k.startsWith('foot')).length; if (i === 3) out.flies = box(b).min[1]; });
    const stone = part('stone', geo.sphere(0.05), mat.pbr({ color: 0x888880 }), { at: [6, 0.05, 0], fixed: true }), c = insect('climber', { length: 0.02, on: stone, facing: 0 }); out.on = Object.keys(c.places).filter(k => k.startsWith('foot')).map(k => Math.hypot(c.places[k][0] - 6, c.places[k][1] - 0.05, c.places[k][2]));`);
  assert.equal(error, undefined); assert.ok(out.sound.every(Boolean), `${out.sound}`); assert.ok(out.tris < 150000); assert.equal(out.feet.length, 6); assert.ok(out.feet.every((y: number) => Math.abs(y) < 0.002), `${out.feet}`); assert.equal(out.eight, 8); assert.ok(out.flies > 0.95);
  assert.ok(out.on.every((d: number) => Math.abs(d - 0.05) < 0.003), `its feet are on the round stone: ${out.on}`);
});

test('nothing hangs through the ground it stands on: a walking bird, wings held open, furred insects, and a bird that comes down on a branch', async () => {
  const { out, error } = await inPage(`const { insect } = arm.sdk, low = (g, only) => { g.updateMatrixWorld(true); let y = 9; g.traverse(o => { if (!o.isMesh || (only && !only.test(o.name))) return; const P = o.geometry.getAttribute('position'), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) y = Math.min(y, v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).y); }); return y; };
    out.walk = low(bird('walker', { length: 0.3, pose: 'walking' })) / 0.3; out.wader = low(bird('wader', { length: 0.3, at: [1, 0, 0], pose: 'walking', legs: { length: 1.4, feet: 'wading' } })) / 0.3;
    out.bugs = [{ fur: 0.1, abdomen: { length: 0.5, wide: 0.5, deep: 0.5, shape: 'round' }, legs: { fur: 0.7 } }, { fur: 0.09, wings: { kind: 'scaled', hold: 'roof' }, pose: 'resting' }, { abdomen: { droop: 40 } }, { pitch: 20 }, { legs: { pairs: 4, length: 1.8, fur: 0.7 }, fur: 0.06 }].map((g, i) => low(insect('b' + i, { length: 0.03, at: [2 + i, 0, 0], ...g })) / 0.03);
    out.wings = [{ hold: 'half', beat: -1 }, { hold: 'half', length: 2.4 }, { hold: 'spread', beat: -1, breadth: 0.9 }].map((w, i) => low(bird('w' + i, { length: 0.5, at: [2 + 2 * i, 0, 3], pose: 'standing', upright: 20 + 25 * i, legs: { length: 0.3 }, wings: w })) / 0.5);
    const limb = part('limb', geo.tube([[8, 1, -0.6], [8, 1.05, 0], [8, 1, 0.6]], 0.03), mat.pbr({ color: 0x665544 }), { fixed: true }), l = bird('lander', { length: 0.4, on: limb, at: [8, 1.08, 0], pose: 'landing' }); out.land = low(l, /legs|claws/) - 1.08; out.over = l.places['foot-left'].map((v, i) => (v + l.places['foot-right'][i]) / 2);`);
  assert.equal(error, undefined); assert.ok(out.walk > -0.006 && out.wader > -0.006, `a walking bird: ${out.walk}, ${out.wader} of its length`); assert.ok(out.bugs.every((y: number) => y > -0.004), `insects: ${out.bugs} of their length`);
  assert.ok(out.wings.every((y: number) => y > -0.01), `wings held open over the ground: ${out.wings}`);
  assert.ok(out.land > 0.005 && out.land < 0.15, `its claws are ${out.land} m over the branch`); assert.ok(Math.hypot(out.over[0] - 8, out.over[2]) < 0.01, `its feet are over the place: ${out.over}`);
});

test('the facts of a reference book give the proportions, however they are written, and win over a guess', async () => {
  const { out, error } = await inPage(`const { fish, insect } = arm.sdk, len = g => { const b = box(g); return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]; };
    const robin = bird('robin', { facing: 90, real: { length: '14 cm', span: [0.2, 0.22], weight: '18 g', tail: 0.058 } }), swan = bird('swan', { at: [3, 0, 0], facing: 90, real: { length: 1.5, span: 2.25, weight: 10.5, tail: 0.2 }, legs: { feet: 'webbed' } }), tall = bird('tall', { at: [6, 0, 0], facing: 90, real: { height: 1.4, weight: 3, length: 1.3 }, legs: { feet: 'wading' }, body: { deep: 0.9 } });
    out.robin = len(robin); out.swan = len(swan); out.tall = len(tall); const deep = b => (b.places.back[1] - b.places.belly[1]) / Math.hypot(b.places.breast[0] - b.places.rump[0], b.places.breast[1] - b.places.rump[1]); out.deep = [deep(robin), deep(swan)];
    out.wings = [0.89, 2.05].map((span, i) => len(bird('w' + i, { at: [10 + 4 * i, 1, 0], facing: 0, pose: 'gliding', real: { length: i ? 0.86 : 0.36, span, weight: i ? 4.6 : 0.33 } }))[0] / span);
    out.carp = len(fish('carp', { at: [0, 1, 5], facing: 90, bend: 0, real: { length: 60, weight: 3600 } })); out.eel = len(fish('eel', { at: [3, 1, 5], facing: 90, bend: 0, tail: 'pointed', real: { length: 0.8, weight: 0.95 } })); out.moth = len(insect('moth', { at: [6, 0, 5], facing: 0, pose: 'resting', real: { length: '3 cm', span: '9 cm' }, wings: 'scaled' }))[0];`);
  assert.equal(error, undefined); assert.ok(out.robin[0] > 0.1 && out.robin[0] < 0.15, `a robin is ${out.robin} m`); assert.ok(out.deep[0] > 1.25 * out.deep[1], `the small one is the rounder: ${out.deep}`); assert.ok(out.swan[1] > 0.7 && out.swan[1] < 1.15, `a swan ${out.swan}`);
  assert.ok(Math.abs(out.tall[1] - 1.4) < 0.16, `it stands ${out.tall[1]} m tall`); assert.ok(out.wings.every((v: number) => v > 0.88 && v < 1.12), `spans against what was said: ${out.wings}`);
  assert.ok(Math.abs(out.carp[0] - 0.6) < 0.06, `a carp ${out.carp}`); assert.ok(out.carp[1] / out.carp[0] > 1.8 * (out.eel[1] / out.eel[0]), `deeper than an eel: ${out.carp}, ${out.eel}`); assert.ok(out.moth > 0.075 && out.moth < 0.1, `from tip to tip ${out.moth}`); for (const w of [/centimetres/, /grams/]) assert.ok(out.notes.some((n: string) => w.test(n)), `${out.notes}`);
});

test('it finds its place in a described land: wading in its pond, swimming on it, an insect on the flower it was given', async () => {
  const { out, error } = await inPage(`const { insect, land, plants, solve, look } = arm.sdk; look.outdoor({}); const g = land({ relief: 'level', cover: 'grass', water: { kind: 'pond', side: 'middle', wide: 12 } }); out.level = g.water;
    const w = bird('wader', { real: { length: 0.9, height: 0.95, weight: 1.5 }, legs: { feet: 'wading' }, pose: 'wading' }), s = bird('swimmer', { real: { length: 0.6, weight: 1.1 }, legs: { feet: 'webbed' }, pose: 'swimming', at: [1.6, 0, 0] }); out.feet = ['foot-left', 'foot-right'].map(k => w.places[k][1]); out.belly = w.places.belly[1]; out.swims = [box(s).min[1], s.places.back[1]];
    const d = plants('daisy', { form: 'flower', at: [[9, 0]], height: 0.4, stems: 3 }), top = d.perches[0].at, b = insect('bee', { length: 0.015, on: 'daisy' }); out.bee = [box(b).min[1] - top[1], Math.hypot(b.position.x + b.places.back[0] - top[0], b.places.back[2] - top[2])]; const before = box(d).max[1];
    const c = new THREE.PerspectiveCamera(20, 1, 0.01, 4000); c.position.set(top[0], top[1] + 0.03, top[2] + 0.2); c.lookAt(...top); arm.camera('close', c); await solve(); out.moved = box(d).max[1] - before; out.bed = g.at(0, 0) - Math.min(...out.feet);`);
  assert.equal(error, undefined); assert.ok(out.feet.every((y: number) => y < out.level - 0.03) && out.belly > out.level + 0.05, `feet ${out.feet}, belly ${out.belly}, the water at ${out.level}`);
  assert.ok(out.swims[0] < out.level && out.swims[1] > out.level, `it sits in the water: ${out.swims}`); assert.ok(Math.abs(out.bee[0]) < 0.02 && out.bee[1] < 0.02, `the bee against the flower: ${out.bee}`); assert.ok(Math.abs(out.moved) < 0.004, `the flower stays under it: ${out.moved}`); assert.ok(Math.abs(out.bed) < 0.04, `the bed is under its feet: ${out.bed}`);
});

test('a water by its name brings its bed, what grows there and its surface, and leaves them out where the program lays its own', async () => {
  const made = `out.names = []; arm.scene.traverse(o => { if (o.isMesh || o.isGroup) out.names.push(o.name); });`, cam = `const c = new THREE.PerspectiveCamera(35, 1, 0.02, 500); c.position.set(0.3, 0.8, 1.6); c.lookAt(0, 0.7, 0); arm.camera('hero', c); await arm.sdk.solve();`;
  const pond = await inPage(`const { fish, look } = arm.sdk; look.underwater({ water: 'garden pond' }); const k = fish('koi', { real: { length: 0.6, weight: 4 }, at: [0, 0.7, 0], whiskers: 4 }), plain = fish('plain', { real: { length: 0.6, weight: 4 }, at: [0.9, 0.7, -0.6] }); out.felt = [k, plain].map(g => !!named(g, 'barbels')); ${cam} ${made}`), sea = await inPage(`const { fish, look } = arm.sdk; look.underwater('open sea'); fish('one', { length: 2, at: [0, 4, 0] }); ${cam} ${made}`), own = await inPage(`const { fish, look, land } = arm.sdk; look.underwater({ water: 'reef' }); land({ relief: 'level', cover: 'sand' }); arm.sdk.plants('mine', { form: 'tuft', where: 'around', from: 1, to: 3 }); fish('one', { length: 0.2, at: [0, 0.6, 0] }); ${cam} ${made}`);
  for (const q of [pond, sea, own]) assert.equal(q.error, undefined); assert.deepEqual(pond.out.felt, [true, false]);
  for (const k of ['land', 'bed-stones', 'lily-pads', 'look-surface']) assert.ok(pond.out.names.includes(k), `a pond has ${k}: ${pond.out.names}`); assert.ok(!sea.out.names.includes('land') && sea.out.names.includes('look-surface')); assert.ok(!own.out.names.includes('corals') && own.out.names.includes('mine'));
});

test('what moves is a function of the time: a round closes without a jump, a foot that is down stays where it is, wings and tails swing', async () => {
  // Where a place of its skin is at a moment, as the bones have it then.
  const tools = `const { fish, insect } = arm.sdk, M = arm.sdk.motion, at = t => { M.renderAt ? M.renderAt(t) : M.apply(t); arm.scene.updateMatrixWorld(true); }, skin = (g, k) => named(g, k), spot = (o, i) => { const v = new THREE.Vector3().fromBufferAttribute(o.geometry.getAttribute('position'), i); o.applyBoneTransform(i, v); return v.applyMatrix4(o.matrixWorld).toArray(); }, far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), some = o => Array.from({ length: 40 }, (_, i) => Math.floor((i + 0.5) / 40 * o.geometry.getAttribute('position').count)), all = (o, ids) => ids.map(i => spot(o, i)), most = (a, b) => Math.max(...a.map((p, i) => far(p, b[i]))), last = () => M.motions.at(-1);
    const round = (g, k, size) => { const o = skin(g, k), ids = some(o), T = last().duration; at(0); const a = all(o, ids); at(0.37 * T); const b = all(o, ids); at(T); const c = all(o, ids); at(0.37 * T); const d = all(o, ids); return { jump: most(a, c) / size, moves: most(a, b) / size, same: most(b, d) / size, T }; };`;
  const { out, error } = await inPage(`${tools}
    out.fly = round(bird('flyer', { real: { length: 0.5, span: 1.1, weight: 0.8 }, at: [0, 3, 0], move: 'fly' }), 'feathers', 0.5); out.soar = round(bird('soarer', { real: { length: 0.8, span: 2, weight: 4 }, at: [0, 9, 0], move: 'soar' }), 'feathers', 0.8); out.peck = round(bird('pecker', { real: { length: 0.4, span: 0.7, weight: 1.5 }, at: [3, 0, 0], move: 'peck' }), 'feathers', 0.4);
    out.swim = round(fish('swimmer', { length: 0.5, at: [6, 1, 0], move: { kind: 'swim', along: [[6, 1, 0], [8, 1.2, 1], [7, 1, -2], [6, 1, 0]] } }), 'skin', 0.5); out.shoal = round(fish('shoal', { length: 0.1, at: [9, 1, 0], school: { count: 12 }, move: 'swim' }), 'skin', 0.1); out.ray = round(fish('ray', { length: 1, at: [12, 1, 0], fins: { pectoral: { shape: 'wing', length: 0.8, height: 0.8 } }, tail: 'whip', move: 'swim' }), 'flesh-fins', 1);
    out.moth = round(insect('moth', { length: 0.03, at: [0, 1, 5], wings: { kind: 'scaled' }, move: 'flutter' }), 'wings', 0.03); out.bee = round(insect('bee', { length: 0.015, at: [1, 1, 5], wings: { kind: 'clear' }, move: { kind: 'fly', circle: 0.4 } }), 'body', 0.015);
    // Going over the ground: of the lowest places of its feet, some do not move at all from one moment to the next.
    const slides = (g, k, size) => { const o = skin(g, k), P = o.geometry.getAttribute('position').count, ids = Array.from({ length: 600 }, (_, i) => Math.floor((i + 0.5) / 600 * P)), T = last().duration, l = []; for (let q = 1; q < 9; q++) { at((q / 9.3) * T); const a = all(o, ids); at((q / 9.3) * T + T / 900); const b = all(o, ids), low = Math.min(...a.map(p => p[1])), step = ids.map((_, i) => [a[i][1], far(a[i], b[i])]).filter(p => p[0] < low + 0.03 * size).map(p => p[1]); l.push(Math.min(...step) / size); } return Math.max(...l); };
    out.walk = slides(bird('walker', { real: { length: 0.5, height: 0.6, weight: 1 }, legs: { feet: 'wading' }, at: [0, 0, 8], move: { kind: 'walk', along: [[0, 8], [2, 8]] } }), 'legs', 0.5); out.crawl = slides(insect('crawler', { length: 0.05, at: [3, 0, 8], move: { kind: 'crawl', along: [[3, 8], [3.3, 8]] } }), 'limbs', 0.05); out.words = arm.notes.length; bird('odd', { at: [5, 0, 8], move: 'flapp' }); out.odd = last().name;`);
  assert.equal(error, undefined); for (const k of ['fly', 'soar', 'peck', 'swim', 'shoal', 'ray', 'moth', 'bee']) { const q = out[k]; assert.ok(q.jump < 0.004, `${k}: from the end to the beginning it jumps ${q.jump} of its length`); assert.ok(q.same < 1e-5, `${k}: the same moment is the same`); assert.ok(q.moves > 0.02, `${k} moves: ${q.moves}`); }
  assert.ok(out.walk < 0.004 && out.crawl < 0.004, `feet that are down slide by ${out.walk}, ${out.crawl} of its length`); assert.match(out.odd, /fly/);
});

test('behind a bird on a branch, when nothing is said of where, there are leaves and no horizon; one on a post, or in a land, has its land', async () => {
  const seen = `out.names = []; arm.scene.traverse(o => { if (o.isMesh) out.names.push(o.name); }); out.said = arm.notes.filter(n => /nothing was said of the place/.test(n));`, tail = `arm.sdk.photo({ of: b }); await arm.sdk.solve(); arm.sdk.settleDown(); ${seen}`;
  const one = await inPage(`const { branch, look } = arm.sdk; look.outdoor({ time: 'golden' }); const w = branch('bough', { from: [-1, 1.5, 0], to: [1, 1.6, 0], thick: 0.04, season: 'autumn' }), b = bird('robin', { length: 0.14, on: w }); ${tail}`), hand = await inPage(`arm.sdk.look.outdoor({}); const w = part('twig', geo.tube([[-0.8, 1.2, 0], [0.8, 1.3, 0]], 0.012), mat.pbr({ color: 0x665544 })), b = bird('tit', { length: 0.12, on: w }); ${tail}`);
  const post = await inPage(`arm.sdk.look.outdoor({}); const w = part('post', geo.cylinder(0.05, 1), mat.pbr({ color: 0x665544 }), { at: [0, 0.5, 0] }), b = bird('robin', { length: 0.14, on: w }); ${tail}`), land = await inPage(`const { branch, look } = arm.sdk; look.outdoor({}); arm.sdk.land({ relief: 'level', cover: 'grass' }); const w = branch('bough', { from: [-1, 1.5, 0], to: [1, 1.6, 0], thick: 0.04 }), b = bird('robin', { length: 0.14, on: w }); ${tail}`);
  for (const q of [one, hand, post, land]) assert.equal(q.error, undefined); for (const q of [one, hand]) { assert.ok(q.out.names.includes('leaves-behind'), `${q.out.names}`); assert.ok(!q.out.names.includes('land')); assert.equal(q.out.said.length, 1); } assert.match(one.out.said[0], /autumn leaves in evening light/); for (const q of [post, land]) assert.ok(!q.out.names.includes('leaves-behind') && q.out.names.includes('land'));
});

test('a reef stands along the way of what swims there and nothing of it in that way, wherever that is', async () => {
  const q = await inPage(`const { fish, look } = arm.sdk; look.underwater({ water: 'reef' }); const f = fish('f', { length: 0.2, move: { kind: 'swim', along: [[2, 0.4, 1], [3, 0.45, 1.3], [4, 0.4, 1], [3, 0.35, 0.6], [2, 0.4, 1]] } }); arm.sdk.photo({ of: f }); await arm.sdk.solve();
    const way = f.userData.armatureWay, line = []; for (let i = 0; i < way.length; i += 8) { const c = new THREE.Vector3(); for (let k = 0; k < 8; k++) c.addScaledVector(way[i + k], 1 / 8); line.push(c); }
    const m = arm.scene.getObjectByName('corals'), P = m.geometry.getAttribute('position'), v = new THREE.Vector3(), mid = new THREE.Vector3(); let near = Infinity; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); mid.addScaledVector(v, 1 / P.count); for (const c of line) near = Math.min(near, c.distanceTo(v)); }
    out.near = near; out.mid = mid.toArray(); out.little = !!arm.scene.getObjectByName('little-fish'); out.tris = m.geometry.index.count / 3;`);
  assert.equal(q.error, undefined); assert.ok(q.out.near > 0.05, `a coral is ${q.out.near} m from the middle of the fish's way`); assert.ok(Math.abs(q.out.mid[0] - 3) < 1 && Math.abs(q.out.mid[2] - 0.4) < 1.6, `the reef is about ${q.out.mid}`); assert.ok(q.out.little && q.out.tris < 230000, `${q.out.tris} triangles`);
});

test('an insect sits on the heart of the flower it was given, with leaves behind them both; a bird on something that stands elsewhere is there too', async () => {
  const q = await inPage(`const { insect, flower, look } = arm.sdk; look.outdoor({ time: 'morning' }); const f = flower('aster', { form: 'rays', height: 0.35, size: 0.06, tilt: 30, petals: { count: 30, color: '#8a5cc0' } }), b = insect('bee', { real: { length: 0.015 }, on: f, wings: { open: 0.4 }, body: { hairy: 0.8 } });
    const c = new THREE.Box3().setFromObject(b).getCenter(new THREE.Vector3()), at = f.places.head; out.off = Math.hypot(c.x - at[0], c.z - at[2]); out.fur = !!named(b, 'fur'); arm.sdk.photo({ of: b }); await arm.sdk.solve(); arm.sdk.settleDown(); out.leaves = !!arm.scene.getObjectByName('leaves-behind');`);
  assert.equal(q.error, undefined); assert.ok(q.out.off < 0.006, `it sits ${q.out.off} m from the heart`); assert.ok(q.out.fur && q.out.leaves); assert.ok(!q.out.notes.some((t: string) => /has no/.test(t)), `${q.out.notes}`);
  const r = await inPage(`const far = arm.sdk.thing('crate', { at: [3, 0, -2], parts: [{ name: 'box', shape: 'box', size: [0.5, 0.4, 0.5] }] }), b = bird('one', { length: 0.2, on: far }); const c = new THREE.Box3().setFromObject(b).getCenter(new THREE.Vector3()), t = new THREE.Box3().setFromObject(far); out.in = c.x > t.min.x && c.x < t.max.x && c.z > t.min.z && c.z < t.max.z; out.c = c.toArray(); out.t = [t.min.toArray(), t.max.toArray()];`);
  assert.equal(r.error, undefined); assert.ok(r.out.in, `the bird is at ${r.out.c}, the thing from ${r.out.t[0]} to ${r.out.t[1]}`);
});

test('a word that is no member is taken as the nearest that was not given, a colour goes to its place, and what is left out is told', async () => {
  const q = await inPage(`const { fish, insect } = arm.sdk; bird('b', { length: 0.2, beak: { length: 0.2 }, breastColor: '#cc3322', legColor: '#dd9922', wingspan: 0.4, sparkle: 3 }); fish('f', { length: 0.3, barbels: 2, position: [2, 1, 0], weight: 0.4 }); insect('i', { length: 0.02, at: [1, 0, 0], feelers: 'club', fuzzy: 0.5, weight: 0.001 });`);
  assert.equal(q.error, undefined); const said = q.out.notes.join('\n'); for (const t of [/bird "b": beak is taken as bill/, /breastColor is taken as paint.breast/, /legColor is taken as legs.color/, /wingspan is taken as real.span/, /bird "b" has no sparkle, left out/, /fish "f": barbels is taken as whiskers/, /position is taken as at/, /insect "i": feelers is taken as antennae/, /fuzzy is taken as fur/]) assert.match(said, t); assert.ok(!/weight.*left out/.test(said), said);
});

test('what goes along a way is where that begins before anybody looks, and heads along it', async () => {
  const q = await inPage(`const g = bird('gull', { length: 0.6, move: { kind: 'fly', along: [[-6, 3, 1], [0, 3.4, 2], [6, 3, 1]] } }); out.at = g.position.toArray(); out.face = g.userData.armatureFacing;`);
  assert.equal(q.error, undefined); assert.ok(Math.hypot(q.out.at[0] + 6, q.out.at[2] - 1) < 0.2, `${q.out.at}`); assert.ok(q.out.face > 55 && q.out.face < 100, `${q.out.face}`);
});

test('what walks goes over what is really under its way, a step or a table as well as the land', async () => {
  const q = await inPage(`const { insect } = arm.sdk, clay = mat.pbr({ color: 0x998877 }); part('floor', geo.box(6, 0.04, 3), clay, { at: [0, -0.02, 0] }); part('step', geo.box(2, 0.1, 1), clay, { at: [1.2, 0.05, 0] }); part('table', geo.box(0.6, 0.04, 0.6), clay, { at: [0, 0.7, -1] });
    const h = bird('hen', { real: { length: 0.45, weight: 2 }, legs: { feet: 'running' }, move: { kind: 'walk', along: [[-1, 0], [1.6, 0]] } }), b = insect('beetle', { length: 0.04, at: [-0.2, 0.72, -1], move: { kind: 'crawl', along: [[-0.2, 0.72, -1], [0.2, 0.72, -1]] } }); await arm.sdk.solve(); arm.sdk.settleDown();
    const M = arm.sdk.motion, at = t => { M.renderAt ? M.renderAt(t) : M.apply(t); arm.scene.updateMatrixWorld(true); }, T = M.motions.map(m => m.duration); at(0); out.start = h.position.y; at(Math.max(...T) * 0.98); out.end = h.position.y; at(0.5 * Math.min(...T)); out.beetle = b.position.y;`);
  assert.equal(q.error, undefined); assert.ok(Math.abs(q.out.start) < 0.01 && Math.abs(q.out.end - 0.1) < 0.012, `the hen begins at ${q.out.start} and ends at ${q.out.end}`); assert.ok(Math.abs(q.out.beetle - 0.72) < 0.006, `the beetle is at ${q.out.beetle}`);
});
test('what an animal is to hold is in its bill, its mouth or its paws however that was said, and a bill is shut unless it holds or calls', async () => {
  const q = await inPage(`const { body, photo } = arm.sdk, stick = (n, l) => part(n, geo.box(l, 0.006, 0.006), mat.pbr({ color: 0x8899aa })), mid = o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const eel = stick('eel', 0.07), p = bird('puffin', { real: { length: 0.29, span: 0.57, weight: 0.4, bill: 0.045 }, upright: 62 }), twig = stick('twig', 0.12), c = bird('crow', { at: [1, 0, 0], real: { length: 0.47, weight: 0.5 }, bill: { open: 0.4 }, hold: twig });
    const nut = part('nut', geo.form([{ at: [0, 0, 0], size: [0.009, 0.011, 0.009] }]), mat.pbr({ color: 0xaa7744 })), s = body('squirrel', { at: [2, 0, 0], real: { body: 0.21, height: 0.1, tail: 0.18, weight: 0.32 }, pose: 'sit-up', mouth: 'open', hold: nut, tail: { shape: 'brush' } });
    photo({ of: p, shows: ['puffin holds eel in its bill'] }); await arm.sdk.solve(); arm.sdk.settleDown(); const far = (o, at) => mid(o).distanceTo(new THREE.Vector3(...at)); out.eel = far(eel, p.places.mouth); out.twig = far(twig, c.places.mouth); out.nut = far(nut, s.places.hold); out.teeth = pieces(s).some(m => /teeth/.test(m.name)); out.wide = new THREE.Box3().setFromObject(eel).getSize(new THREE.Vector3()).toArray();`);
  assert.equal(q.error, undefined); assert.ok(q.out.eel < 0.01 && q.out.twig < 0.012 && q.out.nut < 0.02, `eel ${q.out.eel}, twig ${q.out.twig}, nut ${q.out.nut}`); assert.equal(q.out.teeth, false);
});
test('every foot of what stands on a thing is on it: at the rim of a stump it is moved a step', async () => {
  const q = await inPage(`const { body } = arm.sdk, stump = part('stump', geo.cylinder(0.16, 0.3), mat.pbr({ color: 0x775533 }), { at: [0, 0.15, 0] }), s = body('squirrel', { on: stump, at: [0.15, 0.3, 0], facing: 90, real: { body: 0.21, height: 0.1, tail: 0.18, weight: 0.32 }, pose: 'sit-up', tail: { shape: 'brush' } }); await arm.sdk.solve(); arm.sdk.settleDown();
    out.feet = Object.entries(s.places).filter(([k]) => /-foot-/.test(k) && /^hind/.test(k)).map(([, p]) => [Math.hypot(p[0], p[2]), p[1]]);`);
  assert.equal(q.error, undefined); assert.ok(q.out.feet.length === 2 && q.out.feet.every(([r, y]: [number, number]) => r < 0.165 && Math.abs(y - 0.3) < 0.02), JSON.stringify(q.out.feet));
});
test('a squirrel on a stump that stands on the land is on the stump, with its nut: the land does not come up to it, and a thing that is held is not put down', async () => {
  const q = await inPage(`const { body, branch, land, look, photo, thing } = arm.sdk; look.outdoor({ time: 'morning' }); land({ relief: 'level', cover: 'grass' }); const stump = branch('stump', { from: [0, 0, 0], to: [0, 0.3, 0], thick: 0.36, stump: true, twigs: 0 }), nut = thing('hazelnut', { parts: [{ part: 'vessel', width: 0.018, height: 0.02, material: '#b87c38' }] });
    const s = body('squirrel', { real: { body: 0.2, height: 0.1, tail: 0.18, weight: 0.3 }, at: [0, 0, 0], on: stump, facing: -30, pose: 'sit-up', mouth: 'open', hold: nut, tail: { shape: 'brush', hold: 'up' } }); photo({ of: s, shows: ['squirrel sits on stump', 'squirrel holds nut'] }); await arm.sdk.solve(); arm.scene.updateMatrixWorld(true);
    const top = o => new THREE.Box3().setFromObject(o).max.y, low = o => new THREE.Box3().setFromObject(o).min.y, mid = o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()), wood = pieces(stump).find(m => /wood/.test(m.name)); out.stump = top(wood); out.feet = Math.min(...pieces(s).filter(m => /body|claws|nails/.test(m.name)).map(low)); out.nut = mid(nut).distanceTo(mid(pieces(s).find(m => /head$/.test(m.name)))); out.told = arm.notes.filter(n => /hazelnut|nothing in the scene/.test(n) && !/by its name/.test(n));`);
  assert.equal(q.error, undefined); assert.ok(q.out.stump < 0.36 && Math.abs(q.out.feet - q.out.stump) < 0.03, `the stump is ${q.out.stump} m high, its feet are at ${q.out.feet}`); assert.ok(q.out.nut < 0.09, `the nut is ${q.out.nut} m from its head`); assert.deepEqual(q.out.told, []);
});
test('what has flippers lies on the land or is propped up on it, its tusks clear of the ground, and it is no fish whatever it was called', async () => {
  const q = await inPage(`const { body, fish, land, look, photo } = arm.sdk; look.outdoor({ time: 'morning' }); land({ relief: 'level', cover: 'snow' });
    const seal = body('seal', { real: { body: 1.6, weight: 85, flipper: 0.26 }, facing: 80, pose: 'lie', legs: { feet: 'flippers' }, coat: 'hair' }), lion = body('sealion', { real: { body: 2.1, weight: 110, flipper: 0.5 }, at: [3, 0, 0], facing: 60, pose: 'prop', legs: { feet: 'flippers', hind: 'under' }, coat: 'hair' });
    const cow = fish('dugong', { real: { length: 2.7, weight: 400 }, at: [-3.5, 0, 0], facing: 60, pose: 'lying', tusks: { length: 0.14 }, whiskers: { count: 60, length: 0.05 }, tail: { shape: 'fluke' }, fins: { pectoral: { height: 0.2 } }, scales: 'none', color: '#8b8f8a' }); photo({ of: seal }); await arm.sdk.solve(); arm.scene.updateMatrixWorld(true);
    const cage = o => new THREE.Box3().setFromObject(o), size = o => cage(o).getSize(new THREE.Vector3()).toArray(); for (const [k, o] of Object.entries({ seal, lion, cow })) out[k] = { low: cage(named(o, 'body')).min.y, size: size(o) }; out.tusks = cage(named(cow, 'tusks')).min.y; out.names = pieces(cow).map(m => m.name); out.checks = arm.notes.filter(n => /too much|does not belong|hangs|floating/.test(n));`);
  assert.equal(q.error, undefined); for (const k of ['seal', 'lion', 'cow']) assert.ok(Math.abs(q.out[k].low) < 0.03, `${k}: its lowest place is ${q.out[k].low}`); assert.ok(q.out.seal.size[1] < 0.75 && q.out.lion.size[1] > 0.7, `the seal is ${q.out.seal.size[1]} m high, the one propped up ${q.out.lion.size[1]}`); assert.ok(q.out.tusks > 0.01, `its tusks end ${q.out.tusks} m up`); assert.ok(q.out.names.some((n: string) => /whiskers/.test(n)) && !q.out.names.some((n: string) => /fin|scale/.test(n)), q.out.names.join(' ')); assert.deepEqual(q.out.checks, []);
});
