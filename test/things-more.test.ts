// More of what made things can be told: patterns, lattice and the crane built of it, clothes on a hanger, a panel of instruments, a seat that swings with
// its ropes, and the places where something comes out. Asked in Node, without a browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { askedOf } from '../src/page/things/moving.ts';
import { PATTERNS, tile } from '../src/page/things/pattern.ts';
import { stuffs } from '../src/page/things/stuff.ts';
import { asSaid, boat, letIn, thing, toldOf, vehicle, type Built } from '../src/page/things/index.ts';
import type { Lent, Spec } from '../src/page/things/job.ts';

// Letters are drawn on a canvas, of which there is none here: one that takes everything and shows nothing does for shapes.
const brush = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s: string) => ({ width: String(s).length * 10 }) : k === 'getImageData' || k === 'createImageData' ? (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h }) : /^create/.test(String(k)) ? () => ({ addColorStop() { /* a shade */ } }) : typeof k === 'string' && /^(fillStyle|strokeStyle|font|lineWidth|globalAlpha|text|lineCap|lineJoin|filter|shadow)/.test(k) ? '' : () => undefined), set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => brush }), createElementNS: () => ({ style: {}, addEventListener() { /* no picture comes */ }, removeEventListener() { /* nor goes */ } }) };
const kit = { seed: 1, form: (m: { size?: number[] }) => new THREE.BoxGeometry(...((m?.size ?? [0.1, 0.1, 0.1]) as [number, number, number])) } as unknown as Lent;
const extent = (b: Built): THREE.Box3 => { const all = new THREE.Box3(), one = new THREE.Box3(); for (const g of b.made) { g.geometry.computeBoundingBox(); one.copy(g.geometry.boundingBox!); const o = g.group ? b.pivots.get(g.group) : undefined; if (o) one.translate(o); all.union(one.applyMatrix4(b.m)); } return all; };
const noted = <T>(f: () => T): { it: T; l: string[] } => { const l: string[] = []; onMend(t => l.push(t)); try { return { it: f(), l }; } finally { onMend(null); } };
const make = (parts: Spec[], more: Spec = {}, id = 'x'): { it: Built; l: string[] } => noted(() => thing(id, { parts, ...more } as never, kit)), clean = (r: { l: string[] }): string[] => r.l.filter(s => !/has no size|is taken as/.test(s)), triangles = (b: Built): number => b.made.reduce((a, g) => a + (g.geometry.index?.count ?? 0) / 3, 0), at = (b: Built, k: string): THREE.Vector3 => { assert.ok(b.places[k], `no place "${k}" (there are ${Object.keys(b.places).join(', ')})`); return new THREE.Vector3(...b.places[k]); };

test('stripes, checks and dots go on any part, by a member of it or in the words for its stuff, and their colours are those that were said', () => {
  for (const kind of PATTERNS) { const t = tile({ kind, colors: ['#ffffff', '#b01010', '#1030a0'] }), d = t.image.data as Uint8Array, seen = new Set<string>(); for (let i = 0; i < d.length; i += 4) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); assert.ok(seen.size > 1, `${kind} is of one colour`); }
  const maps = (b: Built): (THREE.Texture | null)[] => b.made.map(g => (g.material as THREE.MeshPhysicalMaterial).map ?? null).filter(Boolean);
  for (const [what, p] of Object.entries({ 'stripes alone': { part: 'case', size: [0.4, 0.3, 0.2], stripes: ['#b85a3a', '#e8d9c3'] }, 'a pattern by its name': { part: 'case', size: [0.4, 0.3, 0.2], pattern: 'checks', color: 'navy' }, 'all of it': { part: 'cast', path: [[0, 0, 0], [0, 0.4, 0], [0.2, 0.6, 0]], thick: 0.06, pattern: { kind: 'zigzag', colors: ['teal', 'cream'], width: 0.03, angle: 20 } }, 'in words': { part: 'case', size: [0.4, 0.3, 0.2], material: 'red and white striped cotton' }, 'on a pot': { part: 'vessel', width: 0.1, height: 0.1, dots: 'white', color: 'red' }, 'on a ball': { part: 'ball', width: 0.2, checks: ['black', 'white'] } } as Record<string, Spec>)) { const r = make([p]); assert.equal(maps(r.it).length, 1, `${what}: no pattern on it`); assert.deepEqual(clean(r), [], what); const g = r.it.made.find(x => (x.material as THREE.MeshPhysicalMaterial).map)!.geometry.getAttribute('uv'), u = Array.from({ length: g.count }, (_, i) => g.getX(i)); assert.ok(Math.max(...u) - Math.min(...u) > 0.9, `${what}: it is not laid out over it`); }
  const s = stuffs('x', 'dark green and cream striped canvas', 'steel', 1); assert.equal(s.name, 'canvas'); assert.equal(s.pattern?.colors.length, 2); assert.equal(stuffs('x', { material: 'steel', stripes: ['red', 'white'] }, 'steel', 1).name, 'paint', 'on metal it is painted'); assert.equal(stuffs('x', 'linen', 'steel', 1).pattern, undefined); assert.equal(stuffs('x', 'walnut', 'steel', 1).pattern, undefined);
  assert.equal(stuffs('x', 'red and white striped cotton', 'steel', 1).key, stuffs('x', 'red and white striped cotton', 'steel', 1).key, 'the same pattern is one stuff');
});

