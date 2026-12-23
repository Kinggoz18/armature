// What goes by itself in a made thing: a lid that lifts, a door that swings out, a pendulum, a lever. A part that is named to move is laid apart, with
// all that stands on it, and where it is joined to the rest is read from its shape and its place: a lid at its back edge, a door at the side its knob
// is not on, a pendulum at its upper end, a lever at its foot, and what goes round at its own middle.
import * as THREE from 'three';
import type { Spec } from './job.ts';
import type { Maker } from './maker.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), isObj = (x: unknown): x is Spec => !!x && typeof x === 'object' && !Array.isArray(x);
/** Under which name a part moves, and what was asked of it. */
export interface Asked { group: string; asked: Spec }
/** One part that moves: where it was set, out of the face along +Z and up it along +Y; nothing for what stands free. */
export interface Going { group: string; name: string; id: string; kind: string; seat: THREE.Matrix4 | null; asked: Spec; hinge?: string; /** How deep a drawer is. */ deep?: number }
/** Parts that turn by themselves whatever is said: each knows its own axle. */
export const TURNS = new Set(['wheel', 'crank', 'gear', 'disc', 'blades', 'roller', 'tonearm', 'dial']);
const OPENS = /lid|door|hatch|flap|gate|shutter|cover|bonnet|hood|tailgate|ramp|bridge/, HANGS = /pendulum|bob|bell|sign|lamp|swing|cradle|clapper|weight|bucket/, FOOTED = /lever|arm|rod|stick|mast|handle|pole|metronome|joystick|pointer/;

