// Somebody on two legs, out of the joints marked in the moments of a clip. Each mark is a little off, some are quite wrong, and how near a joint is to the camera is only a guess. But bones do not
// change their length, nobody is in two places at once, and a foot that stands stays where it is: that is enough to find the movement that the marks are of.
import { TWO, WAYS, type Movement, type TwoJoint, type WayName } from './movement.ts';
import { calmed, clamp, median, quantile, solved, through, wave, wavesOf, wrap } from './sums.ts';

export type P3 = [number, number, number];
/** The joints at one moment: to the right in the picture, up, and towards the camera, all in one measure. `unsure`: those that were hidden. */
export interface TwoMarks { t: number; at: Partial<Record<TwoJoint, P3>>; unsure?: readonly TwoJoint[] }
export interface TwoRead { movement: Movement; /** In how many pictures right and left had been taken for one another, limb by limb. */ changed: number; /** The joints as they were found, at the moments of the marks: over the pictures they show how well it fits. */ found: { t: number; at: Record<TwoJoint, P3>; size: number }[]; /** Which marks did not go with the rest. */ out: { t: number; joint: TwoJoint; far: number }[]; /** The bones changed their length by so much from picture to picture, as a share: large where whoever marked them did not see well. */ uneven: number }

const at = (j: TwoJoint): number => TWO.indexOf(j), N = TWO.length;
/** Lengths of bones in shares of the height, as people have them; and how far one of them may be from that. */
const BONES: [TwoJoint, TwoJoint, number, number][] = [
  ['neck', 'top', 0.158, 0.012], ['neck', 'nose', 0.108, 0.02], ['nose', 'top', 0.098, 0.02], ['neck', 'shoulder-right', 0.1, 0.02], ['neck', 'shoulder-left', 0.1, 0.02], ['shoulder-right', 'shoulder-left', 0.188, 0.014], ['neck', 'hip-right', 0.326, 0.015], ['neck', 'hip-left', 0.326, 0.015], ['hip-right', 'hip-left', 0.105, 0.012],
  ['shoulder-right', 'elbow-right', 0.17, 0.007], ['elbow-right', 'wrist-right', 0.145, 0.007], ['shoulder-left', 'elbow-left', 0.17, 0.007], ['elbow-left', 'wrist-left', 0.145, 0.007],
  ['hip-right', 'knee-right', 0.242, 0.009], ['knee-right', 'ankle-right', 0.238, 0.009], ['ankle-right', 'toe-right', 0.125, 0.012], ['hip-left', 'knee-left', 0.242, 0.009], ['knee-left', 'ankle-left', 0.238, 0.009], ['ankle-left', 'toe-left', 0.125, 0.012],
];
/** How limbs go: forwards and back far more than aside. A leg that swings away from somebody who is seen half from the front hardly looks shorter, so a picture does not show it, and whoever marks it says that it
 * stays level; but it goes where they face. For each bone, how far aside it usually reaches, away from the middle, and how firmly that is held: a limb that is seen to go aside goes there. In shares of the height. */
const ASIDE: [TwoJoint, TwoJoint, number, number][] = (['right', 'left'] as const).flatMap(s => { const o = s === 'left' ? 1 : -1; return [[`hip-${s}`, `knee-${s}`, 0, 0.03], [`knee-${s}`, `ankle-${s}`, 0, 0.026], [`ankle-${s}`, `toe-${s}`, 0.015 * o, 0.025], [`shoulder-${s}`, `elbow-${s}`, 0.03 * o, 0.05], [`elbow-${s}`, `wrist-${s}`, -0.015 * o, 0.06]] as [TwoJoint, TwoJoint, number, number][]; });
/** What the height is told from: the bones of the limbs, each with the same one of the other side. */
const TELL = [9, 10, 11, 12, 13, 14, 16, 17], PAIRS = [[9, 11], [10, 12], [13, 16], [14, 17]], /** How fast a joint can well change its way, in heights a second, squared: the trunk slowly, hands and feet quickly. */ LIVELY: Record<string, number> = { top: 9, nose: 9, neck: 7, shoulder: 9, elbow: 22, wrist: 40, hip: 7, knee: 24, ankle: 40, toe: 45 };
const kind = (i: number): string => TWO[i].split('-')[0], sub = (a: readonly number[], b: readonly number[]): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: readonly number[]): number => Math.hypot(a[0], a[1], a[2]), unit = (a: readonly number[]): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: readonly number[], b: readonly number[]): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mid = (a: readonly number[], b: readonly number[]): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** From outside a hip is seen lower than its joint lies, and a neck higher than where it leaves the back: by 2.6 and 2.2 hundredths of the height, by every model that was measured and in every
 * film (test/clip.test.ts holds the marks). Put right along the trunk, or every thigh would point a little wrong. */
