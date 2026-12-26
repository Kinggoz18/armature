// The movements that were read from clips as the window knows them: the figure of lines it draws, the bodies one is tried on, how they are kept and named; and the sizes of a part beside what was asked for. Plain Node: no
// browser and no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { figureOf } from '../src/host/figure.ts';
import { createLibrary } from '../src/app/library.ts';
import { sizesOf } from '../src/app/sizes.ts';
import { BODIES, tryOn } from '../src/app/tryon.ts';
import { syntaxAt } from '../src/host/syntax.ts';
import { putRight } from '../src/host/names.ts';
import { fourOf, twoOf } from '../src/shared/clip/asks.ts';
import { readTwo } from '../src/shared/clip/two.ts';
import { readFour } from '../src/shared/clip/four.ts';
import type { Movement } from '../src/shared/clip/movement.ts';
import { HOUND, RUN, TROT, WALK } from '../src/page/life/seen.ts';

const FILMS = JSON.parse(readFileSync(new URL('./fixtures/clip.json', import.meta.url), 'utf8')) as Record<string, { times: number[]; answers: string[] }>, crop = { x: 0, y: 0, scale: 1 }, sets = (n: string) => FILMS[n].answers.map((a, k) => [a, FILMS[n].times.slice(3 * k, 3 * k + 3).map(t => ({ t, crop }))] as const);
const walk = readTwo(sets('walk').flatMap(([a, s]) => twoOf(a, s)), { name: 'walk', what: 'a woman, walks forward', loops: true }).movement, jump = readTwo(sets('jump').flatMap(([a, s]) => twoOf(a, s)), { name: 'jump', loops: false }).movement;
const four = (n: string, height: number): Movement => readFour(sets(n).flatMap(([a, s]) => fourOf(a, s)), { name: n, what: `a ${n}, goes`, height, known: { hound: HOUND, run: RUN, trot: TROT, walk: WALK } }).movement, elephant = four('elephant', 2.6), hound = four('hound', 0.7);

test('a movement is drawn as lines: a whole body, on the ground, that comes round and says which foot stands when', () => {
  for (const [m, n, feet] of [[walk, 17, 2], [jump, 17, 2], [elephant, 31, 4], [hound, 31, 4]] as const) {
    const f = figureOf(m), y = f.frames.flatMap(p => p.filter((_, i) => i % 3 === 1)), used = new Set(f.lines.flatMap(l => l.points)); assert.ok(f.frames.length >= 24 && f.frames.every(p => p.length === f.frames[0].length && p.every(Number.isFinite)), m.name); assert.ok(f.frames[0].length / 3 >= n && [...used].every(i => i < f.frames[0].length / 3), `${m.name}: every line runs through points that are there`);
    assert.ok(used.has(f.head.point), `${m.name}: the head sits on the neck`); assert.ok(Math.min(...y) > -0.05 && Math.min(...y) < 0.08, `${m.name}: its lowest is ${Math.min(...y)}`); assert.ok(Math.max(...y) > 0.85 && Math.max(...y) < 1.7, `${m.name}: its highest is ${Math.max(...y)}`); assert.equal(f.stands.length, feet); assert.ok(JSON.stringify(f).length < 60_000);
    for (const s of f.stands) for (const [a, b] of s.spans) assert.ok(a >= -1e-3 && a <= 1 && b > a && b - a < 1.001, `${m.name} ${s.foot}: ${a} to ${b}`);
    // One moment is close to the next, and the last to the first where it comes round.
    const far = (p: number[], q: number[]): number => Math.max(...p.map((v, i) => Math.abs(v - q[i]))), steps = f.frames.slice(1).map((p, i) => far(p, f.frames[i])); if (f.loops) steps.push(far(f.frames[0], f.frames[f.frames.length - 1])); assert.ok(Math.max(...steps) < 0.32, `${m.name}: something leaps by ${Math.max(...steps).toFixed(2)} from one moment to the next`);
  }
  // A foot that stands is low, and who goes somewhere has it go back under them.
  const f = figureOf(elephant), foot = (s: number, i: number): number => f.frames[i % 48][3 * f.lines.filter(l => l.side === (s % 2 ? 'right' : 'left'))[s < 2 ? 0 : 1].points.at(-1)! + 1]; for (const s of [0, 1, 2, 3]) { const [a, b] = f.stands[s].spans[0], mid = Math.round(((a + b) / 2) * 48); assert.ok(foot(s, mid) < 0.03, `${f.stands[s].foot} hangs ${foot(s, mid)} high in the middle of its step`); }
  assert.ok(f.travel > 1 && f.travel < 1.8 && figureOf(jump).travel === 0 && figureOf(walk).travel > 0.4);
});

test('a movement is tried on bodies that go on as many legs, by programs that are whole as they stand', async () => {
  for (const [m, legs] of [[walk, 'two'], [hound, 'four']] as const) for (const b of BODIES.filter(b => b.for === legs)) { const code = tryOn(m, b.id); assert.equal(await syntaxAt(code), '', b.id); assert.match(code, new RegExp(`"${m.name}"`)); assert.doesNotMatch(code, /MOVE\b|NAME\b/); const r = await putRight(code); assert.equal(r.code, code, `${b.id}: ${r.said.join('; ')}`); }
  assert.throws(() => tryOn(hound, 'person'), /no such body for an animal on four: dog, tiger, sheep, elephant/); assert.throws(() => tryOn(walk, '../x'), /no such body/);
});

