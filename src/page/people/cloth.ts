// Cloth that hangs. A garment is cut for somebody who stands straight with the arms away from the sides, a shell a little larger than the
// body; it is then carried along by the bones into the pose, where it is too long inside an elbow and too short outside, and left to fall:
// every thread keeps its length, the body and what is worn under it are in the way, and the rest is gravity. The folds are what is left over.
import { add3, by, clamp, dot3, len3, lerp3, limb, rule, type Radius, skin, unit3, type Skin, type Solid, type Turn, type V3, type Volume } from './field.ts';
import type { Bones, Joint } from './bones.ts';

/** A garment as it is cut: points on the straight-standing body, and where its open edges run. */
export interface Panel { /** Where each point is on the one who stands straight. */ flat: Float32Array; index: Uint32Array; /** 1 at an open edge (a hem, a cuff, a front). */ rim: Uint8Array }

/** The shell over the solids, cut wherever `gone` is above nothing. Points near a cut are drawn onto it, so that a hem is a clean line. */
export function cutFrom(solids: readonly Solid[], gone: (x: number, y: number, z: number) => number, cell: number): Panel {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const s of solids) if (!s.cut) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], s.box[i] - 2 * cell); b[i + 3] = Math.max(b[i + 3], s.box[i + 3] + 2 * cell); }
  const m = skin(solids, rule([b[0], b[3], cell]), rule([b[1], b[4], cell]), rule([b[2], b[5], cell]), { shade: [] }), n = m.pos.length / 3, pos = Array.from(m.pos), g = new Array<number>(n), nor = m.nor; for (let i = 0; i < n; i++) g[i] = gone(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  // Onto the cut, along the surface.
  const e = cell * 0.05; for (let i = 0; i < n; i++) if (Math.abs(g[i]) < cell * 0.42) for (let r = 0; r < 3; r++) { const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], v = gone(x, y, z); let q: V3 = [gone(x + e, y, z) - v, gone(x, y + e, z) - v, gone(x, y, z + e) - v]; const N: V3 = [nor[3 * i], nor[3 * i + 1], nor[3 * i + 2]], k = dot3(q, N); q = [q[0] - N[0] * k, q[1] - N[1] * k, q[2] - N[2] * k]; const l = len3(q); if (l < e * 0.12) break; const s = clamp((v * e) / l, -cell * 0.6, cell * 0.6) / l; pos[3 * i] -= q[0] * s; pos[3 * i + 1] -= q[1] * s; pos[3 * i + 2] -= q[2] * s; g[i] = 0; }
  const index: number[] = [], mids = new Map<number, number>(), mid = (a: number, c: number): number => { const k = a < c ? a * 1048576 + c : c * 1048576 + a, had = mids.get(k); if (had !== undefined) return had; const t = g[a] / (g[a] - g[c]), q = pos.length / 3; pos.push(pos[3 * a] + (pos[3 * c] - pos[3 * a]) * t, pos[3 * a + 1] + (pos[3 * c + 1] - pos[3 * a + 1]) * t, pos[3 * a + 2] + (pos[3 * c + 2] - pos[3 * a + 2]) * t); g.push(0); mids.set(k, q); return q; };
  for (let t = 0; t < m.index.length; t += 3) {
    const v = [m.index[t], m.index[t + 1], m.index[t + 2]], over = v.filter(q => g[q] > 1e-9).length, under = v.filter(q => g[q] < -1e-9).length; if (!under) continue; if (!over) { index.push(v[0], v[1], v[2]); continue; }
    // Cut across: what is left is one triangle or two.
    for (let r = 0; r < 3; r++) { const [a, b2, c] = [v[r], v[(r + 1) % 3], v[(r + 2) % 3]], sa = g[a] > 1e-9 ? 1 : g[a] < -1e-9 ? -1 : 0, sb = g[b2] > 1e-9 ? 1 : g[b2] < -1e-9 ? -1 : 0, sc = g[c] > 1e-9 ? 1 : g[c] < -1e-9 ? -1 : 0; if (sa === -1 && sb === 1 && sc === 1) { index.push(a, mid(a, b2), mid(a, c)); break; } if (sa === 1 && sb === -1 && sc === -1) { const p = mid(a, b2), q = mid(a, c); index.push(p, b2, c, p, c, q); break; } if (sa === 0 && sb === -1 && sc === 1) { index.push(a, b2, mid(b2, c)); break; } if (sa === 0 && sb === 1 && sc === -1) { index.push(a, mid(b2, c), c); break; } }
  }
  // Only what hangs together with the largest piece, and only points that are used.
  const root = new Int32Array(pos.length / 3).map((_, i) => i), find = (a: number): number => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; }; for (let t = 0; t < index.length; t += 3) { const a = find(index[t]), b2 = find(index[t + 1]), c = find(index[t + 2]); root[b2] = a; root[find(c)] = find(a); } const size = new Map<number, number>(); for (let t = 0; t < index.length; t += 3) { const a = find(index[t]); size.set(a, (size.get(a) ?? 0) + 1); } const most = Math.max(0, ...size.values());
  const to = new Int32Array(pos.length / 3).fill(-1), flat: number[] = [], out: number[] = []; for (let t = 0; t < index.length; t += 3) { if (size.get(find(index[t]))! < most * 0.04) continue; for (let q = 0; q < 3; q++) { const v = index[t + q]; if (to[v] < 0) { to[v] = flat.length / 3; flat.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]); } out.push(to[v]); } }
  const idx = Uint32Array.from(out), rim = new Uint8Array(flat.length / 3); for (const [a, b2] of openEdges(idx)) rim[a] = rim[b2] = 1; return { flat: Float32Array.from(flat), index: idx, rim };
}
/** Edges with a triangle on one side only, each in the direction its triangle runs. */
export function openEdges(index: Uint32Array): [number, number][] {
  const seen = new Map<number, [number, number] | null>(); for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const a = index[t + k], b = index[t + (k + 1) % 3], q = a < b ? a * 4194304 + b : b * 4194304 + a; seen.set(q, seen.has(q) ? null : [a, b]); } return [...seen.values()].filter((e): e is [number, number] => !!e);
}
/** The open edges put end to end: closed loops first, the longest first. */
export function rims(index: Uint32Array): number[][] {
  const next = new Map<number, number>(); for (const [a, b] of openEdges(index)) next.set(b, a); const out: number[][] = [], done = new Set<number>(); for (const s of next.keys()) { if (done.has(s)) continue; const loop: number[] = []; let v: number | undefined = s; while (v !== undefined && !done.has(v)) { done.add(v); loop.push(v); v = next.get(v); } if (loop.length > 4) out.push(loop); } return out.sort((a, b) => b.length - a.length);
}

