// People from a description: each test runs a short program in the page and asserts facts measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { everything } from '../scripts/cookbook.ts';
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

test('who moves: a foot that is down stays where it is, a round closes without a jump, no leg comes through a skirt, and a tool stays in the hands', async () => {
  const o = await inPage(`const M = arm.sdk.motion, at = t => { M.renderAt ? M.renderAt(t) : M.apply(t); arm.scene.updateMatrixWorld(true); }, last = () => M.motions.at(-1), named = (g, k) => { let r = null; g.traverse(m => { if (m.name === g.name + '-' + k) r = m; }); return r; };
    const some = (m, n) => Array.from({ length: n }, (_, i) => Math.floor((i + 0.5) / n * m.geometry.getAttribute('position').count)), spot = (m, i) => { const v = new THREE.Vector3().fromBufferAttribute(m.geometry.getAttribute('position'), i); m.applyBoneTransform(i, v); return v.applyMatrix4(m.matrixWorld); };
    const bone = (g, k) => { let r = null; g.traverse(b => { if (b.isBone && b.name === k) r = b; }); return new THREE.Vector3().setFromMatrixPosition(r.matrixWorld); }, off = (p, a, b) => { const d = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq())); return p.distanceTo(a.clone().addScaledVector(d, t)); };
    const w = human('walker', { sex: 'female', wear: ['blouse', { kind: 'skirt', length: 'calf' }, 'shoes'], move: { kind: 'walk', along: [[0, 0], [3, 0]] } }), T = last().duration, soles = ['shoe-left-sole', 'shoe-right-sole'].map(k => named(w, k)), skirt = named(w, 'skirt'), S = some(skirt, 500); out.slides = []; out.skirt = []; out.went = [];
    for (let q = 1; q < 9; q++) { const t = (q / 9.3) * T, feet = soles.map(m => some(m, 200).map(i => [m, i])).flat(); at(t); const a = feet.map(([m, i]) => spot(m, i)); out.skirt.push(Math.min(...S.map(i => { const p = spot(skirt, i); return Math.min(...['left', 'right'].map(s => off(p, bone(w, 'thigh-' + s), bone(w, 'shin-' + s)))); }))); out.went.push(bone(w, 'hips').x); at(t + T / 900); const b = feet.map(([m, i]) => spot(m, i)), low = Math.min(...a.map(p => p.y)); out.slides.push(Math.min(...a.map((p, i) => (p.y < low + .02 ? p.distanceTo(b[i]) : 9)))); }
    const d = human('dancer', { age: 30, at: [0, 0, 3], move: 'dance' }), D = last().duration, shirt = named(d, 'shirt'), ids = some(shirt, 60), all = t => { at(t); return ids.map(i => spot(shirt, i)); }, most = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i]))), begin = all(0), mid = all(.37 * D), end = all(D), again = all(.37 * D); out.jump = most(begin, end); out.moves = most(begin, mid); out.same = most(mid, again);
    const broom = part('broom', geo.cylinder(.012, 1.4)), s = human('sweeper', { at: [3, 0, 3], doing: { what: 'sweep', with: broom, at: [3.7, 0, 3.4] }, move: true }), P = last().duration, ends = () => [-.7, .7].map(y => broom.localToWorld(new THREE.Vector3(0, y, 0))); out.hands = []; out.tool = []; for (let q = 0; q < 6; q++) { at((q / 6) * P); const [a, b] = ends(); out.hands.push(Math.max(...['left', 'right'].map(k => off(bone(s, 'hand-' + k), a, b)))); out.tool.push(a.toArray()); }`);
  assert.ok(o.slides.every((d: number) => d < 0.0015), `feet that are down slide by ${o.slides}`); assert.ok(o.went.at(-1) > 2 && o.went[0] < 0.6, `it goes from ${o.went[0]} to ${o.went.at(-1)}`); assert.ok(o.skirt.every((d: number) => d > 0.05), `the skirt is as near to the bone of a thigh as ${o.skirt}`);
  assert.ok(o.jump < 0.002, `from the end to the beginning it jumps ${o.jump}`); assert.ok(o.moves > 0.02 && o.same < 1e-5, `it moves by ${o.moves}, and the same moment is the same to ${o.same}`); assert.ok(o.hands.every((d: number) => d < 0.13), `the wrists are ${o.hands} from the broom`); assert.ok(Math.max(...o.tool.map((p: number[]) => Math.hypot(p[0] - o.tool[0][0], p[1] - o.tool[0][1], p[2] - o.tool[0][2]))) > 0.05, 'the broom moves');
});