/** What was said to move, by the parts it means. "door" is the door and its "door-knob" with it, and not a second door; what has no part of that name is the part whose name has it in it. */
export function askedOf(move: unknown, ids: string[]): Map<string, Asked> {
  const out = new Map<string, Asked>(); if (!isObj(move)) return out;
  for (const [name0, a] of Object.entries(move)) {
    const name = name0.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-'), asked: Spec = num(a) ? { rpm: a } : isObj(a) ? a : a === true ? { rpm: 20 } : {}; if (name.length < 2) continue;
    const with1 = ids.filter(i => i === name || (i.startsWith(`${name}-`) && !/^\d+$/.test(i.slice(name.length + 1))));
    if (with1.length) { for (const i of with1) if (!out.has(i)) out.set(i, { group: name, asked }); } else { const i = ids.find(x => x.replace(/-?\d+$/, '') === name) ?? ids.find(x => x.includes(name) || name.includes(x)); if (i && !out.has(i)) out.set(i, { group: i, asked }); }
  }
  return out;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Its points as one looks at it: across, up and out of its face, and that frame. What stands free looks where it is thin. */
function looked(P: number[], seat: THREE.Matrix4 | null, rest: THREE.Vector3): { F: THREE.Matrix4; box: THREE.Box3; own: THREE.Box3 } {
  const own = new THREE.Box3(), p = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) own.expandByPoint(p.set(P[i], P[i + 1], P[i + 2])); const s = own.getSize(new THREE.Vector3()), c = own.getCenter(new THREE.Vector3()); let F = seat?.clone() ?? null;
  if (!F) { const l = [s.x, s.y, s.z], k = l.indexOf(Math.min(...l)), thin = l[k] < 0.45 * Math.min(...l.filter((_, i) => i !== k)), e = thin && k !== 1 ? (c.getComponent(k) - rest.getComponent(k) < -1e-6 ? -1 : 1) : 1, n = !thin || k === 1 ? V(0, 1, 0) : k === 2 ? V(0, 0, e) : V(e, 0, 0), y = n.y > 0.5 ? V(0, 0, -1) : V(0, 1, 0); F = new THREE.Matrix4().makeBasis(y.clone().cross(n), y, n).setPosition(c); }
  const inv = F.clone().invert(), box = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) box.expandByPoint(p.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(inv)); return { F, box, own };
}
/** Where each of them is joined, and about what it turns there: set on the bench when all is made. */
export function joints(m: Maker, all: Going[]): void {
  const rest = new THREE.Box3(), p = new THREE.Vector3(); for (const [id, b] of m.bodies) if (!m.goes.has(id)) for (let i = 0; i < b.P.length; i += 3) rest.expandByPoint(p.set(b.P[i], b.P[i + 1], b.P[i + 2])); const mid = rest.isEmpty() ? new THREE.Vector3() : rest.getCenter(new THREE.Vector3());
  for (const group of new Set(all.map(x => x.group))) {
    const l = all.filter(x => x.group === group), GRIP = /knob|handle|latch|grip/, lead = l.find(x => !GRIP.test(`${x.kind} ${x.id.slice(group.length)}`)) ?? l[0], P = (l.length > 1 ? l.filter(x => x === lead || !GRIP.test(x.kind)) : l).flatMap(x => m.bodies.get(x.name)?.P ?? []); const a = lead.asked; if (!P.length) { if (lead.seat) { m.pivots.set(group, new THREE.Vector3().setFromMatrixPosition(lead.seat)); m.axes.set(group, new THREE.Vector3().setFromMatrixColumn(lead.seat, 2).normalize()); } continue; }
    const { F, box, own } = looked(P, lead.seat, mid), X = new THREE.Vector3().setFromMatrixColumn(F, 0).normalize(), Y = new THREE.Vector3().setFromMatrixColumn(F, 1).normalize(), N = new THREE.Vector3().setFromMatrixColumn(F, 2).normalize(), c = box.getCenter(new THREE.Vector3()), size = own.getSize(new THREE.Vector3()), centre = own.getCenter(new THREE.Vector3()), put = (at: THREE.Vector3, axis: THREE.Vector3): void => { m.pivots.set(group, at); m.axes.set(group, axis.clone().normalize()); };
    const opens = num(a.open) || (OPENS.test(lead.id) && !num(a.rpm) && !num(a.turns) && !num(a.swing) && !Array.isArray(a.by));
    if (opens) {
      // Which edge stays: the one said; the back one of what lies on top; the lower one of what is far wider than high; else the side its knob is not on.
      const grips = [...m.laid].filter(q => GRIP.test(`${q.id} ${String(q.said?.part ?? '')}`) && (l.some(x => x.name === q.host) || (l.some(x => x.id === q.id) && q.id !== lead.id))).map(q => m.bodies.get(q.id)).filter(b => b?.P.length).map(b => V(b!.P[0], b!.P[1], b!.P[2]).applyMatrix4(F.clone().invert())), said = String(lead.hinge ?? '').toLowerCase(), w = box.max.x - box.min.x, h = box.max.y - box.min.y, gx = grips.length ? grips.reduce((s, g) => s + g.x, 0) / grips.length - c.x : 0, gy = grips.length ? grips.reduce((s, g) => s + g.y, 0) / grips.length - c.y : 0;
      const edge = ['left', 'right', 'top', 'bottom'].includes(said) ? said : said === 'back' ? 'top' : said === 'front' ? 'bottom' : N.y > 0.7 ? 'top' : said === 'oven' || (w > 1.5 * h && Math.abs(gx) < 0.2 * w && gy >= 0) ? 'bottom' : gx < -0.15 * w ? 'right' : 'left', at = edge === 'left' ? V(box.min.x, c.y, box.min.z) : edge === 'right' ? V(box.max.x, c.y, box.min.z) : edge === 'top' ? V(c.x, box.max.y, box.min.z) : V(c.x, box.min.y, box.min.z), away = edge === 'left' ? X : edge === 'right' ? X.clone().negate() : edge === 'top' ? Y.clone().negate() : Y;
      put(at.applyMatrix4(F), away.clone().cross(N)); continue;
    }
    if (num(a.swing)) {
      const hangs = HANGS.test(lead.id), foot = lead.seat && !hangs ? new THREE.Vector3().setFromMatrixPosition(lead.seat) : null, thin = size.x < 0.5 * size.z ? V(1, 0, 0) : V(0, 0, 1), beam = Math.max(size.x, size.z) > 2.2 * size.y && !hangs; if (beam) { put(foot && Math.hypot(foot.x - centre.x, foot.z - centre.z) < 0.6 * Math.max(size.x, size.z) ? foot : centre, thin); continue; } if (foot) { put(foot, ['needle', 'knob', 'pointer'].includes(lead.kind) ? N : X); continue; }
      // The end that is joined: the upper one of what hangs, the lower one of what stands, else whichever has something beside it; a beam lies on its middle.
      const long = size.y > 1.2 * Math.max(size.x, size.z), tip = (up: boolean): THREE.Vector3 => { const y = up ? own.max.y : own.min.y, e = Math.max(1e-6, size.y * 0.04), q = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) <= e) q.expandByPoint(p.set(P[i], P[i + 1], P[i + 2])); return q.getCenter(new THREE.Vector3()).setY(y); }, near = (q: THREE.Vector3): number => { let d = Infinity; for (const [id, b] of m.bodies) { if (!b.P.length || m.goes.get(id) === group) continue; const h = m.tree(b).closestPointToPoint(q); if (h) d = Math.min(d, h.distance); } return d; };
      const up = hangs ? true : FOOTED.test(lead.id) && long ? near(tip(false)) <= near(tip(true)) * 1.5 : near(tip(true)) <= near(tip(false)); put(tip(up), /\bswing\b/.test(lead.id) ? (size.x > size.z ? V(1, 0, 0) : V(0, 0, 1)) : lead.seat && Math.abs(N.y) < 0.4 ? N.clone().setY(0) : thin); continue;
    }
    // Round and round: a turned part about its own middle line, a flat one about the way it looks, anything else about the upright.
    const b = m.bodies.get(lead.name), line = b && ['vessel', 'turned', 'ball', 'bell'].includes(lead.kind) ? new THREE.Vector3().setFromMatrixColumn(b.frame, 1).normalize() : null, flat = Math.min(size.x, size.y, size.z) < 0.4 * [size.x, size.y, size.z].sort((x, y) => x - y)[1]; put(centre, line ?? (lead.seat ? N : flat ? N : V(0, 1, 0)));
  }
}

