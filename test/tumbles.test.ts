// What falls, topples, rolls, slides and bounces, and figures put together from parts that go as somebody went in a film: in plain Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { ORDER } from '../src/page/joints.ts';
import { driven } from '../src/page/acted.ts';
import { thing, type Built } from '../src/page/things/index.ts';
import type { Lent, Spec } from '../src/page/things/job.ts';
import { tumble, tumbleIn, TUMBLES, type Tumble } from '../src/page/things/tumbles.ts';
import type { Movement } from '../src/shared/clip/movement.ts';

const kit = { seed: 1, form: (m: { size?: number[] }) => new THREE.BoxGeometry(...((m?.size ?? [0.1, 0.1, 0.1]) as [number, number, number])) } as unknown as Lent;
const make = (id: string, s: Spec): Built => thing(id, s as never, kit), noted = (f: () => void): string[] => { const l: string[] = []; onMend(t => l.push(t)); try { f(); } finally { onMend(null); } return l; };
/** A round body of so many radii at heights, standing at a place. */
const turned = (line: [number, number][], x = 0, y = 0, z = 0): THREE.Vector3[] => line.flatMap(([r, h]) => Array.from({ length: 48 }, (_, i) => new THREE.Vector3(x + r * Math.cos((i / 48) * 2 * Math.PI), y + h, z + r * Math.sin((i / 48) * 2 * Math.PI))));
const bottle = turned([[0.037, 0], [0.037, 0.18], [0.014, 0.23], [0.014, 0.3]], 0.4, 0.75, -0.2), ball = turned([[0.03, 0.02], [0.06, 0.06], [0.03, 0.1], [0.001, 0], [0.001, 0.12]]), none = (): null => null;
const at = (w: Tumble, pts: THREE.Vector3[], t: number): THREE.Box3 => { const M = w.at(t, new THREE.Matrix4()); return new THREE.Box3().setFromPoints(pts.map(p => p.clone().applyMatrix4(M))); };

test('a word says how something comes down, and other words are left to what turns by itself', () => {
  assert.deepEqual(['topples', 'tips over', 'falling over', 'falls', 'dropping', 'bounces', 'rolling', 'slides', { kind: 'topples' }].map(tumbleIn), ['topples', 'topples', 'topples', 'falls', 'falls', 'bounces', 'rolls', 'slides', 'topples']);
  assert.deepEqual([{ disc: 33 }, 'spin', true, 20, null, {}].map(tumbleIn), [null, null, null, null, null, null]); assert.equal(tumble('x', { disc: 33 }, bottle, none), null);
});

test('a bottle topples over its edge, lies on its side on the table and nowhere goes through it', () => {
  const w = tumble('bottle', { kind: 'topples', towards: 'left' }, bottle, none)!, end = at(w, bottle, w.seconds), stood = at(w, bottle, 0); assert.equal(w.loop, false); assert.ok(Math.abs(stood.max.y - 1.05) < 1e-6, 'as it was put when the time is nought');
  assert.ok(end.max.y - end.min.y < 0.09, `it lies: ${(end.max.y - end.min.y).toFixed(3)} m high`); assert.ok(end.getCenter(new THREE.Vector3()).x < 0.4 - 0.1, 'and to the left'); let lies = 0; for (let t = 0; t <= w.seconds; t += 0.02) { const b = at(w, bottle, t); assert.ok(b.min.y > 0.75 - 0.0015, `${(0.75 - b.min.y).toFixed(4)} m into the table at ${t.toFixed(2)} s`); if (!lies && b.max.y - b.min.y < 0.09) lies = t; }
  assert.ok(lies > 0.6 && lies < 1.6, `a wine bottle is down after ${lies.toFixed(2)} s`);
  // What is taller takes longer: a tree as high as a house some three seconds.
  const tree = turned([[0.25, 0], [0.2, 5], [0.05, 9]]), T = tumble('tree', 'topples', tree, none)!; let down = 0; for (let t = 0; t < T.seconds && !down; t += 0.02) if (at(T, tree, t).max.y < 0.7) down = t; assert.ok(down > 2.2 && down < 5, `${down.toFixed(1)} s`);
});