test('who works sitting is drawn up to the work with their seat; a tool nobody made is made; who is told to work afterwards is made again at it; who kneels is not in the floor', async () => {
  const o = await inPage(`const { table, seat, thing } = arm.sdk, near2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), mid = n => box(arm.scene.getObjectByName(n)).getCenter(new THREE.Vector3()).toArray();
    table('desk', { width: 1.2, depth: 0.6, height: 0.74 }); seat('stool', { at: [0.4, 0, -1.4], back: 0 }); thing('typewriter', { at: [0, 0.74, 0], parts: [{ part: 'case', size: [0.34, 0.12, 0.32], shape: 'slope' }] });
    const c = human('clerk', { on: 'stool', doing: { what: 'type', at: 'typewriter' } }); arm.sdk.settleDown(); out.sits = { hands: ['right-hand', 'left-hand'].map(k => [near2(c.places[k], mid('typewriter')), c.places[k][1]]), seat: near2(mid('stool'), mid('typewriter')), on: near2(mid('stool'), c.places.lap) };
    thing('pot', { at: [3.4, 0.9, 0.5], parts: [{ part: 'vessel', width: 0.26, height: 0.16 }] }); const k = human('cook', { at: [3, 0, 0], sex: 'female', wear: ['blouse', 'skirt', 'shoes'] }), again = arm.sdk.atWork(k, { what: 'stirs', with: 'wooden spoon', at: 'pot' }), spoon = arm.scene.getObjectByName('cook-spoon');
    out.cook = { gone: !k.parent, one: arm.scene.children.filter(q => q.name === 'cook').length, skirt: names(again).some(q => /skirt/.test(q)), spoon: spoon ? box(spoon).distanceToPoint(new THREE.Vector3(...mid('pot'))) : null, hand: spoon ? box(spoon).distanceToPoint(new THREE.Vector3(...again.places['right-hand'])) : null, twice: arm.sdk.atWork(again, { what: 'dig' }) === null };
    out.kneel = [box(human('kneels', { at: [6, 0, 0], pose: 'kneel', wear: ['shirt', 'jeans', 'boots'] })).min.y, box(human('one', { at: [8, 0, 0], pose: 'one knee', wear: ['shirt', 'jeans', 'boots'] })).min.y];`);
  for (const [far, high] of o.sits.hands) { assert.ok(far < 0.36, `a hand is ${far} m from the typewriter`); assert.ok(high > 0.72 && high < 1, `a hand is at ${high} m`); } assert.ok(o.sits.seat < 0.85 && o.sits.on < 0.35, `the stool is ${o.sits.seat} m from the work, and who sits ${o.sits.on} m from the stool`); assert.ok(o.notes.some((t: string) => /drawn up/.test(t)), 'it is said');
  assert.deepEqual([o.cook.gone, o.cook.one, o.cook.skirt, o.cook.twice], [true, 1, true, true]); assert.ok(o.cook.spoon < 0.12 && o.cook.hand < 0.14, `the spoon is ${o.cook.spoon} m from the pot and ${o.cook.hand} m from the hand`); for (const y of o.kneel) assert.ok(y > -0.02 && y < 0.03, `who kneels begins at ${y} m`);
});

