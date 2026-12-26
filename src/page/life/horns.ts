// What grows on a head: horns by the way they go, in the words anybody has for it (out to the sides and up, back in a bow, down and up again,
// round like a ram's, twisted, branched, broad like a hand), antlers with their tines, a horn on the nose, and a beard. They are rooted where
// each kind is: at the sides of the crown where they go out, on top of the forehead where they go up or back.
import * as THREE from 'three';
import { mended, nearest, brief } from '../mend.ts';
import { chance, locksOf, type Lock } from './hair.ts';
import type { V3 } from './bones.ts';

export const CURVES = ['up', 'out', 'back', 'forward', 'down', 'round', 'twisted', 'branched', 'broad'] as const;
export type Curve = (typeof CURVES)[number];
export interface HornsSpec { length?: number; thick?: number; curve?: Curve | (string & {}); /** Degrees from upright. */ out?: number; color?: string; /** Where: on the head, or on the nose. */ on?: string; count?: number; /** Ends of an antler. */ points?: number }
interface Face { wx: number; hy: number; skull: number; long: number; nose: number; H: number }
const SAYS: [RegExp, Curve][] = [[/branch|antler|tine|fork|stag/, 'branched'], [/broad|palm|shovel|moose|hand|flat/, 'broad'], [/round|curl|coil|ram|spiral.*(side|round)|loop|snail/, 'round'], [/twist|spiral|cork|screw|helix/, 'twisted'], [/down|droop|hang|low|buffalo/, 'down'], [/out|side|wide|lateral|horizontal|handlebar|apart/, 'out'], [/back|swept|sickle|bow|arch|scimitar|curved/, 'back'], [/forward|front|ahead/, 'forward'], [/up|straight|spike|lyre|vertical|erect|upright/, 'up']];
const hex = (c: string | number): number => new THREE.Color(c as THREE.ColorRepresentation).getHex();
const num = (where: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const k = Math.max(lo, Math.min(hi, x)); if (k !== x) mended(`${where} is from ${lo} to ${hi} and was ${brief(x)}; ${k} is used`); return k; };

