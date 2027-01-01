// Nobody's face is another's with a longer nose. How people differ was measured on MakeHuman's body, as it comes with Anny (scripts/fit-faces.ts,
// the numbers in faces.json, CC0): at some hundred places of a head, how far each lies elsewhere on one person than on the average one.
// The head itself is made in head.ts, with its lids, hair, teeth and whatever it wears fitted to it; then all of that is bent together, as one
// piece of soft stuff, so that what was fitted stays so. An eye goes along whole: bent, it would be no ball and would not turn.
import * as THREE from 'three';
import { clamp, mix, smooth, type V3 } from './field.ts';
import type { Face, Features } from './head.ts';
import DATA from './faces.json' with { type: 'json' };

export const LANDS = ['african', 'asian', 'european'] as const;
type Shares = [number, number, number];
const SPOTS = DATA.spots as V3[], N = SPOTS.length, CORNER = 3 * N;
const unpacked = (top: number, s: string): Float32Array => { const b = atob(s); return Float32Array.from({ length: b.length }, (_, i) => top * ((b.charCodeAt(i) << 24) >> 24)); };
let read: { lands: Float32Array[]; modes: { of: string; d: Float32Array }[] } | null = null;
const data = () => (read ??= { lands: (DATA.lands as [number, string][]).map(([t, s]) => unpacked(t, s)), modes: (DATA.modes as [string, number, string][]).map(([of, t, s]) => ({ of, d: unpacked(t, s) })) });

/** The words for where somebody's forebears lived, as far as it was measured: three wide regions, and any mixture of them. */
const WORDS: [RegExp, Shares][] = [
  [/\b(african|black|nigerian|ghanaian|kenyan|senegalese|congolese|ugandan|tanzanian|malian|zulu|yoruba|igbo|hausa|maasai|masai|caribbean|jamaican|haitian)\b/, [1, 0, 0]],
  [/\b(ethiopian|somali|eritrean)\b/, [0.65, 0, 0.35]],
  [/\b(asian|chinese|japanese|korean|mongolian|vietnamese|thai|tibetan|taiwanese|inuit)\b/, [0, 1, 0]],
  [/\b(filipino|filipina|indonesian|malay|malaysian|polynesian|hawaiian|maori|samoan)\b/, [0.25, 0.65, 0.1]],
  [/\b(native american|mexican|peruvian|bolivian|andean|guatemalan)\b/, [0, 0.55, 0.45]],
  [/\b(indian|pakistani|bengali|bangladeshi|sri lankan|nepali|nepalese)\b/, [0.2, 0.25, 0.55]],
  [/\b(european|caucasian|white|english|british|scottish|irish|french|german|dutch|italian|spanish|greek|polish|russian|ukrainian|swedish|norwegian|danish|finnish|viking|arab|arabian|turkish|persian|iranian|egyptian|moroccan)\b/, [0, 0, 1]],
];
export const heritageOf = (said: unknown): Shares | null => {
  if (said && typeof said === 'object' && !Array.isArray(said)) { const o = said as Record<string, unknown>, v = LANDS.map(l => (typeof o[l] === 'number' ? Math.max(0, o[l] as number) : 0)), all = v[0] + v[1] + v[2]; return all > 0 ? v.map(q => q / all) as Shares : null; }
  if (typeof said !== 'string') return null; const t = said.toLowerCase(), met = WORDS.filter(([re]) => re.test(t)).map(w => w[1]); return met.length ? met[0].map((_, i) => met.reduce((a, m) => a + m[i], 0) / met.length) as Shares : null;
};

