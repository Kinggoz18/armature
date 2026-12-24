// A place of the head brought to a point: the stance that has it there, tried on the bones of people of several sizes, with no scene and no browser.
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bonesOf, type PoseSpec } from '../src/page/people/bones.ts';
import { headPlace, waysTo, type HeadPlace, type Way } from '../src/page/people/headto.ts';
import { leaners, leanOn } from '../src/page/people/backed.ts';
import { flatness, layBack, WRITES } from '../src/page/people/flat.ts';
import { heaveSpec, heaveTo, PULLS } from '../src/page/people/heave.ts';
import { measured } from '../src/page/people/measured.ts';

const sizeOf = (g: Record<string, unknown>) => measured('somebody', g, () => {}).size, people = { man: sizeOf({ sex: 'male', age: 35 }), woman: sizeOf({ sex: 'female', age: 74 }), child: sizeOf({ sex: 'female', age: 6 }) };
/** The way as the call that makes a person takes it. */
const specOf = (w: Way, H: number): PoseSpec => { const c = w.carriage; return { name: w.pose === 'one knee' ? 'kneel' : w.pose, ...(w.pose === 'one knee' ? { one: true } : {}), spine: { bend: w.bend }, head: { turn: 0, nod: -w.pitch, tilt: 0 }, arms: [{}, {}], legs: [{}, {}], ...(c.knee !== undefined ? { knee: c.knee } : {}), ...(c.feet ? { feet: c.feet } : {}), ...(c.up !== undefined ? { up: c.up * H } : {}), ...(c.hips ? { hips: [0, c.hips[1] * H] } : {}) } as PoseSpec; };

test('a place of the head is as high as it was asked to be, for tall and small, from the toes down to the knees', () => {
  for (const [name, size] of Object.entries(people)) for (const place of ['eyes', 'mouth', 'nose', 'forehead'] as HeadPlace[]) for (const k of [0.88, 0.74, 0.6, 0.46]) {
    const high = k * size.height, l = waysTo(size, place, high); assert.ok(l.length, `${name} has no way to have the ${place} at ${high.toFixed(2)} m`); assert.ok(Math.abs(l[0].spot[1] - high) < 0.003, `${name}: the ${place} is at ${l[0].spot[1]} and not at ${high}`);
    assert.ok(l[0].bones.legs.every(q => q.ankle[1] > 0 && q.ankle[1] < 0.2 * size.height), `${name}: a foot is off the ground`); assert.ok(l.every((q, i) => !i || q.cost >= l[i - 1].cost), 'the most natural comes first');
  }
});

test('the lower the point the lower the stance; for what is at their own height they stay on their feet, and stretch for what is a little over it', () => {
  const { man } = people, at = (y: number): Way => waysTo(man, 'eyes', y)[0]; assert.equal(at(1.62).pose, 'stand'); assert.ok(at(1.62).bend < 32, `bent by ${at(1.62).bend}`); const up = at(1.68); assert.equal(up.pose, 'stand'); assert.ok((up.carriage.feet?.[0].heel ?? 0) > 5, 'the heels come up');
  assert.notEqual(at(1).pose, 'stand'); assert.equal(at(0.75).pose, 'kneel'); assert.equal(waysTo(man, 'eyes', 1.05, { like: 'kneel' })[0].pose, 'kneel', 'the stance that was said is the one that is used'); assert.equal(waysTo(man, 'eyes', 3).length, 0);
});

test('what is found is what the same words make: the bones of the way are those of the pose it is told by', () => {
  for (const size of Object.values(people)) for (const k of [0.95, 0.8, 0.62, 0.5]) { const w = waysTo(size, 'eyes', k * size.height)[0]; if (!w) continue; const b = bonesOf(size, specOf(w, size.height), 3); assert.ok(Math.hypot(...b.head.at.map((v, i) => v - w.bones.head.at[i])) < 1e-3 /* whichever leg carries */, `${w.pose}: the head is at ${b.head.at} and was found at ${w.bones.head.at}`); }
});

test('an ear is turned to it, the face aside; words for places of the head are known', () => {
  const l = waysTo(people.woman, 'ear', 1.4, { turn: -72, left: true })[0]; assert.ok(l); const x = l.bones.head.turn[0]; assert.ok(x[2] > 0.85, `the left ear looks ${x}`); assert.ok(l.spot[2] > l.bones.chest.at[2], 'the ear is before the chest');
  for (const [w, p] of [['left ear', 'ear'], ['lips', 'mouth'], ['eye', 'eyes'], ['nose', 'nose'], ['forehead', 'forehead'], ['elbow', null], ['bear', null]] as [string, string | null][]) assert.equal(headPlace(w), p, w);
});

