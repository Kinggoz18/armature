// Somebody as the kit needs them while it still finds out where everybody stands: the body from the same solids in wide steps, as thick as what is worn over
// it, a plain head and plain hands, under the names that the real ones will have. It is a hundredth of the work, and nobody ever sees it.
import * as THREE from 'three';
import { placed, rule, skin, type Box, type Solid, type Turn, type V3 } from './field.ts';
import { footOf } from './feet.ts';
import { geometryOf } from './paint.ts';
import type { Bones, Size } from './bones.ts';
import type { Piece } from './clothes.ts';

const PLAIN = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9 });
const boxOf = (l: readonly Solid[], pad: number): Box => { const b: Box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const s of l) if (!s.cut) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], s.box[i] - pad); b[i + 3] = Math.max(b[i + 3], s.box[i + 3] + pad); } return b; };
/** The surface of some solids in steps of one size, let out by as much as is worn there. */
function net(name: string, l: readonly Solid[], cell: number, out: (p: V3) => number): Piece {
  const q = boxOf(l, cell * 1.6), s = skin(l, rule([q[0], q[3], cell]), rule([q[1], q[4], cell]), rule([q[2], q[5], cell]), { exact: 1 }), n = s.pos.length, col = new Float32Array(n).fill(1); for (let i = 0; i < n; i += 3) { const by = out([s.pos[i], s.pos[i + 1], s.pos[i + 2]]); for (let k = 0; k < 3; k++) s.pos[i + k] += s.nor[i + k] * by; /* the ground bears them where it is */ s.pos[i + 1] = Math.max(-0.002, s.pos[i + 1]); }
  return { name, geometry: geometryOf({ pos: s.pos, nor: s.nor, col, index: s.index }), material: PLAIN } as Piece;
}
export function coarseOf(o: { b: Bones; h: number; trunk: Solid[]; arms: Solid[][]; legs: Solid[][]; head: Solid; /** How far the hair stands off the top of the head. */ top: number; hands: { solids: Solid[]; turn: Turn; at: V3 }[]; size: Size; pad: { trunk: number; legs: number } }): Piece[] {
  const { b, h, pad } = o, hip = b.pelvis.at[1], feet = o.legs.length ? b.legs.flatMap((l, i) => footOf(i ? 1 : -1, o.size).map(s => placed(s, l.foot, l.ankle))) : [], mid = (o.head.box[1] + o.head.box[4]) / 2;
  return [
    net('skin', [...o.trunk, ...o.arms.flat(), ...o.legs.flat()], h / 58, p => (p[1] < hip - 0.02 * h ? pad.legs : Math.abs(p[0] - b.chest.at[0]) > 0.13 * h ? 0.7 * pad.trunk : pad.trunk) * 0.8),
    ...(feet.length ? [net('shoes', feet, h / 84, () => 0.004 * h)] : []), net('head', [o.head], h / 70, p => (p[1] > mid ? o.top : 0)),
    ...o.hands.map((q, i) => net(`hand-${i ? 'left' : 'right'}`, q.solids.map(s => placed(s, q.turn, q.at)), h / 190, () => 0)),
  ].filter(p => p.geometry.index!.count > 2);
}