test('whoever is drawn up to the work sits on their seat afterwards, from whatever side and however far off it stood', async () => {
  const o = await inPage(`const { seat, thing } = arm.sdk; out.rows = []; let i = 0;
    for (const [a, d, height, back] of [[45, 0.9, 1.8, false], [200, 1.1, 1.55, false], [290, 0.6, 1.65, true]]) { i++; const c = [i * 4, 0, 0], s = Math.sin(a * Math.PI / 180), k = Math.cos(a * Math.PI / 180);
      const w = thing('wheel-' + i, { at: c, material: 'iron', parts: [{ part: 'case', id: 'box', size: [0.5, 0.6, 0.5] }, { part: 'turned', at: [0, 0.6, 0], width: 0.24, height: 0.05 }] }); seat('stool-' + i, { at: [c[0] + s * d, 0, c[2] + k * d], facing: a + 180, ...(back ? {} : { back: 0 }) });
      const p = human('p' + i, { at: [c[0] + s * (d + 0.1) + 0.06, 0, c[2] + k * (d - 0.12)], height, on: 'stool-' + i, doing: { what: 'shape', at: w } }); arm.sdk.settleDown(); const q = arm.scene.getObjectByName('stool-' + i).places.seat, h = p.places.seat, f = p.userData.armatureFacing * Math.PI / 180, dx = h[0] - q[0], dz = h[2] - q[2];
      out.rows.push({ ahead: dx * Math.sin(f) + dz * Math.cos(f), aside: dx * Math.cos(f) - dz * Math.sin(f), up: h[1] - q[1], hands: Math.max(...['right-hand', 'left-hand'].map(n => Math.hypot(p.places[n][0] - c[0], p.places[n][2] - c[2]))) }); }`);
  for (const r of o.rows) { assert.ok(Math.abs(r.aside) < 0.03 && r.ahead > -0.03 && r.ahead < 0.13 /* who is short for it sits on the front of it */ && Math.abs(r.up) < 0.03, `they are ${r.aside.toFixed(3)} m beside, ${r.ahead.toFixed(3)} m before and ${r.up.toFixed(3)} m over the middle of the seat`); assert.ok(r.hands < 0.25, `a hand is ${r.hands} m from the work`); }
});

test('two people with one another: each is where that has them, their hands meet or lie on the other one, and both are there once', async () => {
  const o = await inPage(`const pair = (n, x, kid, what) => { const a = human('a' + n, { at: [x, 0, 0], sex: 'female', age: 35, wear: ['shirt', 'jeans', 'shoes'] }), b = human('b' + n, { at: [x + 0.9, 0, 0], ...(kid ? { age: 4 } : { sex: 'male', age: 40, height: 1.84 }), wear: ['shirt', 'jeans', 'shoes'], doing: { what, with: 'a' + n } }); arm.sdk.settleDown(); const A = arm.scene.getObjectByName('a' + n), P = A.places, Q = b.places; return { once: arm.scene.children.filter(q => q.name === 'a' + n).length, P: JSON.parse(JSON.stringify(P)), Q: JSON.parse(JSON.stringify(Q)), low: [box(A).min.y, box(b).min.y] }; };
    out.shake = pair(1, 0, false, 'shakes hands with'); out.hug = pair(2, 4, false, 'hugs'); out.dance = pair(3, 8, false, 'dances with'); out.hip = pair(4, 12, true, 'is carried on the hip of'); out.run = pair(5, 16, true, 'runs into the open arms of');`), off = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  for (const k of ['shake', 'hug', 'dance', 'hip', 'run']) assert.equal(o[k].once, 1, k); assert.deepEqual(o.notes.filter((t: string) => /there is no|cannot reach/.test(t)), []);
  assert.ok(off(o.shake.P['right-hand'], o.shake.Q['right-hand']) < 0.09, `the hands are ${off(o.shake.P['right-hand'], o.shake.Q['right-hand'])} m apart`); assert.ok(flat(o.shake.P.chest, o.shake.Q.chest) > 0.3);
  for (const [a, b] of [[o.hug.P, o.hug.Q], [o.hug.Q, o.hug.P]]) for (const s of ['right-hand', 'left-hand']) assert.ok(flat(a[s], b.back) < 0.2 && flat(a[s], b.back) < flat(a[s], b.chest), `a hand of who hugs is ${flat(a[s], b.back)} m from the back`);
  assert.ok(Math.min(off(o.dance.P['right-hand'], o.dance.Q['left-hand']), off(o.dance.P['left-hand'], o.dance.Q['right-hand'])) < 0.1, 'one hand of each is joined'); assert.ok(o.hip.low[1] > 0.4 && o.hip.low[0] < 0.02, `who is carried begins at ${o.hip.low[1]} m`); assert.ok(flat(o.hip.P['left-hand'], o.hip.Q.seat) < 0.25, 'an arm is under who is carried');
  assert.ok(o.run.low[0] < 0.02 && o.run.P.eyes[1] < 1.35, 'who is run to goes down to the child'); assert.ok(flat(o.run.P['right-hand'], o.run.Q.chest) < flat(o.run.P.chest, o.run.Q.chest), 'the arms are out towards it');
});