/** What one person's face is made of: the shares of it, and how far it goes each of the ways that features vary. */
export interface Kin { shares: Shares; ways: number[]; tilt: number; fold: number; size: number; /** How thick the brows are and how full. */ brows: [number, number] }
export function kinOf(seed: number, o: { said: Shares | null; /** Luminance of the skin, 0 dark to 1 light. */ light: number | null; /** Features that were asked for in words or numbers: chance leaves those alone. */ set: ReadonlySet<string>; /** 0 is the average of everybody, 1 is as people are. */ own: number; /** 1 for a child. */ child: number }): Kin {
  let x = (Math.imul(seed | 0, 2654435761) ^ 0x51ed270b) | 0; const r = (): number => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, bell = (): number => clamp(Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), -1.7, 1.7);
  // Nothing was said: most have more of one than of the others. A skin that was asked for makes some likelier, and no more than that.
  const dark = o.light === null ? 0.35 : smooth(0.2, 0.05, o.light), pale = o.light === null ? 0.35 : smooth(0.34, 0.6, o.light), lean = [0.12 + dark * 1.6, 0.3 + 0.7 * (1 - dark) * (1 - 0.6 * pale), 0.2 + 0.25 * (1 - dark) + 1.1 * pale], drawn = lean.map(k => k * -Math.log(1 - 0.999 * r())).map(v => v ** 1.6), all = drawn[0] + drawn[1] + drawn[2];
  const shares = (o.said ?? drawn.map(v => v / all)) as Shares, ways = data().modes.map(m => { const b = bell(); return o.set.has(m.of) ? 0 : b * o.own; }), e = [r(), r(), r(), r(), r()], eyes = o.set.has('lids') ? 0 : o.own;
  // The lids are cut by numbers of their own: the fold that lies low over them, how wide they stand, which way they slant.
  return { shares, ways, tilt: eyes * 4 * (e[0] - 0.5), fold: eyes * (0.55 * (e[1] - 0.45) + 0.5 * shares[1] * (0.6 + 0.4 * e[2])), size: 1 + eyes * 0.13 * (e[2] - 0.5), brows: [1 + 0.65 * o.own * (1 - 0.6 * o.child) * (e[3] - 0.5), 1 + 0.55 * o.own * (1 - 0.6 * o.child) * (e[4] - 0.55)] };
}
/** How far every place of it lies from the average, in millimetres. */
function movesOf(k: Kin, f: Face): Float32Array {
  const out = new Float32Array(CORNER + 6), L = data().lands, old = smooth(40, 75, f.age), ages = [f.child, (1 - f.child) * (1 - old), (1 - f.child) * old];
  for (const s of [0, 1]) for (let a = 0; a < 3; a++) for (let r = 0; r < 3; r++) { const w = (s ? f.woman : 1 - f.woman) * ages[a] * k.shares[r]; if (w) { const d = L[9 * s + 3 * a + r]; for (let i = 0; i < out.length; i++) out[i] += w * d[i]; } }
  data().modes.forEach((m, j) => { const w = k.ways[j] * (1 - 0.35 * f.child); if (w) for (let i = 0; i < out.length; i++) out[i] += w * m.d[i]; }); return out;
}
/** What of that the lids are told before the head is made. */
export const slantOf = (k: Kin, f: Face): number => { const m = movesOf(k, f); return clamp((Math.atan2(m[CORNER + 1] - m[CORNER + 4], 26) * 180) / Math.PI, -6, 6); };

