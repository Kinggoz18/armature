// What a finished part measures, in millimetres: its size, a hole, a gap, a wall, how thin it is where it is thinnest, what hangs out over nothing. All of it is found on the
// triangles that are saved, by looking along lines at them, and never taken from what the program said it would make.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Arrays } from '../geo/manifold.ts';
import type { V3 } from './forms.ts';

const n2 = (x: number): string => x.toFixed(2), spot = (p: readonly number[]): string => `[${p.map(v => +v.toFixed(1)).join(', ')}]`;
/** One thing that was asked of a part and what it is. */
export interface Measured { text: string; ok: boolean; detail: string }
type Axis = 'x' | 'y' | 'z'; const WAY: Record<Axis, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** A part to look at along lines. */
export class Look {
  readonly box = new THREE.Box3(); private readonly bvh: MeshBVH; private readonly ray = new THREE.Ray(); readonly a: Arrays;
  constructor(a: Arrays) { this.a = a; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3)); g.setIndex(new THREE.BufferAttribute(a.index, 1)); this.box.setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute); this.bvh = new MeshBVH(g, { indirect: true }); }
  /** The first face on the way from a place: how far it is, and whether one looks at it from outside. */
  hit(from: readonly number[], dir: readonly number[]): { far: number; outside: boolean } | null {
    this.ray.origin.set(from[0], from[1], from[2]); this.ray.direction.set(dir[0], dir[1], dir[2]).normalize(); const h = this.bvh.raycastFirst(this.ray, THREE.DoubleSide); if (!h || h.faceIndex === undefined || h.faceIndex === null) return null; return { far: h.distance, outside: this.normal(h.faceIndex).dot(this.ray.direction) < 0 };
  }
  /** How far it is from just under the skin to the other side of a wall, along what is out of it here; null where the other side does not lie as a wall's does. */
  through(from: readonly number[], out: THREE.Vector3): number | null { this.ray.origin.set(from[0], from[1], from[2]); this.ray.direction.copy(out).negate(); const h = this.bvh.raycastFirst(this.ray, THREE.DoubleSide); return h && typeof h.faceIndex === 'number' && this.normal(h.faceIndex).dot(out) < -0.9 ? h.distance : null; }
  normal(face: number, out = new THREE.Vector3()): THREE.Vector3 { const P = this.a.positions, I = this.a.index, [i, j, k] = [I[3 * face] * 3, I[3 * face + 1] * 3, I[3 * face + 2] * 3], u = new THREE.Vector3(P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]), v = new THREE.Vector3(P[k] - P[i], P[k + 1] - P[i + 1], P[k + 2] - P[i + 2]); return out.crossVectors(u, v).normalize(); }
  /** Whether a place is in the material: what is met first on the way out is seen from inside. Asked along three ways, for a line may run along an edge. */
  solidAt(p: readonly number[]): boolean { let n = 0; for (const d of [[0.31, 0.87, 0.37], [-0.74, 0.21, 0.63], [0.12, -0.55, -0.82]]) { const h = this.hit(p, d); if (h && !h.outside) n++; } return n > 1; }
}