function inside(marks: TwoMarks[]): TwoMarks[] {
  const { size } = sizes(marks); return marks.map((m, i) => { const n = m.at.neck, r = m.at['hip-right'], l = m.at['hip-left']; if (!n || !r || !l) return m; const u = unit(sub(n, mid(r, l))), by = (p: P3, k: number): P3 => [p[0] + u[0] * k * size[i], p[1] + u[1] * k * size[i], p[2] + u[2] * k * size[i]]; return { ...m, at: { ...m.at, neck: by(n, -0.022), 'hip-right': by(r, 0.026), 'hip-left': by(l, 0.026) } }; });
}
/** Right and left are taken for one another now and then, most of all where legs pass each other, and whoever marks three pictures at a time does it in all three. But a limb is where it can have come from: of the
 * two ways to name each pair in each picture, that way through all of them is right in which nothing leaps from one place to another. Arms, legs and the trunk by themselves. */
function sided(marks: TwoMarks[]): { marks: TwoMarks[]; changed: number } {
  const n = marks.length, { size } = sizes(marks), out = marks.map(m => ({ ...m, at: { ...m.at } })); let changed = 0; if (n < 4) return { marks, changed };
  for (const joints of [['elbow', 'wrist'], ['knee', 'ankle', 'toe'], ['shoulder', 'hip']] as const) {
    const at2 = (i: number, swap: number): number[] => { const h = mid(marks[i].at['hip-right'] ?? [0, 0, 0], marks[i].at['hip-left'] ?? [0, 0, 0]); return joints.flatMap(j => (['right', 'left'] as const).flatMap(s => { const p = marks[i].at[`${j}-${swap ? (s === 'right' ? 'left' : 'right') : s}` as TwoJoint]; return p ? [(p[0] - h[0]) / size[i], (p[1] - h[1]) / size[i], (0.4 * (Number.isFinite(p[2]) ? p[2] - (Number.isFinite(h[2]) ? h[2] : 0) : 0)) / size[i]] : [NaN, NaN, NaN]; })); }, X = marks.map((_, i) => [at2(i, 0), at2(i, 1)]);
    /** How far from between its neighbours in time a moment lies, for names in all three. */
    const leap = (i: number, a: number, b: number, c: number): number => { const f = (marks[i].t - marks[i - 1].t) / (marks[i + 1].t - marks[i - 1].t || 1); let s = 0; for (let k = 0; k < X[i][b].length; k++) { const d = X[i][b][k] - X[i - 1][a][k] * (1 - f) - X[i + 1][c][k] * f; if (Number.isFinite(d)) s += d * d; } return Math.min(0.5, s); };
    // The best way through, two moments at a time.
    let cost = [0, 1].map(a => [0, 1].map(b => 0.0006 * (a + b))); const from: number[][][] = []; for (let i = 1; i < n - 1; i++) { const next = [[0, 0], [0, 0]], by = [[0, 0], [0, 0]]; for (const b of [0, 1]) for (const c of [0, 1]) { const v = [0, 1].map(a => cost[a][b] + leap(i, a, b, c) + 0.0006 * c), k = v[1] < v[0] ? 1 : 0; next[b][c] = v[k]; by[b][c] = k; } cost = next; from.push(by); }
    let end: [number, number] = [0, 0]; for (const b of [0, 1]) for (const c of [0, 1]) if (cost[b][c] < cost[end[0]][end[1]]) end = [b, c]; const way = new Array<number>(n).fill(0); way[n - 1] = end[1]; way[n - 2] = end[0]; for (let i = n - 2; i > 0; i--) way[i - 1] = from[i - 1][way[i]][way[i + 1]];
    // Most were named rightly: if this way changes more than half of them, it is the other way round.
    const flip = way.reduce((a, v) => a + v, 0) > n / 2; way.forEach((v, i) => { if (!!v === flip) return; changed++; for (const j of joints) { const r = marks[i].at[`${j}-right`], l = marks[i].at[`${j}-left`]; if (l) out[i].at[`${j}-right`] = l; if (r) out[i].at[`${j}-left`] = r; } });
  } return { marks: out, changed };
}
/** How large they are in each picture, in its own measure, and how long each bone is, in shares of that. A bone is as long as it is seen at its longest: seen end on it looks shorter, and whoever guesses how near
 * its other end is guesses too little. */
