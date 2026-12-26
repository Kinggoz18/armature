// A movement read from a clip: what a model marked is made into one movement, and that is put on a body. Plain Node: no browser and no model. The marks are ones that Sonnet 5.6 gave (test/fixtures/clip.json), of
// people whose joints are known and of photographs from 1887.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { fourOf, twoOf, twoAsk, wholeAsk, wholeOf } from '../src/shared/clip/asks.ts';
import { readTwo, roundOf } from '../src/shared/clip/two.ts';
import { readFour } from '../src/shared/clip/four.ts';
import { played, type V3 } from '../src/shared/clip/play.ts';
import { calmed, median, quantile, wave, waves, wrap } from '../src/shared/clip/sums.ts';
import { asking, toldOf } from '../src/shared/clip/told.ts';
import { isMovement, type Movement, type WayName } from '../src/shared/clip/movement.ts';
import { HOUND, RUN, TROT, WALK } from '../src/page/life/seen.ts';
import { sizesOf, bonesOf, type PoseSpec } from '../src/page/people/bones.ts';
import { likeOf } from '../src/page/people/like.ts';
import { momentOf, moveOf, paced } from '../src/page/life/moves.ts';
import { bonesOf as animalOf, type Build } from '../src/page/life/bones.ts';
import { Stride } from '../src/page/life/stride.ts';
import { measured } from '../src/page/life/facts.ts';
import type { FourMarks } from '../src/shared/clip/asks.ts';
import { driven } from '../src/page/acted.ts';
import { partOf } from '../src/page/joints.ts';
import { Eyes, KEEN, KNOWN, offOf } from '../src/host/eye.ts';
import { isClip } from '../src/host/clip.ts';
import { linesOf, slug } from '../src/host/movement.ts';
import { keepMovement, readMovements } from '../src/host/harness.ts';

interface Film { times: number[]; answers: string[]; truth?: Record<string, [number, number, number][]> }
const FILMS = JSON.parse(readFileSync(new URL('./fixtures/clip.json', import.meta.url), 'utf8')) as Record<'walk' | 'jump' | 'hound' | 'cat' | 'camel' | 'elephant', Film>, known = { hound: HOUND, run: RUN, trot: TROT, walk: WALK }, whole = { x: 0, y: 0, scale: 1 };
const sets = (f: Film): { t: number; crop: typeof whole }[][] => f.answers.map((_, k) => f.times.slice(3 * k, 3 * k + 3).map(t => ({ t, crop: whole }))), two = (n: 'walk' | 'jump') => FILMS[n].answers.flatMap((a, k) => twoOf(a, sets(FILMS[n])[k])), four = (n: 'hound' | 'cat' | 'camel' | 'elephant') => FILMS[n].answers.flatMap((a, k) => fourOf(a, sets(FILMS[n])[k]));
const deg = (r: number): number => (r * 180) / Math.PI, near = (a: number, b: number): number => Math.abs(wrap(a - b + 0.5) - 0.5), size = sizesOf({ height: 1.86, age: 40, woman: 0, shoulders: 1, chest: 1, waist: 1, hips: 1, muscle: 0.4, fat: 0.3, legs: 1, neck: 1 }), base: PoseSpec = { name: 'stand', spine: {}, head: {}, arms: [{}, {}], legs: [{}, {}] };
/** How far each bone that was read is from where it really pointed, in degrees, whichever way they faced. */
function offs(m: Movement, f: Film): number[] {
  const T = f.truth!, P = played(m), S: [WayName, string, string][] = [['upper-right', 'shoulder-right', 'elbow-right'], ['fore-right', 'elbow-right', 'wrist-right'], ['upper-left', 'shoulder-left', 'elbow-left'], ['fore-left', 'elbow-left', 'wrist-left'], ['thigh-right', 'hip-right', 'knee-right'], ['shin-right', 'knee-right', 'ankle-right'], ['thigh-left', 'hip-left', 'knee-left'], ['shin-left', 'knee-left', 'ankle-left']];
  const at = (yaw: number): number[] => { const c = Math.cos(yaw), s = Math.sin(yaw); return S.flatMap(([w, a, b]) => f.times.map((t, i) => { const p = T[a][i], q = T[b][i], v = new THREE.Vector3(q[0] - p[0], p[1] - q[1], q[2] - p[2]).normalize(), g = P.way(w, (t - f.times[0]) / m.seconds); return deg(Math.acos(Math.max(-1, Math.min(1, (v.x * c + v.z * s) * g[0] + v.y * g[1] + (-v.x * s + v.z * c) * g[2])))); })); };
  let best = at(0); for (let y = -180; y < 180; y += 5) { const o = at((y * Math.PI) / 180); if (median(o) < median(best)) best = o; } return best;
}