test('what comes down on its belly rolls on to where its weight is borne, on whatever shape of foot, and nothing of it is ever in the ground', () => {
  const glass = turned([[0.034, 0], [0.036, 0.002], [0.004, 0.006], [0.004, 0.09], [0.032, 0.13], [0.036, 0.15], [0.029, 0.19]]), chest = [-0.25, 0.25].flatMap(x => [-0.25, 0.25].flatMap(z => [0, 0.9].flatMap(y => [[0, 0.03, 0], [0.03, 0, 0], [0, 0, 0.03]].map(([a, b, c]) => new THREE.Vector3(x - Math.sign(x) * a, y ? y - b : b, z - Math.sign(z) * c))))), egg = turned(Array.from({ length: 24 }, (_, i) => { const a = (Math.PI * (i + 0.5)) / 24; return [0.05 * Math.sin(a), 0.09 - 0.09 * Math.cos(a)] as [number, number]; }));
  for (const [name, pts, flat] of [['a wine glass', glass, 0.075], ['a chest with its edges taken off', chest, 0.52], ['an egg', egg, 0.105]] as const) {
    const w = tumble(name, { kind: 'topples', towards: 'right', after: 0 }, pts, none)!, end = at(w, pts, w.seconds), foot = Math.min(...pts.map(p => p.y)), low = Array.from({ length: 200 }, (_, i) => at(w, pts, (i / 199) * w.seconds).min.y - foot); assert.ok(Math.abs(at(w, pts, 0).min.y - foot) < 1e-6, `${name} stands where it stood`); assert.ok(low.every(y => Math.abs(y) < 1e-3), `${name}: ${Math.min(...low)} to ${Math.max(...low)}`); assert.ok(end.max.y - end.min.y < flat + 0.004, `${name} lies: ${end.max.y - end.min.y}`);
    // Its weight is over what it lies on: both sides of its middle touch the ground.
    const M = w.at(w.seconds, new THREE.Matrix4()), P = pts.map(p => p.clone().applyMatrix4(M)), feet = P.filter(p => p.y < 0.004).map(p => p.x), c = end.getCenter(new THREE.Vector3()).x; if (name !== 'an egg') assert.ok(Math.min(...feet) < c && Math.max(...feet) > c, `${name} bears on both sides of its middle`);
  }
});

test('what falls comes down as things do on Earth, and comes to rest where it stands', () => {
  const w = tumble('cup', { kind: 'falls', from: 1.25, after: 0 }, bottle, none)!, high = (t: number): number => at(w, bottle, t).min.y - 0.75; assert.ok(Math.abs(high(0) - 1.25) < 1e-6); assert.ok(Math.abs(high(0.3) - (1.25 - 9.81 * 0.09 / 2)) < 1e-3); assert.ok(high(Math.sqrt(2.5 / 9.81)) < 1e-3, 'after half a second it is down');
  let top = 0; for (let t = 0.52; t < 0.9; t += 0.01) { assert.ok(high(t) > -1e-6); top = Math.max(top, high(t)); } assert.ok(top > 0.03 && top < 0.12, `it rebounds ${top.toFixed(3)} m`); assert.ok(Math.abs(high(w.seconds)) < 1e-9);
  const b = tumble('ball', { kind: 'bounces', high: 0.8 }, ball, none)!; assert.equal(b.loop, true); assert.ok(Math.abs(at(b, ball, 0).min.y - 0.8) < 1e-3); assert.ok(Math.abs(at(b, ball, 0).min.y - at(b, ball, b.seconds).min.y) < 1e-6, 'it closes on itself'); let low = 1; for (let t = 0; t < b.seconds; t += 0.005) low = Math.min(low, at(b, ball, t).min.y); assert.ok(low >= 0 && low < 0.02);
});

