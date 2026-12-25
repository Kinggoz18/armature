// The arithmetic under a movement that is read from a clip: small systems of equations, curves that come round, and middles that a few wild values do not move.

export const median = (l: readonly number[]): number => quantile(l, 0.5);
export function quantile(l: readonly number[], q: number): number { const s = l.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const x = Math.max(0, Math.min(s.length - 1, q * (s.length - 1))), i = Math.floor(x); return s[i] + ((s[Math.min(s.length - 1, i + 1)] - s[i]) * (x - i)); }
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const wrap = (x: number): number => ((x % 1) + 1) % 1;

/** Solves A x = b for a system that is its own mirror image and positive, A row after row. Both are used up. */
export function solved(A: Float64Array, b: Float64Array, n: number): Float64Array {
  for (let j = 0; j < n; j++) {
    let d = A[j * n + j]; for (let k = 0; k < j; k++) d -= A[j * n + k] ** 2; d = Math.sqrt(Math.max(d, 1e-12)); A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; A[i * n + j] = s / d; }
  }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * b[k]; b[i] = s / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k]; b[i] = s / A[i * n + i]; }
  return b;
}

const TAU = Math.PI * 2;
/** A constant, then cosine and sine of once, twice, ... round. */
export type Waves = number[];
export function wave(c: readonly number[], phase: number): number { let v = c[0]; for (let m = 1; 2 * m < c.length; m++) v += c[2 * m - 1] * Math.cos(TAU * m * phase) + c[2 * m] * Math.sin(TAU * m * phase); return v; }
/** The curve that comes round and goes nearest to values at phases. The quicker waves have to be paid for, so that a few places far from each other are not joined by a swing that nobody saw. */
export function waves(phase: readonly number[], value: readonly number[], weight: readonly number[], rounds: number, stiff = 0.002): Waves {
  const n = 2 * rounds + 1, A = new Float64Array(n * n), b = new Float64Array(n), f = new Float64Array(n); let sum = 0;
  for (let i = 0; i < phase.length; i++) { const w = weight[i]; if (!(w > 0) || !Number.isFinite(value[i])) continue; sum += w; f[0] = 1; for (let m = 1; m <= rounds; m++) { f[2 * m - 1] = Math.cos(TAU * m * phase[i]); f[2 * m] = Math.sin(TAU * m * phase[i]); } for (let r = 0; r < n; r++) { b[r] += w * f[r] * value[i]; for (let c = 0; c <= r; c++) A[r * n + c] += w * f[r] * f[c]; } }
  for (let m = 1; m <= rounds; m++) { const k = stiff * (sum || 1) * m ** 4; A[(2 * m - 1) * n + 2 * m - 1] += k; A[2 * m * n + 2 * m] += k; } A[0] += 1e-9;
  return [...solved(A, b, n)];
}
/** The same, giving less and less to values that lie far from the curve the others make. `loose`: how far off a value may well be. */
export function wavesOf(phase: readonly number[], value: readonly number[], weight: readonly number[], rounds: number, loose: number, stiff?: number): { curve: Waves; kept: number[] } {
  let kept = [...weight], curve = waves(phase, value, kept, rounds, stiff);
  for (let k = 0; k < 6; k++) { kept = weight.map((w, i) => (Number.isFinite(value[i]) ? w / (1 + ((value[i] - wave(curve, phase[i])) / loose) ** 2) : 0)); curve = waves(phase, value, kept, rounds, stiff); }
  return { curve, kept };
}
/** A smooth way through points in time, not even ones either: what it is at a time, straight on beyond the ends. */
export function through(t: readonly number[], v: readonly number[]): (at: number) => number {
  const n = t.length; if (n === 1) return () => v[0]; const m = v.map((_, i) => { if (!i) return (v[1] - v[0]) / (t[1] - t[0]); if (i === n - 1) return (v[n - 1] - v[n - 2]) / (t[n - 1] - t[n - 2]); const a = t[i] - t[i - 1], b = t[i + 1] - t[i]; return (((v[i] - v[i - 1]) / a) * b + ((v[i + 1] - v[i]) / b) * a) / (a + b); });
  return at => { if (at <= t[0]) return v[0]; if (at >= t[n - 1]) return v[n - 1]; let i = 0, j = n - 1; while (j - i > 1) { const k = (i + j) >> 1; if (t[k] <= at) i = k; else j = k; } const h = t[i + 1] - t[i], u = (at - t[i]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * v[i + 1] + (u3 - u2) * h * m[i + 1]; };
}
/** What is left of several values that go together (a joint aside, up and ahead) when the shaking is taken out: as smooth as goes with what was seen, and no smoother. How much that is the values say themselves: each
 * is told from the others, and the smoothing by which that goes best is the right one. A hand that is thrown stays quick, and one that hangs stays still. */
export function calmed(t: readonly number[], sets: readonly (readonly number[])[], weight: readonly number[]): number[][] {
  const n = t.length; if (n < 6) return sets.map(v => [...v]); const step = (t[n - 1] - t[0]) / (n - 1), D = new Float64Array(n * n);
  // How sharply it turns at each moment, for moments that are not even either.
  for (let i = 1; i < n - 1; i++) { const a = (t[i] - t[i - 1]) / step, b = (t[i + 1] - t[i]) / step, c = [2 / (a * (a + b)), -2 / (a * b), 2 / (b * (a + b))]; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) D[(i - 1 + r) * n + i - 1 + q] += c[r] * c[q]; }
  let best = { score: Infinity, out: sets.map(v => [...v]) }; for (let k = -6; k <= 5; k++) {
    const stiff = 0.02 * 2.4 ** k, inv: Float64Array[] = []; let trace = 0; for (let c = 0; c < n; c++) { const A = new Float64Array(n * n); for (let i = 0; i < n * n; i++) A[i] = stiff * D[i]; for (let i = 0; i < n; i++) A[i * n + i] += weight[i]; const e = new Float64Array(n); e[c] = weight[c]; inv.push(solved(A, e, n)); trace += inv[c][c]; }
    const out = sets.map(v => Array.from({ length: n }, (_, i) => { let s = 0; for (let c = 0; c < n; c++) s += inv[c][i] * v[c]; return s; })); let rest = 0, w = 0; out.forEach((o, j) => o.forEach((x, i) => { rest += weight[i] * (x - sets[j][i]) ** 2; w += weight[i]; })); const score = rest / w / (1 - trace / n) ** 2; if (score < best.score) best = { score, out };
  } return best.out;
}
