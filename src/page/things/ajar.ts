// What stands open in a still picture: a lid turned up on its hinge, a door on the side its knob is not on, a drawer pulled out. Where the hinge is, is read
// as it is for what moves by itself (moving.ts); and what was shut has an inside from now on: a niche behind a door, a box without a top under a lid.
import * as THREE from 'three';
import type { Spec } from './job.ts';
import type { Body, Face, Maker } from './maker.ts';
import { clamp, moved, rect, slab, turnAt, type Piece, type V2 } from './mesh.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), LEAF = /(?:^|-)(?:lid|door|hatch|flap|gate|shutter|cover|bonnet|hood|tailgate|ramp)(?:$|-)/;
/** How far one part stands open: turned by so many degrees about its hinge, or drawn out by a share of its depth. One number for every copy of it. */
export interface Ajar { turn?: number[]; slide?: number[] }
/** What was said of standing open, taken out of a part's description; null where it is shut, or where `open` means something else (a pipe open at its end, a box without a lid). */
export function ajar(kind: string, id: string, p: Spec): Ajar | null {
  const x = p.open ?? p.opened ?? p.ajar, list = Array.isArray(x) ? x : [x], one = list.find(v => v !== undefined && v !== null && v !== false && v !== 0), fitting = ['door', 'lid', 'drawer'].includes(kind), leaf = fitting || (kind === 'seashell' && p.on !== undefined) || ((LEAF.test(id) || p.leaf === true) && ['case', 'turned', 'vessel', 'seashell'].includes(kind) && p.on !== undefined && p.on !== null), far = num(one) && Math.abs(one) > 1.5 && ['case', 'turned', 'screen', 'plate', 'pad', 'grille', 'window'].includes(kind); if (x === undefined || (!leaf && !far)) return null;
  delete p.open; delete p.opened; delete p.ajar; delete p.leaf; const most = kind === 'drawer' ? 0.62 : kind === 'lid' ? 80 : p.style === 'oven' || /ramp|tailgate/.test(id) ? 86 : /door|gate|shutter|hatch/.test(id) || kind === 'door' ? 104 : 100;
  const of = (v: unknown): number => { if (v === undefined || v === null || v === false) return 0; if (v === true) return most; if (num(v)) return Math.abs(v) <= 1.5 ? clamp(Math.abs(v), 0, 1) * (kind === 'drawer' ? 0.9 : most) : kind === 'drawer' ? clamp(Math.abs(v) / 100, 0, 0.9) : clamp(Math.abs(v), 0, 180); const w = String(v).toLowerCase(); return /^(no|none|shut|closed|false)$/.test(w.trim()) ? 0 : most * (/ajar|slight|little|crack|\bbit\b/.test(w) ? 0.22 : /half|partly/.test(w) ? 0.5 : /wide|full|all the way/.test(w) ? (kind === 'drawer' ? 1.4 : 1.14) : 1); }, l = list.map(of); if (!l.some(v => v > 0)) return null; /* whoever measures it later has to know */ p.stoodOpen = true; return kind === 'drawer' ? { slide: l } : { turn: l };
}
/** On which side a door hangs: where it was said, and else on the left; of two or more beside one another those on the right hang on the right. */
export function hingeOf(p: Spec, seat: THREE.Matrix4, on: Body | null): string { if (typeof p.hinge === 'string') return p.hinge; if (!on || !(p.mirror === true || (num(p.row) && p.row > 1))) return 'left'; const c = on.box.getCenter(new THREE.Vector3()).applyMatrix4(on.frame), X = new THREE.Vector3().setFromMatrixColumn(seat, 0).normalize(), w = on.box.getSize(new THREE.Vector3()).length(); return new THREE.Vector3().setFromMatrixPosition(seat).sub(c).dot(X) > 0.01 * w ? 'right' : 'left'; }
/** An opening in a face of a box: where its middle is, in shares of that face, and how large it is, in metres. */
export interface Mouth { face: Face; at: V2; size: V2 }
/** A box with a way in on one of its upright sides: its walls, its back, and in each opening the lining there is and the boards. */
export function niche(line: (r: number) => V2[], depth: number, wall: number, edge0: number, h: number, wide: number, mouths: Mouth[]): { walls: Piece[]; holes: { x: number; y: number; w: number; h: number; from: number; to: number }[] } {
  const holes = mouths.map(k => ({ x: (k.at[0] * wide) / 2, y: h / 2 + (k.at[1] * h) / 2, w: Math.min(k.size[0], wide - wall), h: Math.min(k.size[1], h - wall), from: -depth / 2 + wall, to: depth / 2 })).map(k => ({ ...k, x: clamp(k.x, -(wide - k.w - wall) / 2, (wide - k.w - wall) / 2), y: clamp(k.y, (k.h + wall) / 2, h - (k.h + wall) / 2) }));
  // An edge is no rounder than the strip of wall is wide that is left beside an opening.
  const strip = Math.min(...holes.flatMap((k, i) => [wide / 2 - Math.abs(k.x) - k.w / 2, k.y - k.h / 2, h - k.y - k.h / 2, ...holes.slice(i + 1).map(o => Math.max(Math.abs(k.x - o.x) - (k.w + o.w) / 2, Math.abs(k.y - o.y) - (k.h + o.h) / 2))])), edge = Math.min(edge0, wall * 0.9, Math.max(1e-5, strip * 0.4)), l = line(Math.max(1e-5, strip * 0.9));
  return { walls: [moved(slab(l, depth - wall, edge, { steps: 4, holes: holes.map(k => rect(k.w, k.h, Math.min(k.w, k.h) * 0.02).map(p => [p[0] + k.x, p[1] + k.y] as V2)) }), new THREE.Matrix4().makeTranslation(0, 0, -depth / 2 + wall)), moved(slab([...l].map(p => [-p[0], p[1]] as V2).reverse(), wall, edge, { steps: 4 }), turnAt(0, 180, 0, 0, 0, -depth / 2 + wall)), ...holes.map(k => moved(slab(rect(k.w * 1.01, k.h * 1.01, 0), wall * 0.06, 0), new THREE.Matrix4().makeTranslation(k.x, k.y, k.from - wall * 0.04)))], holes };
}
/** One that was laid apart, and all that goes with it, brought to where it stands now. */
export function shifted(m: Maker, group: string, X: THREE.Matrix4): void {
  const p = new THREE.Vector3(), R = new THREE.Matrix3().setFromMatrix4(X), q = new THREE.Quaternion().setFromRotationMatrix(X); for (const [key, t] of m.trays) if (key.slice(0, key.indexOf('|')) === group) for (let i = 0; i < t.P.length; i += 3) { p.fromArray(t.P, i).applyMatrix4(X).toArray(t.P, i); p.fromArray(t.N, i).applyMatrix3(R).toArray(t.N, i); }
  const own = [...m.bodies].filter(([n]) => m.goes.get(n) === group), names = own.map(([n]) => n); for (const [, b] of own) { for (let i = 0; i < b.P.length; i += 3) p.fromArray(b.P, i).applyMatrix4(X).toArray(b.P, i); b.frame.premultiply(X); b.bvh = undefined; if (b.lay) b.lay.premultiply(q); if (b.ends) { b.ends.start.premultiply(X); b.ends.end.premultiply(X); } if (b.way) for (const w of b.way) w.applyMatrix4(X); }
  for (const [n, a] of Object.entries(m.places)) if (names.some(k => (n === k || n.startsWith(`${k}-`)) && ![...m.bodies.keys()].some(o => o.length > k.length && (n === o || n.startsWith(`${o}-`)) && !names.includes(o)))) m.places[n] = p.fromArray(a).applyMatrix4(X).toArray() as [number, number, number];
}
/** Turned open about its hinge, where the hinge is known. */
export function swung(m: Maker, group: string, degrees: number): void { const o = m.pivots.get(group), a = m.axes.get(group); if (!o || !a || !degrees) return; shifted(m, group, new THREE.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(new THREE.Matrix4().makeRotationAxis(a.clone().normalize(), THREE.MathUtils.degToRad(degrees))).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z))); }
