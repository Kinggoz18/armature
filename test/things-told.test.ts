// The calls that describe made things, asked in Node without a browser: whatever they are told they make something, in one piece, on its feet.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { aircraft, boat, crankAt, thing, vehicle, type Built } from '../src/page/things/index.ts';
import type { Lent, Spec } from '../src/page/things/job.ts';
import { vehicleGoes } from '../src/page/going.ts';

// Letters and labels are drawn on a canvas, of which there is none here: one that takes everything and shows nothing does for shapes.
const brush = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s: string) => ({ width: String(s).length * 10 }) : k === 'getImageData' || k === 'createImageData' ? (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h }) : /^create/.test(String(k)) ? () => ({ addColorStop() { /* a shade */ } }) : typeof k === 'string' && /^(fillStyle|strokeStyle|font|lineWidth|globalAlpha|text|lineCap|lineJoin|filter|shadow)/.test(k) ? '' : () => undefined), set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => brush }), createElementNS: () => ({ style: {}, addEventListener() { /* no picture comes */ }, removeEventListener() { /* nor goes */ } }) };
const kit = { seed: 1, form: (m: { size?: number[] }) => new THREE.BoxGeometry(...((m?.size ?? [0.1, 0.1, 0.1]) as [number, number, number])) } as unknown as Lent;
const CALLS: Record<string, (id: string, s: Spec) => Built> = { thing: (id, s) => thing(id, s as never, kit), vehicle: (id, s) => vehicle(id, s as never, kit), boat: (id, s) => boat(id, s as never, kit, true), aircraft: (id, s) => aircraft(id, s as never, kit) };
const noted = (f: () => void): string[] => { const l: string[] = []; onMend(t => l.push(t)); try { f(); } finally { onMend(null); } return l; };
/** What a call says it has, once it is asked for something it has not. */
const members = (l: string[]): string[] => { const m = l.map(x => /\(it has ([^)]*)\)/.exec(x)?.[1]).filter((x): x is string => !!x); return m.length ? m[m.length - 1].split(', ') : []; };
const extent = (b: Built): THREE.Box3 => { const all = new THREE.Box3(), one = new THREE.Box3(); for (const g of b.made) { g.geometry.computeBoundingBox(); one.copy(g.geometry.boundingBox!); const o = g.group ? b.pivots.get(g.group) : undefined; if (o) one.translate(o); all.union(one.applyMatrix4(b.m)); } return all; };
const sound = (b: Built, what: string): void => { let n = 0, odd = 0; for (const g of b.made) { const P = g.geometry.getAttribute('position').array; n += P.length; for (let i = 0; i < P.length; i += 7) if (!Number.isFinite(P[i])) odd++; } assert.equal(odd, 0, `${what}: places that are no numbers`); assert.ok(n > 0, `${what}: nothing was made`); assert.ok(b.m.elements.every(Number.isFinite), `${what}: it stands nowhere`); };
const NONSENSE: unknown[] = ['banana', -3, 0, 1e7, NaN, [], {}, null, true, false, [[]], ['a', 'b'], [1, 2, 3, 4, 5, 6, 7], { at: 'x', size: null }, [null, undefined], '', [{ at: {} }], Infinity, [{}, {}], 0.3];

for (const [name, call] of Object.entries(CALLS)) test(`${name}() makes something of whatever it is told, for every member it has`, () => {
  const base: Spec = name === 'thing' ? { parts: [{ part: 'case', id: 'box' }] } : name === 'vehicle' ? { kind: 'cart' } : {}, all = members(noted(() => call('x', { ...base, zzz: 1 }))); assert.ok(all.length > 5, `${name} says what it has: ${all.join(', ')}`);
  for (const x of ['red', 7, null, [], undefined, true]) sound(call('x', x as never), `${name}(${JSON.stringify(x)})`);
  // Every member told nonsense at once, each another kind of it, and so round until each has had them all but a few.
  for (let r = 0; r < NONSENSE.length; r += name === 'vehicle' ? 3 : 2) { const s: Spec = { ...base }; all.forEach((k, i) => { if (k !== 'kind' && k !== 'parts') s[k] = NONSENSE[(i * 7 + r) % NONSENSE.length]; }); sound(call('x', s), `${name}, round ${r}`); }
});

