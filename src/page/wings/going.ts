// How a thing goes: along which way, how fast, how often round. A program gives points; where it is at a moment, which way it looks there,
// how steeply it climbs and how sharply it turns are read off here, evened out so that nothing jerks from one point to the next. All of it
// is a function of the time alone, and a way that ends where it began is gone round for ever without a jump.
import * as THREE from 'three';
import { mended, nearest } from '../mend.ts';
import { clamp, lerp } from './words.ts';

export interface MoveSpec { kind?: string; /** Points it goes through: [x, z], or [x, y, z] for what flies or swims. */ along?: number[][]; /** Metres a second; what is usual for one of its size, when nobody says. */ speed?: number; /** Round a circle of this radius about where it is. */ circle?: number; /** Whether it goes on for ever; one whose way does not end where it began is brought back to it. */ loop?: boolean; /** How long one round takes, for one that stays where it is. */ seconds?: number }
export interface At { p: THREE.Vector3; /** Radians about the vertical, 0 towards +Z. */ yaw: number; /** Upwards. */ climb: number; /** How sharply it turns to its left, in radians a metre. */ turn: number }
export interface Way { length: number; closed: boolean; at(u: number, into?: At): At }
export const TAU = Math.PI * 2, wrap = (x: number): number => ((x % 1) + 1) % 1, eased = (x: number): number => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const newAt = (): At => ({ p: new THREE.Vector3(), yaw: 0, climb: 0, turn: 0 });

/** A way through points, read off by its length. `even`: over how many metres a turn is evened out. */
export function wayOf(points: THREE.Vector3[], closed: boolean, even: number): Way {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal'); curve.arcLengthDivisions = 600; const length = Math.max(1e-6, curve.getLength()), N = 360, P = Array.from({ length: N + 1 }, (_, i) => curve.getPointAt(i / N)), pick = (i: number) => (closed ? P[((i % N) + N) % N] : P[clamp(i, 0, N)]), yaw: number[] = [], climb: number[] = [];
  for (let i = 0; i <= N; i++) { const a = pick(i - 1), b = pick(i + 1), dx = b.x - a.x, dz = b.z - a.z, flat = Math.hypot(dx, dz); let y = flat > 1e-9 ? Math.atan2(dx, dz) : yaw[i - 1] ?? 0; if (i) { const w = yaw[i - 1]; y = w + ((((y - w + Math.PI) % TAU) + TAU) % TAU) - Math.PI; } yaw.push(y); climb.push(Math.atan2(b.y - a.y, Math.max(1e-9, flat))); }
  const round = closed ? yaw[N] - yaw[0] : 0, reach = Math.max(1, Math.round((even / length) * N)), soft = (l: number[], more: number): number[] => l.map((_, i) => { let s = 0, w = 0; for (let k = -reach; k <= reach; k++) { const g = 1 - (k / (reach + 1)) ** 2; let j = i + k, add = 0; if (closed) { while (j < 0) { j += N; add -= more; } while (j > N) { j -= N; add += more; } } else j = clamp(j, 0, N); s += g * (l[j] + add); w += g; } return s / w; });
  const Y = soft(yaw, round), C = soft(climb, 0), K = soft(Y.map((_, i) => { const a = closed ? (i ? Y[i - 1] : Y[N - 1] - round) : Y[Math.max(0, i - 1)], b = closed ? (i < N ? Y[i + 1] : Y[1] + round) : Y[Math.min(N, i + 1)]; return ((b - a) / 2) * (N / length); }), 0);
  return { length, closed, at(u, into = newAt()) { const x = (closed ? wrap(u) : clamp(u)) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i; curve.getPointAt(closed ? wrap(u) : clamp(u), into.p); into.yaw = lerp(Y[i], Y[i + 1], f); into.climb = lerp(C[i], C[i + 1], f); into.turn = lerp(K[i], K[i + 1], f); return into; } };
}
/** The points somebody gave, in space; a height that is not said is `y`. */
export function pointsOf(o: MoveSpec, from: THREE.Vector3, y: number): THREE.Vector3[] {
  const pts = (Array.isArray(o.along) ? o.along : []).filter(p => Array.isArray(p) && p.length > 1 && p.every(v => typeof v === 'number' && Number.isFinite(v))).map(p => (p.length > 2 ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p[0], y, p[1]))).filter((p, i, l) => !i || p.distanceTo(l[i - 1]) > 1e-4);
  if (pts.length === 1) pts.unshift(from.clone()); return pts.length > 1 && pts[0].distanceTo(pts[1]) > 1e-4 ? pts : [];
}
/** The way that was asked for, or null for one that stays where it is. `size` is how long the thing itself is. */
export function askedWay(o: MoveSpec, from: THREE.Vector3, facing: number, y: number, size: number, even: number, usual?: number): Way | null {
  const pts = pointsOf(o, from, y); if (pts.length > 1) { let closed = pts.length > 2 && pts[0].distanceTo(pts[pts.length - 1]) < 0.4 * size; if (closed) pts.pop(); else if (o.loop === true) { closed = true; if (pts.length < 3) { const a = pts[0], b = pts[1], d = b.clone().sub(a), w = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(0.28); pts.splice(1, 1, a.clone().lerp(b, 0.5).add(w), b, a.clone().lerp(b, 0.5).sub(w)); } } return wayOf(pts, closed && o.loop !== false, even); }
  const R = typeof o.circle === 'number' && o.circle > 0 ? Math.max(0.6 * size, o.circle) : usual; if (!R) return null;
  // Round a circle, to its left, that it is on where it was put.
  const mid = from.clone().add(new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing)).multiplyScalar(R)).setY(y); return wayOf(Array.from({ length: 16 }, (_, i) => { const a = -facing + Math.PI - (i / 16) * TAU; return new THREE.Vector3(mid.x + Math.cos(a) * R, y, mid.z + Math.sin(a) * R); }), true, even);
}
/** Which of the kinds of going there are was meant. */
export function kindOf<K extends string>(where: string, given: string | MoveSpec, kinds: readonly K[], like: Record<string, K>, usual: K): K {
  const said = String((typeof given === 'string' ? given : given.kind) ?? usual).toLowerCase().trim().replace(/[\s_]+/g, '-'), k = (kinds as readonly string[]).includes(said) ? said as K : like[said] ?? (nearest(said, [...kinds, ...Object.keys(like)]) as string | null), at = k === null ? usual : (like[k] ?? k) as K; if (at !== said && !like[said]) mended(`${where} move: there is no "${said.slice(0, 24)}"; "${at}" is used (there are ${kinds.join(', ')})`); return at;
}