test('a deed done to somebody is done at the place the words name, from beside them, and they are ready for it; a small child walks with its arms up', async () => {
  const o = await inPage(`const { seat } = arm.sdk, plain = p => JSON.parse(JSON.stringify(p)), at = id => arm.scene.getObjectByName(id); seat('stool', { made: 'wood', back: 0, height: 0.6 });
    human('girl', { on: 'stool', age: 7, sex: 'girl', wear: ['t-shirt', 'shorts', 'trainers'] }); const doctor = human('doctor', { at: [0, 0.9, 0], sex: 'male', age: 50, wear: ['lab-coat', 'trousers', 'shoes'], doing: { what: 'listens to the chest of', at: 'girl' } }); out.chest = { P: plain(doctor.places), Q: plain(at('girl').places), low: box(doctor).min.y };
    human('boy', { at: [3, 0, 0], age: 8, sex: 'boy', wear: ['t-shirt', 'shorts', 'trainers'] }); const before = plain(at('boy').places.mouth), dentist = human('dentist', { at: [3.5, 0, 0.3], sex: 'female', age: 40, wear: ['lab-coat', 'trousers', 'shoes'], doing: { what: 'looks into the mouth of', at: 'boy' } }); out.mouth = { P: plain(dentist.places), Q: plain(at('boy').places), once: arm.scene.children.filter(q => q.name === 'boy').length, open: names(at('boy')).some(n => /teeth/.test(n)) };
    human('father', { at: [6, 0, 0], sex: 'male', age: 34, wear: ['t-shirt', 'jeans', 'shoes'], pose: 'kneel', arms: { both: { reach: 'forward', bend: 20 } } }); out.kneels = plain(at('father').places); const child = human('child', { at: [6.6, 0, 0.8], age: 1.5, wear: ['t-shirt', 'trousers', 'shoes'], doing: { what: 'takes the first steps towards', with: 'father' } }); arm.sdk.settleDown(); out.steps = { P: plain(child.places), Q: plain(at('father').places) };
    const girl = human('friend', { at: [9, 0, 0], age: 9, sex: 'girl', wear: ['dress', 'shoes'] }), who = human('teller', { at: [9.5, 0, 0], sex: 'female', age: 35, wear: ['shirt', 'jeans', 'shoes'], doing: { what: 'whispers to', with: 'friend' } }); out.ear = { P: plain(who.places), Q: plain(at('friend').places) };`), off = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), flat = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]), least = (P: Record<string, number[]>, p: number[]) => Math.min(off(P['right-hand'], p), off(P['left-hand'], p));
  assert.ok(o.chest.low > -0.02 && o.chest.low < 0.03, `who was put in the air stands ${o.chest.low} m above the ground`); assert.ok(least(o.chest.P, o.chest.Q.chest) < 0.16, `the hand is ${least(o.chest.P, o.chest.Q.chest)} m from the chest`); assert.ok(flat(o.chest.P.chest, o.chest.Q.chest) > 0.22, 'and the two are not in one another');
  assert.equal(o.mouth.once, 1); assert.ok(o.mouth.open, 'the mouth is open'); assert.ok(least(o.mouth.P, o.mouth.Q.mouth) < 0.16, `the hand is ${least(o.mouth.P, o.mouth.Q.mouth)} m from the mouth`);
  assert.ok(flat(o.kneels['right-hand'], o.kneels.chest) > 0.3 && o.kneels['right-hand'][1] > 0.7, 'who kneels with both arms out keeps them out'); assert.ok(Math.min(o.steps.P['right-hand'][1], o.steps.P['left-hand'][1]) > o.steps.P.chest[1] + 0.05, 'the arms are up'); assert.ok(flat(o.steps.Q['right-hand'], o.steps.P.chest) < flat(o.steps.Q.chest, o.steps.P.chest), 'and those of the other one are out towards it');
  const lips = Math.min(off(o.ear.P.mouth, o.ear.Q['ear-left']), off(o.ear.P.mouth, o.ear.Q['ear-right'])); assert.ok(lips < 0.14, `the lips are ${lips} m from an ear`);
});

