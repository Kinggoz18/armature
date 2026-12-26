// A movement as a figure of lines: what the window shows of one before anybody has put it on a body. Worked out here, from the data alone, so that whoever shows it only has to draw lines.
import { played, type V3 } from '../shared/clip/play.ts';
import type { Movement } from '../shared/clip/movement.ts';
import { momentOf, moveOf, paced } from '../page/life/moves.ts';
import { along } from '../page/life/seen.ts';
import type { Build } from '../page/life/bones.ts';

export interface Figure {
  body: 'two' | 'four'; seconds: number; loops: boolean; /** How far one round takes it, in its own heights. */ travel: number; /** From how many degrees round it the clip saw it: 0 from the front, 90 its left side. */ from: number;
  /** Which points make one line, and whether it is its middle, its right or its left. */ lines: { side: 'middle' | 'right' | 'left'; points: number[] }[]; /** The head: about which point, and how large. */ head: { point: number; radius: number };
  /** When each foot is on the ground, as shares of one round; what runs over its end begins it again. */ stands: { foot: string; spans: [number, number][] }[];
  /** For each moment every point: to its left, up and ahead, one after the other, in heights and over the ground. */ frames: number[][];
}
const r3 = (v: number): number => Math.round(v * 1000) / 1000, add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function figureOf(m: Movement, n = m.loops ? 48 : Math.max(24, Math.min(120, Math.round(m.seconds * 30)))): Figure { return m.body === 'two' ? person(m, n) : animal(m, n); }

function person(m: Movement, n: number): Figure {
  // Who goes somewhere stays in the middle here, and the ground goes by: what each round takes them on is taken off again, evenly.
  const p = played(m), M = m.moments, W = m.hips!, on = [0, 2].map(c => (m.loops ? ((W[3 * (M - 1) + c] - W[c]) * M) / (M - 1) : 0)), spot = (u: number): V3 => { const x = m.loops ? (((u % 1) + 1) % 1) * M : Math.max(0, Math.min(1, u)) * (M - 1), i = Math.floor(x), f = x - i, one = (k: number, c: number): number => { const j = m.loops ? k % M : Math.min(k, M - 1); return W[3 * j + c] - W[c === 1 ? 1 : c] * (c === 1 ? 0 : 1) - (c === 1 ? 0 : (on[c / 2] * j) / M); }; return [0, 1, 2].map(c => one(i, c) + (one(i + 1, c) - one(i, c)) * f) as V3; }, frames = Array.from({ length: m.loops ? n : n + 1 }, (_, i): number[] => {
    const u = i / n, hips = spot(u), neck = add(hips, p.way('trunk', u), 0.322), top = add(neck, p.way('head-up', u), 0.098), nose = add(add(neck, p.way('head-up', u), 0.07), p.way('head-front', u), 0.075), out: V3[] = [top, neck, hips, nose];
    for (const s of ['right', 'left'] as const) { const d = s === 'left' ? 1 : -1, shoulder = add(add(neck, p.way('trunk', u), -0.034), p.way('chest-left', u), 0.094 * d), elbow = add(shoulder, p.way(`upper-${s}`, u), 0.17), hand = add(elbow, p.way(`fore-${s}`, u), 0.17), hip = add(hips, p.way('pelvis-left', u), 0.052 * d), knee = add(hip, p.way(`thigh-${s}`, u), 0.242), ankle = add(knee, p.way(`shin-${s}`, u), 0.238); out.push(shoulder, elbow, hand, hip, knee, ankle, add(ankle, p.way(`foot-${s}`, u), 0.115)); }
    return out.flat().map(r3);
  });
  const spans = (s: 'right' | 'left'): [number, number][] => (m.stands?.[s] ?? []).map(([a, b]) => [r3(a), r3(b)]);
  return { body: 'two', stands: [{ foot: 'Left foot', spans: spans('left') }, { foot: 'Right foot', spans: spans('right') }], seconds: m.seconds, loops: m.loops, travel: Math.hypot(on[0], on[1]) > 0.16 ? r3(on[1]) : 0, from: m.read.from ?? 0, head: { point: 0, radius: 0.066 }, frames, lines: [{ side: 'left', points: [11, 12, 13] }, { side: 'left', points: [14, 15, 16, 17] }, { side: 'middle', points: [0, 1, 2] }, { side: 'middle', points: [4, 1, 11] }, { side: 'middle', points: [7, 2, 14] }, { side: 'right', points: [4, 5, 6] }, { side: 'right', points: [7, 8, 9, 10] }] };
}

