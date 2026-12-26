// How a body moves: its gait, a breath, a glance, a tail. A program says "trot along these points"; how long its strides are, how many of them make up the way and which way of going
// belongs to what has its feet is worked out here, and the stride itself in stride.ts. Everything is a pure function of time, so any moment can be looked at by itself, and a loop closes on itself because
// a whole number of strides is fitted into it.
import * as THREE from 'three';
import { steered } from '../bends.ts';
import { mended, nearest } from '../mend.ts';
import { bonesOf, POSTURES, type Build, type Pose } from './bones.ts';
import type { Moment } from './rig.ts';
import { FILMED, HOUND, RUN, TROT, WALK, type Seen } from './seen.ts';
import type { Movement } from '../../shared/clip/movement.ts';
import { Stride } from './stride.ts';

export const GAITS = ['idle', 'walk', 'trot', 'gallop'] as const;
export type Gait = (typeof GAITS)[number];
export interface MoveSpec { kind?: Gait | string; /** Metres a second; what the gait of a body that size is, when nobody says. */ speed?: number; /** Points over the ground, [x, z]; a path that ends where it begins is gone round for ever. */ along?: [number, number][]; /** Round a circle of this radius about where it stands. */ circle?: number; /** How long one round of idling takes. */ seconds?: number; /** The name of a movement that was read from a clip, and that movement (calls.ts puts it there). */ like?: string; movement?: Movement; /** How quickly it goes beside the clip: 1 as it was filmed. */ pace?: number }
export interface Move { kind: Gait; speed: number; seconds: number; path: THREE.CatmullRomCurve3 | null; length: number; closed: boolean; strides: number; /** How far one stride carries it, in its own heights. */ stride: number; /** The gait that was read from a clip, where it goes like that. */ seen?: Seen; /** How many strides a second were seen, where no speed was asked for: whoever cannot stride as far goes slower, and not quicker. */ rhythm?: number }

interface Beat { /** A stride's length in heights, and metres a second of what is a metre high: speed goes with the root of the height. */ stride: number; speed: number; /** Shortest and longest stride: it goes faster by reaching further, and hardly by stepping more often. */ reach: [number, number]; /** The share of a stride a foot stands, at the least: no stride is longer than legs can span in that time. */ held: number }
const BEATS: Record<Exclude<Gait, 'idle'>, Beat> = { walk: { stride: 1.25, speed: 1.15, reach: [0.7, 1.5], held: 0.6 }, trot: { stride: 1.85, speed: 2.9, reach: [1.1, 2.6], held: 0.3 }, gallop: { stride: 2.9, speed: 6, reach: [2, 6.5], held: 0.08 } };
const TAU = Math.PI * 2, wrap = (x: number) => ((x % 1) + 1) % 1;