/** The bones of a skin: each a place and a turn, as it was built and as it is at a moment. */
export class Bones {
  readonly bones: THREE.Bone[]; readonly skeleton: THREE.Skeleton; readonly names: string[]; private readonly on: THREE.Matrix4; private readonly m = new THREE.Matrix4();
  /** `on` brings the measure they are given in to that of the skin. */
  constructor(names: string[], rest: THREE.Matrix4[], on: THREE.Matrix4) { this.names = names; this.on = on.clone(); const own = rest.map(m => on.clone().multiply(m)); this.bones = names.map((n, i) => { const o = new THREE.Bone(); o.name = n; own[i].decompose(o.position, o.quaternion, o.scale); return o; }); this.skeleton = new THREE.Skeleton(this.bones, own.map(m => m.clone().invert())); }
  set(now: THREE.Matrix4[]): void { now.forEach((f, i) => { const b = this.bones[i]; this.m.multiplyMatrices(this.on, f).decompose(b.position, b.quaternion, b.scale); }); }
}
/** Which bones each place of a skin follows, and how much: the four that count most. */
export function follow(g: THREE.BufferGeometry, by: (p: THREE.Vector3, i: number, put: (bone: number, w: number) => void) => void): void {
  const P = g.getAttribute('position'), n = P.count, idx = new Uint16Array(4 * n), wt = new Float32Array(4 * n), p = new THREE.Vector3(), B: number[] = [], W: number[] = [], put = (b: number, w: number) => { if (w <= 1e-4) return; const k = B.indexOf(b); if (k >= 0) W[k] += w; else { B.push(b); W.push(w); } };
  for (let i = 0; i < n; i++) { B.length = W.length = 0; by(p.fromBufferAttribute(P, i), i, put); let sum = 0; for (let q = 0; q < 4; q++) { let best = -1; for (let k = 0; k < W.length; k++) if (W[k] > 0 && (best < 0 || W[k] > W[best])) best = k; if (best < 0) break; idx[4 * i + q] = B[best]; wt[4 * i + q] = W[best]; sum += W[best]; W[best] = 0; } if (sum > 0) for (let q = 0; q < 4; q++) wt[4 * i + q] /= sum; else wt[4 * i] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4));
}
/** What a moving thing hands to the scene: its bones, and where it is and how its bones lie at a moment. */
export interface Mover { kind: string; bones: Bones; seconds: number; loop: boolean; way: Way | null; /** Sets the bones. */ pose(t: number): void; /** Where the whole is: into the place and the turn it has; not called for one that stays. */ root(t: number, p: THREE.Vector3, q: THREE.Quaternion): void; /** Whether it goes over the ground, and so as high as that is. */ ground: boolean }
export const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, o: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
/** Down a limb from one joint to the next, square to it and to `side`. */
export function limbOf(a: THREE.Vector3, c: THREE.Vector3, side: THREE.Vector3): THREE.Matrix4 { const y = c.clone().sub(a).normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize(); return basis(x, y, x.clone().cross(y), a); }
/** Turns through a few looks: held still, then quickly on to the next, the last running back into the first. */
export function glances(u: number, looks: [number, number, number][], quick: number): [number, number] {
  const x = wrap(u), n = looks.length; for (let i = n - 1; i >= 0; i--) if (x >= looks[i][0] || i === 0) { const [t0, y, p] = looks[i], [, y0, p0] = looks[(i + n - 1) % n], k = eased((x - t0) / quick); return x < t0 ? [y0, p0] : [lerp(y0, y, k), lerp(p0, p, k)]; } return [0, 0];
}
