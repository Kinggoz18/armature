// What has scales or a bare skin and no ears: a tail that grows out of its hips as thick as they are, legs out to the side where it is low and long, and on its head what others do not have:
// a casque, a crest like a tube, eyes in turrets, a tongue that is shot out. Whether it is built so is seen from what was said of it (its coat, its colour, its feet); no kind of animal is known here.
import * as THREE from 'three';
import type { Mass } from '../geo/form.ts';
import type { V3 } from './bones.ts';
import { EYE_AT, tipOf, type Head, type Measures } from './head.ts';

type Bag = Record<string, unknown>;
const bag = (x: unknown): Bag => (x && typeof x === 'object' && !Array.isArray(x) && !(x as { isObject3D?: boolean }).isObject3D ? x as Bag : {}), no = (x: unknown): boolean => x === false || x === 0 || (typeof x === 'string' && /^(none|no|without)$/i.test(x)) || no2(bag(x).shape), no2 = (x: unknown): boolean => typeof x === 'string' && /^none$/i.test(x), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
/** Green, teal and blue are in scales and in skin, and in no fur that grows. */
function furless(c: unknown): boolean { if (typeof c !== 'string' && typeof c !== 'number') return false; const q = { h: 0, s: 0, l: 0 }; new THREE.Color(c as string).getHSL(q, THREE.SRGBColorSpace); return q.s > 0.24 && q.l > 0.07 && q.l < 0.9 && q.h > 0.19 && q.h < 0.7; }

/** A description with what goes with scales or a bare skin, where nobody said otherwise; the same one for whatever has a coat or ears. */
export function scaled(g: Bag): Bag {
  const kind = String(typeof g.coat === 'string' ? g.coat : bag(g.coat).kind ?? '').toLowerCase(), legs = bag(g.legs), feet = String(legs.feet ?? '').toLowerCase(), has = (k: string): boolean => g[k] !== undefined && !no(g[k]), ears = has('ears'), warm = ears || ['mane', 'beard', 'udder', 'whiskers', 'tusks'].some(has) || Object.keys(bag(g.nose)).length > 0, said = /scal|reptil/.test(kind);
  if (!said && !((kind === '' && !warm && furless(g.color ?? g.colour) && !/hoo|clov|paw|flip/.test(feet)) || (/^(bare|smooth|wet|slick|slimy|leather|naked|skin)/.test(kind) && !warm && /claw|grasp|toe/.test(feet)))) return g;
  const out: Bag = { ...g, ears: g.ears ?? 'none', whiskers: g.whiskers ?? false, nose: g.nose ?? 'skin', head: { snout: 0.44, ...bag(g.head) } }; if (kind === '') out.coat = 'scales'; if (/flip/.test(feet)) return out;
  // Its tail is the end of its trunk: thin only where it ends. One that is curled is a coil that lies flat, as a watch-spring does.
  if (!no(g.tail) && !(g.tail === undefined && bag(g.real).tail === undefined && !said)) { const t = typeof g.tail === 'string' ? { shape: g.tail } : bag(g.tail), s = String(t.shape ?? 'thin').toLowerCase(); if (/^(thin|long|whip|taper|slender|pointed|curl)/.test(s)) out.tail = { ...t, shape: 'thick', fine: true, ...(/curl|coil|spiral|round/.test(`${String(t.hold ?? '')} ${s}`) ? { hold: 'coil' } : {}) }; else if (/coil|spiral|curl/.test(String(t.hold ?? ''))) out.tail = { ...t, hold: 'coil' }; }
  // Low and long, its legs stand out to the side; what is heavy, or stands as high as it is long, has them under it.
  const r = bag(g.real), n = (x: unknown): number => Number.parseFloat(String(x)), H = n(r.height ?? g.height), L = n(r.body ?? r.length), kg = n(r.weight), two = Number(legs.fore) < 0.75 || Number(legs.pairs) === 1 || Number(bag(g.torso).pitch) > 24;
  if (legs.sprawl === undefined && !two && H > 0 && L > 0) { const s = (kg > 60 ? 0.85 : 1) * smooth(kg > 60 ? 0.42 : 0.62, 0.28, H / L); if (s > 0.12) out.legs = { ...legs, ...(feet ? {} : { feet: 'claws' }), sprawl: Math.round(Math.max(kg > 60 ? 0 : 0.4, s) * 100) / 100 }; }
  // With its legs out to the side its belly is all but on the ground: a height that would have it stand on them is taken down to what its body, by its weight, is deep.
  { const s = Number(bag(out.legs).sprawl), deep = Math.sqrt((kg * 0.00057) / (0.65 * L * 0.8)), most = deep / 0.6; if (s >= 0.6 && H > 0 && L > 0 && kg > 0 && H > 1.08 * most && most > 0.08 * L) { out.real = { ...r, height: most }; return out; } }
  // Too light for its height and its length it is narrow, and not all legs: a body as flat as a leaf stood on its edge.
  if (!two && H > 0 && L > 0 && kg > 0 && kg < 90 * H * H * L) { const t = bag(g.torso), k = kg / (90 * H * H * L); out.real = { ...r, weight: 90 * H * H * L * 0.9 }; if (t.deep === undefined && t.wide === undefined) out.torso = { ...t, deep: 0.5, wide: 0.5 * clamp(0.86 * k ** 0.25, 0.46, 0.86) }; }
  return out;
}