test('every kind of part makes something of whatever it is told, or is left out by itself', async () => {
  const { PARTS } = await import('../src/page/things/thing.ts'), host = { part: 'case', id: 'host', size: [0.4, 0.3, 0.2] };
  for (const [n, part] of PARTS.entries()) { const all = members(noted(() => CALLS.thing('x', { parts: [host, { part, on: 'host front', zzzz: 1 }] }))); for (let r = 0; r < 3; r++) { const p: Spec = { part, on: 'host front' }; all.forEach((k, i) => { if (k !== 'id') p[k] = NONSENSE[(i * 7 + r * 5 + n) % NONSENSE.length]; }); sound(CALLS.thing('x', { parts: [host, p] }), `${part}, round ${r}`); } }
});

test('a thing is one thing: what touches nothing goes to the rest, what stands by itself stays', () => {
  const box = (id: string, at: number[], s = 0.1): Spec => ({ part: 'case', id, at, size: [s, s, s] }), of = (parts: Spec[]): { b: THREE.Vector3; said: string } => { let b!: Built; const said = noted(() => { b = CALLS.thing('x', { parts }); }).join(' | '); return { b: extent(b).getSize(new THREE.Vector3()), said }; };
  const air = of([box('a', [0, 0, 0]), box('b', [0, 0.35, 0])]); assert.ok(air.b.y < 0.21 && air.b.y > 0.19, `the one that hung in the air stands on the other: ${air.b.y}`); assert.match(air.said, /"b" touched nothing, 0\.25\d* m from the rest/);
  const pair = of([box('a', [0, 0, 0]), box('b', [0.5, 0, 0])]); assert.ok(pair.b.x > 0.59 && !pair.said, `two that stand beside each other stay there: ${pair.b.x} ${pair.said}`);
  const ash = of([{ part: 'case', id: 'furnace', size: [1, 1.4, 0.8] }, { part: 'case', id: 'ash-box', at: [0, -1.1, 0], size: [0.4, 0.3, 0.4] }]); assert.ok(Math.abs(ash.b.y - 1.4) < 0.02 && ash.b.z > 0.82, `the box under the furnace is in its foot, and looks out in front: ${ash.b.toArray()}`);
});

test('what stands on nought is what the rest comes down to, however slight it is: the pole of a parasol, the wheels of a pram, the foot of a globe', () => {
  const made = (id: string, parts: Spec[]): Built => { let b!: Built; noted(() => { b = CALLS.thing(id, { parts }); }); sound(b, id); return b; }, y = (b: Built, id: string): number => b.places[id][1];
  const parasol = made('parasol', [{ part: 'turned', id: 'pole', width: 0.04, height: 1.6 }, { part: 'turned', id: 'canopy', at: [0, 1.64, 0], width: 2, height: 0.3, profile: [[1, 0], [0.05, 1]] }]); assert.ok(extent(parasol).max.y > 1.85 && extent(parasol).max.y < 1.96, `the parasol is ${extent(parasol).max.y} high`); assert.ok(y(parasol, 'canopy') > 1.6);
  const pram = made('pram', [...[-0.26, 0.26].flatMap(x => [-0.15, 0.15].map((z, i) => ({ part: 'turned', id: `wheel-${x > 0 ? 'r' : 'f'}${i}`, at: [x, 0, z], lie: 'front', width: 0.3, height: 0.03 }))), { part: 'frame', id: 'chassis', bars: [[[-0.26, 0.15, -0.15], [-0.26, 0.15, 0.15]], [[0.26, 0.15, -0.15], [0.26, 0.15, 0.15]], [[-0.26, 0.15, 0], [0.26, 0.15, 0]]], thick: 0.02 }, { part: 'case', id: 'body', at: [0, 0.36, 0], size: [0.7, 0.3, 0.36] }]); assert.ok(y(pram, 'body') > 0.3 && extent(pram).max.y > 0.42, `the body of the pram is over its wheels: ${y(pram, 'body')}`);
  const globe = made('globe', [{ part: 'turned', id: 'foot', width: 0.16, height: 0.18 }, { part: 'ball', id: 'earth', at: [0, 0.2, 0], width: 0.3 }]); assert.ok(extent(globe).max.y > 0.45 && extent(globe).max.y < 0.5, `the globe is ${extent(globe).max.y} high`);
  const swing = made('car', [{ part: 'case', id: 'body', size: [0.7, 1, 1.2] }, { part: 'tube', id: 'chain', path: [[0, 1.5, 0], [0, 2.4, 0]], thick: 0.02 }]); assert.ok(extent(swing).max.y > 1.8, 'a chain comes to what it holds, and not to the floor');
});

