// A head from its measures: a skull, a muzzle as long and as thin as is said, a brow, cheeks and jaw, ears of any shape, and eyes that sit
// in it and look out. It is modelled about the middle of the skull with the nose towards +Z, and then turned to where the neck ends.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Mass } from '../geo/form.ts';
import type { V3 } from './bones.ts';

export interface Head {
  /** Nose to the back of the skull, and across and down the skull, as shares of the animal's height. */
  length: number; wide: number; deep: number;
  /** How much of the length is muzzle, and how thick the muzzle's end is beside its root. */
  muzzle: number; snout: number;
  /** The step from the forehead down to the muzzle, 0 (a straight line) to 1; how strong the jaw and the brow are, 1 as on most. */
  stop: number; jaw: number; brow: number;
  /** Degrees: turned to its left, nose up, leaning over. */
  turn: number; nod: number; tilt: number;
}
export const EARS = ['pointed', 'round', 'leaf', 'long', 'hanging', 'fan', 'none'] as const;
export interface Ears { shape: (typeof EARS)[number]; length: number; wide: number; /** Degrees out from upright. */ out: number }
export interface Eyes { /** Closed, as in sleep. */ closed?: boolean; size: number; color: string; pupil: 'round' | 'slit' | 'bar' | 'all'; /** Where they look, in degrees from straight ahead: 25 for a hunter, 75 for what is hunted. */ side: number }
export interface Measures { wx: number; hy: number; skull: number; long: number; nose: number; H: number }

