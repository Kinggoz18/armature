// A dry tangle of bare twigs: what is left of a bush when it has withered. Torn off its root it is a ball that the wind rolls along; rooted it fans out from the
// ground. Boughs go out from one place and bend round, twigs leave them along the outside of it, and hair-thin ends cross between those.
import { GOLDEN, TAU, clamp, lerp, times, type Heap, type RGB, type V3 } from './tools.ts';
import { tube } from './sprigs.ts';

export function tangle(h: Heap, o: { tall: number; wide: number; many: number; full: number; rolls: boolean }, fine: 0 | 1, r: () => number, tint: () => RGB): void {
  const R: V3 = [o.wide / 2, o.rolls ? o.tall / 2 : o.tall, o.wide / 2], C: V3 = [0, o.rolls ? R[1] * 0.97 : 0, 0], size = Math.max(o.tall, o.wide) / 2, on = (d: V3, q: number): V3 => [C[0] + d[0] * R[0] * q, C[1] + d[1] * R[1] * q, C[2] + d[2] * R[2] * q], unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, out = (p: V3): number => Math.hypot((p[0] - C[0]) / R[0], (p[1] - C[1]) / R[1], (p[2] - C[2]) / R[2]), any = (k: number): V3 => [(r() - 0.5) * k, (r() - 0.5) * k, (r() - 0.5) * k], dark = (c: RGB, p: V3): RGB => times(c, 0.34 + 0.72 * clamp(out(p)) ** 1.6);
  const w0 = clamp(0.017 * size ** 0.8, 0.0025, 0.03) * (fine ? 1.5 : 1), n = Math.max(6, Math.round(o.many * (fine ? 0.6 : 1) * (0.7 + 0.8 * o.full))), way = (i: number): V3 => { const y = o.rolls ? 1 - (2 * (i + 0.5)) / n : 0.12 + 0.86 * ((i + 0.5) / n), q = Math.sqrt(Math.max(0, 1 - y * y)); return unit([q * Math.cos(i * GOLDEN) + 0.25 * (r() - 0.5), y + 0.2 * (r() - 0.5), q * Math.sin(i * GOLDEN) + 0.25 * (r() - 0.5)]); }, root: V3 = o.rolls ? on(unit([0.5, 0.25, -0.6]), 0.42) : [0, 0.01, 0];
  const line = (p: V3[], w: number, thin: number, sides: number, c: RGB): void => { tube(h, p, p.map((_, i) => w * lerp(1, thin, i / (p.length - 1))), sides, t => dark(c, p[Math.min(p.length - 1, Math.round(t * (p.length - 1)))])); };
  /** From a place on round the outside, keeping within it. */ const round = (p: V3, d: V3, long: number, m: number): V3[] => { const P: V3[] = [p]; let q = p, v = d; for (let j = 0; j < m; j++) { q = [q[0] + (v[0] * long) / m, q[1] + (v[1] * long) / m, q[2] + (v[2] * long) / m]; const e = out(q); if (e > 1) q = [C[0] + (q[0] - C[0]) / e, C[1] + (q[1] - C[1]) / e, C[2] + (q[2] - C[2]) / e]; if (q[1] < 0.004) q = [q[0], 0.004, q[2]]; P.push(q); const back = unit([C[0] - q[0], C[1] - q[1], C[2] - q[2]]); v = unit([v[0] + back[0] * 0.35 + (r() - 0.5) * 0.5, v[1] + back[1] * 0.35 + (r() - 0.5) * 0.5, v[2] + back[2] * 0.35 + (r() - 0.5) * 0.5]); } return P; };
  for (let i = 0; i < n; i++) {
    const d = way(i), c = tint(), end = on(d, 0.82 + 0.16 * r()), bow = any(0.5 * size), P: V3[] = [0, 0.3, 0.6, 1].map(t => { const s = Math.sin(Math.PI * t), q: V3 = [lerp(root[0], end[0], t) + bow[0] * s, lerp(root[1], end[1], t) + bow[1] * s, lerp(root[2], end[2], t) + bow[2] * s]; return [q[0], Math.max(q[1], 0.004), q[2]] as V3; }); line(P, w0 * (0.75 + 0.5 * r()), 0.4, fine ? 3 : 5, c);
    const twigs = Math.round((fine ? 4 : 9) * (0.6 + 0.8 * o.full)); for (let j = 0; j < twigs; j++) {
      const t = 0.3 + 0.7 * ((j + r()) / twigs), f = Math.min(2.999, t * 3), k = Math.floor(f), p: V3 = [0, 1, 2].map(a => lerp(P[k][a], P[k + 1][a], f - k)) as V3, a = j * GOLDEN + i, side = unit([Math.cos(a) + 0.4 * d[0], 0.9 * (r() - 0.45) + 0.4 * d[1], Math.sin(a) + 0.4 * d[2]]), Q = round(p, side, size * (0.55 + 0.6 * r()), fine ? 2 : 3); line(Q, w0 * 0.42, 0.45, 3, times(c, 0.9 + 0.3 * r()));
      if (!fine) for (let m = 0; m < 4; m++) { const s = Q[1 + Math.floor(r() * (Q.length - 1))], b = r() * TAU; line(round(s, unit([Math.cos(b), 1.2 * (r() - 0.4), Math.sin(b)]), size * (0.25 + 0.4 * r()), 2), w0 * 0.2, 0.5, 3, times(c, 1.05 + 0.3 * r())); }
    }
  }
  // It lies on the ground on whatever of it is lowest.
  h.sink(h.reach().low + 0.006);
}
