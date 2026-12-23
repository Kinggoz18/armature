// More of what made things can be told: patterns, lattice and the crane built of it, clothes on a hanger, a panel of instruments, a seat that swings with
// its ropes, and the places where something comes out. Asked in Node, without a browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { askedOf } from '../src/page/things/moving.ts';
import { PATTERNS, tile } from '../src/page/things/pattern.ts';
import { stuffs } from '../src/page/things/stuff.ts';
import { thing, vehicle, type Built } from '../src/page/things/index.ts';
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
