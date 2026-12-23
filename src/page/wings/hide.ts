// The hide of what swims, painted: colours by place run into one another as they do in water, markings lie over them, and over all of it
// lie the scales, each with its own tone, a dark rim and a lit face, rows of them that grow smaller towards the tail as the body does. The
// edge of the gill cover, the line along the side and the pores are in it too. It is one picture and one relief, worked out place by place
// on the unrolled body: along it from the nose to the root of the tail, and round it from the back over one side and the belly.
import * as THREE from 'three';
import { fbm } from '../geo/noise.ts';
import { chance, clamp, lerp, mixed, smooth, type RGB } from './words.ts';
import { bookOf, type Plan } from './places.ts';

const DEPTH = { back: 0, sides: 0.1, belly: 0.2, head: 1, nape: 1.2, face: 1.3, forehead: 1.4, snout: 1.6, cheek: 1.5, 'gill-cover': 1.4, throat: 1.3, chin: 1.7, lips: 3, 'back-line': 2, 'side-line': 2.2, 'belly-line': 2, 'tail-root': 1.5, 'front-half': 0.5, 'hind-half': 0.5, 'eye-band': 2.4, fins: 1, 'fin-tips': 3, dorsal: 2, anal: 2, pectoral: 2, pelvic: 2, tail: 2, 'tail-tips': 3 } as const;
export type Place = keyof typeof DEPTH;
const LIKE: Record<string, Place> = { top: 'back', upperparts: 'back', dorsum: 'back', side: 'sides', flanks: 'sides', flank: 'sides', body: 'sides', underside: 'belly', underparts: 'belly', bottom: 'belly', under: 'belly', nose: 'snout', muzzle: 'snout', mouth: 'lips', mask: 'eye-band', 'eye-stripe': 'eye-band', eyes: 'eye-band', gills: 'gill-cover', operculum: 'gill-cover', cheeks: 'cheek', 'lateral-line': 'side-line', stripe: 'side-line', 'tail-base': 'tail-root', peduncle: 'tail-root', 'tail-stem': 'tail-root', 'caudal-peduncle': 'tail-root', 'tail-fin': 'tail', caudal: 'tail', fluke: 'tail', flukes: 'tail', 'dorsal-fin': 'dorsal', 'back-fin': 'dorsal', 'anal-fin': 'anal', 'pectoral-fins': 'pectoral', pectorals: 'pectoral', 'side-fins': 'pectoral', flippers: 'pectoral', wings: 'pectoral', 'pelvic-fins': 'pelvic', pelvics: 'pelvic', 'fin-edges': 'fin-tips', 'fin-margins': 'fin-tips', 'fin-edge': 'fin-tips', 'tail-edge': 'tail-tips', front: 'front-half', rear: 'hind-half', hind: 'hind-half' };
export const MARKS = ['bars', 'stripes', 'spots', 'patches', 'net', 'maze', 'speckles', 'eyespot'] as const;
export type Mark = (typeof MARKS)[number];
export const BOOK = bookOf<Place, Mark>(DEPTH, LIKE, MARKS, { bands: 'bars', barred: 'bars', 'vertical-bars': 'bars', 'vertical-stripes': 'bars', rings: 'bars', lines: 'stripes', 'horizontal-stripes': 'stripes', striped: 'stripes', dots: 'spots', patchy: 'patches', blotches: 'patches', pied: 'patches', marbled: 'patches', reticulated: 'net', mesh: 'net', labyrinth: 'maze', mottled: 'speckles', freckles: 'speckles', mottle: 'speckles', eyespots: 'eyespot', ocellus: 'eyespot', eye: 'eyespot' }, 'spots', ['at', 'edge']);
export type SwimPlan = Plan<Place, Mark>;

