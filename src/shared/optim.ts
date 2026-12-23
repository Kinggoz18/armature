// In-house optimisers, (mu/mu_w, lambda)-CMA-ES after
// Hansen's tutorial with IPOP restarts, and Nelder-Mead with dimension-adaptive coefficients (Gao
// and Han) with restarts. No imports; runs in Node and in the page. All randomness is seeded.

export type Rng = (() => number) & { normal: () => number };

/** A seeded generator (mulberry32) with a polar-method normal sampler. */
export function rng(seed: number): Rng {
  let s = seed >>> 0;
  const u = (() => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }) as Rng;
  let spare: number | null = null;
  u.normal = () => {
    if (spare !== null) { const v = spare; spare = null; return v; }
    let a: number, b: number, r: number;
    do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0);
    const m = Math.sqrt((-2 * Math.log(r)) / r); spare = b * m; return a * m;
  };
  return u;
}

export interface OptimResult { best: number; x: number[]; evals: number; hitAt: number | null }
export interface OptimOptions { maxEvals?: number; target?: number; stopAtTarget?: boolean }
type Fn = (x: number[]) => number;

const STOP = Symbol('stop');
/** Wraps f with an evaluation counter, a budget, a target and the best point so far. */
function tracked(f: Fn, maxEvals: number, target: number, stopAtTarget: boolean) {
  const t = { evals: 0, best: Infinity, bestX: [] as number[], hitAt: null as number | null, f: (x: number[]) => 0 };
  t.f = x => {
    if (t.evals >= maxEvals) throw STOP;
    const v = f(x); t.evals++;
    if (v < t.best || !t.bestX.length) { t.best = v; t.bestX = x.slice(); }
    if (t.hitAt === null && v <= target) t.hitAt = t.evals;
    if (v <= target && stopAtTarget) throw STOP;
    return v;
  };
  return t;
}

export function nelderMead(f: Fn, x0: number[], opts: OptimOptions & { step?: number; xtol?: number; ftol?: number } = {}): OptimResult {
  const { step = 1, maxEvals = 1e5, target = -Infinity, stopAtTarget = true, xtol = 1e-12, ftol = 1e-16 } = opts;
  const n = x0.length;
  const a = 1, g = 1 + 2 / n, c = 0.75 - 1 / (2 * n), s = 1 - 1 / n;
  const t = tracked(f, maxEvals, target, stopAtTarget);
  let restarts = 0, prevBest = Infinity;
  try {
    let start = x0.slice();
    for (;;) {
      let P = [start.slice()];
      for (let i = 0; i < n; i++) { const p = start.slice(); p[i] += step; P.push(p); }
      let F = P.map(t.f);
      for (;;) {
        const ord = F.map((_, i) => i).sort((i, j) => F[i] - F[j]); P = ord.map(i => P[i]); F = ord.map(i => F[i]);
        const size = Math.max(...P.slice(1).map(p => Math.max(...p.map((v, k) => Math.abs(v - P[0][k])))));
        if (F[n] - F[0] <= ftol && size <= xtol) break;
        const cen = new Array<number>(n).fill(0); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) cen[k] += P[i][k] / n;
        const at = (m: number) => cen.map((v, k) => v + m * (P[n][k] - v));
        const xr = at(-a), fr = t.f(xr);
        if (fr < F[0]) { const xe = at(-a * g), fe = t.f(xe); if (fe < fr) { P[n] = xe; F[n] = fe; } else { P[n] = xr; F[n] = fr; } }
        else if (fr < F[n - 1]) { P[n] = xr; F[n] = fr; }
        else {
          const outside = fr < F[n];
          const xc = outside ? at(-a * c) : at(c), fc = t.f(xc);
          if (fc < (outside ? fr : F[n])) { P[n] = xc; F[n] = fc; }
          else for (let i = 1; i <= n; i++) { P[i] = P[i].map((v, k) => P[0][k] + s * (v - P[0][k])); F[i] = t.f(P[i]); }
        }
      }
      // Restart from the best point with a fresh simplex; stop when a restart no longer helps.
      if (prevBest - t.best <= 1e-15 * Math.max(1, Math.abs(t.best)) || restarts >= 200) break;
      prevBest = t.best; restarts++; start = t.bestX.slice();
    }
  } catch (e) { if (e !== STOP) throw e; }
  return { best: t.best, x: t.bestX, evals: t.evals, hitAt: t.hitAt };
}

/** Symmetric eigendecomposition by cyclic Jacobi; vectors are columns. */
export function eigSym(A: number[][]): { values: number[]; vectors: number[][] } {
  const n = A.length, a = A.map(r => r.slice()), V: number[][] = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const tt = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(tt * tt + 1), s = tt * c;
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: V };
}

