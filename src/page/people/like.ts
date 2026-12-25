// Somebody who moves as somebody was seen to move in a clip (shared/clip). What was read is the way each bone points; the bones here are their own, longer or shorter, and so is everything that follows from that:
// where the feet come to be, how high the hips are, how far a stride goes. A foot that stood in the clip stands here too and does not slide, whoever's foot it is.
import * as THREE from 'three';
import type { Movement } from '../../shared/clip/movement.ts';
import { played } from '../../shared/clip/play.ts';
import { add3, both, by, clamp, cross3, dot3, len3, mix, smooth, sub3, turned, unit3, type Turn, type V3 } from './field.ts';
import { between, spin, type ArmPose, type PoseSpec, type Size } from './bones.ts';
import type { Face, Going, Moment, MoveSpec } from './move.ts';
import type { Say } from './words.ts';

const Y: V3 = [0, 1, 0], NO: Turn = [[1, 0, 0], Y, [0, 0, 1]], wrap = (x: number): number => ((x % 1) + 1) % 1, deg = (r: number): number => (r * 180) / Math.PI;
/** How far a flat foot points down, from the ankle to the tip of the shoe; and how a head that looks straight ahead is seen: its top over the neck, its nose before it. */
const FLAT = 23, HEAD_UP = 2;
/** A frame from which way is up in it and which way is left. */
const framed = (up: V3, left: V3): Turn => { const y = unit3(up); let x = add3(left, y, -dot3(left, y)); if (len3(x) < 1e-4) x = [1, 0, 0]; x = unit3(x); return [x, y, cross3(x, y)]; };
/** What takes one way to another by the shortest turn. */
const onto = (a: V3, b: V3): Turn => { const c = cross3(a, b), s = len3(c), d = dot3(a, b); return s < 1e-6 ? (d > 0 ? NO : spin([1, 0, 0], 180)) : spin(unit3(c), deg(Math.atan2(s, d))); };