test('nought is the ground: an arm that goes down out of a standing trunk goes up, and the trunk stays on its foot', () => {
  let b!: Built; const said = noted(() => { b = CALLS.thing('saguaro', { parts: [{ part: 'vessel', id: 'trunk', width: 0.6, height: 4 }, { part: 'cast', id: 'arm', on: 'trunk right', at: [0, -0.2], path: [[0, 0, 0], [0.5, -0.4, 0], [0.8, -1, 0], [0.8, -3.2, 0]], thick: 0.3 }] }); }).join(' | '), e = extent(b); assert.ok(e.min.y > -0.02 && e.max.y > 4.2, `from the ground up: ${e.min.y} to ${e.max.y}`); assert.match(said, /it goes up instead/);
  const pole = extent(CALLS.thing('sign', { parts: [{ part: 'tube', id: 'post', path: [[0, -0.6, 0], [0, 2, 0]], thick: 0.05 }, { part: 'case', id: 'foot', size: [0.6, 0.4, 0.6] }] })); assert.ok(Math.abs(pole.max.y - 2.02) < 0.05, `what is too long ends in the ground: ${pole.max.y}`);
  const legs = extent(CALLS.thing('stool', { parts: [{ part: 'case', id: 'seat', size: [0.4, 0.05, 0.3] }, { part: 'leg', on: 'seat bottom', at: 'corners', size: 0.4 }] })); assert.ok(legs.getSize(new THREE.Vector3()).y > 0.4, `and legs under it still carry it: ${legs.getSize(new THREE.Vector3()).y}`);
});

test('what flies and has no wings is made of what it has when it is asked of aircraft(), as large and in the colours that were said, and that is said', () => {
  for (const [name, more, tall, long] of [['hot-air-balloon', { height: 18 }, 18, 0], ['airship', { length: 90, flying: 30 }, 0, 90], ['helicopter', { length: 12 }, 0, 12], ['rocket', { height: 25 }, 25, 0], ['paraglider', { flying: 20 }, 8, 0], ['kite', { at: [0, 3, 0] }, 1.9, 0]] as [string, Spec, number, number][]) {
    let b!: Built; const said = noted(() => { b = CALLS.aircraft(name, { ...more, paint: '#2244aa', second: '#eeeeee' }); }), box = extent(b), size = { y: box.max.y - box.min.y, z: box.max.z - box.min.z }; sound(b, name); assert.equal(said.length, 1, `${name}: ${said.join(' | ')}`); assert.match(said[0], /told to thing\(\)/); if (tall) assert.ok(Math.abs(size.y / tall - 1) < 0.06, `${name} is ${size.y} high`); if (long) assert.ok(Math.abs(size.z / long - 1) < 0.2, `${name} is ${size.z} long`); }
  assert.deepEqual(noted(() => CALLS.aircraft('kite-hawk', { kind: 'biplane' })), [], 'what is said to be a biplane is one, whatever it is called');
});

