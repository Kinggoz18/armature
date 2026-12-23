// A hand and what is in it: how thick a thing is where fingers close on it, where in the hand it lies, and how the hand has to be turned for a
// thing to be where it is used. Hands are made elsewhere; here is only how one and a thing fit each other.
import * as THREE from 'three';
import { add3, by, cross3, lerp3, sub3, unit3, type Turn, type V3 } from './field.ts';
import type { Bones } from './bones.ts';
import { handOf, type Hand, type HandShape } from './hands.ts';
import { turnTo, type Taken } from './hold.ts';

/** How large a thing is where a hand closes on it, half across its own x and its own z: a mesh, a group or a geometry, its grip at its own nothing and its length along y. */
export function gripSize(thing: unknown, hand: number): { r: number; x: number; z: number } {
  const g = thing as THREE.BufferGeometry & THREE.Object3D, near = 0.3 * hand; let x = 0, z = 0, r = 0; const look = (q: THREE.BufferGeometry) => { const P = q.getAttribute('position'), I = q.index?.array, n = I ? I.length : P.count; for (let i = 0; i + 2 < n; i += 3) { const v = [0, 1, 2].map(k => (I ? I[i + k] : i + k)), ys = v.map(k => P.getY(k)); if (Math.min(...ys) > near || Math.max(...ys) < -near) continue; for (const k of v) { if (Math.hypot(P.getX(k), P.getZ(k)) > 0.6) continue; x = Math.max(x, Math.abs(P.getX(k))); z = Math.max(z, Math.abs(P.getZ(k))); r = Math.max(r, Math.hypot(P.getX(k), P.getZ(k))); } } };
  if (g?.isBufferGeometry) look(g); else if (g?.isObject3D) { g.updateMatrixWorld(true); const back2 = g.matrixWorld.clone().invert(); g.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh) { const c = q.geometry.clone().applyMatrix4(back2.clone().multiply(q.matrixWorld)); look(c); c.dispose(); } }); } if (!r) return { r: 0.014, x: 0.014, z: 0.014 }; return { r: Math.max(0.004, Math.abs(x - z) < 0.25 * Math.max(x, z) ? Math.max(x, z) : r), x, z };
}
/** How a hand has something: how thick it is there, whether it is broad and lies in an open hand, and whether it is held between finger and thumb. */
export interface Holding { r: number; broad: { thin: number; across: boolean } | null; pinch: boolean; flip?: boolean; /** How far up its own y it is held, for what stands on the ground. */ slide?: number }
export const handFor = (side: 1 | -1, long: number, thing: Holding | null, shape: HandShape, o: { slim: number; old: number; child: number; muscle: number }): Hand => (thing?.pinch ? handOf(side, long, 'pinch', null, o) : handOf(side, long, shape, !thing ? null : thing.broad ? { r: 0.06 } : { r: thing.r }, o));
/** Where a pen is held between the tips of thumb and first finger, and the way it points, from the fork between them. */
export const pinOf = (h: Hand): { at: V3; way: V3 } => { const at = lerp3(h.digits[0][3], h.digits[1][3], 0.5), fork = add3(lerp3(h.digits[0][1], h.digits[1][0], 0.62), [0, 0, 1], 0.05 * h.long); return { at, way: unit3(sub3(at, fork)) }; };
/** The middle of what a hand closes on, in the hand's own frame. */
export const inHand = (q: Holding, hand: Hand, side: number, long: number): V3 => (q.broad ? [-side * (0.074 * long + q.broad.thin), -0.44 * long, 0] : hand.hold.at);
/** Where a hand closes on what it holds, and how that is turned in it. */
export function gripAt(q: Holding, b: Bones, i: number, long: number, given?: Hand): { at: V3; turn: Turn } {
  const a = b.arms[i], hand = given ?? handFor(a.side, long, q, 'grip', { slim: 0.5, old: 0, child: 0, muscle: 0.4 }); if (q.pinch) { const p = pinOf(hand), y = by(a.hand, p.way), x = unit3(cross3(y, by(a.hand, [a.side, 0, 0]))); return { at: add3(a.wrist, by(a.hand, p.at)), turn: [x, y, cross3(x, y)] }; }
  const X = unit3(cross3(hand.hold.up, hand.hold.ahead)), T: Turn = [by(a.hand, X), by(a.hand, hand.hold.up), by(a.hand, unit3(cross3(X, hand.hold.up)))], at = add3(a.wrist, by(a.hand, inHand(q, hand, a.side, long))); if (q.broad && !q.broad.across) { const x = T[2], z: V3 = [-T[0][0], -T[0][1], -T[0][2]]; T[0] = x; T[2] = z; }
  const turn: Turn = q.flip ? [T[0], [-T[1][0], -T[1][1], -T[1][2]], [-T[2][0], -T[2][1], -T[2][2]]] : T; if (q.slide) { /* what stands on the ground stands straight, whatever the wrist does */ const y: V3 = [0, 1, 0], z = unit3([turn[2][0], 0, turn[2][2] + 1e-6]); return { at: add3(at, y, -q.slide), turn: [cross3(y, z), y, z] }; } return { at, turn };
}
const PLAIN = { slim: 0.5, old: 0, child: 0, muscle: 0.4 };
/** How the wrist is and how the hand is turned for a thing that is where it is used, when the use says how a hand takes it. */
export function exactFor(side: 1 | -1, long: number, q: Holding, g: { at: V3; turn: Turn }, taken: Taken | null): { wrist: V3; hand: Turn; elbow: V3 } | undefined {
  if (!taken) return undefined; const small = 'palm' in taken, own: Holding = { ...q, pinch: small }, hand = handFor(side, long, own, 'grip', PLAIN), turn = small ? turnTo(pinOf(hand).way, [-side, 0, 0], g.turn[1], taken.palm) : turnTo(hand.hold.up, hand.hold.ahead, taken.thumb, taken.fingers); return { wrist: add3(g.at, by(turn, small ? pinOf(hand).at : inHand(own, hand, side, long)), -1), hand: turn, elbow: taken.elbow };
}