test('a lattice stands as high and as wide as it is told, along any way, and a tower crane is made of it, with a hook to hang something from', () => {
  const r = make([{ part: 'lattice', id: 'mast', height: 24, width: [2, 0.5], material: 'steel' }]), s = extent(r.it).getSize(new THREE.Vector3()); assert.deepEqual(clean(r), []); assert.ok(Math.abs(s.y - 24) < 0.4 && Math.abs(s.x - 2) < 0.3, `${s.toArray()}`); const way = extent(make([{ part: 'truss', id: 'span', path: [[-5, 3, 0], [5, 3, 0]], width: 0.8 }]).it).getSize(new THREE.Vector3()); assert.ok(way.x > 9.9 && way.y < 1.2, `${way.toArray()}`);
  for (const [raise, id] of [[0, 'tower-crane'], [40, 'site-crane']] as [number, string][]) { const c = noted(() => vehicle(id, { ...(raise ? { kind: 'tower crane' } : {}), height: 42, arm: { boom: 30, raise, tool: 'hook', drop: 14 }, paint: 'yellow' } as never, kit)), b = extent(c.it), hook = at(c.it, 'hook'); assert.deepEqual(clean(c), [], id); assert.ok(b.max.y > 42 && b.max.y < 80 && b.min.y > -0.05, `${id} reaches from ${b.min.y} to ${b.max.y}`); assert.ok(triangles(c.it) < 90000, `${triangles(c.it)} triangles`); assert.ok(Math.hypot(hook.x, hook.z) > 12 && hook.y > 15 && hook.y < b.max.y - 10, `its hook hangs at ${hook.toArray()}`); }
  assert.ok(noted(() => vehicle('truck-crane', { kind: 'crane', height: 3.6 } as never, kit)).it.made.length > 0, 'a crane on wheels is still one');
});

test('clothes hang as large as they are in life, by their cut alone', () => {
  for (const [cut, h, w] of [['shirt', 0.74, 0.7], ['kimono', 1.36, 1.35], ['jeans', 1.02, 0.45], ['skirt', 0.6, 0.8], ['coat', 1.12, 0.85]] as [string, number, number][]) { const r = make([{ part: 'garment', cut, material: 'cotton', color: '#2f5fa0' }]), s = extent(r.it).getSize(new THREE.Vector3()); assert.deepEqual(clean(r), [], cut); assert.ok(Math.abs(s.y - h) < 0.12 * h && Math.abs(s.x - w) < 0.35 * w, `a ${cut} of ${s.toArray().map(x => x.toFixed(2))}`); assert.ok(triangles(r.it) < 40000, `${cut}: ${triangles(r.it)} triangles`); }
  const hung = make([{ part: 'garment', cut: 'shirt', hanger: true }]); assert.ok(at(hung.it, 'hook').y > extent(hung.it).max.y - 0.12);
});

test('a panel holds the rows it was told, and is no plain board', () => {
  const desk = { part: 'case', id: 'desk', size: [1.2, 0.5, 0.2] }, plain = triangles(make([desk]).it), r = make([desk, { part: 'controls', on: 'desk front', rows: ['lamps 12', 'dials 5', 'switches 14', 'screens 2'], lit: true }]), again = make([desk, { part: 'panel', on: 'desk front', rows: [{ of: 'gauges', count: 4 }, 'buttons'] }]); assert.deepEqual(clean(r), []); assert.deepEqual(clean(again), []); assert.ok(triangles(r.it) > plain + 3000 && triangles(r.it) < 60000, `${triangles(r.it)} triangles`); assert.ok(triangles(again.it) > plain + 1000);
});