test('nobody of one year is a man\'s height: the height that was said is so', () => {
  const said: string[] = [], m = measured('skeleton', { age: 0, height: 1.7 }, t => said.push(t)); assert.ok(m.age > 17 && m.scale === 1 && Math.abs(m.H - 1.7) < 1e-9, JSON.stringify([m.age, m.scale, m.H])); assert.ok(said.some(t => /grown up/.test(t))); assert.equal(measured('kid', { age: 12, height: 1.62 }, () => {}).age, 12); assert.equal(measured('tot', { age: 4, height: 1.05 }, () => {}).age, 4);
});

test('who pulls something out of the ground has both hands on it with the arms nearly straight, the knees bent, the hips behind the feet; the lower it is the further down they are', () => {
  const { man } = people, H = man.height, long = man.upper + man.fore; let last = Infinity;
  for (const y of [0.75, 0.5, 0.3, 0.15]) {
    const h = heaveTo(man, y); assert.ok(h, `no way to pull at ${y} m`); const b = bonesOf(man, heaveSpec(h, H), 0), to = h.ahead * H, far = b.arms.map(a => Math.hypot(a.shoulder[0], a.shoulder[1] - y, a.shoulder[2] - to)); assert.ok(far.every(d => d < 0.99 * long + 0.35 * man.hand && d > 0.8 * long), `the shoulders are ${far} from it and an arm is ${long}`);
    assert.ok(h.knee > 20 && b.pelvis.at[2] < 0, `knees ${h.knee}, hips at ${b.pelvis.at[2]}`); assert.ok(b.chest.at[1] < last + 1e-6, 'lower for what is lower'); last = b.chest.at[1];
  }
  for (const t of ['pulling a stubborn root out of the soil', 'heaves the stake up', 'uprooting weeds']) assert.ok(PULLS.test(t), t); for (const t of ['pulling a rope', 'pulls the door open', 'drawing a picture']) assert.ok(!PULLS.test(t), t);
});

test('a book on its edge that is written in is laid on its back, its top away from who writes, on what bore it; one that lies already and what is no sheet stay as they are', () => {
  const made = (s: [number, number, number], turn = 0): THREE.Group & { places: Record<string, number[]> } => { const o = new THREE.Group() as THREE.Group & { places: Record<string, number[]> }, m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.y = s[1] / 2; o.add(m); o.position.set(1, 0.74, 0.2); o.rotation.y = turn; o.updateMatrixWorld(true); o.places = { top: new THREE.Vector3(0, s[1], 0).applyMatrix4(o.matrixWorld).toArray(), front: new THREE.Vector3(0, s[1] / 2, s[2] / 2).applyMatrix4(o.matrixWorld).toArray() }; return o; };
  for (const turn of [0, 0.7, Math.PI]) { const o = made([0.22, 0.3, 0.03], turn), from: [number, number, number] = [1, 0, 0.9]; assert.equal(layBack(o, from), true); const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); assert.ok(Math.abs(b.min.y - 0.74) < 1e-6 && s.y < 0.09 && s.z > 0.28, `it lies: ${s.toArray()}`); assert.ok(o.places.top[2] < 0.1 && o.places.top[1] > 0.78, `its top is away from them and a little up: ${o.places.top}`); assert.equal(layBack(o, from), false); }
  assert.equal(layBack(made([0.3, 0.03, 0.4]), [1, 0, 0.9]), false); assert.equal(flatness(made([0.2, 0.3, 0.2])), null); assert.equal(flatness(made([1.6, 1, 0.03])), null);
  for (const t of ['writes', 'drawing a portrait', 'sketching', 'signs the letter', 'taking notes']) assert.ok(WRITES.test(t), t); for (const t of ['draws water', 'drawing the curtain', 'reads', 'draws a bow']) assert.ok(!WRITES.test(t), t);
});

test('who leans has the shoulders at what is behind them: upright at a wall, further back where a rock goes back, and no further than a log is high', () => {
  for (const size of [people.man, people.child]) for (const how of ['sit', 'stand'] as const) {
    const H = size.height, l = leaners(size, how), wall = leanOn(l, H, how, () => 0), rock = leanOn(l, H, how, y => -0.55 * y), log = leanOn(l, H, how, y => (y < 0.2 * H ? 0 : null)); assert.ok(wall && rock, how);
    assert.ok(wall.gap < 0.02 * H, `${how}: the shoulders are ${wall.gap} m from the wall`); assert.ok(rock.by >= wall.by + 5, `${how}: ${rock.by} degrees back on a rock and ${wall.by} at a wall`); assert.ok(wall.bones.pelvis.at[2] - wall.bones.chest.at[2] >= -0.02 * H, 'the hips are no further back than the shoulders'); if (how === 'sit') assert.ok(log, 'a log is leant against sitting'); else assert.equal(log, null);
  }
});