export function cmaes(f: Fn, x0: number[], opts: OptimOptions & { sigma?: number; seed?: number; lambda?: number; restarts?: number; sample?: (r: Rng) => number[] } = {}): OptimResult & { runs: number } {
  const { sigma = 1, maxEvals = 1e5, target = -Infinity, stopAtTarget = true, seed = 1, lambda: lambda0, restarts: maxRestarts = 9, sample } = opts;
  const n = x0.length, R = rng(seed);
  const t = tracked(f, maxEvals, target, stopAtTarget);
  let runs = 0;
  try {
    for (let run = 0; run <= maxRestarts; run++) {
      runs++;
      const start = run === 0 ? x0.slice() : sample ? sample(R) : x0.map(v => v + sigma * R.normal());
      const lambda = (lambda0 ?? 4 + Math.floor(3 * Math.log(n))) * 2 ** run; // IPOP
      const mu = Math.floor(lambda / 2);
      let w = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1));
      const ws = w.reduce((p, q) => p + q, 0); w = w.map(v => v / ws);
      const mueff = 1 / w.reduce((p, q) => p + q * q, 0);
      const cc = (4 + mueff / n) / (n + 4 + (2 * mueff) / n), cs = (mueff + 2) / (n + mueff + 5);
      const c1 = 2 / ((n + 1.3) ** 2 + mueff), cmu = Math.min(1 - c1, (2 * (mueff - 2 + 1 / mueff)) / ((n + 2) ** 2 + mueff));
      const damps = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs;
      const chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
      let m = start, sg = sigma, pc = new Array<number>(n).fill(0), ps = new Array<number>(n).fill(0);
      const C: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)));
      let B = C.map(r => r.slice()), D = new Array<number>(n).fill(1), invsqrtC = C.map(r => r.slice());
      let lastEig = 0, counted = 0, flatGens = 0;
      for (;;) {
        const pop: { x: number[]; f: number }[] = [];
        for (let k = 0; k < lambda; k++) {
          const z = Array.from({ length: n }, () => R.normal());
          const y = B.map(row => row.reduce((acc, b, j) => acc + b * D[j] * z[j], 0));
          const x = m.map((v, i) => v + sg * y[i]);
          pop.push({ x, f: t.f(x) }); counted++;
        }
        pop.sort((p, q) => p.f - q.f);
        const old = m;
        m = Array.from({ length: n }, (_, i) => pop.slice(0, mu).reduce((acc, p, k) => acc + w[k] * p.x[i], 0));
        const dm = m.map((v, i) => (v - old[i]) / sg);
        const isc = invsqrtC.map(row => row.reduce((acc, v, j) => acc + v * dm[j], 0));
        ps = ps.map((v, i) => (1 - cs) * v + Math.sqrt(cs * (2 - cs) * mueff) * isc[i]);
        const psn = Math.hypot(...ps);
        const hsig = psn / Math.sqrt(1 - (1 - cs) ** ((2 * counted) / lambda)) / chiN < 1.4 + 2 / (n + 1) ? 1 : 0;
        pc = pc.map((v, i) => (1 - cc) * v + hsig * Math.sqrt(cc * (2 - cc) * mueff) * dm[i]);
        const art = pop.slice(0, mu).map(p => p.x.map((v, i) => (v - old[i]) / sg));
        for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
          let rank = 0; for (let k = 0; k < mu; k++) rank += w[k] * art[k][i] * art[k][j];
          const v = (1 - c1 - cmu) * C[i][j] + c1 * (pc[i] * pc[j] + (1 - hsig) * cc * (2 - cc) * C[i][j]) + cmu * rank;
          C[i][j] = v; C[j][i] = v;
        }
        sg *= Math.exp((cs / damps) * (psn / chiN - 1));
        if (counted - lastEig > lambda / (c1 + cmu) / n / 10) {
          lastEig = counted;
          const { values, vectors } = eigSym(C);
          D = values.map(v => Math.sqrt(Math.max(v, 1e-300))); B = vectors;
          invsqrtC = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { let s = 0; for (let k = 0; k < n; k++) s += (B[i][k] * B[j][k]) / D[k]; return s; }));
        }
        flatGens = pop[0].f === pop[Math.min(pop.length - 1, Math.ceil(0.7 * lambda))].f ? flatGens + 1 : 0;
        if (sg * Math.max(...D) < 1e-13 || flatGens > 10 + (30 * n) / lambda || Math.max(...D) / Math.min(...D) > 1e14) break; // restart
      }
    }
  } catch (e) { if (e !== STOP) throw e; }
  return { best: t.best, x: t.bestX, evals: t.evals, hitAt: t.hitAt, runs };
}

/** Minimise f over the unit box [0, 1]^n: a point outside is evaluated at the nearest point inside,
 * plus a quadratic penalty for the distance outside, so f never sees an out-of-range value. CMA-ES
 * first; Nelder-Mead polishes from its best with whatever budget is left (CMA-ES is the more
 * reliable, Nelder-Mead the faster finisher). With `local`, the search starts with Nelder-Mead from
 * x0 and CMA-ES restarts around the best point so far instead of anywhere in the box: for packed
 * layouts almost every point far from the start overlaps something. Returns
 * the clamped best point. */
