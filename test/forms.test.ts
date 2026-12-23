// What a word says of a piece of furniture, and what is made of it: in plain Node, without a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bench } from '../src/page/places/bench.ts';
import { formed, sitsAt } from '../src/page/places/forms.ts';
import { seat, table, shelf, SEAT_LIKE, TABLE_LIKE, SHELF_LIKE, type Made } from '../src/page/places/furniture.ts';
import { bed, rug, BED_LIKE, RUG_LIKE } from '../src/page/places/fittings.ts';
import { clothOn } from '../src/page/places/things.ts';
import type { Say } from '../src/page/places/words.ts';
import { onMend } from '../src/page/mend.ts';

const LIKE: Record<string, Record<string, string>> = { seat: SEAT_LIKE, table: TABLE_LIKE, shelf: SHELF_LIKE, bed: BED_LIKE, rug: RUG_LIKE }, MAKE: Record<string, (b: Bench, where: string, g: Say) => Made> = { seat, table, shelf, bed, rug };
const said = (call: string, name: string, s: Say = {}, outdoors = false, room = ''): Say => formed(call, name, s, { outdoors, room }, LIKE[call]);
/** Made on a bench: how large it says it is, and how large it came out. */
function piece(call: string, name: string, s: Say = {}, outdoors = false): { size: number[]; w: number; d: number; top: number; foot: number; tris: number; broken: number; b: Bench } {
  const b = new Bench(7), { kind: _k, ...g } = said(call, name, s, outdoors); void _k; const m = MAKE[call](b, `${call} "${name}"`, g), lo = [9, 9, 9], hi = [-9, -9, -9]; let broken = 0; for (const q of b.bags.values()) for (let i = 0; i < q.count * 3; i++) { const v = q.p.a[i]; if (!Number.isFinite(v)) broken++; lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }
  return { size: m.size, w: hi[0] - lo[0], d: hi[2] - lo[2], top: hi[1], foot: lo[1], tris: b.triangles, broken, b };
}

test('a piece is known by its kind, or else by its name, and what was said of it stands as it was said', () => {
  assert.equal(said('seat', 'a', { kind: 'bench' }, true).legs, 'iron'); assert.equal(said('seat', 'park-bench', {}, true).width, 1.6); assert.equal(said('seat', 'parkBench', { width: 2.2 }, true).width, 2.2);
  assert.equal(said('seat', 'bench', { kind: 'stool' }).back, 0, 'the kind goes before the name'); assert.equal(said('seat', 'a', { kind: 'bar' }).height, 0.76, 'the bare word of a kind is enough');
  // Other words for the same thing count as said, a number for a back is its height, and no back stays none.
  const s = said('seat', 'rocking-chair', { material: 'cane', back: 0.8 }); assert.equal(s.made, undefined); assert.equal(s.material, 'cane'); assert.deepEqual(s.back, { shape: 'spindles', height: 0.8 }); assert.equal(said('seat', 'park-bench', { back: 0 }, true).back, 0);
  assert.ok(said('table', 'workbench').shelf, 'a workbench has a shelf below'); assert.equal(said('shelf', 'wardrobe').doors, true); assert.equal(said('bed', 'bunk-bed').bunk, true); assert.equal(said('rug', 'kilim').pattern, 'diamonds'); assert.equal(said('lamp', 'desk-lamp').kind, 'desk'); assert.equal(said('lamp', 'desk-lamp', { kind: 'floor' }).kind, 'floor');
  // A dresser holds plates in a kitchen and linen in a bedroom.
  assert.ok((said('shelf', 'dresser', {}, false, 'kitchen').holds as string[]).includes('plates')); assert.equal(said('shelf', 'dresser', {}, false, 'bedroom').drawers, 4); assert.equal(sitsAt('conference-table', undefined), 'office chair'); assert.equal(sitsAt('table', undefined), null);
});

test('nothing soft stands out of doors unless its word or its stuff says so', () => {
  for (const n of ['chair', 'seat', 'garden-chair', 'bench', 'rocking-chair', 'stool-by-the-door']) { const m = said('seat', n, {}, true).made; assert.ok(m === 'wood' || m === 'metal' || (n.includes('stool') && m === undefined), `${n}: ${String(m)}`); } assert.equal(said('seat', 'chair', { made: 'leather' }, true).made, 'leather'); assert.equal(said('seat', 'armchair', {}, true).made, 'velvet'); assert.equal(said('seat', 'seat', { width: 1.6 }, true).legs, 'iron', 'a wide seat is a bench');
});