/** The part of a skin where g is below nothing, cut clean along where it is nothing. */
export function clip(m: Skin, g: Float32Array | number[]): Skin {
  const pos: number[] = [], nor: number[] = [], open: number[] = [], index: number[] = [], to = new Int32Array(m.pos.length / 3).fill(-1), cuts = new Map<number, number>();
  const keep = (v: number): number => { if (to[v] < 0) { to[v] = open.length; for (let k = 0; k < 3; k++) { pos.push(m.pos[3 * v + k]); nor.push(m.nor[3 * v + k]); } open.push(m.open[v]); } return to[v]; };
  const cut = (a: number, b: number): number => { const q = a < b ? a * 4194304 + b : b * 4194304 + a, had = cuts.get(q); if (had !== undefined) return had; const t = clamp(g[a] / (g[a] - g[b]), 0.001, 0.999), n: V3 = [0, 0, 0], i = open.length; for (let k = 0; k < 3; k++) { pos.push(m.pos[3 * a + k] + (m.pos[3 * b + k] - m.pos[3 * a + k]) * t); n[k] = m.nor[3 * a + k] + (m.nor[3 * b + k] - m.nor[3 * a + k]) * t; } nor.push(...unit3(n)); open.push(m.open[a] + (m.open[b] - m.open[a]) * t); cuts.set(q, i); return i; };
  for (let t = 0; t < m.index.length; t += 3) { const v = [m.index[t], m.index[t + 1], m.index[t + 2]], n = (g[v[0]] < 0 ? 1 : 0) + (g[v[1]] < 0 ? 1 : 0) + (g[v[2]] < 0 ? 1 : 0); if (!n) continue; if (n === 3) { index.push(keep(v[0]), keep(v[1]), keep(v[2])); continue; } const r = n === 1 ? v.findIndex(q => g[q] < 0) : v.findIndex(q => !(g[q] < 0)), a = v[r], b = v[(r + 1) % 3], c = v[(r + 2) % 3]; if (n === 1) index.push(keep(a), cut(a, b), cut(a, c)); else { const p = cut(a, b), q = cut(a, c); index.push(p, keep(b), keep(c), p, keep(c), q); } }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), open: Float32Array.from(open), index: Uint32Array.from(index) };
}