test('what a model answers is read as it is meant, and what is no answer is not', () => {
  const w = wholeOf('who: a brown dog\nlegs: four\ndoes: **runs to the right**\nagain: yes\nfrom: 2\nto: 9\nseen from: its right side\ncamera: moves along\nheight: 0.6 m\n1: 10 20 40 80\nPicture 2: 12, 20, 44, 80\n3: 90 20 40 80\n12: 10 10 20 20', 10)!;
  assert.deepEqual([w.who, w.legs, w.does, w.loops, w.from, w.to, w.still, w.height], ['a brown dog', 'four', 'runs to the right', true, 2, 9, false, 0.6]); assert.deepEqual([...w.boxes.keys()], [1, 2], 'a box whose right side lies left of its left one is none, and there is no twelfth picture'); assert.deepEqual(w.boxes.get(2), [0.12, 0.2, 0.44, 0.8]); assert.equal(wholeOf('I cannot see anybody in these pictures.', 10), null);
  // One model told where a camel was on the whole sheet of nine: it is brought back into each picture. Boxes that are said as they should be stay.
  const sheet = 'who: a camel\nlegs: four\ndoes: walks\nagain: yes\nfrom: 1\nto: 9\n1: 6 3 32 31\n2: 36 3 66 31\n3: 70 3 99 30\n4: 2 36 32 64\n5: 37 36 64 64\n6: 70 36 97 64\n7: 3 70 31 97\n8: 36 70 65 98\n9: 69 71 99 98', s = wholeOf(sheet, 9, 3)!; assert.deepEqual(s.boxes.get(5)!.map(v => Math.round(100 * v)), [11, 8, 92, 92]); assert.deepEqual(s.boxes.get(9)!.map(v => Math.round(100 * v)), [7, 13, 97, 94]); assert.deepEqual(wholeOf(sheet, 9, 1)!.boxes.get(5), [0.37, 0.36, 0.64, 0.64]); assert.deepEqual(wholeOf(sheet.replace('9: 69 71 99 98', '9: 10 20 90 95'), 9, 3)!.boxes.get(5), [0.37, 0.36, 0.64, 0.64], 'one that lies elsewhere, and they were meant as they were said');
  const said = 'picture 1\n**head**: top 10 20 3, nose 12 24 9?, neck 10 40 0\nright arm: shoulder 5 45 2, elbow 4 60 1, wrist 3 75 -4\nleft arm: shoulder 15 45 -2, elbow 16 60 -1, wrist 17 75 4\nright leg: hip 8 80 1, knee 8 100 2, ankle 8 120 0, toe 12 124 5\nleft leg: hip 12 80 -1, knee 12 100 2, ankle 12 120 0, toe 16 124 5\npicture 7\nhead: top 1 1 1', [m, ...more] = twoOf(said, [{ t: 0.5, crop: { x: 100, y: 200, scale: 2 } }]);
  assert.equal(more.length, 0); assert.deepEqual(m.at['wrist-right'], [101.5, -237.5, -2], 'marks of a crop are brought back into the picture it was cut from, and up is up'); assert.deepEqual(m.unsure, ['nose']); assert.equal(twoOf('picture 1\nhead: top 1 1', [{ t: 0, crop: whole }]).length, 0, 'a head alone is nobody');
  assert.match(twoAsk([[560, 640], [560, 640]], 'the tall one'), /2 pictures are moments[^]*Each is 560 wide and 640 high[^]*Marked is the tall one/); assert.match(wholeAsk(3, [0, 0.5, 1], 'the girl in red'), /1: 0\.00 s, 2: 0\.50 s, 3: 1\.00 s[^]*Meant is this one: the girl in red/);
});

