// What an export takes along of the describing kit: what the scene was seen to call on, and nothing that is only looked at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { DOOR, familyOf, namesOf, shut } from '../src/host/doors.ts';
import { ROOT } from '../src/host/server.ts';
import { aside, noted, unused, used } from '../src/page/used.ts';

const FAMILIES = ['life', 'people', 'wings', 'nature', 'places', 'things'], door = (f: string): string => path.join(ROOT, 'src/page', f, 'index.ts');

test('what is called through a door is noted, once, as a function and as a class; what is only looked at is not', () => {
  unused(); const twice = noted('things/twice', (n: number) => 2 * n), Box = noted('nature/Box', class { w: number; constructor(w: number) { this.w = w; } }), list = noted('wings/LIST', [1, 2]);
  assert.deepEqual(used(), []); assert.equal(twice(4), 8); assert.equal(twice(5), 10); const b = new Box(3); assert.equal(b.w, 3); assert.ok(b instanceof Box); assert.deepEqual(list, [1, 2]); assert.deepEqual(used(), ['nature/Box', 'things/twice']);
  unused(); assert.equal(aside(() => twice(1)), 2); assert.deepEqual(used(), [], 'a look aside does not count'); twice(1); assert.throws(() => aside(() => { new Box(1); throw new Error('no'); }), /no/); assert.deepEqual(used(), ['things/twice'], 'not even one that fails'); unused(); assert.deepEqual(used(), []);
});

test('a door that is shut gives every name the open one gives, and says plainly which part is missing', async () => {
  for (const f of FAMILIES) {
    const file = door(f); assert.ok(DOOR.test(file)); assert.equal(familyOf(file), f); const names = namesOf(file); assert.ok(names.length > 0, f); assert.ok(names.every(n => /^[\w$]+$/.test(n)), names.join());
    const open = Object.keys(await import(file) as object).sort(); assert.deepEqual([...names].sort(), open, `${f}: read from its text and as it is`);
    const closed = await import(`data:text/javascript,${encodeURIComponent(shut(file))}`) as Record<string, (() => void) & { missing?: boolean }>; assert.deepEqual(Object.keys(closed).sort(), open); assert.throws(() => closed[open[0]](), new RegExp(`without the part of the kit that describes it \\(${f}\\)`)); assert.equal(closed[open[0]].missing, true);
  }
  assert.deepEqual(readdirSync(path.join(ROOT, 'src/page'), { withFileTypes: true }).filter(d => d.isDirectory() && readdirSync(path.join(ROOT, 'src/page', d.name)).includes('index.ts') && !['geo', 'motion', 'physics', 'workers'].includes(d.name)).map(d => d.name).sort(), [...FAMILIES].sort(), 'no family is without its door');
});
