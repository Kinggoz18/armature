// A model that was made to be looked at, made fit to be printed: its surfaces are put together into solids, what is open is closed, and all of it becomes one body without anything inside.
// Whatever was only a sheet has no thickness and is left out, which is said.
import type { Arrays } from '../geo/manifold.ts';

/** Triangles whose corners lie in one place share them. */
function welded(P: ArrayLike<number>, I: ArrayLike<number>, grid: number): { P: number[]; T: number[] } {
  const at = new Map<string, number>(), out: number[] = [], map = new Int32Array(P.length / 3); for (let i = 0; i < map.length; i++) { const k = `${Math.round(P[3 * i] / grid)},${Math.round(P[3 * i + 1] / grid)},${Math.round(P[3 * i + 2] / grid)}`; let v = at.get(k); if (v === undefined) { v = out.length / 3; at.set(k, v); out.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } map[i] = v; }
  const T: number[] = [], seen = new Set<string>(); for (let i = 0; i + 2 < I.length; i += 3) { const [a, b, c] = [map[I[i]], map[I[i + 1]], map[I[i + 2]]]; if (a === b || b === c || a === c) continue; /* a sheet that is drawn on both sides is one sheet */ const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); T.push(a, b, c); } return { P: out, T };
}
const volume = (P: ArrayLike<number>, T: ArrayLike<number>): number => { let v = 0; for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [3 * T[i], 3 * T[i + 1], 3 * T[i + 2]]; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } return v / 6; };

/** The closed bodies of a surface, in the unit it is in: each connected piece by itself, its openings closed by a lid, the right way out. `sheets` were left out, `lids` were put on. */
export function bodies(positions: ArrayLike<number>, index: ArrayLike<number>, grid: number): { solids: Arrays[]; sheets: number; lids: number } {
  const { P, T } = welded(positions, index, grid), n = T.length / 3, top = new Int32Array(P.length / 3).map((_, i) => i), find = (k: number): number => { while (top[k] !== k) { top[k] = top[top[k]]; k = top[k]; } return k; }; for (let t = 0; t < n; t++) { const a = find(T[3 * t]); top[find(T[3 * t + 1])] = a; top[find(T[3 * t + 2])] = a; }
  const groups = new Map<number, number[]>(); for (let t = 0; t < n; t++) { const g = find(T[3 * t]), l = groups.get(g); if (l) l.push(t); else groups.set(g, [t]); }
  const solids: Arrays[] = []; let sheets = 0, lids = 0; for (const list of groups.values()) {
    const tri: number[] = list.flatMap(t => [T[3 * t], T[3 * t + 1], T[3 * t + 2]]), own = new Map<number, number>(), pos: number[] = [], idx = tri.map(v => { let k = own.get(v); if (k === undefined) { k = pos.length / 3; own.set(v, k); pos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); } return k; });
    // Its rims: edges that only one triangle has, one after the other until they come round.
    const wide = pos.length / 3 + 1, edges = new Map<number, number>(); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + ((k + 1) % 3)]; edges.set(a * wide + b, (edges.get(a * wide + b) ?? 0) + 1); }
    const next = new Map<number, number[]>(); for (const e of edges.keys()) { const a = Math.floor(e / wide), b = e % wide; if (!edges.has(b * wide + a)) { const l = next.get(b); if (l) l.push(a); else next.set(b, [a]); } }
    for (const from of [...next.keys()]) while (next.get(from)?.length) { const ring = [from]; let at = next.get(from)!.pop()!; while (at !== from && ring.length < 20_000) { ring.push(at); const l = next.get(at); if (!l?.length) { ring.length = 0; break; } at = l.pop()!; } if (ring.length < 3) continue; const c = pos.length / 3, mid = [0, 1, 2].map(i => ring.reduce((s, v) => s + pos[3 * v + i], 0) / ring.length); pos.push(...mid); for (let i = 0; i < ring.length; i++) idx.push(ring[i], ring[(i + 1) % ring.length], c); lids++; }
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); } const across = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), v = volume(pos, idx); lo = []; hi = [];
    if (Math.abs(v) < 1e-5 * across ** 3 || idx.length < 12) { sheets++; continue; } if (v < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; solids.push({ positions: Float32Array.from(pos), index: Uint32Array.from(idx) });
  }
  return { solids, sheets, lids };
}
