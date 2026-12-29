// A head: a skull that runs through measured landmarks, and on it everything a face is known by, each in its place and each to be changed
// by a word or a number: brow, sockets, lids that lie on the eye, nose with its wings and openings, lips on the arch of the teeth, jaw, ears,
// and what age and feeling do to them. Everything here is in millimetres of a head 232 high, the pupils at y = 0, the ear holes at z = 0,
// the nose towards +z, the person's left at +x; the head's own size comes at the end.
import { around, ball, by, Volume, joined, rule, skin, clamp, field, hump, limb, mix, slope, smooth, turned, unit3, add3, type Skin, type Solid, type Turn, type V3 } from './field.ts';

export interface Face {
  width: number; length: number; jaw: number; chin: number; cheekbones: number; cheeks: number;
  nose: { length: number; width: number; bridge: number; tip: number; bump: number; size: number };
  lips: number; mouth: number; brow: number;
  eyes: { size: number; color: string; tilt: number; open: number; fold: number; apart: number; deep: number };
  ears: number; earsOut: number; /** How far the ears run out into a point: 0 round, 1 an elf's. */ earTip?: number; /** One eye in the middle, two, or a third above them. */ count?: 1 | 2 | 3; /** Eye teeth that are long and sharp. */ fangs?: boolean; /** A front tooth is not there. */ gap?: boolean; /** The tongue is put out. */ tongue?: boolean; age: number; woman: number; child: number; fat: number;
  /** What the face is doing, each 0 to 1. */
  smile: number; gape: number; teeth: number; frown: number; press: number; squint: number; lift: number; sad: number; asym: number;
}
export const HEAD = 232;
/** Where the head's joint is in these millimetres. */
export const JOINT: V3 = [0, -25, -8];

/** A closed form that is one distance from its middle in every direction, given at landmarks and smooth between them. */
export function starry(marks: V3[], c: V3, k: number): Solid {
  const all = marks.flatMap(p => (Math.abs(p[0]) < 0.5 ? [p] : [p, [-p[0], p[1], p[2]] as V3])), dir = all.map(p => unit3([p[0] - c[0], p[1] - c[1], p[2] - c[2]])), R = all.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])), n = all.length, m = n + 4, A = Array.from({ length: m }, () => new Float64Array(m + 1)), ker = (a: V3, b: V3) => { const q = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; return q * Math.sqrt(q); };
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] = ker(dir[i], dir[j]); A[i][i] += 1e-4; const p = [1, ...dir[i]]; for (let q = 0; q < 4; q++) A[i][n + q] = A[n + q][i] = p[q]; A[i][m] = R[i]; }
  for (let i = 0; i < m; i++) { let b = i; for (let j = i + 1; j < m; j++) if (Math.abs(A[j][i]) > Math.abs(A[b][i])) b = j; [A[i], A[b]] = [A[b], A[i]]; const v = A[i][i] || 1e-12; for (let j = i + 1; j < m; j++) { const f = A[j][i] / v; if (f) for (let q = i; q <= m; q++) A[j][q] -= f * A[i][q]; } }
  const w = new Float64Array(m); for (let i = m - 1; i >= 0; i--) { let s = A[i][m]; for (let j = i + 1; j < m; j++) s -= A[i][j] * w[j]; w[i] = s / (A[i][i] || 1e-12); }
  // Read once into a table over the half sphere (left and right are the same), from which it is then taken smoothly.
  const NT = 80, NF = 80, T = new Float64Array((NT + 3) * (NF + 3)), G = new Float64Array((NT + 3) * (NF + 3)), id = (i: number, j: number) => i + 1 + (NT + 3) * (j + 1);
  const read = (i: number, j: number) => { const th = (Math.PI * i) / NT, ph = (Math.PI * j) / NF, d: V3 = [Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)]; let s = w[n] + w[n + 1] * d[0] + w[n + 2] * d[1] + w[n + 3] * d[2]; for (let q = 0; q < n; q++) s += w[q] * ker(d, dir[q]); return s; };
  for (let j = 0; j <= NF; j++) for (let i = 0; i <= NT; i++) T[id(i, j)] = read(i, j);
  const mirror = (A2: Float64Array) => { for (let j = 0; j <= NF; j++) { A2[id(-1, j)] = A2[id(1, j)]; A2[id(NT + 1, j)] = A2[id(NT - 1, j)]; } for (let i = -1; i <= NT + 1; i++) { const o = clamp(NT - i, -1, NT + 1); A2[id(i, -1)] = A2[id(o, 1)]; A2[id(i, NF + 1)] = A2[id(o, NF - 1)]; } }; mirror(T);
  for (let j = 0; j <= NF; j++) for (let i = 0; i <= NT; i++) { const s = Math.max(0.12, Math.sin((Math.PI * j) / NF)), a = ((T[id(i + 1, j)] - T[id(i - 1, j)]) * NT) / (2 * Math.PI * s), b = ((T[id(i, j + 1)] - T[id(i, j - 1)]) * NF) / (2 * Math.PI), r = T[id(i, j)]; G[id(i, j)] = 1 / Math.sqrt(1 + (a * a + b * b) / (r * r)); } mirror(G);
  const most = Math.max(...R) * 1.03, KT = NT / Math.PI, KF = NF / Math.PI;
  return { k, box: [Math.min(...all.map(p => p[0])) - 3, Math.min(...all.map(p => p[1])) - 3, Math.min(...all.map(p => p[2])) - 3, Math.max(...all.map(p => p[0])) + 3, Math.max(...all.map(p => p[1])) + 3, Math.max(...all.map(p => p[2])) + 3], d(x, y, z) {
    const px = x - c[0], py = y - c[1], pz = z - c[2], r = Math.sqrt(px * px + py * py + pz * pz); if (r < 1) return -most * 0.5; const u = Math.atan2(Math.abs(px), pz) * KT, v = Math.acos(py / r) * KF, i = Math.min(NT, Math.round(u)), j = Math.min(NF, Math.round(v)), f = u - i, g = v - j, a0 = 0.5 * (0.5 - f) ** 2, a1 = 0.75 - f * f, a2 = 0.5 * (0.5 + f) ** 2, b0 = 0.5 * (0.5 - g) ** 2, b1 = 0.75 - g * g, b2 = 0.5 * (0.5 + g) ** 2, q = i + (NT + 3) * j, S = NT + 3;
    const R1 = b0 * (a0 * T[q] + a1 * T[q + 1] + a2 * T[q + 2]) + b1 * (a0 * T[q + S] + a1 * T[q + S + 1] + a2 * T[q + S + 2]) + b2 * (a0 * T[q + 2 * S] + a1 * T[q + 2 * S + 1] + a2 * T[q + 2 * S + 2]), G1 = b0 * (a0 * G[q] + a1 * G[q + 1] + a2 * G[q + 2]) + b1 * (a0 * G[q + S] + a1 * G[q + S + 1] + a2 * G[q + S + 2]) + b2 * (a0 * G[q + 2 * S] + a1 * G[q + 2 * S + 1] + a2 * G[q + 2 * S + 2]); return (r - R1) * G1;
  } };
}

