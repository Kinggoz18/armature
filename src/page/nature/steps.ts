// The banks of a terraced land. Each runs along one line of the slope, and is drawn along that line: foot, face, the rim that holds the water, and down again
// behind it. In the squares of the land's own mesh a bank a pace wide had teeth like a saw.
import type { Eye, Ground } from './ground.ts';
import { Heap, clamp, lerp, type V2, type V3 } from './tools.ts';

/** The lines on which a height is a whole number, over a square of the land. */
export function contours(t: (x: number, z: number) => number, x0: number, z0: number, wide: number, cell: number): { level: number; line: V2[] }[] {
  const n = Math.ceil(wide / cell), m = n + 1, v = new Float64Array(m * m), at = new Map<string, V2>(), next = new Map<string, string[]>(), out: { level: number; line: V2[] }[] = []; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) v[j * m + i] = t(x0 + i * cell, z0 + j * cell);
  const on = (i: number, j: number, down: 0 | 1, L: number): string => { const k = `${L}|${down}|${i}|${j}`; if (!at.has(k)) { const a = v[j * m + i], b = down ? v[(j + 1) * m + i] : v[j * m + i + 1], f = (L - a) / (b - a); at.set(k, down ? [x0 + i * cell, z0 + (j + f) * cell] : [x0 + (i + f) * cell, z0 + j * cell]); } return k; }, join = (a: string, b: string): void => { for (const [p, q] of [[a, b], [b, a]]) { const l = next.get(p); if (l) l.push(q); else next.set(p, [q]); } };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = v[j * m + i], b = v[j * m + i + 1], c = v[(j + 1) * m + i + 1], d = v[(j + 1) * m + i], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); for (let L = Math.ceil(lo); L <= hi; L++) { const e: string[] = [], cut = (p: number, q: number): boolean => (p < L) !== (q < L); if (cut(a, b)) e.push(on(i, j, 0, L)); if (cut(b, c)) e.push(on(i + 1, j, 1, L)); if (cut(d, c)) e.push(on(i, j + 1, 0, L)); if (cut(a, d)) e.push(on(i, j, 1, L)); for (let k = 0; k + 1 < e.length; k += 2) join(e[k], e[k + 1]); } }
  const used = new Set<string>(), walk = (from: string): void => { const line: V2[] = []; let k: string | undefined = from; while (k && !used.has(k)) { used.add(k); line.push(at.get(k)!); k = next.get(k)!.find(q => !used.has(q)); } /* a ring is closed */ if (line.length > 3 && next.get(from)!.length > 1) line.push(line[0]); if (line.length > 1) out.push({ level: Number(from.split('|')[0]), line }); };
  for (const [k, l] of next) if (l.length === 1 && !used.has(k)) walk(k); for (const k of next.keys()) if (!used.has(k)) walk(k); return out;
}
/** Where a bank is looked at across: shares of a tread from the line that parts two steps, below 0 on the lower one. */
const ACROSS = [-0.2, -0.165, -0.13, -0.095, -0.055, -0.02, 0.01, 0.035, 0.065, 0.095, 0.125, 0.16];
/** All banks that the picture sees, on the land's true height, close together near the eye. */
export function banks(g: Ground, eye: Eye, t: (x: number, z: number) => number, most = 42_000): Heap {
  const h = new Heap(), wide = 230, cx = eye.at[0] + eye.way[0] * 0.44 * wide, cz = eye.at[2] + eye.way[1] * 0.44 * wide, lines = contours(t, cx - wide / 2, cz - wide / 2, wide, 1.15), e = 0.12, slope = (x: number, z: number): [number, number] => [(t(x + e, z) - t(x - e, z)) / (2 * e), (t(x, z + e) - t(x, z - e)) / (2 * e)], off = (p: V2): number => Math.hypot(p[0] - eye.at[0], p[1] - eye.at[2]), sees = (p: V2): boolean => { const x = p[0] - eye.at[0], z = p[1] - eye.at[2], f = x * eye.way[0] + z * eye.way[1], s = Math.abs(x * eye.way[1] - z * eye.way[0]); return f > -2 && s < Math.max(0, f) * eye.wide * 1.15 + 5; };
  const parts: { level: number; line: V2[] }[] = []; for (const q of lines) { let run: V2[] = []; const end = (): void => { if (run.length > 1) parts.push({ level: q.level, line: run }); run = []; }; for (let i = 0; i < q.line.length; i++) { const p = q.line[i], near = [q.line[i - 1], p, q.line[i + 1]].some(r => r && sees(r)); if (near) run.push(p); else end(); } end(); }
  let need = 0; const each = (d: number): number => clamp(0.012 * d, 0.22, 3); for (const q of parts) for (let i = 1; i < q.line.length; i++) need += (Math.hypot(q.line[i][0] - q.line[i - 1][0], q.line[i][1] - q.line[i - 1][1]) / each(off(q.line[i]))) * 2 * (ACROSS.length - 1); const thin = Math.max(1, need / most), d = e * 0.6;
  for (const q of parts) {
    const pts: V2[] = [q.line[0]]; let left = 0; for (let i = 1; i < q.line.length; i++) { const a = q.line[i - 1], b = q.line[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = left; while (s < long) { const p: V2 = [lerp(a[0], b[0], s / long), lerp(a[1], b[1], s / long)]; if (s > 0 || i > 1) pts.push(p); s += each(off(p)) * thin; } left = s - long; } pts.push(q.line[q.line.length - 1]);
    let was: number[] | null = null; for (const p of pts) {
      // Each is drawn onto the line itself, and across it the way the slope goes there.
      let [x, z] = p; for (let k = 0; k < 2; k++) { const [a, b] = slope(x, z), l = a * a + b * b; if (l < 1e-6) break; const f = (t(x, z) - q.level) / l; if (Math.abs(f) * Math.sqrt(l) > 1.5) break; x -= a * f; z -= b * f; } const [a, b] = slope(x, z), l = Math.hypot(a, b); if (l < 1e-3) { was = null; continue; }
      const w = Math.min(1 / l, 14), nx = a / l, nz = b / l, row = ACROSS.map((s, i) => { const X = x + nx * s * w, Z = z + nz * s * w, y = g.height(X, Z) - (i === 0 || i === ACROSS.length - 1 ? 0.07 : 0), r = (g.height(X + nx * d, Z + nz * d) - g.height(X - nx * d, Z - nz * d)) / (2 * d), k = 1 / Math.hypot(1, r), N: V3 = [-nx * r * k, k, -nz * r * k]; return h.at(X, y, Z, ...N, X, Z, 1, 1, 1); });
      if (was) for (let i = 0; i + 1 < row.length; i++) { const [A, B, C, D] = [was[i], row[i], row[i + 1], was[i + 1]]; /* whichever way the line runs, its upper side is up */ if (h.faces(A, B, C)) { h.tri(A, B, C); h.tri(A, C, D); } else { h.tri(A, C, B); h.tri(A, D, C); } } was = row;
    }
  }
  return h;
}
