// How a fish swims. A wave runs down the body from the head, hardly to be seen there and widest at the tail; the head swings a little
// against it, the fins at the breast steer. A thick fish bends only behind, an eel all along; a whale does the same up and down, and a ray
// beats the wings its fins have become. In a turn the body lies in the curve it swims. All of it is a function of the time, with a whole
// number of beats to a round.
import * as THREE from 'three';
import { chance, clamp, curve, lerp, smooth } from './words.ts';
import { askedWay, basis, Bones, follow, newAt, TAU, wrap, type Mover, type MoveSpec } from './going.ts';

export const FISH_MOVES = ['swim', 'hover'] as const;
export type FishMove = (typeof FISH_MOVES)[number];
export const FISH_MOVE_LIKE: Record<string, FishMove> = { swimming: 'swim', cruise: 'swim', cruising: 'swim', glide: 'swim', gliding: 'swim', circle: 'swim', circling: 'swim', dart: 'swim', leap: 'swim', jump: 'swim', fly: 'swim', school: 'swim', idle: 'hover', still: 'hover', hovering: 'hover', float: 'hover', floating: 'hover', drift: 'hover', rest: 'hover', stay: 'hover', breathe: 'hover' };
/** What a fish is like to one who has to move it: shares of its body, nose to root of the tail. */
export interface Gauge { /** Metres to one body. */ scale: number; long: number; half(t: number): number; tail: number; /** Moves up and down, not from side to side. */ level: boolean; upright: boolean; /** How many waves lie on it, and how evenly they are spread along it: 0 only behind, 1 all along. */ waves: number; even: number; solid: boolean; /** Fins that steer: where their root is. */ fins: { t: number; x: number; y: number; end: number }[]; /** A ray's wings: from where to where, and how far out. */ wings: { t0: number; t1: number; out: number } | null; seed: number }
const MID = 0.42, G = 9.81;
/** The bones of one fish, or of each of a school: stations down its line, its two steering fins, and a ray's wings. */
class Spine {
  readonly g: Gauge; readonly T: number[]; readonly count: number; private readonly amp: (t: number) => number;
  constructor(g: Gauge, few = false) { this.g = g; const l = g.tail; this.T = few ? [0.1, 0.45, 0.75, 1, 1 + 0.7 * l] : [0, 0.18, 0.34, 0.48, 0.6, 0.72, 0.84, 0.96, 1 + 0.45 * l, 1 + l]; if (g.upright) this.T = [MID]; this.count = this.T.length + 2 * g.fins.length + (g.wings ? 8 : 0); const thick = curve([[0, 0.17], [0.2, 0.1], [0.4, 0.13], [0.7, 0.42], [1, 1], [1.5, 1.8]]), thin = curve([[0, 0.28], [0.3, 0.42], [0.7, 0.75], [1, 1], [1.5, 1.4]]); this.amp = t => lerp(thick(t), thin(t), g.even); }
  names(p = ''): string[] { return [...this.T.map((_, i) => `${p}spine-${i + 1}`), ...this.g.fins.flatMap((_, i) => [`${p}fin-${i + 1}-left`, `${p}fin-${i + 1}-right`]), ...(this.g.wings ? ['left', 'right'].flatMap(s => ['fore', 'hind'].flatMap(e => [`${p}wing-${s}-${e}`, `${p}wing-${s}-${e}-tip`])) : [])]; }
  /** `phase`: where in the beat it is; `strong`: how wide it beats; `turn`: how far its whole length bends, in radians, to its left; `steer`: how the fins at the breast beat. */
  frames(phase: number, strong: number, turn: number, steer: number, fan: number): THREE.Matrix4[] {
    if (this.g.upright) { const a = TAU * phase; return [new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05 * strong * Math.sin(a + 1), 0.12 * strong * Math.sin(a), 0, 'YXZ')).setPosition(0, 0.05 * this.g.scale * strong * Math.sin(a), 0)]; }   // one that stands on its tail drifts up and down
    const { g } = this, S = g.scale, out: THREE.Matrix4[] = [], N = 48, end = this.T[this.T.length - 1], wide = (g.wings ? 0.02 : 0.105) * strong, h = (t: number) => wide * this.amp(t) * Math.sin(TAU * (phase - g.waves * t)), P: [number, number, number][] = [];
    // The curve of the turn first, from its middle both ways; the wave stands square to it.
    const a = (t: number) => -turn * (t - 0.34), step = end / N; { let x = 0, z = 0; const fore: [number, number, number][] = [], hind: [number, number, number][] = [[0, 0, a(MID)]]; for (let t = MID; t > 1e-6; t -= step) { const q = a(t - step / 2), d = Math.min(step, t); x += Math.sin(q) * d; z += Math.cos(q) * d; fore.unshift([x, z, a(Math.max(0, t - step))]); } x = z = 0; for (let t = MID; t < end; t += step) { const q = a(t + step / 2); x -= Math.sin(q) * step; z -= Math.cos(q) * step; hind.push([x, z, a(t + step)]); } P.push(...fore, ...hind); this.zero = fore.length; }
    const line = (t: number): { p: THREE.Vector3; yaw: number } => { const i = clamp(this.zero + (t - MID) / step, 0, P.length - 1.001), k = Math.floor(i), f = i - k, x = lerp(P[k][0], P[k + 1][0], f), z = lerp(P[k][1], P[k + 1][1], f), q = lerp(P[k][2], P[k + 1][2], f), y = h(t), dy = (h(t + 0.02) - h(t - 0.02)) / 0.04; return { p: new THREE.Vector3(x + Math.cos(q) * y, 0, z - Math.sin(q) * y), yaw: q - Math.atan(dy) }; };
    const stand = (l: { p: THREE.Vector3; yaw: number }): THREE.Matrix4 => { const c = Math.cos(l.yaw), s = Math.sin(l.yaw), p = l.p.clone().multiplyScalar(S); return g.level ? basis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, c, -s), new THREE.Vector3(0, s, c), new THREE.Vector3(0, p.x, p.z)) : basis(new THREE.Vector3(c, 0, -s), new THREE.Vector3(0, 1, 0), new THREE.Vector3(s, 0, c), p); };
    for (const t of this.T) out.push(stand(line(t)));
    g.fins.forEach((f, i) => { for (const q of [1, -1]) { const w = Math.sin(TAU * (fan + (q > 0 ? 0 : 0.5) + 0.2 * i)), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.4 * steer * Math.cos(TAU * (fan + (q > 0 ? 0 : 0.5))), q * (-0.35 * steer * w - (turn * q > 0 ? 0.5 * Math.abs(turn) : 0)), q * steer * w, 'ZYX')).setPosition(q * f.x * S, f.y * S, 0); out.push(stand(line(f.t)).multiply(M)); } });
    // A ray: each wing in four pieces, the wave going back along it and growing outwards.
    if (g.wings) { const w = g.wings, big = 0.42 * strong * w.out; for (const q of [1, -1]) for (const e of [0.22, 0.78]) for (const v of [0.45, 0.95]) { const t = lerp(w.t0, w.t1, e), y = (u: number, s: number) => big * u ** 1.7 * Math.sin(TAU * (phase - 0.62 * s)), lift = y(v, t), rise = (y(v + 0.03, t) - y(v - 0.03, t)) / (0.06 * w.out), tilt = (y(v, t + 0.03) - y(v, t - 0.03)) / 0.06; out.push(stand(line(t)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.atan(tilt), 0, q * Math.atan(rise), 'XYZ')).setPosition(q * v * w.out * S, lift * S, 0))); } } return out;
  }
  private zero = 0;
  /** Which bones a place of the fish follows; it was built straight, nose along +Z. */
  tie(p: THREE.Vector3, fins: boolean, put: (b: number, w: number) => void, from = 0): void {
    if (this.g.upright) { put(from, 1); return; } const { g, T } = this, S = g.scale, t = MID - p.z / S, x = Math.abs(p.x) / S, y = p.y / S, q = p.x >= 0 ? 0 : 1; let left = 1;
    if (g.wings) { const w = g.wings, v = x / w.out, at = from + T.length + 2 * g.fins.length + 4 * q, k = smooth(0.12, 0.45, v) * (fins || v > 0.3 ? 1 : 0.6); if (k > 0 && t > w.t0 - 0.1 && t < w.t1 + 0.12) { const e = clamp((clamp((t - w.t0) / (w.t1 - w.t0)) - 0.22) / 0.56), o = clamp((v - 0.45) / 0.5); put(at, k * (1 - e) * (1 - o)); put(at + 1, k * (1 - e) * o); put(at + 2, k * e * (1 - o)); put(at + 3, k * e * o); left -= k; } }
    else if (fins) g.fins.forEach((f, i) => { if (left < 1 || t < f.t - 0.06 || t > f.end + 0.05 || Math.abs(y - f.y) > 0.4) return; const k = smooth(0.7 * f.x, f.x * 1.15 + 0.012, x) * smooth(0.02, 0.05, Math.hypot(x - f.x, y - f.y, t - f.t) + 0.012); if (k > 0) { put(from + T.length + 2 * i + q, k); left -= k; } });
    if (left <= 0) return; let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const f = clamp((t - T[i]) / (T[i + 1] - T[i])); put(from + i, left * (1 - f)); put(from + i + 1, left * f);
  }
}
/** What a fish or a whole school of them does. `at`: where each of a school is and how it is turned, about the middle of them all. */
export function fishMover(kind: FishMove, o: MoveSpec, g: Gauge, pieces: { name: string; geometry: THREE.BufferGeometry }[], at: THREE.Vector3, facing: number, held: { pitch: number; roll: number }, school: { own: THREE.Matrix4; of: number }[] | null, spread = 0): Mover {
  const L = g.long, one = new Spine(g, !!school), many = school ?? [{ own: new THREE.Matrix4(), of: 0 }], n = many.length, usual = 1.05 * Math.sqrt(L), way = askedWay(o, at, facing, at.y, Math.max(L, spread), Math.max(1.6 * L, spread), undefined), said = typeof o.speed === 'number' && o.speed > 0 ? Math.min(40, o.speed) : 0, v = said || usual;
  const hz = clamp((kind === 'swim' ? v : 0.45 * usual) / (0.68 * L), 0.12, 9), seconds = way ? way.length / v : typeof o.seconds === 'number' && o.seconds > 0.3 ? Math.min(60, o.seconds) : Math.max(3, 4 / hz), beats = Math.max(1, Math.round(seconds * hz)), fans = Math.max(1, Math.round(seconds * clamp(hz * (kind === 'swim' ? 0.5 : 2.2), 0.3, 6))), here = newAt(), seed = g.seed, mine = (i: number, u: number) => (n === 1 ? new THREE.Vector3() : new THREE.Vector3(Math.sin(TAU * (u + chance(i, seed + 11))), 0.7 * Math.sin(TAU * (2 * u + chance(i, seed + 12))), Math.sin(TAU * (u + chance(i, seed + 13)))).multiplyScalar(0.28 * L));
  const strong = (kind === 'swim' ? 1 : 0.32) * lerp(1.12, 0.92, smooth(0.4, 4, L)), all = (u: number, turn: number): THREE.Matrix4[] => many.flatMap(({ own }, i) => { const f = one.frames(u * beats + (n > 1 ? chance(i, seed + 14) : 0), strong * (n > 1 ? 0.8 + 0.4 * chance(i, seed + 15) : 1), clamp(turn, -1.5, 1.5), (kind === 'swim' ? 0.16 : 0.5) * (g.solid ? 0.35 : 1), u * fans + (n > 1 ? chance(i, seed + 16) : 0)); if (n === 1) return f; const M = own.clone(), d = mine(i, u); M.elements[12] += d.x; M.elements[13] += d.y; M.elements[14] += d.z; return f.map(m => M.clone().multiply(m)); });
  const still = many.flatMap(({ own }) => { const f = one.frames(0, 0, 0, 0, 0); return n === 1 ? f : f.map(m => own.clone().multiply(m)); }), bones = new Bones(many.flatMap((_, i) => one.names(n > 1 ? `${i + 1}-` : '')), still, new THREE.Matrix4());
  if (n === 1) for (const p of pieces) follow(p.geometry, (q, _i, put) => one.tie(q, /fins/.test(p.name), put));
  const q0 = new THREE.Quaternion(), slow = (t: number) => TAU * wrap(t / seconds);
  return { kind, bones, seconds, loop: !way || way.closed, way, ground: false, pose(t) { const u = way && !way.closed ? clamp(t / seconds) : wrap(t / seconds); bones.set(all(u, way ? way.at(u, here).turn * L * 1.15 : 0)); }, root(t, p, q) {
    if (!way) return; const w = way.at(way.closed ? wrap(t / seconds) : clamp(t / seconds), here); p.copy(w.p); p.y += 0.02 * L * Math.sin(slow(t) * 2); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.yaw).multiply(q0.setFromEuler(new THREE.Euler(-w.climb - held.pitch, 0, -clamp(0.6 * Math.atan((v * v * w.turn) / G), -0.6, 0.6) - held.roll, 'YXZ')));
  } };
}
/** Ties each fish of a school to the bones it has among all of them. */
export function tieSchool(g: Gauge, geometry: THREE.BufferGeometry, name: string, first: number[], own: THREE.Matrix4[]): void {
  const s = new Spine(g, true), back = own.map(m => m.clone().invert()), v = new THREE.Vector3(); let k = 0; follow(geometry, (p, i, put) => { while (k < first.length - 1 && i >= first[k + 1]) k++; s.tie(v.copy(p).applyMatrix4(back[k]), /fins/.test(name), put, k * s.count); });
}
