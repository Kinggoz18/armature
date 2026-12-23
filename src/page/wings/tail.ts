// Tails: twelve or so long feathers on one root, the middle ones on top, lying close like a hand of cards or spread; what makes one tail
// square and another forked is only how long each is. A cock's sickles and a train of plumes are more of the same, bent or in ranks.
import * as THREE from 'three';
import { chance, clamp, deg, lerp, smooth } from './words.ts';
import { MAKES, type Kind, type Rib } from './plume.ts';
import type { Dress } from './coat.ts';
import { feather } from './wing.ts';
import type { Place } from './places.ts';
import type { Stance } from './stance.ts';

export const TAILS = ['square', 'round', 'forked', 'wedge', 'fan', 'streamers', 'sickle', 'train'] as const;
export interface Tail { length: number; shape: (typeof TAILS)[number]; /** Degrees from its one edge to the other. */ spread: number; feathers: number }
/** A feather that leaves a place in a way and bends as it goes: `bend` degrees towards the ground of its own up. */
export function stray(kind: Kind, p: THREE.Vector3, way: THREE.Vector3, up: THREE.Vector3, long: number, bend: (s: number) => number): Rib[] {
  const rows = MAKES[kind].rows, side = new THREE.Vector3().crossVectors(way, up).normalize(), out: Rib[] = [], N = 24, line: { p: THREE.Vector3; d: THREE.Vector3 }[] = [{ p: p.clone(), d: way.clone() }]; for (let i = 1; i <= N; i++) { const a = deg(bend((i - 0.5) / N)), d = way.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, -Math.sin(a)); line.push({ p: line[i - 1].p.clone().addScaledVector(d, long / N), d }); }
  for (const v of rows) { const l = line[Math.round(v * N)]; out.push({ p: l.p.clone(), side: side.clone(), up: new THREE.Vector3().crossVectors(side, l.d).normalize() }); } return out;
}
export function layTail(s: Stance, t: Tail, D: Dress): THREE.Vector3 {
  const n = t.feathers, B = s.tailWay, U = s.tailUp, X = new THREE.Vector3().crossVectors(B, U).normalize(), root = s.tailRoot.clone().addScaledVector(B, -0.07), wide = clamp(0.125 * t.length ** 0.62, 0.045, 0.17), T: Place[] = ['tail', 'upperparts'], ends = D.plan.paint.get('tail-tip') ?? null, edges = D.plan.paint.get('tail-edges'), end = root.clone().addScaledVector(B, t.length); let i = 900;
  const share = (x: number): number => { const a = Math.abs(x); switch (t.shape) { case 'round': case 'fan': return 1 - 0.16 * a * a; case 'wedge': return 1 - 0.58 * a ** 1.05; case 'forked': return 0.52 + 0.48 * a ** 1.7; case 'streamers': return a < 1.2 / n ? 1 : 0.36 - 0.05 * a; case 'sickle': case 'train': return 0.34 - 0.05 * a * a; default: return 1 - 0.03 * a * a; } };
  // The outer ones first and lowest; each pair nearer the middle lies on them. A folded tail is roofed, its outer feathers sloping down to either side, so that it
  // is as good as ever a fifth of its length high from the side as well; spread, it lies flat.
  const roof = deg(lerp(54, 10, smooth(24, 95, t.spread))), fold = Math.max(t.spread, 17), half = 0.045 + 0.03 * Math.min(1, t.length);
  for (let k = 0; k < n; k++) {
    const x = (2 * k) / (n - 1) - 1, q = Math.abs(x), a = deg((q * fold) / 2), lean = roof * q, out = X.clone().multiplyScalar(Math.sign(x) * Math.cos(lean)).addScaledVector(U, -Math.sin(lean)), len = t.length * share(x) * (0.98 + 0.04 * chance(k, 81)), way = B.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a)), p = root.clone().addScaledVector(out, q * half).addScaledVector(U, -0.012 * q + 0.004), up = U.clone().multiplyScalar(Math.cos(lean)).addScaledVector(X, Math.sign(x) * Math.sin(lean)).normalize(), outer = Math.abs(x) > 0.86 && edges !== undefined, kind: Kind = t.shape === 'streamers' && Math.abs(x) < 1.2 / n ? 'plume' : t.shape === 'forked' && Math.abs(x) > 0.8 ? 'quill' : 'rudder';
    feather(D, { kind, ribs: stray(kind, p, way, up, len + 0.07, z => 4 * z * z), wide: wide * (kind === 'plume' ? 0.6 : 1) * (t.shape === 'fan' ? 1.25 : 1), places: outer ? ['tail-edges', ...T] : T, i: i++, long: len, flip: x > 0, tip: ends, tipTo: 0.22, root: 0.72 });
  }
  if (t.shape === 'sickle') {
    // Long bent ones over a short fan: up, over, and down behind; the two longest in the middle, shorter and lower ones round them.
    for (let k = 0; k < 30; k++) { const q = k % 2 ? 1 : -1, r = Math.floor(k / 2) / 14, a = deg(q * (3 + 24 * r)), len = t.length * lerp(1, 0.4, r ** 0.8) * (0.92 + 0.16 * chance(k, 83)), rise = deg(lerp(10, -34, r) + 8 * (chance(k, 84) - 0.5)), way = B.clone().multiplyScalar(Math.cos(a) * Math.cos(rise)).addScaledVector(X, Math.sin(a)).addScaledVector(U, Math.sin(rise)).normalize(), p = root.clone().addScaledVector(X, q * (0.008 + 0.05 * r)).addScaledVector(U, 0.05 - 0.07 * r), up = new THREE.Vector3().crossVectors(X, way).normalize().addScaledVector(X, q * 0.22).normalize(), over = lerp(152, 96, r) * (0.92 + 0.16 * chance(k, 85)); if (up.dot(U) < 0) up.negate(); feather(D, { kind: 'blade', ribs: stray('blade', p, way, up, len, z => over * z ** 1.35), wide: clamp(0.1 * t.length, 0.05, 0.13) * lerp(1.1, 0.75, r), places: T, i: i++, long: len, flip: q > 0, tip: null, root: 0.66, dome: 0.1 }); }
    end.copy(root).addScaledVector(B, t.length * 0.5);
  }
  if (t.shape === 'train') {
    // Ranks of plumes, each rank longer than the one before it and lying behind it.
    const ranks = 7, all = Math.round(clamp(46 + t.spread * 0.62, 50, 170)); for (let k = 0; k < all; k++) { const r = ranks - 1 - (k % ranks), m = Math.floor(k / ranks), per = Math.ceil(all / ranks), x = per > 1 ? ((m + (r % 2) * 0.5 + 0.12 * (chance(k, 87) - 0.5)) / (per - 0.5)) * 2 - 1 : 0, a = deg((x * Math.max(t.spread, 16)) / 2), len = t.length * lerp(0.38, 1, ((r + 1) / ranks) ** 0.8) * (1 - (t.spread > 90 ? 0.06 : 0.1) * x * x) * (0.97 + 0.06 * chance(k, 89)), way = B.clone().multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)), up = U.clone(), p = root.clone().addScaledVector(X, x * 0.07).addScaledVector(U, 0.012 + 0.034 * (1 - r / ranks)); feather(D, { kind: 'eye', ribs: stray('eye', p, way, up, len, z => (t.spread > 90 ? 7 * z * z : 3 * z)), wide: clamp(0.05 * t.length + 0.05, 0.06, 0.22), places: T, i: i++, long: len, flip: chance(k, 91) < 0.5, root: 0.62, dome: 0.03 }); }
  }
  // Coverts over the roots, above and below: the last of the body's own feathers, lying along the tail.
  const cl = Math.min(0.34, 0.14 + 0.2 * t.length), tight = 1 - 0.5 * smooth(40, 160, t.spread), open = Math.min(70, t.spread * 0.62 + 8); const bent = t.shape === 'sickle'; for (const [sgn, pl] of [[1, bent ? ['tail-coverts', 'tail', 'upperparts'] : ['tail-coverts', 'rump', 'upperparts']], [-1, ['undertail', 'vent', 'underparts']]] as [number, Place[]][]) for (let r = 0; r < 5; r++) { const m = 4 + (r % 2); for (let k = 0; k < m; k++) { const x = (2 * k) / (m - 1) - 1, a = deg((x * open) / 2), way = B.clone().multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)).addScaledVector(U, sgn > 0 ? -0.05 : 0.02).normalize(), up = U.clone().multiplyScalar(sgn).addScaledVector(X, x * 0.5).normalize(), len = cl * (1 - 0.13 * r) * (0.88 + 0.24 * chance(k * 7 + r, 93)) * tight, p = root.clone().addScaledVector(B, 0.035 - 0.032 * r).addScaledVector(X, x * (0.05 + 0.007 * r)).addScaledVector(U, sgn > 0 ? (0.012 + 0.014 * r) * (1 - 0.35 * x * x) : -(0.03 + 0.013 * r) * (1 - 0.2 * x * x) - 0.01); const kind: Kind = sgn > 0 ? bent ? 'hackle' : 'cover' : 'soft'; feather(D, { kind, ribs: stray(kind, p, way, up, len * (bent && sgn > 0 ? 1.5 : 1), z => (bent && sgn > 0 ? 95 * z : 2 * z)), wide: len * (bent && sgn > 0 ? 0.34 : 0.55), places: pl, i: i++, long: len, flip: false, root: 0.74, dome: 0.12 }); } }
  return end;
}
