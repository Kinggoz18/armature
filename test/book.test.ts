// The reference book: how it is shown and looked up. No browser; that its lines run is tested with the family each belongs to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookUp, SHELF, shown } from '../src/shared/book.ts';
import { COOKBOOK } from '../src/shared/cookbook.ts';
import { calls } from '../scripts/cookbook.ts';

test('a line is found by its whole name, by one of the names it goes by, and never by a piece of a longer one', () => {
  const page = 'VEHICLES\n  double-decker bus (two decks, open platform): vehicle(\'bus\',{length:9})\n  city bus/bus (one deck): vehicle(\'bus\',{length:12})\n'; assert.deepEqual(calls(page, 'vehicles').map(r => r.name), ['double-decker bus', 'city bus/bus']);
  const l = lookUp('LOOK UP: music stand (a post on feet), telescope, a thing nobody knows', 6).map(q => q.name); assert.deepEqual(l, ['music stand', 'telescope']); assert.deepEqual(lookUp('stand', 6), [], 'a word out of a name is no name'); assert.equal(lookUp(COOKBOOK.map(q => q.name).join(', '), 5).length, 5, 'no more than were asked for');
  for (const q of COOKBOOK) assert.ok(lookUp(q.name, 3).some(x => x === q), `${q.name} is not found by its own name`);
});
test('every line is shown by name in its group, is short, and reads as one call after another', () => {
  for (const q of COOKBOOK) { assert.ok(SHELF.includes(q.name), q.name); assert.ok(q.code.length < 720, `${q.name}: ${q.code.length} characters`); assert.match(shown(q), /^\/\/ [^\n]+: [^\n]*\n[^\n]+$/); assert.doesNotThrow(() => new Function(`return async () => { ${q.code} }`), q.name); }
  assert.equal(new Set(COOKBOOK.map(q => q.name)).size, COOKBOOK.length, 'no two lines have one name'); assert.ok(SHELF.length < 14_000, `the names alone are ${SHELF.length} characters`);
});
test('nothing in it is a subject the benchmark keeps for itself', () => {
  const kept = /\b(kingfisher|horse|pony|donkey|zebra|fox|swamp|marsh|fisherman|angler|blacksmith|smithy|forge|anvil|lantern|camera|roadster|convertible|sports car|library|reading (?:room|corner|nook)|harbour|harbor|lighthouse|hill village|mountain lake)\b/i;
  for (const q of COOKBOOK) assert.doesNotMatch(q.name.replace('clothes horse', ''), kept);
});