test('what rolls turns as far as it goes, and what slides does not turn', () => {
  const w = tumble('ball', { kind: 'rolls', to: [1.5, 0], after: 0 }, ball, x => (Array.isArray(x) ? new THREE.Vector3(x[0] as number, 0, x[1] as number) : null))!, M = new THREE.Matrix4(), N = new THREE.Matrix4(), c = new THREE.Vector3(0, 0.06, 0); w.at(w.seconds, M); assert.ok(c.clone().applyMatrix4(M).distanceTo(new THREE.Vector3(1.5, 0.06, 0)) < 1e-6);
  // The point it touches the ground with stands still.
  for (const t of [0.2, 0.7, 1.1]) { w.at(t, M); w.at(t + 1e-4, N); const foot = new THREE.Vector3(c.clone().applyMatrix4(M).x, 0, 0), own = foot.clone().applyMatrix4(M.clone().invert()); assert.ok(own.applyMatrix4(N).distanceTo(foot) < 2e-6, `it slips at ${t}`); }
  const s = tumble('crate', { kind: 'slides', far: 2, towards: 'right' }, bottle, none)!; s.at(s.seconds, M); assert.ok(Math.abs(M.determinant() - 1) < 1e-9 && Math.abs(M.elements[0] - 1) < 1e-9); assert.ok(Math.hypot(M.elements[12], M.elements[14]) > 1.99); for (const kind of TUMBLES) for (const odd of [NaN, 'x', -4, null, [], {}]) { const q = tumble('x', { kind, from: odd, towards: odd, far: odd, speed: odd, after: odd }, ball, none)!; for (const t of [0, 0.5, q.seconds]) assert.ok(q.at(t, M).elements.every(Number.isFinite), `${kind} ${String(odd)}`); }
});

const ROBOT: Spec[] = [{ part: 'case', id: 'body', at: [0, 0.5, 0], size: [0.34, 0.4, 0.22] }, { part: 'case', id: 'head', on: 'body top', size: [0.2, 0.2, 0.2] }, { part: 'lamp', id: 'eye', on: 'head front', at: [0.4, 0.1], size: 0.03, mirror: true }, { part: 'case', id: 'arm', at: [0.23, 0.62, 0], size: [0.07, 0.24, 0.07], mirror: true }, { part: 'case', id: 'left-forearm', at: [0.23, 0.4, 0], size: [0.06, 0.22, 0.06] }, { part: 'case', id: 'right-forearm', at: [-0.23, 0.4, 0], size: [0.06, 0.22, 0.06] },
  { part: 'case', id: 'left-leg', at: [0.09, 0.06, 0], size: [0.09, 0.44, 0.09] }, { part: 'case', id: 'right-leg', at: [-0.09, 0.06, 0], size: [0.09, 0.44, 0.09] }, { part: 'case', id: 'left-foot', at: [0.09, 0, 0.03], size: [0.1, 0.06, 0.2] }, { part: 'case', id: 'right-foot', at: [-0.09, 0, 0.03], size: [0.1, 0.06, 0.2] }];
const TWO = { armature: 'movement', version: 1, name: 'wave', what: '', body: 'two', seconds: 1, loops: true, moments: 1, read: { moments: 1, off: 0, dropped: 0, by: 'test' } } as unknown as Movement;

test('a figure put together from parts is laid apart by what they are of a body, each about the place where it hangs', () => {
  let b!: Built; const said = noted(() => { b = make('robot', { parts: ROBOT, move: { like: 'wave', movement: TWO } }); }), P = Object.fromEntries([...b.pivots].map(([k, v]) => [k, v.toArray().map(x => +x.toFixed(2))])); assert.ok(!said.some(t => /takes the movement when/.test(t)), said.join(' | '));
  assert.deepEqual([...b.pivots.keys()].sort(), ['chest', 'foot-left', 'foot-right', 'fore-left', 'fore-right', 'head', 'thigh-left', 'thigh-right', 'upper-left', 'upper-right']); assert.ok([...b.pivots.keys()].every(k => ORDER.includes(k)));
  assert.ok(P['upper-left'][0] > 0.18 && P['upper-right'][0] < -0.18, 'its left is at +x'); assert.ok(P['upper-left'][1] > 0.78 && P['upper-left'][1] < 0.87, `an arm hangs by its upper end: ${P['upper-left'][1]}`); assert.ok(P['fore-left'][1] > 0.56 && P['fore-left'][1] < 0.63); assert.ok(P['thigh-left'][1] > 0.42 && P['thigh-left'][1] < 0.51); assert.ok(P.head[1] > 0.88 && P.head[1] < 0.95); assert.ok(P['foot-left'][1] < 0.12);
  // Nothing of it is lost, and what is on the head goes with the head.
  const count = (x: Built): number => x.made.reduce((n, g) => n + g.geometry.index!.count, 0), plain = make('robot', { parts: ROBOT }); assert.equal(count(b), count(plain)); assert.ok(b.made.filter(g => g.group === 'head').length > 1, 'the eyes are the head’s'); assert.ok(b.made.every(g => g.group));
});