test('movements are kept under names of their own, and go when they are deleted', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'library-')); mkdirSync(path.join(dir, 'movements'), { recursive: true }); try {
    writeFileSync(path.join(dir, 'movements', 'walk.json'), JSON.stringify(walk)); writeFileSync(path.join(dir, 'movements', 'walk.png'), 'png'); writeFileSync(path.join(dir, 'movements', 'elephant.json'), JSON.stringify(elephant));
    const l = createLibrary({ host: null as never, connections: { view: () => [], info: () => null, client: () => { throw new Error('nobody'); } } as never, workDir: dir, alone: w => w() }), at = (n: string): boolean => existsSync(path.join(dir, 'movements', n));
    assert.deepEqual(l.list().map(m => [m.name, m.body, m.what, m.strip]).sort(), [['elephant', 'four', 'A elephant goes', false], ['walk', 'two', 'A woman walks forward', true]]); assert.equal(l.figure('elephant').body, 'four'); assert.equal(l.figure('elephant'), l.figure('elephant'), 'worked out once');
    assert.equal(l.rename('walk', 'Ada, strolling!'), 'ada-strolling'); assert.ok(at('ada-strolling.json') && at('ada-strolling.png') && !at('walk.json') && !at('walk.png')); assert.equal(JSON.parse(readFileSync(path.join(dir, 'movements', 'ada-strolling.json'), 'utf8')).name, 'ada-strolling'); assert.throws(() => l.rename('ada-strolling', 'Elephant'), /already/); assert.throws(() => l.rename('ada-strolling', '  '), /give it a name/);
    for (const n of ['walk', '../elephant', '', undefined]) assert.throws(() => l.get(n), /no longer there/); l.remove('elephant'); assert.deepEqual(l.names(), ['ada-strolling']);
    // A film is taken in whole or not at all, and only one that is a film.
    const some = async function* (...parts: string[]): AsyncGenerator<Uint8Array> { for (const p of parts) yield Buffer.from(p); }, got = await l.takeClip(some('a', 'bc'), 'My Dog.MOV'); assert.match(got.clip, /^[0-9a-f]{24}\.mov$/); assert.equal(readFileSync(path.join(dir, 'clips', got.clip), 'utf8'), 'abc'); await assert.rejects(l.takeClip(some('x'), 'dog.txt'), /read from a film/); await assert.rejects(l.takeClip(some(), 'dog.mp4'), /empty/); assert.equal(readdirSync(path.join(dir, 'clips')).length, 1);
    assert.equal(l.checkClip(undefined), null); assert.deepEqual(l.checkClip({ clip: got.clip, name: 'dog', from: 1, to: 'x', who: ' the dog ' }), { file: path.join(dir, 'clips', got.clip), name: 'dog', from: 1, to: undefined, who: 'the dog' }); for (const c of [{ clip: '../../a.mp4' }, { clip: `${'0'.repeat(24)}.mp4` }, {}]) assert.throws(() => l.checkClip(c), /attach it again/); assert.throws(() => l.read(null, 'x'), /attach a clip first/); assert.throws(() => l.read({ clip: got.clip }, 'nobody'), /choose a model first/); assert.equal(l.reading(), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('what was asked of a part stands beside what it measures', () => {
  const s = sizesOf([{ text: 'size(shelf_pin: 30 x any x 92 mm)', ok: true, detail: 'it measures 30.00 x 8.00 x 92.00 mm' }, { text: 'pieces(shelf_pin: one)', ok: true, detail: 'closed, in one piece' }, { text: 'hole(shelf_pin: 6 mm at [0, 57.5, 0], along y)', ok: false, detail: 'it is 14.60 mm deep and 15.00 was asked for' }, { text: 'fits(lid in box, 0.2 mm of play)', ok: true, detail: 'it goes in with 0.20 mm all round' }, { text: 'inside(cat, basket)', ok: true, detail: 'yes' }],
    ['shelf_pin: 30.00 x 8.00 x 92.00 mm, 6.99 cm3, walls from 3.75 mm, stands on 895 mm2', 'shelf_pin is made of, in mm: + round form: x -50 to 50', 'the light is soft'])!;
  assert.deepEqual(s.rows.map(r => [r.part, r.what, r.where, r.asked, r.measured, r.ok]), [['shelf_pin', 'Overall size', '', '30 × any × 92 mm', '30.00 × 8.00 × 92.00 mm', true], ['shelf_pin', 'Pieces', '', 'One', 'Closed, in one piece', true], ['shelf_pin', 'Hole', 'at 0, 57.5, 0, along y', '6 mm', '14.60 mm deep and 15.00 was asked for', false], ['lid', 'Fit in box', '', '0.2 mm of play', 'it goes in with 0.20 mm all round', true]]);
  assert.deepEqual(s.told, [{ part: 'shelf_pin', text: '30.00 × 8.00 × 92.00 mm, 6.99 cm³, walls from 3.75 mm, stands on 895 mm²' }]); assert.equal(sizesOf([{ text: 'inside(cat, basket)', ok: true }], []), null, 'a scene that is no part has no sizes'); assert.equal(sizesOf(undefined, 'x'), null);
});