test('a seat that swings takes its ropes along and turns about the line they hang from; one rope lets it go to and fro', () => {
  const SET: Spec[] = [{ part: 'frame', id: 'stand', bars: [[[-1, 0, 0.6], [-1, 2.3, 0]], [[1, 0, 0.6], [1, 2.3, 0]], [[-1, 0, -0.6], [-1, 2.3, 0]], [[1, 0, -0.6], [1, 2.3, 0]], [[-1.1, 2.3, 0], [1.1, 2.3, 0]]], thick: 0.08 }, { part: 'case', id: 'seat', at: [0, 0.48, 0], size: [0.5, 0.035, 0.2] }, { part: 'tube', id: 'rope', path: [[0.215, 0.5, 0], [0.215, 2.28, 0]], thick: 0.016, material: 'rope', mirror: true }];
  for (const move of [{ seat: { swing: 22, every: 2.8, with: 'rope' } }, { seat: { swing: 22 } }] as Spec[]) { const { it } = make(SET, { move }), g = it.made.filter(x => x.group === 'seat'), pivot = it.pivots.get('seat')!, axis = it.axes.get('seat')!; assert.ok(g.length >= 2, `seat and ropes go as one: ${it.made.map(x => `${x.group}/${x.name}`).join(', ')}`); assert.ok(pivot.y > 2.2 && Math.abs(pivot.x) < 0.02, `it hangs from ${pivot.toArray()}`); assert.ok(Math.abs(axis.x) > 0.99, `it turns about ${axis.toArray()}`); assert.ok(at(it, 'rope-left').x > 0.15 && at(it, 'rope-right').x < -0.15 && Math.abs(at(it, 'rope-left').y - 0.93) < 0.1, `it is held at ${at(it, 'rope-left').toArray()}`); }
  const tyre = make([{ part: 'case', id: 'bough', at: [0, 2.6, 0], size: [2, 0.12, 0.12] }, { part: 'tube', id: 'tyre', path: [[0.3, 0.6, 0], [0, 0.9, 0], [-0.3, 0.6, 0], [0, 0.3, 0]], closed: true, smooth: true, thick: 0.14 }, { part: 'tube', id: 'chain', path: [[0, 0.95, 0], [0, 2.6, 0]], thick: 0.02 }], { air: true, move: { tyre: { swing: 15, with: 'chain' } } }).it; assert.ok(Math.abs(tyre.axes.get('tyre')!.z) > 0.99 && tyre.pivots.get('tyre')!.y > 2.5);
  assert.deepEqual([...askedOf({ pendulum: { swing: 8 } }, ['case', 'pendulum', 'line']).keys()], ['pendulum'], 'a pendulum swings alone, as before'); assert.deepEqual([...askedOf({ seat: { swing: 8, with: false } }, ['seat', 'rope']).keys()], ['seat']);
});

test('what comes out of it comes out where it is open: the tip of its spout, and its mouth', () => {
  const pot = make([{ part: 'vessel', id: 'pot', width: 0.16, height: 0.13 }, { part: 'spout', on: 'pot right' }]).it, tip = at(pot, 'spout-tip'), rim = at(pot, 'mouth'), box = extent(pot); assert.ok(tip.y > at(pot, 'spout').y && Math.max(Math.abs(tip.x), Math.abs(tip.z)) > 0.1, `${tip.toArray()}`); assert.ok(box.clone().expandByScalar(0.012).containsPoint(tip), 'the tip is on it'); assert.ok(Math.abs(rim.y - 0.13) < 0.01 && Math.hypot(rim.x, rim.z) < 0.01, `${rim.toArray()}`);
  const hose = make([{ part: 'tube', id: 'hose', path: [[0, 0.05, 0], [0.5, 0.05, 0.2], [0.9, 0.3, 0.2]], thick: 0.04, smooth: true }]).it; assert.ok(at(hose, 'spout-tip').distanceTo(new THREE.Vector3(0.9, 0.3, 0.2)) < 0.06, `${at(hose, 'spout-tip').toArray()}`); const solid = make([{ part: 'vessel', solid: true, width: 0.1, height: 0.2 }]).it; assert.equal(solid.places.mouth, undefined, 'what is solid has no mouth');
});

test('a place in the world that slipped into a part is counted from the thing again', () => {
  const parts: Spec[] = [{ part: 'case', id: 'beam', size: [2, 0.4, 0.3] }, { part: 'chain', id: 'sling', from: [0.5, 0.4, 0], to: [18, 37.4, -5] }], r = make(parts, { real: [2, 1.4, 0.3], at: [18, 36.5, -5] }), s = extent(r.it).getSize(new THREE.Vector3()); assert.ok(r.l.some(x => /a place in the world/.test(x)), r.l.join('; ')); assert.ok(s.y < 2 && s.x < 2.6, `${s.toArray()}`); const own = make([{ part: 'case', id: 'box', at: [0.5, 0, 0.2], size: [0.4, 0.3, 0.2] }], { at: [3, 0, 1] }); assert.ok(!own.l.some(x => /in the world/.test(x)));
});