export const CRESTS = ['casque', 'tube', 'sail'] as const; export type Crest = { kind: (typeof CRESTS)[number]; high: number };
/** What stands up on the head: a helmet that rises to a peak behind, a long tube curved back, or a sail of skin. `high` is a share of the head's length. */
export function crestMasses(c: Crest, m: Measures): Mass[] {
  const h = c.high * m.long, y = 0.62 * m.hy, w = m.wx;
  if (c.kind === 'tube') return [{ path: [[0, 0.5 * m.hy, 0.3 * m.skull], [0, y + 0.18 * h, -0.2 * m.skull], [0, y + 0.42 * h, -0.4 * m.skull - 0.34 * h], [0, y + 0.44 * h, -0.4 * m.skull - 0.8 * h]], r: [[0.4 * w, 0.34 * m.hy], [0.3 * w, 0.3 * m.hy], [0.2 * w, 0.24 * m.hy], [0.13 * w, 0.15 * m.hy]], blend: 0.2 * w }];
  if (c.kind === 'sail') return [{ path: [[0, 0.5 * m.hy, 0.34 * m.skull], [0, y + 0.62 * h, 0.02 * m.skull], [0, y + h, -0.5 * m.skull], [0, y + 0.5 * h, -0.95 * m.skull]], r: [[0.07 * w, 0.3 * m.hy], [0.055 * w, 0.42 * h + 0.1 * m.hy], [0.045 * w, 0.46 * h], [0.04 * w, 0.26 * h]], blend: 0.08 * w }];
  // The helmet: two ridges from over the eyes run up and back and meet in the peak, with a keel between them.
  const peak: V3 = [0, y + h, -0.62 * m.skull - 0.18 * h]; return [{ path: [[0, 0.5 * m.hy, 0.42 * m.skull], [0, y + 0.42 * h, 0], peak], r: [[0.3 * w, 0.22 * m.hy], [0.27 * w, 0.3 * h + 0.16 * m.hy], [0.09 * w, 0.12 * h + 0.04 * m.hy]], blend: 0.12 * w }, { path: [[0, 0.1 * m.hy, -0.4 * m.skull], [0, y + 0.3 * h, -0.5 * m.skull], peak], r: [[0.66 * w, 0.5 * m.hy], [0.36 * w, 0.36 * h + 0.1 * m.hy], [0.08 * w, 0.1 * h + 0.04 * m.hy]], blend: 0.16 * w }, { path: [[0.6 * w, 0.42 * m.hy, 0.36 * m.skull], [0.52 * w, 0.62 * m.hy + 0.28 * h, -0.14 * m.skull], [0.05 * w, y + 0.97 * h, -0.6 * m.skull - 0.17 * h]], r: [0.1 * w, 0.085 * w, 0.06 * w], mirror: true, blend: 0.06 * w }];
}
/** Eyes that stand out of the head in cones of skin, each with a small opening at its tip: along the line on which the eye is then looked for (head.ts). */
export function turretMasses(m: Measures, side: number, size: number): Mass[] {
  const a = THREE.MathUtils.degToRad(side), high = clamp((side - 40) / 30, 0, 1), look = new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize(), mid = new THREE.Vector3((0.34 - 0.14 * high) * m.wx, (0.14 + 0.17 * high) * m.hy, (EYE_AT - 0.04 * high) * m.skull), out = (0.8 * m.wx - mid.x) / Math.max(0.35, look.x), R = 0.5 * m.hy * size, at = (d: number) => v3(mid.clone().addScaledVector(look, d));
  return [{ path: [at(out - 0.35 * R), at(out + 0.28 * R), at(out + 0.66 * R)], r: [0.98 * R, 0.82 * R, 0.5 * R], mirror: true, blend: 0.16 * R }];
}