test('a thing is held against its size in life: off alike it is brought to it, off in one direction the part that makes it so is named', () => {
  const parts: Spec[] = [{ part: 'case', id: 'body', size: [0.3, 0.2, 0.15] }, { part: 'antenna', on: 'body top', at: [0.8, 0], long: 0.3 }, { part: 'knob', on: 'body front', size: 0.03 }], make = (real?: unknown): { size: number[]; low: number; said: string[] } => { let b!: Built; const said = noted(() => { b = CALLS.thing('radio', { parts, ...(real === undefined ? {} : { real }) }); }), box = extent(b); sound(b, 'the radio'); return { size: box.getSize(new THREE.Vector3()).toArray(), low: box.min.y, said }; }, like = (a: number[], b: number[], what: string): void => a.forEach((x, i) => assert.ok(Math.abs(x / b[i] - 1) < 0.06, `${what}: ${a.map(q => q.toFixed(3))} and not ${b}`));
  const own = make(); like(make([0.3, 0.5, 0.16]).size, own.size, 'as it was said to be, it is left alone'); assert.deepEqual(make([0.3, 0.5, 0.16]).said, []); assert.deepEqual(make([0.3, 0.16, 0.5]).said, [], 'its depth before its height says the same');
  const small = make([0.15, 0.25, 0.08]); like(small.size, [0.15, 0.25, 0.08], 'written twice too large'); assert.ok(Math.abs(small.low) < 1e-3 && small.said.length === 1, 'and it stands'); const high = make([0.3, 0.2, 0.15]); like(high.size, own.size, 'one part that is too long does not shrink the rest'); assert.match(high.said.join(' '), /0\.2 in life.*"antenna"/);
  for (const odd of ['large', [1, 2], [0, 1, 1], null, {}, [NaN, 1, 1]]) make(odd);
});

test('a bag is sewn, whatever it was written as; a part in the style of none is none; words that belong to another member are taken there', () => {
  let b!: Built; const said = noted(() => { b = CALLS.thing('hiking-backpack', { metal: 'steel', parts: [{ part: 'case', id: 'body', size: [0.35, 0.6, 0.22], corner: 0.08, edge: 0.02, material: 'worn canvas' }, { part: 'case', id: 'front-pocket', on: 'body front', at: [0, -0.3], size: [0.3, 0.2, 0.08], corner: 0.05, material: 'canvas' }, { part: 'handle', style: 'none', on: 'body top' }] }); }), box = extent(b).getSize(new THREE.Vector3());
  assert.equal(said.length, 1, said.join(' | ')); assert.match(said[0], /sewn/); assert.ok(box.x > 0.33 && box.x < 0.45 && box.y > 0.55 && box.y < 0.75); assert.deepEqual(noted(() => CALLS.thing('golf-bag', { parts: [{ part: 'case', id: 'body', size: [0.3, 0.9, 0.3], material: 'leather' }] })), []);
  assert.deepEqual(noted(() => { sound(CALLS.vehicle('van', { kind: 'van', lamps: { style: 'none' }, mirrors: { style: 'none' } }), 'a van without lamps'); CALLS.thing('box', { parts: [{ part: 'case', id: 'box', size: [0.3, 0.2, 0.2] }, { part: 'bell', on: 'box top', metal: 'brass' }, { part: 'strap', style: 'strap', on: 'box front', size: [0.05, 0.2] }, { part: 'text', on: 'box front', text: 'TEA', material: 'brass' }] }); }), []);
});

