// Hair, brows and beards: where they grow on a head, how they are combed, and thousands of them that fall as hair does: away from the crown
// or the parting, over what is under them, and down. Everything is in the head's own millimetres until it is put on the head.
import * as THREE from 'three';
import { fbm } from '../geo/noise.ts';
import { add3, clamp, cross3, dot3, field, hump, len3, lerp3, mix, slope, smooth, unit3, type Mesh, type Solid, type V3 } from './field.ts';
import type { Features } from './head.ts';
import { blend, canvas, dice, once, times, type RGB } from './paint.ts';
import { Locks, Strands } from './strands.ts';

export const TIES = ['loose', 'ponytail', 'bun', 'topknot', 'plait', 'plaits', 'pigtails'] as const;
export const SWEEPS = ['down', 'back', 'forward', 'side', 'up'] as const;
export interface Hair {
  color: RGB; tips?: RGB; grey: number; /** Millimetres on top, at the sides and at the back. */ top: number; sides: number; back: number;
  tied: (typeof TIES)[number]; sweep: (typeof SWEEPS)[number]; parting: 'left' | 'right' | 'middle' | 'none'; volume: number; wave: number; curl: number; /** 0 a full hairline, 1 gone back to the crown. */ recede: number; bald: number; fringe: number; messy: number; behindEars: boolean;
}
/** The nearest place on a skin to a point beside it, and the way out there. */
export function rest(list: readonly Solid[], p: V3, lift: number, e = 0.6): { at: V3; out: V3 } {
  let q = p, n: V3 = [0, 0, 1]; for (let i = 0; i < 4; i++) { const g = slope(list, q[0], q[1], q[2], e), l = Math.max(0.3, len3(g)), d = field(list, q[0], q[1], q[2]) - lift; n = [g[0] / l, g[1] / l, g[2] / l]; q = add3(q, n, -d / l); if (Math.abs(d) < 0.03) break; } return { at: q, out: unit3(n) };
}
/** Eyebrows: short hairs that rise at the inner end and then lie along the brow, thinning to its tail. */
export function brows(F: Features, near: readonly Solid[], o: { color: RGB; thick: number; full: number }, seed: number): Strands {
  const s = new Strands(), r = dice(seed + 5), n = Math.round(230 * o.full * mix(1, 0.7, F.face.child)); for (const q of [1, -1]) for (let i = 0; i < n; i++) {
    const t = r() ** 0.92, half = 3.5 * o.thick * mix(1, 0.72, F.face.woman) * (0.72 + 0.5 * hump(t - 0.3, 0.35)) * (1 - 0.72 * smooth(0.55, 1, t)), v = (r() * 2 - 1), a = F.browLine(t, q), b = F.browLine(Math.min(1.08, t + 0.05), q), along = unit3([b[0] - a[0], b[1] - a[1], 0]), up = mix(1.1, -0.1, smooth(0, 0.4, t)) - 0.45 * v * (0.3 + t) + 0.34 * (r() - 0.5), len = (5.2 + 3.2 * r()) * mix(1, 0.8, F.face.woman) * (1 - 0.35 * t) * mix(0.8, 1.25, clamp(o.thick - 0.5, 0, 1));
    const from = rest(near, [a[0], a[1] + v * half, a[2]], 0.1), way = unit3([along[0] - up * along[1], along[1] + up * Math.abs(along[0]), 0]), mid = rest(near, [from.at[0] + way[0] * len * 0.5, from.at[1] + way[1] * len * 0.5, from.at[2] + 1], 0.75), end = rest(near, [from.at[0] + way[0] * len, from.at[1] + (way[1] - 0.12) * len, from.at[2] + 1], 0.55), k = 0.75 + 0.5 * r(), c = times(o.color, k); s.hair([from.at, mid.at, end.at], [0.13, 0.12, 0.02], c, c);
  } return s;
}
/** Where a beard grows, 0 to 1: the jaw below a line from the ear to the corner of the mouth, the chin, the upper lip. */
export function beardAt(F: Features, p: V3): number {
  const [x, y, z] = p, ax = Math.abs(x), m = F.mouth, my = m.y; if (y > 6 || z < 2) return 0; const line = mix(my + 9, -2, smooth(m.half + 4, 66, ax)) + 6 * smooth(58, 68, ax), jaw = smooth(line + 5, line - 4, y) * smooth(3, 12, z);
  const over = smooth(m.half + 8, m.half + 2, ax) * smooth(my + 18.5, my + 14, y), bare = smooth(3.2, 1, Math.min(F.lips.upper.d(x, y, z), F.lips.lower.d(x, y, z))), under = hump(ax - m.half * 0.55, 8) * hump(y - my + 14, 5) * 0.55; return clamp(Math.max(jaw, over) * (1 - bare) * (1 - under), 0, 1) * (z > 20 ? 1 : smooth(4, 20, z));
}
/** The height of the hairline at an angle round the head, 0 at the front, 180 behind. */
const LINE: [number, number][] = [[0, 72], [22, 73.5], [36, 71], [47, 58], [57, 36], [66, 8], [72, -7], [79, -8], [84, 12], [90, 25], [105, 26], [115, 6], [124, -25], [135, -46], [150, -58], [180, -61]];
/** How much hair grows at a place on the head, 0 to 1. */
export function scalp(h: { recede: number; bald: number }): (p: V3) => number {
  return p => {
    const a = (Math.atan2(Math.abs(p[0]), p[2] + 5) * 180) / Math.PI; let i = 1; while (i < LINE.length - 1 && LINE[i][0] < a) i++; const [a0, y0] = LINE[i - 1], [a1, y1] = LINE[i], t = smooth(0, 1, (a - a0) / (a1 - a0)); let y = mix(y0, y1, mix(t, (a - a0) / (a1 - a0), 0.5)); y += h.recede * (13 + 26 * hump(a - 34, 17)) * smooth(62, 45, a);
    let k = smooth(y - 2.5, y + 4.5, p[1]); if (h.bald > 0) k *= 1 - smooth(0.05, 0.3, h.bald) * smooth(mix(108, 44, h.bald), mix(116, 62, h.bald), p[1] + 10 * smooth(-30, 40, p[2])); return k;
  };
}
/** Many fine hairs on one lock: light and dark along it, clear between them at its edges. */
const streaks = (): { map: THREE.Texture; alpha: number } => ({ alpha: 0.42, map: once('streaks', () => {
  const W = 128, H = 512, [c, g] = canvas(W, H), r = dice(19); g.clearRect(0, 0, W, H); const im = g.createImageData(W, H), d = im.data, hairs = Array.from({ length: 74 }, () => ({ x: 4 + (W - 8) * r(), w: 0.8 + 1.7 * r(), l: 0.5 + 0.62 * r(), a: 1.6 * (r() - 0.5), f: 1 + Math.floor(3 * r()), p: 6.28 * r(), gap: r(), from: r() })), L = new Float32Array(W), A = new Float32Array(W);
  for (let y = 0; y < H; y++) { L.fill(0); A.fill(0); const tt = y / H; for (const h of hairs) { const x = h.x + h.a * 2.4 * Math.sin(6.2832 * h.f * tt + h.p), edge = Math.min(x, W - x) / (W * 0.2), on = edge > 1 || (tt + h.from) % 1 > 0.35 * (1 - edge) + 0.12 * h.gap ? 1 : 0; if (!on) continue; for (let q = Math.floor(x - 3); q <= x + 3; q++) { if (q < 0 || q >= W) continue; const k = Math.max(0, 1 - Math.abs(q - x) / h.w); if (k > A[q] * 0.7) { L[q] = L[q] * (1 - k) + h.l * k * (0.94 + 0.12 * Math.sin(tt * 43.98 + h.p)); A[q] = Math.max(A[q], Math.min(1, k * 1.5)); } } }
    for (let x = 0; x < W; x++) { const e = Math.min(x, W - 1 - x) / (W * 0.15), a = Math.max(A[x], e > 1 ? 1 : 0), v = A[x] > 0.02 ? L[x] : 0.42, i = 4 * (y * W + x); d[i] = d[i + 1] = d[i + 2] = 255 * clamp(v, 0, 1); d[i + 3] = 255 * a; } }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}) });