export interface Bend { at(p: V3): V3; /** `over`: hair, which lies on the skin and goes out at least as far as that does. */ geo(g: THREE.BufferGeometry, over?: boolean): THREE.BufferGeometry; back(p: V3): V3 }
const WIDE = 21;
/** The bend that makes this head theirs: smooth between the places it was measured at, nothing at all where the neck begins. */
export function bendOf(k: Kin, F: Features): Bend {
  const f = F.face, m = movesOf(k, f), P = SPOTS.map((p, i) => (i || f.count === 1 ? F.warp(p) : ([...F.eyes[1].at] as V3))), ker = (x: number, y: number, z: number, q: V3, s: number): number => 1 / Math.sqrt(1 + ((x - s * q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) / (WIDE * WIDE));
  // Left and right are alike, so half the places stand for all: what goes sideways is turned over on the other side, the rest is the same.
  const W = new Float64Array(3 * N); for (const odd of [true, false]) {
    const n = N, A = P.map((p, i) => Float64Array.from({ length: n + 2 }, (_, j) => (j < n ? ker(...p, P[j], 1) + (odd ? -1 : 1) * ker(...p, P[j], -1) + (i === j ? 0.02 : 0) : odd ? (j === n ? m[3 * i] : 0) : m[3 * i + 1 + j - n])));
    for (let i = 0; i < n; i++) { const d = A[i][i] || 1e-9; for (let j = i + 1; j < n; j++) { const q = A[j][i] / d; if (q) for (let c = i; c < n + 2; c++) A[j][c] -= q * A[i][c]; } }
    for (let c = 0; c < (odd ? 1 : 2); c++) for (let i = n - 1; i >= 0; i--) { let s = A[i][n + c]; for (let j = i + 1; j < n; j++) s -= A[i][j] * W[3 * j + (odd ? 0 : 1 + c)]; W[3 * i + (odd ? 0 : 1 + c)] = s / (A[i][i] || 1e-9); }
  }
  const Q = Float64Array.from(P.flat()), G = new Float64Array(12), iw = 1 / (WIDE * WIDE);
  /** How far a point goes (G[0..2]) and how that changes along x, y and z (G[3..11]). */
  const free = (x: number, y: number, z: number): void => { G.fill(0); for (let i = 0; i < N; i++) { const o = 3 * i, wx = W[o], wy = W[o + 1], wz = W[o + 2], dy = y - Q[o + 1], dz = z - Q[o + 2], r = dy * dy + dz * dz; for (let s = 1; s > -2; s -= 2) { const dx = x - s * Q[o], v = 1 / Math.sqrt(1 + (dx * dx + r) * iw), g = -v * v * v * iw, a = s * wx; G[0] += v * a; G[1] += v * wy; G[2] += v * wz; const gx = g * dx, gy = g * dy, gz = g * dz; G[3] += gx * a; G[4] += gy * a; G[5] += gz * a; G[6] += gx * wy; G[7] += gy * wy; G[8] += gz * wy; G[9] += gx * wz; G[10] += gy * wz; G[11] += gz * wz; } } };
  const eyes = [...new Set(F.eyes)].map(e => { free(...e.at); return { at: e.at, r: e.r, d: [G[0], G[1], G[2]] as V3 }; }), far = f.child;
  const held = (x: number, y: number, z: number): void => {
    free(x, y, z); for (const e of eyes) { const r = Math.hypot(x - e.at[0], y - e.at[1], z - e.at[2]), a = e.r + 6, b = e.r + 20; if (r >= b) continue; const w = smooth(b, a, r), t = clamp((r - a) / (b - a), 0, 1), s = r > 1e-6 ? (-6 * t * (1 - t)) / ((b - a) * r) : 0, g = [s * (x - e.at[0]), s * (y - e.at[1]), s * (z - e.at[2])]; for (let c = 0; c < 3; c++) { const more = e.d[c] - G[c]; for (let q = 0; q < 3; q++) G[3 + 3 * c + q] = (1 - w) * G[3 + 3 * c + q] + more * g[q]; G[c] += w * more; } }
    const y0 = mix(-164, -134, far), y1 = mix(-116, -92, far), t = clamp((y - y0) / (y1 - y0), 0, 1); if (t < 1) { const w = t * t * (3 - 2 * t), g = (6 * t * (1 - t)) / (y1 - y0); for (let c = 0; c < 3; c++) { for (let q = 0; q < 3; q++) G[3 + 3 * c + q] *= w; G[4 + 3 * c] += g * G[c]; G[c] *= w; } }
  };
  const at = (p: V3): V3 => { held(...p); return [p[0] + G[0], p[1] + G[1], p[2] + G[2]]; };
  return { at, back: p => { let q = p; for (let i = 0; i < 6; i++) { held(...q); q = [p[0] - G[0], p[1] - G[1], p[2] - G[2]]; } return q; }, geo(g, over) {
    const A = g.getAttribute('position'), B = g.getAttribute('normal'); for (let i = 0; i < A.count; i++) {
      const x = A.getX(i), y = A.getY(i), z = A.getZ(i); let out = 0; if (over && y < 40 && z > -10) { const q = Math.max(0.1, 1 - 9 / Math.max(10, Math.abs(x))); held(x * q, y, z); out = Math.max(0, G[0] * Math.sign(x)) + 6 * far; held(x, y, z); out = Math.sign(x) * smooth(40, 20, y) * smooth(-10, 10, z) * smooth(20, 45, Math.abs(x)) * Math.max(0, out - G[0] * Math.sign(x)); } else held(x, y, z); A.setXYZ(i, x + out + G[0], y + G[1], z + G[2]); if (!B) continue;
      // A normal goes by the cofactors of what its surface goes by.
      const a = 1 + G[3], b = G[4], c = G[5], d = G[6], e = 1 + G[7], h = G[8], k2 = G[9], l = G[10], o = 1 + G[11], nx = B.getX(i), ny = B.getY(i), nz = B.getZ(i), u = (e * o - h * l) * nx + (h * k2 - d * o) * ny + (d * l - e * k2) * nz, v = (c * l - b * o) * nx + (a * o - c * k2) * ny + (b * k2 - a * l) * nz, w = (b * h - c * e) * nx + (c * d - a * h) * ny + (a * e - b * d) * nz, s = Math.hypot(u, v, w) || 1; B.setXYZ(i, u / s, v / s, w / s);
    } A.needsUpdate = true; if (B) B.needsUpdate = true; g.boundingBox = null; g.boundingSphere = null; return g;
  } };
}