export const measuresOf = (h: Head, H: number): Measures => { const long = h.length * H, skull = (1 - h.muzzle) * long; return { wx: (h.wide * H) / 2, hy: (h.deep * H) / 2, skull, long, nose: 0.5 * skull + h.muzzle * long, H }; };
/** How far below the middle of the skull the end of the muzzle is carried, as a share of half its depth: seen from the front a nose is well below the eyes. */
/** How far ahead of the middle of the skull the eyes are, as a share of the skull: from the eye to the nose is about as far as the muzzle is long, measured on cats, dogs and cattle alike. */
export const EYE_AT = 0.4;
export const tipOf = (h: Head): number => -(0.36 + 0.16 * h.stop);
export function headMasses(h: Head, m: Measures, leather: boolean, open = 0, /** The end of its snout is a flat round plate. */ disc = false): Mass[] {
  const { wx, hy, skull, long, nose } = m, sn = h.snout, root = 0.3 * skull, mid = root + (nose - root) * 0.55, drop = 0.1 + 0.3 * h.stop, tipY = tipOf(h) * hy, r0: [number, number] = [0.62 * wx, 0.66 * hy], r1: [number, number] = [Math.max(0.6 * wx * (0.3 + 0.7 * sn), 1e-4), 0.62 * hy * (0.3 + 0.7 * sn)], r2: [number, number] = [0.6 * wx * sn, 0.6 * hy * sn], list: Mass[] = [
    { at: [0, 0, -0.04 * skull], size: [wx * 0.98, hy * 0.96, 0.54 * skull] },
    { at: [0, (0.3 - 0.06 * h.stop) * hy, 0.2 * skull], size: [0.74 * wx, 0.58 * hy, 0.34 * skull], blend: 0.2 * wx },
    // The muzzle: its body, the straight line of its bridge, and the lower jaw under it.
    { path: [[0, -0.04 * hy, root], [0, (-drop * 0.5 - 0.06) * hy, mid], [0, tipY, nose - r2[1] * 0.7]], r: [r0, r1, r2], blend: 0.3 * wx },
    { path: [[0, (0.42 - 0.34 * h.stop) * hy, 0.36 * skull], [0, (0.26 - 0.3 * h.stop) * hy, mid], [0, tipY + r2[1] * 0.5, nose - r2[1] * 0.7]], r: [0.3 * wx, 0.24 * wx * (0.5 + 0.5 * sn), 0.3 * wx * sn], blend: 0.16 * wx },
    { path: ([[0, -0.52 * hy, 0.02 * skull], [0, -0.58 * hy, root], [0, tipY - 0.62 * r2[1], nose - 0.1 * long]] as V3[]).map(p => dropped(p, m, open)), r: open > 2 ? [[0.62 * wx, 0.34 * hy * h.jaw], [0.52 * wx * (0.6 + 0.4 * sn), 0.27 * hy * h.jaw], [0.5 * wx * sn, 0.34 * hy * sn]] : [[0.52 * wx, 0.26 * hy * h.jaw], [0.4 * wx * (0.6 + 0.4 * sn), 0.2 * hy * h.jaw], [0.4 * wx * sn, 0.3 * hy * sn]], blend: 0.14 * wx },
    // The corner of an open mouth, where the cheek stretches from one jaw to the other.
    ...(open > 2 ? [{ path: [[0.56 * wx, -0.3 * hy, root * 0.7], [0.54 * wx, -0.62 * hy, root * 0.6]] as V3[], r: [[0.16 * wx, 0.3 * hy], [0.16 * wx, 0.3 * hy]] as [number, number][], mirror: true, blend: 0.16 * wx }] : []),
    // Cheeks: the muscle of the jaw behind, the bone under the eye before.
    { at: [0.5 * wx, -0.4 * hy, 0.02 * skull], size: [0.42 * wx, 0.5 * hy * (0.7 + 0.3 * h.jaw), 0.36 * skull], mirror: true, blend: 0.22 * wx },
    { at: [0.52 * wx, -0.1 * hy, 0.33 * skull], size: [0.32 * wx, 0.3 * hy, 0.24 * skull], mirror: true, blend: 0.18 * wx },
    { at: [0.42 * wx, 0.36 * hy, 0.38 * skull], size: [0.26 * wx * h.brow, 0.16 * hy * h.brow, 0.17 * skull], turn: [0, 24, -16], mirror: true, blend: 0.12 * wx },
  ];
  // The muzzle's end: the pads that whiskers grow from, or the lips of what grazes. Without them a muzzle runs out in a point.
  if (disc) list.push({ at: [0, tipY - 0.86 * r2[1], nose - 0.2 * long], size: [0.6 * r2[0], 0.42 * r2[1], 0.12 * long], blend: 0.05 * long });
  else if (leather) list.push({ at: [0.46 * r2[0], tipY - 0.16 * r2[1], nose - 0.125 * long], size: [0.68 * r2[0], 0.8 * r2[1], 0.11 * long], mirror: true, blend: 0.045 * long });
  else list.push({ at: [0, tipY - 0.06 * r2[1], nose - 0.075 * long], size: [1.04 * r2[0], 0.98 * r2[1], 0.09 * long], blend: 0.06 * long }, { at: [0.5 * r2[0], tipY + 0.28 * r2[1], nose - 0.07 * long], size: [0.44 * r2[0], 0.5 * r2[1], 0.08 * long], mirror: true, blend: 0.04 * long }, { at: [0, tipY - 0.98 * r2[1], nose - 0.12 * long], size: [0.62 * r2[0], 0.36 * r2[1], 0.08 * long], blend: 0.035 * long });
  if (disc) { const q = 0.56 * (r2[0] + r2[1]), y = tipY + 0.12 * q; list.push({ path: [[0, y, nose - 0.16 * long], [0, y, nose - 0.03 * long], [0, y + 0.02 * q, nose + 0.012 * long]], r: [0.86 * q, 0.9 * q, 1.02 * q], blend: 0.03 * long }, { at: [0, y, nose + 0.1 * long], size: [2 * q, 2 * q, 0.082 * long], turn: [-8, 0, 0], cut: true, square: 1, blend: 0.012 * long }, { at: [0.36 * q, y + 0.02 * q, nose + 0.02 * long], size: [0.19 * q, 0.28 * q, 0.05 * long], turn: [0, 0, -14], cut: true, mirror: true, blend: 0.008 * long, color: 0x4a2320 }); }
  if (leather && open <= 2) list.push({ path: [[0, tipY + 0.4 * r2[1], nose - 0.004 * long], [0, tipY - 0.4 * r2[1], nose - 0.012 * long]], r: 0.014 * long, cut: true, blend: 0.012 * long, color: 0x2a1d18 });
  // The mouth, cut along both sides under the lip, and the nostrils.
  const lip = tipY - 0.34 * r2[1], back = root + (nose - root) * 0.12;
  if (open > 2) {
    // An open mouth: what lies between the jaws is taken out, dark red. The upper jaw keeps its shape down to the lip; the lower one hangs.
    const c = (k: number) => cavity(h, m, open, k); list.push({ path: [c(0.12).mid, c(0.4).mid, c(0.8).mid, c(1.14).mid], r: [0.12, 0.4, 0.8, 1.14].map(k => [c(k).half, c(k).gap] as [number, number]), cut: true, blend: 0.012 * long, color: 0x5c1f1b });
  } else list.push({ path: [[0.02 * wx, lip - 0.02 * hy, nose + 0.02 * long], [r2[0] * 0.92, lip - 0.05 * hy, nose - 0.05 * long], [r1[0] * 1.02, -0.36 * hy - 0.1 * h.stop * hy, mid], [0.55 * wx, -0.34 * hy, back]], r: [0.009 * long, 0.01 * long, 0.009 * long, 0.004 * long], cut: true, mirror: true, blend: 0.004 * long, color: 0x120c0a });
  if (!leather && !disc) list.push({ at: [r2[0] * 0.55, tipY + r2[1] * 0.24, nose - r2[1] * 0.05], size: [0.13 * wx * sn + 0.02 * wx, 0.17 * hy * sn, 0.05 * long], turn: [0, 24, 26], cut: true, mirror: true, blend: 0.01 * long, color: 0x0f0a09 });
  return list;
}
/** A place on the lower jaw when the mouth is open: turned down about the hinge under the ear. */
export function dropped(p: V3, m: Measures, open: number): V3 { const a = THREE.MathUtils.degToRad(open), y0 = -0.4 * m.hy, y = p[1] - y0, z = p[2]; return [p[0], y0 + y * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + y * Math.sin(a)]; }
/** The room between the jaws at a share of the way to the lips: its middle, half its height and half its width. Above it is the upper lip, below it the lower one. */
function cavity(h: Head, m: Measures, open: number, k: number): { mid: V3; gap: number; half: number; top: V3; low: V3 } {
  const sn = h.snout, root = 0.3 * m.skull, r2y = 0.6 * m.hy * sn, r2x = 0.6 * m.wx * sn, tipY = tipOf(h) * m.hy, y = -0.34 * m.hy * (1 - k) + (tipY - 0.42 * r2y) * k, z = root + (m.nose - root) * k, top: V3 = [0, y, z], low = dropped([0, y - 0.02 * m.hy, z], m, open);
  return { top, low, mid: [0, (top[1] + low[1]) / 2, (top[2] + low[2]) / 2], gap: Math.max(0.02 * m.hy, Math.hypot(top[1] - low[1], top[2] - low[2]) / 2), half: (0.42 * m.wx * (1 - Math.min(1, k)) + r2x * Math.min(1, k)) * (k > 1 ? 1.2 : 0.8) };
}
/** What an open mouth shows: a tongue on the lower jaw, and teeth, those of a hunter or of what grazes. */
export function mouthParts(h: Head, m: Measures, open: number, hunter: boolean): { tongue: Mass[]; teeth: { path: V3[]; r: number[]; color: number }[] } {
  const long = m.long, teeth: { path: V3[]; r: number[]; color: number }[] = [], ivory = 0xf1e9d6, l = 0.085 * long, a = THREE.MathUtils.degToRad(open), down = (p: V3, d: number): V3 => [p[0], p[1] - d, p[2] + 0.12 * d], up = (p: V3, d: number): V3 => [p[0], p[1] + d * Math.cos(a), p[2] + d * Math.sin(a)];
  // Each is rooted in the jaw it stands in, a little inside the lip, and curves back.
  const tooth = (k: number, x: number, d: number, r: number, upper: boolean) => { const c = cavity(h, m, open, k), base: V3 = [x * c.half, (upper ? c.top : c.low)[1], (upper ? c.top : c.low)[2]], from = upper ? down(base, -0.02 * long) : up(base, -0.02 * long), to = upper ? down(base, d) : up(base, d); teeth.push({ path: [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2 + 0.007 * long], to], r: [r, r * 0.74, r * 0.1], color: ivory }); };
  for (const s of [1, -1]) {
    if (hunter) { tooth(0.88, s * 0.82, l, 0.018 * long, true); tooth(0.93, s * 0.74, l * 0.85, 0.016 * long, false); for (let i = 0; i < 5; i++) { tooth(0.76 - i * 0.115, s * 0.9, l * (0.42 - 0.03 * i), 0.018 * long, true); tooth(0.72 - i * 0.115, s * 0.86, l * (0.42 - 0.03 * i), 0.017 * long, false); } }
    for (let i = 0; i < 3; i++) { const x = s * (0.12 + 0.22 * i); tooth(0.965 - 0.02 * i, x, l * (hunter ? 0.26 : 0.3), 0.013 * long, true); tooth(0.965 - 0.02 * i, x, l * (hunter ? 0.24 : 0.34), 0.013 * long, false); }
  }
  const lie = (k: number, high: number): V3 => up(cavity(h, m, open, k).low, high * long), w = 0.6 * m.wx * h.snout; return { tongue: [{ path: [lie(0.14, 0.02), lie(0.45, 0.034), lie(0.75, 0.03), lie(0.93, 0.012)], r: [[0.46 * w, 0.034 * long], [0.5 * w, 0.034 * long], [0.44 * w, 0.026 * long], [0.3 * w, 0.014 * long]], color: 0xb8625c }], teeth };
}
/** The leather of a nose: a rounded wedge with its two openings. */
export function noseMasses(h: Head, m: Measures): Mass[] {
  const sn = Math.min(h.snout, 0.85), w = Math.min(0.5 * m.wx * sn, 0.09 * m.long + 0.12 * m.wx * sn), t = Math.min(0.5 * m.hy * sn, 0.08 * m.long + 0.12 * m.hy * sn), full = 0.56 * m.hy * h.snout, y = tipOf(h) * m.hy + full * 0.86 - t * 0.44, z = m.nose + 0.016 * m.long;
  return [{ at: [0, y + 0.2 * t, z - 0.02 * t], size: [0.56 * w, 0.27 * t, 0.42 * t] }, { at: [0, y - 0.26 * t, z + 0.03 * t], size: [0.25 * w, 0.42 * t, 0.34 * t], blend: 0.22 * t }, { at: [0.36 * w, y + 0.03 * t, z + 0.06 * t], size: [0.27 * w, 0.26 * t, 0.32 * t], mirror: true, blend: 0.16 * t },
    { at: [0.33 * w, y + 0.02 * t, z + 0.36 * t], size: [0.13 * w, 0.13 * t, 0.26 * t], turn: [0, 18, 24], cut: true, mirror: true, blend: 0.03 * t, color: 0x050404 }, { path: [[0.38 * w, y - 0.02 * t, z + 0.32 * t], [0.6 * w, y - 0.12 * t, z + 0.2 * t]], r: [0.06 * w, 0.02 * w], cut: true, mirror: true, blend: 0.02 * t, color: 0x050404 }, { path: [[0, y - 0.05 * t, z + 0.44 * t], [0, y - 0.66 * t, z + 0.36 * t]], r: 0.03 * w, cut: true, blend: 0.02 * t }];
}
/** A shield of bone that stands up behind the head and out to both sides of it, scalloped along its edge. */
export function frillMasses(f: { length: number }, m: Measures): Mass[] {
  const L = f.length * m.H, y0 = 0.3 * m.hy, z0 = -0.2 * m.skull, t = Math.max(0.05 * L, m.long * 0.026), back = 0.62, at = (a: number, r: number): V3 => { const q = THREE.MathUtils.degToRad(a); return [Math.sin(q) * r * L * 0.98, y0 + Math.cos(q) * r * L * 0.8, z0 - (0.25 + 0.75 * Math.cos(q)) * back * r * L]; };
  return [...[-78, -52, -26, 0, 26, 52, 78].map((a): Mass => ({ path: [at(a, 0.1), at(a, 0.5), at(a, 0.92)], r: [[0.2 * L, t * 1.5], [0.27 * L, t * 1.1], [0.2 * L, t]], up: [0, 0.6, 0.8], blend: 0.07 * L })), ...Array.from({ length: 13 }, (_, i): Mass => { const p = at(-90 + 15 * i, 1); return { at: p, size: [0.085 * L, 0.095 * L, t * 1.3], turn: [-38, 0, -(-90 + 15 * i)], blend: 0.03 * L }; })];
}
/** Ears as part of the skin: a blade that is hollow towards the front, on a base sunk in the skull. */
export function earMasses(e: Ears, m: Measures, inside: number): Mass[] {
  if (e.shape === 'none') return []; const L = e.length * m.H, w = (e.wide * m.H) / 2, a = THREE.MathUtils.degToRad(e.out), round = e.shape === 'round', x0 = (round ? 0.72 : 0.56) * m.wx, low = Math.max(0, Math.min(1, (e.out - 55) / 25)), y0 = (round ? 0.5 : 0.6 - 0.24 * low) * m.hy - (e.out > 60 ? Math.max(0, w - 0.6 * m.hy) * 0.85 : 0), z0 = (-0.14 - 0.12 * low) * m.skull, sx = Math.sin(a), cy = Math.cos(a), thick = Math.max(w * 0.2, m.long * 0.011);
  const at = (f: number, dx = 0, dz = 0): V3 => [x0 + sx * L * f + dx, y0 + cy * L * f, z0 + dz];
  if (e.shape === 'hanging') {
    const way: V3[] = [[x0 * 0.9, y0 * 0.9, z0], [x0 + 0.24 * L + w * 0.3, y0 + 0.02 * L, z0 + 0.06 * L], [x0 + 0.34 * L + w * 0.35, y0 - 0.38 * L, z0 + 0.14 * L], [x0 + 0.26 * L + w * 0.3, y0 - 0.86 * L, z0 + 0.16 * L]];
    return [{ path: way, r: [[thick * 1.8, w * 0.7], [thick * 1.5, w * 0.95], [thick, w * 1.05], [thick * 0.7, w * 0.5]], up: [0, 0.3, 1], mirror: true, blend: thick * 1.6 }];
  }
  if (e.shape === 'fan') {
    // A sheet of skin as tall as the head and more, hung along the side of it: straight along the top, full in the middle, drawn down to a lobe. `out`: how far it stands off, 90 straight to the side.
    const W = e.wide * m.H, D = new THREE.Vector3(sx, 0, -Math.max(0, cy)).normalize(), N = new THREE.Vector3(-D.z, 0, D.x), P = (f: number, y: number, n = 0): V3 => [0.74 * m.wx + D.x * W * f + N.x * W * n, Math.min(0.34 * m.hy, 1.16 * m.hy - 0.46 * L) + y * L, z0 + D.z * W * f + N.z * W * n], t = Math.max(0.018 * L, m.long * 0.012), up = N.toArray() as V3;
    return [
      { path: [P(-0.12, -0.02), P(0.1, 0.01, 0.03), P(0.3, 0.03, 0.06), P(0.5, 0.04, 0.07), P(0.7, 0.02, 0.05), P(0.87, -0.03, 0), P(1, -0.09, -0.06)], r: [[0.2 * L, t * 1.9], [0.29 * L, t * 1.6], [0.365 * L, t * 1.4], [0.4 * L, t * 1.3], [0.37 * L, t * 1.2], [0.27 * L, t * 1.1], [0.09 * L, t]], up, mirror: true, blend: t * 2.4 },
      { path: [P(0.42, -0.1, 0.06), P(0.42, -0.28, 0.07), P(0.38, -0.44, 0.07), P(0.32, -0.58, 0.06), P(0.26, -0.69, 0.05)], r: [[0.4 * W, t * 1.1], [0.36 * W, t], [0.27 * W, t], [0.16 * W, t * 0.9], [0.05 * W, t * 0.8]], up, mirror: true, blend: 0.16 * W },
      // Its rim all the way round, turned over forwards along the top: a sheet that thins to nothing has a torn edge.
      { path: ([[0, 0.21, 0.03], [0.14, 0.33, 0.06], [0.32, 0.42, 0.08], [0.5, 0.46, 0.09], [0.7, 0.4, 0.06], [0.86, 0.27, 0.02], [0.97, 0.06, -0.04], [0.99, -0.11, -0.06], [0.93, -0.26, -0.02], [0.8, -0.36, 0.03], [0.64, -0.45, 0.05], [0.48, -0.58, 0.06], [0.3, -0.7, 0.05], [0.19, -0.64, 0.05], [0.1, -0.45, 0.05], [0.02, -0.26, 0.03]] as V3[]).map(q => P(...q)), r: [1.6, 2, 2.2, 2.2, 2, 1.8, 1.6, 1.5, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4, 1.5].map(q => q * t), mirror: true, blend: t * 2.6 },
    ];
  }
  // An ear is a cup and no blade: from wherever it is seen it is broad. It opens forwards and a little to its own side; one that stands out level opens forwards.
  const yaw = THREE.MathUtils.degToRad(({ pointed: 24, round: 14, leaf: 38, long: 30 } as Record<string, number>)[e.shape] * Math.max(0, Math.min(1, (88 - e.out) / 40))), nx = Math.sin(yaw), nz = Math.cos(yaw), way: V3 = [nx, 0, nz], T = Math.max(w * ({ pointed: 0.66, round: 0.5, leaf: 0.6, long: 0.72 } as Record<string, number>)[e.shape], m.long * 0.024);
  const wide: Record<string, number[]> = { pointed: [0.8, 1, 0.66, 0.08], round: [0.85, 1.08, 1.02, 0.5], leaf: [0.5, 0.96, 0.84, 0.12], long: [0.5, 0.9, 1, 0.3] }, k = wide[e.shape], stops = [-0.12, 0.3, 0.68, 1];
  const out: Mass[] = [{ path: stops.map(f => at(f, 0, f < 0 ? 0 : -L * 0.05 * f)), r: k.map((q, i) => [w * q, T * [1.05, 0.94, 0.66, 0.24][i]] as [number, number]), up: way, mirror: true, blend: T * 0.7 }];
  // The hollow, and what lines it.
  out.push({ path: stops.slice(1).map((f, i) => at([0.14, 0.52, 0.93][i], sx * 0.02 * L + nx * T * [0.6, 0.56, 0.36][i], nz * T * [0.6, 0.56, 0.36][i] - L * 0.05 * f)), r: [k[1] * 0.62, k[2] * 0.76, k[3] * 0.5].map((q, i) => [w * q, T * [0.76, 0.66, 0.34][i]] as [number, number]), up: way, cut: true, mirror: true, blend: T * 0.12, color: inside });
  return out;
}