test('two at one work, a long tool with the work on its end, and people of any height', async () => {
  const o = await inPage(`const { seat, thing } = arm.sdk, plain = p => JSON.parse(JSON.stringify(p)), at = id => arm.scene.getObjectByName(id); seat('bench', { made: 'wood', width: 1.4 });
    human('child', { on: 'bench', at: [0.3, 0, 0], age: 9, sex: 'girl', wear: ['dress', 'shoes'] }); human('aunt', { on: 'bench', at: [-0.4, 0, 0], sex: 'female', age: 60, wear: ['blouse', 'skirt', 'shoes'], doing: { what: 'teaches to knit', with: 'child' } }); arm.sdk.settleDown(); const C = at('child'), A = at('aunt'), piece = arm.scene.children.find(q => /knitting/.test(q.name)); out.taught = { C: plain(C.places), A: plain(A.places), piece: piece ? box(piece).getCenter(new THREE.Vector3()).toArray() : null };
    thing('lump', { at: [3, 0, 0], material: 'white plaster', parts: [{ part: 'ball', width: 0.16 }] }); thing('rod', { at: [3.6, 0, 0], material: 'steel', parts: [{ part: 'tube', path: [[-0.55, 0.05, 0], [0.75, 0.05, 0]], thick: 0.016 }] }); const who = human('worker', { at: [3.4, 0, 1], sex: 'male', age: 40, wear: ['shirt', 'trousers', 'shoes'], doing: { what: 'shapes', with: 'rod', at: 'lump' } }); arm.scene.updateMatrixWorld(true); const l = box(at('lump')), r = box(at('rod')); out.rod = { P: plain(who.places), lump: l.getCenter(new THREE.Vector3()).toArray(), apart: Math.hypot(Math.max(0, l.min.x - r.max.x, r.min.x - l.max.x), Math.max(0, l.min.y - r.max.y, r.min.y - l.max.y), Math.max(0, l.min.z - r.max.z, r.min.z - l.max.z)), low: Math.min(l.min.y, r.min.y) };
    out.tall = [['giant', 6, 7], ['dwarf', undefined, 10], ['sprite', 0.2, 12]].map(([id, height, x]) => { const p = human(id, { at: [x, 0, 0], sex: 'male', age: 40, ...(height ? { height } : {}), wear: ['shirt', 'trousers', 'shoes'], arms: { both: { to: 'hip' } } }), b = box(p); return { id, high: b.max.y - b.min.y, low: b.min.y, head: p.places['head-top'][1] - p.places.chin[1] }; });`), off = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), least = (P: Record<string, number[]>, p: number[]) => Math.min(off(P['right-hand'], p), off(P['left-hand'], p));
  assert.ok(o.taught.piece, 'who learns to knit has a piece of knitting'); assert.ok(least(o.taught.C, o.taught.piece) < 0.16 && off(o.taught.C['right-hand'], o.taught.C['left-hand']) < 0.24, 'in both hands'); assert.ok(Math.min(least(o.taught.C, o.taught.A['right-hand']), least(o.taught.C, o.taught.A['left-hand'])) < 0.12, 'a hand of who teaches it is on hers');
  assert.ok(o.rod.low > 0.5, `the rod and its work are ${o.rod.low} m above the ground`); assert.ok(o.rod.apart < 0.03, `they are ${o.rod.apart} m apart`); assert.ok(least(o.rod.P, o.rod.lump) < 0.24, `a hand is ${least(o.rod.P, o.rod.lump)} m from the work`);
  const [giant, dwarf, sprite] = o.tall; assert.ok(giant.high > 5.7 && giant.high < 6.3 && Math.abs(giant.low) < 0.05, `a giant is ${giant.high} m high`); assert.ok(sprite.high > 0.18 && sprite.high < 0.22, `a sprite is ${sprite.high} m high`); assert.ok(dwarf.high > 1.1 && dwarf.high < 1.4 && dwarf.high / dwarf.head < 6.2, `a dwarf is ${dwarf.high} m high and ${dwarf.high / dwarf.head} heads`); assert.ok(giant.high / giant.head > 7.5);
});