export interface Check { hole?: number; gap?: number; wall?: number; at?: V3; along?: string; deep?: number; through?: boolean }
const axisOf = (x: unknown, d: Axis): Axis => (/([xyz])/i.exec(String(x ?? ''))?.[1].toLowerCase() as Axis | undefined) ?? d, num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** The size asked for against the size it has, side by side; null where nothing was asked. */
export function sized(id: string, look: Look, asked: (number | null)[], tol: number): Measured {
  const s = look.box.getSize(new THREE.Vector3()).toArray(), names = ['wide', 'high', 'deep'], off = names.flatMap((n, i) => (asked[i] === null || Math.abs(s[i] - asked[i]!) <= tol ? [] : [`${n2(asked[i]!)} ${n} was asked for and it is ${n2(s[i])}, ${n2(Math.abs(s[i] - asked[i]!))} too ${s[i] > asked[i]! ? 'much' : 'little'} (it goes from ${'xyz'[i]} ${n2(look.box.min.getComponent(i))} to ${n2(look.box.max.getComponent(i))})`]));
  return { text: `size(${id}: ${asked.map(v => (v === null ? 'any' : +v.toFixed(2))).join(' x ')} mm)`, ok: !off.length, detail: off.length ? off.join('; ') : `it measures ${s.map(n2).join(' x ')} mm` };
}
/** A hole, a gap or a wall that was asked for, measured where it was said to be. */
export function checked(id: string, look: Look, c: Check, tol: number): Measured {
  const at: V3 = Array.isArray(c.at) ? [0, 1, 2].map(i => (num(c.at![i]) ? c.at![i] : 0)) as V3 : [0, 0, 0], both = (d: V3): [ReturnType<Look['hit']>, ReturnType<Look['hit']>] => [look.hit(at, d), look.hit(at, d.map(v => -v) as V3)];
  if (num(c.hole)) {
    const axis = axisOf(c.along, 'y'), text = `hole(${id}: ${+c.hole.toFixed(2)} mm at ${spot(at)}, along ${axis})`, w = WAY[axis], u = axis === 'x' ? WAY.y : WAY.x, v = axis === 'z' ? WAY.y : WAY.z, k0 = 'xyz'.indexOf(axis);
    /** How wide it is at a place, all round: the least and the most; null where it is in the material or open to a side. */
    const across = (p: V3): { least: number; most: number } | null => { if (look.solidAt(p)) return null; const wide: number[] = []; let open = 0; for (let k = 0; k < 16; k++) { const q = 0.0713 + (k * Math.PI) / 16, d = [0, 1, 2].map(i => u[i] * Math.cos(q) + v[i] * Math.sin(q)) as V3, a = look.hit(p, d), b = look.hit(p, d.map(x => -x) as V3); if (!a || !b) { if (++open > 5) return null; continue; } wide.push(a.far + b.far); } return { least: Math.min(...wide), most: Math.max(...wide) }; }, far = (q: { least: number; most: number }): number => Math.max(Math.abs(q.least - c.hole!), Math.abs(q.most - c.hole!));
    // The place that was said, and along the same line all through the part: what matters is that the hole is there, and not at which height it was looked for.
    let here = across(at); if (!here || far(here) > tol + 0.02) for (let k = 0; k <= 40; k++) { const p = [...at] as V3; p[k0] = look.box.min.getComponent(k0) + ((k + 0.5) / 41) * (look.box.max.getComponent(k0) - look.box.min.getComponent(k0)); const q = across(p); if (q && (!here || far(q) < far(here) - 1e-6)) { here = q; at[k0] = p[k0]; } }
    if (!here) return { text, ok: false, detail: look.solidAt(at) ? 'there is no hole there: that place is in the material' : 'there is no hole there: it is open to the side' }; const { least, most } = here, off = far(here), [fore, back] = both(w), right = !fore && !back;
    if (off > tol + 0.02) return { text, ok: false, detail: most - least > 2 * tol + 0.05 ? `it is between ${n2(least)} and ${n2(most)} mm across there: that place is not its middle, or it is not round (one with a flat is said as { gap }, along each way)` : `it is ${n2((least + most) / 2)} mm wide` };
    if (c.through && !right) return { text, ok: false, detail: 'it does not go right through' };
    if (num(c.deep)) { // from the face round its mouth to its floor
      const floor = fore ?? back; if (!floor || right) return { text, ok: false, detail: `it was to be ${n2(c.deep)} mm deep and goes right through` }; const s = fore ? 1 : -1, big = look.box.getSize(new THREE.Vector3()).length() + 10, r = c.hole / 2 + 0.6; let mouth = Infinity; for (let k = 0; k < 8; k++) { const q = 0.2 + (k * Math.PI) / 4, o = [0, 1, 2].map(i => at[i] + (u[i] * Math.cos(q) + v[i] * Math.sin(q)) * r - w[i] * s * big), h = look.hit(o, w.map(x => x * s) as V3); if (h) mouth = Math.min(mouth, h.far - big); } const deep = floor.far - mouth; if (Math.abs(deep - c.deep) > tol + 0.02) return { text, ok: false, detail: `it is ${n2(deep)} mm deep and ${n2(c.deep)} was asked for` }; return { text, ok: true, detail: `it is ${n2((least + most) / 2)} mm wide and ${n2(deep)} deep` }; }
    return { text, ok: true, detail: `it is ${n2((least + most) / 2)} mm wide${right ? ' and goes right through' : ''}` };
  }
  const wall = num(c.wall), asked = wall ? c.wall! : num(c.gap) ? c.gap : null, axis = axisOf(c.along, 'x'), text = `${wall ? 'wall' : 'gap'}(${id}: ${asked === null ? '?' : +asked.toFixed(2)} mm at ${spot(at)}, along ${axis})`; if (asked === null) return { text, ok: false, detail: 'say what is to be measured: { hole: 5 }, { gap: 3 } or { wall: 2 }, with at and along' };
  const inside = look.solidAt(at); if (inside !== wall) return { text, ok: false, detail: wall ? 'there is no material there' : 'that place is in the material' }; const [a, b] = both(WAY[axis]); if (!a || !b) return { text, ok: false, detail: 'it is open that way' }; const got = a.far + b.far;
  return Math.abs(got - asked) <= tol + 1e-3 ? { text, ok: true, detail: `it is ${n2(got)} mm` } : { text, ok: false, detail: `it is ${n2(got)} mm, ${n2(Math.abs(got - asked))} too ${got > asked ? 'much' : 'little'}` };
}