test('what is named to move is laid apart with all that is on it, and turns where it is joined: a lid at its back edge, a door away from its knob, a pendulum at its upper end', () => {
  const near = (v: { toArray(): number[] } | undefined, to: number[], what: string): void => { assert.ok(v, what); v.toArray().forEach((x, i) => assert.ok(Math.abs(x - to[i]) < 0.02, `${what}: ${v.toArray().map(q => q.toFixed(3))} and not ${to}`)); }, of = (b: Built, g: string): string[] => b.made.filter(m => m.group === g).map(m => m.name);
  const chest: Spec[] = [{ part: 'case', id: 'box', size: [0.8, 0.4, 0.5], open: true, material: 'oak' }, { part: 'case', id: 'lid', on: 'box top', size: [0.82, 0.06, 0.52], material: 'pine' }, { part: 'handle', on: 'lid front', size: 0.12, material: 'brass' }], still = CALLS.thing('chest', { parts: chest }), moving = CALLS.thing('chest', { parts: chest, move: { lid: { open: 60 } } });
  assert.deepEqual(noted(() => CALLS.thing('chest', { parts: chest, move: { lid: { open: 60 } } })), []); near(moving.pivots.get('lid'), [0, 0.4, -0.26], 'the lid'); near(moving.axes.get('lid'), [-1, 0, 0], 'the lid opens upwards'); assert.ok(of(moving, 'lid').some(n => /brass/.test(n)), 'its handle goes with it'); const a = extent(still), b = extent(moving); for (const k of ['min', 'max'] as const) near(b[k], a[k].toArray(), 'and closed it looks as it did');
  const cupboard = CALLS.thing('cupboard', { move: { door: { open: 80 }, 'door-2': { open: 80 } }, parts: [{ part: 'case', id: 'body', size: [0.9, 1.8, 0.4] }, ...[[-0.5, 0.8, ''], [0.5, -0.8, '-2']].flatMap(([x, k, n]) => [{ part: 'case', id: `door${n}`, on: 'body front', at: [x, 0], size: [0.42, 1.2, 0.02] }, { part: 'knob', on: `door${n} front`, at: [k, 0], size: 0.03 }])] });
  near(cupboard.axes.get('door'), [0, -1, 0], 'the left door swings out at its left'); near(cupboard.axes.get('door-2'), [0, 1, 0], 'and the right one at its right'); assert.ok(cupboard.pivots.get('door')!.x < -0.42 && cupboard.pivots.get('door-2')!.x > 0.42);
  const clock = CALLS.thing('clock', { move: { pendulum: { swing: 8 }, hands: 1 }, parts: [{ part: 'case', id: 'body', size: [0.4, 1.9, 0.25] }, { part: 'dial', style: 'clock', on: 'body front', at: [0, 0.8], size: 0.26 }, { part: 'tube', id: 'pendulum-rod', path: [[0, 1.5, 0.14], [0, 0.7, 0.14]], thick: 0.01 }, { part: 'turned', id: 'pendulum-bob', at: [0, 0.62, 0.13], lie: 'front', width: 0.12, height: 0.02 }] });
  near(clock.pivots.get('pendulum'), [0, 1.5, 0.14], 'the pendulum with its bob'); near(clock.axes.get('pendulum'), [0, 0, 1], 'swings across'); for (const h of ['hour-hand', 'minute-hand']) near(clock.axes.get(h), [0, 0, 1], h);
  const scales = CALLS.thing('scales', { move: { beam: { swing: 6 }, crank: 30 }, parts: [{ part: 'turned', id: 'post', width: 0.04, height: 0.4 }, { part: 'case', id: 'beam', on: 'post top', size: [0.4, 0.02, 0.03] }, { part: 'crank', on: 'post front', size: 0.1 }, { part: 'knob', on: 'crank front', size: 0.02, material: 'ivory' }] });
  near(scales.axes.get('beam'), [0, 0, 1], 'a beam rocks over its post'); near(scales.pivots.get('beam'), [0, 0.4, 0], 'on the post'); assert.ok(of(scales, 'crank').some(n => /ivory/.test(n)), 'a knob on a crank goes round with it');
  // The rods of an engine: a pin that has gone round once is where it was, and the crosshead runs to and fro by twice the crank.
  const engine = CALLS.vehicle('engine', { kind: 'steam engine' }), rod = engine.cranks.get('rods-left')!, cross = engine.cranks.get('crosshead-left')!; assert.ok(rod && cross && engine.cranks.get('rod-right')); const round = crankAt(rod, Math.PI * 2), z = Array.from({ length: 73 }, (_, i) => crankAt(cross, (i / 72) * Math.PI * 2)); assert.ok(Math.abs(round.y) < 1e-9 && Math.abs(round.z) < 1e-9 && z.every(q => q.y === 0)); assert.ok(Math.abs(Math.max(...z.map(q => q.z)) - Math.min(...z.map(q => q.z)) - 2 * rod.r) < 0.12 * rod.r);
});

