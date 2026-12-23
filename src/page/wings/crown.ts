// What stands on a head: crests of feathers of several kinds, a comb, wattles.
import * as THREE from 'three';
import { chance, deg, lerp, light, mixed, rgb, smooth, type RGB } from './words.ts';
import type { Dress } from './coat.ts';
import { feather } from './wing.ts';
import { stray } from './tail.ts';
import type { Flesh } from './flesh.ts';
import type { Skull } from './face.ts';
import type { Stance } from './stance.ts';

export const CRESTS = ['swept', 'plumes', 'fan', 'rays', 'ears', 'puff'] as const;
export const CREST_LIKE: Record<string, (typeof CRESTS)[number]> = { pointed: 'swept', spiky: 'swept', tuft: 'swept', plume: 'plumes', long: 'plumes', trailing: 'plumes', raised: 'fan', erect: 'fan', mohawk: 'fan', crown: 'rays', coronet: 'rays', 'ear-tufts': 'ears', horns: 'ears', tufts: 'ears', round: 'puff', pompom: 'puff', bushy: 'puff' };
export interface Crest { shape: (typeof CRESTS)[number]; /** Shares of the head's length. */ length: number; /** Degrees it stands up from lying back. */ raise: number }
export function layCrest(s: Stance, f: Flesh, k: Skull, c: Crest, D: Dress): void {
  const S = k.size, L = c.length * S, M = s.head, way = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().applyQuaternion(s.face), on = (x: number, y: number, z: number) => { const o = s.middle, d = way(x, y, z), e = f.exit(o, d, S * 1.2, 0.45 * S); return o.clone().addScaledVector(d, e - 0.03 * S); }; let i = 2000; void M;
  const one = (kind: 'hackle' | 'plume' | 'cover' | 'soft', p: THREE.Vector3, a: number, x: number, long: number, wide: number, bend: number) => { const w = way(x, Math.sin(deg(a)), -Math.cos(deg(a))), up = way(x * 0.3, Math.cos(deg(a)), Math.sin(deg(a))); feather(D, { kind, ribs: stray(kind, p, w, up, long, z => bend * z), wide, places: ['crest', 'crown', 'head', 'upperparts'], i: i++, long, flip: chance(i, 3) < 0.5, root: 0.68, dome: 0.1 }); }, R = c.raise;
  if (c.shape === 'swept') for (let n = 0; n < 34; n++) { const q = n / 33, r = chance(n, 1), x = (chance(n, 2) - 0.5) * 0.5 * (1 - 0.5 * q); one('hackle', on(x, 0.94 - 0.3 * q, 0.36 - 1.0 * q), R * lerp(0.75, 1.1, q) + 10 * (r - 0.5), x * 0.35, L * lerp(0.62, 1, Math.sin(Math.PI * Math.min(1, 0.25 + q * 0.6))) * (0.85 + 0.3 * r), 0.15 * S * (0.7 + 0.5 * r), 24 * (R / 40) + 8); }
  else if (c.shape === 'plumes') for (let n = 0; n < 7; n++) { const x = ((n % 3) - 1) * 0.16; one('plume', on(x, 0.42 + 0.06 * n, -0.8), (R - 34) * 0.8 - 6 + 5 * n, x * 0.5, L * (1 - 0.1 * n), 0.11 * S, 22 + 5 * n); }
  else if (c.shape === 'fan') for (let n = 0; n < 40; n++) { const q = n / 39, x = (chance(n, 2) - 0.5) * 0.26, a = lerp(R * 1.32, R * 0.42, q); one('cover', on(x, 0.9 - 0.22 * q, 0.5 - 1.05 * q), a, x * 0.55, L * lerp(0.74, 1, Math.sin(Math.PI * (0.18 + 0.6 * q))) * (0.92 + 0.16 * chance(n, 4)), 0.2 * S, 10); }
  else if (c.shape === 'rays') for (let n = 0; n < 26; n++) { const q = (n + 0.5) / 26, x = (chance(n, 2) - 0.5) * 0.9; one('plume', on(x * 0.24, 0.9, -0.05 - 0.3 * q), lerp(R + 36, R - 18, q), x * 0.6, L * (0.85 + 0.2 * chance(n, 5)), 0.055 * S, 4); }
  else if (c.shape === 'ears') for (const sd of [1, -1]) for (let n = 0; n < 9; n++) { const q = n / 8; one('hackle', on(sd * (0.5 + 0.2 * q), 0.78, 0.18 - 0.12 * q), R + 26 - 8 * q, sd * (0.42 + 0.18 * q), L * lerp(1, 0.6, q), 0.12 * S, 8); }
  else for (let n = 0; n < 90; n++) { const a = chance(n, 1) * 6.283, r = Math.sqrt(chance(n, 2)), x = Math.cos(a) * r * 0.62, z = Math.sin(a) * r * 0.62; one('soft', on(x, 0.86, z - 0.08), 90 + z * 80, x * 1.1, L * (0.8 + 0.35 * chance(n, 3)), 0.2 * S, 46); }
}