export function hairMaterial(gloss = 1): THREE.MeshPhysicalMaterial {
  const s = streaks(); return new THREE.MeshPhysicalMaterial({ map: s.map, vertexColors: true, roughness: mix(0.62, 0.46, gloss), side: THREE.DoubleSide, alphaTest: s.alpha, specularIntensity: 0.55, sheen: 0.25, sheenRoughness: 0.4, sheenColor: new THREE.Color(0.7, 0.62, 0.55) });
}

/** What hair falls on besides the head: how far a point is from the neck, the shoulders and the clothes, and nothing more is known here. */
export type Under = (p: V3) => number;
export interface Grown { locks: Locks; cap: Mesh | null; thick: number }
export function grow(F: Features, h: Hair, under: Under, seed: number): Grown {
  const skull = F.solids[0], C: V3 = [0, -8, 4], on = scalp(h), r = dice(seed + 77), noise = fbm(seed + 41, 2), locks = new Locks(), d0 = (p: V3) => skull.d(p[0], p[1], p[2]), wayOut = (p: V3): V3 => { const e = 1.2, a = d0(p); return unit3([d0([p[0] + e, p[1], p[2]]) - a, d0([p[0], p[1] + e, p[2]]) - a, d0([p[0], p[1], p[2] + e]) - a]); };
  const cast = (d: V3): V3 => { let l = 80; for (let i = 0; i < 9; i++) l -= d0(add3(C, d, l)); return add3(C, d, l); }, longest = Math.max(h.top, h.sides, h.back), tied = h.tied !== 'loose' && longest > 90, part = h.parting === 'left' ? 26 : h.parting === 'right' ? -26 : 0, parted = h.parting !== 'none', crown: V3 = [6, 101, -48], curly = h.curl > 0.12;
  const thick = tied ? 5 + 7 * h.volume : longest < 22 ? 2 : clamp(3.5 + 13 * h.volume * smooth(15, 120, longest) + (curly ? 16 * h.curl * smooth(20, 90, longest) : 0), 2, 60), rootTone = (k: number) => times(h.color, k), afro = h.curl > 0.55 && !tied && longest < 190;
  const lengthAt = (p: V3): number => { const up = smooth(30, 72, p[1]), behind = smooth(-10, -50, p[2]); return mix(mix(h.sides, h.back, behind), h.top, up); };
  // The way the hair is combed at a place on the head.
  const comb = (p: V3, n: V3): V3 => {
    const flat = (v: V3): V3 => unit3(add3(v, n, -dot3(v, n))); let v: V3 = flat(add3(sub(p, crown), [0, 0, 0])); if (h.sweep === 'back') v = flat([p[0] * 0.006, 0.12, -1]); else if (h.sweep === 'forward') v = lerp3(v, flat([-0.1 * Math.sign(p[0] || 1), -0.1, 1]), smooth(30, 60, p[1])); else if (h.sweep === 'up') v = flat([p[0] * 0.01, 1, 0.2]); else if (h.sweep === 'side') v = lerp3(v, flat([part > 0 ? -1 : 1, 0.05, 0.12]), smooth(34, 66, p[1]) * smooth(-70, 0, p[2]));
    if (parted && h.sweep !== 'back' && h.sweep !== 'up') { const s = Math.sign(p[0] - part * smooth(-80, 10, p[2])) || 1, near = smooth(20, 62, p[1]) * smooth(-95, -30, p[2]); v = lerp3(v, flat([s, -0.12, mix(-0.28, 0.16, smooth(40, 80, p[2])) * (h.fringe > 0 ? -1 : 1)]), near * 0.9); } return flat(v);
  };
  const tie: V3 = h.tied === 'topknot' ? cast(unit3([0, 1, -0.32])) : h.tied === 'plait' || (h.tied === 'bun' && h.volume < 0.35) ? cast(unit3([0, -0.32, -1])) : cast(unit3([0, h.tied === 'ponytail' ? 0.34 : 0.2, -1])), ties: V3[] = h.tied === 'plaits' ? [cast(unit3([0.62, -0.5, -0.62])), cast(unit3([-0.62, -0.5, -0.62]))] : h.tied === 'pigtails' ? [cast(unit3([0.92, 0.12, -0.42])), cast(unit3([-0.92, 0.12, -0.42]))] : [tie];
  const shade = (k: number): RGB => { const g = r() < h.grey ? 1 : 0; return blend(rootTone(k), times([0.62, 0.61, 0.58], 0.8 + 0.4 * r()), g * (0.75 + 0.25 * r())); };

  const N = Math.round((longest < 22 ? 9000 : afro ? 6200 : 7600) * (tied ? 0.62 : 1)), gold = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, q = Math.sqrt(1 - y * y), a = gold * i + 0.6 * (r() - 0.5), dir = unit3([q * Math.sin(a) + 0.02 * (r() - 0.5), y + 0.02 * (r() - 0.5), q * Math.cos(a)]), p = cast(dir), k = on(p); if (k < 0.08 || r() > k * 1.25) continue; const n = wayOut(p), layer = r(), clump = noise(p[0] * 0.045, p[1] * 0.045, p[2] * 0.045), clump2 = noise(p[0] * 0.11 + 9, p[1] * 0.11, p[2] * 0.11), dark = (0.66 + 0.5 * layer) * (0.86 + 0.28 * r()) * (1 + 0.22 * clump2);
    if (tied) {
      // Drawn along the head to where it is tied.
      const T = ties.length > 1 ? ties[p[0] > 0 ? 0 : 1] : tie, m = 9, path: V3[] = [], out: V3[] = [], lift = 1 + thick * 0.55 * layer; for (let j = 0; j < m; j++) { const t = (j / (m - 1)) ** 0.9, w = lerp3(p, T, t), e = unit3(sub(w, C)), s = cast(e), o = wayOut(s); path.push(add3(s, o, (0.4 + lift * Math.sin(Math.PI * Math.min(1, t * 0.62 + 0.12))) * (1 + 0.25 * clump * h.messy))); out.push(o); } const c = shade(dark); locks.lock(path, out, [1.1, 2.5, 1.3], times(c, 0.72), c, 60, r()); continue;
    }
    const L = lengthAt(p) * (0.82 + 0.3 * r()) * mix(1, 0.75, h.messy * r()) * mix(0.35, 1, smooth(0.1, 0.9, k)); if (L < 2.5) continue; const front = p[2] > 38 && p[1] > 56, bang = h.fringe > 0 && front && Math.abs(p[0]) < 50, len = bang ? Math.min(L, h.fringe * (0.85 + 0.25 * r())) : L, short = len < 60;
    const m = afro ? Math.max(6, Math.min(15, Math.round(len / 5))) : clamp(Math.round(3 + len / (curly ? 11 : 24)), 4, curly || h.wave > 0.4 ? 18 : 13), ds = len / (m - 1), path: V3[] = [add3(p, n, -0.8)], out: V3[] = [n]; let v = bang ? unit3(add3([0.35 * Math.sign(p[0] - part * 0.5) * (parted ? 1 : 0.3) + 0.1 * (r() - 0.5), -0.55, 0.9], n, 0.2)) : comb(p, n), at = p; const upright = h.sweep === 'up' ? 0.85 : short ? clamp(0.2 + 0.36 * h.volume + 0.25 * h.messy * (r() - 0.3), 0.06, 0.8) : 0.18 + 0.2 * h.volume; let w = afro ? unit3(add3(n, [r() - 0.5, r() - 0.5 + 0.25, r() - 0.5], 0.7)) : unit3(add3(v, n, upright + (parted && Math.abs(p[0] - part) < 10 ? 0.35 : 0))); v = w;
    const phase = 6.283 * noise(p[0] * 0.03 + 3, p[1] * 0.03, p[2] * 0.03) + 0.5 * (r() - 0.5), waveL = mix(75, 34, h.wave), coil = mix(8, 3.4, h.curl), pitch = mix(34, 11, h.curl), hug = 0.8 + thick * (0.22 + 0.78 * layer); let run = 0;
    for (let j = 1; j < m; j++) {
      run += ds; const g = smooth(4, 90, run) * (short ? 0.22 : 0.85) * (afro ? 0.05 : 1), d = d0(at), close = smooth(34, 6, d);
      if (!afro) { const o = wayOut(at), f = comb(at, o), low = smooth(14, -26, at[1]); w = unit3([w[0] * 1.15 + f[0] * 0.8 * close * (1 - low) - 0 * o[0], w[1] * 1.15 + f[1] * 0.8 * close * (1 - low) - g * (0.35 + low * 1.5), w[2] * 1.15 + f[2] * 0.8 * close * (1 - low)]); if (h.messy > 0) w = unit3(add3(w, [noise(at[0] * 0.05, at[1] * 0.05, i * 0.13), noise(at[1] * 0.05, at[2] * 0.05, i * 0.17), noise(at[2] * 0.05, at[0] * 0.05, i * 0.11)], 0.5 * h.messy)); }
      let q2 = add3(at, w, ds); const high = short ? Math.min(hug, 0.8 + run * upright) : hug * Math.min(1, 0.25 + run / 34); for (let c = 0; c < 2; c++) { const e = d0(q2); if (e < high) q2 = add3(q2, wayOut(q2), high - e); else if (!short && !afro && e > high + 1 && q2[1] > 6 && close > 0) q2 = add3(q2, wayOut(q2), -(e - high) * 0.6 * close); }
      if (!short && !afro) { const e = under(q2), room = 1.5 + 0.45 * thick * layer; if (e < room) { const h2 = 3, gx = under([q2[0] + h2, q2[1], q2[2]]) - e, gy = under([q2[0], q2[1] + h2, q2[2]]) - e, gz = under([q2[0], q2[1], q2[2] + h2]) - e, gn = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; q2 = add3(q2, [gx / gn, gy / gn, gz / gn], Math.min(14, room - e)); } }
      at = q2; let shown = q2; const o = d0(q2) < 60 ? wayOut(q2) : unit3([q2[0], 0, q2[2] + 20]), side = unit3(cross3(w, o));
      if (h.wave > 0 && !afro) { const s = Math.sin((run / waveL) * 6.283 + phase) * 7.5 * h.wave * smooth(8, 60, run); shown = add3(shown, side, s); shown = add3(shown, o, 0.35 * s); } if (curly) { const u = (run / pitch) * 6.283 + phase * 2 + 6.283 * r() * (afro ? 0.06 : 0.02), a2 = coil * smooth(2, 22, run) * (0.7 + 0.5 * h.curl); shown = add3(add3(shown, side, Math.cos(u) * a2), o, Math.sin(u) * a2 * 0.9); }
      path.push(shown); out.push(curly ? unit3(add3(o, side, 0.5 * Math.sin(run))) : o);
    }
    const c = shade(dark), wide = afro ? 1.7 : curly ? 2.4 : short ? mix(0.7, 1.5, smooth(5, 50, len)) : 2.9; locks.lock(path, out, [wide * 0.55, wide * (0.8 + 0.5 * r()), afro ? wide * 0.7 : wide * 0.22], times(c, 0.62), h.tips ? blend(c, h.tips, 0.7) : times(c, 1.12), 70, r());
  }

  // What has been tied.
  if (tied) for (const T of ties) {
    const o = wayOut(T), fall = Math.max(60, h.back - 60), R = 11 + 8 * h.volume; if (h.tied === 'bun' || h.tied === 'topknot') {
      const S = (h.tied === 'topknot' ? 24 : 29) * (0.75 + 0.6 * h.volume) * clamp(longest / 320, 0.7, 1.25), mid = add3(T, o, S * 0.66), ax = o, u = unit3(cross3(ax, [0.2, 1, 0.1])), v = cross3(ax, u); for (let i = 0; i < 620; i++) { const layer = r(), a0 = 6.283 * r(), lat = (r() * 2 - 1) * 1.15, turn = 1.5 + 1.4 * r(), m = 11, path: V3[] = [], out: V3[] = []; for (let j = 0; j < m; j++) { const t = j / (m - 1), a = a0 + turn * t, b = lat + 0.5 * Math.sin(a * 1 + i) * 0.4, rr = S * (0.72 + 0.28 * layer), cb = Math.cos(b), dirn = unit3(add3(add3([0, 0, 0], u, Math.cos(a) * cb), add3([v[0] * Math.sin(a) * cb, v[1] * Math.sin(a) * cb, v[2] * Math.sin(a) * cb], ax, Math.sin(b) * 0.72))); path.push(add3(mid, dirn, rr)); out.push(dirn); } const c = shade((0.6 + 0.55 * layer) * (0.85 + 0.3 * r())); locks.lock(path, out, [1.2, 2.8, 1], c, c, 60, r()); }
      continue;
    }
    // A tail, or three of them wound into a plait: a line that falls from the tie, and hair about it.
    const line: V3[] = [T], n = 16; let w: V3 = unit3(add3(o, [0, h.tied === 'ponytail' ? 0.35 : -0.5, 0])), at = T; for (let j = 1; j <= n; j++) { w = unit3([w[0] * 0.86, w[1] * 0.86 - 0.42, w[2] * 0.86]); at = add3(at, w, fall / n); for (let c = 0; c < 2; c++) { const e = Math.min(under(at), d0(at)); if (e < R * 0.8) { const h2 = 4, f = (p: V3) => Math.min(under(p), d0(p)), g: V3 = [f([at[0] + h2, at[1], at[2]]) - e, f([at[0], at[1] + h2, at[2]]) - e, f([at[0], at[1], at[2] + h2]) - e]; at = add3(at, unit3(g), R * 0.8 - e); } } line.push(at); }
    const plait = h.tied === 'plait' || h.tied === 'plaits', frame = line.map((p, j) => { const a = unit3(sub(line[Math.min(n, j + 1)], line[Math.max(0, j - 1)])), side = unit3(cross3(a, Math.abs(a[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); return { p, a, side, face: cross3(side, a) }; }), point = (t: number, x: number, z: number): { at: V3; out: V3 } => { const u = clamp(t, 0, 1) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j, A = frame[j], B = frame[j + 1], p = lerp3(A.p, B.p, f), s = unit3(lerp3(A.side, B.side, f)), c = unit3(lerp3(A.face, B.face, f)); return { at: add3(add3(p, s, x), c, z), out: unit3(add3([s[0] * x, s[1] * x, s[2] * x], c, z + 0.01)) }; };
    const count = plait ? 660 : 900; for (let i = 0; i < count; i++) {
      const layer = Math.sqrt(r()), a = 6.283 * r(), m = plait ? 34 : 13, path: V3[] = [], out: V3[] = [], end = plait ? 1 : 0.8 + 0.22 * r(), k = i % 3, beats = fall / (R * 2.5), loose = noise(i * 0.7, 2, 3); for (let j = 0; j < m; j++) { const t = (j / (m - 1)) * end, thin = plait ? 1 - 0.4 * t : mix(0.62, 1, smooth(0, 0.25, t)) * (1 - 0.55 * smooth(0.5, 1, t)); let x: number, z: number; if (plait) { const q = 6.283 * (t * beats + k / 3); x = (Math.sin(q) * R * 0.62 + Math.cos(a) * layer * R * 0.46) * thin; z = (Math.sin(2 * q) * R * 0.34 + Math.sin(a) * layer * R * 0.4) * thin; } else { const wv = h.wave * 6 * Math.sin(t * fall / 16 + a) + h.curl * 9 * Math.sin((t * fall) / 7 + a * 3); x = (Math.cos(a) * layer * R + loose * 7 * t + wv) * thin; z = (Math.sin(a) * layer * R * 0.8 + wv * 0.5) * thin; } const g = point(t, x, z); path.push(g.at); out.push(g.out); }
      const c = shade((0.58 + 0.55 * layer) * (0.85 + 0.3 * r())); locks.lock(path, out, [1.4, 2.7, 0.8], c, h.tips ? blend(c, h.tips, 0.7) : times(c, 1.1), 70, r());
    }
  }
  return { locks, cap: longest < 22 ? null : capOf(skull, C, on, cast, wayOut, thick * (afro ? 0.5 : 0.34) + (afro ? longest * 0.32 : 0), times(h.color, afro ? 0.5 : 0.42), h.grey), thick };
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The dark under the hair: a close cap, so that nothing shows between the locks but hair. */
function capOf(skull: Solid, C: V3, on: (p: V3) => number, cast: (d: V3) => V3, out: (p: V3) => V3, high: number, tone: RGB, grey: number): Mesh {
  void skull; void C; const U = 56, V = 30, pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], keep: number[] = []; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const f = (Math.PI * (j / V) * 0.86), a = (i / U) * Math.PI * 2, d: V3 = [Math.sin(f) * Math.sin(a), Math.cos(f), Math.sin(f) * Math.cos(a)], p = cast(d), n = out(p), k = on(p), q = add3(p, n, k > 0.5 ? 0.6 + high * smooth(0.5, 1, k) : -1.5); pos.push(...q); nor.push(...n); const c = blend(tone, [0.3, 0.29, 0.28], grey * 0.6); col.push(...c); keep.push(k); }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + 1, c = a + U + 1, d = c + 1; if (keep[a] + keep[b] + keep[c] + keep[d] < 1) continue; index.push(a, c, b, b, c, d); }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), index: Uint32Array.from(index) };
}

/** Lengths by word, in centimetres: on top, at the sides, behind. */
const LONG: Record<string, [number, number, number]> = { none: [0, 0, 0], shaved: [0.12, 0.12, 0.12], stubble: [0.3, 0.3, 0.3], buzzed: [0.6, 0.4, 0.4], cropped: [1.4, 0.7, 0.7], short: [5, 2, 2.2], medium: [13, 11, 12], bob: [19, 17, 15], chin: [19, 17, 15], shoulder: [30, 28, 28], long: [44, 42, 44], waist: [66, 62, 66], 'very-long': [66, 62, 66] };
export const LENGTHS = Object.keys(LONG);
export const lengthOf = (word: string): [number, number, number] | null => { const l = LONG[word]; return l ? l.map(v => v * 10) as [number, number, number] : null; };