// ---------- carried by the bones ----------
/** One bone at rest and in the pose, as a turn that can be mixed with others without anything collapsing. */
interface Carry { q: [number, number, number, number]; d: [number, number, number, number] }
const quat = (m: Turn): [number, number, number, number] => { const [X, Y, Z] = m, t = X[0] + Y[1] + Z[2]; let q: [number, number, number, number]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; } else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (X[1] + Y[0]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(X[1] + Y[0]) / s, s / 4, (Y[2] + Z[1]) / s, (Z[0] - X[2]) / s]; } else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Y[2] + Z[1]) / s, s / 4, (X[1] - Y[0]) / s]; } return q; };
const carryOf = (rest: Joint, now: Joint): Carry => { const R = rest.turn, N = now.turn, m = [0, 1, 2].map(i => [0, 1, 2].map(j => N[0][j] * R[0][i] + N[1][j] * R[1][i] + N[2][j] * R[2][i])) as Turn, p = rest.at, t = [0, 1, 2].map(j => now.at[j] - (m[0][j] * p[0] + m[1][j] * p[1] + m[2][j] * p[2])), q = quat(m), [x, y, z, w] = q; return { q, d: [0.5 * (t[0] * w + t[1] * z - t[2] * y), 0.5 * (-t[0] * z + t[1] * w + t[2] * x), 0.5 * (t[0] * y - t[1] * x + t[2] * w), 0.5 * (-t[0] * x - t[1] * y - t[2] * z)] }; };
export type Parts = 'trunk' | 'arms' | 'legs' | 'neck';
/** Each bone with the stretch of the body it carries, as a plain solid. */
function stretches(b: Bones, parts: Parts[]): { j: Joint; s: Solid }[] {
  const s = b.size, H = s.height, t = s.shoulderUp / (0.283 * H), on = (j: Joint, v: V3): V3 => add3(j.at, by(j.turn, v)), out: { j: Joint; s: Solid }[] = [], bar = (p: V3, q: V3, r0: Radius, r1: Radius, up?: V3) => limb([p, q], [r0, r1], { k: 0, ...(up ? { up } : {}) }), F = (j: Joint) => by(j.turn, [0, 0, 1]);
  if (parts.includes('trunk')) out.push({ j: b.pelvis, s: bar(on(b.pelvis, [0, 0.016 * H, 0]), on(b.pelvis, [0, 0.05 * H, 0]), [s.hipW, s.hipD], [s.hipW * 0.94, s.hipD * 0.92], F(b.pelvis)) }, { j: b.waist, s: bar(on(b.waist, [0, 0.01 * H, 0]), on(b.waist, [0, 0.055 * H, 0]), [s.waistW, s.waistD + s.belly * 0.5], [s.waistW * 1.05, s.waistD * 1.05], F(b.waist)) }, { j: b.chest, s: bar(on(b.chest, [0, 0.01 * H, 0]), on(b.chest, [0, s.neckUp - 0.17 * H * t - 0.05 * H, -0.02 * H]), [s.chestW, s.chestD], [s.chestW * 0.82, s.chestD * 0.75], F(b.chest)) });
  if (parts.includes('trunk')) for (const a of b.arms) out.push({ j: b.chest, s: bar(on(b.chest, [a.side * 0.03 * H, s.shoulderUp - 0.17 * H * t, -0.014 * H]), lerp3(on(b.chest, [a.side * 0.03 * H, s.shoulderUp - 0.17 * H * t, -0.014 * H]), a.shoulder, 0.72), 0.03 * H, 0.024 * H) });
  if (parts.includes('neck')) out.push({ j: b.neck, s: bar(b.neck.at, b.head.at, s.neckW, s.neckW) });
  if (parts.includes('arms')) for (const a of b.arms) out.push({ j: { at: a.shoulder, turn: a.upper }, s: bar(lerp3(a.shoulder, a.elbow, 0.1), lerp3(a.shoulder, a.elbow, 0.93), s.rArm, s.rElbow) }, { j: { at: a.elbow, turn: a.fore }, s: bar(lerp3(a.elbow, a.wrist, 0.08), lerp3(a.elbow, a.wrist, 1.4), s.rFore, s.rWrist) });
  if (parts.includes('legs')) for (const l of b.legs) out.push({ j: { at: l.hip, turn: l.thigh }, s: bar(lerp3(l.hip, l.knee, 0.14), lerp3(l.hip, l.knee, 0.95), s.rThigh, s.rKnee) }, { j: { at: l.knee, turn: l.shin }, s: bar(lerp3(l.knee, l.ankle, 0.05), lerp3(l.knee, l.ankle, 1.2), s.rCalf, s.rAnkle) });
  return out;
}
/** Takes a point of the body as it is in one pose to where it is in another, moved by the bones whose flesh it is nearest to. `loose` is how
 * much of the legs' movement what hangs from the hips takes (a skirt); `soft` over how many metres one bone gives way to the next. `flesh`
 * gives the real solids of trunk, arms and legs in the first pose, for a point that lies on the skin itself. */
