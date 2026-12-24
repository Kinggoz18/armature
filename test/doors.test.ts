// What an export takes along of the describing kit: what the scene was seen to call on, and nothing that is only looked at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as THREE from 'three';
import { DOOR, PLAIN, RULES_DOOR, along, familyOf, namesOf, shut } from '../src/host/doors.ts';
import { ROOT } from '../src/host/server.ts';
import { Arm } from '../src/page/arm.ts';
import { aside, noted, unused, used } from '../src/page/used.ts';
import * as CALLS from '../src/shared/calls.ts';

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
});

test('an export takes along what its scene went through, and what its program reaches for by name; a word that is only written in it is no such thing', async () => {
  const goes = async (program: string, calls: string[] = []): Promise<string> => { const g = await along(calls, program); return [...[...g.families].sort(), ...(g.rules ? ['rules'] : [])].join(' '); }, body = (code: string): string => `export default function (arm) { ${code} }`;
  // A few parts, whatever their variables are called, and names much else goes by.
  assert.equal(await goes(body(`const { part, shapes, geo } = arm.sdk, table = part('table', shapes.box(1, 1, 1)), lamp = [table], leaves = 3; arm.scene.fog = new Fog(0, 1); geo.sweep([[0, 0]], [[0, 0, 0]]); part('a room with a bed', table, lamp); /* photo(table) */`)), '');
  // Taken out between braces, as a member of something, in quotes; and the rules go with whatever a family makes.
  assert.equal(await goes(body('const { part, table: desk } = arm.sdk; part(); arm.onClick(() => desk());')), 'places rules'); assert.equal(await goes(body('const kit = arm.sdk; kit.body("cow");')), 'life rules'); assert.equal(await goes(body(`arm.sdk['human']('smith');`)), 'people rules'); assert.equal(await goes(body(`arm.sdk.look.outdoor({ time: 'day' });`)), 'nature rules');
  // What the rules make by themselves, by its other names as well.
  for (const code of ['arm.sdk.photo();', 'const { smoke } = arm.sdk; smoke("steam");', `arm.sdk.fog('morning');`, 'const { confetti } = arm.sdk; confetti();', 'arm.sdk.planet("earth");', 'arm.sdk.look.space();', 'arm.sdk.sweep("height", [1, 2], []);']) assert.equal(await goes(body(code)), 'rules', code);
  // What was seen when the scene was made counts, whatever the program says.
  assert.equal(await goes(body(''), ['nature/Nature']), 'nature rules'); assert.equal(await goes(body(''), ['rules/photo']), 'rules'); assert.equal(await goes(body('')), '');
});

test('the rules have a door too, and every call that is only behind it is known by its name', async () => {
  const file = path.join(ROOT, 'src/page/rules/index.ts'), whole = await import(file) as Record<string, new (arm: Arm) => object>, plain = await import(path.join(path.dirname(file), PLAIN.match(/from '([^']+)'/)![1])) as typeof whole; assert.ok(RULES_DOOR.test(file)); assert.ok(!DOOR.test(file)); assert.deepEqual(Object.keys(whole), ['Kit'], 'the plain kit is handed out for all that the door gives');
  const arm = new Arm({} as THREE.WebGLRenderer, 1), A = new whole.Kit(arm) as Record<string, unknown>, B = new plain.Kit(arm) as Record<string, unknown>, calls = (o: Record<string, unknown>): string[] => Object.keys(o).filter(k => typeof o[k] === 'function'), more = (a: Record<string, unknown>, b: Record<string, unknown>): string[] => calls(a).filter(k => !(k in b)).sort(); assert.ok(A instanceof plain.Kit, 'the one is the other with more to it');
  // One is the kit's own, and no call of a program's.
  assert.deepEqual(more(A, B).filter(k => k !== 'flowerOne'), [...Object.values(CALLS.FAMILIES).flat(), ...CALLS.RULES, 'sweep'].filter(k => !['outdoor', 'underwater'].includes(k)).sort());
  assert.deepEqual(more(A.look as Record<string, unknown>, B.look as Record<string, unknown>), [...CALLS.LIGHT].sort()); for (const k of CALLS.SEARCHING) assert.ok(k in A && !(k in B), k); for (const k of CALLS.SMOKES) assert.ok(k in A && !(k in B), k); assert.deepEqual(calls(B).filter(k => !(k in A)), [], 'and nothing is only in the plain one');
  // Each of them is noted where it is called, and what any kit has is not.
  const box = new THREE.BoxGeometry(1, 1, 1); unused(); for (const k of [A, B]) (k.part as (id: string, shape: THREE.BufferGeometry) => unknown)('box', box); assert.deepEqual(used(), []); (A.planet as (id: string) => unknown)('moon'); assert.deepEqual(used(), ['rules/planet']); unused();
});