test('a kind nobody knows is said, and the piece is made all the same', () => {
  const told: string[] = []; onMend(t => { told.push(t); }); try { const p = piece('seat', 'a', { kind: 'zorble' }); assert.ok(p.tris > 100); assert.match(told.join('\n'), /"zorble" is no kind it knows.*park bench/); told.length = 0; piece('seat', 'b', { kind: 'wooden' }); assert.deepEqual(told, []); } finally { onMend(null); }
});

test('each word makes a piece of about the size it says, whole, on the floor, and cheap', () => {
  const T: [string, string, Say?, boolean?][] = [...['park-bench', 'garden-bench', 'stone-bench', 'log-bench', 'deck-chair', 'sun-lounger', 'adirondack', 'hammock', 'porch-swing', 'swings', 'bistro-chair', 'chair'].map(n => ['seat', n, {}, true] as [string, string, Say, boolean]), ...['bench', 'pew', 'settle', 'stool', 'bar-stool', 'milking-stool', 'piano-stool', 'foot-stool', 'sofa', 'chesterfield', 'armchair', 'wing-chair', 'club-chair', 'tub-chair', 'rocking-chair', 'office-chair', 'desk-chair', 'kitchen-chair', 'dining-chair', 'school-chair', 'folding-chair', 'high-chair', 'throne', 'barber-chair', 'cinema-seat'].map(n => ['seat', n] as [string, string]),
    ...['desk', 'writing-desk', 'workbench', 'bar', 'counter', 'kitchen-island', 'coffee-table', 'nightstand', 'console', 'butcher-block', 'picnic-table', 'trestle-table', 'high-table', 'school-desk'].map(n => ['table', n] as [string, string]), ...['sideboard', 'wardrobe', 'dresser', 'chest-of-drawers', 'fridge', 'filing-cabinet', 'lockers', 'bookcase', 'range', 'washing-machine'].map(n => ['shelf', n] as [string, string]), ['shelf', 'washers', { kind: 'washing machine', bays: 4 }], ...['bunk-bed', 'hospital-bed', 'camp-bed', 'single-bed', 'mattress'].map(n => ['bed', n] as [string, string]), ['rug', 'sheepskin'], ['rug', 'cowhide']];
  for (const [call, n, s, out] of T) { const p = piece(call, n, s ?? {}, !!out), w = `${call} ${n}`; assert.equal(p.broken, 0, `${w}: broken numbers`); assert.ok(Math.abs(p.w - p.size[0]) < 0.32 && Math.abs(p.d - p.size[2]) < 0.42, `${w}: says ${p.size.map(v => v.toFixed(2)).join(' x ')}, is ${p.w.toFixed(2)} wide and ${p.d.toFixed(2)} deep`); assert.ok(p.top < p.size[1] + 0.3 && p.top > p.size[1] - 0.12, `${w}: says ${p.size[1].toFixed(2)} high, is ${p.top.toFixed(2)}`); assert.ok(p.foot > -0.04 && p.foot < 0.02, `${w}: its foot is at ${p.foot.toFixed(3)}`); assert.ok(p.tris < 45000, `${w}: ${p.tris} triangles`); }
});

test('a cloth laid on a top is no pile of cloth on it, and what is only set down can be taken up again', () => {
  assert.deepEqual(clothOn(['cloth', 'clock']), { laid: 'cloth', rest: ['clock'] }); assert.deepEqual(clothOn(['lace runner', 'vases']), { laid: 'runner', rest: ['vases'] }); assert.equal(clothOn(['fabric']).laid, null); assert.equal(clothOn('cloth').rest, 'none');
  const p = piece('table', 'table', { holds: ['cups', 'bowls'] }); assert.ok(p.b.loose.length > 1); for (const q of p.b.loose) { assert.ok(q.min[1] > 0.7, 'it lies on the table'); assert.ok(q.of.every(e => e.to > e.from)); }
});