/** An animal on four legs is shown on legs as long as those that were seen, with a trunk as such animals have it. */
function animal(m: Movement, n: number): Figure {
  // One whose last bones are short walks on posts, and is shown on them.
  const g = m.gait!, H = 1, slow = (g.held.fore + g.held.hind) / 2 > 0.5, posts = slow && g.last.fore < 0.17 && g.last.hind < 0.17, build: Build = posts ? { height: H, trunk: { length: 1, deep: 0.55, wide: 0.38, waist: 1, rump: 0, hump: 0, humpAt: 0, humps: 0, belly: 0, pitch: 0 }, neck: { length: 0.27, thick: 0.3, rise: 14 }, legs: { thick: 0.12, feet: 'pads', sprawl: 0, pairs: 2, fore: 1 } } : { height: H, trunk: { length: slow ? 0.98 : 1.06, deep: 0.46, wide: 0.24, waist: 0.8, rump: 0, hump: 0, humpAt: 0, humps: 0, belly: 0, pitch: 0 }, neck: { length: 0.44, thick: 0.18, rise: 30 }, legs: { thick: 0.07, feet: slow ? 'cloven' : 'paws', sprawl: 0, pairs: 2, fore: 1 } };
  const move = paced(moveOf('figure', { like: m.name, movement: m }, H, [0, 0, 0], 0)!, build), one = move.seconds / move.strides, L = build.trunk.length, order = [-1, 1], frames = Array.from({ length: n }, (_, i): number[] => {
    const u = i / n, b = momentOf(move, u * one, build, 'stand', 0).bones, at = (z: number, y: number): V3 => { const v = b.trunk(z * L, y); return [v.x, v.y, v.z]; }, v3 = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z], tail0 = at(-0.5, 0.88), out: V3[] = [];
    // The tail from its root, piece by piece; then the back, the neck and the head.
    const tail: V3[] = [tail0]; for (const c of g.tail) { const a = (along(c, u) * Math.PI) / 180, p = tail[tail.length - 1]; tail.push(add(p, [0, -Math.sin(a), -Math.cos(a)], 0.17)); } out.push(tail[3], tail[2], tail[1], tail0, at(-0.4, 0.95), at(-0.18, 0.96), at(0.06, 0.96), at(0.3, 0.97)); const [, , mid, end] = b.neck, way = b.neckWay, nose: V3 = [end.x + 0.3 * way.x, end.y + 0.3 * (0.35 * way.y - 0.32), end.z + 0.3 * Math.max(0.6, way.z)]; out.push(v3(mid), v3(end), nose);
    for (const side of order) for (const fore of [true, false]) { const l = b.legs.find(q => q.side === side && q.fore === fore)!; out.push(v3(l.root), v3(l.bend), v3(l.ankle), v3(l.ball), v3(l.foot)); } return out.flat().map(r3);
  /* the blade hangs from the withers, and the hip on the croup */ }), leg = (k: number): number[] => [k % 2 ? 4 : 7, ...[0, 1, 2, 3, 4].map(j => 11 + 5 * k + j)];
  const stands = ([['Left fore', 'fore', 0], ['Right fore', 'fore', 1], ['Left hind', 'hind', 0], ['Right hind', 'hind', 1]] as const).map(([foot, l, k]) => { const a = (((g.middle[l][k] - g.held[l] / 2) % 1) + 1) % 1; return { foot, spans: [[r3(a), r3(a + g.held[l])]] as [number, number][] }; });
  return { body: 'four', stands, seconds: r3(m.seconds), loops: true, travel: r3(move.stride), from: m.read.from ?? -90, head: { point: 9, radius: 0.085 }, frames, lines: [{ side: 'left', points: leg(2) }, { side: 'left', points: leg(3) }, { side: 'middle', points: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { side: 'right', points: leg(0) }, { side: 'right', points: leg(1) }] };
}