export function carrier(from: Bones, to: Bones, parts: Parts[], loose = 1, soft = 0.016, flesh?: { trunk: Solid[]; arms: Solid[][]; legs: Solid[][] }): (x: number, y: number, z: number) => V3 {
  const A = stretches(from, parts), B = stretches(to, parts), all = A.map((s, i) => ({ s: s.s, ...carryOf(s.j, B[i].j) })), n = all.length, legFrom = n - (parts.includes('legs') ? 4 : 0), q0 = all[0].q, D = new Float64Array(n), inv = 1 / soft; for (const c of all) if (c.q[0] * q0[0] + c.q[1] * q0[1] + c.q[2] * q0[2] + c.q[3] * q0[3] < 0) { c.q = c.q.map(v => -v) as Carry['q']; c.d = c.d.map(v => -v) as Carry['d']; }
  // On the skin itself: first whose flesh it is, then which bone of that.
  const groups = flesh ? [flesh.trunk, ...flesh.arms, ...flesh.legs] : [], armFrom = legFrom - (parts.includes('arms') ? 4 : 0), G = new Float64Array(groups.length), groupOf = (i: number): number => (i < armFrom ? 0 : i < legFrom ? 1 + ((i - armFrom) >> 1) : 3 + ((i - legFrom) >> 1));
  return (x, y, z) => {
    let low = 1e9; for (let i = 0; i < n; i++) D[i] = all[i].s.d(x, y, z); if (flesh) { let g0 = 1e9; for (let k = 0; k < groups.length; k++) { let d = 1e9; for (const q of groups[k]) d = Math.min(d, q.d(x, y, z)); G[k] = d; if (d < g0) g0 = d; } const near: number[] = groups.map(() => 1e9); for (let i = 0; i < n; i++) { const k = groupOf(i); if (D[i] < near[k]) near[k] = D[i]; } for (let i = 0; i < n; i++) { const k = groupOf(i); D[i] = (G[k] - g0) * 2 + (D[i] - near[k]) * 0.5; } } for (let i = 0; i < n; i++) if (D[i] < low) low = D[i]; let a = 0, b = 0, c = 0, w = 0, e = 0, f = 0, g = 0, h = 0;
    for (let i = 0; i < n; i++) { const u = (D[i] - low) * inv; if (u > 7) continue; const k = Math.exp(-u) * (i >= legFrom ? loose : 1), q = all[i].q, d = all[i].d; a += k * q[0]; b += k * q[1]; c += k * q[2]; w += k * q[3]; e += k * d[0]; f += k * d[1]; g += k * d[2]; h += k * d[3]; }
    const l = 1 / (Math.sqrt(a * a + b * b + c * c + w * w) || 1); a *= l; b *= l; c *= l; w *= l; e *= l; f *= l; g *= l; h *= l; const tx = 2 * (-h * a + e * w - f * c + g * b), ty = 2 * (-h * b + e * c + f * w - g * a), tz = 2 * (-h * c - e * b + f * a + g * w), cx = b * z - c * y, cy = c * x - a * z, cz = a * y - b * x; return [x + 2 * (w * cx + b * cz - c * cy) + tx, y + 2 * (w * cy + c * cx - a * cz) + ty, z + 2 * (w * cz + a * cy - b * cx) + tz];
  };
}