/** An eye's own picture: white at the corners, a rim, an iris with its rays, a pupil. Drawn once for each kind. */
function irisPicture(e: Eyes): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, q = new THREE.Color(e.color), hsl = { h: 0, s: 0, l: 0 }; q.getHSL(hsl, THREE.SRGBColorSpace); const tone = (l: number, s = 1) => `hsl(${hsl.h * 360} ${Math.min(100, hsl.s * 100 * s)}% ${Math.max(0, Math.min(100, hsl.l * 100 * l))}%)`, M = N / 2, R = N * 0.45;
  g.fillStyle = '#17100c'; g.fillRect(0, 0, N, N); const w = g.createRadialGradient(M, M, R * 0.2, M, M, R); w.addColorStop(0, tone(0.62)); w.addColorStop(0.5, tone(1.12)); w.addColorStop(0.82, tone(0.9)); w.addColorStop(1, tone(0.28)); g.fillStyle = w; g.beginPath(); g.arc(M, M, R, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = (i * 2.399963) % (2 * Math.PI), l = 0.8 + 0.55 * ((i * 37) % 11) / 10; g.strokeStyle = tone(l, 1.1); g.globalAlpha = 0.34; g.lineWidth = 1.4; g.beginPath(); g.moveTo(M + Math.cos(a) * R * 0.34, M + Math.sin(a) * R * 0.34); g.lineTo(M + Math.cos(a) * R * 0.92, M + Math.sin(a) * R * 0.92); g.stroke(); } g.globalAlpha = 1;
  g.fillStyle = '#050404'; g.beginPath(); if (e.pupil === 'slit') g.ellipse(M, M, R * 0.17, R * 0.8, 0, 0, 7); else if (e.pupil === 'bar') g.ellipse(M, M, R * 0.62, R * 0.27, 0, 0, 7); else g.arc(M, M, R * (e.pupil === 'all' ? 0.9 : 0.54), 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** The lids: shells over the top and the bottom of the ball, which is what makes a look calm and not startled. */
function lids(r: number, c: THREE.Vector3, X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3, color: number, shut = 0): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], k = new THREE.Color(color), U = 22, V = 7;
  for (const [from0, to, R] of [[33, 92, 1.06], [-38, -92, 1.04]] as const) {
    // Asleep, the upper lid comes down over the ball to meet the lower one, in a line that hangs a little.
    const from = from0 + (from0 > 0 ? (-20 - from0) * shut : (-26 - from0) * shut);
    const o = pos.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = THREE.MathUtils.degToRad(-105 + (210 * i) / U), bow = Math.cos(a * 0.86), e = THREE.MathUtils.degToRad(from * (0.35 + 0.65 * Math.max(0, bow)) + ((to - from * (0.35 + 0.65 * Math.max(0, bow))) * j) / V), q = R * r * (j === 0 ? 0.985 : 1), p = c.clone().addScaledVector(X, Math.sin(a) * Math.cos(e) * q).addScaledVector(Y, Math.sin(e) * q).addScaledVector(Z, Math.cos(a) * Math.cos(e) * q), s = j === 0 ? 0.35 - 0.24 * shut : j === 1 && shut > 0.5 ? 0.5 : 0.82 + 0.3 * (j / V); pos.push(p.x, p.y, p.z); col.push(k.r * s, k.g * s, k.b * s); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const p = o + j * (U + 1) + i, q = p + U + 1; if (from0 > 0) idx.push(p, p + 1, q, p + 1, q + 1, q); else idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export interface Eyeball { ball: THREE.BufferGeometry; map: THREE.CanvasTexture; rims: THREE.BufferGeometry[]; bare: { at: V3; r: number }[]; at: V3[] }
/** Eyes put where the skin is: half sunk, with a dark rim that lies on the skin all round and an upper lid that shades them. */
export function eyesOn(skin: THREE.BufferGeometry, e: Eyes, m: Measures, strands: (l: { path: V3[]; r: number | number[]; color?: number }[], o: { sides: number; steps: number }) => THREE.BufferGeometry, lid: number, clear = 0, shut = 0, /** Half the eye's width as a share of the head's length: larger the smaller the animal. */ share = e.side > 55 ? 0.046 : 0.058): Eyeball {
  const bvh = new MeshBVH(skin.clone(), { indirect: true }), r = e.size * m.long * share, a = THREE.MathUtils.degToRad(e.side), balls: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [], bare: { at: V3; r: number }[] = [], at: V3[] = [], P = skin.getAttribute('position'), I = skin.index!;
  for (const s of [1, -1]) {
    const look = new THREE.Vector3(s * Math.sin(a), 0.1, Math.cos(a)).normalize(), high = Math.min(1, Math.max(0, (e.side - 40) / 30)), mid = new THREE.Vector3(s * (0.34 - 0.14 * high) * m.wx, (0.14 + 0.17 * high) * m.hy, (EYE_AT - 0.04 * high) * m.skull), ray = new THREE.Ray(mid.clone().addScaledVector(look, m.long * 2), look.clone().negate()), hit = bvh.raycastFirst(ray, THREE.DoubleSide); if (!hit) continue;
    const A = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex!)), B = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 1)), C = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 2)), n = B.sub(A).cross(C.sub(A)).normalize(); if (n.dot(look) < 0) n.negate(); const gaze = look.clone().lerp(n, 0.35).normalize(), c = hit.point.clone().addScaledVector(gaze, -r * (0.42 + 0.34 * shut));   // a closed eye is a low swelling with a line across it
    const g = new THREE.SphereGeometry(r, 40, 28), uv = g.getAttribute('uv'), q = g.getAttribute('position'); g.rotateY(-Math.PI / 2);
    // The picture is laid on from the front: +Z of the ball is where it looks.
    for (let i = 0; i < q.count; i++) uv.setXY(i, 0.5 + (q.getX(i) / r) * 0.5 * (q.getZ(i) >= 0 ? 1 : 0.02), 0.5 + (q.getY(i) / r) * 0.5 * (q.getZ(i) >= 0 ? 1 : 0.02));
    const X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), gaze).normalize(), Y = new THREE.Vector3().crossVectors(gaze, X);
    // The lids lie where the skull has them; the pupil looks further ahead than that, or a face seen from the front looks past everybody.
    const to = gaze.clone().lerp(new THREE.Vector3(0, 0.02, 1), e.side < 50 ? 0.5 : 0.22).normalize(), Xi = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), to).normalize(); g.applyMatrix4(new THREE.Matrix4().makeBasis(Xi, new THREE.Vector3().crossVectors(to, Xi), to).setPosition(c)); balls.push(g);
    // An almond round it, its inner corner a little lower, each point of it laid on the skin or on the ball, whichever stands out further.
    const ring = (k: number, from: number, to: number, out: number, steps: number): V3[] => Array.from({ length: steps + 1 }, (_, i) => { const t = THREE.MathUtils.degToRad(from + ((to - from) * i) / steps), inner = -s, x = Math.cos(t) * r * 1.16 * k, y = Math.sin(t) * r * (Math.sin(t) > 0 ? 0.62 : 0.6) * k - (x * inner > 0 ? 0.12 : -0.06) * Math.abs(x), p = c.clone().addScaledVector(X, x).addScaledVector(Y, y), f = Math.sqrt(Math.max(0, r * r - x * x - y * y)), on = p.clone().addScaledVector(gaze, f + r * out), h = bvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(gaze, r * 4), gaze.clone().negate()), THREE.DoubleSide); if (h && h.point.clone().sub(p).dot(gaze) > f && h.point.distanceTo(p) < r * 3) on.copy(h.point).addScaledVector(gaze, r * out); return on.toArray() as V3; });
    rims.push(strands([shut > 0.5 ? { path: Array.from({ length: 13 }, (_, i): V3 => { const t = i / 12 - 0.5, x = t * 2.3 * r, y = (-0.3 + 1.1 * t * t) * r, p = c.clone().addScaledVector(X, x).addScaledVector(Y, y), h = bvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(gaze, r * 4), gaze.clone().negate()), THREE.DoubleSide), f = Math.sqrt(Math.max(0, (1.06 * r) ** 2 - x * x - y * y)), out = Math.max(f, h ? h.point.clone().sub(p).dot(gaze) : 0); return p.addScaledVector(gaze, out + clear * 0.5 + 0.03 * r).toArray() as V3; }), r: [0.02, 0.06, 0.085, 0.085, 0.085, 0.06, 0.02].map(q => q * r), color: 0x140d0a } : { path: ring(1, 0, 360, 0.03, 28), r: r * 0.085, color: 0x140d0a }], { sides: 8, steps: 56 }), lids(r, c, X, Y, gaze, lid, shut));
    bare.push({ at: c.toArray() as V3, r: (r * 1.42 + clear) * (shut > 0.5 ? 0.62 : 1) }); at.push(c.toArray() as V3);
  }
  const all = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = []; for (const g of balls) { const o = pos.length / 3; pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); uvs.push(...g.getAttribute('uv').array); idx.push(...Array.from(g.index!.array, v => v + o)); }
  all.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); all.setIndex(idx); return { ball: all, map: irisPicture(e), rims, bare, at };
}