/** `cattle`: heavy and on cloven feet, whose horns go out to the sides where nobody says how. `tip`: how high the end of the muzzle is. */
export function hornsOf(h: HornsSpec, m: Face, w: string, tip: number, cattle: boolean, seed: number): { path: V3[]; r: (number | [number, number])[]; color: number; up?: V3 }[] {
  const s0 = String(h.curve ?? '').toLowerCase(), hit = SAYS.find(([re]) => re.test(s0)), out0 = typeof h.out === 'number' ? h.out : undefined, near = s0 && !hit ? nearest(s0, CURVES) as Curve | null : null; if (s0 && !hit) mended(`${w} horns.curve: there is no "${s0.slice(0, 30)}"; "${near ?? 'up'}" is used (there are ${CURVES.join(', ')})`);
  let kind: Curve = hit?.[1] ?? near ?? (cattle ? 'out' : 'back'); if (kind === 'up' && (out0 ?? 0) >= 55) kind = 'out'; const L = num(`${w} horns.length`, h.length, 0.01, 3, 0.3) * m.H, antler = kind === 'branched' || kind === 'broad', r = Math.min(num(`${w} horns.thick`, h.thick, 0.004, 0.4, (antler ? 0.075 : 0.17) * L / m.H) * m.H / 2, (antler ? 0.1 : 0.2) * L, 0.5 * m.wx), o = Math.sin(THREE.MathUtils.degToRad(num(`${w} horns.out`, h.out, 0, 90, 35))), color = hex(h.color ?? (antler ? '#8b6f4e' : '#4a3d30')), rnd = chance(seed + 61);
  const count = Math.round(num(`${w} horns.count`, h.count, 1, 6, 2)), nose = /nose|snout|muzzle/.test(String(h.on ?? '')), rings = (n: number, base: number[]): number[] => Array.from({ length: n }, (_, i) => { const f = i / (n - 1), k = f * (base.length - 1), j = Math.min(base.length - 2, Math.floor(k)), q = base[j] + (base[j + 1] - base[j]) * (k - j); return r * q * (1 + (f < 0.78 ? 0.07 * (i % 2 ? 1 : -1) * (1 - f) : 0)); });
  if (nose || count === 1) {
    // One behind the other along the middle line, the first the longest: on the nose, or on the forehead.
    return Array.from({ length: nose ? Math.min(3, h.count === undefined ? 2 : count) : 1 }, (_, i) => { const l = L * [1, 0.45, 0.3][i], z = nose ? m.nose - (0.2 + 0.2 * i) * m.long : 0.24 * m.skull, y = nose ? tip + (0.5 + 0.42 * (i + 0.4)) * 0.3 * m.hy : 0.62 * m.hy, q = Math.max(r, 0.12 * l) * (i ? 0.8 : 1), lean = nose ? -0.16 : 0.34; return { path: [[0, y - 0.1 * l, z + 0.06 * l], [0, y + 0.32 * l, z + 0.12 * l], [0, y + 0.7 * l, z + (0.1 + lean * 0.3) * l], [0, y + l, z + lean * l]] as V3[], r: [q * 1.5, q * 1.05, q * 0.56, q * 0.06], color }; });
  }
  return [1, -1].flatMap(s => {
    // Horns that go out are rooted at the sides of the crown, all others on top of the forehead.
    const side = kind === 'out' || kind === 'down' || kind === 'broad', x = (kind === 'down' ? 0.34 : side ? 0.6 : 0.4) * m.wx, y = (side ? 0.82 : 0.72) * m.hy, z = (side ? -0.12 : 0.02) * m.skull, P = (dx: number, dy: number, dz: number): V3 => [s * (x + dx * L), y + dy * L, z + dz * L], mid = (l: V3[]) => new THREE.CatmullRomCurve3(l.map(p => new THREE.Vector3(...p)), false, 'centripetal');
    if (kind === 'branched') {
      const beam = [P(-0.02, -0.05, 0.02), P(0.17 * (0.5 + o), 0.22, -0.2), P(0.4 * (0.5 + o), 0.56, -0.24), P(0.42 * (0.5 + o), 0.84, -0.06), P(0.3 * (0.5 + o), 1, 0.1)], c = mid(beam), n = Math.round(num(`${w} horns.points`, h.points, 1, 9, L > 1.3 * m.long ? 5 : 3)), list: { path: V3[]; r: (number | [number, number])[]; color: number }[] = [{ path: beam, r: [r * 1.35, r * 1.05, r * 0.86, r * 0.6, r * 0.1], color }];
      // Tines: the lowest over the brow, straight ahead; the others forward and up, the topmost a crown.
      for (let i = 0; i < n - 1; i++) { const f = i ? 0.24 + (0.62 * i) / Math.max(1, n - 1.4) : 0.05, q = c.getPoint(Math.min(0.94, f)), k = L * (i ? 0.3 - 0.028 * i : 0.27) * (0.9 + 0.2 * rnd(i + (s > 0 ? 3 : 11))), dz = i ? 0.75 - 0.24 * i : 1, dx = i ? 0.18 + 0.12 * i : 0.12; list.push({ path: [[q.x, q.y, q.z], [q.x + s * dx * k * 0.5, q.y + (i ? 0.42 : 0.12) * k, q.z + dz * k * 0.62], [q.x + s * dx * k * 0.6, q.y + (i ? 1 : 0.62) * k, q.z + dz * k * 0.95]], r: [r * (0.72 - 0.05 * i), r * 0.5, r * 0.07], color }); } return list;
    }
    if (kind === 'broad') {
      // A palm that lies open to the sky, with fingers along its outer edge.
      const stem = [P(-0.04, 0, 0), P(0.24, 0.06, -0.02), P(0.44, 0.22, -0.06)], palm = [P(0.34, 0.12, -0.04), P(0.52, 0.32, -0.12), P(0.66, 0.6, -0.26), P(0.7, 0.8, -0.4)], c = mid(palm), up: V3 = [-s * 0.6, 0.62, 0.5], n = 7; return [{ path: stem, r: [r * 1.3, r * 1.1, r * 1.1], color }, { path: palm, r: [[r * 1.2, r * 0.9], [0.17 * L, r * 0.6], [0.2 * L, r * 0.5], [0.08 * L, r * 0.35]] as [number, number][], color, up }, ...Array.from({ length: n }, (_, i) => { const f = 0.12 + (0.84 * i) / (n - 1), q = c.getPoint(f), t = c.getTangent(f), across = new THREE.Vector3(...up).cross(t).normalize().multiplyScalar(s), w2 = 0.15 * L * Math.sin(Math.PI * Math.min(0.92, f + 0.1)), a = q.clone().addScaledVector(across, w2 * (i === n - 1 ? 0 : 1)), l = L * (0.2 - 0.012 * i); return { path: [a.toArray() as V3, [a.x + across.x * l * 0.5 + s * 0.05 * l, a.y + 0.4 * l, a.z + across.z * l * 0.5], [a.x + across.x * l * 0.6 + s * 0.1 * l, a.y + 0.95 * l, a.z + across.z * l * 0.7]] as V3[], r: [r * 0.7, r * 0.44, r * 0.07], color }; }), { path: [P(0.2, 0.05, 0), P(0.3, 0.14, 0.2), P(0.34, 0.34, 0.34)], r: [r * 0.8, r * 0.5, r * 0.08], color }]; }
    const ahead = kind === 'out' && /forward|front|ahead/.test(s0), below = kind === 'out' && /down|droop/.test(s0), way = ({
      up: [P(0, -0.06, 0), P(0.34 * o + 0.05, 0.28, -0.03), P(0.62 * o + 0.05, 0.64, 0), P(0.5 * o + 0.02, 1, 0.08)],
      out: [P(-0.06, -0.01, 0), P(0.3, 0.03, 0.02), P(0.6, 0.1, ahead ? 0.14 : 0.06), P(ahead ? 0.74 : 0.8, below ? -0.06 : ahead ? 0.18 : 0.32, ahead ? 0.4 : 0.12), P(ahead ? 0.66 : below ? 0.92 : 0.84, below ? -0.3 : ahead ? 0.34 : 0.62, ahead ? 0.66 : 0.1)],
      back: [P(0, -0.06, 0.02), P(0.06 + 0.08 * o, 0.34, -0.06), P(0.12 + 0.18 * o, 0.62, -0.32), P(0.16 + 0.3 * o, 0.68, -0.66), P(0.2 + 0.38 * o, 0.56, -0.96)],
      forward: [P(0, -0.05, 0), P(0.36 * o + 0.12, 0.1, 0.06), P(0.66 * o + 0.06, 0.28, 0.34), P(0.6 * o, 0.6, 0.6)],
      down: [P(-0.1, 0.12, 0.06), P(0.12, 0.1, 0), P(0.36, -0.12, -0.02), P(0.56, -0.3, 0.04), P(0.7, -0.24, 0.16), P(0.72, 0.02, 0.24)],
      // Back over the ear, down, forward under it and up again beside the cheek, winding out as it goes: its length is measured along the curve.
      round: Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = THREE.MathUtils.degToRad(74 + 338 * t), q = 0.235 - 0.075 * t; return P(0.02 + 0.2 * t ** 1.3, 0.02 - 0.235 * 0.86 + q * Math.sin(a), -0.2 + q * Math.cos(a)); }),
      twisted: Array.from({ length: 17 }, (_, i) => { const t = i / 16, a = t * Math.PI * 4.4, q = 0.085 * Math.min(1, t * 5) * (1 - 0.55 * t); return P(0.05 + (0.34 * o + 0.1) * t + q * Math.cos(a) - q, 0.94 * t - 0.05, -0.3 * t + q * Math.sin(a)); }),
    } as Record<string, V3[]>)[kind];
    const base = kind === 'down' ? [1.5, 1.7, 1.15, 0.7, 0.4, 0.06] : kind === 'round' ? [1.5, 1.5, 1.42, 1.3, 1.14, 0.94, 0.68, 0.36, 0.06] : kind === 'out' ? [1.15, 1.1, 0.92, 0.56, 0.07] : [1.3, 1.1, 0.8, 0.44, 0.06];
    return [{ path: way, r: kind === 'out' || kind === 'down' ? base.map(q => q * r) : rings(30, base), color }];
  });
}
/** Hair under the chin. */
export function beardOf(b: { length?: number; color?: string }, m: Face, w: string, tip: number, snout: number, base: string, seed: number, /** How low its jaw is at a place, where that is known. */ jaw?: (x: number, z: number) => number | null): Lock[] {
  const l = num(`${w} beard.length`, b.length, 0.01, 1.2, 0.16) * m.H, r = 0.6 * m.hy * snout, tone = new THREE.Color(b.color ?? base), z0 = m.nose - 0.3 * m.long, y0 = tip - 1.25 * r;
  return locksOf({ root: (f, side) => ({ at: ((x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, (jaw?.(x, z) ?? y0) + 0.1 * r * (jaw ? 1 : f), z))(side * 0.3 * m.wx * snout, z0 + (0.22 * f - 0.04) * m.long), out: new THREE.Vector3(side * 0.5, -0.5, 0.4).normalize(), way: new THREE.Vector3(side * 0.12, -1, -0.12) }), length: l, wide: 0.05 * m.wx, count: 60, wisps: 60, falls: 0.4, loose: 0.3, tone, other: tone.clone().multiplyScalar(0.8) }, seed + 67);
}