function sizes(marks: TwoMarks[]): { size: number[]; bones: [TwoJoint, TwoJoint, number, number][] } {
  const longs = marks.map(m => BONES.map(([a, b]) => { const p = m.at[a], q = m.at[b]; return p && q ? len(sub(p, q)) : NaN; })), each = longs.map(l => median(TELL.map(k => l[k] / BONES[k][2]))), all = median(each);
  // Over the whole clip it changes in a straight line, if at all: whoever comes nearer grows, and nobody breathes in and out by a tenth.
  const ok = each.map((v, i) => [marks[i].t, v] as const).filter(([, v]) => Number.isFinite(v) && Math.abs(v / all - 1) < 0.35), n = ok.length, mt = ok.reduce((s, q) => s + q[0], 0) / n, vt = ok.reduce((s, q) => s + (q[0] - mt) ** 2, 0), slope = vt > 0 ? ok.reduce((s, q) => s + (q[0] - mt) * (q[1] - all), 0) / vt / all : 0, span = marks[marks.length - 1].t - marks[0].t, grows = marks.map(m => (Math.abs(slope * span) > 0.14 ? Math.max(0.3, 1 + slope * (m.t - mt)) : 1));
  const longest = PAIRS.map(p => quantile(p.flatMap(k => longs.map((l, i) => l[k] / grows[i] / BONES[k][2])), 0.82)), whole = median(longest), bones = BONES.map(q => [...q] as [TwoJoint, TwoJoint, number, number]); PAIRS.forEach((p, i) => { for (const k of p) bones[k][2] *= clamp(longest[i] / whole, 0.9, 1.1); });
  return { size: grows.map(g => g * whole), bones };
}