/** What the painter has to know of the body it paints. */
export interface Hide { seed: number; plan: SwimPlan; /** Where the head ends, how far the mouth goes back, where the eye is: shares of the body. */ head: number; mouth: number; eye: { t: number; y: number; r: number }; gill: 'cover' | 'slits' | 'none'; /** Of a scale, as a share of the body; 0 for none. */ scale: number; shine: number; rough: number; line: boolean; /** The body's girth, and a place of it with its left at +x, in body lengths. */ girth(t: number): number; place(t: number, a: number): [number, number, number]; /** Where the lips meet: degrees up from the belly. */ lip(t: number): number }
/** How far back the edge of the gill cover is at a height of the side: furthest at the middle. */
export const gillAt = (head: number, a: number): number => head * (1 - 0.24 * (1 - Math.abs(Math.sin(a))) ** 1.25);

/** How much a place on the unrolled body belongs to each named one. `y` runs from 1 on the back to -1 under the belly. */
export function placesAt(h: Hide, t: number, y: number, a: number, wob: number): Partial<Record<Place, number>> {
  const H = h.head, g = gillAt(H, a), head = 1 - smooth(g - 0.004, g + 0.004, t), q = t / H, e = h.eye, far = Math.hypot((t - e.t) / H, (y - e.y) * 0.32), Y = y + 0.1 * wob;
  return { back: smooth(0.12, 0.72, Y), sides: smooth(0.95, 0.5, Math.abs(Y)), belly: smooth(-0.28, -0.74, Y), head, face: head * smooth(0.74, 0.5, q), forehead: head * smooth(0.45, 0.7, y) * smooth(0.95, 0.6, q), snout: head * smooth(0.3, 0.16, q), cheek: head * smooth(0.42, 0.56, q) * smooth(0.9, 0.74, q) * smooth(0.5, 0.2, y) * smooth(-0.75, -0.45, y), 'gill-cover': head * smooth(0.6, 0.68, q), throat: smooth(-0.4, -0.65, y) * smooth(1.15, 0.9, q) * smooth(0.1, 0.25, q), chin: head * smooth(-0.35, -0.6, y) * smooth(0.45, 0.25, q), nape: smooth(0.5, 0.75, y) * smooth(0.7, 0.9, q) * smooth(1.6, 1.25, q),
    lips: h.mouth > 0 ? smooth(h.mouth * 1.08, h.mouth * 0.94, t) * smooth(0.4, 0.2, Math.abs(a > Math.PI ? 2 * Math.PI - a - (Math.PI - h.lip(t)) : a - (Math.PI - h.lip(t)))) : 0, 'back-line': smooth(0.84, 0.95, y + 0.02 * wob), 'belly-line': smooth(-0.84, -0.95, y), 'side-line': smooth(0.2, 0.12, Math.abs(y - 0.06 + 0.02 * wob)) * smooth(H * 0.9, H * 1.02, t), 'tail-root': smooth(0.84, 0.9, t + 0.012 * wob), 'front-half': smooth(0.52, 0.46, t + 0.02 * wob), 'hind-half': smooth(0.48, 0.54, t + 0.02 * wob), 'eye-band': smooth(0.2, 0.13, Math.abs(q - e.t / H + 0.05 * wob)) * smooth(1.05, 0.95, q), ...(far > 9 ? {} : {}) };
}

