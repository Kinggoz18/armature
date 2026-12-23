// The calls that describe made things, asked in Node without a browser: whatever they are told they make something, in one piece, on its feet.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { aircraft, boat, thing, vehicle, type Built } from '../src/page/things/index.ts';
import type { Lent, Spec } from '../src/page/things/job.ts';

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

test('every line of the book of vehicles, boats and what flies is made as it is printed, with nothing to put right, on its feet and within its cost', () => {
  const page = readFileSync(new URL('../docs-book-vehicles.txt', import.meta.url), 'utf8').split('\n'), lines = page.map(l => /^ {2}(.+?) \((.+?)\): (.+)$/.exec(l)).filter((m): m is RegExpExecArray => !!m), names = lines.map(m => m[1]); assert.ok(lines.length > 40, `there are ${lines.length} of them`); assert.equal(new Set(names).size, names.length, 'no two have one name'); assert.deepEqual(page.filter(l => l.startsWith('  ') && !names.some(n => l.startsWith(`  ${n} (`))), [], 'every line reads as one');
  for (const [, name, , code] of lines) {
    const made: [string, string, Spec][] = [], keep = (what: string) => (id: string, s: Spec): object => { made.push([what, id, s]); return {}; }; new Function('vehicle', 'boat', 'aircraft', 'thing', code)(keep('vehicle'), keep('boat'), keep('aircraft'), keep('thing')); assert.ok(made.length, `${name}: it makes something`); assert.ok(code.length <= 640, `${name} is ${code.length} characters long`);
    for (const [what, id, s] of made) { let b!: Built; const said = noted(() => { b = CALLS[what](id, s); }); assert.deepEqual(said, [], `${name} has something to put right`); sound(b, name); const n = b.made.reduce((k, g) => k + (g.geometry.index?.count ?? g.geometry.getAttribute('position').count) / 3, 0), low = extent(b).min.y; assert.ok(n > 1500 && n < 150000, `${name}: ${Math.round(n)} triangles`); if (what === 'vehicle' || (what === 'thing' && !s.air)) assert.ok(Math.abs(low) < 0.03, `${name} stands on the ground: ${low}`); }
  }
});