test('the arithmetic: a round is found, a curve comes round, and what shakes is calmed while what is quick stays so', () => {
  const t = Array.from({ length: 24 }, (_, i) => i * 0.11 + 0.02 * Math.sin(5 * i)), f = (x: number): number => Math.sin((2 * Math.PI * x) / 0.83) + 0.5 * Math.cos((4 * Math.PI * x) / 0.83), r = roundOf(t, [t.map(f), t.map(x => f(x + 0.2))], 0.6, 2.2)!; assert.ok(Math.abs(r.seconds - 0.83) < 0.008 && r.left < 0.05, `found ${r.seconds}`);
  assert.ok(roundOf(t, [t.map(x => x * x), t.map(x => Math.exp(-x))], 0.6, 1.6)!.left > 0.3, 'what only goes on does not come round'); const c = waves([0, 0.2, 0.4, 0.6, 0.8], [1, 2, 1.5, 0, 0.4], [1, 1, 1, 1, 1], 1, 1e-6); assert.ok(Math.abs(wave(c, 0) - wave(c, 1)) < 1e-9);
  let s = 3; const shake = (): number => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.12, clean = t.map(x => (x < 1.2 ? 0 : x < 1.42 ? (x - 1.2) / 0.22 : 1)), seen = clean.map(v => v + shake()), [calm] = calmed(t, [seen], t.map(() => 1)), far = (l: number[]): number => Math.sqrt(l.reduce((a, v, i) => a + (v - clean[i]) ** 2, 0) / l.length); assert.ok(far(calm) <= far(seen) * 1.05); assert.ok(Math.max(...calm) - Math.min(...calm) > 0.85, 'a quick step is still a step');
});