/** What whoever prints it wants to know beforehand. Lengths in millimetres, areas in square millimetres. */
export interface Printing { size: V3; volume: number; /** The thinnest wall that is more than a speck, and where. */ thin: number; thinAt: V3; /** The share of its skin that is thinner than a printer lays well. */ frail: number; /** What faces down by more than 45 degrees with nothing under it. */ hangs: number; hangsAt: V3 | null; /** What it stands on. */ foot: number; fits: boolean; /** The side it would be printed on without anything hanging, where that is not the one it stands on. */ better?: string }
/** A nozzle of 0.4 mm lays walls from two lines on. */
export const LEAST_WALL = 0.8, BED: V3 = [220, 250, 220];
/** The ways a part can be laid, as turns of its corners, by the side that is down then. */
const SIDES: [string, (x: number, y: number, z: number) => V3][] = [['its top', (x, y, z) => [x, -y, -z]], ['its front', (x, y, z) => [x, z, -y]], ['its back', (x, y, z) => [x, -z, y]], ['its left side', (x, y, z) => [-y, x, z]], ['its right side', (x, y, z) => [y, -x, z]]];
export function printing(look: Look, volume: number, bed: V3 = BED): Printing {
  const p = laidDown(look, volume, bed); if (p.hangs <= 30) return p;
  for (const [name, turn] of SIDES) { const P = new Float32Array(look.a.positions.length); for (let i = 0; i < P.length; i += 3) P.set(turn(look.a.positions[i], look.a.positions[i + 1], look.a.positions[i + 2]), i); const q = laidDown(new Look({ positions: P, index: look.a.index }), volume, bed); if (q.hangs <= 30 && q.fits && q.foot >= Math.max(25, 0.02 * q.size[0] * q.size[2])) return { ...p, better: name }; } return p;
}
function laidDown(look: Look, volume: number, bed: V3): Printing {
  const { a, box } = look, P = a.positions, I = a.index, n = I.length / 3, s = box.getSize(new THREE.Vector3()), areas = new Float64Array(n), N = new THREE.Vector3(), low = box.min.y + 0.05; let all = 0, hangs = 0, foot = 0, worst = 0, hangsAt: V3 | null = null; const corner = (t: number, k: number): V3 => { const i = I[3 * t + k] * 3; return [P[i], P[i + 1], P[i + 2]]; };
  // Faces that look down with nothing under them, put together where they meet: a narrow rim or the flank of a thread is laid over the air as it is, a wide one is not.
  const down: number[] = [], group = new Map<number, number>(), top = (k: number): number => { let g = k; while (group.get(g) !== g) g = group.get(g)!; let c = k; while (c !== g) { const up = group.get(c)!; group.set(c, g); c = up; } return g; }, edges = new Map<number, { t: number; long: number }>(), wide = P.length / 3 + 1, own = new Float64Array(n);
  for (let t = 0; t < n; t++) { const [p, q, r] = [corner(t, 0), corner(t, 1), corner(t, 2)], area = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2])).length() / 2; own[t] = area; all += area; areas[t] = all; if (!(area > 0)) continue; look.normal(t, N); if (N.y < -0.99 && Math.max(p[1], q[1], r[1]) < low) foot += area; else if (N.y < -0.7072) { down.push(t); group.set(t, t); } }
  const rim = new Map<number, number>(), sum = new Map<number, number>(); for (const t of down) for (let k = 0; k < 3; k++) { const u = I[3 * t + k], v = I[3 * t + ((k + 1) % 3)], key = Math.min(u, v) * wide + Math.max(u, v), had = edges.get(key), long = Math.hypot(P[3 * u] - P[3 * v], P[3 * u + 1] - P[3 * v + 1], P[3 * u + 2] - P[3 * v + 2]); if (had) { group.set(top(t), top(had.t)); edges.delete(key); } else edges.set(key, { t, long }); }
  for (const e of edges.values()) rim.set(top(e.t), (rim.get(top(e.t)) ?? 0) + e.long); const big = new Map<number, number>(); for (const t of down) { const g = top(t); sum.set(g, (sum.get(g) ?? 0) + own[t]); if (own[t] > (own[big.get(g) ?? t] ?? 0) || !big.has(g)) big.set(g, t); }
  for (const [g, area] of sum) { if ((2 * area) / Math.max(1e-6, rim.get(g) ?? 1e-6) < 4) continue; const c = [0, 1, 2].map(k => corner(big.get(g)!, k)), mid = [0, 1, 2].map(i => (c[0][i] + c[1][i] + c[2][i]) / 3) as V3, o: V3 = [mid[0], mid[1] - 0.05, mid[2]], reach = Math.min(...[WAY.x, WAY.z].map(d => { const u = look.hit(o, d), v = look.hit(o, d.map(x => -x) as V3); return u && v ? u.far + v.far : Infinity; })); /* a ceiling between two walls that are near is bridged */ if (reach < 12) continue; hangs += area; if (area > worst) { worst = area; hangsAt = mid; } }
  // Looked through at places spread evenly over the skin: from just under it straight in, to where the other side is.
  const count = Math.min(1600, Math.max(400, n)), found: { d: number; p: V3 }[] = [], step = all / count; let t = 0; for (let k = 0; k < count; k++) { const at = (k + 0.5) * step; while (t < n - 1 && areas[t] < at) t++; let u = (k * 0.7548776662) % 1, v = (k * 0.5698402911) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const [p, q, r] = [corner(t, 0), corner(t, 1), corner(t, 2)], m = [0, 1, 2].map(i => p[i] + (q[i] - p[i]) * u + (r[i] - p[i]) * v) as V3; look.normal(t, N); const h = look.through([m[0] - N.x * 2e-3, m[1] - N.y * 2e-3, m[2] - N.z * 2e-3], N); /* two sides that lie to each other as a wall's do: the edge of a wedge is thin and no wall */ if (h !== null) found.push({ d: h + 2e-3, p: m }); }
  found.sort((p, q) => p.d - q.d); const at = found[Math.floor(found.length * 0.01)] ?? { d: Math.min(s.x, s.y, s.z), p: [0, 0, 0] as V3 };
  return { size: [s.x, s.y, s.z], volume, thin: at.d, thinAt: at.p, frail: found.filter(f => f.d < LEAST_WALL).length / Math.max(1, found.length), hangs, hangsAt, foot, fits: (s.x <= bed[0] && s.z <= bed[2] || s.z <= bed[0] && s.x <= bed[2]) && s.y <= bed[1] };
}
/** The same in words, what is a trouble first. */
export function told(p: Printing, bed: V3 = BED): { warn: string[]; line: string } {
  const warn: string[] = []; if (p.frail > 0.01) warn.push(`its thinnest wall is ${n2(p.thin)} mm, near ${spot(p.thinAt)}: under ${LEAST_WALL} mm a printer with a 0.4 mm nozzle lays it badly or not at all`); if (p.hangs > 30) warn.push(p.better ? `print it on ${p.better}: as it stands ${Math.round(p.hangs)} mm2 of it hang over the air, that way nothing does` : `${Math.round(p.hangs)} mm2 of it hang over the air, most near ${spot(p.hangsAt!)}: that needs support`); if (p.foot < 25 || p.foot < 0.004 * p.size[0] * p.size[2]) warn.push(`it stands on ${Math.round(p.foot)} mm2: too little to hold on the plate; give it a flat foot or print it with a brim`); if (!p.fits) warn.push(`it is larger than a plate of ${bed[0]} x ${bed[2]} mm and ${bed[1]} high`);
  return { warn, line: `${p.size.map(n2).join(' x ')} mm, ${(p.volume / 1000).toFixed(p.volume < 1e4 ? 2 : 1)} cm3, walls from ${n2(p.thin)} mm, stands on ${Math.round(p.foot)} mm2` };
}