test('the rods of an engine stay on the pins of its wheels all the way, wherever it stands and whichever way it looks', () => {
  for (const turn of [0, 35, -120]) {
    const b = CALLS.vehicle('engine', { kind: 'steam engine', at: [3, 0, -2], facing: turn }), T = new THREE.Quaternion().setFromRotationMatrix(b.m), root = new THREE.Group(), moves: Record<string, THREE.Group> = {}; for (const [k, p] of b.pivots) { const g = (moves[k] = new THREE.Group()); g.position.copy(p).applyMatrix4(b.m); g.quaternion.copy(T).multiply(b.axles.get(k) ?? new THREE.Quaternion()); if (b.cranks.has(k)) g.userData.armatureCrank = b.cranks.get(k); root.add(g); } root.updateMatrixWorld(true);
    const goes = vehicleGoes('engine', { kind: 'drive', along: [[3, -2], [3 + 40 * Math.sin((turn * Math.PI) / 180), -2 + 40 * Math.cos((turn * Math.PI) / 180)]] } as never, { long: 9, wide: 2.5, tall: 3.7, rest: b.m.clone(), moves, word: 'steam engine', rails: true }), wheel = moves['wheel-2-left'], rod = moves['rods-left'], pin = rod.position.clone().sub(wheel.position).applyQuaternion(wheel.quaternion.clone().invert()), cross = moves['crosshead-left'], drive = moves['rod-left'], end = cross.position.clone().sub(drive.position).applyQuaternion(drive.quaternion.clone().invert()); let far = 0;
    for (let i = 0; i <= 60; i++) { goes.parts((goes.seconds * i) / 60); const at = pin.clone().applyQuaternion(wheel.quaternion).add(wheel.position); far = Math.max(far, at.distanceTo(rod.position)); assert.ok(at.distanceTo(rod.position) < 0.012, `looking ${turn}, the rods are ${at.distanceTo(rod.position)} m off their pin`); assert.ok(end.clone().applyQuaternion(drive.quaternion).add(drive.position).distanceTo(cross.position) < 0.012, 'the rod to the crosshead ends at the crosshead'); } assert.ok(Math.abs(pin.length()) > 0.2, 'and the pin goes round');
  }
});

test('every line of the book of vehicles, boats and what flies is made as it is printed, with nothing to put right, on its feet and within its cost', () => {
  const page = readFileSync(new URL('../docs-book-vehicles.txt', import.meta.url), 'utf8').split('\n'), lines = page.map(l => /^ {2}(.+?) \((.+?)\): (.+)$/.exec(l)).filter((m): m is RegExpExecArray => !!m), names = lines.map(m => m[1]); assert.ok(lines.length > 40, `there are ${lines.length} of them`); assert.equal(new Set(names).size, names.length, 'no two have one name'); assert.deepEqual(page.filter(l => l.startsWith('  ') && !names.some(n => l.startsWith(`  ${n} (`))), [], 'every line reads as one');
  for (const [, name, , code] of lines) {
    const made: [string, string, Spec][] = [], keep = (what: string) => (id: string, s: Spec): object => { made.push([what, id, s]); return {}; }; new Function('vehicle', 'boat', 'aircraft', 'thing', code)(keep('vehicle'), keep('boat'), keep('aircraft'), keep('thing')); assert.ok(made.length, `${name}: it makes something`); assert.ok(code.length <= 640, `${name} is ${code.length} characters long`);
    for (const [what, id, s] of made) { let b!: Built; const said = noted(() => { b = CALLS[what](id, s); }); assert.deepEqual(said, [], `${name} has something to put right`); sound(b, name); const n = b.made.reduce((k, g) => k + (g.geometry.index?.count ?? g.geometry.getAttribute('position').count) / 3, 0), low = extent(b).min.y; assert.ok(n > 1500 && n < 150000, `${name}: ${Math.round(n)} triangles`); if (what === 'vehicle' || (what === 'thing' && !s.air)) assert.ok(Math.abs(low) < 0.03, `${name} stands on the ground: ${low}`); }
  }
});