test('a walk comes back from marks as it was: its round, its feet and the way every bone points', () => {
  const r = readTwo(two('walk'), { name: 'walk', loops: true }), m = r.movement; assert.ok(isMovement(m) && isMovement(JSON.parse(JSON.stringify(m)))); assert.ok(m.loops && Math.abs(m.seconds - 1.065) < 0.02, `once round in ${m.seconds} s, and it was 1.065`); assert.ok(r.changed > 0, 'in three of these pictures the legs had been taken for one another');
  const o = offs(m, FILMS.walk); assert.ok(median(o) < 9 && quantile(o, 0.9) < 26, `bones are off by ${median(o).toFixed(1)} degrees`); const [a] = m.stands!.right, [b] = m.stands!.left; assert.ok(m.stands!.right.length === 1 && m.stands!.left.length === 1 && a[1] - a[0] > 0.45 && a[1] - a[0] < 0.66); assert.ok(near(a[0], b[0]) > 0.42, 'one foot after the other, half a round apart');
  const goes = m.hips![3 * (m.moments - 1) + 2]; assert.ok(goes > 0.55 && goes < 0.9, `a stride of ${goes.toFixed(2)} heights`); assert.match(toldOf(m), /over and over, once round in 1\.0\d s, going ahead/); assert.match(asking(m), /human\('\.\.\.', \{ \.\.\., move: \{ like: 'walk', along:/);
});

test('a jump is done once: down, up off the ground, and down again on both feet', () => {
  const m = readTwo(two('jump'), { name: 'jump', loops: false }).movement; assert.ok(!m.loops && m.seconds > 1.5 && m.seconds < 1.8); const up = m.lift!.map((v, i) => (v > 0.02 ? i / (m.moments - 1) : -1)).filter(v => v >= 0), top = Math.max(...m.lift!); assert.ok(up[0] > 0.44 && up[up.length - 1] < 0.76 && top > 0.11 && top < 0.21, `off the ground from ${up[0]} to ${up[up.length - 1]}, ${top} high`); assert.ok(median(offs(m, FILMS.jump)) < 9);
  for (const s of ['right', 'left'] as const) { assert.equal(m.stands![s].length, 2); assert.ok(m.stands![s][0][0] === 0 && m.stands![s][1][1] === 1); }
});

test('on somebody else the bones keep their length, a foot that stands does not slide, and what is done once ends where it began', () => {
  const say = (t: string): never => assert.fail(t), blink = (): number => 0; for (const [n, loops] of [['walk', true], ['jump', false]] as const) {
    const m = readTwo(two(n), { name: n, loops }).movement, g = likeOf(m, {}, size, 1, [0, 0, 0], 0, base, 3, blink, say), at = (t: number) => { const q = g.at(t); return { q, b: bonesOf(size, q.pose, 3) }; }, N = 240, dt = g.seconds / N, H = size.height; let slid = 0, deep = 0, long = 0;
    for (let i = 0; i < N; i++) { const a = at(i * dt), c = at((i + 1) * dt); for (const s of [0, 1] as const) {
      const L = a.b.legs[s]; long = Math.max(long, Math.abs(Math.hypot(...L.hip.map((v, k) => v - L.knee[k])) - (size.hip - size.knee)), Math.abs(Math.hypot(...L.ankle.map((v, k) => v - L.knee[k])) - (size.knee - size.ankle)));
      const ball = (b: typeof a.b): THREE.Vector3 => { const l = b.legs[s], f = l.foot; return new THREE.Vector3(...l.ankle).addScaledVector(new THREE.Vector3(...f[1]), -size.ankle).addScaledVector(new THREE.Vector3(...f[2]), 0.5 * size.foot); }, p = ball(a.b), r = ball(c.b); deep = Math.min(deep, p.y);
      // Somebody who walks on the spot has the ground go back under them, as fast as they go.
      if (!loops && p.y < 0.004 && r.y < 0.004 && i * dt < m.seconds) slid = Math.max(slid, Math.hypot(p.x - r.x, p.z - r.z) / dt / H);
    } }
    assert.ok(long < 0.006 * H, `${n}: a bone is ${(1000 * long).toFixed(1)} mm longer or shorter than it is`); assert.ok(deep > -0.012 * H, `${n}: a foot goes ${(-1000 * deep).toFixed(0)} mm into the ground`); if (!loops) assert.ok(slid < 0.35, `${n}: a foot that stands slides at ${slid.toFixed(2)} heights a second`);
    const s0 = at(0).b, s1 = at(g.seconds - 1e-6).b; assert.ok(g.closed); for (const s of [0, 1] as const) { assert.ok(Math.hypot(...s0.arms[s].wrist.map((v, k) => v - s1.arms[s].wrist[k])) < 0.02 * H, `${n}: the hands are back where they began`); assert.ok(Math.hypot(...s0.legs[s].ankle.map((v, k) => v - s1.legs[s].ankle[k])) < 0.02 * H, `${n}: and the feet`); }
    // The next round is like the first, also of what is done once: shown for long, it does not stop where it ended.
    const x0 = at(0.4 * m.seconds).b, x1 = at(g.seconds + 0.4 * m.seconds).b; for (const s of [0, 1] as const) assert.ok(Math.hypot(...x0.arms[s].wrist.map((v, k) => v - x1.arms[s].wrist[k])) < 1e-3 * H, `${n}: in its second round it does the same again`);
  }
  // Along a way they get there, and a foot that stands stays on its place of the ground.
  const m = readTwo(two('walk'), { name: 'walk', loops: true }).movement, g = likeOf(m, { along: [[0, 0], [0, 6]] }, size, 1, [0, 0, 0], 0, base, 3, blink, say), foot = (t: number, s: 0 | 1): V3 => { const q = g.at(t), b = bonesOf(size, q.pose, 3), l = b.legs[s], c = Math.cos(q.root!.yaw), n = Math.sin(q.root!.yaw), a = l.ankle; return [q.root!.x + a[0] * c + a[2] * n, a[1], q.root!.z - a[0] * n + a[2] * c]; };
  assert.ok(!g.closed && Math.abs(g.at(g.seconds).root!.z - 6) < 0.05); let slip = 0; const rounds = g.seconds / (m.seconds * Math.sqrt(1.86 / 1.72)), one = g.seconds / Math.round(rounds); for (const s of [0, 1] as const) for (const [a, b] of m.stands![s ? 'left' : 'right']) { const A = foot((1 + a + 0.3 * (b - a)) * one, s), B = foot((1 + a + 0.55 * (b - a)) * one, s); slip = Math.max(slip, Math.hypot(A[0] - B[0], A[2] - B[2])); } assert.ok(slip < 0.05, `a foot slides ${(100 * slip).toFixed(1)} cm while it stands`);
});

test('the hound of 1887 comes out like the one that was read by hand, and half a stride of a camel is enough', () => {
  const h = readFour(four('hound'), { name: 'hound', height: 0.7, known }).movement, g = h.gait!; assert.ok(Math.abs(h.seconds - 0.31) < 0.02 && g.stride > 4.2 && g.stride < 8.2, `${h.seconds} s and ${g.stride} heights a stride`);
  const rhythm = (['fore', 'hind'] as const).flatMap(l => [0, 1].map(i => g.middle[l][i] - HOUND.middle[l][i])), shift = rhythm[0]; for (const r of rhythm) assert.ok(near(r, shift) < 0.13, 'the feet come down one after the other as they did'); assert.ok(g.held.fore < 0.24 && g.held.hind < 0.24, 'a runner is hardly ever on the ground');
  const c = readFour(four('camel'), { name: 'camel', height: 1.9, known }).movement, k = c.gait!; assert.ok(c.seconds > 1.1 && c.seconds < 1.45, `once round in ${c.seconds} s, of which ${FILMS.camel.times.at(-1)} are to be seen`); assert.ok(near(k.middle.fore[0], k.middle.fore[1]) > 0.42 && near(k.middle.hind[0], k.middle.hind[1]) > 0.42); for (const s of [0, 1]) { const after = wrap(k.middle.fore[s] - k.middle.hind[s]); assert.ok(after > 0.05 && after < 0.32, 'it ambles: a foreleg soon after the hind one of its own side'); } assert.ok(k.held.fore > 0.5 && k.held.hind > 0.5);
  const cat = readFour(four('cat'), { name: 'cat', height: 0.25, known }).movement; assert.ok(Math.abs(cat.seconds - 0.354) < 0.04 && cat.gait!.stride > 2.4 && cat.gait!.stride < 5.4); assert.throws(() => readFour(four('cat').slice(0, 4), { known }), /fewer than six/);
  // Slowed down four times it is still the same run, and is said to have been slowed.
  const slow = readFour(four('hound').map(m => ({ ...m, t: m.t * 4 })), { height: 0.7, known }).movement; assert.ok(slow.seconds < 0.5 && slow.read.slowed! > 2.5);
});

const animal = (height: number, feet: Build['legs']['feet'], length: number): Build => ({ height, trunk: { length, deep: 0.44, wide: 0.26, waist: 0.85, rump: 0, hump: 0, humpAt: 0, humps: 0, belly: 0, pitch: 0 }, neck: { length: 0.42, thick: 0.15, rise: 35 }, legs: { thick: 0.07, feet, sprawl: 0, pairs: 2, fore: 1 } });
/** An animal that goes with a gait that is known, marked with a little noise: `per` pictures of each stride. */
function drawn(gait: keyof typeof known, b: Build, per: number, seconds: number): FourMarks[] {
  let q = 5; const r = (): number => (q = (q * 16807) % 2147483647) / 2147483647, off = (): number => 0.02 * Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()), seen = known[gait], H = b.height, L = b.trunk.length * H, s = new Stride(animalOf(b, 'stand'), { stride: seen.stride, duty: { fore: seen.held.fore, hind: seen.held.hind }, much: 1, supple: 1, seen, reach: 1.05 } as never);
  return Array.from({ length: Math.round(1.8 * per) }, (_, i) => { const u = i / per, B = s.at(u % 1).bones, at: Record<string, [number, number]> = {}, put = (j: string, v: { y: number; z: number }): void => { at[j] = [100 * (v.z / H + off()), 100 * (v.y / H + off())]; }; for (const l of B.legs) for (const [j, v] of [[l.fore ? 'shoulder' : 'hip', l.root], [l.fore ? 'elbow' : 'knee', l.bend], [l.fore ? 'wrist' : 'heel', l.ankle], ['paw', l.ball], ['toe', l.foot]] as const) put(`${l.fore ? 'fore' : 'hind'}-${l.side > 0 ? 'far' : 'near'}-${j}`, v);
    for (const [j, z, y] of [['croup', -0.42, 0.98], ['loin', -0.15, 0.97], ['back', 0.1, 0.97], ['withers', 0.4, 1], ['tail0', -0.5, 0.88]] as const) put(j, B.trunk(z * L, y * H)); const w = B.trunk(0.4 * L, H); put('skull', { z: w.z + 0.35 * H, y: w.y + 0.25 * H }); put('nose', { z: w.z + 0.6 * H, y: w.y + 0.12 * H }); return { t: u * seconds, at, unsure: [] } as unknown as FourMarks; });
}
test('a gait that is known comes back from an animal that was drawn with it: how long, how far, and which foot when', () => {
  for (const [gait, b, seconds] of [['hound', animal(0.66, 'paws', 1.05), 0.31], ['trot', animal(0.55, 'paws', 1.2), 0.5], ['walk', animal(1.9, 'cloven', 0.9), 1.3]] as const) for (const per of [7, 12]) { const m = readFour(drawn(gait, b, per, seconds), { height: b.height, known }).movement, g = m.gait!, w = known[gait]; assert.ok(Math.abs(m.seconds / seconds - 1) < 0.03, `${gait}: ${m.seconds} s and not ${seconds}`); assert.ok(Math.abs(Math.log(g.stride / w.stride)) < 0.22, `${gait}, ${per} pictures a stride: ${g.stride.toFixed(2)} heights and not ${w.stride}`); const shift = g.middle.fore[0] - w.middle.fore[0]; for (const l of ['fore', 'hind'] as const) for (const s of [0, 1]) { const off = near(g.middle[l][s] - w.middle[l][s], shift); assert.ok(off < 1.15 / per, `${gait}, ${per} pictures a stride: a ${l} foot stands ${off.toFixed(2)} of a stride too early or too late, and one picture is ${(1 / per).toFixed(2)}`); } }
});

test('a shoulder and a hip that were marked along with the near legs make no difference between near and far feet', () => {
  // Seen from the side it is the near ones that are marked, and people and models alike let them go a little way with the leg.
  const b = animal(1.9, 'cloven', 0.9), marks = drawn('walk', b, 14, 1.3); for (const m of marks) for (const [l, j] of [['fore', 'shoulder'], ['hind', 'hip']] as const) { const r = m.at[`${l}-near-${j}`], p = m.at[`${l}-near-paw`]; if (r && p) { r[0] += 0.2 * (p[0] - r[0]); const far = m.at[`${l}-far-${j}`]; if (far) { far[0] = r[0]; far[1] = r[1]; } } }
  const g = readFour(marks, { height: b.height, known }).movement.gait!; assert.ok(Math.abs(Math.log(g.stride / known.walk.stride)) < 0.2, `its stride is ${g.stride} and not ${known.walk.stride}`); for (const l of ['fore', 'hind'] as const) { assert.ok(near(g.middle[l][0] - g.middle[l][1], 0.5) < 1e-3, `the two ${l} legs step by turns: ${g.middle[l]}`); assert.ok(Math.abs(g.held[l] - known.walk.held[l]) < 0.09, `a ${l} foot stands ${g.held[l]} of a stride and not ${known.walk.held[l]}`); }
  // The back of who walks goes up and down with every step, not once in a stride.
  assert.ok([...g.back, g.hip, g.shoulder].every(c => !c[1] && !c[2]));
});

test('an elephant walks as it was photographed: on straight legs, with a level back, and a stride as long as it was', () => {
  // Measured by hand on the twenty-four pictures of plate 733: a stride of 1.27 of its height, each foot on the ground for a little more than half of it, and the back level within a fiftieth.
  const m = readFour(four('elephant'), { name: 'walk', height: 2.6, known }).movement, g = m.gait!; assert.ok(Math.abs(m.seconds / 1.785 - 1) < 0.03, `${m.seconds} s a stride`); for (const [l, a, b] of [['fore', 0.842, 0.34], ['hind', 0.64, 0.155]] as const) { assert.ok(near(g.middle[l][0], a) < 0.04 && near(g.middle[l][1], b) < 0.04, `the ${l} feet stand about ${g.middle[l]}`); assert.ok(g.held[l] > 0.5 && g.held[l] < 0.67, `a ${l} foot stands for ${g.held[l]}`); }
  const it = measured('elephant', { body: 5.2, height: 3.1, weight: 5200 }, 'pads', { nosed: true })!, t = it.torso!; assert.ok(t.length > 0.95 && t.length < 1.15 && t.deep! > 0.5 && t.deep! < 0.62, `its trunk is ${t.length.toFixed(2)} heights long and ${t.deep!.toFixed(2)} deep`);
  const b: Build = { height: 3.1, trunk: { length: t.length, deep: t.deep!, wide: t.wide!, waist: 1.05, rump: 0, hump: 0, humpAt: 0, humps: 0, belly: 0.4, pitch: 0 }, neck: { length: 0.26, thick: 0.3, rise: 14 }, legs: { thick: it.legs!.thick, feet: 'pads', sprawl: 0, pairs: 2, fore: 1 } }, H = b.height, mv = paced(moveOf('it', { like: 'walk', movement: m }, H, [0, 0, 0], 0)!, b), one = mv.seconds / mv.strides, high: number[] = [], bent: number[] = []; assert.ok(mv.stride > 1.1 && mv.stride < 1.4, `a stride of ${mv.stride.toFixed(2)} heights`);
  for (let i = 0; i < 48; i++) { const q = momentOf(mv, (i / 48) * one, b, 'stand', 0).bones; high.push(q.trunk(0, H).y / H); let down = 0; for (const l of q.legs) { assert.ok(l.foot.y < 0.16 * H && l.foot.y > -0.005 * H, `a foot is ${(l.foot.y / H).toFixed(2)} heights over the ground`); if (l.foot.y > 0.004 * H) continue; down++; const u = l.root.clone().sub(l.bend), w = l.ankle.clone().sub(l.bend); u.x = w.x = 0; bent.push(deg(u.angleTo(w))); } assert.ok(down >= 2, 'two feet at least are on the ground'); }
  assert.ok(Math.max(...high) - Math.min(...high) < 0.03 && Math.min(...high) > 0.98, `its back is between ${Math.min(...high).toFixed(3)} and ${Math.max(...high).toFixed(3)}`); assert.ok(bent.reduce((a, v) => a + v, 0) / bent.length > 148 && Math.min(...bent) > 130, `a leg it stands on is bent to ${Math.min(...bent).toFixed(0)} degrees`);
});

test('of two leaps that are not alike one is taken, and not something between them', () => {
  const r = readFour(four('cat'), { height: 0.25, known }); assert.ok(r.one && r.one[1] - r.one[0] < 0.45, 'one leap'); assert.ok(r.movement.read.off < 3.2 && r.movement.gait!.stride > 2.8 && r.movement.gait!.stride < 5.4, JSON.stringify(r.movement.read)); assert.equal(readFour(four('camel'), { height: 1.9, known }).one, undefined, 'one step of a walk is like the next');
});

test('an animal of another build takes the stride over: as far as its legs reach, and never into the ground', () => {
  for (const [film, b] of [['camel', animal(1.5, 'cloven', 1.1)], ['cat', animal(0.6, 'paws', 1.2)], ['hound', animal(0.3, 'paws', 1.4)]] as const) {
    const m = readFour(four(film), { name: film, height: film === 'camel' ? 1.9 : film === 'cat' ? 0.25 : 0.7, known }).movement, mv = paced(moveOf('it', { like: film, movement: m }, b.height, [0, 0, 0], 0)!, b), one = mv.seconds / mv.strides; assert.ok(mv.stride > 0.55 * m.gait!.stride, `${film}: its strides are ${mv.stride.toFixed(2)} heights and were ${m.gait!.stride}`); let low = 0, stretched = 0; const first = momentOf(mv, 0, b, 'stand', 0).bones.legs.map(l => [l.root.distanceTo(l.bend), l.bend.distanceTo(l.ankle), l.ankle.distanceTo(l.foot)]);
    for (let i = 0; i < 80; i++) { const q = momentOf(mv, (i / 80) * one, b, 'stand', 0).bones; q.legs.forEach((l, k) => { low = Math.min(low, l.foot.y); [l.root.distanceTo(l.bend), l.bend.distanceTo(l.ankle), l.ankle.distanceTo(l.foot)].forEach((v, j) => { stretched = Math.max(stretched, Math.abs(v / first[k][j] - 1)); }); }); } assert.ok(low > -0.01 * b.height, `${film}: a foot is ${low} under the ground`); assert.ok(stretched < 0.045, `${film}: a bone grows by ${(100 * stretched).toFixed(1)}%`);
  }
});

test('a figure of parts moves as the body did, whether its parts hang in each other or lie side by side', () => {
  const m = readTwo(two('jump'), { name: 'jump', loops: false }).movement, figure = (nested: boolean): { parts: Record<string, THREE.Object3D>; root: THREE.Group } => {
    const root = new THREE.Group(), parts: Record<string, THREE.Object3D> = {}, add = (n: string, y: number, x: number, h: number, up = false): void => { const o = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.12)); b.position.y = up ? h / 2 : -h / 2; if (/Foot/.test(n)) { b.position.z = 0.05; b.scale.z = 2; } o.position.set(x, y, 0); o.add(b); root.add(o); parts[n] = o; };
    add('hips', 0.95, 0, 0.12); add('chest', 1.05, 0, 0.42, true); add('head', 1.52, 0, 0.24, true); for (const [s, x] of [['right', -1], ['left', 1]] as const) { add(`${s}UpperArm`, 1.44, 0.28 * x, 0.3); add(`${s}Forearm`, 1.14, 0.28 * x, 0.28); add(`${s}Thigh`, 0.9, 0.1 * x, 0.41); add(`${s}Shin`, 0.49, 0.1 * x, 0.4); add(`${s}Foot`, 0.09, 0.1 * x, 0.09); }
    root.updateMatrixWorld(true); if (nested) for (const [c, p] of [['chest', 'hips'], ['head', 'chest'], ...['right', 'left'].flatMap(s => [[`${s}UpperArm`, 'chest'], [`${s}Forearm`, `${s}UpperArm`], [`${s}Thigh`, 'hips'], [`${s}Shin`, `${s}Thigh`], [`${s}Foot`, `${s}Shin`]])]) parts[p].attach(parts[c]); root.updateMatrixWorld(true); return { parts, root };
  }, said: string[] = [], flat = figure(false), deep = figure(true), a = driven(m, flat.parts, {}, t => said.push(t)), b = driven(m, deep.parts, {}, t => said.push(t)); assert.deepEqual(said, []); assert.ok(a.closed && Math.abs(a.seconds - b.seconds) < 1e-9);
  const spots = (f: typeof flat): THREE.Vector3[] => { f.root.updateMatrixWorld(true); return Object.keys(f.parts).map(n => new THREE.Vector3().setFromMatrixPosition(f.parts[n].matrixWorld)); }, rest = spots(flat); let high = 0, low = 0, hands = 0; for (let i = 0; i <= 60; i++) { const t = (i / 60) * a.seconds; a.put(t); b.put(t); const p = spots(flat), q = spots(deep); p.forEach((v, k) => assert.ok(v.distanceTo(q[k]) < 1e-6, 'the same, however it is put together')); const box = new THREE.Box3().setFromObject(flat.root); high = Math.max(high, box.min.y); low = Math.min(low, box.min.y); hands = Math.max(hands, flat.parts.rightForearm.getWorldPosition(new THREE.Vector3()).y); }
  assert.ok(high > 0.1 && low > -0.03, `it jumps ${high.toFixed(2)} m high and comes down on the ground (${low.toFixed(3)})`); assert.ok(hands > 1.6, 'with its arms up'); a.put(0.4 * m.seconds); const once = spots(flat); a.put(a.seconds + 0.4 * m.seconds); assert.ok(spots(flat).every((v, k) => v.distanceTo(once[k]) < 1e-6), 'and in its second round it jumps again'); a.put(0); assert.ok(spots(flat).some((v, k) => v.distanceTo(once[k]) > 0.05), 'it does not stand still'); assert.equal(rest.length, once.length);
  assert.deepEqual(['rightUpperArm', 'left_forearm', 'L thigh', 'Head', 'torso', 'RightFoot', 'antenna'].map(n => partOf(n, false)), ['upper-right', 'fore-left', 'thigh-left', 'head', 'chest', 'foot-right', null]); assert.deepEqual(['frontRightUpper', 'hind left paw', 'tail', 'rear', 'neck'].map(n => partOf(n, true)), ['fore-upper-right', 'hind-foot-left', 'tail', 'hips', 'neck']); assert.throws(() => driven(m, { antenna: new THREE.Group() }, {}, () => undefined), /needs the parts of the figure/);
});