export function minimizeBox(f: Fn, x0: number[], opts: { maxEvals: number; seed: number; sigma?: number; polish?: number; target?: number; local?: boolean }): OptimResult {
  const clamp = (x: number[]) => x.map(v => Math.min(1, Math.max(0, v)));
  let bestX = clamp(x0), bestF = Infinity;
  const g = (x: number[]) => { const c = clamp(x); let p = 0; for (let i = 0; i < x.length; i++) p += (x[i] - c[i]) ** 2; const v = f(c) + 10 * p; if (v < bestF) { bestF = v; bestX = c; } return v; };
  const target = opts.target ?? -Infinity;
  let used = 0, hitAt: number | null = null;
  const note = (r: OptimResult) => { if (hitAt === null && r.hitAt !== null) hitAt = used + r.hitAt; used += r.evals; };
  if (opts.local) {
    note(nelderMead(g, bestX, { step: 0.03, maxEvals: Math.floor(opts.maxEvals * 0.4), target }));
    if (bestF <= target) return { best: bestF, x: bestX, evals: used, hitAt };
  }
  const polish = Math.floor(opts.maxEvals * (opts.polish ?? 0.25));
  const sigma = opts.sigma ?? 0.25, r0 = R0(opts.seed);
  const around = () => bestX.map(v => v + sigma * r0.normal());
  note(cmaes(g, opts.local ? bestX : clamp(x0), { sigma, maxEvals: Math.max(1, opts.maxEvals - polish - used), seed: opts.seed, target, restarts: 4, sample: opts.local ? around : r => x0.map(() => r()) }));
  if (polish > x0.length + 1 && bestF > target && opts.maxEvals - used > x0.length + 1) note(nelderMead(g, bestX, { step: 0.05, maxEvals: opts.maxEvals - used, target }));
  return { best: bestF, x: bestX, evals: used, hitAt };
}
const R0 = (seed: number) => rng(seed * 2654435761 + 1);

/** Where a rising measure reaches what is wanted, for one that is dear to take (each time a picture is drawn): what was taken before is asked first, and the next
 * place is read off the slope between the two nearest to either side. A handful of pictures in place of twenty. The ends stand for what is out of reach. */
export function crossing(g: (x: number) => number, want: number, lo: number, hi: number, had: [number, number][] = [], close = 0.002, narrow = 0.008): number {
  const at = (x: number): number => { const f = had.find(h => Math.abs(h[0] - x) < 1e-9); if (f) return f[1]; const v = g(x); had.push([x, v]); return v; };
  if (!had.length) at(Math.max(lo, Math.min(hi, 0)));
  const around = (): { a: [number, number] | null; b: [number, number] | null } => { let a: [number, number] | null = null, b: [number, number] | null = null; for (const h of had) { if (h[0] < lo - 1e-9 || h[0] > hi + 1e-9) continue; if (h[1] < want) { if (!a || h[0] > a[0]) a = h; } else if (!b || h[0] < b[0]) b = h; } return { a, b }; };
  let step = 2; for (let k = 0; k < 40; k++) {
    const { a, b } = around(); if (!a) { if (b![0] <= lo + 1e-9) return lo; at(Math.max(lo, b![0] - step)); step *= 1.8; continue; } if (!b) { if (a[0] >= hi - 1e-9) return hi; at(Math.min(hi, a[0] + step)); step *= 1.8; continue; }
    if (b[1] - want < close) return b[0]; if (want - a[1] < close) return a[0]; if (b[0] - a[0] < narrow) return a[0] + ((b[0] - a[0]) * (want - a[1])) / Math.max(1e-9, b[1] - a[1]);
    // Read off the slope, but never so near to an end that nothing is learnt.
    const s = (want - a[1]) / Math.max(1e-9, b[1] - a[1]); at(a[0] + (b[0] - a[0]) * Math.max(0.12, Math.min(0.88, k % 3 === 2 ? 0.5 : s)));
  }
  const { a, b } = around(); return a && b ? (a[0] + b[0]) / 2 : a ? hi : lo;
}
/** Bisection for a value of a monotonic function: finds x in [lo, hi] with g(x) close to want.
 * `rising` says whether g increases with x. */
export function bisect(g: (x: number) => number, want: number, lo: number, hi: number, rising: boolean, steps = 30): number {
  for (let k = 0; k < steps; k++) {
    const mid = (lo + hi) / 2, v = g(mid);
    if ((v < want) === rising) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export const sphere = (x: number[]) => x.reduce((s, v) => s + v * v, 0);
export const rosenbrock = (x: number[]) => { let s = 0; for (let i = 0; i < x.length - 1; i++) s += 100 * (x[i + 1] - x[i] * x[i]) ** 2 + (1 - x[i]) ** 2; return s; };