test('what is as wide as a hoop fills it, what fills a box is its lining, and a cone comes to a point', () => {
  const lens = make([{ part: 'ring', id: 'rim', width: 0.06, thick: 0.004 }, { part: 'ball', id: 'lens', on: 'rim front', width: 0.056, material: 'glass' }]), s = extent(lens.it).getSize(new THREE.Vector3()); assert.ok(Math.min(s.x, s.y, s.z) < 0.015, `a lens lies in its rim: ${s.toArray()}`); assert.ok(lens.l.some(x => /it fills it/.test(x)));
  const lined = make([{ part: 'case', id: 'box', size: [0.68, 0.15, 0.28] }, { part: 'case', id: 'lining', on: 'box inside', size: [0.66, 0.145, 0.27], material: 'red velvet' }]); assert.ok(lined.l.some(x => /its lining/.test(x)), lined.l.join('; '));
  const wide = (b: Built, y: number): number => { let w = 0; for (const g of b.made) { const P = g.geometry.getAttribute('position'); for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < 0.006) w = Math.max(w, Math.abs(P.getX(i))); } return w; }, cone = make([{ part: 'vessel', id: 'cone', width: 0.06, height: 0.12, profile: [[0.6, 0], [1, 0.7], [0.95, 1]] }, { part: 'ball', id: 'scoop', on: 'cone top', width: 0.055 }]).it; assert.ok(wide(cone, 0.004) < 0.01 && wide(cone, 0.11) > 0.024, `${wide(cone, 0.004)} below, ${wide(cone, 0.11)} above`);
});

test('a shoe is its upper on a sole cut to it, open for the foot, as long and as high as told, in one part or in the pieces a cobbler has', () => {
  for (const [cut, h] of [['low', 0.09], ['ankle', 0.17], ['knee', 0.44]] as [string, number][]) { const r = make([{ part: 'upper', cut, size: [0.1, h, 0.29], material: 'brown leather' }]), s = extent(r.it).getSize(new THREE.Vector3()); assert.deepEqual(clean(r), [], cut); assert.ok(Math.abs(s.z - 0.29) < 0.03 && Math.abs(s.x - 0.1) < 0.025 && s.y > 0.85 * h && s.y < h + 0.07, `${cut}: ${s.toArray().map(x => x.toFixed(3))}`); assert.ok(at(r.it, 'mouth').z < -0.03 && at(r.it, 'mouth').y > 0.6 * h, `${cut}: the foot goes in at ${at(r.it, 'mouth').toArray()}`); assert.ok(triangles(r.it) < 60000); }
  const told = make([{ part: 'case', id: 'sole', size: [0.11, 0.03, 0.3], material: 'white rubber' }, { part: 'case', id: 'upper', on: 'sole top', size: [0.1, 0.09, 0.28], material: 'suede' }, { part: 'case', id: 'toe-cap', on: 'upper front', size: [0.08, 0.05, 0.06], color: 'navy' }, { part: 'laces', on: 'upper front' }]), t = extent(told.it).getSize(new THREE.Vector3()); assert.ok(told.l.every(x => /cut to the outline|has no size/.test(x)), told.l.join('; ')); assert.ok(t.y < 0.18 && Math.abs(t.z - 0.29) < 0.04, `${t.toArray()}`);
});

test('a canopy opens, shuts and is blown inside out by one number, and keeps to its width', () => {
  const size = (open: unknown, more: Spec = {}): THREE.Vector3 => { const r = make([{ part: 'canopy', width: 1.05, shaft: 0.88, open, ...more }]); assert.deepEqual(clean(r), [], String(open)); return extent(r.it).getSize(new THREE.Vector3()); }, full = size(1), shut = size(false), blown = size(1.4, { torn: 2 }), half = size(0.5); assert.ok(Math.abs(full.x - 1.05) < 0.06, `${full.x} m wide`); assert.ok(shut.x < 0.32 && half.x > shut.x && half.x < full.x, `${shut.x}, ${half.x}, ${full.x}`); assert.ok(blown.y > full.y + 0.12, `past level its ribs stand up: ${blown.y} and ${full.y}`); assert.ok(size('inside out').y > full.y + 0.12);
});