test('who is only called what they are has what goes with it, in its place, and does it', async () => {
  const o = await inPage(`const at = id => arm.scene.getObjectByName(id), plain = p => JSON.parse(JSON.stringify(p)), all = re => arm.scene.children.filter(q => re.test(q.name) && !q.userData.armatureHands), mid = q => box(q).getCenter(new THREE.Vector3()).toArray();
    const one = (id, x, re, more = {}) => { const p = human(id, { at: [x, 0, 0], sex: 'female', age: 25, ...more }), l = all(re); return { P: plain(p.places), names: names(p).join(' '), low: box(p).min.y, things: l.map(q => ({ name: q.name, mid: mid(q), low: box(q).min.y })) }; };
    out.skier = one('skier', 0, /pole/); out.violinist = one('violinist', 3, /violin/); out.cyclist = one('cyclist', 6, /bicycle/); out.archer = one('archer', 9, /bow/); out.surfer = one('surfer', 12, /board/); out.sits = one('old-boxer', 15, /nothing/, { pose: 'sit', seat: 0.45 });`), off = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), least = (P: Record<string, number[]>, p: number[]) => Math.min(off(P['right-hand'], p), off(P['left-hand'], p));
  assert.match(o.skier.names, /ski-left/); assert.match(o.skier.names, /ski-right/); assert.match(o.skier.names, /goggles/); assert.equal(o.skier.things.length, 2); assert.ok(o.skier.low > -0.01 && o.skier.low < 0.02, `the skis are ${o.skier.low} m above the ground`); for (const p of o.skier.things) assert.ok(least(o.skier.P, p.mid) < 0.75, 'a pole is in a hand');
  assert.equal(o.violinist.things.length, 2); assert.ok(o.violinist.things.every((q: { mid: number[]; low: number }) => q.low > 0.9 && off(q.mid, o.violinist.P.chin) < 0.6), 'the violin is under the chin and the bow is over it'); assert.equal(o.cyclist.things.length, 1); assert.ok(o.cyclist.P.hips[1] > 0.8 && off(o.cyclist.P.hips, o.cyclist.things[0].mid) < 0.7, 'who cycles is on the bicycle');
  assert.ok(off(o.archer.P['left-hand'], o.archer.P['right-hand']) > 0.5 && off(o.archer.P['right-hand'], o.archer.P.chin) < 0.2, 'the string is drawn to the chin'); assert.ok(o.surfer.things.length === 1 && o.surfer.low > 0.03 && o.surfer.low < 0.14, `who surfs stands on the board, ${o.surfer.low} m up`); assert.ok(o.sits.P.hips[1] < 0.75, 'who is said to sit sits, whatever they are called');
});

const LINES = everything().filter(r => r.family === 'people');
for (let k = 0; k < 4; k++) test(`every line of the book of people runs as it is written, with nothing to put right, within the cost of a person (${k + 1} of 4)`, async () => {
  const bad: string[] = []; for (const { name, code } of LINES.filter((_, i) => i % 4 === k)) {
    const ids = [...code.matchAll(/\bhuman\('([^']+)'/g)].map(m => m[1]), o = await inPage(`const { thing, seat, table, vehicle, body, bird, look, photo } = arm.sdk; ${code}; arm.sdk.settleDown(); out.who = ${JSON.stringify(ids)}.map(id => { const m = arm.scene.getObjectByName(id), b = box(m); return { id, low: b.min.y, high: b.max.y, triangles: triangles(m) }; });`).catch((e: Error) => { bad.push(`${name}: ${e.message.slice(0, 200)}`); return null; }); if (!o) continue;
    for (const t of o.notes.filter((q: string) => /put right/.test(q))) bad.push(`${name}: ${t.slice(0, 260)}`); if (!o.who.length) bad.push(`${name} has nobody in it`);
    for (const w of o.who) { if (!(Number.isFinite(w.low) && w.high - w.low > 0.4)) bad.push(`${name}: ${w.id} is ${w.high - w.low} m high`); if (!(w.low > -0.025)) bad.push(`${name}: ${w.id} reaches ${-w.low} m into the ground`); if (!/\bon:/.test(code) && !(w.low < 0.03)) bad.push(`${name}: ${w.id} is ${w.low} m above the ground`); if (!(w.triangles < 150_000)) bad.push(`${name}: ${w.id} has ${w.triangles} triangles`); }
  }
  assert.deepEqual(bad, []);
});
