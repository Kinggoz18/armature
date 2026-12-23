// What somebody has on who is hurt, or once was: a patch over an eye, an arm in a sling, a limb in plaster. Each is laid on this body as it stands or sits.
import * as THREE from 'three';
import type { Bones } from './bones.ts';
import type { Piece } from './clothes.ts';
import { strap, tube } from './extras.ts';
import { fabric } from './fabric.ts';
import { add3, cross3, dot3, field, lerp3, mix, smooth, sub3, unit3, type V3 } from './field.ts';
import type { Features } from './head.ts';
import { geometryOf, rgb, type RGB } from './paint.ts';
import { Sewn } from './sew.ts';
import { curve } from './strands.ts';

const W: RGB = [1, 1, 1];
/** What a program or a sentence says of it, by the side it is on: 'left leg', { side: 'left' }, true. */
export const sideOf = (v: unknown): 'left' | 'right' => (/\bleft\b/i.test(typeof v === 'string' ? v : JSON.stringify(v ?? '')) ? 'left' : 'right');

/** A patch over an eye, on a cord that runs over the brow on the other side and under the ear on this one. In the head's own millimetres. */
export function eyePatch(F: Features, side: 'left' | 'right', color: string): Piece[] {
  const q = side === 'left' ? 1 : -1, e = F.eyes[q > 0 ? 1 : 0], c: V3 = e.at, S = new Sewn(), cord = new Sewn(), skull = F.solids[0], rows: V3[][] = [];
  // A shield that stands a little off the eye and comes down to the skin round it.
  for (let i = 0; i <= 8; i++) { const t = i / 8, r = t; rows.push(Array.from({ length: 36 }, (_, j) => { const a = (j / 36) * 6.2832, x = Math.sin(a) * 23.5 * r, y = Math.cos(a) * (Math.cos(a) > 0 ? 17 : 23) * r * (1 - 0.1 * Math.abs(Math.sin(a))), px = c[0] + x, py = c[1] + y + 1; let z = 130; for (let k = 0; k < 30; k++) { const d = field(F.solids, px, py, z); if (d < 0.5) break; z -= Math.max(0.5, d * 0.85); if (z < 30) break; } return [px, py, Math.max(z + 1.6, c[2] + e.r + 3.6 - 10 * r * r)] as V3; })); }
  S.sheet(rows, W, { round: true, flip: false }); const rim = rows[8]; tube(S, [...rim, rim[0]], 0.9, [0.7, 0.7, 0.7], 6);
  // The plane that the cord lies in: through the patch, over the other ear and round the back of the head.
  const at = (a: number): V3 => { const x = Math.sin(a), z = Math.cos(a); let r = 128, y = 10; for (let k = 0; k < 40; k++) { y = 17.5 - 0.247 * q * x * r - 0.045 * (z * r); const d = skull.d(x * r, y, z * r - 6); if (d < 3) break; r -= Math.max(0.4, (d - 2.4) * 0.8); if (r < 40) break; } return [x * r, y, z * r - 6]; };
  const from = q * 0.52, line = Array.from({ length: 49 }, (_, i) => at(from + q * (i / 48) * (6.2832 - 0.36))); tube(cord, line, 2, W, 6); const m = (g: Sewn, name: string): Piece => ({ name, geometry: geometryOf(g.mesh()), material: fabric('leather', new THREE.Color(...rgb(color)), null, 1) }); return [m(S, 'eye-patch'), m(cord, 'eye-patch-cord')];
}
/** A cloth under the forearm, from the elbow to the fingers, whose two ends go up over the shoulders and meet behind the neck. */
export function sling(b: Bones, side: 'left' | 'right', pad: number, color: string): Piece[] {
  const a = b.arms[side === 'left' ? 1 : 0], z = b.size, H = z.height, S = new Sewn(), d = unit3(sub3(a.wrist, a.elbow)), end = add3(a.wrist, d, 0.055 * H), F = b.chest.turn[2], up: V3 = unit3(add3(b.chest.turn[1], d, -dot3(b.chest.turn[1], d))), out = unit3(cross3(d, up)), fwd = dot3(out, F) < 0 ? [-out[0], -out[1], -out[2]] as V3 : out, rows: V3[][] = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, c = add3(add3(a.elbow, d, -0.02 * H), sub3(end, add3(a.elbow, d, -0.02 * H)), t), r = mix(z.rElbow, z.rWrist * 1.15, smooth(0, 0.9, t)) + pad + 0.006 * H + 0.002 * H * Math.sin(t * 15); rows.push(Array.from({ length: 19 }, (_, j) => { const q = mix(-0.62, Math.PI + 0.62, j / 18), y = -Math.sin(q), x = Math.cos(q), low = y < 0 ? 1.12 + 0.3 * Math.sin(Math.PI * t) : 1; return add3(add3(c, fwd, x * r * 1.05), up, y * r * low); })); }
  S.sheet(rows, W, { flip: false }); const nape = add3(add3(b.neck.at, b.chest.turn[1], 0.02 * H), F, -0.052 * H), e = side === 'left' ? 1 : -1, X = b.chest.turn[0], top = (s: number): V3 => add3(add3(add3(b.neck.at, X, s * 0.047 * H), b.chest.turn[1], 0.004 * H), F, 0.012 * H), over = (s: number): V3 => add3(add3(add3(b.chest.at, X, s * 0.05 * H), b.chest.turn[1], 0.055 * H), F, z.chestD + pad + 0.012 * H);
  const band = (from: V3[], s: number): void => { const pts = curve([...from, over(s), top(s), nape], 30), L = pts.map((p, i) => { const n = unit3(add3(sub3(p, add3(b.chest.at, b.chest.turn[1], dot3(sub3(p, b.chest.at), b.chest.turn[1]))), [0, 0.001, 0])); return { at: p, out: i > 24 ? unit3(add3(n, b.chest.turn[1], 0.6)) : n }; }); strap(S, L, t => mix(0.03, 0.011, smooth(0, 0.55, t)) * H, 0.0028 * H, W); };
  band([rows[15][18], lerp3(rows[15][18], over(-e), 0.4)], -e); band([rows[4][18], lerp3(rows[4][18], over(e), 0.4)], e);
  return [{ name: 'sling', geometry: geometryOf(S.mesh()), material: Object.assign(fabric('cotton', new THREE.Color(...rgb(color)), null, 1), { side: THREE.DoubleSide }) }];
}
/** A limb in plaster: a thick white shell from under the knee round the heel to the toes, or from under the elbow over the back of the hand; over whatever is worn there. */
export function plaster(b: Bones, limb: 'arm' | 'leg', side: 'left' | 'right', pad: number): Piece[] {
  const z = b.size, H = z.height, i = side === 'left' ? 1 : 0, S = new Sewn(), wrap = (P: V3[], R: number[], n: number, front: V3): void => { const line = curve(P, n), r = (t: number): number => { const q = t * (R.length - 1), k = Math.min(R.length - 2, Math.floor(q)); return mix(R[k], R[k + 1], q - k); }, rows: V3[][] = []; for (let k = 0; k < n; k++) { const t = k / (n - 1), d = unit3(sub3(line[Math.min(n - 1, k + 1)], line[Math.max(0, k - 1)])), f = unit3(add3(front, d, -dot3(front, d))), x = cross3(d, f), e = r(t) * (k === 0 || k === n - 1 ? 0.9 : 1); rows.push(Array.from({ length: 30 }, (_, j) => { const a = (j / 30) * 6.2832, w = 1 + 0.018 * Math.sin(k * 1.7 + j * 0.42) + 0.012 * Math.sin(k * 0.9 - j * 0.8); return add3(add3(line[k], f, Math.cos(a) * e * w), x, Math.sin(a) * e * w); })); } S.sheet([rows[0].map(() => line[0]), ...rows, rows[n - 1].map(() => line[n - 1])], (k, j) => { const s = 0.9 + 0.08 * Math.sin(k * 1.7 + j * 0.42); return [s, s, s * 0.98]; }, { round: true, flip: true }); };
  if (limb === 'leg') { const l = b.legs[i], T = l.foot, sole = add3(l.ankle, T[1], -0.45 * z.ankle); wrap([lerp3(l.knee, l.ankle, 0.1), lerp3(l.knee, l.ankle, 0.4), lerp3(l.knee, l.ankle, 0.85), add3(l.ankle, T[1], -0.006 * H)], [z.rCalf * 1.12 + pad, z.rCalf * 1.16 + pad, z.rAnkle * 1.3 + pad, z.rAnkle * 1.5 + pad].map(v => v + 0.007 * H), 40, l.shin[2]); wrap([add3(sole, T[2], -0.034 * H), add3(sole, T[2], 0.02 * H), add3(sole, T[2], 0.088 * H)], [z.ankle * 0.62, z.ankle * 0.68, z.ankle * 0.5].map(v => v + 0.004 * H), 22, T[1]); }
  else { const a = b.arms[i], hand = add3(a.wrist, a.hand[1], -0.045 * H); wrap([lerp3(a.elbow, a.wrist, 0.12), lerp3(a.elbow, a.wrist, 0.5), a.wrist, hand], [z.rFore * 1.1 + pad, z.rFore + pad, z.rWrist * 1.25 + pad, z.rWrist * 1.45].map(v => v + 0.006 * H), 36, a.fore[2]); }
  return [{ name: `plaster-${side}`, geometry: geometryOf(S.mesh()), material: new THREE.MeshStandardMaterial({ color: 0xf1efe8, vertexColors: true, roughness: 0.95 }) }];
}