interface Step { hip: V3; ankle: V3; knee: V3; foot: Turn; toes: number; /** The places of the sole it rolls over: its heel first, then its ball, and while it is flat both stay where they are. How much of it is on the ball. */ heel: V3; ball: V3; fore: number; low: number }
export function likeOf(m: Movement, o: MoveSpec, s: Size, k: number, at: V3, facing: number, base: PoseSpec, seed: number, blink: (t: number, T: number, seed: number) => number, say: Say): Going {
  const H = s.height, thigh = s.hip - s.knee, shin = s.knee - s.ankle, sides = ['right', 'left'] as const;
  // What falls and swings does so more quickly the smaller it is: a child takes the same step in less time.
  const pace = clamp((o as { pace?: number }).pace ?? 1, 0.1, 5), T0 = (m.seconds * Math.sqrt(clamp(H / 1.72, 0.3, 4))) / pace;
  const P0 = played(m), way = P0.way, lifted = P0.lift, stands = (i: 0 | 1, u: number): boolean => P0.stands(sides[i], u);

  // ----- the body at a moment, from the middle of its hips
  const posed = (u: number): { turns: NonNullable<PoseSpec['turns']>; legs: [Step, Step]; arms: [ArmPose, ArmPose] } => {
    // Where a back bends was not seen, only where it goes to from the hips to the neck. A little of it is bent in the back and the most in the hips, and the further they bend the more so.
    const trunk = way('trunk', u), lean = onto(Y, trunk), much = deg(Math.acos(clamp(trunk[1], -1, 1))), share = mix(0.72, 1, smooth(45, 110, much)), low = between(NO, lean, share), pelvis = framed(by(low, Y), way('pelvis-left', u)), high = by(both(lean, between(NO, onto(by(low, Y), trunk), 0.8)), Y), chest = framed(high, way('chest-left', u)), waist = between(pelvis, chest, 0.5);
    const up = way('head-up', u), face = way('head-front', u), h: Turn = (() => { const y = unit3(up); let z = add3(face, y, -dot3(face, y)); if (len3(z) < 0.2) z = add3(z, chest[2], 0.5); z = unit3(add3(z, y, -dot3(z, y))); return [cross3(y, z), y, z]; })(), head = both(h, turned(-HEAD_UP));
    const legs = ([0, 1] as const).map((i): Step => {
      const side = i ? 1 : -1, q = sides[i], hip = by(pelvis, [side * s.hx, 0, 0]), t = way(`thigh-${q}`, u), c = way(`shin-${q}`, u), knee = add3(hip, t, thigh), ankle = add3(knee, c, shin), f = way(`foot-${q}`, u), on = stands(i, u);
      // The foot goes where it was seen to point; one that stands nearly flat stands flat.
      const pitch0 = deg(Math.asin(clamp(-f[1], -1, 1))) - FLAT, pitch = on ? pitch0 * smooth(6, 20, Math.abs(pitch0)) : pitch0;
      // Level across, as far as that can be told; one that points straight down or up is as level as the hips are.
      const across = unit3(add3(add3([0, 0, 0], unit3([f[2], 0, -f[0]]), smooth(0.97, 0.8, Math.abs(f[1]))), by(pelvis, [1, 0, 0]), smooth(0.8, 0.97, Math.abs(f[1])))), x = unit3(add3(across, f, -dot3(across, f))), foot: Turn = both([x, cross3(f, x), f], turned(pitch - pitch0 - FLAT, 0)), toes = on && pitch > 0 ? Math.min(pitch, 58) : 0;
      const place = (z: number): V3 => add3(ankle, by(foot, [0, -s.ankle, z * s.foot])), tip = toes ? place(0.5)[1] : place(0.78)[1];
      return { hip, ankle, knee: sub3(knee, add3(hip, sub3(ankle, hip), 0.5)), foot, toes, heel: place(-0.22), ball: place(0.5), fore: smooth(-4, 4, pitch), low: Math.min(place(-0.22)[1], place(0.5)[1], tip) };
    }) as [Step, Step], arms = ([0, 1] as const).map((i): ArmPose => ({ ways: { upper: way(`upper-${sides[i]}`, u), fore: way(`fore-${sides[i]}`, u) }, hand: base.arms[i].hand ?? 'relaxed' })) as [ArmPose, ArmPose];
    return { turns: { pelvis, waist, chest, head }, legs, arms };
  };
  /** How low anything of the body is, from the middle of the hips: it is the feet of who stands, the knees of who kneels and the back of who lies. */
  const lowest = (p: ReturnType<typeof posed>): number => { const c = p.turns.chest, neck = add3(by(p.turns.pelvis, [0, 0.085 * H, 0]), by(c, [0, s.neckUp - 0.085 * H, 0])), parts = [p.legs[0].low, p.legs[1].low, ...p.legs.map(l => add3(add3(l.hip, sub3(l.ankle, l.hip), 0.5), l.knee)[1] - s.rKnee), -s.hipD * 1.05, neck[1] - 0.07 * H, add3(neck, by(p.turns.head, Y), 0.16 * H)[1] - 0.05 * H]; p.arms.forEach((a, i) => { const S = add3(neck, by(c, [(i ? 1 : -1) * s.sx, -0.035 * H, 0])), E = add3(S, a.ways!.upper, s.upper), F = add3(E, a.ways!.fore, s.fore + 0.5 * s.hand); parts.push(E[1] - s.rElbow, F[1] - s.rWrist); }); return Math.min(...parts); };

  // ----- where they go: the body passes over the foot that stands
  const M = Math.max(24, Math.min(360, Math.round(T0 * 40))), step = m.loops ? 1 / M : 1 / (M - 1), all = Array.from({ length: M + (m.loops ? 1 : 0) }, (_, i) => posed(i * step)), ground = all.map(lowest), x = [0], z = [0], clipWay = (i: number): [number, number] => { const a = P0.hips(i * step), b = P0.hips(Math.min(m.loops ? 1 - 1e-6 : 1, (i + 1) * step)); return m.loops && i === M - 1 ? [0, 0] : [(b[0] - a[0]) * H, (b[2] - a[2]) * H]; };
  for (let i = 0; i + 1 < all.length; i++) {
    const u = (i + 0.5) * step, on = ([0, 1] as const).filter(j => stands(j, u)); let dx = 0, dz = 0; if (on.length) { for (const j of on) { const a = all[i].legs[j], b = all[i + 1].legs[j], w = (a.fore + b.fore) / 2; dx -= (w * (b.ball[0] - a.ball[0]) + (1 - w) * (b.heel[0] - a.heel[0])) / on.length; dz -= (w * (b.ball[2] - a.ball[2]) + (1 - w) * (b.heel[2] - a.heel[2])) / on.length; } } else [dx, dz] = clipWay(i); x.push(x[i] + dx); z.push(z[i] + dz);
  }
  const E = all.length - 1, goes = Math.hypot(x[E], z[E]) > 0.16 * H && m.loops, drift: [number, number] = m.loops ? [x[E], goes ? 0 : z[E]] : [0, 0]; for (let i = 0; i <= E; i++) { x[i] -= (drift[0] * i) / E; z[i] -= (drift[1] * i) / E; } const stride = goes ? z[E] : 0, lone = (l: number[], u: number): number => { const q = m.loops ? wrap(u) * M : clamp(u, 0, 1) * (M - 1), i = Math.min(Math.floor(q), E - 1), a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(E, i + 2)], f = q - i; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };

  // ----- over the ground: along a way, or on the spot
  let path: THREE.Curve<THREE.Vector3> | null = null, closed = true; const pts = goes && Array.isArray(o.along) ? o.along.filter(p => Array.isArray(p) && p.length > 1 && p.every(q => typeof q === 'number' && Number.isFinite(q))).map(p => new THREE.Vector3(p[0], 0, (p as number[])[2] ?? p[1])) : [];
  if (o.along !== undefined && !goes) say(`move: in the clip "${m.name}" nobody goes anywhere, so there is no way to go along`);
  if (pts.length > 1) { closed = pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 0.6; if (closed) pts.pop(); path = new THREE.CatmullRomCurve3(pts, closed, 'centripetal'); } else if (goes && typeof o.circle === 'number' && o.circle > 0) { const R = Math.max(0.6, o.circle), a = (facing * Math.PI) / 180, mid2 = new THREE.Vector3(at[0] + Math.cos(a) * R, 0, at[2] - Math.sin(a) * R); path = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const q = -a + Math.PI + (i / 16) * -Math.PI * 2; return new THREE.Vector3(mid2.x + Math.cos(q) * R, 0, mid2.z + Math.sin(q) * R); }), true, 'catmullrom', 0.5); }
  if (path) (path as THREE.CatmullRomCurve3).arcLengthDivisions = 600; const back = stride < 0 ? -1 : 1, long = path ? path.getLength() / k : 0, rounds = path ? Math.max(1, Math.round(long / Math.abs(stride))) : m.loops ? Math.max(1, Math.min(6, Math.round(4 / T0))) : 1, scale = path ? long / rounds / Math.abs(stride) : 1, P = new THREE.Vector3(), Q = new THREE.Vector3();
  // What is done once ends elsewhere than it began: they go back to how they stood, in their own time, before it begins again.
  const away = m.loops ? 0 : (() => { let d = 0; for (const w of ['upper-right', 'fore-right', 'upper-left', 'fore-left', 'thigh-right', 'shin-right', 'thigh-left', 'shin-left', 'trunk'] as const) d = Math.max(d, deg(Math.acos(clamp(dot3(way(w, 0), way(w, 1)), -1, 1)))); return d; })(), travels = !m.loops && Math.hypot(x[E], z[E]) > 0.3 * H, ease = m.loops || travels ? 0 : clamp(0.35 + away / 110, 0.35, 1.1), rest = m.loops ? 0 : travels ? 0.8 : 0.35, seconds = m.loops ? T0 * rounds : T0 + rest + ease, soft = (v: number): number => v * v * (3 - 2 * v); if (travels) closed = false;
  const place = (d: number): { x: number; z: number; yaw: number } => { const u = closed ? wrap(d / long) : clamp(d / long, 0, 1); path!.getPointAt(u, P); path!.getTangentAt(u, Q); const yaw = Math.atan2(Q.x, Q.z), over = closed ? 0 : d - clamp(d, 0, long); return { x: P.x / k + Math.sin(yaw) * over, z: P.z / k + Math.cos(yaw) * over, yaw }; };

  /** Where in the round a foot that stands came down, and so where it stays: in the middle of the time it stands, over the whole way. */
  const spans = ([0, 1] as const).map(i => (m.stands?.[sides[i]] ?? []).map(([a, b]) => ({ a, b, still: b - a > 0.985 })));
  const hipsAt = (v: number): V3 => { const r = m.loops ? Math.floor(v) : 0, u = m.loops ? v - r : v; return [lone(x, u), 0, (lone(z, u) + stride * r) * 1]; }, firm = new Map<string, { heel: V3; ball: V3 }>(), held2 = (i: 0 | 1, q: number): { heel: V3; ball: V3 } => {
    const key = `${i} ${q}`, had = firm.get(key), c = spans[i][q]; if (had) return had; const N = 9, l = Array.from({ length: N }, (_, j) => { const v = c.a + ((c.b - c.a) * (j + 0.5)) / N; return { p: posed(v).legs[i], h: hipsAt(v) }; }), mean = (at: 'heel' | 'ball', w: (p: Step) => number): V3 => { let x2 = 0, z2 = 0, n = 0; for (const { p, h } of l) { const k = w(p) + 1e-4; x2 += k * (h[0] + p[at][0]); z2 += k * (h[2] + p[at][2]); n += k; } return [x2 / n, 0, z2 / n]; }, f = { heel: mean('heel', p => 1 - p.fore), ball: mean('ball', p => p.fore) }; firm.set(key, f); return f;
  };
  /** How much a foot is off from where it stays, and how firmly it is held: all of it while it stands, and less and less just before and after. */
  const held3 = (i: 0 | 1, v: number, p: Step, h: V3): V3 => { let out: V3 = [0, 0, 0], most = 0; const near = 0.09 / T0; spans[i].forEach((c, q) => { for (const r of m.loops ? [Math.floor(v) - 1, Math.floor(v), Math.floor(v) + 1] : [0]) { const a = c.a + r, b = c.b + r, w = c.still ? 1 : v < a ? smooth(near, 0, a - v) : v > b ? smooth(near, 0, v - b) : 1; if (w > most) { most = w; const f = held2(i, q), k = p.fore; out = [(k * (f.ball[0] - h[0] - p.ball[0]) + (1 - k) * (f.heel[0] - h[0] - p.heel[0])) * w, 0, (k * (f.ball[2] + stride * r - h[2] - p.ball[2]) + (1 - k) * (f.heel[2] + stride * r - h[2] - p.heel[2])) * w]; } } }); return out; };
  const at0 = (t: number): Moment => {
    let v = m.loops ? t / T0 : clamp(t / T0, 0, 1), p = posed(v), h = hipsAt(v), up = -lone(ground, v) + lifted(v) * H, fix = ([0, 1] as const).map(i => held3(i, v, p.legs[i], h)); const f: Face = { jaw: null, brow: 0, shut: blink(t, seconds, seed), eyes: [0, 0], breath: Math.sin((Math.PI * 2 * Math.max(1, Math.round(seconds / 3.4)) * t) / seconds) };
    let legs = p.legs.map((l, i) => ({ exact: { ankle: add3(add3([h[0], up, h[2]], l.ankle), fix[i]), foot: l.foot, toes: l.toes, knee: len3(l.knee) > 0.004 * H ? l.knee : by(p.turns.pelvis, [0, 0.1, 1]) } })) as PoseSpec['legs'], arms = p.arms, turns = p.turns, hips: [number, number] = [h[0], h[2]];
    if (!m.loops && t > T0 + rest && ease) { const w = soft(clamp((t - T0 - rest) / ease, 0, 1)), a = at0(0).pose, u3 = (p1: V3, p2: V3): V3 => unit3(add3([p1[0] * (1 - w), p1[1] * (1 - w), p1[2] * (1 - w)], p2, w)), l3 = (p1: V3, p2: V3): V3 => add3([p1[0] * (1 - w), p1[1] * (1 - w), p1[2] * (1 - w)], p2, w); /* feet that have to go back step there, the one and then the other */ const hop = (i: number, d: number): number => { const w2 = clamp((t - T0 - rest) / ease * 1.8 - i * 0.8, 0, 1); return 0.045 * H * Math.sin(Math.PI * w2) * smooth(0.02 * H, 0.12 * H, d); };
      legs = legs.map((l, i) => { const A = l.exact!, B = a.legs[i].exact!, w2 = soft(clamp(((t - T0 - rest) / ease) * 1.8 - i * 0.8, 0, 1)), d = len3(sub3(A.ankle, B.ankle)), q = add3([A.ankle[0] * (1 - w2), A.ankle[1] * (1 - w2) + hop(i, d), A.ankle[2] * (1 - w2)], B.ankle, w2); return { exact: { ankle: q, foot: between(A.foot, B.foot, w2), toes: mix(A.toes, B.toes, w2), knee: l3(A.knee!, B.knee!) } }; }) as PoseSpec['legs']; arms = arms.map((q, i) => ({ ...q, ways: { upper: u3(q.ways!.upper, a.arms[i].ways!.upper), fore: u3(q.ways!.fore, a.arms[i].ways!.fore) } })) as [ArmPose, ArmPose];
      turns = { pelvis: between(turns.pelvis, a.turns!.pelvis, w), waist: between(turns.waist, a.turns!.waist, w), chest: between(turns.chest, a.turns!.chest, w), head: between(turns.head, a.turns!.head, w) }; up = mix(up, a.up!, w); hips[0] = mix(hips[0], a.hips![0], w); hips[1] = mix(hips[1], a.hips![1], w); }
    // Along a way they are where that is; what they sway aside and how the hips come and go in a step stays with them.
    let root: Moment['root'] = null; if (path) { const d = v * Math.abs(stride) * scale, here = place(d); root = { x: here.x * k, z: here.z * k, yaw: here.yaw + (back < 0 ? Math.PI : 0) }; const on = v * stride; hips[1] -= on; legs = legs.map(l => ({ exact: { ...l.exact!, ankle: add3(l.exact!.ankle, [0, 0, -on]) } })) as PoseSpec['legs']; }
    else if (goes) { const on = v * stride; hips[1] -= on; legs = legs.map(l => ({ exact: { ...l.exact!, ankle: add3(l.exact!.ankle, [0, 0, -on]) } })) as PoseSpec['legs']; }
    else if (travels) { root = { x: at[0] + Math.sin((facing * Math.PI) / 180) * hips[1] * k + Math.cos((facing * Math.PI) / 180) * hips[0] * k, z: at[2] + Math.cos((facing * Math.PI) / 180) * hips[1] * k - Math.sin((facing * Math.PI) / 180) * hips[0] * k, yaw: (facing * Math.PI) / 180 }; legs = legs.map(l => ({ exact: { ...l.exact!, ankle: add3(l.exact!.ankle, [-hips[0], 0, -hips[1]]) } })) as PoseSpec['legs']; hips[0] = 0; hips[1] = 0; }
    return { root, tool: null, face: f, pose: { ...base, name: 'stand', weight: 'both', feet: undefined, legs, arms, turns, up, hips } };
  };
  // Made standing easily, the arms as far out and bent as they are in the middle of it: skin and cloth then have the least to bend.
  const mean = ([0, 1] as const).map((i): ArmPose => { const side = i ? 1 : -1; let out = 0, fwd = 0, bend = 0; const N = 16; for (let j = 0; j < N; j++) { const p = posed(j / N), a = p.arms[i].ways!, c = p.turns.chest, q = [dot3(c[0], a.upper) * side, dot3(c[1], a.upper), dot3(c[2], a.upper)]; out += deg(Math.atan2(q[0], Math.max(0.2, -q[1]))) / N; fwd += deg(Math.atan2(q[2], Math.max(0.2, -q[1]))) / N; bend += deg(Math.acos(clamp(dot3(a.upper, a.fore), -1, 1))) / N; } return { angles: { swing: clamp(fwd, -25, 50), out: clamp(out, 8, 55), bend: clamp(bend, 6, 80) }, hand: base.arms[i].hand ?? 'relaxed' }; }) as [ArmPose, ArmPose];
  const bind: PoseSpec = { ...base, name: 'stand', arms: mean, legs: [{}, {}], weight: 'both', feet: [{ z: 0.01, x: 0.055, out: 7 }, { z: 0.01, x: 0.055, out: 7 }], knee: 10, turns: undefined, up: undefined, yaw: 0, list: 0, spine: { bend: 1, side: 0, twist: 0 } };
  let route: V3[] | null = null; if (path) { route = []; for (let i = 0; i <= 24; i++) { path.getPointAt(i / 24, P); route.push([P.x, at[1], P.z]); } } else if (travels) route = Array.from({ length: 13 }, (_, i) => { const r = at0((i / 12) * T0).root!; return [r.x, at[1], r.z] as V3; });
  return { kind: 'like', seconds, closed, bind, way: route, at: at0 };
}
