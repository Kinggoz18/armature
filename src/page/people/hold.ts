// What is in the hands, held as it is used: its far end where it works (a pen on paper, a violin under the chin), laid across what the other
// hand holds (a bow over strings), or carried by two hands. The thing says how long it is and how deep; the arm goes where that puts the hand.
import * as THREE from 'three';
import { add3, both, by, clamp, cross3, dot3, len3, smooth, sub3, turned, unit3, type Turn, type V3 } from './field.ts';
import type { Bones } from './bones.ts';

/** What a thing measures from where it is held: how far it goes along its own y, its box, and a cut through it at a height. */
export interface Lie { tip: number; tail: number; box: THREE.Box3; cut(y: number): [number, number][] }
export function lieOf(thing: unknown): Lie {
  const g = thing as THREE.BufferGeometry & THREE.Object3D, tri: number[] = [], box = new THREE.Box3(), v = new THREE.Vector3(), take = (q: THREE.BufferGeometry, m: THREE.Matrix4 | null) => { const P = q.getAttribute('position'); if (!P) return; const I = q.index?.array, n = I ? I.length : P.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P as THREE.BufferAttribute, I ? I[i] : i); if (m) v.applyMatrix4(m); box.expandByPoint(v); tri.push(v.x, v.y, v.z); } };
  if (g?.isBufferGeometry) take(g, null); else if (g?.isObject3D) { g.updateMatrixWorld(true); const back = g.matrixWorld.clone().invert(); g.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh) take(q.geometry, back.clone().multiply(q.matrixWorld)); }); } if (box.isEmpty()) box.set(new THREE.Vector3(-0.01, -0.01, -0.01), new THREE.Vector3(0.01, 0.01, 0.01));
  return { tip: box.max.y, tail: box.min.y, box, cut: y => { const out: [number, number][] = []; for (let t = 0; t + 8 < tri.length; t += 9) for (let k = 0; k < 3; k++) { const a = t + 3 * k, b = t + 3 * ((k + 1) % 3), ya = tri[a + 1], yb = tri[b + 1]; if ((ya < y) === (yb < y)) continue; const f = (y - ya) / (yb - ya); out.push([tri[a] + (tri[b] - tri[a]) * f, tri[a + 2] + (tri[b + 2] - tri[a + 2]) * f]); } return out; } };
}
/** How it is used. */
export interface Use { /** A point in the person's frame, or a place on the body, for its far end. */ to: V3 | string | null; /** What it lies across: a way, or what the other hand holds. */ across: V3 | 'other' | null; /** How far along that, from its far end, 0 to 1. */ along: number }
const PLACES: Record<string, string> = { chin: 'chin', jaw: 'chin', shoulder: 'chin', neck: 'chin', collarbone: 'chin', mouth: 'mouth', lips: 'mouth', eye: 'eye', eyes: 'eye', face: 'eye', ear: 'ear', head: 'ear', teeth: 'mouth', tongue: 'mouth', moustache: 'lip', mustache: 'lip', whiskers: 'lip', nose: 'nose', cheek: 'cheek', cheeks: 'cheek', forehead: 'brow', brow: 'brow', temple: 'brow', hair: 'hair', scalp: 'hair', fringe: 'brow', beard: 'beard' };
/** Where on the head each of these is, from its middle, in thousandths of a head's height over 232, on the side of the hand; and which way what is held there comes to it. */
const ON_HEAD: Record<string, { at: V3; way: V3 }> = { lip: { at: [16, -56, 103], way: [-0.35, 0.82, -0.45] }, nose: { at: [6, -32, 119], way: [-0.2, 0.85, -0.48] }, cheek: { at: [54, -42, 80], way: [-0.62, 0.72, -0.3] }, brow: { at: [26, 50, 97], way: [-0.45, 0.82, -0.35] }, hair: { at: [66, 96, 18], way: [-0.62, 0.72, -0.12] }, beard: { at: [22, -112, 84], way: [-0.35, 0.8, -0.48] } };
/** The place on the body meant by a word; null if there is none. */
export const placeWord = (w: string): string | null => PLACES[w.trim().toLowerCase().replace(/^(the |his |her |their |left |right )+/, '')] ?? null;

