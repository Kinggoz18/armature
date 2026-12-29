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
  turn: number; nod: number; tilt: number; /** The corners of its mouth, down to up: -1 to 1. */ smile?: number;
}
export const EARS = ['pointed', 'round', 'leaf', 'long', 'hanging', 'fan', 'none'] as const;
export interface Ears { shape: (typeof EARS)[number]; length: number; wide: number; /** Degrees out from upright. */ out: number; /** A pencil of long hairs at the tip, so long in heights: a lynx's, a red squirrel's. */ tuft?: number }
export interface Eyes { /** What it feels, in its lids: degrees their outer corners stand higher or lower, and how far they are open above and below. */ mood?: { slant: number; up: number; low: number }; /** Two on nearly everything; one, or a third over the others. */ count?: number; /** Closed, as in sleep. */ closed?: boolean; size: number; color: string; pupil: 'round' | 'slit' | 'bar' | 'all'; /** Where they look, in degrees from straight ahead: 25 for a hunter, 75 for what is hunted. */ side: number }
export interface Measures { wx: number; hy: number; skull: number; long: number; nose: number; H: number }

export const measuresOf = (h: Head, H: number): Measures => { const long = h.length * H, skull = (1 - h.muzzle) * long; return { wx: (h.wide * H) / 2, hy: (h.deep * H) / 2, skull, long, nose: 0.5 * skull + h.muzzle * long, H }; };
/** How far below the middle of the skull the end of the muzzle is carried, as a share of half its depth: seen from the front a nose is well below the eyes. */
/** How far ahead of the middle of the skull the eyes are, as a share of the skull: from the eye to the nose is about as far as the muzzle is long, measured on cats, dogs and cattle alike. */
export const EYE_AT = 0.4;
export const tipOf = (h: Head): number => -(0.36 + 0.16 * h.stop);
export function headMasses(h: Head, m: Measures, leather: boolean, open = 0, /** The end of its snout is a flat round plate. */ disc = false, /** How full the pads are that its whiskers grow from. */ pad = 1): Mass[] {
  const { wx, hy, skull, long, nose } = m, sn = h.snout, root = 0.3 * skull, mid = root + (nose - root) * 0.55, drop = 0.1 + 0.3 * h.stop, tipY = tipOf(h) * hy, hunts = leather && h.muzzle > 0.36, r0: [number, number] = [0.62 * wx, 0.66 * hy], r1: [number, number] = [Math.max(0.6 * wx * (0.3 + 0.7 * sn), 1e-4), 0.62 * hy * (0.3 + 0.7 * sn) * (leather || disc ? 1 : 0.93)], /* a muzzle that is broad to crop grass is broad and not deep: as deep as wide it was a sock */ low = leather || disc ? 1 : 0.84, r2: [number, number] = [0.6 * wx * sn, 0.6 * hy * sn * low], list: Mass[] = [
    { at: [0, 0, -0.04 * skull], size: [wx * 0.98, hy * 0.96, 0.54 * skull] },
    { at: [0, (0.3 - 0.06 * h.stop) * hy, 0.2 * skull], size: [0.74 * wx, 0.58 * hy, 0.34 * skull], blend: 0.2 * wx },
    // The muzzle: its body, the straight line of its bridge, and the lower jaw under it.
    { path: [[0, -0.04 * hy, root], [0, (-drop * 0.5 - 0.06) * hy, mid], [0, tipY, nose - r2[1] * 0.7]], r: [r0, r1, r2], blend: 0.3 * wx },
    // On a hunter's long face it begins below the forehead, before the eyes, and runs on level with it: a face that slopes from the crown to the nose in one line is a deer's.
    { path: hunts ? [[0, (0.3 - 0.52 * h.stop) * hy, 0.5 * skull], [0, (0.16 - 0.44 * h.stop) * hy, mid], [0, tipY + r2[1] * 0.56, nose - r2[1] * 0.62]] : [[0, (0.42 - 0.34 * h.stop) * hy, 0.36 * skull], [0, (0.26 - 0.3 * h.stop) * hy, mid], [0, tipY + r2[1] * 0.5, nose - r2[1] * 0.7]], r: hunts ? [0.4 * wx, 0.36 * wx * (0.4 + 0.6 * sn), 0.4 * wx * sn] : [0.3 * wx, 0.24 * wx * (0.5 + 0.5 * sn), 0.3 * wx * sn], blend: 0.16 * wx },
    { path: ([[0, -0.52 * hy, 0.02 * skull], [0, -0.58 * hy, root], [0, tipY - 0.62 * r2[1], nose - (disc ? 0.1 * long + 0.45 * wx * sn : 0.1 * long)]] as V3[]).map(p => dropped(p, m, open)), r: open > 2 ? [[0.62 * wx, 0.34 * hy * h.jaw], [0.52 * wx * (0.6 + 0.4 * sn), 0.27 * hy * h.jaw], [0.5 * wx * sn, 0.34 * hy * sn]] : [[0.52 * wx, 0.26 * hy * h.jaw], [0.4 * wx * (0.6 + 0.4 * sn), 0.2 * hy * h.jaw], [0.4 * wx * sn, 0.3 * hy * sn]], blend: 0.14 * wx },
    // The corner of an open mouth, where the cheek stretches from one jaw to the other.
    ...(open > 2 ? [{ path: [[0.56 * wx, -0.3 * hy, root * 0.7], [0.54 * wx, -0.62 * hy, root * 0.6]] as V3[], r: [[0.16 * wx, 0.3 * hy], [0.16 * wx, 0.3 * hy]] as [number, number][], mirror: true, blend: 0.16 * wx }] : []),
    // Cheeks: the muscle of the jaw behind, the bone under the eye before.
    // What chews all day has the broad flat cheek and the deep jaw for it, right back under the ear.
    { at: [0.5 * wx, (leather || disc ? -0.4 : -0.47) * hy, (leather || disc ? 0.02 : 0.06) * skull], size: [0.42 * wx, (leather || disc ? 0.5 : 0.6) * hy * (0.7 + 0.3 * h.jaw), (leather || disc ? 0.36 : 0.44) * skull], mirror: true, blend: 0.22 * wx },
    { at: [0.52 * wx, -0.1 * hy, 0.33 * skull], size: [0.32 * wx, 0.3 * hy, 0.24 * skull], mirror: true, blend: 0.18 * wx },
    { at: [0.42 * wx, 0.36 * hy, 0.38 * skull], size: [0.26 * wx * h.brow, 0.16 * hy * h.brow, 0.17 * skull], turn: [0, 24, -16], mirror: true, blend: 0.12 * wx },
  ];
  // The muzzle's end: the pads that whiskers grow from, or the lips of what grazes. Without them a muzzle runs out in a point.
  if (disc) list.push({ at: [0, tipY - 0.86 * r2[1], nose - 0.2 * long], size: [0.6 * r2[0], 0.42 * r2[1], 0.12 * long], blend: 0.05 * long });
  else if (leather) list.push({ at: [(0.46 + 0.16 * (pad - 1)) * r2[0], tipY - (0.16 + 0.1 * (pad - 1)) * r2[1], nose - (0.125 - 0.05 * (pad - 1)) * long], size: [0.68 * pad * r2[0], 0.8 * (0.5 + 0.5 * pad) * r2[1], 0.11 * long], mirror: true, blend: 0.045 * long });
  else list.push({ at: [0, tipY - 0.06 * r2[1], nose - 0.075 * long], size: [1.04 * r2[0], 0.98 * r2[1], 0.09 * long], blend: 0.06 * long }, { at: [0.5 * r2[0], tipY + 0.28 * r2[1], nose - 0.07 * long], size: [0.44 * r2[0], 0.5 * r2[1], 0.08 * long], mirror: true, blend: 0.04 * long }, { at: [0, tipY - 0.98 * r2[1], nose - 0.12 * long], size: [0.62 * r2[0], 0.36 * r2[1], 0.08 * long], blend: 0.035 * long });
  if (disc) { const q = 0.56 * (r2[0] + r2[1]), y = tipY + 0.12 * q; list.push({ path: [[0, y, nose - 0.16 * long], [0, y, nose - 0.03 * long], [0, y + 0.02 * q, nose + 0.012 * long]], r: [0.86 * q, 0.9 * q, 1.02 * q], blend: 0.03 * long }, /* flat in front: all of the round end is taken off, however broad it is */ { at: [0, y, nose + 0.018 * long + 0.8 * q + 0.03 * long], size: [2 * q, 2 * q, 0.8 * q + 0.03 * long], turn: [-8, 0, 0], cut: true, square: 1, blend: 0.012 * long }, { at: [0.36 * q, y + 0.02 * q, nose + 0.02 * long], size: [0.19 * q, 0.28 * q, 0.05 * long], turn: [0, 0, -14], cut: true, mirror: true, blend: 0.008 * long, color: 0x4a2320 }); }
  if (leather && open <= 2) list.push({ path: [[0, tipY + 0.4 * r2[1], nose - 0.004 * long], [0, tipY - 0.4 * r2[1], nose - 0.012 * long]], r: 0.014 * long, cut: true, blend: 0.012 * long, color: 0x2a1d18 });
  // The mouth, cut along both sides under the lip, and the nostrils.
  const line = mouthLine(h, m);
  if (open > 2) {
    // An open mouth: what lies between the jaws is taken out, dark red. The upper jaw keeps its shape down to the lip; the lower one hangs.
    const c = (k: number) => cavity(h, m, open, k); list.push({ path: [c(0.12).mid, c(0.4).mid, c(0.8).mid, c(1.14).mid], r: [0.12, 0.4, 0.8, 1.14].map(k => [c(k).half, c(k).gap] as [number, number]), cut: true, blend: 0.012 * long, color: 0x5c1f1b });
  } else list.push({ path: line, r: [0.011 * long, 0.013 * long, 0.011 * long, 0.005 * long], cut: true, mirror: true, blend: 0.004 * long, color: 0x120c0a });
  if (!leather && !disc) list.push({ at: [r2[0] * 0.55, tipY + r2[1] * 0.24, nose - r2[1] * 0.05], size: [0.13 * wx * sn + 0.02 * wx, 0.17 * hy * sn, 0.05 * long], turn: [0, 24, 26], cut: true, mirror: true, blend: 0.01 * long, color: 0x0f0a09 });
  return list;
}
/** Where the lips of a closed mouth meet on one side, from the front back to its corner. */
function mouthLine(h: Head, m: Measures): V3[] {
  const { wx, hy, long, nose } = m, sn = h.snout, root = 0.3 * m.skull, mid = root + (nose - root) * 0.55, r1x = Math.max(0.6 * wx * (0.3 + 0.7 * sn), 1e-4), r2x = 0.6 * wx * sn, lip = tipOf(h) * hy - 0.34 * 0.6 * hy * sn, smile = h.smile ?? 0;
  return [[0.02 * wx, lip - 0.02 * hy, nose + 0.02 * long], [r2x * 0.92, lip - 0.05 * hy, nose - 0.05 * long], [r1x * 1.02, (-0.36 - 0.1 * h.stop + 0.05 * smile) * hy, mid], [(0.55 + 0.06 * Math.abs(smile)) * wx, (-0.34 + 0.34 * smile) * hy, root + (nose - root) * 0.12]];
}
/** The dark bare edges of the lips, laid on the skin where the mouth is: a cut alone is finer than the skin can follow and is lost among the hairs. With them, where no hair is to grow. */
export function lipsOn(skin: THREE.BufferGeometry, h: Head, m: Measures): { strands: { path: V3[]; r: number[]; color: number }[]; bare: { at: V3; r: number }[] } {
  const bvh = new MeshBVH(skin.clone(), { indirect: true }), line = mouthLine(h, m), P = skin.getAttribute('position'), I = skin.index!, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), r1y = 0.62 * m.hy * (0.3 + 0.7 * h.snout);
  const dense = new THREE.CatmullRomCurve3(line.map(p => new THREE.Vector3(...p))).getPoints(18).slice(0, 16) /* the far end of the cut is a crease in the cheek, with no lip to it */, both = [...dense.slice(1).reverse().map(p => new THREE.Vector3(-p.x, p.y, p.z)), ...dense];
  // Each point is found from outside, looking in towards the middle of the muzzle.
  const at = both.map(p => { const axis = new THREE.Vector3(0, p.y + 0.15 * r1y, Math.min(p.z, m.nose - 0.12 * m.long)), way = p.clone().sub(axis).normalize(), hit = bvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(way, m.long), way.clone().negate()), THREE.DoubleSide); if (!hit) return p.toArray() as V3; const n = A.fromBufferAttribute(P, I.getX(3 * hit.faceIndex!)), b = B.fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 1)).sub(n), c = C.fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 2)).sub(n), f = b.cross(c).normalize(); if (f.dot(way) < 0) f.negate(); return hit.point.clone().addScaledVector(f, -0.002 * m.long) /* half sunk, or it is a cord laid on the face */.toArray() as V3; });
  const half = (at.length - 1) / 2;
  return { strands: [0, 1].map(k => { const path = k ? at.slice(half) : at.slice(0, half + 1).reverse(); return { path, r: path.map((_, i) => m.long * (0.0115 - 0.0095 * (i / half) ** 1.6)), color: 0x241614 }; }), bare: at.map(p => ({ at: p, r: 0.024 * m.long })) };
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
  return [{ at: [0, y + 0.2 * t, z - 0.02 * t], size: [0.56 * w, 0.27 * t, 0.42 * t] }, { at: [0, y - 0.26 * t, z + 0.03 * t], size: [0.25 * w, 0.42 * t, 0.34 * t], blend: 0.22 * t }, { at: [0.36 * w, y + 0.03 * t, z + 0.06 * t], size: [0.29 * w, 0.29 * t, 0.32 * t], mirror: true, blend: 0.16 * t },
    // Each nostril has a wing that rolls round it from above and outside: its lit edge and the dark under it are what show an opening in black leather.
    { path: [[0.17 * w, y + 0.2 * t, z + 0.37 * t], [0.41 * w, y + 0.24 * t, z + 0.34 * t], [0.57 * w, y + 0.06 * t, z + 0.24 * t], [0.52 * w, y - 0.19 * t, z + 0.22 * t]], r: [0.065 * t, 0.085 * t, 0.075 * t, 0.045 * t], mirror: true, blend: 0.04 * t },
    // Behind each there is leather to its bottom, or one that stands out past the muzzle is looked through.
    { at: [0.3 * w, y - 0.02 * t, z - 0.02 * t], size: [0.27 * w, 0.27 * t, 0.3 * t], mirror: true, blend: 0.08 * t },
    { at: [0.32 * w, y + 0.01 * t, z + 0.44 * t], size: [0.17 * w, 0.18 * t, 0.28 * t], turn: [0, 20, 28], cut: true, mirror: true, blend: 0.02 * t, color: 0x020101 }, { path: [[0.36 * w, y - 0.04 * t, z + 0.36 * t], [0.55 * w, y - 0.19 * t, z + 0.27 * t]], r: [0.085 * w, 0.025 * w], cut: true, mirror: true, blend: 0.02 * t, color: 0x050404 }, { path: [[0, y - 0.05 * t, z + 0.44 * t], [0, y - 0.66 * t, z + 0.36 * t]], r: 0.03 * w, cut: true, blend: 0.02 * t }];
}
/** A shield of bone that stands up behind the head and out to both sides of it, scalloped along its edge. */
export function frillMasses(f: { length: number }, m: Measures): Mass[] {
  const L = f.length * m.H, y0 = 0.3 * m.hy, z0 = -0.2 * m.skull, t = Math.max(0.05 * L, m.long * 0.026), back = 0.62, at = (a: number, r: number): V3 => { const q = THREE.MathUtils.degToRad(a); return [Math.sin(q) * r * L * 0.98, y0 + Math.cos(q) * r * L * 0.8, z0 - (0.25 + 0.75 * Math.cos(q)) * back * r * L]; };
  return [...[-78, -52, -26, 0, 26, 52, 78].map((a): Mass => ({ path: [at(a, 0.1), at(a, 0.5), at(a, 0.92)], r: [[0.2 * L, t * 1.5], [0.27 * L, t * 1.1], [0.2 * L, t]], up: [0, 0.6, 0.8], blend: 0.07 * L })), ...Array.from({ length: 13 }, (_, i): Mass => { const p = at(-90 + 15 * i, 1); return { at: p, size: [0.085 * L, 0.095 * L, t * 1.3], turn: [-38, 0, -(-90 + 15 * i)], blend: 0.03 * L }; })];
}
/** Ears as part of the skin: a blade that is hollow towards the front, on a base sunk in the skull. */
export function earMasses(e: Ears, m: Measures, inside: number): Mass[] {
  if (e.shape === 'none') return []; const L = e.length * m.H, w = (e.wide * m.H) / 2, a = THREE.MathUtils.degToRad(e.out), round = e.shape === 'round', x0 = Math.max((round ? 0.72 : 0.56) * m.wx, e.shape === 'long' ? 0 : Math.min(m.wx, 0.16 * m.wx + 0.86 * w)), low = Math.max(0, Math.min(1, (e.out - 55) / 25)), y0 = (round ? 0.5 : 0.6 - 0.24 * low) * m.hy - (e.out > 60 ? Math.max(0, w - 0.6 * m.hy) * 0.85 : 0), z0 = (-0.14 - 0.12 * low) * m.skull, sx = Math.sin(a), cy = Math.cos(a);
  const at = (f: number, dx = 0, dz = 0): V3 => [x0 + sx * L * f + dx, y0 + cy * L * f, z0 + dz];
  if (e.shape === 'hanging') {
    // A flat leaf of skin: over a fold at its root it turns down, and lies along the cheek with its edge to the front.
    const t = Math.max(0.12 * w, m.long * 0.012), x = 0.66 * m.wx, y = 0.62 * m.hy, z = -0.1 * m.skull, way: V3[] = [[x * 0.84, y * 0.9, z], [m.wx * 0.98 + 0.01 * L, y + 0.03 * L, z + 0.02 * L], [m.wx * 1.1 + 0.035 * L, y - 0.28 * L, z + 0.06 * L], [m.wx * 1.09 + 0.03 * L, y - 0.66 * L, z + 0.1 * L], [m.wx * 1.03 + 0.02 * L, y - 0.95 * L, z + 0.12 * L]];
    return [{ path: way, r: [[t * 2.4, w * 0.56], [t * 1.9, w * 0.8], [t * 1.3, w * 1.02], [t * 1.15, w], [t * 0.85, w * 0.44]], up: [0, 0, 1], mirror: true, blend: t * 1.8 }];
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

/** A moustache: stiff bristles that stand close together on both pads of the snout and hang forward and down from them. `long` in metres. */
export function bristlesOf(h: Head, m: Measures, count: number, long: number, thick: number, pad: number, rnd: (i: number) => number): { path: V3[]; r: number[]; color: number }[] {
  const sn = h.snout, rx = 0.6 * m.wx * sn, ry = 0.6 * m.hy * sn, y0 = tipOf(h) * m.hy, c: V3 = [(0.46 + 0.16 * (pad - 1)) * rx, y0 - (0.16 + 0.1 * (pad - 1)) * ry, m.nose - (0.125 - 0.05 * (pad - 1)) * m.long], size: V3 = [0.68 * pad * rx, 0.8 * (0.5 + 0.5 * pad) * ry, 0.11 * m.long], list: { path: V3[]; r: number[]; color: number }[] = [];
  for (const s of [1, -1]) for (let i = 0; i < count; i++) {
    // Spread evenly over the front and the outer side of the pad, the longest to the sides.
    const row = Math.floor(i / Math.max(4, Math.round(Math.sqrt(count * 1.7)))), per = Math.max(4, Math.round(Math.sqrt(count * 1.7))), rows = Math.ceil(count / per), a = THREE.MathUtils.degToRad(-22 + (108 * ((i % per) + 0.5 * (row % 2) + 0.5 * rnd(i))) / per), e = THREE.MathUtils.degToRad(34 - (84 * (row + 0.5 * rnd(i + 90))) / rows), n: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], p: V3 = [c[0] + size[0] * n[0], c[1] + size[1] * n[1], c[2] + size[2] * n[2]], l = long * (0.62 + 0.38 * Math.sin(Math.max(0, a))) * (0.8 + 0.4 * rnd(i + 200)), d = new THREE.Vector3(n[0] * 0.75, n[1] * 0.35 - 0.62, n[2] * 0.7).normalize(), at = (k: number, drop: number): V3 => [s * (p[0] + d.x * l * k), p[1] + d.y * l * k - drop * l, p[2] + d.z * l * k];
    list.push({ path: [at(-0.06, 0), at(0.45, 0.02), at(1, 0.13)], r: [thick, thick * 0.86, thick * 0.3], color: new THREE.Color('#d9cfb8').multiplyScalar(0.72 + 0.4 * rnd(i + 400)).getHex() });
  } return list;
}
/** Where the tips of the ears are, and which way they point: for the hairs that stand on them. */
export function earTips(e: Ears, m: Measures): { at: V3; way: V3; wide: number }[] {
  if (e.shape === 'none' || e.shape === 'fan' || e.shape === 'hanging') return []; const L = e.length * m.H, w = (e.wide * m.H) / 2, a = THREE.MathUtils.degToRad(e.out), round = e.shape === 'round', x0 = Math.max((round ? 0.72 : 0.56) * m.wx, e.shape === 'long' ? 0 : Math.min(m.wx, 0.16 * m.wx + 0.86 * w)), low = Math.max(0, Math.min(1, (e.out - 55) / 25)), y0 = (round ? 0.5 : 0.6 - 0.24 * low) * m.hy - (e.out > 60 ? Math.max(0, w - 0.6 * m.hy) * 0.85 : 0), z0 = (-0.14 - 0.12 * low) * m.skull;
  return [1, -1].map(s => ({ at: [s * (x0 + Math.sin(a) * L * 0.95), y0 + Math.cos(a) * L * 0.95, z0 - 0.05 * L] as V3, way: [s * Math.sin(a), Math.cos(a), -0.16] as V3, wide: w * 0.3 }));
}
/** An eye's own picture: white at the corners, a rim, an iris with its rays, a pupil. Drawn once for each kind. */
function irisPicture(e: Eyes): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, q = new THREE.Color(e.color), hsl = { h: 0, s: 0, l: 0 }; q.getHSL(hsl, THREE.SRGBColorSpace); const tone = (l: number, s = 1) => `hsl(${hsl.h * 360} ${Math.min(100, hsl.s * 100 * s)}% ${Math.max(0, Math.min(100, hsl.l * 100 * l))}%)`, M = N / 2, R = N * 0.45;
  g.fillStyle = '#17100c'; g.fillRect(0, 0, N, N); const w = g.createRadialGradient(M, M, R * 0.2, M, M, R); w.addColorStop(0, tone(0.62)); w.addColorStop(0.5, tone(1.12)); w.addColorStop(0.82, tone(0.9)); w.addColorStop(1, tone(0.28)); g.fillStyle = w; g.beginPath(); g.arc(M, M, R, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = (i * 2.399963) % (2 * Math.PI), l = 0.8 + 0.55 * ((i * 37) % 11) / 10; g.strokeStyle = tone(l, 1.1); g.globalAlpha = 0.34; g.lineWidth = 1.4; g.beginPath(); g.moveTo(M + Math.cos(a) * R * 0.34, M + Math.sin(a) * R * 0.34); g.lineTo(M + Math.cos(a) * R * 0.92, M + Math.sin(a) * R * 0.92); g.stroke(); } g.globalAlpha = 1;
  g.fillStyle = '#050404'; g.beginPath(); if (e.pupil === 'slit') g.ellipse(M, M, R * 0.17, R * 0.8, 0, 0, 7); else if (e.pupil === 'bar') g.ellipse(M, M, R * 0.62, R * 0.27, 0, 0, 7); else g.arc(M, M, R * (e.pupil === 'all' ? 0.9 : 0.54), 0, 7); g.fill();
  // The shade the upper lid and its lashes throw: lit evenly all over, an eye is a bead.
  const lid = g.createLinearGradient(0, M - R, 0, M + R * 0.15); lid.addColorStop(0, 'rgba(6,4,3,0.85)'); lid.addColorStop(1, 'rgba(6,4,3,0)'); g.fillStyle = lid; g.fillRect(0, 0, N, M + R * 0.15);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** The opening of an eye, in half widths of the ball: long and pointed on a hunter, rounder on what is hunted, a bead on what is small. Seen from in front, x to the outer corner. */
interface Slit { wide: number; up: number; low: number; /** How pointed its corners are. */ sharp: number; /** Degrees that the outer corner stands higher. */ slant: number }
const slitOf = (e: Eyes, share: number): Slit => { const s = slitFor(e, share), k = e.mood; return k ? { ...s, slant: s.slant + k.slant, up: Math.max(0.1, Math.min(0.97, s.up * k.up)), low: Math.max(0.1, Math.min(0.94, s.low * k.low)) } : s; }, slitFor = (e: Eyes, share: number): Slit => (share > 0.07 || (e.pupil === 'all' && share > 0.06) ? { wide: 0.95, up: 0.86, low: 0.8, sharp: 0.05, slant: 4 } : e.pupil === 'slit' ? { wide: 0.98, up: 0.76, low: 0.68, sharp: 0.22, slant: 13 } : e.side < 48 ? { wide: 0.99, up: 0.66, low: 0.56, sharp: 0.34, slant: 9 } : { wide: 0.98, up: 0.74, low: 0.64, sharp: 0.18, slant: 3 });
export interface Eyeball { ball: THREE.BufferGeometry; map: THREE.CanvasTexture; rims: THREE.BufferGeometry[]; bare: { at: V3; r: number }[]; at: V3[]; /** Long hairs along the upper lids, as cattle and camels have. */ lashes: { path: V3[]; r: number[]; color: number }[] }
/** Eyes put where the skin is: half sunk, and round each the lid: a thin dark margin on the ball, a fold of skin over it, and so out on to the face, in one surface and in the
 * colour the face has there. A ring that lay about the ball was a pair of spectacles. */
export function eyesOn(skin: THREE.BufferGeometry, e: Eyes, m: Measures, lid: number, clear = 0, shut = 0, lashed = false, /** Half the eye's width as a share of the head's length: larger the smaller the animal. */ share = e.side > 55 ? 0.046 : 0.058): Eyeball {
  const bvh = new MeshBVH(skin.clone(), { indirect: true }), r = e.size * m.long * share, a = THREE.MathUtils.degToRad(e.side), balls: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [], bare: { at: V3; r: number }[] = [], at: V3[] = [], lashes: Eyeball['lashes'] = [], P = skin.getAttribute('position'), I = skin.index!, K = skin.getAttribute('color'), slit = slitOf(e, share), sunk = slit.sharp > 0.3 ? 0.5 : 0.42, own = new THREE.Color(lid);
  // Each by its side, how far out it is (0: in the middle), and how much higher than the others.
  for (const [s, off, over] of (e.count === 1 ? [[1, 0, 0.1]] : (e.count ?? 2) >= 3 ? [[1, 1, 0], [-1, 1, 0], [1, 0, 0.62], ...((e.count ?? 0) >= 4 ? [[1, 0.8, 0.5], [-1, 0.8, 0.5]] : [])].filter((_, i) => e.count !== 4 || i !== 2) : [[1, 1, 0], [-1, 1, 0]]) as [1 | -1, number, number][]) {
    const look = new THREE.Vector3(s * Math.sin(a * off), 0.1 + 0.5 * over, Math.cos(a * off)).normalize(), high = Math.min(1, Math.max(0, (e.side - 40) / 30)), mid = new THREE.Vector3(s * off * (0.34 - 0.14 * high) * m.wx, (0.14 + 0.17 * high + 0.4 * over) * m.hy, (EYE_AT - 0.04 * high) * m.skull), ray = new THREE.Ray(mid.clone().addScaledVector(look, m.long * 2), look.clone().negate()), hit = bvh.raycastFirst(ray, THREE.DoubleSide); if (!hit) continue;
    const A = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex!)), B = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 1)), C = new THREE.Vector3().fromBufferAttribute(P, I.getX(3 * hit.faceIndex! + 2)), n = B.sub(A).cross(C.sub(A)).normalize(); if (n.dot(look) < 0) n.negate(); const gaze = look.clone().lerp(n, 0.35).normalize(), c = hit.point.clone().addScaledVector(gaze, -r * (sunk + 0.3 * shut));   // a closed eye is a low swelling with a line across it
    const g = new THREE.SphereGeometry(r, 40, 28), uv = g.getAttribute('uv'), q = g.getAttribute('position'); g.rotateY(-Math.PI / 2);
    // The picture is laid on from the front: +Z of the ball is where it looks.
    for (let i = 0; i < q.count; i++) uv.setXY(i, 0.5 + (q.getX(i) / r) * 0.5 * (q.getZ(i) >= 0 ? 1 : 0.02), 0.5 + (q.getY(i) / r) * 0.5 * (q.getZ(i) >= 0 ? 1 : 0.02));
    const X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), gaze).normalize(), Y = new THREE.Vector3().crossVectors(gaze, X);
    // The lids lie where the skull has them; the pupil looks further ahead than that, or a face seen from the front looks past everybody.
    const to = gaze.clone().lerp(new THREE.Vector3(0, 0.02, 1), e.side < 50 ? 0.5 : 0.22).normalize(), Xi = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), to).normalize(); g.applyMatrix4(new THREE.Matrix4().makeBasis(Xi, new THREE.Vector3().crossVectors(to, Xi), to).setPosition(c)); balls.push(g);
    // The surface of the lid, ring by ring outwards: how far from the edge of the opening, how high over the ball, and how much of its colour is the face's.
    const N = 44, tan = Math.tan(THREE.MathUtils.degToRad(slit.slant)), edge = (i: number): [number, number] => { const t = (i / N) * 2 * Math.PI, q = Math.sin(t), /* the corner towards the nose runs on a little, down to where the tears go */ tear = Math.max(0, -Math.cos(t)) ** 6, x = Math.cos(t) * slit.wide * (1 + 0.06 * shut) - 0.17 * tear, y = q * (q > 0 ? slit.up : slit.low) * Math.abs(q) ** slit.sharp; return [x, (y * (1 - shut) + (-0.3 + 0.24 * x * x) * shut) + x * tan - 0.09 * tear * (1 - shut)]; };
    const wetRim = new THREE.Color(0x6e3b36), face = new THREE.Color(), height = (x: number, y: number): number | null => { const p = c.clone().addScaledVector(X, s * x * r).addScaledVector(Y, y * r), h = bvh.raycastFirst(new THREE.Ray(p.clone().addScaledVector(gaze, r * 4), gaze.clone().negate()), THREE.DoubleSide); if (!h) return null; if (K) { const [i0, i1, i2] = [0, 1, 2].map(k => I.getX(3 * h.faceIndex! + k)); face.setRGB((K.getX(i0) + K.getX(i1) + K.getX(i2)) / 3, (K.getY(i0) + K.getY(i1) + K.getY(i2)) / 3, (K.getZ(i0) + K.getZ(i1) + K.getZ(i2)) / 3); } const d = h.point.clone().sub(p).dot(gaze) / r; return Math.abs(d) < 2.4 ? d : null; };
    const lap = (rows: [number, number, number][], dark: boolean): THREE.BufferGeometry => { const pos: number[] = [], col: number[] = [], idx: number[] = [], tone = new THREE.Color(); rows.forEach(([out, over, of], j) => { for (let i = 0; i < N; i++) { const [x0, y0] = edge(i), a2 = shut > 0.5 ? Math.PI * 2 * (i / N) : Math.atan2(y0, x0), ux = Math.cos(a2), uy = Math.sin(a2), x = x0 + ux * out, y = y0 + uy * out * (shut > 0.5 && Math.abs(uy) < 0.2 ? 0.3 : 1), brow = uy > 0 ? 1 : 0, R = over + (brow ? 0.05 : 0.01) * (over > 1 ? 1 : 0), q2 = x * x + y * y, ball = R > 0 && q2 < R * R ? Math.sqrt(R * R - q2) : -1, on = height(x, y), z = over === 0 ? (on ?? ball) - 0.05 : out > 0.25 ? Math.max(ball, (on ?? ball) + 0.02) : Math.max(ball, (on ?? -1) + 0.03 + 0.05 * Math.min(1, out / 0.3)); const p = c.clone().addScaledVector(X, s * x * r).addScaledVector(Y, y * r).addScaledVector(gaze, z * r); pos.push(p.x, p.y, p.z); if (dark) tone.setHex(0x120c09).lerp(own, of * 0.5); else tone.copy(own).lerp(face, of); /* along the lower lid the margin is wet: a shade of pink in the dark */ if (dark && j === 1 && uy < -0.2) tone.lerp(wetRim, -uy * 0.6); const sh = dark ? 1 : 0.8 + 0.2 * Math.min(1, j / 2); col.push(tone.r * sh, tone.g * sh, tone.b * sh); } });
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const a0 = j * N + i, b0 = j * N + ((i + 1) % N), c0 = a0 + N, d0 = b0 + N; if (s > 0) idx.push(a0, c0, b0, b0, c0, d0); else idx.push(a0, b0, c0, b0, d0, c0); } const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g2.setIndex(idx); g2.computeVertexNormals(); return g2; };
    rims.push(lap([[-0.1, 0.97, 0], [0, 1.035, 0], [0.05, 1.075, 0], [0.09, 1.08, 0.4]], true), lap([[0.075, 1.07, 0], [0.12, 1.085, 0.2], [0.19, 1.065, 0.55], [0.28, 1.02, 0.9], [0.4, 0, 1]], false));
    if (lashed && shut < 0.5) for (let i = 2; i < 17; i++) { const [x, y] = edge((i / 18) * (N / 2)), a2 = Math.atan2(y, x), base = c.clone().addScaledVector(X, s * x * 1.05 * r).addScaledVector(Y, y * 1.05 * r).addScaledVector(gaze, Math.sqrt(Math.max(0, 1.2 - x * x - y * y)) * r), l = r * (0.62 + 0.2 * Math.sin((i / 18) * Math.PI)), dir = gaze.clone().multiplyScalar(0.75).addScaledVector(X, s * Math.cos(a2) * 0.7).addScaledVector(Y, 0.16 * Math.sin(a2)).normalize(); lashes.push({ path: [base.toArray() as V3, base.clone().addScaledVector(dir, l * 0.55).addScaledVector(Y, -0.05 * l).toArray() as V3, base.clone().addScaledVector(dir, l).addScaledVector(Y, 0.06 * l).toArray() as V3], r: [r * 0.028, r * 0.018, r * 0.004], color: 0x17100c }); }
    bare.push({ at: c.toArray() as V3, r: (r * 1.12 + clear * 0.3) * (shut > 0.5 ? 0.66 : 1) }); at.push(c.toArray() as V3);
  }
  const all = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = []; for (const g of balls) { const o = pos.length / 3; pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); uvs.push(...g.getAttribute('uv').array); idx.push(...Array.from(g.index!.array, v => v + o)); }
  all.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); all.setIndex(idx); return { ball: all, map: irisPicture(e), rims, bare, at, lashes };
}