test('trains that go fast, three-wheelers and what drives on the moon are known by their names, and a name is right against a broad kind', () => {
  const box = (id: string, s: Spec): { v: THREE.Vector3; l: string[]; b: Built } => { const r = noted(() => vehicle(id, s as never, kit)); return { v: extent(r.it).getSize(new THREE.Vector3()), l: r.l, b: r.it }; }, train = box('x', { kind: 'high-speed train' }); assert.deepEqual(train.l, []); assert.ok(train.v.z > 15 && train.v.x < 3.4, `${train.v.toArray()}`); assert.ok(box('express-train', { kind: 'diesel' }).l.some(x => /by its name it is a high-speed train/.test(x)));
  const tuk = box('x', { kind: 'auto rickshaw' }), rover = box('moon-buggy', {}); assert.deepEqual([...tuk.l, ...rover.l], []); assert.equal([...tuk.b.pivots.keys()].filter(k => /^wheel/.test(k)).length, 3); assert.equal([...rover.b.pivots.keys()].filter(k => /^wheel/.test(k)).length, 6);
  const own = box('moon-buggy', { kind: 'jeep', length: 2.5, parts: [{ part: 'case', id: 'body', size: [1.8, 0.5, 0.6], color: '#a84a2a' }] }); assert.ok(own.l.some(x => /among its parts is its body/.test(x)), own.l.join('; ')); assert.equal(noted(() => vehicle('taxi', { kind: 'saloon' } as never, kit)).l.length, 0, 'a taxi may be a saloon');
});

/** Every corner of it in its own frame. */
const corners = (b: Built, of: RegExp = /./): THREE.Vector3[] => b.made.filter(g => of.test(g.name)).flatMap(g => { const p = g.geometry.getAttribute('position'), o = g.group ? b.pivots.get(g.group) : undefined; return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, i).add(o ?? new THREE.Vector3())); });
const tris = (b: Built): number => b.made.reduce((n, g) => n + (g.geometry.getIndex()?.count ?? 0) / 3, 0), size = (b: Built): THREE.Vector3 => extent(b).getSize(new THREE.Vector3());