export function moveOf(where: string, given: MoveSpec | Gait | string | undefined, H: number, at: [number, number, number], facing: number, /** What it is that has a walk of its own, which was filmed. */ own?: keyof typeof FILMED): Move | null {
  if (!given) return null; const o: MoveSpec = typeof given === 'string' ? { kind: given } : given, film = o.movement?.gait ? o.movement : null, said = film ? kindOf(film.gait!) : String(o.kind ?? 'walk').toLowerCase(), like: Record<string, Gait> = { run: 'gallop', running: 'gallop', walking: 'walk', trotting: 'trot', galloping: 'gallop', canter: 'gallop', stand: 'idle', breathe: 'idle', breathing: 'idle', graze: 'idle' };
  const kind = (GAITS as readonly string[]).includes(said) ? said as Gait : like[said] ?? (nearest(said, GAITS) as Gait | null) ?? 'idle'; if (kind !== said) mended(`${where} move: there is no "${said.slice(0, 24)}"; "${kind}" is used (there are ${GAITS.join(', ')})`);
  if (kind === 'idle') return { kind, speed: 0, seconds: typeof o.seconds === 'number' && o.seconds > 0.5 ? Math.min(60, o.seconds) : 6, path: null, length: 0, closed: true, strides: 0, stride: 0 };
  // An elephant hurries and never leaves the ground: at a trot or a run it goes as it walks, only quicker. A camel has other gaits as well.
  const clip = film ?? (own && (own === 'elephant' || kind === 'walk') ? FILMED[own] : null), hurry = film || kind === 'walk' ? 1 : kind === 'trot' ? 1.45 : 1.9;
  // How often anything steps goes by its size and hardly by its speed: a large dog gallops at three strides a second and a horse at two, at a canter as in a race. A stride of one
  // length for every speed had a dog at 35 km/h beat six times a second.
  const beat = BEATS[kind], asClip = clip ? { S: clip.gait!.stride * H, often: clamp(typeof o.pace === 'number' ? o.pace : hurry, 0.1, 5) / (clip.seconds * Math.sqrt(H / (clip.height ?? H))) } : null, speed = asClip ? (typeof o.speed === 'number' && o.speed > 0 ? (film ? Math.min(30, o.speed) : clamp(o.speed, 0.3 * asClip.S * asClip.often, 2.4 * asClip.S * asClip.often)) : asClip.S * asClip.often) : typeof o.speed === 'number' && o.speed > 0 ? Math.min(30, o.speed) : beat.speed * Math.sqrt(H), usual = beat.stride * H, often = (beat.speed * Math.sqrt(H)) / usual, S = asClip ? asClip.S : Math.max(beat.reach[0] * H, Math.min(beat.reach[1] * H, usual * Math.max(0.6, speed / (often * usual)) ** 0.85)); let path: THREE.CatmullRomCurve3 | null = null, closed = false;
  const pts = Array.isArray(o.along) ? o.along.filter(p => Array.isArray(p) && p.length > 1 && p.every(v => typeof v === 'number' && Number.isFinite(v))).map(p => new THREE.Vector3(p[0], 0, (p as number[])[2] ?? p[1])) : [];
  if (pts.length > 1) { closed = pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 0.35 * H; if (closed) pts.pop(); /* in no bend tighter than such a body has in it, or than one can hold at that speed */ const l = steered(pts, closed, kind === 'walk' ? 1.1 * H : Math.max((kind === 'trot' ? 1.8 : 2.4) * H, (speed * speed) / 9)); path = new THREE.CatmullRomCurve3(l, closed, 'centripetal');
    // A gallop is over a way of sixteen metres in a second and a quarter, and went on where it stood while the ground lay still under it: the camera goes along, so it runs straight on.
    if (!closed && kind === 'gallop') { const more = 12.2 * speed - path.getLength(), end = l[l.length - 1], on = path.getTangentAt(1); if (more > 0) path = new THREE.CatmullRomCurve3([...l, end.clone().addScaledVector(on, 0.5 * more), end.clone().addScaledVector(on, more)], false, 'centripetal'); } }
  else if (typeof o.circle === 'number' && o.circle > 0) { const R = Math.max(0.6 * H, o.circle), a = THREE.MathUtils.degToRad(facing), mid = new THREE.Vector3(at[0] + Math.cos(a) * R, 0, at[2] - Math.sin(a) * R); closed = true; path = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const q = -a + Math.PI + (i / 12) * -TAU; return new THREE.Vector3(mid.x + Math.cos(q) * R, 0, mid.z + Math.sin(q) * R); }), true, 'catmullrom', 0.5); }
  if (path) { path.arcLengthDivisions = 400; const length = path.getLength(), strides = Math.max(1, Math.round(length / S)); return { kind, speed, seconds: length / speed, path, length, closed, strides, stride: length / strides / H, ...(clip ? { seen: clip.gait as Seen, ...(typeof o.speed === 'number' && o.speed > 0 ? {} : { rhythm: asClip!.often }) } : {}) }; }
  const strides = kind === 'walk' ? 3 : 4; return { kind, speed, seconds: (strides * S) / speed, path: null, length: 0, closed: true, strides, stride: S / H, ...(clip ? { seen: clip.gait as Seen, ...(typeof o.speed === 'number' && o.speed > 0 ? {} : { rhythm: asClip!.often }) } : {}) };
}
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
/** Which of the gaits that are known one that was read is most like: for what goes with it, such as how the ears lie. */
const kindOf = (g: Seen): Gait => { const held = (g.held.fore + g.held.hind) / 2, across = (a: number, b: number): number => Math.abs(wrap(a - b + 0.5) - 0.5); return held > 0.5 ? 'walk' : across(g.middle.fore[0], g.middle.fore[1]) > 0.33 && held > 0.24 ? 'trot' : 'gallop'; };