/** A tail that is rolled up behind it: out from the rump, over and under into itself. `from` is where it leaves the trunk; it stays off the ground. */
export function coilOf(from: THREE.Vector3, back: THREE.Vector3, len: number, r: number, /** How high what it stands or lies on is. */ floor = 0): THREE.Vector3[] {
  const turns = 1.7, small = 0.24, R = (0.66 * len) / (Math.PI * turns * (1 + small)), run = 0.34 * len, flat = back.clone().setY(0).normalize(), top = Math.max(from.y - 0.12 * run, floor + 2 * R + 1.1 * r), a = from.clone().addScaledVector(flat, run).setY(top), c = a.clone().setY(top - R), P = [from.clone().addScaledVector(flat, 0.34 * run).setY(from.y + (top - from.y) * 0.2 + 0.02 * len), from.clone().addScaledVector(flat, 0.7 * run).setY(from.y + (top - from.y) * 0.72 + 0.02 * len)], N = 26;
  for (let i = 0; i <= N; i++) { const f = i / N, q = f * turns * 2 * Math.PI, k = R * (1 - (1 - small) * f); P.push(c.clone().addScaledVector(flat, Math.sin(q) * k).add(new THREE.Vector3(0, Math.cos(q) * k, 0))); } return P;
}

/** What it does with its tongue: hanging out over the lip, up over its own nose, or shot out to a place, which is given in the head's own frame. */
export type Tongue = { way: 'out' } | { way: 'up' } | { way: 'to'; to: THREE.Vector3; club: boolean };
export function tongueMasses(t: Tongue, h: Head, m: Measures, gape: number): Mass[] {
  const tip = tipOf(h) * m.hy, r = 0.6 * m.hy * h.snout, w = 0.34 * m.wx * h.snout, flat = 0.028 * m.long, lip = tip - (0.42 + 0.02 * gape) * r, color = 0xc4646a, z = m.nose;
  if (t.way === 'out') return [{ path: [[0, lip, z - 0.4 * m.long], [0, lip - 0.05 * r, z - 0.06 * m.long], [0, lip - 0.5 * r, z + 0.05 * m.long], [0, lip - 1.35 * r, z + 0.045 * m.long]], r: [[w, flat], [w * 1.05, flat], [w * 1.08, flat * 0.9], [w * 0.74, flat * 0.7]], color }];
  if (t.way === 'up') return [{ path: [[0, lip, z - 0.4 * m.long], [0.1 * w, lip - 0.02 * r, z - 0.04 * m.long], [0.3 * w, lip + 0.3 * r, z + 0.085 * m.long], [0.5 * w, tip + 0.45 * r, z + 0.055 * m.long], [0.6 * w, tip + 0.95 * r, z - 0.005 * m.long]], r: [[w, flat], [w * 1.05, flat], [w * 1.02, flat], [w * 0.92, flat * 0.9], [w * 0.6, flat * 0.75]], color }];
  // Shot out it is a rope with a club at its end that sticks to what it meets; for something within its reach it is only laid on it.
  const a = new THREE.Vector3(0, lip, z - 0.3 * m.long), e = t.to.clone(), far = a.distanceTo(e), sag = (t.club ? -0.035 : 0.05) * far, on = (f: number): V3 => v3(a.clone().lerp(e, f).add(new THREE.Vector3(0, -sag * Math.sin(Math.PI * f), 0))), q = Math.min(0.62 * r, 0.05 * m.long); return t.club ? [{ path: [on(0), on(0.12), on(0.5), on(0.9)], r: [q * 1.1, q * 0.75, q * 0.6, q * 0.62], color }, { path: [on(0.86), on(0.95), on(1)], r: [q * 0.7, q * 1.35, q * 1.1], color, blend: 0.4 * q }] : [{ path: [on(0), on(0.4), on(0.8), on(1)], r: [[w, flat], [w, flat], [w * 0.9, flat * 0.9], [w * 0.6, flat * 0.7]], color }];
}