const DRAWN = new Map<string, { map: THREE.DataTexture; relief: THREE.DataTexture }>();
export function paintHide(h: Hide): { map: THREE.DataTexture; relief: THREE.DataTexture } {
  const W = 1280, N = 640, key = JSON.stringify([h.seed, h.plan.base, [...h.plan.paint], h.plan.patterns.map(p => [p.kind, p.color, p.size, p.amount, p.on, p.more]), h.head, h.mouth, h.eye, h.gill, h.scale, h.shine, h.rough, h.line, h.girth(0.3), h.girth(0.8)]), had = DRAWN.get(key); if (had) return had;
  const out = new Uint8Array(W * N * 4), rel = new Uint8Array(W * N * 4), high = new Float32Array(W * N), amp = Math.max(0.006, h.scale * 0.26), gw = 193, gn = 129;
  // Slow fields on a coarse grid: how edges waver, where patches are, the tone of the hide.
  const f1 = fbm(h.seed + 11, 3), f2 = fbm(h.seed + 23, 3), f3 = fbm(h.seed + 37, 2), patchy = h.plan.patterns.filter(p => p.kind === 'patches'), k2 = patchy.length ? 0.55 / Math.max(0.08, patchy[0].size * 1.7) : 1, wob = new Float32Array(gw * gn), pat = new Float32Array(gw * gn), ton = new Float32Array(gw * gn);
  for (let j = 0; j < gn; j++) for (let i = 0; i < gw; i++) { const [x, y, z] = h.place(i / (gw - 1), (j / (gn - 1)) * Math.PI * 2), o = j * gw + i; wob[o] = f1(x * 9, y * 9, z * 9); pat[o] = patchy.length ? f2(x * k2 * 1.2, y * k2, z * k2) : 0; ton[o] = f3(x * 5, y * 5, z * 5); }
  const read = (F: Float32Array, u: number, v: number): number => { const x = u * (gw - 1), y = v * (gn - 1), i = Math.min(gw - 2, x | 0), j = Math.min(gn - 2, y | 0), fx = x - i, fy = y - j, o = j * gw + i; return (F[o] * (1 - fx) + F[o + 1] * fx) * (1 - fy) + (F[o + gw] * (1 - fx) + F[o + gw + 1] * fx) * fy; };
  // Scales: how many go round, and where along the body each file of them begins, closer as they get smaller.
  const most = Math.max(...Array.from({ length: 21 }, (_, i) => h.girth(i / 20))), files = h.scale > 0 ? Math.max(8, 2 * Math.round(most / h.scale)) : 0, phase = new Float32Array(W); { let c = 0; for (let i = 0; i < W; i++) { phase[i] = c; if (h.scale > 0) c += 1 / W / (h.scale * 0.92 * Math.max(0.3, h.girth((i + 0.5) / W) / most) ** 0.75); } }
  const girths = Float32Array.from({ length: W }, (_, i) => Math.max(0.01, h.girth((i + 0.5) / W))), along = new Float32Array(W); { let c = 0, r0 = h.girth(0) / 6.283; for (let i = 0; i < W; i++) { const r = h.girth((i + 0.5) / W) / 6.283; c += hyp(1 / W, r - r0); r0 = r; along[i] = c; } }
  // Colours by place change slowly: worked out on a finer grid of their own and read between.
  const cw = 385, cn = 193, C = new Float32Array(cw * cn * 3), plan = h.plan, marks = plan.patterns, on = marks.map(() => new Float32Array(cw * cn));
  for (let j = 0; j < cn; j++) { const a = (j / (cn - 1)) * Math.PI * 2, y = Math.cos(a); for (let i = 0; i < cw; i++) { const t = i / (cw - 1), w = placesAt(h, t, y, a, read(wob, t, j / (cn - 1))), o = j * cw + i; let c = plan.base; for (const k of plan.order) { const s = smooth(0.1, 0.9, w[k] ?? 0); if (s > 0) c = mixed(c, plan.paint.get(k)!, s); } C[3 * o] = c[0]; C[3 * o + 1] = c[1]; C[3 * o + 2] = c[2]; marks.forEach((m, q) => { on[q][o] = m.on ? Math.max(0, ...m.on.map(k => smooth(0.35, 0.6, w[k] ?? 0))) : 1; }); } }
  // Each row of the picture lies between two rows of a slow grid: those are run together once, and then only read along.
  const row = (F: Float32Array, wide: number, high: number, n: number, out: Float32Array) => (v: number): void => { const y = v * (high - 1), j = Math.min(high - 2, y | 0), f = y - j, o = j * wide * n, d = wide * n; for (let i = 0; i < d; i++) out[i] = F[o + i] * (1 - f) + F[o + d + i] * f; };
  const rC = new Float32Array(cw * 3), rW = new Float32Array(gw), rT = new Float32Array(gw), rP = new Float32Array(gw), rO = marks.map(() => new Float32Array(cw)), turn = [row(C, cw, cn, 3, rC), row(wob, gw, gn, 1, rW), row(ton, gw, gn, 1, rT), row(pat, gw, gn, 1, rP), ...rO.map((o, q) => row(on[q], cw, cn, 1, o))];
  const list = marks.map((m, q) => ({ m, q, at: numbers(m.more.at), rim: m.more.edge ? hexOf(m.more.edge) : null, step: m.kind === 'bars' ? Math.max(0.02, m.size * 2) : Math.max(0.012, m.size) }));
  for (let j = 0; j < N; j++) {
    const v = (j + 0.5) / N, a = v * Math.PI * 2, y = Math.cos(a), sd = v < 0.5 ? 0 : 1, half = v < 0.5 ? v : 1 - v, side = Math.abs(Math.sin(a)), g = gillAt(h.head, a); for (const f of turn) f(v); let o = 4 * j * W;
    for (let i = 0; i < W; i++, o += 4) {
      const t = (i + 0.5) / W, G = girths[i], S = along[i], gx = t * (gw - 1), g0 = gx < gw - 1 ? gx | 0 : gw - 2, gf = gx - g0, w = rW[g0] * (1 - gf) + rW[g0 + 1] * gf, tn = rT[g0] * (1 - gf) + rT[g0 + 1] * gf, s = half * G, kx = t * (cw - 1), k0 = kx < cw - 1 ? kx | 0 : cw - 2, kf = kx - k0, q0 = 3 * k0; let r = rC[q0] * (1 - kf) + rC[q0 + 3] * kf, gr = rC[q0 + 1] * (1 - kf) + rC[q0 + 4] * kf, b = rC[q0 + 2] * (1 - kf) + rC[q0 + 5] * kf, up = 0.5;
      // Markings, the later over the earlier.
      for (const { m, q, at, rim, step } of list) {
        const p = rO[q][k0] * (1 - kf) + rO[q][k0 + 1] * kf; if (p < 0.01) continue; let k = 0, ring = 0; const A = m.amount;
        if (m.kind === 'bars') { const T = t + 0.012 * w + 0.02 * (1 - side) * (at ? 0.6 : 0.2); let d = 9; if (at) for (const x of at) d = Math.min(d, Math.abs(T - x)); else { const x = T / step; d = Math.abs(x - Math.floor(x) - 0.5) * step; } const wd = at ? m.size * 0.5 * (0.7 + 0.5 * side) : step * 0.5 * A * 1.15; k = 1 - smooth(wd - 0.006, wd + 0.004, d); if (rim) ring = (1 - smooth(wd + 0.012, wd + 0.018, d)) * (1 - k); }
        else if (m.kind === 'stripes') { const Y = at ? y + 0.05 * w : half * 2 + 0.012 * w; let d = 9; if (at) { for (const x of at) d = Math.min(d, Math.abs(Y - x)); const wd = m.size * 1.6; k = 1 - smooth(wd - 0.03, wd + 0.03, d); if (rim) ring = (1 - smooth(wd + 0.09, wd + 0.13, d)) * (1 - k); } else { const x = Y / Math.max(0.03, m.size * 1.6); d = Math.abs(x - Math.floor(x) - 0.5) * 2; k = smooth(1 - A - 0.12, 1 - A + 0.12, d); } }
        else if (m.kind === 'patches') { const f = rP[g0] * (1 - gf) + rP[g0 + 1] * gf + 0.05 * w; k = smooth((0.5 - A) * 0.62 - 0.012, (0.5 - A) * 0.62 + 0.012, f); if (rim) ring = smooth((0.5 - A) * 0.62 - 0.05, (0.5 - A) * 0.62 - 0.035, f) * (1 - k); }
        else if (m.kind === 'maze') { const z = Math.sin((S * 1.1 + 0.16 * w) * 6.283 / (step * 1.6)) + Math.sin((s + 0.2 * tn) * 6.283 / (step * 1.6) + 2.4 * w); k = smooth((0.5 - A) * 2 - 0.16, (0.5 - A) * 2 + 0.16, z); }
        else if (m.kind === 'speckles') { const e = step * 0.35, x = Math.floor(S / e), Q = Math.floor(s / e); k = chance(x * 131 + sd, Q * 7 + 3) < A * 0.55 ? smooth(0.62, 0.35, hyp(S / e - x - 0.5, s / e - Q - 0.5)) : 0; }
        else if (m.kind === 'eyespot') { const [et, ey] = Array.isArray(m.more.at) && m.more.at.length > 1 && !Array.isArray(m.more.at[0]) ? m.more.at as number[] : [0.8, 0.35], d = hyp(t - et, (Math.acos(clamp(ey, -1, 1)) / (2 * Math.PI) - half) * G) / Math.max(0.02, m.size * 0.6); k = 1 - smooth(0.9, 1, d); ring = (1 - smooth(1.3, 1.42, d)) * (1 - k); }
        else {
          // Spots, or what lies between them.
          const x = S / step, Q = s / step, X = Math.floor(x), Z = Math.floor(Q); let d1 = 9, d2 = 9, id = 0; for (let u = -1; u < 2; u++) for (let n = -1; n < 2; n++) { const K = (X + u) * 53 + sd * 7919, px = X + u + 0.5 + 0.7 * (chance(K, Z + n + 90) - 0.5), pz = Z + n + 0.5 + 0.7 * (chance(K, Z + n + 290) - 0.5), d = hyp(x - px, Q - pz); if (d < d1) { d2 = d1; d1 = d; id = chance(K, Z + n + 490); } else if (d < d2) d2 = d; }
          if (m.kind === 'net') { const wd = 0.05 + 0.22 * A; k = 1 - smooth(wd - 0.05, wd + 0.05, d2 - d1); } else { const wd = (0.14 + 0.4 * A) * (0.7 + 0.6 * id); k = 1 - smooth(wd - 0.05, wd + 0.05, d1 + 0.06 * w); if (rim) ring = (1 - smooth(wd + 0.12, wd + 0.18, d1)) * (1 - k); }
        }
        k *= p; if (ring > 0) { const E = rim ?? [0.95, 0.9, 0.8] as RGB, z = ring * p; r += (E[0] - r) * z; gr += (E[1] - gr) * z; b += (E[2] - b) * z; } if (k > 0) { r += (m.color[0] - r) * k; gr += (m.color[1] - gr) * k; b += (m.color[2] - b) * k; }
      }
      let l = 1 + 0.07 * tn;
      // The scale that lies on top here is the one furthest forward that still reaches this far back.
      if (files) {
        const see = smooth(g + 0.002, g + 0.035, t) * (1 - 0.5 * smooth(0.95, 1, t)) * (0.55 + 0.45 * smooth(-0.95, -0.6, y));
        if (see > 0.01) { const c = phase[i], R = v * files, r0 = Math.floor(R - 0.5); let cx = 1e9, e = 0, id = 0, dy = 0; for (let k = r0 - 1; k <= r0 + 2; k++) { const d = R - (k + 0.5); if (d <= -1 || d >= 1) continue; const reach = Math.sqrt(1 - d * d), off = k & 1 ? 0.5 : 0, m = Math.ceil(c - off - reach), x = m + off; if (x < cx) { cx = x; e = x + reach - c; id = chance(m * 71 + ((k + files) % files) * 13, 5); dy = d; } }
          const rim = 1 - smooth(0.04, 0.3, e), face = smooth(0.1, 0.75, e) * smooth(1.5, 0.6, e); const lum = 0.3 * r + 0.59 * gr + 0.11 * b; l *= 1 + see * (0.15 * (id - 0.5) - (0.34 - 0.2 * lum) * (0.7 + 0.6 * id) * rim + 0.1 * face * (0.5 + h.shine)); up += see * (0.42 * (1 - Math.min(1, e)) * smooth(0, 0.09, e) - 0.12 - 0.08 * dy * dy); const li = see * h.shine * 0.16 * face; r += (1 - r) * li; gr += (1 - gr) * li; b += (1 - b) * li; }
      } else if (h.rough > 0) up += h.rough * 0.22 * (chance(i * 3 + 1, j) - 0.5);
      // The gill cover stands off with a shadow behind it; slits are cuts one behind the other.
      if (h.gill === 'cover' && side > 0.3 && t > g * 0.6 && t < g + 0.04) { const d = t - g, z = smooth(0.3, 0.6, side); l *= 1 - 0.55 * z * smooth(-0.002, 0.002, d) * (1 - smooth(0.004, 0.02, d)); l *= 1 + 0.12 * z * smooth(-0.022, -0.01, d) * (1 - smooth(-0.004, 0, d)); up += z * (0.34 * smooth(-0.05, -0.006, d) * (1 - smooth(-0.002, 0.004, d)) - 0.1 * smooth(0, 0.004, d) * (1 - smooth(0.01, 0.03, d))); const pre = t - g * 0.7; l *= 1 - 0.14 * z * (1 - smooth(0.002, 0.008, Math.abs(pre))); }
      if (h.gill === 'slits' && t > h.head * 0.75 && t < h.head * 1.2) for (let k = 0; k < 5; k++) { const x = h.head * (0.84 + 0.055 * k) + 0.012 * (1 - side), len = smooth(0.62, 0.5, Math.abs(y + 0.02) + 0.03 * k), d = Math.abs(t - x); l *= 1 - 0.72 * len * (1 - smooth(0.0015, 0.0055, d)); up -= 0.4 * len * (1 - smooth(0.001, 0.007, d)); }
      if (h.line && t > h.head && t < 0.98) { const d = Math.abs(y - 0.12 * (1 - smooth(h.head, 0.7, t)) - 0.02) * G * 0.25, p = Math.abs(((t * 95) % 1) - 0.5); l *= 1 - (0.06 + 0.07 * smooth(0.45, 0.2, p)) * (1 - smooth(0.0008, 0.003, d)); }
      // A dark line where the lips meet, and two nostrils.
      if (h.mouth > 0 && t < h.mouth) { const d = Math.abs((v < 0.5 ? a : 2 * Math.PI - a) - (Math.PI - h.lip(t))) * G * 0.16; l *= 1 - 0.75 * (1 - smooth(0.0012, 0.004, d)); }
      if (t < h.head) { const d = hyp(t - h.eye.t * 0.52, (half - 0.115) * G); l *= 1 - 0.7 * (1 - smooth(h.eye.r * 0.13, h.eye.r * 0.26, d)); up -= 0.3 * (1 - smooth(h.eye.r * 0.1, h.eye.r * 0.3, d)); }
      out[o] = clamp(r * l) * 255; out[o + 1] = clamp(gr * l) * 255; out[o + 2] = clamp(b * l) * 255; out[o + 3] = 255; high[j * W + i] = up * amp;
    }
  }
  // The relief as the way each place faces.
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const o = j * W + i, dt = (high[j * W + Math.min(W - 1, i + 1)] - high[j * W + Math.max(0, i - 1)]) * W * 0.5, ds = ((high[((j + 1) % N) * W + i] - high[((j + N - 1) % N) * W + i]) * N * 0.5) / girths[i], l = 1 / Math.sqrt(1 + dt * dt + ds * ds); rel[4 * o] = (0.5 - 0.5 * dt * l) * 255; rel[4 * o + 1] = (0.5 - 0.5 * ds * l) * 255; rel[4 * o + 2] = (0.5 + 0.5 * l) * 255; rel[4 * o + 3] = 255; }
  const made = (d: Uint8Array, color: boolean) => { const t = new THREE.DataTexture(d, W, N, THREE.RGBAFormat, THREE.UnsignedByteType); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; }, r = { map: made(out, true), relief: made(rel, false) }; if (DRAWN.size > 7) DRAWN.delete(DRAWN.keys().next().value!); DRAWN.set(key, r); return r;
}
const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b);
const numbers = (x: unknown): number[] | null => (typeof x === 'number' ? [x] : Array.isArray(x) && x.length && x.every(v => typeof v === 'number') ? x as number[] : null);
const K = new THREE.Color(), hexOf = (x: unknown): RGB | null => { try { K.set(x as THREE.ColorRepresentation); const h = K.getHex(THREE.SRGBColorSpace); return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; } catch { return null; } };

