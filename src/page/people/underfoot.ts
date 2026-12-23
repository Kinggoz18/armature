// What is fastened under the boots: skis, blades, wheels. It is part of who wears it, turned and carried with each foot, and lifts them by its own height.
import * as THREE from 'three';
import { add3, by, mix, smooth, type V3 } from './field.ts';
import { geometryOf, rgb, type RGB } from './paint.ts';
import { Sewn } from './sew.ts';
import type { Leg, Size } from './bones.ts';

export type Underfoot = 'skis' | 'skates' | 'rollers';
/** How much higher they stand, in metres, for somebody of 1.77 m. */
export const RISE: Record<Underfoot, number> = { skis: 0.036, skates: 0.06, rollers: 0.096 };
const TAU = 6.2832, STEEL: RGB = [0.78, 0.79, 0.81], BLACK: RGB = [0.045, 0.046, 0.05];

/** A bar along z: at each place how wide, how low and how high it is. */
function bar(to: Sewn, put: (p: V3) => V3, rows: { z: number; w: number; lo: number; hi: number; x?: number }[], top: RGB, under: RGB): void {
  const q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.35, ring = (r: { z: number; w: number; lo: number; hi: number; x?: number }, k: number): V3[] => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return put([(r.x ?? 0) + q(Math.sin(a)) * r.w * 0.5 * k, mix(r.lo, r.hi, 0.5) + q(Math.cos(a)) * (r.hi - r.lo) * 0.5 * k, r.z]); });
  to.sheet([ring(rows[0], 0.02), ...rows.map(r => ring(r, 1)), ring(rows[rows.length - 1], 0.02)], (_i, j) => (j < 6 || j > 18 ? top : under), { round: true, flip: false });
}
/** A wheel or a pin across the foot. */
function roll(to: Sewn, put: (p: V3) => V3, at: V3, r: number, half: number, c: RGB): void { const ring = (x: number, k: number): V3[] => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU; return put([at[0] + x, at[1] + Math.cos(a) * r * k, at[2] + Math.sin(a) * r * k]); }); to.sheet([ring(-half, 0.02), ring(-half, 0.8), ring(-half * 0.55, 1), ring(half * 0.55, 1), ring(half, 0.8), ring(half, 0.02)], c, { round: true, flip: false }); }

/** Both of them, each in the frame of its foot: the ankle its nothing, z to the toes. */
export function underfoot(kind: Underfoot, legs: Leg[], s: Size, u: number, color: string): { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const L = s.foot, sole = -s.ankle, rise = RISE[kind] * u, paint = rgb(color); return legs.map((l, i) => {
    const to = new Sewn(), put = (p: V3): V3 => add3(l.ankle, by(l.foot, p)), name = `${kind === 'skis' ? 'ski' : kind === 'skates' ? 'blade' : 'wheels'}-${i ? 'left' : 'right'}`;
    if (kind === 'skis') {
      const long = 0.94 * s.height, base = sole - rise, thick = 0.011 * u, rows = Array.from({ length: 34 }, (_, k) => { const t = k / 33, z = 0.2 * L + mix(-0.43, 0.57, t) * long, tip = smooth(0.83, 1, t), tail = smooth(0.05, 0, t), up = (0.085 * tip ** 1.6 + 0.018 * tail) * u, w = (mix(0.066, 0.1, smooth(0.45, 0.86, t)) + 0.018 * smooth(0.4, 0.04, t)) * u * (1 - 0.86 * smooth(0.93, 1, t) ** 1.5) * (1 - 0.3 * smooth(0.025, 0, t)), body = mix(0.55, 1, Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.6); return { z, w, lo: base + up, hi: base + up + thick * body }; }); bar(to, put, rows, paint, BLACK);
      // The binding: a plate under the boot, a piece before its toe and one behind its heel.
      bar(to, put, [{ z: -0.34 * L, w: 0.055 * u, lo: base + thick * 0.8, hi: sole }, { z: 0.8 * L, w: 0.055 * u, lo: base + thick * 0.8, hi: sole }], [0.2, 0.2, 0.22], BLACK); bar(to, put, [{ z: 0.76 * L, w: 0.05 * u, lo: base + thick, hi: sole + 0.028 * u }, { z: 0.9 * L, w: 0.042 * u, lo: base + thick, hi: sole + 0.016 * u }], STEEL, BLACK); bar(to, put, [{ z: -0.52 * L, w: 0.04 * u, lo: base + thick, hi: sole + 0.02 * u }, { z: -0.33 * L, w: 0.052 * u, lo: base + thick, hi: sole + 0.045 * u }], paint, BLACK);
    } else if (kind === 'skates') {
      const base = sole - rise; bar(to, put, Array.from({ length: 16 }, (_, k) => { const t = k / 15, z = mix(-0.36, 0.84, t) * L, up = 0.02 * u * smooth(0.86, 1, t) ** 1.5 + 0.004 * u * smooth(0.1, 0, t); return { z, w: 0.0045 * u, lo: base + up, hi: base + 0.024 * u + up * 0.6 }; }), STEEL, STEEL);
      for (const [z0, z1] of [[-0.24, -0.04], [0.42, 0.66]]) bar(to, put, [{ z: z0 * L, w: 0.018 * u, lo: base + 0.018 * u, hi: sole - 0.004 * u }, { z: z1 * L, w: 0.018 * u, lo: base + 0.018 * u, hi: sole - 0.004 * u }], STEEL, STEEL); bar(to, put, [{ z: -0.32 * L, w: 0.05 * u, lo: sole - 0.008 * u, hi: sole + 0.001 }, { z: 0.72 * L, w: 0.056 * u, lo: sole - 0.008 * u, hi: sole + 0.001 }], STEEL, STEEL);
    } else {
      const base = sole - rise, r = 0.036 * u; bar(to, put, [{ z: -0.34 * L, w: 0.032 * u, lo: base + r * 0.95, hi: sole }, { z: -0.1 * L, w: 0.032 * u, lo: base + r * 0.95, hi: sole }, { z: 0.5 * L, w: 0.032 * u, lo: base + r * 0.95, hi: sole }, { z: 0.8 * L, w: 0.032 * u, lo: base + r * 0.95, hi: sole }], [0.24, 0.25, 0.27], [0.24, 0.25, 0.27]); for (let k = 0; k < 4; k++) roll(to, put, [0, base + r, mix(-0.3, 0.76, k / 3) * L], r, 0.012 * u, paint);
    }
    return { name, geometry: geometryOf(to.mesh()), material: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: kind === 'skates' ? 0.25 : 0.38, metalness: kind === 'skates' ? 0.85 : 0, clearcoat: 0.4, side: THREE.DoubleSide }) };
  });
}