/** One eye: where it is, how big, and the curves its lids make when it is open. */
export interface Eye { side: 1 | -1; at: V3; r: number; /** Height of the upper and lower lid's edge at a place across, measured in the eye's own tilted frame. */ upper(x: number): number; lower(x: number): number; half: number; tilt: number; mid: number; gaze: V3 }
/** Everything measured on a face that hair, teeth, lashes and hats have to know. */
export interface Features { solids: Solid[]; /** Right and left, and a third in the brow; of one who has a single eye it is both. */ eyes: [Eye, Eye, ...Eye[]]; face: Face; X: Float64Array; mouth: { half: number; y: number; z: number; open: number; line(x: number): V3; low(x: number): number; /** Where the red of the lower lip ends. */ end(x: number): number }; lips: { upper: Solid; lower: Solid }; jaw(p: V3): V3; warp(p: V3): V3; tip: V3; earAt: V3; browLine(t: number, side: number): V3; paintAt: { [k: string]: V3 } }

/** Landmarks of a grown man's head with nothing on it yet: rows from the crown to under the chin, each from the middle of the front to the middle of the back. */
const ROWS: V3[][] = [
  [[0, 115, -8]],
  [[0, 108, 37], [18, 107, 33], [31, 105.5, 14], [38, 104.5, -12], [33, 104, -39], [0, 104, -61]],
  [[0, 91, 69], [28, 91, 60.5], [42, 90, 45], [52, 89, 22], [58, 87.5, -8], [54, 87, -43], [33, 87, -73], [0, 87, -85]],
  [[0, 69, 85.5], [16, 69, 84], [31, 69, 77.5], [46, 68, 61], [58.5, 67, 34], [67.5, 65, -5], [66, 65, -44], [42, 65, -82], [0, 65, -95]],
  [[0, 46, 93], [16, 46, 91.7], [33, 46, 84.5], [48, 45, 67.5], [60.5, 44, 41], [72.5, 42, -3], [73, 42, -44], [48, 42, -86], [0, 42, -100]],
  [[0, 25, 95], [14, 26, 94], [31, 27, 89.5], [47, 23, 77], [59, 20, 51], [73, 18, 3], [75, 18, -40], [50, 18, -86], [0, 18, -101]],
  [[0, 6, 86], [14, 6, 79], [31, 5, 76.5], [47, 3, 70.5], [60, 3, 48], [70.5, 2, 8], [72.5, 2, -36], [49, -4, -82], [0, -4, -97]],
  [[0, -14, 87], [14, -14, 84], [31, -15, 82], [47, -14, 75], [60.5, -12, 54], [68.5, -10, 18], [68, -18, -30], [46, -24, -73], [0, -26, -87]],
  [[0, -36, 91], [15, -36, 89], [31, -36, 83.5], [45, -35, 72.5], [56, -33, 51], [62.5, -31, 16], [62, -36, -24], [41, -44, -63], [0, -46, -74]],
  [[0, -55, 96], [14, -55, 93.5], [28, -55, 85], [42, -54, 69.5], [50.5, -52, 46], [56, -50, 12], [56, -54, -18], [36, -60, -49], [0, -62, -60]],
  [[0, -72, 93], [13, -72, 90.5], [26, -72, 82], [39, -71, 66], [46, -69, 42], [50.5, -66, 10], [47.5, -66, -16], [31, -70, -39], [0, -72, -48]],
  [[0, -88, 88], [12, -89, 86], [24, -90, 78], [36, -88, 61.5], [41, -84, 38], [45.5, -79, 8], [40, -78, -14], [26, -80, -31], [0, -80, -38]],
  [[0, -104, 90.5], [10, -105, 88], [20.5, -105, 77.5], [31, -101, 60], [39, -95, 36], [42, -88, 10], [33, -86, -8], [18, -86, -21], [0, -86, -27]],
  [[0, -116.5, 79], [9, -116.5, 77], [17, -114, 68], [23, -110, 53], [26, -104, 34], [24, -98, 12], [17, -94, -4], [0, -92, -16]],
  [[0, -108, 46], [0, -101, 22]],
];
/** How far a point is from a closed outline, below nothing inside it. */
function outline(pts: [number, number][]): (x: number, y: number) => number {
  const n = pts.length, A = Float64Array.from(pts.flat()); return (x, y) => { let d = 1e12, inside = false; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = A[2 * j], ay = A[2 * j + 1], ux = A[2 * i] - ax, uy = A[2 * i + 1] - ay, px = x - ax, py = y - ay, L = ux * ux + uy * uy; let h = L > 0 ? (px * ux + py * uy) / L : 0; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = px - ux * h, dy = py - uy * h, q = dx * dx + dy * dy; if (q < d) d = q; if (A[2 * i + 1] > y !== ay > y && x < (ux * (y - ay)) / uy + ax) inside = !inside; } return inside ? -Math.sqrt(d) : Math.sqrt(d); };
}