test('its arms go where the arms in the film went, and its feet stay on the ground', () => {
  // Somebody who lifts the left arm from hanging to straight ahead, over and over.
  const M = 16, hang = [0, -1, 0], ways: Record<string, number[]> = {}; for (const [k, v] of Object.entries({ trunk: [0, 1, 0], 'chest-left': [1, 0, 0], 'pelvis-left': [1, 0, 0], 'head-up': [0, 1, 0], 'head-front': [0, 0, 1], 'upper-right': hang, 'fore-right': hang, 'thigh-right': hang, 'shin-right': hang, 'foot-right': [0, -0.39, 0.92], 'thigh-left': hang, 'shin-left': hang, 'foot-left': [0, -0.39, 0.92] })) ways[k] = Array.from({ length: M }, () => v).flat();
  for (const k of ['upper-left', 'fore-left']) ways[k] = Array.from({ length: M }, (_, i) => { const a = ((1 - Math.cos((2 * Math.PI * i) / M)) / 2) * (Math.PI / 2); return [0, -Math.cos(a), Math.sin(a)]; }).flat(); const m = { ...TWO, moments: M, ways, hips: Array.from({ length: M }, () => [0, 0.53, 0]).flat(), lift: Array(M).fill(0), stands: { right: [[0, 1]], left: [[0, 1]] }, height: 1.7 } as unknown as Movement;
  const b = make('robot', { parts: ROBOT, move: { like: 'wave', movement: m } }), root = new THREE.Group(), groups: Record<string, THREE.Group> = {}; for (const [k, p] of b.pivots) { const g = (groups[k] = new THREE.Group()); g.position.copy(p); root.add(g); } for (const q of b.made) groups[q.group].add(new THREE.Mesh(q.geometry)); root.updateMatrixWorld(true);
  const d = driven(m, groups, {}, t => assert.fail(t)), box = (k: string): THREE.Box3 => { root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(groups[k]); }; d.put(0); const low = box('fore-left'); d.put(d.seconds / 2); const up = box('fore-left'); assert.ok(low.max.z < 0.1 && low.min.y < 0.45, 'it hangs at first'); assert.ok(up.max.z > 0.3, `and reaches ahead: ${up.max.z.toFixed(2)}`); assert.ok(up.min.y > 0.6, `as high as its shoulder: ${up.min.y.toFixed(2)}`);
  for (const t of [0, 0.2, 0.5, 0.8]) { d.put(d.seconds * t); assert.ok(Math.abs(box('foot-left').min.y) < 0.012 && Math.abs(box('foot-right').min.y) < 0.012, `its feet at ${t}`); } const other = box('upper-right'); assert.ok(other.max.z < 0.1, 'the other arm hangs all the time');
});

test('one whose parts say nothing of a body stays as it is, and is told how to call them; four legs are told apart by where they stand', () => {
  let b!: Built; const said = noted(() => { b = make('lamp', { parts: [{ part: 'case', id: 'foot', size: [0.2, 0.03, 0.2] }, { part: 'tube', id: 'post', path: [[0, 0, 0], [0, 0.4, 0]], thick: 0.02 }], move: { like: 'wave', movement: TWO } }); }); assert.equal(b.pivots.size, 0); assert.ok(said.some(t => /its parts are called by what they are of a body/.test(t)), said.join(' | '));
  const dog = make('toy', { parts: [{ part: 'case', id: 'body', at: [0, 0.3, 0], size: [0.2, 0.2, 0.6] }, { part: 'case', id: 'head', at: [0, 0.45, 0.35], size: [0.16, 0.16, 0.16] }, ...[[0.08, 0.24], [-0.08, 0.24], [0.08, -0.24], [-0.08, -0.24]].map(([x, z], i) => ({ part: 'case', id: `leg-${i + 1}`, at: [x, 0, z], size: [0.05, 0.31, 0.05] }))], move: { like: 'run', movement: { ...TWO, body: 'four' } } }); assert.deepEqual([...dog.pivots.keys()].sort(), ['chest', 'fore-upper-left', 'fore-upper-right', 'head', 'hind-upper-left', 'hind-upper-right']);
});