test('how well a model sees is measured on pictures that are known, and kept', () => {
  const J = [['right arm', ['shoulder', 'elbow', 'wrist']], ['left arm', ['shoulder', 'elbow', 'wrist']], ['right leg', ['hip', 'knee', 'ankle']], ['left leg', ['hip', 'knee', 'ankle']]] as const, said = (off: number): string => KNOWN.map((k, p) => { let n = 0; return `picture ${p + 1}\nhead: top 0 0 0, nose 0 0 0, neck 0 0 0\n${J.map(([l, js]) => `${l}: ${js.map(j => `${j} ${k[2 * n] + off} ${k[2 * n++ + 1]} 0`).join(', ')}`).join('\n')}`; }).join('\n');
  assert.equal(offOf(said(0)), 0); assert.ok(offOf(said(10)) < KEEN && offOf(said(40)) > KEEN); assert.equal(offOf('I am sorry, I cannot do that.'), Infinity); const dir = mkdtempSync(path.join(os.tmpdir(), 'eyes-')); try { const f = path.join(dir, 'eyes.json'), e = new Eyes(f); assert.equal(e.get('m'), undefined); e.set('m', 1.234); assert.equal(new Eyes(f).get('m'), 1.2); writeFileSync(f, 'not json'); assert.equal(new Eyes(f).get('m'), undefined); } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('movements are kept by name, and a file that holds none is passed over', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'moves-')), m = readTwo(two('walk'), { name: 'walk', loops: true }).movement; try { assert.deepEqual(readMovements(path.join(dir, 'nowhere')), {}); const f = keepMovement(dir, m, Buffer.from('png').toString('base64')); assert.ok(existsSync(f) && existsSync(f.replace(/json$/, 'png'))); writeFileSync(path.join(dir, 'other.json'), '{"armature":"movement","version":1,"body":"two","seconds":1}'); writeFileSync(path.join(dir, 'torn.json'), '{'); assert.deepEqual(Object.keys(readMovements(dir)), ['walk']); } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(['dog.mp4', 'A Dog, running!.MOV', 'x.gif', 'note.txt', 'photo.png'].map(isClip), [true, true, true, false, false]); assert.equal(slug('A Dog, running!.MOV'), 'a-dog-running'); assert.equal(linesOf({ top: [1, -2], neck: [3, -4] }, 'two')[0].points.length, 2);
});