/** A frill of skin round the neck, on long thin bones that fold like those of an umbrella: closed it lies along the neck, opened it stands round the head in a wheel, but for a gap over the neck.
 * In the head's own frame: `back` the way from the head down the neck, `over` out of the neck's top. */
export function frillOf(f: { long: number; open: number; ring: number; at: THREE.Vector3; back: THREE.Vector3; over: THREE.Vector3; root: THREE.Color; edge: THREE.Color }): THREE.BufferGeometry {
  const A = f.back.clone().negate().multiplyScalar(1 - 0.62 * f.open).add(new THREE.Vector3(0, 0, 0.62 * f.open)).normalize(), U = f.over.clone().addScaledVector(A, -f.over.dot(A)).normalize(), X = new THREE.Vector3().crossVectors(U, A), lean = THREE.MathUtils.degToRad(84 - 70 * f.open), most = THREE.MathUtils.degToRad(158), folds = 26, N = folds * 8, M = 14, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), wave = f.long * (0.05 - 0.03 * f.open);
  for (let i = 0; i <= N; i++) { const q = (i / N) * 2 - 1, a = q * most, k = q * folds * Math.PI, fold = Math.cos(k), out = X.clone().multiplyScalar(Math.sin(a)).addScaledVector(U, -Math.cos(a)), R = f.long * (0.66 + 0.34 * f.open) * (1 - 0.46 * smooth(0.66, 1, Math.abs(q))) * (0.9 + 0.1 * Math.abs(Math.sin(a))) * (1 + 0.022 * fold);
    for (let j = 0; j <= M; j++) { const t = j / M, p = f.at.clone().addScaledVector(out, f.ring * 0.94 + R * t * Math.cos(lean) + (1 - f.open) * 0.62 * R * t ** 1.3).addScaledVector(A, -R * t * Math.sin(lean) - 0.1 * R * t * t * f.open + wave * fold * t); pos.push(p.x, p.y, p.z); const spot = 0.5 + 0.5 * Math.sin(i * 0.71 + 5 * Math.sin(j * 1.9)) * Math.sin(j * 1.3 + i * 0.13); c.copy(f.root).lerp(f.edge, smooth(0.15, 0.85, t)).multiplyScalar((0.86 + 0.14 * fold) * (1 - 0.16 * spot * t) * (t > 0.96 ? 0.7 : 1)); col.push(c.r, c.g, c.b); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