/** A rod that goes round with a wheel. In the plane of the wheels, z ahead and y up, the pin it is on stands at r * [sin, cos] of `phase` from the middle of its wheel, as [y, z]. */
export interface Crank { r: number; phase: number; /** Half as wide as the wheels it goes round with. */ of: number; /** The rod from that pin to the crosshead: how long it is, and how high the crosshead runs over the wheel's middle; what slides with the crosshead has them too. */ long?: number; up?: number; slides?: boolean }
/** Where such a rod is when the wheel has rolled on by an angle: how far it is moved, up and ahead, and by how much it is turned about the axle's way. */
export function crankAt(c: Crank, angle: number): { y: number; z: number; turn: number } {
  const at = (a: number): [number, number] => [c.r * Math.sin(a), c.r * Math.cos(a)], [y0, z0] = at(c.phase), [y1, z1] = at(c.phase - angle); if (c.long === undefined || c.up === undefined) return { y: y1 - y0, z: z1 - z0, turn: 0 };
  const far = (y: number, z: number): number => z + Math.sqrt(Math.max(0, c.long! ** 2 - (c.up! - y) ** 2)), s0 = far(y0, z0), s1 = far(y1, z1); return c.slides ? { y: 0, z: s1 - s0, turn: 0 } : { y: y1 - y0, z: z1 - z0, turn: -(Math.atan2(c.up - y1, s1 - z1) - Math.atan2(c.up - y0, s0 - z0)) };
}