export function faceOf(f: Face): Features {
  const w = f.woman, c = f.child, old = smooth(38, 82, f.age), worn = smooth(26, 74, f.age), thin = clamp(1 - f.fat / 0.3, 0, 1), full = clamp((f.fat - 0.3) / 0.7, 0, 1), s: Solid[] = [];
  // The lower jaw swings about a point before the ears when the mouth opens.
  const drop = f.gape * 7.5, jaw = (p: V3): V3 => { if (!drop) return p; const a = (drop * Math.PI) / 180, y = p[1] + 8, z = p[2] - 6; return [p[0], -8 + y * Math.cos(a) - z * Math.sin(a), 6 + y * Math.sin(a) + z * Math.cos(a)]; };
  const wide = f.width * mix(1, 1.085, c), long = f.length * mix(1, 0.765, c) * mix(1, 0.945, w * (1 - c)), up = mix(1, 1.05, c), brief = mix(mix(0.955, 0.9, w), 0.98, c), under0 = (y: number) => (y < -44 ? -44 + (y + 44) * brief : y), down = (y: number) => 6 + (under0(y) - 6) * long;
  /** From the average grown man's head to this one's: broader, longer, a heavier jaw, a child's small face under a large brow. */
  const shape = (p: V3): V3 => {
    let [x, y, z] = p; const low = smooth(12, -20, y), face = smooth(70, 20, y); x *= mix(1 + (wide - 1) * 0.35, wide, face);
    const gon = hump(y + 78, 34) * smooth(56, 26, z) * smooth(-40, -4, z), taper = smooth(-36, -98, y) * smooth(2, 46, z); x *= 1 + (f.jaw * mix(1, 0.8, w * (1 - c)) * mix(1, 0.84, c) - 1) * gon + 0.08 * full * gon; x *= 1 - (0.03 + 0.245 * w * (1 - c) + 0.12 * c) * taper;
    z += low * (f.chin - 1) * 13 * hump(y + 106, 20) * smooth(20, 70, z) - w * 1.5 * hump(y + 104, 22) * smooth(20, 70, z); if (w > 0) z += w * (-2.6 * hump(y - 24, 15) * smooth(40, 80, z) + 2 * hump(y - 58, 26) * smooth(20, 70, z)); if (c > 0) { z += c * (-3.4 * hump(y - 24, 16) + 5 * hump(y - 54, 28)) * smooth(20, 70, z); z -= c * 13 * smooth(4, -84, y) * smooth(10, 70, z); }
    // Flesh on the cheeks, or none; hollow temples and cheeks with age.
    const cheek = hump(y + 46, 27) * hump(z - 56, 32), young = Math.max(1.35 * c, 0.95 * w * (1 - old)); x += cheek * (4.2 * full + 6 * (f.cheeks - 1) + 5 * young - 2.2 * thin * (1 - 0.4 * w) - 2.3 * old * (1 - 0.7 * w)); z += cheek * (2.4 * full + 4.4 * (f.cheeks - 1) + 4 * young - 1.4 * thin * (1 - 0.4 * w) - 1.6 * old * (1 - 0.7 * w)); /* A child's cheek is the widest of the face and runs down round to the chin. */ x += (6.8 * c + 1.8 * w * (1 - old) * (1 - c)) * hump(y + 50, 30) * hump(z - 34, 36); /* The young are full between the mouth and the corner of the jaw: a hollow there is a face of forty. */ x += (1 - smooth(18, 44, f.age)) * (2.6 + 1.6 * w * (1 - c)) * (1 - 0.6 * thin * (1 - w)) * hump(y + 76, 24) * hump(z - 40, 30); const temple = hump(y - 22, 20) * hump(z - 45, 20); x -= temple * (1.6 * thin + 2.6 * old);
    y = y < 6 ? down(y) : y * up; return [x, y, z];
  };
  const lowRow = (i: number) => i >= 10; s.push(starry(ROWS.flatMap((r, i) => r.map(p => (lowRow(i) ? jaw(shape(p)) : shape(p)))), [0, -8, 4], 1));
  // Points on the face follow it: heights below the eyes with its length, widths with its width.
  const F = (x: number, y: number, z: number): V3 => { const q = shape([Math.abs(x), y, z]); return [x < 0 ? -q[0] : q[0], q[1], q[2]]; }, J = (x: number, y: number, z: number): V3 => jaw(F(x, y, z)), pair = (a: Solid[]) => s.push(...a), two = (g: (q: 1 | -1) => Solid[]) => { pair(g(1)); pair(g(-1)); };
  const E = f.eyes, big = E.size * mix(1.02, 1.13, w * (1 - c)) * mix(1, 1.15, c), eyeX = 31.5 * wide * E.apart, er = 12.1 * big, eyeZ = 70.2 - 2.4 * (E.deep - 1) * 4 - 1.2 * old - c * 0.6 + w * 1.1;

  // Things that lie on the face are put where its surface is at that moment: looked for from the front, and lifted out of it or sunk in.
  const front = (x: number, y: number, lift = 0): V3 => { const near = around(s, x, y, 90, 46); let z = 134; for (let i = 0; i < 40 && z > 20; i++) { const d = field(near, x, y, z); if (d < 0.03) break; z -= Math.max(0.05, d * 0.85); } const n = unit3(slope(near, x, y, z, 0.6)); return [x + n[0] * lift, y + n[1] * lift, z + n[2] * lift]; };
  // Melting over k lifts a surface by a quarter of k where the two only touch, so what is wanted (a crease this deep, a swelling this high) says how far off the other has to lie.
  const off = (h: number, k: number) => k - 2 * Math.sqrt(k * Math.max(0, h)), crease = (pts: [number, number][], r: number, depth: number, k = 1.6, ends = 0.4): Solid => limb(pts.map(([x, y], i) => { const e = i === 0 || i === pts.length - 1; return front(x, y, r * (e ? ends : 1) + off(e ? depth * 0.12 : depth, k)); }), pts.map((_, i) => r * (i === 0 || i === pts.length - 1 ? ends : 1)), { k, cut: true });
  const swell = (pts: [number, number][], r: number[], high: number, k: number): Solid => limb(pts.map(([x, y], i) => front(x, y, -r[i] - off(i === 0 || i === pts.length - 1 ? high * 0.1 : high, k))), r, { k });
  const soft = (at: V3, size: V3, k: number, turn?: Turn, cut?: boolean): Solid => ball(at, size, { k, ...(turn ? { turn } : {}), ...(cut ? { cut } : {}) });

  // Bone and muscle: brow, cheekbones, the arch to the ear, the corner of the jaw, chin.
  const ridge = f.brow * mix(1, 0.2, w) * mix(1, 0.05, c); two(q => {
    const lo = -2.4 * f.frown; return [
      limb([F(q * 4, 17 + lo, 88), F(q * 17, 20.5 + lo * 0.7, 87), F(q * 33, 21.8 + lo * 0.3, 82), F(q * 48, 15, 68)], [4 + 1.3 * ridge, 3.8 + 1.9 * ridge, 3.9 + 1.7 * ridge, 4.6 + 0.6 * ridge], { k: 11 }),
      limb([F(q * 30, -20, 73), F(q * 46, -15.5, 67), F(q * mix(56.5, 58, old), -11.5, 50), F(q * mix(63, 65.5, old), -8.5, 22)], [6.5, 7.5 + 4 * (f.cheekbones - 1), mix(4.8, 6, old) + 4 * (f.cheekbones - 1), mix(2.6, 3.6, old)].map(v => v * mix(1, 0.7, c) * mix(1, 0.93, w)), { k: mix(13, 17, c) }),
      soft(J(q * (45.5 - 1.6 * w - 1.5 * c), -60, 14), [7 - 2.4 * w * (1 - c) - 2.4 * c, 19, 15], 13, turned(24)),
      limb([J(q * 43.5, -73, 3), J(q * 39.5, -86, 24), J(q * 29, -98.5, 52), J(q * 13.5, -109, 74)], [3.8 + 1.4 * f.jaw, 4.4 + 1.4 * f.jaw, 5 + f.jaw * 0.8, 6.8].map(v => v * mix(1, 0.74, w * (1 - c)) * mix(1, 0.72, c)), { k: 12 }),
    ];
  });
  s.push(soft(J(0, -103, 79.5 + (f.chin - 1) * 8), [12.5 * mix(1, 0.68, w * (1 - c)) * mix(1, 0.7, c), 10.5 * mix(1, 0.92, w), (10 + (f.chin - 1) * 5) * mix(1, 0.86, c)], 11));
  // The floor of the mouth, from under the chin to the throat.
  s.push(limb([J(0, -107, 66), J(0, -106, 48), J(0, -108, 30)], [[13, 5], [19, 7.5], [22, 11]].map(r => [r[0] * mix(1, 0.85, w) * mix(1, 0.76, c), r[1] * mix(1, 0.8, c)]) as [number, number][], { k: 14, up: [0, 0.4, 1] }));
  // On the young, and on a woman, the chin runs into the cheeks without a hollow between them.
  // Where there is less of that it lies deeper; made narrower it stood beside the chin like a blade.
  const even = Math.max(w * (1 - old), c), sunk = 1 - Math.min(1, even) ** 0.6; if (even > 0.05) two(q => [soft(J(q * (23 - 5 * sunk), -84 + 2 * sunk, 63 - 12 * sunk), [mix(11, 13, c) * mix(1, 0.8, c), 14, 12.5], 16), soft(J(q * (mix(35.5, 37, c) - 8 * sunk), -72, 40 - 5 * sunk), [mix(7, 9, c), 16, 14], 15)]);
  // The flesh of the cheek between the bone and the jaw: without it everybody is gaunt.
  { const flesh = clamp((0.9 * Math.max(w, c) + 0.55 * (1 - w)) * (1 - 0.75 * old) + 0.5 * full + 0.5 * (f.cheeks - 1), 0, 1.5); if (flesh > 0.05) two(q => [swell([[q * 57, -30], [q * 50, -47], [q * 40, -63]], [10, 13, 11], 2.3 * flesh, 19)]); }
  if (old > 0.05 || full > 0.2) two(q => [soft(J(q * 33, -87 - 3 * old, 53), [9, 11, 12], 14, turned(0, 0, q * 20)), ...(old > 0.3 ? [soft(F(q * 37, -52, 68), [8 + 2 * old, 11, 8], 14)] : [])]);

  // The nose. Its ridge is a line from between the eyes to the tip; the wings sit beside it with a crease round them.
  const N = f.nose, ns = N.size * mix(1, 0.8, w * (1 - c)) * mix(1, 0.66, c), nl = N.length * mix(1, 0.985, w * (1 - c)) * mix(1, 0.84, c) * mix(1, 1.05, old), nw = N.width * ns * mix(1, 0.95, w) * mix(1, 1.12, c) * (1 + 0.1 * f.smile + 0.08 * f.press), tipY = -37.5 * nl * long, out = 118.6 - 91, tipZ = 91 + out * mix(1, ns, 0.85) * N.size ** 0.2, tilt = 3 * N.tip + 4 * w * (1 - old) + 5 * c - 2.5 * old, br = N.bridge * mix(1, 0.4, c) * mix(1, 0.78, w);
  const ridgeZ = (t: number) => mix(86.5 + 4.6 * br, tipZ - 0.4, t) + N.bump * 3 * hump(t - 0.4, 0.2) - (1.9 * w + 2 * c) * hump(t - 0.55, 0.28) - 0.6 * hump(t - 0.84, 0.1), ridgeAt = (t: number, r: number): V3 => [0, mix(7, tipY, t), ridgeZ(t) - r], nr = N.width ** 0.45 * mix(1, 0.94, w), R2: [number, number][] = [[3.9 * nr, 4.6], [3.6 * nr, 5], [4.3 * nr, 5.8], [4.9 * nr, 6.4], [5.8 * nr, 6.8]];
  s.push(limb([[0, 3, 76], [0, mix(0, tipY, 0.5), 82], [0, tipY + 4, 88]], [[7, 6], [9.2 * nw ** 0.7, 8], [11.8 * nw, 9]], { k: 10, up: [0, 0, 1] }), limb([-0.18, 0.14, 0.42, 0.7, 0.93].map((t, i) => ridgeAt(t, R2[i][1])), R2, { k: 6, up: [0, 0, 1] }));
  two(q => [limb([[q * 3.8 * nr, mix(7, tipY, 0.42), ridgeZ(0.42) - 11], [q * 6.4 * nw ** 0.7, mix(7, tipY, 0.72), ridgeZ(0.72) - 14], [q * 8.6 * nw, tipY + 4.4, tipZ - 17.5]], [4, 4.8, 4.8], { k: 8 })]);
  const tip: V3 = [0, tipY + tilt * 0.35, tipZ - 7.9 * ns ** 0.6]; s.push(soft(tip, [7.4 * nw ** 0.8, 7 * ns, 7.9 * ns ** 0.6], 7, turned(-tilt * 1.5))); two(q => [soft(add3(tip, [q * 3.6 * nw, 0.2, -0.4]), [4.6 * ns, 5 * ns, 4.8 * ns], 4)]);
  const under = tipY - 7 * ns + tilt * 0.12, wingY = tipY - 1.6 * ns + tilt * 0.12 + 0.8 * f.smile, wx = 12.6 * nw * mix(1, 1.03, old), wz = tipZ - 18.5 * ns ** 0.8;
  // A wing is a band that starts at the side of the tip, bows out round the opening and tucks into the cheek.
  two(q => [limb([[q * 5.4 * nw, wingY + 1.6, tipZ - 7.5], [q * 10.6 * nw, wingY + 0.9, tipZ - 12.6], [q * (wx + 0.9), wingY + 0.1, tipZ - 19.5], [q * (wx + 0.2), wingY - 1.2, tipZ - 25.5]], [[5.4 * ns, 4.2], [6.2 * ns, 3.9], [6.5 * ns, 3.9], [5.4 * ns, 3.6]], { k: 4.4, up: [q, 0, 0.35] })]);
  s.push(limb([[0, tip[1] - 4.4 * ns, tipZ - 8], [0, under - 0.2, tipZ - 13], [0, under - 1.4, tipZ - 19.5]], [3.3 * ns ** 0.5, 2.8, 3.8], { k: 3.6 }));
  two(q => [crease([[q * (wx + 1.6), wingY + 6.6 * ns], [q * (wx + 5 * ns), wingY + 2.4], [q * (wx + 4.8 * ns), wingY - 4.6 * ns]], 1.7, 1.1, 2.6, 0.5), limb([[q * 5.4 * nw, under + 0.6, tipZ - 11], [q * 6.9 * nw, under + 1.4, tipZ - 15.6], [q * 8.4 * nw, under + 2.2, tipZ - 20]], [2, 2.8 * nw ** 0.5, 2.2], { k: 1.5, cut: true })]);

  // The mouth lies on the arch of the teeth. Everything about it is a curve from corner to corner.
  const sm = f.smile, half = 25.5 * f.mouth * mix(1, 0.98, w) * mix(1, 0.88, c) * wide * (1 + 0.17 * sm + 0.07 * f.press - 0.06 * f.sad), my = down(-66.5) * mix(1, 0.985, c), lz = F(0, -66, 95.6)[2] + 1.6 + (f.lips - 1) * 2, bow = 13 + 5.5 * sm - 1.5 * c, lift = 0.1 + 0.5 * w + 6.6 * sm - 2.2 * f.frown - 3.2 * f.sad - 0.8 * old, gape = f.gape * 13 + f.teeth * 5.5;
  const arch = (x: number): number => { const t = Math.min(1.25, Math.abs(x) / half); return lz - bow * t * t * (0.72 + 0.28 * t * t); }, corner = (x: number): number => { const t = Math.min(1.2, Math.abs(x) / half); return lift * t ** mix(2.1, 1.65, sm) - 1.3 * sm * (1 - t * t); }, skew = f.asym, seam = (x: number) => my + corner(x) + (skew * 0.8 * x) / half - 0.75 * hump(x, 4.6) + 0.7 * hump(Math.abs(x) - 9.5, 6), apart = (x: number, p: number) => Math.max(0, 1 - (x / half) ** 2) ** p, rise = Math.min(0.3 * gape, 2.7 + 0.06 * gape) /* the upper lip is lifted by a little, the rest is the jaw */, upLine = (x: number) => seam(x) + rise * apart(x, 0.7), lowLine = (x: number) => seam(x) - (gape - rise) * apart(x, 0.62);
  const plump = 1.1 * f.lips * mix(1, 1.22, w) * mix(1, 1, c) * mix(1, 0.62, old) * (1 - 0.36 * f.press) * (1 - 0.2 * sm), across = [-1, -0.86, -0.62, -0.38, -0.19, 0, 0.19, 0.38, 0.62, 0.86, 1], thick = (r: number, i: number) => r * (i > 0 && i < 10 ? plump : 1);
  // The flesh of the upper lip and the round of the lower, over the teeth, then the red of each.
  s.push(soft([0, my + 11, lz - 11.8], [half * 0.88, 10.5, 9.6], 10), soft([0, my - 10.5 - gape * 0.7, lz - 13 - gape * 0.3], [half * 0.8, 8.5, 8.8], 10));
  const upperR = [0.7, 1.4, 2.6, 3.5, 3.95, 3.3, 3.95, 3.5, 2.6, 1.4, 0.7].map(thick), lowerR = [0.7, 1.6, 3.2, 4.4, 4.8, 4.6, 4.8, 4.4, 3.2, 1.6, 0.7].map(thick);
  const upper = limb(across.map((t, i) => { const x = t * half; return [x, upLine(x) + upperR[i] * 0.86, arch(x) - upperR[i] * 0.52 + 0.3 - (Math.abs(t) > 0.9 ? 0.8 : 0)] as V3; }), upperR, { k: 1.7 }), lower = limb(across.map((t, i) => { const x = t * half; return [x, lowLine(x) - lowerR[i] * 0.82, arch(x) - 1.6 - lowerR[i] * 0.36 - gape * 0.32 - (Math.abs(t) > 0.9 ? 0.4 : 0)] as V3; }), lowerR, { k: 2 }); s.push(upper, lower);
  if (gape > 0.6) { const h = half * 0.965, xs = Array.from({ length: 15 }, (_, i) => -h + (2 * h * i) / 14), rim = outline([...xs.map(x => [x, upLine(x)] as [number, number]), ...xs.slice(1, -1).reverse().map(x => [x, lowLine(x)] as [number, number])]); s.push({ k: 0.8, cut: true, box: [-h, my - gape - 3, lz - 36, h, my + gape + 6, lz + 8], d: (x, y, z) => Math.max(rim(x, y), lz - 32 - z) }); }
  else s.push(limb(across.map(t => { const x = t * half * 1.02; return [x, seam(x) - 0.15, arch(x) + 0.9 - (Math.abs(t) > 0.8 ? 0.7 : 0)] as V3; }), across.map(t => (0.66 + 0.25 * f.press) * (1 - 0.35 * Math.abs(t))), { k: 1.8, cut: true }));
  s.push(crease([[0, under - 3.4], [0, mix(under - 3.4, upLine(0) + upperR[5] * 1.9, 0.5)], [0, upLine(0) + upperR[5] * 1.95]], 2.6, 1.15, 2.6, 0.9)); two(q => [soft([q * (half + 1.2), my + lift - 0.6, front(q * (half + 1.2), my + lift - 0.6)[2] + 2.6 + 0.3 * w - 0.4 * old], [1.8, 2, 1.8], 3.4, undefined, true)]);
  s.push(crease([[-14, down(-82) - gape * 0.5], [0, down(-83.5) - gape * 0.5], [14, down(-82) - gape * 0.5]], 4.4, (2.2 + 0.8 * f.chin) * mix(1, 0.62, w) * (1 - 0.5 * Math.min(1, gape / 9)) * (1 - 0.3 * sm) * mix(1, 0.6, c), 9));

  // The fold from the nose to the corner of the mouth, with the cheek standing over it: a hint in the young, a furrow in the old and in a smile.
  const fold = clamp(0.05 + 0.7 * worn ** 1.3 * mix(1, 0.72, w) + 0.95 * sm * mix(1, 0.7, w * (1 - old)) * (1 - 0.75 * c) + 0.5 * f.press - 0.1 * c, 0, 1.4); two(q => {
    if (sm > 0.05) s.push(soft(F(q * 40, -31 + 4 * sm, 70 + 1.5 * sm), [13.5, 10.5 + 1.5 * sm, 7.5 + 3.4 * sm], 17, turned(0, q * 24, q * 26))); if (fold < 0.05) return [];
    const a: [number, number] = [q * (wx + 6.2 * ns), wingY + 3.6], b: [number, number] = [q * (half * 0.62 + 12.4 + 2.5 * sm), my + 15 + 2.6 * sm], d: [number, number] = [q * (half + 6.6 + 3 * sm), my + 1 + lift * 0.8];
    return [swell([[a[0] + q * 5, a[1] - 0.5], [b[0] + q * 5.5, b[1] + 0.5], [d[0] + q * 5, d[1] + 1]], [4.5, 6, 4.5], 0.1 + 2.7 * fold, 9), crease([a, b, d], 2 + 0.9 * fold, 0.1 + mix(1.25, 1.75, old) * fold, mix(6, 3.6, old), 0.6)];
  });

  // Eyes: the ball under its lids, the lids cut open in an almond, and the fold of the brow lying over the upper one.
  const open = clamp(E.open * (1 - 0.36 * f.squint - 0.1 * sm + 0.24 * f.lift) * mix(1, 0.88, old), 0, 1.6), eh = 15.4 * big * wide ** 0.5, eyes = ([-1, 1, ...(f.count === 3 ? [1] : [])] as (1 | -1)[]).map((q, nth): Eye => {
    /* the upper lid lies over the top of the iris and the lower one meets its foot: white all round it is a stare */ const tilt2 = (E.tilt + mix(3.2, 5, w) - 4 * old - 3 * f.sad) * q, hu = 4.75 * open * big * mix(1, 1.07, w) * mix(1, 1.06, c), hl = (5 * (1 - 0.34 * sm - 0.24 * f.squint) - 0.4 + 0.6 * old) * Math.min(1, open * 1.6) * big, bend = (t: number, p: number, r: number) => Math.max(0, Math.sin(Math.PI * clamp(t, 0, 1) ** p)) ** r, u = (x: number) => (x * q + eh) / (2 * eh);
    // The third sits in the brow, its corners alike; a single one between where two would be, and larger.
    if (nth === 2 || f.count === 1) { const even = (x: number) => Math.max(0, Math.sin(Math.PI * clamp((x + eh) / (2 * eh), 0, 1))) ** 0.68, y0 = f.count === 1 ? 5 : 45; return { side: q, at: [0, y0, front(0, y0, 0)[2] - er + (f.count === 1 ? 1.5 : 2.4)], r: er, half: eh, tilt: 0, mid: y0 - 0.9, upper: x => 1.2 * hu * even(x) - 0.2, lower: x => -1.15 * hl * even(x) - 0.2, gaze: [0, 0, 1] }; }
    return { side: q, at: [q * eyeX, 0, eyeZ], r: er, half: eh, tilt: tilt2, mid: -0.9, upper: x => hu * bend(u(x), 0.84, 0.64) - 0.2, lower: x => -hl * bend(u(x), 1.2, 0.72) - 0.2, gaze: [0, 0, 1] };
  }) as [Eye, Eye, ...Eye[]]; if (f.count === 1) eyes[0] = eyes[1];
  // An eye where no socket is: the ball under two lids that swell from the brow about it, cut open between them.
  if (f.count === 3 || f.count === 1) { const e = eyes[f.count === 3 ? 2 : 1], Y0 = e.at[1], z0 = e.at[2]; s.push(soft([0, Y0, z0 - 1], [er + 4.6, er + 2.4, er + 2.4], 7)); s.push(swell([[-eh, Y0 + 5.5], [0, Y0 + e.upper(0) + 6.5], [eh, Y0 + 5.5]], [3, 4.6, 3], 1.5, 5), swell([[-eh + 2, Y0 - 5], [0, Y0 + e.lower(0) - 5.5], [eh - 2, Y0 - 5]], [3, 4, 3], 1, 5));
    const xs = Array.from({ length: 15 }, (_, i) => -eh + (2 * eh * i) / 14), rim = outline([...xs.map(x => [x, e.upper(x)] as [number, number]), ...xs.slice(1, -1).reverse().map(x => [x, e.lower(x)] as [number, number])]); s.push({ k: 0.5, cut: true, box: [-eh - 1, Y0 - er - 2, z0 - 5, eh + 1, Y0 + er + 2, z0 + er + 12], d: (x, y, z) => Math.max(rim(x, y - e.mid), z0 - 3 - z) }); }
  if (f.count !== 1) two(q => {
    const e = eyes[q > 0 ? 1 : 0], th = 2, hood = clamp(E.fold, 0, 1.2), X0 = q * eyeX, inX = X0 - q * eh, outX = X0 + q * eh, slant = Math.tan((e.tilt * Math.PI) / 180), ty = (x: number) => slant * (x - X0) + e.mid;
    // The hollow at the root of the nose, then the lids: a cap over the ball a little flattened, so that they run out to the corners.
    s.push(soft([X0 - q * 15.5, 6, eyeZ + 17.5 + 1.6 * w + 2.4 * c], [4.5, 6.5, 8], 9, undefined, true), soft([X0 - q * 0.4, 0.2, eyeZ - 0.4], [er + th + 2.2, er + th - 0.2, er + th], 6));
    s.push(swell([[inX + q * 1, 11.5], [X0 - q * 2, 16.5], [X0 + q * 9, 15.5], [outX, 9.5]], [4, 5, 5, 4], 1.1 * (1 - 0.8 * Math.max(0, E.deep - 1)) * mix(1, 0.4, old), 7));
    // The fold: skin that hangs from the brow and stops a little above the edge of the lid; how much of the lid it leaves is what makes an eye deep, hooded or wide.
    const top = e.upper(0) + mix(5.4, 2.4, Math.min(1, hood)) - 1.4 * old, lo = -2.2 * f.frown + 2.4 * f.lift, r = 4.6; s.push(limb([front(inX + q * 1.5, ty(inX) + 6.4, -3.8), front(inX + q * 7.5, top + r - 0.4 + lo * 0.35, -0.1 - r + 0.4 * old), front(X0 - q * 1, top + r + 0.8 + lo * 0.3, mix(0.95, 0.5, w * (1 - old)) - r + 0.3 * hood + 0.2 * old), front(X0 + q * 8, top + r + 0.1 + lo * 0.25 - 1.2 * old, mix(1.1, 0.7, w * (1 - old)) - r + 0.5 * hood + 0.5 * old), front(outX - q * 0.5, ty(outX) + 3.6 - 1.8 * old, mix(-0.92, -0.62, old) * r)], [3, r * 0.92, r, r, r * mix(0.66, 0.8, old)], { k: mix(3.1, 2.3, old) }));
    // The lower lid's own small roll, and the bag and the furrow under it that come with years.
    const bag = clamp(0.05 + 0.2 * worn + 0.5 * old * mix(1, 0.75, w) - 0.2 * c + 0.2 * sm, 0, 1), low = e.lower(0) + e.mid; s.push(swell([[inX + q * 6, low + 1.6 + ty(inX) * 0.3], [X0, low - 3], [outX - q * 5, low + 2.2 + ty(outX) * 0.3]], [1.5, 2.2, 1.5], 0.42 + 0.7 * sm + 0.25 * old, 3), swell([[inX + q * 5, low - 3.5], [X0 + q, low - 8.6], [outX - q * 4, low - 5]], [3, 4.4, 3], 0.1 + 2.6 * bag, 5.5), crease([[inX + q * 2.5, low - 5.5], [X0 - q * 5, low - 12.5], [X0 + q * 6, low - 14.8]], 3, 0.1 + 1.1 * bag, 6.5, 0.5));
    const xs = Array.from({ length: 15 }, (_, i) => -eh + (2 * eh * i) / 14), rim = outline([...xs.map(x => [x, e.upper(x)] as [number, number]), ...xs.slice(1, -1).reverse().map(x => [x, e.lower(x)] as [number, number])]), co = Math.cos((e.tilt * Math.PI) / 180), si = Math.sin((e.tilt * Math.PI) / 180);
    s.push({ k: 0.5, cut: true, box: [X0 - eh - 1, -er - 2, eyeZ - 5, X0 + eh + 1, er + 2, eyeZ + er + 12], d: (x, y, z) => { const px = x - X0, py = y - e.mid; return Math.max(rim(px * co + py * si, -px * si + py * co), eyeZ - 3 - z); } });
    return [soft([inX + q * 1.7, ty(inX) - 0.3, eyeZ + 3.4], [2.6, 1.8, 2.5], 0.8)];
  });

  // Ears, each a rim that rolls over, the ridge inside it, the hollow by the hole and the two little flaps, the lobe.
  const earAt: V3 = [71 * mix(1, wide, 0.9), -9, 1], es = f.ears * mix(1, 0.92, w) * mix(1, 0.98, c) * mix(1, 1.1, old); two(q => {
    const T = turned(-12, q * -(27 + 16 * f.earsOut), q * -4), P = (fw: number, u: number, o2: number): V3 => add3([q * earAt[0], earAt[1], earAt[2]], by(T, [q * o2 * es, u * es, fw * es])), B = (fw: number, u: number, o2: number, sz: V3, k: number, cut?: boolean) => soft(P(fw, u, o2), [sz[0] * es, sz[1] * es, sz[2] * es], k, T, cut), lobe = 1 + 0.35 * old;
    const pt = f.earTip ?? 0, tipAt = (k: number, w2: number): V3 => P(-15 - (15 + 9 * k) * k * pt, 28 + (20 + 11 * k) * k * pt + w2, 3 + 5 * k * pt);
    return [...(pt > 0 ? [limb([P(-10, 18, 1.6), tipAt(0.35, -1), tipAt(0.72, 0), tipAt(1, 0)], [[2.6, 13], [2.4, 9.6], [2, 5.4], [1.1, 1.3]].map(([p, q2]) => [p * es, q2 * es] as [number, number]), { k: 4, up: by(T, [0, 0.4, 1]) }), limb([P(4.8, 21, 2), tipAt(0.4, 5), tipAt(1, 1)], [2.6 * es, 2.2 * es, 1.1 * es], { k: 2 })] : []), B(-11, 3, 0, [2, 28.5, 15.5], 5), B(-6, -26 * lobe ** 0.4, 0.4, [3, 8.4 * lobe, 7], 5),
      limb([P(-1, 0, 1.4), P(4.5, 10, 1.4), P(4.8, 21, 2), P(-2, 31, 3), P(-14, 32, 3.6), P(-24.5, 23, 3.8), P(-28, 7, 3.6), P(-24.5, -10, 2.8), P(-15.5, -22, 1.8), P(-8, -29, 1.4)], [1.6, 2.2, 2.6, 2.9, 3, 3, 2.8, 2.5, 2.3, 2.4].map(v => v * es), { k: 1.6 }),
      limb([P(-9.5, -16.5, 2.2), P(-17, -8.5, 3.6), P(-18.5, 5, 4), P(-13, 16, 3.6), P(-5, 22, 2.4)], [2.2, 2.5, 2.6, 2.4, 1.6].map(v => v * es), { k: 2.6 }), limb([P(-14, 13, 3.4), P(-12.5, 24, 2.8)], [2 * es, 1.4 * es], { k: 2.4 }),
      B(-7, -4, 5, [6.6, 11, 7.6], 2, true), B(-9.5, 7.5, 5.6, [4.6, 4.6, 5.6], 2, true), B(3.6, -6.5, 2.2, [2.8, 5.2, 3.4], 2.2), B(-6.6, -18.2, 2.4, [2.4, 2.8, 3.8], 2), B(-2.6, -8, 0, [3.4, 2.9, 2.8], 1.2, true)];
  });

  // Lines that years and feelings draw: across the brow, beside the eyes, between the brows, down from the corners of the mouth.
  const brow = clamp(smooth(34, 74, f.age) + 0.75 * f.lift + 0.3 * f.sad, 0, 1); if (brow > 0.12) for (const [y, x0, dy, sh] of [[36.5, 25, 0.9, 3], [43.5, 35, 1.2, -2], [51, 38, 1.1, 1], [59, 30, 0.8, -4]] as const) s.push(crease([-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((t, i) => [t * x0 + sh, y + dy * Math.cos(t * 3.4 + y) + (i % 2) * 0.4 - 2.8 * t * t] as [number, number]), 1.3 + 0.3 * brow, 0.05 + 0.72 * brow, 2.6));
  const knit = clamp(0.55 * old + 0.95 * f.frown + 0.6 * f.press - 0.2 * c, 0, 1.2); if (knit > 0.15) two(q => [crease([[q * 6.8, 13], [q * 5.4, 20], [q * 6.8, 31]], 1.2 + 0.4 * knit, 0.1 + 1.5 * knit, 2.4)]);
  const crow = clamp(1.05 * smooth(36, 70, f.age) + 0.55 * sm * smooth(16, 40, f.age) + 0.5 * f.squint, 0, 1.2); if (crow > 0.15) two(q => [[7.5, 2.6], [1, 0.2], [-6.5, -2.4]].map(([y1, y0]) => { const X0 = q * (eyeX + eh); return crease([[X0 + q * 2.4, y0], [X0 + q * 6.6, (y0 + y1) * 0.55], [X0 + q * 11, y1]], 0.9 + 0.3 * crow, 0.08 + 0.95 * crow, 1.8); }));
  if (old > 0.12) two(q => [crease([[q * (half + 2.6), my + lift - 3], [q * (half + 5.4), my - 13], [q * (half + 6.4), my - 24]], 1.4 + 0.5 * old, 0.1 + mix(1.2, 0.8, w) * old, 3.6)]);
  return { solids: s, eyes, face: f, X: Float64Array.of(eyeX, eh, er), mouth: { half, y: my, z: lz, open: gape, line: x => [x, upLine(x), arch(x)], low: lowLine, end: x => { const t = clamp(Math.abs(x) / half, 0, 1), T = [0, 0.19, 0.38, 0.62, 0.86, 1], R3 = [5, 6, 7, 8, 9, 10].map(i => lowerR[i]); let i = 1; while (i < 5 && T[i] < t) i++; return lowLine(x) - 1.74 * mix(R3[i - 1], R3[i], (t - T[i - 1]) / (T[i] - T[i - 1])); } }, lips: { upper, lower }, jaw, warp: shape, tip, earAt, browLine: (t, q) => { const lo = -3.4 * f.frown * Math.max(0, 1 - t) ** 1.2 + 4.2 * f.lift + 3.4 * f.sad * (1 - t) - 1.4 * f.sad * t - 2.2 * old * t, a = mix(0, 1.6, w) + 1.2 * f.lift; return F(q * mix(8.5 + 1.2 * w - 1.6 * f.frown, 52, t), 17.8 + lo + 1.6 * w * (1 - c) + 0.6 * c + (5 + a) * Math.sin(Math.PI * Math.min(1, t * 0.78 + 0.02)) - 2.9 * t ** 2.6 + 0.8 * w, 92); }, paintAt: { wing: [wx, wingY, wz], under: [0, under, tipZ - 15], cheek: F(42, -28, 74), chin: J(0, -103, 90) } };
}

/** How far down the neck a head's own skin goes; below it the body's takes over. */
export const COLLAR = -178;
/** The skin of a head in three finenesses: the face, the ears, and the rest, which hair or a hat mostly covers. */
export function headSkin(all: readonly Solid[], F: Features, bald: boolean, coarse = 1): Skin {
  const volume = new Volume(all, [-108, COLLAR - 10, -120, 108, 130, 134], 5.4, 14.5), my = F.mouth.y, tip = F.tip[1], shade = [2.5, 6, 14], far = (bald ? 3 : 4.4) * coarse ** 0.5, chin = F.jaw([0, my - 56, 60])[1], x1 = 78, y0 = Math.min(chin, my - 54), y1 = 74, z0 = 17, e = F.earAt, box = [-x1, y0, z0, x1, y1, 140], ear = (q: number) => [Math.min(q * 63, q * (100 + 14 * (F.face.earTip ?? 0))), e[1] - 46, -44 - back3, Math.max(q * 63, q * (100 + 14 * (F.face.earTip ?? 0))), e[1] + 46 + 34 * (F.face.earTip ?? 0) * F.face.ears, 17], back3 = 26 * (F.face.earTip ?? 0) * F.face.ears;
  const face = skin(all, rule([-x1, -50, 2.7 * coarse], [-50, -14, 1.4 * coarse], [-14, 14, 1.2 * coarse], [14, 50, 1.4 * coarse], [50, x1, 2.7 * coarse]), rule([y0, my - 24, 2.4 * coarse], [my - 24, my - 11, 1.7 * coarse], [my - 11, my + 11, 1.15 * coarse], [my + 11, tip - 12, 1.5 * coarse], [tip - 12, tip + 8, 1.2 * coarse], [tip + 8, -17, 2 * coarse], [-17, 13, 1 * coarse], [13, 32, 2 * coarse], [32, y1, 3.6 * coarse]), rule([z0, 58, 2.8 * coarse], [58, 128, 1.45 * coarse]), { shade, volume });
  const ears = [-1, 1].map(q => { const b = ear(q); return skin(all, rule([b[0], b[3], 1.8 * coarse]), rule([b[1], b[4], 2 * coarse]), rule([b[2], b[5], 2 * coarse]), { shade: [2.5, 6], volume }); });
  const inside = (b: number[], m: number) => (x: number, y: number, z: number) => x > b[0] + m && y > b[1] + m && z > b[2] + m && x < b[3] - m && y < b[4] - m && z < b[5] - m, inFace = inside(box, far * 1.3), inEar = [-1, 1].map(q => inside(ear(q), far * 1.3)), face2 = inside(box, 2.2), rest = skin(all, rule([-102, 102, far]), rule([COLLAR - 6, 127, far]), rule([-112, 126, far]), { shade, volume, skip: (x, y, z, r) => inside(box, r + far * 2.4)(x, y, z) });
  return joined([{ skin: face }, ...ears.map(s => ({ skin: s, keep: (x: number, y: number, z: number) => !face2(x, y, z) })), { skin: rest, keep: (x, y, z) => !(inFace(x, y, z) || inEar[0](x, y, z) || inEar[1](x, y, z)) }]);
}
