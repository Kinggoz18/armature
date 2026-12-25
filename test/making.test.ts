// Parts that are to be made: cut in millimetres, measured on what is saved, tried in one another, and written to files that are closed.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import * as THREE from 'three';
import { initManifold, type Factory } from '../src/page/geo/manifold.ts';
import { solid, shown, type Part, type SolidSpec } from '../src/page/making/index.ts';
import { bodies } from '../src/page/making/close.ts';
import { Look } from '../src/page/making/measure.ts';
import type { Forms, Solid } from '../src/page/making/forms.ts';
import { bodyOf, readBack, sideBySide, stl, threeMf } from '../src/host/making.ts';
import { onMend } from '../src/page/mend.ts';
import { nearest, WORKED } from '../src/shared/worked.ts';

const V = new URL('../vendor/manifold-3d-3.5.5/', import.meta.url); let told: string[] = []; onMend(t => { told.push(t); });
before(async () => { await initManifold((await import(new URL('manifold.js', V).href) as { default: Factory }).default, readFileSync(new URL('manifold.wasm', V))); });
const parts = new Map<string, Part>(), make = (id: string, spec: Omit<SolidSpec, 'build'> & { build(s: Forms): unknown }): Part => { const p = solid(id, spec as SolidSpec, parts); parts.set(id, p); return p; }, bad = (p: Part): string[] => p.checks.filter(c => !c.ok).map(c => `${c.text}: ${c.detail}`);
const b64 = (a: ArrayBufferView): string => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), file = (...l: Part[]): Buffer => stl(sideBySide(l.map(p => bodyOf({ id: p.id, color: p.color, positions: b64(p.solid.positions), index: b64(p.solid.index) }))), 'test');