// ---------- left to fall ----------
export interface Drape { /** How stiff the cloth is against bending, 0 (silk) to 1 (thick leather). */ stiff: number; /** Off the body, in metres: half the cloth and what is under it. */ gap: number; steps?: number; /** Metres a step's gravity moves it; a tenth of a millimetre or two. */ weight?: number; /** Points that stay where the bones carried them, 0 to 1. */ hold?: Float32Array; /** How much longer than cut a thread may be and not pull: rest lengths grow by this along each edge. */ ease?: (a: number, b: number) => number; friction?: number; /** Drawn close to the body, 0 to 1: a waistband, a cuff, a rib. */ cling?: Float32Array; /** The body with its arms, and which points mind them (a sleeve does, the front of a coat does not). */ arms?: Volume; armed?: Uint8Array; /** Rubbing of the cloth on itself is looked for within this distance. */ self?: number }
/** The cloth at rest in the pose: threads keep the lengths they were cut to, the body keeps them out. */
export function drape(p: Panel, start: Float32Array, body: Volume, o: Drape): Float32Array {
  const n = p.flat.length / 3, F = p.flat, X = Float64Array.from(start), P = Float64Array.from(start), steps = o.steps ?? 70, w = new Float64Array(n).fill(1), hold = o.hold; if (hold) for (let i = 0; i < n; i++) w[i] = 1 - hold[i];
  // Threads: every edge; and across every edge the two points beyond it, which is what bends.
  const near = new Map<number, number>(), E: number[] = [], B: number[] = [], key = (a: number, b: number) => (a < b ? a * 4194304 + b : b * 4194304 + a), far = (a: number, b: number) => Math.sqrt((F[3 * a] - F[3 * b]) ** 2 + (F[3 * a + 1] - F[3 * b + 1]) ** 2 + (F[3 * a + 2] - F[3 * b + 2]) ** 2) * (o.ease ? o.ease(a, b) : 1);
  for (let t = 0; t < p.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = p.index[t + k], b = p.index[t + (k + 1) % 3], c = p.index[t + (k + 2) % 3], q = key(a, b), had = near.get(q); if (had === undefined) { near.set(q, c); E.push(a, b); } else B.push(had, c); }
  const m = E.length / 2, mb = B.length / 2, L = new Float64Array(m), Lb = new Float64Array(mb); let mean = 0; for (let i = 0; i < m; i++) mean += L[i] = far(E[2 * i], E[2 * i + 1]); mean /= m; for (let i = 0; i < mb; i++) Lb[i] = far(B[2 * i], B[2 * i + 1]); const e = Int32Array.from(E), b = Int32Array.from(B);
  const g = o.weight ?? 0.00035, bend = 0.012 + 0.5 * o.stiff ** 1.5, rub = o.friction ?? 0.35, D1 = body.D, D2 = o.arms?.D ?? D1, armed = o.armed, cling = o.cling, [nx, ny, nz] = body.n, [ox, oy, oz] = body.o, inv = 1 / body.cell, SZ = nx * ny, gap = o.gap, G = new Float64Array(3);
  /** Keeps a point outside the body; says how deep it was. */
  const out = (i: number): number => {
    const x = X[3 * i], y = X[3 * i + 1], z = X[3 * i + 2], u = (x - ox) * inv, v = (y - oy) * inv, q = (z - oz) * inv, a = Math.floor(u), c = Math.floor(v), k = Math.floor(q); if (a < 0 || c < 0 || k < 0 || a >= nx - 1 || c >= ny - 1 || k >= nz - 1) return 0; const D = armed && armed[i] ? D2 : D1, f = u - a, h = v - c, r = q - k, s = a + nx * c + SZ * k, d000 = D[s], d100 = D[s + 1], d010 = D[s + nx], d110 = D[s + nx + 1], d001 = D[s + SZ], d101 = D[s + SZ + 1], d011 = D[s + SZ + nx], d111 = D[s + SZ + nx + 1];
    const a0 = d000 + (d100 - d000) * f, a1 = d010 + (d110 - d010) * f, a2 = d001 + (d101 - d001) * f, a3 = d011 + (d111 - d011) * f, b0 = a0 + (a1 - a0) * h, b1 = a2 + (a3 - a2) * h, d = b0 + (b1 - b0) * r, pull = cling ? cling[i] : 0; if (d >= gap && !(pull && d > gap + 0.0008 && d < body.band * 0.98)) return 0;
    G[0] = ((d100 - d000) * (1 - h) + (d110 - d010) * h) * (1 - r) + ((d101 - d001) * (1 - h) + (d111 - d011) * h) * r; G[1] = (a1 - a0) * (1 - r) + (a3 - a2) * r; G[2] = b1 - b0; const l = Math.sqrt(G[0] ** 2 + G[1] ** 2 + G[2] ** 2); if (l < 1e-9) return 0; const push = (d < gap ? Math.min(gap - d, body.cell * 2) : (gap - d) * 0.35 * pull) / l; X[3 * i] = x + G[0] * push; X[3 * i + 1] = y + G[1] * push; X[3 * i + 2] = z + G[2] * push; return gap - d;
  };
  // Out of the body first, wherever the bones have carried a point into it.
  for (let r = 0; r < 14; r++) { let left = 0; for (let i = 0; i < n; i++) if (out(i) > 0.001) left++; if (!left) break; } P.set(X);
  // A thread is not quite straight before it hangs: without this a sleeve that is too long stays a smooth tube.
  let s0 = 7; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647 - 0.5; for (let i = 0; i < n; i++) if (w[i]) for (let k = 0; k < 3; k++) X[3 * i + k] = P[3 * i + k] += rnd() * mean * 0.16;
  for (let t = 0; t < steps; t++) {
    const drag = t < steps * 0.75 ? 0.94 : 0.8; for (let i = 0; i < n; i++) { if (!w[i]) continue; for (let k = 0; k < 3; k++) { const q = 3 * i + k, v = clamp((X[q] - P[q]) * drag, -mean * 0.5, mean * 0.5); P[q] = X[q]; X[q] += v; } X[3 * i + 1] -= g * w[i]; }
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < m; i++) { const a = 3 * e[2 * i], c = 3 * e[2 * i + 1], dx = X[c] - X[a], dy = X[c + 1] - X[a + 1], dz = X[c + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, wa = w[e[2 * i]], wc = w[e[2 * i + 1]], ws = wa + wc; if (!ws) continue; const k = ((l - L[i]) / l / ws) * (l > L[i] ? 0.95 : 0.7); X[a] += dx * k * wa; X[a + 1] += dy * k * wa; X[a + 2] += dz * k * wa; X[c] -= dx * k * wc; X[c + 1] -= dy * k * wc; X[c + 2] -= dz * k * wc; }
      if (!(it & 1)) for (let i = 0; i < mb; i++) { const a = 3 * b[2 * i], c = 3 * b[2 * i + 1], dx = X[c] - X[a], dy = X[c + 1] - X[a + 1], dz = X[c + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, wa = w[b[2 * i]], wc = w[b[2 * i + 1]], ws = wa + wc; if (!ws) continue; const k = ((l - Lb[i]) / l / ws) * bend; X[a] += dx * k * wa; X[a + 1] += dy * k * wa; X[a + 2] += dz * k * wa; X[c] -= dx * k * wc; X[c + 1] -= dy * k * wc; X[c + 2] -= dz * k * wc; }
      for (let i = 0; i < n; i++) if (w[i] && out(i) > 0) for (let k = 0; k < 3; k++) { const q = 3 * i + k; P[q] += (X[q] - P[q]) * rub; }
    }
    if (o.self && t % 6 === 5) apart(X, w, n, p, o.self);
  }
  for (let i = 0; i < n; i++) if (w[i]) out(i); return Float32Array.from(X);
}
/** Two places of a cloth that are not neighbours do not go through each other. */
function apart(X: Float64Array, w: Float64Array, n: number, p: Panel, r: number): void {
  const inv = 1 / r, cells = new Map<number, number[]>(), id = (a: number, b: number, c: number) => (a + 512) + 1024 * ((b + 512) + 1024 * (c + 512)); for (let i = 0; i < n; i++) { const k = id(Math.floor(X[3 * i] * inv), Math.floor(X[3 * i + 1] * inv), Math.floor(X[3 * i + 2] * inv)), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  const F = p.flat, r2 = r * r, safe = 6.5 * r2; for (let i = 0; i < n; i++) { const x = X[3 * i], y = X[3 * i + 1], z = X[3 * i + 2], a = Math.floor(x * inv), b = Math.floor(y * inv), c = Math.floor(z * inv); for (let da = -1; da < 2; da++) for (let db = -1; db < 2; db++) for (let dc = -1; dc < 2; dc++) { const l = cells.get(id(a + da, b + db, c + dc)); if (l) for (const j of l) { if (j <= i) continue; const dx = X[3 * j] - x, dy = X[3 * j + 1] - y, dz = X[3 * j + 2] - z, q = dx * dx + dy * dy + dz * dz; if (q >= r2 || q < 1e-12) continue; if ((F[3 * i] - F[3 * j]) ** 2 + (F[3 * i + 1] - F[3 * j + 1]) ** 2 + (F[3 * i + 2] - F[3 * j + 2]) ** 2 < safe) continue; const ws = w[i] + w[j]; if (!ws) continue; const d = Math.sqrt(q), k = ((r - d) / d / ws) * 0.5; X[3 * i] -= dx * k * w[i]; X[3 * i + 1] -= dy * k * w[i]; X[3 * i + 2] -= dz * k * w[i]; X[3 * j] += dx * k * w[j]; X[3 * j + 1] += dy * k * w[j]; X[3 * j + 2] += dz * k * w[j]; } } }
}
/** Whether a cloth lies in front of a place of the skin: something is only left out from under it where it really is. */
export function inFront(pos: Float32Array, cell = 0.02): (p: Float32Array, n: Float32Array, i: number) => boolean {
  const seen = new Set<number>(), inv = 1 / cell, id = (x: number, y: number, z: number) => Math.floor(x * inv) + 1024 + 2048 * (Math.floor(y * inv) + 1024 + 2048 * (Math.floor(z * inv) + 1024)); for (let i = 0; i < pos.length; i += 3) seen.add(id(pos[i], pos[i + 1], pos[i + 2]));
  return (p, n, i) => { for (const t of [0.12, 0.6, 1.2, 1.9, 2.7, 3.6]) if (seen.has(id(p[3 * i] + n[3 * i] * t * cell, p[3 * i + 1] + n[3 * i + 1] * t * cell, p[3 * i + 2] + n[3 * i + 2] * t * cell))) return true; return false; };
}
/** The way out of a cloth at each of its points. */
export function outOf(pos: Float32Array, index: Uint32Array): Float32Array {
  const N = new Float32Array(pos.length); for (let t = 0; t < index.length; t += 3) { const a = 3 * index[t], b = 3 * index[t + 1], c = 3 * index[t + 2], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.sqrt(N[i] ** 2 + N[i + 1] ** 2 + N[i + 2] ** 2) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}