/** Stiff narrow feathers that lie forward over the root of the bill and its nostrils, as on a crow: they leave the skin and go straight on. */
export function layBristles(s: Stance, f: Flesh, k: Skull, amount: number, bill: number, D: Dress): void {
  const S = k.size, root = k.root.at.clone().applyMatrix4(s.head), ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(s.face), droop = deg(k.root.droop), n = Math.round(26 + 34 * amount); for (let j = 0; j < n; j++) {
    const b = lerp(-2.05, 2.05, (j + 0.6 * chance(j, 73)) / n), top = Math.cos(b), o = root.clone().addScaledVector(ahead, -(0.01 + 0.08 * chance(j, 75)) * S), d = new THREE.Vector3(Math.sin(b), top, 0).applyQuaternion(s.face), e = f.exit(o, d, 0.6 * S, -1); if (e <= 0) continue;
    const long = (0.07 * S + 0.34 * bill * amount * (0.55 + 0.45 * Math.max(0, top))) * (0.72 + 0.45 * chance(j, 77)), up = d.clone(), way = ahead.clone().addScaledVector(d, -0.1 - 0.06 * chance(j, 81)).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(s.face), Math.sin(droop) * 0.5).normalize(), p = o.addScaledVector(d, e + 0.002); up.addScaledVector(way, -up.dot(way)).normalize();
    feather(D, { kind: 'hackle', ribs: stray('hackle', p, way, up, long, z => 12 * z), wide: 0.045 * S * (0.8 + 0.4 * chance(j, 79)), places: ['lores', 'face', 'head', 'upperparts'], i: 2400 + j, long, flip: j % 2 === 0, root: 0.8, dome: 0.12 }); }
}
/** A comb: a fleshy blade along the top of the head, cut into points. */
export function combOf(s: Stance, f: Flesh, k: Skull, c: { height: number; points: number; color: string }, seed: number): THREE.BufferGeometry {
  const S = k.size, H = c.height * S, N = 64, V = 9, pos: number[] = [], col: number[] = [], idx: number[] = [], base = rgb(c.color), dir = (a: number) => new THREE.Vector3(0, Math.sin(a), Math.cos(a)).applyQuaternion(s.face), X = new THREE.Vector3(1, 0, 0).applyQuaternion(s.face);
  for (let i = 0; i <= N; i++) { const q = i / N, a = lerp(deg(24), deg(142), q), d = dir(a), r = f.exit(s.middle, d, S * 1.3, 0.5 * S), env = Math.sin(Math.PI * Math.min(1, 0.06 + q * 0.98)) ** 0.55, saw = Math.abs(((q * c.points) % 1) - 0.5) * 2, h = H * env * (0.42 + 0.58 * (1 - saw) ** 0.85) * (q > 0.93 ? lerp(1, 0.6, (q - 0.93) / 0.07) : 1), lean = dir(a + 0.32 * q); for (let j = 0; j <= 2 * V; j++) { const v = 1 - Math.abs(j - V) / V, sd = j < V ? 1 : -1, th = S * 0.055 * (1 - 0.78 * v ** 1.4) * (0.4 + 0.6 * env) * (j === V ? 0 : 1), p = s.middle.clone().addScaledVector(d, r - 0.05 * S).addScaledVector(lean, h * v + 0.05 * S * v).addScaledVector(X, sd * th + 0.012 * S * Math.sin(q * 7 + v * 2)); pos.push(p.x, p.y, p.z); const w = light(mixed(base, [0.35, 0.02, 0.03], 0.3 * (1 - v) + 0.16 * chance(i * 31 + j, seed))); col.push(...w); } }
  const M = 2 * V + 1; for (let i = 0; i < N; i++) for (let j = 0; j < 2 * V; j++) { const a = i * M + j, b = a + M; idx.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Wattles: two soft flaps that hang from the root of the bill. */
export function wattleOf(s: Stance, k: Skull, c: { length: number; color: string }, seed: number): THREE.BufferGeometry[] {
  const S = k.size, L = c.length * S, base = rgb(c.color); return [1, -1].map(sd => { const g = new THREE.SphereGeometry(1, 28, 22), P = g.getAttribute('position'), col = new Float32Array(P.count * 3), X = new THREE.Vector3(1, 0, 0).applyQuaternion(s.face), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(s.face), top = new THREE.Vector3(sd * 0.2 * k.wx, k.root.at.y - 0.12 * k.hy, k.root.at.z - 0.09 * S).applyMatrix4(s.head), dn = new THREE.Vector3(0, -1, 0); for (let i = 0; i < P.count; i++) { const y = P.getY(i), v = (1 - y) / 2, w = 0.4 + 0.6 * smooth(0, 0.7, v), p = top.clone().addScaledVector(dn, L * v).addScaledVector(Z, P.getZ(i) * L * 0.36 * w - 0.12 * L * v).addScaledVector(X, P.getX(i) * L * 0.085 * w + sd * 0.1 * L * v + 0.02 * L * Math.sin(v * 9 + P.getZ(i) * 4)); P.setXYZ(i, p.x, p.y, p.z); const c1: RGB = mixed(base, [0.4, 0.03, 0.04], 0.34 * (1 - v) + 0.14 * chance(i, seed)), q = light(c1); col.set(q, 3 * i); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); if (new THREE.Vector3().crossVectors(X, dn).dot(Z) * 1 > 0) { /* the ball's own turn is kept */ } g.computeVertexNormals(); return g; });
}