/** Which way is their left at each moment, level: across the shoulders and the hips, and beside the way the toes point; and as nobody turns round at once, near what it is just before and after. */
function across(t: number[], P: ((j: TwoJoint) => P3)[]): P3[] {
  const raw = P.map(J => { const s = sub(J('shoulder-left'), J('shoulder-right')), h = sub(J('hip-left'), J('hip-right')), f = (['right', 'left'] as const).map(q => sub(J(`toe-${q}`), J(`ankle-${q}`))), x = f[0][0] + f[1][0], z = f[0][2] + f[1][2]; return [s[0] / 0.188 + (0.7 * h[0]) / 0.105 + (0.6 * z) / 0.12, 0, s[2] / 0.188 + (0.7 * h[2]) / 0.105 - (0.6 * x) / 0.12] as P3; });
  return raw.map((_, i) => { const v: P3 = [0, 0, 0]; raw.forEach((r, k) => { const w = Math.exp(-(((t[k] - t[i]) / 0.22) ** 2)); v[0] += w * r[0]; v[2] += w * r[2]; }); return unit(v); });
}
/** The joints of every moment, brought to where bones that keep their length can be, near the marks and near the moments before and after. In shares of the height, from where the first hips are. */
function brought(marks: TwoMarks[], size: number[], bones: [TwoJoint, TwoJoint, number, number][]): { P: Float64Array[]; trust: Float64Array[] } {
  const M = marks.length, m0 = marks.map((m, i) => { const v = new Float64Array(3 * N).fill(NaN); TWO.forEach((j, k) => { const p = m.at[j]; if (p) for (let c = 0; c < 3; c++) v[3 * k + c] = p[c] / size[i]; }); return v; });
  const P = m0.map(v => Float64Array.from(v)); // Where nothing is marked it begins between its neighbours in time, or beside the hips.
  for (let k = 0; k < 3 * N; k++) for (let i = 0; i < M; i++) if (!Number.isFinite(P[i][k])) { let a = i, b = i; while (a >= 0 && !Number.isFinite(m0[a][k])) a--; while (b < M && !Number.isFinite(m0[b][k])) b++; P[i][k] = a >= 0 && b < M ? m0[a][k] + ((m0[b][k] - m0[a][k]) * (i - a)) / (b - a) : a >= 0 ? m0[a][k] : b < M ? m0[b][k] : m0[i][3 * at('hip-right') + (k % 3)] || 0; }
  const unsure = marks.map(m => new Set((m.unsure ?? []).map(at))), trust = marks.map(() => new Float64Array(N).fill(1)), side = 3 * N, A = new Float64Array(side * side), b = new Float64Array(side);
  const J = (p: ArrayLike<number>, j: TwoJoint): P3 => { const k = 3 * at(j); return [p[k], p[k + 1], p[k + 2]]; };
  for (let sweep = 0; sweep < 30; sweep++) { const left = sweep > 1 ? across(marks.map(m => m.t), P.map(p => (j: TwoJoint) => J(p, j))) : null; for (let q = 0; q < M; q++) {
    const i = sweep % 2 ? M - 1 - q : q, p = P[i], m = m0[i]; A.fill(0); b.fill(0); const add = (r: number, w: number, by: number): void => { A[r * side + r] += w; b[r] += w * by; };
    for (let k = 0; k < N; k++) {
      const seen = Number.isFinite(m[3 * k]), s = unsure[i].has(k) ? 0.04 : 0.013, sz = unsure[i].has(k) ? 0.09 : 0.05; if (seen) {
        const off = Math.hypot(p[3 * k] - m[3 * k], p[3 * k + 1] - m[3 * k + 1]), w = 1 / (1 + (off / (2.6 * s)) ** 2), offz = Math.abs(p[3 * k + 2] - m[3 * k + 2]), wz = 1 / (1 + (offz / (2.2 * sz)) ** 2); trust[i][k] = w;
        for (let c = 0; c < 2; c++) add(3 * k + c, w / s ** 2, m[3 * k + c] - p[3 * k + c]); if (Number.isFinite(m[3 * k + 2])) add(3 * k + 2, wz / sz ** 2, m[3 * k + 2] - p[3 * k + 2]);
      }
      // Between the moments before and after it, as near as a body can change its way in that time. How deep it is goes smoother still: that was only guessed.
      if (i > 0 && i < M - 1) { const h0 = marks[i].t - marks[i - 1].t, h1 = marks[i + 1].t - marks[i].t, f = h0 / (h0 + h1), sa = Math.max(0.006, 0.5 * LIVELY[kind(k)] * h0 * h1 * 0.55); for (let c = 0; c < 3; c++) add(3 * k + c, 1 / (c === 2 ? 0.7 * sa : sa) ** 2, P[i - 1][3 * k + c] * (1 - f) + P[i + 1][3 * k + c] * f - p[3 * k + c]); }
      add(3 * k, 0.5, 0); add(3 * k + 1, 0.5, 0); add(3 * k + 2, 0.5, 0);
    }
    for (const [x, y, long, give] of bones) { const j = 3 * at(x), k = 3 * at(y), d: P3 = [p[j] - p[k], p[j + 1] - p[k + 1], p[j + 2] - p[k + 2]], l = Math.max(1e-6, len(d)), u = unit(d), w = 1 / give ** 2, off = long - l; for (let c = 0; c < 3; c++) { b[j + c] += w * off * u[c]; b[k + c] -= w * off * u[c]; for (let e = 0; e < 3; e++) { const v = w * u[c] * u[e]; A[(j + c) * side + j + e] += v; A[(k + c) * side + k + e] += v; const r = Math.max(j, k), s2 = Math.min(j, k); A[(r + c) * side + s2 + e] -= v; } } }
    if (left) for (const [x, y, far, give] of ASIDE) { const j = 3 * at(y), k = 3 * at(x), L = left[i], w = 1 / give ** 2, off = far - ((p[j] - p[k]) * L[0] + (p[j + 2] - p[k + 2]) * L[2]); for (const c of [0, 2]) { b[j + c] += w * off * L[c]; b[k + c] -= w * off * L[c]; for (const e of [0, 2]) { const v = w * L[c] * L[e]; A[(j + c) * side + j + e] += v; A[(k + c) * side + k + e] += v; const r = Math.max(j, k), s2 = Math.min(j, k); A[(r + c) * side + s2 + e] -= v; } } }
    const step = solved(A, b, side); for (let r = 0; r < side; r++) p[r] += clamp(step[r], -0.12, 0.12) * 0.9;
  } }
  return { P, trust };
}

/** After how long it comes round; null where nothing comes round. For each length every moment is told from all the others, laid over one another on one round of it: only where rounds really are alike does that go
 * well. A length that leaves hardly anything to compare fits what it has seen as well as any, and tells nothing of what it has not. */