/** What stands on pillars never leaves the ground: it hurries, and does not run. */
const pillared = (b: Build): boolean => b.legs.feet === 'pads' && b.legs.thick > 0.09;
/** Its legs are straight as it stands, and its back goes along level: what a step asks for beyond them comes from the shoulder and the hip (stride.ts). */
const GIVES = { fore: 0.09, hind: 0.09 };
/** Its strides made as long as its legs can take: a badger's are not a dog's, though both are walking. */
export function paced(m: Move, build: Build): Move {
  if (m.kind === 'idle' || build.blades || build.man) return m; const H = build.height, rest = bonesOf(build, 'stand'); if (m.seen) return reached(m, m.seen, rest, rest.legs.filter(l => !l.free).map(l => ({ fore: l.fore, high: l.root.y / H, long: (l.root.distanceTo(l.bend) + l.bend.distanceTo(l.ankle) + l.ankle.distanceTo(l.foot)) / H })), H); const span = Math.min(...rest.legs.filter(l => !l.free).map(l => { const long = l.root.distanceTo(l.bend) + l.bend.distanceTo(l.ankle) + l.ankle.distanceTo(l.foot); return /* the blade gives a little more */ (Math.sqrt(Math.max(0.01 * H * H, (0.955 * long) ** 2 - (0.98 * l.root.y) ** 2)) + (l.fore ? 0.03 * H : 0)) / H; })), most = (2 * span) / (m.kind !== 'walk' && pillared(build) ? 0.45 : BEATS[m.kind].held); if (!(m.stride > most)) return m;
  if (m.path) { const strides = Math.max(1, Math.round(m.length / (most * H))); return { ...m, strides, stride: m.length / strides / H }; } return { ...m, stride: most, seconds: (m.strides * most * H) / m.speed };
}
/** The same for a stride that was seen: whoever took it had legs for it, and this one goes as far as it can. The blade swings along with a foreleg, the hips with a hind one, and the body goes down by a few hundredths where a step is
 * longest. Only where that is not enough its strides are shorter, and there are more of them. What stands on pillars does not go down for a step: photographed, the back of an elephant stays where it is within a fiftieth. */