/** One fin's piece of the picture all fins share: how many rays, their colour and the web's, its hem, how deeply it is notched between the rays. */
export interface WebLook { rays: number; color: RGB; edge: RGB | null; ray: RGB; notch: number; /** How far one sees through the web. */ clear: number; marks: { kind: Mark; color: RGB; size: number; amount: number }[]; seed: number }
export const CELL = { w: 192, h: 192, across: 4 };
const WEBS = new Map<string, THREE.DataTexture>();
export function paintWebs(cells: WebLook[]): THREE.DataTexture {
  const key = JSON.stringify(cells), had = WEBS.get(key); if (had) return had;
  const W = CELL.w * CELL.across, H = CELL.h * Math.max(1, Math.ceil(cells.length / CELL.across)), out = new Uint8Array(W * H * 4);
  cells.forEach((c, q) => { const x0 = (q % CELL.across) * CELL.w, y0 = Math.floor(q / CELL.across) * CELL.h, wave = fbm(c.seed + q * 13, 2); for (let j = 0; j < CELL.h; j++) for (let i = 0; i < CELL.w; i++) {
    const u = (i + 0.5) / CELL.w, v = (j + 0.5) / CELL.h, x = u * c.rays, n = Math.floor(x), f = Math.abs(x - n - 0.5) * 2, id = chance(n, c.seed + 3), split = smooth(0.42, 0.62, v), f2 = Math.abs(((x * 2) % 1) - 0.5) * 2, f4 = Math.abs(((x * 4) % 1) - 0.5) * 2, w = wave(u * 5, v * 3, q);
    // A ray is a thin bone that forks towards the hem; between the rays is only skin.
    const line = (d: number, wd: number) => 1 - smooth(wd, wd + 0.16, d), bone = Math.max(line(f, 0.12 * (1.2 - 0.6 * v)) * (1 - split), line(f2, 0.16) * split * (1 - 0.7 * smooth(0.72, 0.86, v)), line(f4, 0.24) * smooth(0.72, 0.9, v)), joint = 1 - 0.18 * bone * smooth(0.5, 0.9, Math.abs(((v * 34 + id * 3) % 1) - 0.5) * 2);
    const kb = bone * 0.62; let r = c.color[0] + (c.ray[0] - c.color[0]) * kb, g = c.color[1] + (c.ray[1] - c.color[1]) * kb, b0 = c.color[2] + (c.ray[2] - c.color[2]) * kb, k = 0; for (const m of c.marks) { if (m.kind === 'bars' || m.kind === 'stripes') { const z = v / Math.max(0.06, m.size * 2.2) + 0.12 * w; k = smooth(1 - m.amount - 0.1, 1 - m.amount + 0.1, Math.abs(z - Math.floor(z) - 0.5) * 2); } else { const s = Math.max(0.05, m.size * 1.6), X = Math.floor(u / s), Z = Math.floor(v / s); let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) d = Math.min(d, hyp(u / s - X - a - 0.5 - 0.6 * (chance(X + a, Z + b + 7) - 0.5), v / s - Z - b - 0.5 - 0.6 * (chance(X + a, Z + b + 57) - 0.5))); k = 1 - smooth(0.12 + 0.36 * m.amount, 0.22 + 0.36 * m.amount, d); } r += (m.color[0] - r) * k; g += (m.color[1] - g) * k; b0 += (m.color[2] - b0) * k; }
    if (c.edge) { const e = smooth(0.82, 0.88, v + 0.03 * w); r += (c.edge[0] - r) * e; g += (c.edge[1] - g) * e; b0 += (c.edge[2] - b0) * e; } const l = joint * (1 - 0.22 * smooth(0.3, 0, v)) * (1 + 0.1 * w), end = 1 - c.notch * f ** 1.5 - 0.05 * id - 0.02 * (1 - bone); let a = 1 - smooth(end - 0.015, end + 0.004, v); a *= lerp(1 - c.clear * smooth(0.05, 0.5, v), 1, 0.75 * bone);
    const o = 4 * ((y0 + j) * W + x0 + i); out[o] = clamp(r * l) * 255; out[o + 1] = clamp(g * l) * 255; out[o + 2] = clamp(b0 * l) * 255; out[o + 3] = clamp(a) * 255;
  } });
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; if (WEBS.size > 15) WEBS.delete(WEBS.keys().next().value!); WEBS.set(key, t); return t;
}