export function roundOf(t: readonly number[], series: readonly (readonly number[])[], from: number, to: number, rounds = 3, /** By how much of a round each moment is ahead of its time: half of one for a leg that takes turns with the other. */ ahead?: readonly number[]): { seconds: number; left: number } | null {
  const n = t.length, p = 2 * rounds + 1, spread = series.map(v => { const m = v.reduce((a, x) => a + x, 0) / n; return v.reduce((a, x) => a + (x - m) ** 2, 0); }), whole = spread.reduce((a, x) => a + x, 0); if (!(whole > 0) || !(to > from) || n < p + 2) return null;
  const F = new Float64Array(n * p), leftAt = (T: number): number => {
    for (let i = 0; i < n; i++) { const ph = 2 * Math.PI * (t[i] / T + (ahead?.[i] ?? 0)); F[i * p] = 1; for (let m = 1; m <= rounds; m++) { F[i * p + 2 * m - 1] = Math.cos(m * ph); F[i * p + 2 * m] = Math.sin(m * ph); } }
    const A = new Float64Array(p * p); for (let r = 0; r < p; r++) for (let c = 0; c < p; c++) { let v = r === c ? 0.004 * n * Math.ceil(r / 2) ** 2 + 1e-6 : 0; for (let i = 0; i < n; i++) v += F[i * p + r] * F[i * p + c]; A[r * p + c] = v; }
    // What each moment is told to be by all, and by all but itself.
    const G: Float64Array[] = []; for (let i = 0; i < n; i++) G.push(solved(A.slice(), Float64Array.from({ length: p }, (_, r) => F[i * p + r]), p)); const own = G.map((g, i) => { let h = 0; for (let r = 0; r < p; r++) h += g[r] * F[i * p + r]; return Math.max(0.05, 1 - h); }); let s = 0;
    for (const v of series) { const b = new Float64Array(p); for (let i = 0; i < n; i++) for (let r = 0; r < p; r++) b[r] += F[i * p + r] * v[i]; for (let i = 0; i < n; i++) { let y = 0; for (let r = 0; r < p; r++) y += G[i][r] * b[r]; s += ((v[i] - y) / own[i]) ** 2; } } return s / whole;
  };
  const tries: { T: number; e: number }[] = []; for (let T: number = from; T <= to; T *= 1.01) tries.push({ T, e: leftAt(T) }); if (!tries.length) return null; // Twice round is once round as well, and over a length that is hardly once in the clip everything goes smoothly and nothing is compared: so it is the shortest length after which most of it comes back, far more
  // than it did at any shorter one. No two rounds of a living thing are quite alike.
  const least = Math.min(...tries.map(q => q.e)); let top = 0, best = null as { T: number; e: number } | null; tries.forEach((q, i) => { top = Math.max(top, q.e); if (best || !(q.e <= Math.max(least * 1.5 + 0.02, 0.34 * top)) || q.e > 0.56) return; for (let k = i - 1; k >= 0 && tries[k].T > 0.88 * q.T; k--) if (tries[k].e < q.e) return; for (let k = i + 1; k < tries.length && tries[k].T < 1.12 * q.T; k++) if (tries[k].e < q.e) return; best = q; }); let found: { T: number; e: number } = best ?? tries.reduce((a, q) => (q.e < a.e ? q : a));
  for (let w = 0.008; w > 0.0004; w /= 2) for (const k of [1 - w, 1 + w]) { const T = found.T * k, e = leftAt(T); if (e < found.e) found = { T, e }; }
  return { seconds: found.T, left: found.e };
}

/** The same where the pictures have already told about how long it is: once that, or twice, if one of them goes well with what was marked. */
export function comesRound(t: readonly number[], series: readonly (readonly number[])[], from: number, to: number, about?: number, rounds = 3): { seconds: number; left: number } | null {
  if (about) { const l = [1, 2].map(k => ({ k, r: k * about < to * 1.1 ? roundOf(t, series, Math.max(from * 0.8, k * about * 0.86), Math.min(to * 1.1, k * about * 1.16), rounds) : null })).filter(q => q.r) as { k: number; r: { seconds: number; left: number } }[], best = l.sort((a, b) => a.r.left - b.r.left)[0]; if (best && best.r.left < 0.5) return best.r; }
  return roundOf(t, series, from, to, rounds);
}

