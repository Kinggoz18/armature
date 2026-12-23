// What drives a boat that has neither oars nor sails nor a screw to be seen: a paddle or two lying in a canoe, or a wheel of boards at each side of a
// steamer, half hidden in its box, which goes round when the boat is under way.
import * as THREE from 'three';
import { Said, type Spec } from './job.ts';
import type { Maker } from './maker.ts';
import { at, block, clamp, drum, facing, limb, moved, OUT, rod, slab, soft, tube, type V2, type V3 } from './mesh.ts';

const TAU = Math.PI * 2, plain = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** So many paddles laid in an open boat, along it: the grip on its floor, the blade up on a seat. */
export function laidIn(m: Maker, given: unknown, o: { /** Its seats, from the stern on: how high each is and where along the boat. */ seats: { y: number; z: number }[]; floor: number; long: number; beam: number }): void {
  const n = clamp(Math.round(plain(given) ? given : 1), 1, 6), L = clamp(o.long * 0.32, 0.9, 1.7), wood = m.stuff('varnished beech', 'beech'), dark = m.stuff('varnished walnut', 'walnut');
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? -1 : 1, seat = o.seats.length ? o.seats[i % 2 ? 0 : o.seats.length - 1] : { y: o.floor + 0.12, z: 0 }, way = seat.z >= 0 ? 1 : -1, from = new THREE.Vector3(s * o.beam * 0.15, o.floor + 0.026, seat.z - way * L * 0.74), to = new THREE.Vector3(s * o.beam * 0.1, seat.y + 0.021, seat.z), M = facing(from, to.sub(from).normalize());
    m.lay(rod([0, 0, 0], [0, 0, L * 0.68], 0.0145, 14), wood, M); m.lay(limb([[-0.055, 0, 0], [0, 0, 0.004], [0.055, 0, 0]], [[0.022, 0.026], [0.027, 0.03], [0.022, 0.026]], { square: 0, sides: 14 }), dark, M);
    m.lay(limb([[0, 0, L * 0.64], [0, 0, L * 0.72], [0, 0, L * 0.86], [0, 0, L * 0.97], [0, 0, L]], [[0.03, 0.028], [0.12, 0.016], [0.19, 0.011], [0.15, 0.009], [0.08, 0.008]], { square: 0.45, up: [1, 0, 0], sides: 18 }), i % 2 ? dark : wood, M);
  }
}

/** A wheel at each side, a fifth of it in the water, under a box with its rays; each goes round by itself about the axle that joins them. */
export function sideWheels(m: Maker, given: unknown, o: { long: number; beam: number; /** Half the hull's width at a height, so far along. */ half: (z: number, y: number) => number; /** Where along it a share of its length is. */ z: (u: number) => number; deck: (z: number) => number; stripe: unknown }): void {
  const g = (given && typeof given === 'object' && !Array.isArray(given) ? given : {}) as Spec, q = new Said(`${m.where} paddles`, g), D = q.num('diameter', 0.4, 14, clamp(o.long * 0.115, 0.8, 8)), R = D / 2, z = o.z(q.num('at', 0, 1, 0.5)), y = R - D * 0.21, W = q.num('width', 0.1, 5, D * 0.3), n = Math.round(q.num('boards', 6, 30, 13)), wood = m.stuff(q.stuff('material'), 'worn red paint'), iron = m.stuff('worn iron', 'iron'), white = m.stuff(q.stuff('box'), 'white paint'), gold = m.stuff('brass', 'brass');
  for (const s of [1, -1]) {
    const x = s * (Math.max(o.half(z, 0.1), o.half(z, y)) + W * 0.62), side = s > 0 ? 'left' : 'right', turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), C = (r: number, a: number, e = 0): V3 => [x + e, y + Math.sin(a) * r, z + Math.cos(a) * r];
    m.apart(`paddle-wheel-${side}`, [x, y, z], () => {
      for (const e of [-0.4, 0.4]) for (const r of [R * 0.96, R * 0.62]) m.lay(tube(Array.from({ length: 48 }, (_, i) => C(r, (TAU * i) / 48, e * W)), R * 0.017, { sides: 6, closed: true }), iron); m.lay(moved(drum(R * 0.13, W * 1.02, R * 0.02, 24), new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x - W * 0.51, y, z)), iron);
      for (let i = 0; i < n; i++) { const a = (TAU * i) / n, up = new THREE.Vector3(0, Math.sin(a), Math.cos(a)), X = new THREE.Vector3(1, 0, 0); m.lay(block(W, R * 0.25, R * 0.03, R * 0.004), wood, new THREE.Matrix4().makeBasis(X, up, X.clone().cross(up)).setPosition(...C(R * 0.87, a))); for (const e of [-0.4, 0.4]) m.lay(rod(C(R * 0.08, a, e * W), C(R * 0.97, a, e * W), R * 0.014, 6), iron); }
    }, turned, [1, 0, 0]);
    // The box: an arch over it from the water's edge up, closed on the outside but for the rays that let the spray out.
    const Rb = R * 1.09, low = -Math.asin(clamp((y - 0.12 * R) / Rb, 0, 0.5)), arc = (r: number, k = 40): V2[] => Array.from({ length: k + 1 }, (_, i) => { const a = low + ((Math.PI - 2 * low) * i) / k; return [Math.cos(a) * r, Math.sin(a) * r]; }), face = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition(x - s * W * 0.6, y, z), wide = W * 1.18, t = R * 0.035;
    m.carrier(`paddle-box-${side}`, new THREE.Matrix4(), false, () => {
      m.lay(slab([...arc(Rb), ...arc(Rb - t).reverse()], wide, t * 0.2, { both: true }), white, face); const rays: V2[][] = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * ((i + 0.5) / 9), h = 0.105; return soft([[Math.cos(a - h * 0.55) * R * 0.36, Math.sin(a - h * 0.55) * R * 0.36], [Math.cos(a - h) * R * 0.9, Math.sin(a - h) * R * 0.9], [Math.cos(a + h) * R * 0.9, Math.sin(a + h) * R * 0.9], [Math.cos(a + h * 0.55) * R * 0.36, Math.sin(a + h * 0.55) * R * 0.36]], R * 0.03, true); });
      m.lay(moved(slab(arc(Rb), t * 0.8, t * 0.15, { holes: rays }), at(0, 0, wide - t * 0.8)), white, face); m.lay(moved(tube(arc(Rb * 1.004).map(p => [p[0], p[1], 0] as V3), t * 0.6, { sides: 8 }), at(0, 0, wide)), m.stuff(o.stripe as never, 'worn red paint'), face); m.lay(moved(drum(R * 0.2, t, t * 0.3, 32), OUT.clone().setPosition(0, R * 0.06, wide)), gold, face);
    }); m.spot(`paddle-box-${side}`, [x, y + Rb, z]);
  } q.rest(q.known());
}