test('what a name says and the numbers do not deny is taken from the name: a churn is round, a bangle a hoop, the plate of a machine flat', () => {
  const churn = make([{ part: 'case', id: 'churn', size: [0.3, 0.5, 0.3], material: 'zinc' }]); assert.ok(churn.l.some(x => /is a churn: it is round/.test(x)), churn.l.join('; ')); assert.ok(corners(churn.it).every(p => Math.hypot(p.x, p.z) < 0.17), 'no corner sticks out');
  const bangle = make([{ part: 'turned', id: 'bangle', lie: 'front', width: 0.07, height: 0.008, material: 'silver' }]), mid = extent(bangle.it).getCenter(new THREE.Vector3()); assert.ok(corners(bangle.it).every(p => Math.hypot(p.x - mid.x, p.y - mid.y) > 0.02), 'one can put a hand through it');
  const saucer = make([{ part: 'turned', id: 'saucer', width: 0.15, height: 0.01, material: 'porcelain' }]), disc = make([{ part: 'turned', id: 'plate', width: 0.15, height: 0.01, material: 'steel' }, { part: 'leg', on: 'plate bottom', around: 3, size: 0.01, long: 0.1 }]); assert.ok(corners(saucer.it).some(p => p.y < 0.6 * size(saucer.it).y && Math.hypot(p.x, p.z) < 0.03), 'it is hollow in its middle'); assert.ok(!disc.l.some(x => /plate" is/.test(x)), disc.l.join('; '));
});

test('a wedge is cut out of what is round, its inside in layers, and what is smashing or smashed is in pieces that keep above the ground', () => {
  const loaf = make([{ part: 'turned', id: 'loaf', width: 0.2, height: 0.1, material: 'bread', wedge: 60, inside: ['bread', 'butter', 'bread'] }]); assert.deepEqual(clean(loaf), []); assert.ok(corners(loaf.it).every(p => { const r = Math.hypot(p.x, p.z), a = (Math.atan2(p.x, p.z) * 180) / Math.PI; return r < 0.03 || a < 12 - 28 || a > 12 + 28; }), 'nothing is left where the wedge was'); assert.ok(loaf.it.made.length > 1);
  const jug: Spec = { part: 'vessel', id: 'jug', width: 0.2, height: 0.28, material: 'porcelain' }, whole = size(make([jug]).it), burst = make([jug], { damage: 'smashing' }).it, flat = make([jug], { damage: 'smashed' }).it; assert.ok(size(burst).x > 1.25 * whole.x, 'it flies apart'); assert.ok(size(flat).y < 0.45 * whole.y && size(flat).x > whole.x, 'it lies in pieces'); for (const b of [burst, flat]) { assert.ok(extent(b).min.y > -0.002, `${extent(b).min.y}`); assert.ok(corners(b).every(p => Number.isFinite(p.x + p.y + p.z))); assert.ok(tris(b) < 60000, `${tris(b)}`); }
});

test('small things of nature and kitchen have their own shapes, rest on the ground, and a ball that is called one is one', () => {
  for (const n of ['raspberry', 'blueberry', 'grape', 'orange-slice', 'pear', 'plum', 'banana', 'mushroom', 'walnut', 'coffee-bean', 'hazelnut', 'acorn', 'pine-cone', 'mint-leaf', 'oak-leaf', 'maple-leaf', 'macaron', 'wrapped-sweet', 'candy-cane', 'rosette', 'dollop']) { const r = make([{ part: n, size: 0.05 }]), b = extent(r.it), s = size(r.it); assert.deepEqual(clean(r), [], n); assert.ok(Math.abs(b.min.y) < 0.002, `${n} rests at ${b.min.y}`); assert.ok(Math.max(s.x, s.z) > 0.03 && Math.max(s.x, s.y, s.z) < 0.16, `${n}: ${s.toArray()}`); assert.ok(tris(r.it) < 9000 && tris(r.it) > 60, `${n}: ${tris(r.it)} triangles`); }
  const nut = make([{ part: 'ball', id: 'hazelnut-2', width: 0.02 }]), wood = make([{ part: 'ball', id: 'cherry-ball', width: 0.02 }]); assert.ok(nut.l.some(x => /is a hazelnut by its name/.test(x))); assert.deepEqual(clean(wood), [], 'a cherry ball is a ball');
  const heap = make([{ part: 'vessel', id: 'dish', width: 0.24, height: 0.06, profile: [[0.6, 0], [1, 1]] }, { part: 'heap', on: 'dish inside', of: ['acorns', 'walnuts'], spill: false }]), top = extent(heap.it); assert.deepEqual(clean(heap), []); assert.ok(top.max.y > 0.05 && top.max.y < 0.16, `${top.max.y}`); assert.ok(tris(heap.it) < 150000);
});

test('icing lies over what it is on and runs down it in drips', () => {
  const tart = (more: Spec): THREE.Vector3[] => { const r = make([{ part: 'turned', id: 'tart', width: 0.2, height: 0.08, material: 'pastry', crisp: true }, { part: 'icing', on: 'tart', material: 'chocolate', ...more }]); assert.deepEqual(clean(r), []); return corners(r.it, /chocolate/); }, low = (l: THREE.Vector3[]): number => Math.min(...l.map(p => p.y)), run = tart({ drips: 11 }), plain = tart({ drips: false }); assert.ok(Math.max(...run.map(p => Math.hypot(p.x, p.z))) > 0.1, 'it goes round the edge'); assert.ok(low(run) > 0.02 && low(run) < 0.065, `the longest drip ends at ${low(run)}`); assert.ok(low(plain) > low(run) + 0.004); assert.ok(Math.max(...run.map(p => p.y)) > 0.08);
});

test('the glass of a laboratory has its own outlines, also where a jar is called a flask', () => {
  const wide = (parts: Spec[], u: number, more: Spec = {}): number => { const r = make(parts, more), b = extent(r.it), y = b.min.y + u * (b.max.y - b.min.y); return Math.max(...corners(r.it, /glass/).filter(p => Math.abs(p.y - y) < 0.06 * (b.max.y - b.min.y)).map(p => Math.hypot(p.x - (b.min.x + b.max.x) / 2, p.z - (b.min.z + b.max.z) / 2))); }, W = 0.09, H = 0.16;
  for (const n of ['conical-flask', 'round-flask']) assert.ok(wide([{ part: n, width: W, height: H }], 0.86) < 0.45 * wide([{ part: n, width: W, height: H }], n[0] === 'c' ? 0.05 : 0.3), `${n} has a narrow neck`); const jar: Spec = { part: 'vessel', id: 'flask-blue', width: W, height: H, material: 'glass', profile: [[0.4, 0], [0.9, 0.1], [1, 0.3], [0.95, 0.65], [0.5, 0.95], [0.45, 1]] }; assert.ok(wide([jar], 0.86) < 0.4 * W / 2 + 0.004); assert.ok(wide([{ ...jar, id: 'hip-flask' }], 0.8) > 0.6 * W / 2, 'one to drink from stays as it was'); assert.deepEqual(clean(make([{ part: 'beaker', width: 0.08, height: 0.1 }, { part: 'test-tube', at: [0.1, 0, 0], width: 0.02, height: 0.14 }])), []);
});

test('what something is to lie in is opened, and what is in a bag looks out of it', () => {
  const chest: Spec = { parts: [{ part: 'case', id: 'chest', size: [0.4, 0.2, 0.3] }, { part: 'case', id: 'lid', on: 'chest top', size: [0.4, 0.05, 0.3] }] }, open = letIn(chest) as { parts: Spec[] }; assert.equal(open.parts[0].open, true); assert.equal(open.parts[1].open, 'wide'); assert.equal((chest.parts as Spec[])[0].open, undefined, 'what was given stays as it was'); assert.equal(letIn({ parts: [{ part: 'vessel', id: 'bowl', width: 0.2, height: 0.1 }] }), null); assert.equal(letIn({ parts: [] }), null);
  const bag = make([{ part: 'bag', id: 'bag', size: [0.4, 0.3, 0.14], flap: 0.6, material: 'leather' }, { part: 'case', id: 'folder', on: 'bag inside', size: [0.2, 0.25, 0.02], material: 'green card' }, { part: 'case', id: 'atlas', on: 'bag inside', at: [0.2, 0.1], size: [0.22, 0.27, 0.02], material: 'red card' }]); assert.ok(bag.l.some(x => /look out of it/.test(x))); assert.ok(Math.max(...corners(bag.it, /card/).map(p => p.y)) > 0.29, 'they stand above its mouth');
});

test('sentences speak of the thing whose name they say, and what they say of it is what changes in it', () => {
  const told = toldOf(['A cracked bell hangs beside a glowing stove with its door open'], [{ key: 'a', name: 'ship-bell', parts: [] }, { key: 'b', name: 'stove', parts: ['door'] }]); assert.ok(told.some(q => q.key === 'a' && /cracked/.test(q.text) && !/glowing/.test(q.text))); assert.ok(told.some(q => q.key === 'b' && /glowing/.test(q.text) && /open/.test(q.text) && !/cracked/.test(q.text))); assert.deepEqual(toldOf(['Nothing here'], []), []);
  const jug: Spec = { material: 'porcelain', parts: [{ part: 'vessel', id: 'jug', width: 0.1, height: 0.2 }] }; assert.equal((asSaid('thing', 'smashing on the tiles', jug) as Spec).damage, 'smashing'); assert.equal((asSaid('thing', 'smashed to pieces', jug) as Spec).damage, 'smashed'); assert.equal(asSaid('thing', 'about to smash', jug)?.damage, undefined); assert.equal(asSaid('thing', 'on a table', jug), null);
  assert.equal((asSaid('boat', 'racing across the bay, leaving a long white trail', { kind: 'motorboat' }) as Spec).wake, true); assert.equal(asSaid('boat', 'moored in the bay', { kind: 'motorboat' }), null); assert.deepEqual((asSaid('vehicle', 'with its headlights blazing', { kind: 'van' }) as Spec).lamps, { lit: true });
});

test('a toy is as small as it was said to be, seats and lamps and all, and a kind that is known by its parts keeps its proportions', () => {
  for (const [kind, long] of [['van', 0.3], ['bus', 0.4], ['tractor', 0.2], ['bulldozer', 0.25]] as const) { const r = noted(() => vehicle('toy', { kind, length: long } as never, kit)), s = size(r.it); assert.ok(s.z < 1.45 * long && s.z > 0.8 * long && s.y < long && s.x < long, `${kind}: ${s.toArray()}`); }
  const chair = noted(() => vehicle('x', { kind: 'wheelchair' } as never, kit)), s = size(chair.it); assert.deepEqual(chair.l.filter(x => !/counted from the middle/.test(x)), []); assert.ok(s.x > 0.5 && s.x < 0.8 && s.y > 0.8 && s.y < 1.1, `${s.toArray()}`);
  const cart = noted(() => vehicle('x', { kind: 'cart', wheels: [{ at: 0.2, diameter: 0.6 }, { at: 0.8, diameter: 0.6 }] } as never, kit)); assert.equal([...cart.it.pivots.keys()].filter(k => /^wheel/.test(k)).length, 4, 'wheels in a list are its axles');
});

test('what only stands on a table does not make it smaller, and a top that hovers comes down onto its frame', () => {
  const r = make([{ part: 'frame', bars: [[[0.6, 0, 0.3], [0.6, 0.76, 0.3]], [[0.6, 0, -0.3], [0.6, 0.76, -0.3]]], thick: 0.07, mirror: true }, { part: 'case', id: 'top', at: [0, 0.8, 0], size: [1.2, 0.05, 0.6] }, { part: 'vessel', id: 'pot', on: 'top top', width: 0.2, height: 0.3 }], { real: [1.2, 0.85, 0.6], material: 'oak' }); assert.ok(!r.l.some(x => /times smaller/.test(x)), r.l.join('; ')); const top = r.it.sizes.find(q => q.id === 'top')!; assert.ok(Math.abs(top.size[0] - 1.2) < 0.01, `${top.size}`); assert.ok(r.it.places['top-top'][1] < 0.83, `its top is at ${r.it.places['top-top'][1]}`);
});

test('a neck is as long as its strings are said to be less what lies over the body, and a string that has snapped curls', () => {
  const lute = (more: Spec): { it: Built; l: string[] } => make([{ part: 'soundbox', id: 'body', shape: 'guitar', size: [0.38, 0.49, 0.1], material: 'spruce' }, { part: 'neck', on: 'body top', strings: 6, frets: 19, ...more }]), long = lute({ long: 0.65 }), own = lute({ long: 0.35 }); assert.ok(long.l.some(x => /length of its strings/.test(x)), long.l.join('; ')); assert.ok(size(long.it).y < 1.05, `${size(long.it).y}`); assert.ok(!own.l.some(x => /length of its strings/.test(x))); const deep = (b: Built): number => size(b).z; assert.ok(deep(lute({ long: 0.35, snapped: true }).it) > deep(own.it) + 0.02, 'its ends stand off the board');
});

test('a boat with a screen has a deck before it, a wheel and motors on its stern, and leaves a wake', () => {
  const r = noted(() => boat('x', { kind: 'motorboat', open: true, engines: 2, wake: true } as never, kit, true)); for (const k of ['deck', 'screen', 'helm', 'engine', 'engine-2', 'bow-rail']) assert.ok(r.it.pieces.includes(k), `${k} is missing of ${r.it.pieces}`); assert.ok(r.it.places.wheel); assert.ok(r.it.made.some(g => /wake/.test(g.name)) && !noted(() => boat('x', { kind: 'motorboat', open: true } as never, kit, true)).it.made.some(g => /wake/.test(g.name)));
});

test('crutches come in a pair, as high as they are in life, and a pile that is about to fall leans', () => {
  const r = noted(() => thing('crutches', {} as never, kit)), s = size(r.it); assert.ok(s.y > 1.05 && s.y < 1.35, `${s.y} m high`); assert.ok(s.x > 0.3, `two of them, ${s.x} m wide`); assert.ok(extent(r.it).min.y > -0.01);
  const pile: Spec = { parts: [{ part: 'turned', id: 'tray', width: 0.3, height: 0.02, copies: 10, by: [0, 0.022, 0] }] }, by = ((asSaid('thing', 'about to topple', pile) as { parts: Spec[] }).parts[0].by as number[]); assert.ok(by[0] > 0.004 && by[0] < 0.02 && by[1] === 0.022, `${by}`); assert.equal(asSaid('thing', 'on the draining board', pile), null);
});

test('doors of vehicles stand open, on their hinges, their rail or folded in, and a sentence that says so is enough', () => {
  const box = (s: Spec): THREE.Box3 => { const r = noted(() => vehicle('x', s as never, kit)); assert.deepEqual(r.l, [], JSON.stringify(s)); assert.ok(corners(r.it).every(p => Number.isFinite(p.x + p.y + p.z))); return extent(r.it); }, shut = box({ kind: 'saloon' }), open = box({ kind: 'saloon', doors: { open: true } }); assert.ok(open.max.x > shut.max.x + 0.45 && Math.abs(open.min.x - shut.min.x) < 0.02, `one door, on its left: ${open.min.x} to ${open.max.x}`); assert.ok(box({ kind: 'van', doors: { open: true } }).max.x < box({ kind: 'van' }).max.x + 0.2, 'one that slides stays along its side');
  assert.deepEqual(asSaid('vehicle', 'with its door open', { kind: 'camper' }), { doors: { open: true } }); assert.deepEqual(asSaid('vehicle', 'all its doors wide open', { kind: 'taxi', doors: 4 }), { doors: { count: 4, open: 'all' } }); assert.equal(asSaid('vehicle', 'on an open road', { kind: 'taxi' }), null);
});