function reached(m: Move, seen: Seen, rest: ReturnType<typeof bonesOf>, legs: { fore: boolean; high: number; long: number }[], H: number): Move {
  // A stride goes by the length of the legs that take it.
  const gives = pillared(rest.build) ? GIVES : undefined, lowest = gives ? 0.005 : 0.085, own = (l: { fore: boolean }): number => gives?.[l.fore ? 'fore' : 'hind'] ?? 0;
  const wants = (m.stride * legs.reduce((a, l) => a + l.long / seen.leg[l.fore ? 'fore' : 'hind'], 0)) / Math.max(1, legs.length); let stride = wants, sinks = seen.sinks; for (const l of legs) { const held = seen.held[l.fore ? 'fore' : 'hind'], more = l.fore ? 0.09 : 0.045, at = (s: number): number => Math.sqrt(Math.max(0.0004, (1.005 * l.long + own(l)) ** 2 - ((1 - s) * l.high) ** 2)) + more; stride = Math.min(stride, (2 * at(lowest)) / held); }
  for (const l of legs) { const need = (stride * seen.held[l.fore ? 'fore' : 'hind']) / 2 - (l.fore ? 0.09 : 0.045), high = Math.sqrt(Math.max(0.01, (1.0 * l.long + own(l)) ** 2 - Math.max(0, need) ** 2)); sinks = Math.max(sinks, Math.min(lowest, 1 - high / l.high)); } sinks = Math.min(sinks, Math.max(lowest, seen.sinks));
  // Who walks has always feet enough on the ground. Where the legs do not reach for that after all the body goes a little lower, as it does in life, and only then the steps are shorter; they stand as long as they were seen to.
  if ((seen.held.fore + seen.held.hind) / 2 > 0.42) for (let k = 0; k < 14; k++) { if (new Stride(rest, { stride, duty: { ...seen.held }, much: 1, supple: 1, seen: { ...seen, sinks, slides: Math.max(seen.slides, 17) }, reach: 1.01, gives }).stood > 0.985) break; if (sinks < lowest - 0.004) sinks = Math.min(lowest, sinks + 0.012); else stride *= 0.965; }
  const given = { ...seen, sinks, slides: Math.max(seen.slides, 17) };
  const strides = m.path ? Math.max(1, Math.round(m.length / (stride * H))) : m.strides, each = m.path ? m.length / strides / H : stride, far = strides * each * H, seconds = m.rhythm ? strides / m.rhythm : far / m.speed; return { ...m, seen: given, strides, stride: each, seconds, speed: far / seconds };
}
const STRIDES = new WeakMap<Move, Stride>();
/** The gait of one animal: the one that was seen of what has feet like its own. */
function strideOf(m: Move, build: Build): Stride {
  let s = STRIDES.get(m); if (s) return s; const feet = build.legs.feet, hoofed = feet === 'hooves' || feet === 'cloven', pillars = pillared(build);
  const seen: Seen = m.seen ?? (m.kind === 'walk' || pillars ? WALK : m.kind === 'trot' ? TROT : hoofed || feet === 'pads' ? RUN : HOUND), share = (a: number, b: number) => Math.max(0, Math.min(1, (m.stride - a) / (b - a)));
  // Flat out it does all of what was seen, at an easy pace less of it.
  const much = m.seen ? 1 : seen === HOUND ? 0.5 + 0.5 * share(1.8, 5.2) : seen === RUN ? 0.6 + 0.4 * share(1.8, 3.4) : seen === TROT ? 0.7 + 0.3 * share(1.1, 1.9) : pillars ? 0.7 : 1, stands = (held: number): number => (seen === WALK || (m.seen && held > 0.5) ? held : Math.max(0.08, Math.min(seen === TROT ? 0.48 : 0.32, (held * seen.stride) / m.stride)));
  s = new Stride(bonesOf(build, 'stand'), { stride: m.stride, duty: { fore: stands(seen.held.fore), hind: stands(seen.held.hind) }, much, supple: m.seen ? 1 : feet === 'pads' ? 0.4 : hoofed && seen !== RUN ? 0.7 : 1, seen, ...(pillars ? { gives: GIVES } : {}), ...(m.seen ? { reach: 1.01 } : {}) }); STRIDES.set(m, s); return s;
}
/** The body at a moment: its joints, where its head is turned, how its tail hangs. */
export function momentOf(m: Move, t: number, build: Build, pose: Pose, bow: number, grasp: number | null = null, under: 1 | -1 = 1): Moment {
  const u = wrap(t / m.seconds), breath = Math.sin(TAU * Math.max(1, Math.round(m.seconds / 3)) * u);
  if (m.kind === 'idle') {
    // Harmonics of the whole round, so that it closes: a slow look about, a swish now and then.
    const P = POSTURES[pose], look = Math.sin(TAU * u) * 0.7 + 0.3 * Math.sin(TAU * 2 * u + 1.1), dip = Math.sin(TAU * u + 0.7), swish = Math.max(0, Math.sin(TAU * u * 2 - 0.4)) ** 3 * Math.sin(TAU * u * 8);
    return { bones: bonesOf(build, pose, undefined, bow + look * 5, { ...P, neck: (P.neck ?? 0) + dip * 1.6, hip: (P.hip ?? 1) * (1 + 0.0022 * breath) }, grasp, under), turn: look * 9, nod: dip * 2.4, tail: 9 * swish + 3 * Math.sin(TAU * u), breath, tip: [], /* one ear or the other, now and then */ ears: { laid: 0, lift: 0, flick: [Math.max(0, Math.sin(TAU * (2 * u + 0.13))) ** 90, Math.max(0, Math.sin(TAU * (u + 0.61))) ** 160] } };
  }
  const phase = wrap(u * m.strides); if (!build.blades) { const q = strideOf(m, build).at(phase, bow); return { bones: q.bones, turn: 0, nod: q.nod, breath: 0, tip: q.tip, tail: 0, tailAt: q.tail, blades: q.blades, /* laid back by who runs; those that hang fly up as the head goes down, and fall as it comes up again */ ears: { laid: { walk: 0.1, trot: 0.35, gallop: 1 }[m.kind] ?? 0, lift: m.kind === 'gallop' ? 0.12 + 0.88 * Math.max(0, Math.cos(TAU * (phase - 0.36))) ** 1.4 : (m.kind === 'trot' ? 0.16 : 0.04) * (1 + Math.cos(2 * TAU * (phase - 0.12))), flick: [0, 0] } }; }
  // On flippers it hitches itself along: both fore ones forwards, and the body after them.
  const pull = Math.sin(TAU * phase), heave = Math.cos(TAU * phase), step = { z: 0.5 * pull }; return { bones: bonesOf(build, 'stand', undefined, bow, { fore: [step, step], hind: [step, step], pitch: 5 * heave, neck: 4 * heave }), turn: 0, nod: -3 * heave, tail: 3 * pull, breath: 0, tip: [] };
}