/** How a hand takes it: closed round it, the fingers and the thumb's side each going one way; or between finger and thumb, the palm turned so. And where the elbow goes. */
export type Taken = { fingers: V3; thumb: V3; elbow: V3 } | { palm: V3; elbow: V3 };
/** A turn that brings two ways of a thing's own onto two ways given; the second as nearly as the first allows. */
export function turnTo(a: V3, b: V3, A: V3, B: V3): Turn {
  const square = (p: V3, q: V3): Turn => { const x = unit3(p), y = unit3(add3(q, x, -dot3(q, x))); return [x, y, cross3(x, y)]; }, L = square(a, b), W = square(A, B); return [0, 1, 2].map(k => add3(add3([W[0][0] * L[0][k], W[0][1] * L[0][k], W[0][2] * L[0][k]], W[1], L[1][k]), W[2], L[2][k])) as Turn;
}
/** Where the hand has to hold a thing, and how the thing is turned there, for its use; from how the person stands now. `other`: what the other hand holds, and where. */
export function heldFor(use: Use, lie: Lie, side: 1 | -1, b: Bones, way: V3 | null, other: { lie: Lie; at: V3; turn: Turn } | null, /** How far from the hand it touches, if not by its middle. */ touch?: number): { at: V3; turn: Turn; point: V3; taken?: Taken } | null {
  const H = b.size.height, k = b.size.head / 232, C = b.chest.turn, T = b.head.turn, on = (x: number, y: number, z: number): V3 => add3(b.head.at, by(T, [x * k, (y + 25) * k, (z + 8) * k])), body = (v: V3): V3 => by(C, [v[0] * side, v[1], v[2]]), shoulder = b.arms[side > 0 ? 1 : 0].shoulder;
  /** Its own frame when its y goes one way and its z as nearly another as it can. */
  const frame = (y: V3, z: V3): Turn => { let q = add3(z, y, -dot3(z, y)); if (len3(q) < 0.05) q = add3(body([0, 0, 1]), y, -dot3(body([0, 0, 1]), y)); const Z = unit3(q); return [cross3(y, Z), y, Z]; };
  if (use.across) {
    // The line it lies on, the point of that line, and the side it comes from.
    let line: V3, up: V3, point: V3; if (use.across === 'other') { if (!other) return null; const y = other.lie.tip - clamp(use.along, 0, 1) * (other.lie.tip - other.lie.tail), near = other.lie.cut(y).filter(q => Math.abs(q[0]) < 0.022), top = near.length ? Math.max(...near.map(q => q[1])) : other.lie.box.max.z; line = other.turn[1]; up = other.turn[2]; point = add3(add3(other.at, line, y), up, top); }
    else { if (!Array.isArray(use.to)) return null; line = unit3(use.across); up = [0, 1, 0]; point = use.to; }
    // The side of it that works is the one that stands out from the line it is held by: the hair of a bow, the edge of a blade.
    const far = touch ?? lie.tip * 0.52, c = lie.cut(far), ex = (f: (q: [number, number]) => number) => (c.length ? Math.max(...c.map(f)) : 0), all: [number, V3][] = [[ex(q => q[0]), [1, 0, 0]], [ex(q => -q[0]), [-1, 0, 0]], [ex(q => q[1]), [0, 0, 1]], [ex(q => -q[1]), [0, 0, -1]]], best = all.reduce((a, q) => (q[0] > a[0] + 0.0015 ? q : a), all[3]);
    let d = unit3(cross3(line, up)); if (len3(sub3(add3(point, d, -far), shoulder)) > len3(sub3(add3(point, d, far), shoulder))) d = [-d[0], -d[1], -d[2]]; const W: V3 = [-up[0], -up[1], -up[2]], Z: V3 = Math.abs(best[1][2]) > 0.5 ? [W[0] * best[1][2], W[1] * best[1][2], W[2] * best[1][2]] : cross3([W[0] * best[1][0], W[1] * best[1][0], W[2] * best[1][0]], d);
    return { at: add3(add3(point, d, -far), up, Math.max(0, best[0]) + 0.0006), turn: frame(d, Z), point, taken: { thumb: d, fingers: ((f: V3): V3 => (dot3(f, body([0.2, 0, 1])) < 0 ? [-f[0], -f[1], -f[2]] : f))(cross3(d, W)), elbow: [0.9, -0.55, -0.15] } };
  }
  // The hand comes from under a fiddle's neck, its fingers up and over; round a cup or a pipe, the palm to the face; under a spyglass; and lays an ear-piece to the ear.
  const taking = (w: string, Y: V3): Taken => { const t: V3 = w === 'chin' ? [-Y[0], -Y[1], -Y[2]] : Y, p = body([-1, 0, 0]); return { thumb: t, fingers: w === 'chin' ? add3([0, 1, 0], body([0, 0, -1]), 0.15) : w === 'mouth' ? body([-1, 0.05, -0.12]) : w === 'eye' ? add3([0, 1, 0], p, 0.75) : side > 0 ? cross3(t, p) : cross3(p, t), elbow: w === 'chin' ? [0.05, -1, 0.15] : w === 'mouth' ? [0.62, -0.9, 0.1] : [0.6, -0.85, 0.05] }; };
  if (typeof use.to === 'string') {
    // To the body: what goes under the chin points away over the arm; what goes to the mouth, the eye or the ear comes from in front and below.
    const w = placeWord(use.to), short = lie.tip < 0.17; if (!w) return null; const spot = ON_HEAD[w]; if (spot) { const Y = unit3(way ?? body(spot.way)), point = on(side * spot.at[0], spot.at[1], spot.at[2]); return { at: add3(point, Y, -lie.tip), turn: frame(Y, body([0, 0, 1])), point, taken: taking('mouth', Y) }; } const point = w === 'chin' ? on(side * 38, -138, 48) : w === 'mouth' ? on(0, -68, 100) : w === 'eye' ? on(side * 31, 0, 101) : on(side * 84, -20, 14);
    const y = way ?? body(w === 'chin' ? [-0.62, 0.05, -0.78] : w === 'mouth' ? (short ? [-0.12, 0.88, -0.46] : [-0.14, 0.62, -0.77]) : w === 'eye' ? [-0.08, 0.03, -1] : [-0.12, 0.96, -0.26]), Y = unit3(y); const deep = w === 'chin' ? Math.max(0, thickAt(lie) - 0.03) : 0 /* what is thicker than fits under a chin is held lower: it must not stand before the face */; return { at: add3(add3(point, Y, -lie.tip - 0.4 * deep), [0, 1, 0], -deep), turn: frame(Y, w === 'chin' ? add3([0, 1, 0], body([-1, 0, 0.35]), 0.5) : w === 'ear' ? body([-1, 0, 0]) : w === 'mouth' && short ? body([0, 0, 1]) : [0, 1, 0]), point, taken: taking(w, Y) };
  }
  if (Array.isArray(use.to)) {
    // To a point: from where the elbow is by itself; what is short, a pen or a needle, stands steeper on what it touches.
    const elbow = add3(shoulder, body([0.055 * H, -0.165 * H, 0.02 * H])), low = smooth(0.06 * H, -0.12 * H, use.to[1] - elbow[1]), Y = way ?? unit3(add3(unit3(sub3(use.to, elbow)), [0, -1, 0], low * (lie.tip < 0.24 ? 1.05 : 0.2))); return { at: add3(use.to, Y, -lie.tip), turn: frame(Y, add3([0, 1, 0], body([0, 0, 1]), 0.4)), point: use.to, ...(lie.tip < 0.24 ? { taken: { palm: body([-0.62, -0.75, 0.05]), elbow: [0.75, -0.6, -0.35] } as Taken } : {}) };
  }
  return null;
}
/** How far a thing stands up, on its upper side, near its far end. */
export const thickAt = (lie: Lie): number => { const c = lie.cut(lie.tip - 0.2 * (lie.tip - lie.tail)); return c.length ? Math.max(...c.map(q => q[1])) : 0; };
/** A book, a letter, a slate: thin, longer than it is wide, small enough for two hands; it is held up to be read. */
export const isRead = (lie: Lie): boolean => { const s = lie.box.getSize(new THREE.Vector3()); return s.y < 0.07 && Math.max(s.x, s.z) < 0.5 && Math.min(s.x, s.z) > 0.05 && Math.abs(s.x - s.z) > 0.022; };
/** Where the middle of something in both hands is that is at the lips: its upper edge there and the rest of it below, so that the face is seen over it. */
export function atLips(b: Bones, lie: Lie): V3 { const k = b.size.head / 232, s = lie.box.getSize(new THREE.Vector3()), W = b.waist.turn, yaw = (Math.atan2(W[2][0], W[2][2]) * 180) / Math.PI; return add3(add3(b.head.at, by(b.head.turn, [0, (-68 + 25) * k, (100 + 8) * k])), by(turned(0, yaw), [0, -0.5 * s.y + Math.min(0.012, 0.2 * s.y), 0.5 * Math.min(s.z, 0.12) + 0.002])); }
/** Something broad carried before the body in two hands: where it is, and how each hand has it: from below at the ends when it is flat, from both sides when it is not. */
export function carried(lie: Lie, b: Bones, where: V3 | string | null): { at: V3; turn: Turn; hands: { wrist: V3; hand: Turn; elbow: V3 }[] } {
  // To the mouth, the ear or the eyes with both hands: its near side is there, a little under it.
  const w0 = typeof where === 'string' ? placeWord(where) : null, k0 = b.size.head / 232, at0 = w0 ? (ON_HEAD[w0]?.at ?? (w0 === 'mouth' ? [0, -68, 100] : w0 === 'eye' ? [0, 0, 104] : w0 === 'ear' ? [84, -20, 14] : [0, -110, 80])) : null, near: V3 | null = at0 ? add3(b.head.at, by(b.head.turn, [at0[0] * k0, (at0[1] + 25) * k0, (at0[2] + 8) * k0])) : null, half0 = lie.box.getSize(new THREE.Vector3()).multiplyScalar(0.5), ahead0 = unit3([b.head.turn[2][0], 0, b.head.turn[2][2]]), to: V3 | null = near ? add3(add3(near, ahead0, half0.z + 0.002), [0, 1, 0], -0.35 * half0.y) : typeof where === 'string' ? null : where;
  const H = b.size.height, L = b.size.hand, read = !near && isRead(lie), /* however far the back is bent, a box is carried level and a cup does not spill */ W = b.waist.turn, yaw = (Math.atan2(W[2][0], W[2][2]) * 180) / Math.PI, level = W[1][1] < 0.975 || !!to ? turned(0, yaw) : W, C = read ? both(level, turned(-36, 0)) : level, c = lie.box.getCenter(new THREE.Vector3()), h = lie.box.getSize(new THREE.Vector3()).multiplyScalar(0.5), reach = (k: number): number => lie.cut(lie.box.min.y + k * 2 * h.y).reduce((a, q) => Math.max(a, Math.abs(q[0] - c.x)), 0), flat = h.y < 0.035 || (reach(0.04) > 0.8 * h.x && reach(0.35) < 0.86 * h.x && reach(0.6) < 0.86 * h.x), mid = to ?? add3(b.waist.at, by(level, [0, (read ? 0.095 : flat ? 0.05 : 0.035) * H, b.size.waistD + b.size.belly + h.z + (read ? 0.075 : 0.05) * H])), at = add3(mid, by(C, [c.x, c.y, c.z]), -1);
  return { at, turn: C, hands: [-1, 1].map(s => {
    const f = unit3(by(C, flat ? [-s * 0.5, 0.05, 0.86] : [-s * 0.12, -0.2, 1])), palm = by(C, flat ? [-s * 0.1, 1, 0] : [-s, 0.12, 0]), p = unit3(add3(palm, f, -dot3(palm, f))), t = s > 0 ? cross3(p, f) : cross3(f, p), hand: Turn = [cross3([-f[0], -f[1], -f[2]], t), [-f[0], -f[1], -f[2]], t], touch = add3(mid, by(C, flat ? [s * (h.x - 0.028), -h.y, -0.12 * h.z] : [s * h.x, -0.3 * h.y, -0.1 * h.z]));
    return { wrist: add3(touch, by(hand, [-s * 0.085 * L, (flat ? -0.62 : -0.52) * L, 0]), -1), hand, elbow: [0.72, -0.75, -0.3] };
  }) };
}
