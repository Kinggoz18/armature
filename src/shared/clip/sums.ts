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
