// Armour of plates, for whoever wears it. Every plate is laid round the limb or the trunk it covers, as that stands and as thick as it is, a finger's
// breadth off it; each has a rolled edge, and where a joint bends one plate slides under the next. What is under it is mail, worn as other clothes are.
import * as THREE from 'three';
import { add3, cross3, dot3, field, lerp3, mix, smooth, sub3, unit3, type Solid, type Turn, type V3 } from './field.ts';
import { rgb, times, type RGB } from './paint.ts';
import { piece, spine, tube, type Dressed } from './extras.ts';
import { Sewn } from './sew.ts';
import type { Piece, WearSpec } from './clothes.ts';

type Rows = { p: V3; out: V3 }[][];
/** How far the surface of some flesh is from a line, going in from outside. */
const girth = (on: Solid[], at: V3, out: V3, most: number): number => { let r = most; for (let i = 0; i < 16 && r > 0.012; i++) { const p = add3(at, out, r), e = field(on, p[0], p[1], p[2]); if (e < 0.0008) break; r -= Math.max(0.0008, e * 0.92); } return r; };

export function armour(s: WearSpec, d: Dressed, flesh: { trunk: Solid[]; arms: Solid[][]; legs: Solid[][] }): Piece[] {
  const { b, u } = d, H = b.size.height, t0 = b.size.shoulderUp / (0.283 * H), plate = new Sewn(), edge = new Sewn(), W: RGB = [1, 1, 1];
  /** Rows of a plate, drawn even; its free edges are rolled. */
  const beat = (rows: Rows, closed: boolean, o: { smoothed?: number; ends?: [boolean, boolean]; sides?: boolean } = {}): void => {
    const m = rows.length, n = rows[0].length; for (let k = 0; k < (o.smoothed ?? 2); k++) { const old = rows.map(r => r.map(q => q.p)); rows.forEach((r, i) => { r.forEach((q, j) => { const a = closed ? old[i][(j + n - 1) % n] : old[i][Math.max(0, j - 1)], c = closed ? old[i][(j + 1) % n] : old[i][Math.min(n - 1, j + 1)], e = old[Math.max(0, i - 1)][j], f = old[Math.min(m - 1, i + 1)][j]; if (!closed && (j === 0 || j === n - 1)) return; const mean = lerp3(lerp3(a, c, 0.5), i && i < m - 1 ? lerp3(e, f, 0.5) : lerp3(a, c, 0.5), 0.4), in2 = dot3(sub3(mean, old[i][j]), q.out); q.p = add3(lerp3(old[i][j], mean, 0.5), q.out, in2 < 0 ? -in2 * 0.35 : 0); }); }); }
    const i0 = m >> 1, j0 = n >> 1, a = sub3(rows[Math.min(m - 1, i0 + 1)][j0].p, rows[Math.max(0, i0 - 1)][j0].p), c = sub3(rows[i0][Math.min(n - 1, j0 + 1)].p, rows[i0][Math.max(0, j0 - 1)].p), flip = dot3(cross3(a, c), rows[i0][j0].out) < 0; plate.sheet(rows.map(r => r.map(q => q.p)), (i, j) => { const e = Math.min(i, m - 1 - i, closed ? 9 : Math.min(j, n - 1 - j)); return e < 1 ? times(W, 0.8) : W; }, { round: closed, flip });
    const roll = (l: V3[]): void => tube(edge, l, 0.0021 * u, W, 6), ends = o.ends ?? [true, true]; if (ends[0]) roll(closed ? [...rows[0].map(q => q.p), rows[0][0].p] : rows[0].map(q => q.p)); if (ends[1]) roll(closed ? [...rows[m - 1].map(q => q.p), rows[m - 1][0].p] : rows[m - 1].map(q => q.p)); if (!closed && o.sides !== false) for (const j of [0, n - 1]) roll(rows.map(r => r[j].p));
  };
  /** A plate round a bone: from one share of its length to another, all round it or about one side, so far off the flesh. */
  const about = (on: Solid[], A: V3, B: V3, T: Turn, from: number, to: number, off: (t: number, a: number) => number, o: { mid?: number; half?: number; rows?: number; cols?: number; ends?: [boolean, boolean]; sides?: boolean } = {}): void => {
    const closed = o.half === undefined, m = o.rows ?? 7, n = o.cols ?? (closed ? 30 : 20), most = 0.17 * u, rows: Rows = Array.from({ length: m + 1 }, (_, i) => { const t = i / m, at = lerp3(A, B, mix(from, to, t)); return Array.from({ length: closed ? n : n + 1 }, (_2, j) => { const a = closed ? (j / n) * 6.2832 : (o.mid ?? 0) + (j / n - 0.5) * 2 * o.half!, out = unit3(add3([T[0][0] * Math.sin(a), T[0][1] * Math.sin(a), T[0][2] * Math.sin(a)], T[2], Math.cos(a))), r = girth(on, at, out, most); return { p: add3(at, out, r + off(t, a) * u), out }; }); }); beat(rows, closed, { ends: o.ends, sides: o.sides });
  };
  /** A cup over a joint, with a ridge down its middle: round the way it points. */
  const cup = (at: V3, way: V3, along: V3, r: number, deep: number, wide = 1.75): void => { const x = unit3(cross3(along, way)), y = unit3(cross3(way, x)), rows: Rows = []; for (let i = 0; i <= 6; i++) { const f = 0.06 + (i / 6) * wide, row: Rows[0] = []; for (let j = 0; j < 26; j++) { const a = (j / 26) * 6.2832, o = unit3(add3(add3([x[0] * Math.sin(a) * Math.sin(f), x[1] * Math.sin(a) * Math.sin(f), x[2] * Math.sin(a) * Math.sin(f)], y, Math.cos(a) * Math.sin(f)), way, Math.cos(f))), ridge = 0.07 * Math.max(0, 1 - Math.abs(Math.sin(a) * Math.sin(f)) * 5); row.push({ p: add3(at, o, r * (1 + ridge) * mix(1, deep, Math.max(0, Math.cos(f)))), out: o }); } rows.push(row); } beat(rows, true, { smoothed: 0, ends: [false, true] }); };

  /** A place on the trunk alone, arms or no arms: at a height, so far round from the front. */
  const loins = [...flesh.trunk, ...flesh.legs.flat()], round = (h: number, deg: number, gap: number): { at: V3; out: V3 } => { const { at, turn } = spine(b, h), a = (deg * Math.PI) / 180, out = unit3(add3([turn[0][0] * Math.sin(a), turn[0][1] * Math.sin(a), turn[0][2] * Math.sin(a)], turn[2], Math.cos(a))); return { at: add3(at, out, girth(h < 0.075 * H ? loins : flesh.trunk, at, out, 0.3 * u) + gap), out }; };
  /** The same from in front, over the top and behind, so far to the side. */
  const over = (x: number, deg: number, gap: number): { at: V3; out: V3 } => { const { at, turn } = spine(b, 0.2 * H * t0), a = (deg * Math.PI) / 180, c = add3(at, turn[0], x), out = unit3(add3([turn[2][0] * Math.cos(a), turn[2][1] * Math.cos(a), turn[2][2] * Math.cos(a)], turn[1], Math.sin(a))); return { at: add3(c, out, girth(flesh.trunk, c, out, 0.32 * u) + gap), out }; };
  // ----- the trunk: a breastplate that stands out and has a ridge, a backplate, hoops below the waist and a plate over each thigh
  const low = 0.092 * H * t0, high = 0.284 * H * t0; for (const side of [0, 180]) { const front = side === 0, M = 15, N = 30, rows: Rows = Array.from({ length: M + 1 }, (_, i) => { const v = i / M, half = mix(93, front ? 50 : 54, smooth(0.5, 0.86, v) ** 0.9); return Array.from({ length: N + 1 }, (_2, j) => { const w = (j / N) * 2 - 1, top = front ? mix(0.27 * H * t0, high, smooth(0.15, 0.7, Math.abs(w))) : high, h = mix(low, top, v), q = round(h, side + w * half, 0.0145 * u), swell = Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95)) * Math.cos((w * Math.PI) / 2) ** 0.7; return { p: add3(q.at, q.out, (front ? 0.02 * swell + 0.0065 * Math.max(0, 1 - Math.abs(w) * 9) * Math.sin(Math.PI * Math.min(1, v * 1.15)) : 0.006 * swell) * u), out: q.out }; }); }); beat(rows, false, { smoothed: 5 }); }
  for (const q of [1, -1]) { const l = Array.from({ length: 9 }, (_, i) => over(q * 0.068 * H, 38 + i * 13, 0.02 * u)), rows: Rows = [-1, -0.5, 0, 0.5, 1].map(k => l.map((p, i) => { const run = unit3(sub3(l[Math.min(8, i + 1)].at, l[Math.max(0, i - 1)].at)), x = unit3(cross3(run, p.out)); return { p: add3(add3(p.at, x, k * 0.019 * u), p.out, 0.0035 * (1 - k * k) * u), out: p.out }; })); beat(rows, false, { smoothed: 0 }); }
  for (let k = 0; k < 4; k++) { const top = low + (0.008 - 0.0225 * k) * H, rows: Rows = Array.from({ length: 4 }, (_, i) => Array.from({ length: 54 }, (_2, j) => { const q = round(top - (i / 3) * 0.0275 * H, (j / 54) * 360, 0.0155 * u); return { p: add3(q.at, q.out, (0.0045 * (3 - k) * 0.5 + 0.0065 * (i / 3) + 0.004 * k) * u), out: q.out }; })); beat(rows, true, { smoothed: 4, ends: [false, true] }); }
  b.legs.forEach((l, i) => { const q = l.side; about(flesh.legs[i], l.hip, l.knee, l.thigh, 0.1, 0.4, t => 0.03 - 0.004 * t, { mid: q * 0.32, half: 0.95, rows: 6, cols: 14 }); });

  // Round the neck, two plates that open downwards.
  { const N = b.neck, C = b.chest, up = unit3(lerp3(N.turn[1], C.turn[1], 0.55)), T: Turn = [cross3(up, unit3(add3(C.turn[2], up, -dot3(C.turn[2], up)))), up, unit3(add3(C.turn[2], up, -dot3(C.turn[2], up)))], from = add3(N.at, up, -0.028 * H), to = add3(N.at, up, 0.034 * H); about(flesh.trunk, from, to, T, 0, 0.62, t => 0.021 - 0.008 * t, { rows: 4, cols: 40 }); about(flesh.trunk, from, to, T, 0.5, 1, t => 0.0095 + 0.004 * smooth(0.6, 1, t), { rows: 3, cols: 40 }); }

  // ----- arms and legs
  b.arms.forEach((a, i) => {
    const on = flesh.arms[i], out: V3 = [b.chest.turn[0][0] * a.side, b.chest.turn[0][1] * a.side, b.chest.turn[0][2] * a.side], mid = Math.atan2(dot3(out, a.upper[0]), dot3(out, a.upper[2])), outer = (t: number) => 0.0125 + 0.004 * t;
    for (let k = 3; k >= 0; k--) about(on, a.shoulder, a.elbow, a.upper, 0.02 + 0.115 * k, 0.17 + 0.115 * k, t => 0.0225 - 0.0032 * k + 0.006 * t, { mid, half: 2.05 - 0.12 * k, rows: 3, cols: 20, ends: [false, true] });
    { const up = unit3(add3(add3([0, 0, 0], a.upper[1], 1), out, 0.42)), x = unit3(cross3(up, a.upper[2])), z = cross3(x, up), rows: Rows = Array.from({ length: 7 }, (_, j) => { const f = 0.05 + (j / 6) * 1.42; return Array.from({ length: 26 }, (_2, k) => { const w = (k / 26) * 6.2832, o = unit3(add3(add3([x[0] * Math.sin(w) * Math.sin(f), x[1] * Math.sin(w) * Math.sin(f), x[2] * Math.sin(w) * Math.sin(f)], z, Math.cos(w) * Math.sin(f)), up, Math.cos(f))); return { p: add3(a.shoulder, o, Math.max(girth(on, a.shoulder, o, 0.17 * u), 0.04 * u) + 0.0245 * u), out: o }; }); }); beat(rows, true, { smoothed: 3, ends: [false, true] }); }
    about(on, a.shoulder, a.elbow, a.upper, 0.5, 0.86, outer, { rows: 5 }); about(on, a.elbow, a.wrist, a.fore, 0.16, 0.8, t => 0.0125 + 0.003 * Math.sin(Math.PI * t), { rows: 8 });
    const way = unit3(add3([-a.upper[2][0], -a.upper[2][1], -a.upper[2][2]], a.fore[2], -1)), r = Math.max(0.027 * H, girth(on, a.elbow, way, 0.12 * u) + 0.013 * u); cup(a.elbow, way, a.fore[1], r, 1.1, 1.62);
    // The cuff of the gauntlet stands off like a bell.
    about(on, a.elbow, a.wrist, a.fore, 1.02, 0.66, t => 0.0115 + 0.021 * t ** 1.4, { rows: 5 });
  });
  b.legs.forEach((l, i) => {
    const on = flesh.legs[i]; about(on, l.hip, l.knee, l.thigh, 0.34, 0.87, t => 0.0125 + 0.0035 * (1 - t), { rows: 9 }); about(on, l.knee, l.ankle, l.shin, 0.13, 0.97, t => 0.011 + 0.004 * smooth(0.8, 1, t), { rows: 12 });
    const way = unit3(add3(l.thigh[2], l.shin[2], 1)), r = Math.max(0.037 * H, girth(on, l.knee, way, 0.17 * u) + 0.0165 * u); cup(l.knee, way, l.shin[1], r, 1.06, 1.5); about(on, l.hip, l.knee, l.thigh, 0.84, 0.95, () => 0.0175, { mid: 0, half: 1.7, rows: 2, ends: [true, true] }); about(on, l.knee, l.ankle, l.shin, 0.06, 0.17, () => 0.0165, { mid: 0, half: 1.7, rows: 2, ends: [true, true] });
    // A round wing on the outer side of the knee.
    { const o: V3 = [b.pelvis.turn[0][0] * l.side, b.pelvis.turn[0][1] * l.side, b.pelvis.turn[0][2] * l.side], c = add3(l.knee, o, girth(on, l.knee, o, 0.17 * u) + 0.021 * u), x = unit3(cross3(l.shin[1], o)), rows: Rows = [0.03, 0.4, 0.75, 1].map(f => Array.from({ length: 22 }, (_, j) => { const w = (j / 22) * 6.2832, q = 0.03 * H * f * (1 + 0.1 * Math.cos(2 * w)); return { p: add3(add3(add3(c, x, Math.sin(w) * q), l.shin[1], Math.cos(w) * q), o, 0.006 * (1 - f * f) * u), out: o }; })); beat(rows, true, { smoothed: 0, ends: [false, true] }); }
  });
  const c = rgb((s.color ?? s.colour ?? '#aeb2b8') as THREE.ColorRepresentation), t = rgb((s.trim ?? '#c9cdd2') as THREE.ColorRepresentation), steel = (k: RGB, rough: number): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...k), vertexColors: true, metalness: 1, roughness: rough, clearcoat: 0.25, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  return [...piece('armour', plate, steel(c, 0.34)), ...piece('armour-edges', edge, steel(t, 0.27))];
}
