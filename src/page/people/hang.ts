// What hangs from the hips of somebody who moves: a skirt, a coat, an apron. It is held up by a ring of panels round the waist, each of two
// lengths with a hinge between them, so that a knee can push the lower one out and leave the upper one. Here is where the panels are, which of them
// a point of the cloth goes with, and how far out each has to be, at the least, for the cloth to lie on the legs and not in them.
import { add3, back, by, clamp, dot3, mix, smooth, sub3, type Turn, type V3 } from './field.ts';
import type { Bones, Joint } from './bones.ts';

const N = 10, FINE = 2 * N, BINS = 10, R = Math.PI / 180;
/** A place of the cloth on a panel: out from the hips' middle, aside, down from the waist, and how much of it goes with the lower length. */
interface Sample { o: number; s: number; d: number; low: number; near: number[] }
export interface Ring {
  count: number; /** How long the upper and the lower length are. */ long: [number, number];
  /** Where a panel hangs from at first, upper and lower, and its ways: out, aside and down. */ edges: { upper: V3; lower: V3; out: V3; side: V3; down: V3 }[];
  /** How much a point goes with the ring and not with the hips, and with which panels: numbers of them, the upper of panel q being 2q and its lower 2q + 1. */ weigh(p: V3): { share: number; got: [number, number][] };
  /** The least angle of each panel at a moment, in degrees: its upper length against the hips, and its lower one, also against the hips. */ least(q: Bones): Float64Array;
}
export function ringOf(b: Bones, cloths: { pos: Float32Array; part: (i: number) => number; hem: number }[], pad: number): Ring {
  const s = b.size, H = s.height, pel = b.pelvis, lift = 0.05 * H, total = lift + s.hip - Math.min(...cloths.map(c => c.hem)), mid = 0.46 * total, soft = Math.min(0.055 * H, 0.42 * mid), lowOf = (d: number): number => smooth(mid - soft, mid + soft, d), local = (p: V3): V3 => back(pel.turn, sub3(p, pel.at));
  // The inmost cloth all round and all the way down: it is what a leg meets first.
  const far = Array.from({ length: FINE }, () => new Float64Array(BINS + 1)); for (const c of cloths) for (let i = 0; i < c.pos.length; i += 3) { if (c.part(i / 3)) continue; const p = local([c.pos[i], c.pos[i + 1], c.pos[i + 2]]), d = lift - p[1]; if (d < 0) continue; const q = Math.round((((Math.atan2(p[0], p[2]) / (2 * Math.PI)) * FINE) % FINE) + FINE) % FINE, k = Math.round(clamp(d / total, 0, 1) * BINS), r = Math.hypot(p[0], p[2]); far[q][k] = far[q][k] ? Math.min(far[q][k], r) : r; } const usual = Math.max(0.1 * H, ...far.map(f => f[1])); for (const f of far) for (let k = 0; k <= BINS; k++) if (!f[k]) f[k] = k ? f[k - 1] : f[1] || usual;
  const at = (line: number, d: number): number => { const f = far[((line % FINE) + FINE) % FINE], x = clamp(d / total, 0, 1) * BINS, i = Math.min(BINS - 1, Math.floor(x)); return mix(f[i], f[i + 1], x - i); };
  const panels = Array.from({ length: N }, (_, q) => { const a = (q / N) * 2 * Math.PI, out: V3 = [Math.sin(a), 0, Math.cos(a)], side: V3 = [Math.cos(a), 0, -Math.sin(a)], r0 = Math.max(0.02, at(2 * q, 0) * 0.96), r1 = at(2 * q, mid), cloth: Sample[] = []; for (const line of [-1, 0, 1]) for (let i = 0; i < 9; i++) { const d = mix(0.16 * total, total, i / 8), c = (line / FINE) * 2 * Math.PI, r = at(2 * q + line, d); cloth.push({ o: r * Math.cos(c), s: r * Math.sin(c), d, low: lowOf(d), near: [] }); } return { out, side, r0, r1, cloth }; });
  /** The four bones of the legs, each with its thickness and what is worn on it. */
  const legsOf = (q: Bones): number[][] => q.legs.flatMap(l => ([[l.hip, l.knee, s.rThigh, s.rKnee * 1.06], [l.knee, l.ankle, s.rCalf * 1.08, s.rAnkle]] as [V3, V3, number, number][]).map(([p, e, a, c]) => { const d = sub3(e, p), m = 0.012 * H + pad; return [p[0], p[1], p[2], d[0], d[1], d[2], dot3(d, d), a + m, c + m]; }));
  /** Whether a panel is clear of the legs with its two lengths so far out: 0 if it is, 1 if the upper has to go further, 2 if the lower. At first, how much of a leg's thickness there is room for as it hangs. */
  const hit = (P: (typeof panels)[number], hips: Joint, legs: number[][], u: number, v: number, measure = false): 0 | 1 | 2 => {
    const T: Turn = hips.turn, up = T[1], o0 = add3(hips.at, up, lift), out = by(T, P.out), side = by(T, P.side), cu = Math.cos(u * R), su = Math.sin(u * R), cv = Math.cos(v * R), sv = Math.sin(v * R), mo = P.r0 + (P.r1 - P.r0) * cu + mid * su, md = mid * cu - (P.r1 - P.r0) * su;
    for (const c of P.cloth) {
      let o = 0, d = 0; if (c.low < 1) { const w = 1 - c.low, x = c.o - P.r0; o += w * (P.r0 + x * cu + c.d * su); d += w * (c.d * cu - x * su); } if (c.low > 0) { const x = c.o - P.r1, y = c.d - mid; o += c.low * (mo + x * cv + y * sv); d += c.low * (md + y * cv - x * sv); }
      const px = o0[0] + out[0] * o + side[0] * c.s - up[0] * d, py = o0[1] + out[1] * o + side[1] * c.s - up[1] * d, pz = o0[2] + out[2] * o + side[2] * c.s - up[2] * d; for (let i = 0; i < 4; i++) {
        const l = legs[i], t = clamp(((px - l[0]) * l[3] + (py - l[1]) * l[4] + (pz - l[2]) * l[5]) / l[6], 0, 1), x = px - l[0] - l[3] * t, y = py - l[1] - l[4] * t, z = pz - l[2] - l[5] * t, far2 = Math.sqrt(x * x + y * y + z * z), thick = l[7] + (l[8] - l[7]) * t; if (measure) { c.near[i] = Math.min(1, far2 / thick); continue; }
        // In the leg; or on the inner side of it, which is to have gone through it.
        const r = thick * c.near[i]; if (far2 < r - 0.0005 || (c.near[i] > 0.6 && t > 0.02 && t < 0.98 && x * out[0] + y * out[1] + z * out[2] < 0 && Math.abs(x * side[0] + y * side[1] + z * side[2]) < r * 0.8)) return c.d <= mid ? 1 : 2;
      }
    } return 0;
  };
  { const legs = legsOf(b); for (const P of panels) hit(P, pel, legs, 0, 0, true); }
  return {
    count: N, long: [mid, total - mid], edges: panels.map(P => { const out = by(pel.turn, P.out), top = add3(pel.at, pel.turn[1], lift); return { upper: add3(top, out, P.r0), lower: add3(add3(top, out, P.r1), pel.turn[1], -mid), out, side: by(pel.turn, P.side), down: pel.turn[1].map(v => -v) as V3 }; }),
    weigh(p) { const q = local(p), d = lift - q[1], share = smooth(0, 0.055 * H, d); if (share <= 0) return { share: 0, got: [] }; const a = ((Math.atan2(q[0], q[2]) / (2 * Math.PI)) * N + N) % N, i = Math.floor(a) % N, j = (i + 1) % N, f = a - Math.floor(a), low = lowOf(d); return { share, got: [[2 * i, (1 - f) * (1 - low)], [2 * j, f * (1 - low)], [2 * i + 1, (1 - f) * low], [2 * j + 1, f * low]] }; },
    least(q) { const out = new Float64Array(2 * N), legs = legsOf(q); panels.forEach((P, k) => { let u = -5, v = -8; for (let i = 0; i < 90; i++) { const h = hit(P, q.pelvis, legs, u, v); if (!h) break; if (h === 2 && v < Math.min(84, u + 58)) v += 2.5; else if (u < 74) { u += 2; v = Math.max(v, u - 30); } else break; } out[2 * k] = u; out[2 * k + 1] = v; }); return out; },
  };
}