test('a part has the size, the holes and the walls that were asked for, to a tenth of a millimetre, and its file is closed', () => {
  const p = make('bracket', { size: [60, 40, 30], check: [{ hole: 5, at: [15, 1.9, 0], through: true }, { hole: 5, at: [-28, 28, 0], along: 'x', through: true }, { wall: 4, at: [0, 2, 10], along: 'y' }], build: s => s.box(60, 4, 30, { at: [0, 2, 0], corners: 3 }).add(s.box(4, 40, 30, { at: [-28, 20, 0] }), s.prism([[-26, 4], [-6, 4], [-26, 24]], 4)).cut(s.hole(5, { at: [15, 4, 0], sink: 9 }), s.hole(5, { at: [-30, 28, 0], along: 'x' })) });
  assert.deepEqual(bad(p), []); assert.equal(p.checks.length, 5); const f = readBack(file(p)); assert.equal(f.open, 0); assert.equal(f.shells, 1); assert.deepEqual(f.size.map(v => +v.toFixed(3)), [60, 30, 40], 'z is up in the file'); assert.ok(Math.abs(f.volume - p.volume) < 1, `${f.volume} and ${p.volume}`);
  // The head of the screw has its room on the side the hole starts from, wherever that is: the material says where it goes.
  const look = new Look(p.solid), wide = (y: number): number => look.hit([15, y, 0], [1, 0, 0.01])!.far * 2; assert.ok(wide(3.9) > 8.5 && wide(0.5) < 5.1, `${wide(3.9)} and ${wide(0.5)}`);
});
test('what is not as it was asked for is said, with by how much', () => {
  const p = make('wrong', { size: [40, 10, 20], check: [{ hole: 6, at: [5, 5, 0] }, { hole: 5, at: [-15, 5, 0] }, { wall: 3, at: [0, 5, 9] }, { hole: 5, deep: 4, at: [5, 5, 0] }], build: s => s.box([42, 10, 20], { position: [0, 5, 0], radius: 1 } as never).cut(s.hole(5, { at: [5, 5, 0] })) }), said = bad(p).join('\n');
  assert.match(said, /40\.00 wide was asked for and it is 42\.00, 2\.00 too much/); assert.match(said, /it is 4\.99 mm wide/); assert.match(said, /there is no hole there: that place is in the material/); assert.match(said, /39\.00 too much/); assert.match(said, /goes right through/);
  assert.match(bad(make('two', { size: [40, 5, 5], build: s => s.box(10, 5, 5, { at: [-15, 2.5, 0] }).add(s.box(10, 5, 5, { at: [15, 2.5, 0] })) })).join(), /it is in 2 pieces/); assert.deepEqual(bad(make('two-meant', { size: [40, 5, 5], pieces: 2, build: s => s.box(10, 5, 5, { at: [-15, 2.5, 0] }).add(s.box(10, 5, 5, { at: [15, 2.5, 0] })) })), []);
  assert.throws(() => make('none', { size: [1, 1, 1], build: () => undefined }), /has to return the solid/); assert.throws(() => make('odd', { size: [1, 1, 1], build: s => (s as unknown as { pyramid(n: number): Solid }).pyramid(3) }), /has no s\.pyramid\(\) \(it has box, cylinder/); assert.throws(() => make('gone', { build: s => s.box(5, 5, 5).cut(s.box(9, 9, 9)) }), /nothing is left/);
});
test('a lid that fits goes in with its play and is held; one too large does not go in, one too small is loose', () => {
  assert.deepEqual(bad(make('case', { size: [60, 30, 40], check: [{ wall: 2, at: [29, 10, 0], along: 'x' }, { gap: 36, at: [0, 15, 0], along: 'z' }], build: s => s.box(60, 30, 40, { at: [0, 15, 0], corners: 4, hollow: 2 }) })), []);
  const lid = (w: number, d: number): string => bad(make('lid', { size: [60, 6, 40], fits: { on: 'case', at: [0, 26, 0], play: 0.2 }, build: s => s.box(60, 2, 40, { at: [0, 5, 0], corners: 4 }).add(s.box(w, 4.5, d, { at: [0, 2.25, 0], corners: 1.8 })) })).join();
  assert.equal(lid(55.6, 35.6), ''); assert.match(lid(56.4, 36.4), /does not go in/); assert.match(lid(55.9, 35.9), /less than 0\.2 mm of play/); assert.match(lid(50, 30), /loose there/); assert.match(bad(make('lid-of-nothing', { size: [6, 6, 6], fits: { on: 'jar' }, build: s => s.box(6, 6, 6, { at: [0, 3, 0] }) })).join(), /no solid "jar" made before it/);
});
test('a cap screws onto a thread of its own pitch and onto no other', () => {
  assert.deepEqual(bad(make('neck', { size: [28, 20, 28], check: { gap: 20, at: [0, 10, 0], along: 'x' }, build: s => s.cylinder(28, 6, { at: [0, 3, 0] }).add(s.thread({ d: 26, pitch: 3, long: 14.5, at: [0, 12.75, 0] })).cut(s.hole(20, { at: [0, 0, 0] })) })), []);
  const cap = (pitch: number, d = 26, o: object = {}): Part => make(`cap-${pitch}-${d}`, { size: [34, 16, 34], fits: { on: 'neck', at: [0, 6, 0], thread: true }, build: s => s.cylinder(34, 16, { at: [0, 8, 0] }).cut(s.thread({ d, pitch, long: 14, at: [0, 7, 0], inside: true, ...o })) }), good = cap(3); assert.deepEqual(bad(good), []); assert.match(bad(cap(2)).join(), /however it is turned/); assert.match(bad(cap(3, 24)).join(), /however it is turned/); assert.match(bad(cap(3, 30)).join(), /slip off/); const f = readBack(file(good, parts.get('neck')!)); assert.equal(f.open, 0); assert.equal(f.shells, 2);
  // It winds to the right, as nearly every screw does: going up, its crest goes round against the clock as it is seen from above.
  const look = new Look(parts.get('neck')!.solid), crest = (y: number): number => { let best = 0, at = 0; for (let k = 0; k < 180; k++) { const q = (k / 180) * 2 * Math.PI, h = look.hit([20 * Math.cos(q), y, -20 * Math.sin(q)], [-Math.cos(q), 0, Math.sin(q)]); if (h && 20 - h.far > best) { best = 20 - h.far; at = q; } } return at; }, turn = ((crest(12.75) - crest(12)) * 180) / Math.PI; assert.ok(Math.abs((((turn % 360) + 540) % 360) - 180 - 90) < 14, `a quarter of its pitch higher it is ${turn} degrees further`);
});
test('gears of one module run on each other, and a wheel has as many teeth as were asked for', () => {
  const g = (teeth: number): Part => make(`gear-${teeth}`, { size: [null, 6, null], check: { hole: 5, at: [0, 3, 0] }, build: s => s.gear({ teeth, module: 1.5, thick: 6, bore: 5, at: [0, 3, 0] }) }), a = g(20), look = new Look(a.solid); assert.deepEqual(bad(a), []); let edges = 0, was = false; for (let k = 0; k < 1440; k++) { const q = (k / 1440) * 2 * Math.PI, on = look.solidAt([15 * Math.cos(q), 3, 15 * Math.sin(q)]); if (k && on !== was) edges++; was = on; } assert.equal(Math.round(edges / 2), 20); assert.ok(Math.abs(a.box.max.x - 16.5) < 0.05, `half its teeth and one, times its module: ${a.box.max.x}`);
});
test('whoever prints it is told what is thin, what hangs, on which side to lay it and whether it is too large', () => {
  const notes = (id: string, build: (s: Forms) => unknown, size?: [number, number, number]): string => make(id, { ...(size ? { size } : {}), build }).notes.join('\n');
  assert.match(notes('sheet', s => s.box(30, 20, 0.5, { at: [0, 10, 0] }).add(s.box(30, 2, 20, { at: [0, 1, 0] }))), /thinnest wall is 0\.50 mm/); assert.match(notes('tee', s => s.box(6, 30, 20, { at: [0, 15, 0] }).add(s.box(60, 4, 20, { at: [0, 32, 0] }))), /print it on its top/); assert.match(notes('great', s => s.box(300, 10, 100, { at: [0, 5, 0] })), /larger than a plate/); assert.match(notes('egg', s => s.sphere(30, { at: [0, 15, 0] })), /too little to hold/); assert.doesNotMatch(notes('block', s => s.box(30, 20, 20, { at: [0, 10, 0], round: 2 })), /hang|thin|larger|too little/); assert.match(notes('unsaid', s => s.box(5, 5, 5)), /no size was given/);
});
test('it is said when an option is not known, and forms go by the names other kits have for them', () => {
  told = []; const p = make('named', { size: [20, 10, 20], pieces: 2, build: s => { const q = s as unknown as Record<string, (...a: unknown[]) => Solid>; return q.cube(20, 10, 20, { center: [0, 5, 0], fillet: 1, shine: 3 }).subtract(q.drill(4, { position: [0, 10, 0], depth: 6 }), q.tube(12, 20, { at: [0, 0, 0] })); } }); assert.deepEqual(bad(p), []); assert.ok(told.some(t => /has no "shine"/.test(t)), told.join('\n')); assert.equal(told.length, 1);
});
test('a model that was made to be looked at becomes closed bodies: openings get lids, sheets are left out', () => {
  const tube = new THREE.CylinderGeometry(5, 5, 20, 24, 1, true), sheet = new THREE.PlaneGeometry(30, 30), box = new THREE.BoxGeometry(4, 4, 4); const all = (l: THREE.BufferGeometry[]): { P: number[]; I: number[] } => { const P: number[] = [], I: number[] = []; for (const g of l) { const n = P.length / 3; P.push(...(g.getAttribute('position').array as Float32Array)); I.push(...[...g.index!.array].map(i => i + n)); } return { P, I }; }, { P, I } = all([tube, sheet, box]), q = bodies(P, I, 1e-4); assert.deepEqual([q.solids.length, q.sheets, q.lids], [2, 1, 3]);
  for (const s of q.solids) assert.equal(readBack(stl([{ id: 'x', color: '#ffffff', P: s.positions, I: s.index }], 'x')).open, 0); const v = q.solids.map(s => readBack(stl([{ id: 'x', color: '#ffffff', P: s.positions, I: s.index }], 'x')).volume).sort((a, b) => a - b); assert.ok(Math.abs(v[0] - 64) < 1e-3 && Math.abs(v[1] - 1553) < 5, v.join());
});
test('a 3MF file says millimetres, and has every part by its name and colour', () => {
  const l = [parts.get('case')!, parts.get('bracket')!].map(p => bodyOf({ id: p.id, color: '#3b6ea5', positions: b64(p.solid.positions), index: b64(p.solid.index) })), z = threeMf(sideBySide(l), 'two & more'), files: Record<string, string> = {}; for (let at = 0; z.readUInt32LE(at) === 0x04034b50;) { const n = z.readUInt16LE(at + 26), long = z.readUInt32LE(at + 18), name = z.toString('utf8', at + 30, at + 30 + n), body = z.subarray(at + 30 + n, at + 30 + n + long); files[name] = inflateRawSync(body).toString('utf8'); at += 30 + n + long; }
  const m = files['3D/3dmodel.model']; assert.deepEqual(Object.keys(files), ['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']); assert.match(m, /unit="millimeter"/); assert.match(m, /name="case"/); assert.match(m, /name="bracket"/); assert.match(m, /displaycolor="#3B6EA5FF"/); assert.match(m, /two &amp; more/); assert.equal(m.match(/<triangle /g)!.length, l.reduce((s, b) => s + b.I.length / 3, 0));
});
test('it is shown in metres on the ground, flat where it is flat and round where it is round', () => {
  const g = shown(parts.get('bracket')!), b = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute), N = g.getAttribute('normal'); assert.ok(Math.abs(b.min.y) < 1e-9 && Math.abs(b.max.x - b.min.x - 0.06) < 1e-6); for (let i = 0; i < N.count; i += 11) assert.ok(Math.abs(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) - 1) < 1e-3);
});
test('every part that was worked out for others to start from is made as it stands, and all that is said of it holds', () => {
  for (const w of WORKED) { told = []; const own = new Map<string, Part>(), none = (): object => ({}), run = new Function('solid', 'photo', w.code) as (s: unknown, p: unknown) => void; run((id: string, spec: SolidSpec) => { const p = solid(id, spec, own); own.set(id, p); return p; }, none); assert.ok(own.size > 0, w.name); for (const p of own.values()) { assert.deepEqual(bad(p), [], `${w.name}: ${p.id}`); assert.equal(readBack(file(p)).open, 0, w.name); assert.doesNotMatch(p.notes.join(), /thinnest wall|larger than|too little/, `${w.name}: ${p.notes.join(' ')}`); } assert.deepEqual(told, [], w.name); assert.ok(w.code.length < 1500, `${w.name}: ${w.code.length} characters`); }
  const near = (q: string): string => nearest(q).map(w => w.name.split(/[ ,]+/).slice(1, 3).join(' ')).join('; '); assert.match(near('a box of 80 x 50 x 30 mm with a lid and an opening for a cable'), /^case with/); assert.match(near('a wall hook for a broom handle of 24 mm'), /^holder on/); assert.match(near('a knob for a 6 mm shaft'), /^knob with/); assert.match(near('an M10 bolt and its nut'), /^bolt with/); assert.deepEqual(nearest('a chess knight'), []);
});
