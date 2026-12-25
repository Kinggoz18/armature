// What a movement that was read from a clip is at any moment between those it was kept at.
import type { Movement, WayName } from './movement.ts';
import { clamp, wrap } from './sums.ts';

export type V3 = [number, number, number];
/** Of somebody on two legs, at a share `u` of the whole, or of the rounds since it began. */
export interface Played { /** Which way a bone points. */ way(w: WayName, u: number): V3; /** Where the middle of the hips is, in heights: aside to their left, up, ahead. */ hips(u: number): V3; /** How far everything is off the ground, in heights. */ lift(u: number): number; stands(side: 'right' | 'left', u: number): boolean }
export function played(m: Movement): Played {
  const n = m.moments, W = m.ways!, L = m.lift, q = (j: number): number => (m.loops ? ((j % n) + n) % n : clamp(j, 0, n - 1)), spot = (u: number): [number, number] => { const x = m.loops ? wrap(u) * n : clamp(u, 0, 1) * (n - 1), i = Math.min(Math.floor(x), n - 1); return [i, x - i]; };
  /** Smooth between the moments, and round where it comes round. */
  const track = (l: readonly number[], u: number): V3 => { const [i, f] = spot(u), a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), f2 = f * f, f3 = f2 * f, one = (e: number): number => { const A = l[3 * a + e], B = l[3 * b + e], C = l[3 * c + e], D = l[3 * d + e]; return B + 0.5 * ((C - A) * f + (2 * A - 5 * B + 4 * C - D) * f2 + (3 * B - A - 3 * C + D) * f3); }; return [one(0), one(1), one(2)]; };
  return {
    way: (w, u) => { const v = track(W[w], u), k = Math.hypot(...v) || 1; return [v[0] / k, v[1] / k, v[2] / k]; }, hips: u => track(m.hips!, u), lift: u => { if (!L) return 0; const [i, f] = spot(u); return L[i] + (L[q(i + 1)] - L[i]) * f; },
    stands: (side, u) => (m.stands?.[side] ?? []).some(([a, b]) => (m.loops ? wrap(u - a) <= b - a : u >= a - 1e-6 && u <= b + 1e-6)),
  };
}