export interface TwoOptions { name?: string; what?: string; /** Whether it comes round, as whoever looked at it said; nothing: told from the marks alone. */ loops?: boolean; by?: string; /** Whether the camera stands still: then what is still in the picture is still. */ still?: boolean; /** How tall they are, in metres, as far as anybody can tell. */ height?: number; /** After how long the pictures themselves look alike again: once round, or half of it where two legs take turns. */ about?: number }
export function readTwo(marks: TwoMarks[], o: TwoOptions = {}): TwoRead {
  marks = [...marks].sort((a, b) => a.t - b.t); if (marks.length < 4) throw new Error('fewer than four moments are marked: that is no movement'); const named = sided(marks); marks = inside(named.marks); const { size, bones } = sizes(marks), { P, trust } = brought(marks, size, bones), M = P.length, J = (p: ArrayLike<number>, j: TwoJoint): P3 => { const k = 3 * at(j); return [p[k], p[k + 1], p[k + 2]]; };
  const out: TwoRead['out'] = [], offs: number[] = []; marks.forEach((m, i) => TWO.forEach((j, k) => { const q = m.at[j]; if (!q) return; const far = Math.hypot(q[0] / size[i] - P[i][3 * k], q[1] / size[i] - P[i][3 * k + 1]); offs.push(far); if (trust[i][k] < 0.25) out.push({ t: m.t, joint: j, far }); }));
  const uneven = median(TELL.map(k => { const l = marks.map((m, i) => { const [a, b] = BONES[k], p = m.at[a], q = m.at[b]; return p && q ? len(sub(p, q)) / size[i] / BONES[k][2] : NaN; }); return (quantile(l, 0.84) - quantile(l, 0.16)) / 2; }));

  // ----- everything from the middle of the hips
  const hip = P.map(p => mid(J(p, 'hip-right'), J(p, 'hip-left'))), rel = P.map((p, i) => Float64Array.from(p, (v, k) => v - hip[i][k % 3])), t0 = marks[0].t, long = marks[M - 1].t - t0, ts = marks.map(m => m.t - t0);
  // ----- does it come round?
  const limbs = ['elbow-right', 'wrist-right', 'elbow-left', 'wrist-left', 'knee-right', 'ankle-right', 'knee-left', 'ankle-left', 'neck'].flatMap(j => [0, 1, 2].map(c => rel.map(p => p[3 * at(j as TwoJoint) + c]))), once = o.loops === false || M < 9 ? null : comesRound(ts, limbs, Math.max(0.28, (long / M) * 5.5), long / 1.15, o.about), loops = !!once && once.left < (o.loops ? 0.5 : 0.12), T = loops ? once!.seconds : long;
  const count = loops ? Math.max(24, Math.min(120, Math.round(T * 30))) : Math.max(8, Math.min(300, Math.round(T * 30) + 1)), when = (i: number): number => (loops ? i / count : i / (count - 1)), dt = loops ? T / count : T / (count - 1);
  // Where it comes round all rounds lie over one another, and each makes up for what was badly seen in another. What is done once is seen once, and only calmed.
  const calm = loops ? null : TWO.map((_, j) => { const w = trust.map(q => 0.15 + q[j]), xy = calmed(ts, [rel.map(p => p[3 * j]), rel.map(p => p[3 * j + 1])], w); return [...xy, ...calmed(ts, [rel.map(p => p[3 * j + 2])], w)]; });
  const phase = ts.map(x => x / T), curve = (k: number): ((u: number) => number) => { const v = rel.map(p => p[k]), j = Math.floor(k / 3), w = trust.map(q => 0.15 + q[j]); if (calm) { const f = through(ts, calm[j][k % 3]); return u => f(u * T); } const c = wavesOf(phase.map(wrap), v, w, Math.min(6, Math.max(2, Math.floor((M - 1) / 3.2))), k % 3 === 2 ? 0.05 : 0.025).curve; return u => wave(c, u); };
  const curves = Array.from({ length: 3 * N }, (_, k) => curve(k)), body = Array.from({ length: count }, (_, i) => Float64Array.from(curves, f => f(when(i)))), J2 = (i: number, j: TwoJoint): P3 => J(body[i], j);

  // ----- which way they face: across the hips and the shoulders, and where the toes point
  const front = body.map((_, i) => { const l = unit(sub(J2(i, 'hip-left'), J2(i, 'hip-right'))), s = unit(sub(J2(i, 'shoulder-left'), J2(i, 'shoulder-right'))), across: P3 = [l[0] + 0.8 * s[0], 0, l[2] + 0.8 * s[2]], f = cross(across, [0, 1, 0]), toes = (['right', 'left'] as const).map(q => sub(J2(i, `toe-${q}`), J2(i, `ankle-${q}`))), g: P3 = [f[0] + 2.2 * (toes[0][0] + toes[1][0]), 0, f[2] + 2.2 * (toes[0][2] + toes[1][2])]; return g; });
  const first = loops ? front : front.slice(0, Math.max(1, Math.round(count * 0.12))), f0 = unit(first.reduce((a, q) => [a[0] + q[0], 0, a[2] + q[2]] as P3, [0, 0, 0] as P3)), l0 = cross([0, 1, 0], f0), own = (v: readonly number[]): P3 => [dot(v, l0), v[1], dot(v, f0)];
  const B = body.map(p => { const q = new Float64Array(3 * N); for (let k = 0; k < N; k++) { const v = own([p[3 * k], p[3 * k + 1], p[3 * k + 2]]); q.set(v, 3 * k); } return q; }), K = (i: number, j: TwoJoint): P3 => J(B[loops ? ((i % count) + count) % count : clamp(i, 0, count - 1)], j);

  // ----- what stands, and so where they go
  const sole = (i: number, s: 'right' | 'left'): number => Math.min(K(i, `toe-${s}`)[1] - 0.012, K(i, `ankle-${s}`)[1] - 0.043), hipUp = through(ts, hip.map(h => h[1])), hipRound = loops ? wavesOf(phase.map(wrap), hip.map(h => h[1]), hip.map(() => 1), Math.min(4, Math.floor((M - 1) / 4)), 0.03).curve : null, up = Array.from({ length: count }, (_, i) => (hipRound ? wave(hipRound, when(i)) : hipUp(when(i) * T))), low = up.map((u, i) => u + Math.min(sole(i, 'right'), sole(i, 'left'))), ground = quantile(low, 0.12), clear = (['right', 'left'] as const).map(s => up.map((u, i) => u + sole(i, s) - ground));
  const speed = (['right', 'left'] as const).map(s => Array.from({ length: count }, (_, i) => { const a = mid(K(i - 1, `ankle-${s}`), K(i - 1, `toe-${s}`)), b = mid(K(i + 1, `ankle-${s}`), K(i + 1, `toe-${s}`)), h = !loops && (i === 0 || i === count - 1) ? dt : 2 * dt; return [-(b[0] - a[0]) / h, -(b[2] - a[2]) / h] as [number, number]; })), camera = o.still ? (() => { const x = through(ts, hip.map(h => h[0])); return (i: number): number => (x(clamp(when(i) * T + dt, 0, long)) - x(clamp(when(i) * T - dt, 0, long))) / (2 * dt); })() : null, aside: [number, number] = [l0[0], f0[0]];
  // One of four at every moment: on the right foot, on the left, on both, on none. The body goes over whatever stands, and a body does not change its speed at once.
  const STATES = [[1, 0], [0, 1], [1, 1], [0, 0]] as const; let belt = false; const goes = (q: number, i: number): [number, number] | null => { const [r, l] = STATES[q], n = r + l; return n ? [(r * speed[0][i][0] + l * speed[1][i][0]) / n, (r * speed[0][i][1] + l * speed[1][i][1]) / n] : null; };
  const costOf = (q: number, i: number): number => { let c = 0; STATES[q].forEach((on, s) => { const h = Math.max(0, clear[s][i]); c += on ? Math.min(9, (h / 0.022) ** 2) : 0.55 * Math.exp(-((h / 0.02) ** 2)); }); if (q === 2) c += Math.min(8, (Math.hypot(speed[0][i][0] - speed[1][i][0], speed[0][i][1] - speed[1][i][1]) / 0.55) ** 2); const g = goes(q, i); if (camera && !belt && g) c += Math.min(4, ((g[0] * aside[0] + g[1] * aside[1] - camera(i)) / 0.45) ** 2); if (q === 3) c += 0.8; return c; };
  const passed = (a: [number, number] | null, b: [number, number] | null, p: number, q: number): number => (p === q ? 0 : 0.7) + (a && b ? Math.min(6, (Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.4) ** 2) : 0), rounds = loops ? 3 : 1, L = count * rounds, best = Array.from({ length: L }, () => new Float64Array(4)), back = Array.from({ length: L }, () => new Int8Array(4)), told = (): number => { for (let i = 0; i < L; i++) for (let q = 0; q < 4; q++) { const j = i % count; let least = i ? Infinity : 0, by = 0; if (i) for (let p = 0; p < 4; p++) { const c = best[i - 1][p] + passed(goes(p, (i - 1) % count), goes(q, j), p, q); if (c < least) { least = c; by = p; } } best[i][q] = least + costOf(q, j); back[i][q] = by; } return Math.min(...best[L - 1]) / L; };
  // A camera that stands still sees how far they go. But who walks on a belt, or on the spot for a film, stays in the middle of the picture while the feet go back under them: what the feet say goes then.
  const seen = told(); if (camera && loops) { belt = true; if (told() > 0.6 * seen) { belt = false; told(); } }
  const state = new Int8Array(L); state[L - 1] = [0, 1, 2, 3].reduce((a, q) => (best[L - 1][q] < best[L - 1][a] ? q : a), 0); for (let i = L - 1; i > 0; i--) state[i - 1] = back[i][state[i]]; const stand = Array.from({ length: count }, (_, i) => state[loops ? count + i : i]);
  const spans = (s: 0 | 1): [number, number][] => { const on = stand.map(q => !!STATES[q][s]), l: [number, number][] = []; if (on.every(Boolean)) return [[0, 1]]; const start = loops ? on.findIndex((v, i) => v && !on[(i + count - 1) % count]) : 0; if (start < 0) return l; for (let k = 0; k < count; ) { const i = loops ? (start + k) % count : k; if (!on[i]) { k++; continue; } let n = 0; while (k + n < count && on[loops ? (start + k + n) % count : k + n]) n++; if (n * dt > 0.03) { const a = loops ? (start + k) / count : k / (count - 1); l.push([a >= 1 ? a - 1 : a, (a >= 1 ? a - 1 : a) + (loops ? n / count : (n - 1) / (count - 1))]); } k += n; } return l; };
  const way = new Float64Array(3 * count), go = stand.map((q, i) => goes(q, i)); for (let i = 0; i < count; i++) if (!go[i]) { let a = 1, b2 = 1; const g = (k: number): [number, number] | null => go[loops ? ((k % count) + count) % count : clamp(k, 0, count - 1)]; while (a < count && !g(i - a)) a++; while (b2 < count && !g(i + b2)) b2++; const x = g(i - a), y = g(i + b2); (go as ([number, number] | null)[])[i] = null; void x; void y; }
  const known = go.map((g, i) => (g ? i : -1)).filter(i => i >= 0), whole: [number, number][] = go.map((g, i) => { if (g) return g; if (!known.length) return camera ? [camera(i) * aside[0], camera(i) * aside[1]] : [0, 0]; let a = -1, b2 = -1; for (const k of known) { if (k < i) a = k; if (k > i) { b2 = k; break; } } if (loops) { if (a < 0) a = known[known.length - 1] - count; if (b2 < 0) b2 = known[0] + count; } const x = a > -1e8 && a !== -1 ? go[((a % count) + count) % count]! : null, y = b2 !== -1 ? go[b2 % count]! : null; if (x && y) { const f = (i - a) / (b2 - a); return [x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f]; } return x ?? y ?? [0, 0]; });
  // In the air it goes on as it left the ground. Up and down it goes as it was seen to, from the ground they stood on.
  let x = 0, z = 0; const lift = stand.map((q, i) => (q === 3 ? Math.max(0, Math.min(clear[0][i], clear[1][i])) : 0)); for (let i = 0; i < count; i++) { if (i) { x += ((whole[i - 1][0] + whole[i][0]) / 2) * dt; z += ((whole[i - 1][1] + whole[i][1]) / 2) * dt; } way.set([x, up[i] - ground, z], 3 * i); }

  // ----- the ways of the bones
  const ways = Object.fromEntries(WAYS.map(w => [w, [] as number[]])) as Record<WayName, number[]>, put = (w: WayName, v: readonly number[]): void => { for (const c of unit(v)) ways[w].push(Math.round(c * 1000) / 1000); };
  for (let i = 0; i < count; i++) {
    const n = K(i, 'neck'), hr = K(i, 'hip-right'), hl = K(i, 'hip-left'), sr = K(i, 'shoulder-right'), sl = K(i, 'shoulder-left'), trunk = unit(n), level = (v: P3): P3 => { const d = dot(v, trunk); return [v[0] - trunk[0] * d, v[1] - trunk[1] * d, v[2] - trunk[2] * d]; }; put('trunk', trunk); put('pelvis-left', level(sub(hl, hr))); put('chest-left', level(sub(sl, sr)));
    const top = K(i, 'top'), nose = K(i, 'nose'), h = unit(sub(top, n)), face = sub(nose, n), d = dot(face, h); put('head-up', h); put('head-front', [face[0] - h[0] * d, face[1] - h[1] * d, face[2] - h[2] * d]);
    for (const s of ['right', 'left'] as const) { const S = K(i, `shoulder-${s}`), E = K(i, `elbow-${s}`), W = K(i, `wrist-${s}`), H = K(i, `hip-${s}`), Q = K(i, `knee-${s}`), A = K(i, `ankle-${s}`), Z = K(i, `toe-${s}`); put(`upper-${s}`, sub(E, S)); put(`fore-${s}`, sub(W, E)); put(`thigh-${s}`, sub(Q, H)); put(`shin-${s}`, sub(A, Q)); put(`foot-${s}`, sub(Z, A)); }
  }
  const round = (l: ArrayLike<number>): number[] => Array.from(l, v => Math.round(v * 1e4) / 1e4), found = P.map((p, i) => ({ t: marks[i].t, size: size[i], at: Object.fromEntries(TWO.map(j => [j, J(p, j).map(v => v * size[i])])) as Record<TwoJoint, P3> }));
  return { movement: { armature: 'movement', version: 1, name: o.name ?? 'clip', what: o.what ?? '', body: 'two', seconds: Math.round(T * 1000) / 1000, loops, moments: count, ways, ...(o.height ? { height: o.height } : {}), hips: round(way), lift: round(lift), stands: { right: spans(0).map(q => round(q) as [number, number]), left: spans(1).map(q => round(q) as [number, number]) }, read: { moments: M, off: Math.round(1000 * median(offs)) / 10, dropped: out.length, from: Math.round((Math.atan2(-f0[0], f0[2]) * 180) / Math.PI), ...(o.by ? { by: o.by } : {}) } }, found, out, uneven, changed: named.changed };
}
