// A body in its stride. What was seen of an animal that went (seen.ts) is given to the bones of another, whatever its proportions: the angles are kept, the lengths are its own. The chest is a cage and
// hardly bends; the loin does, and the hips hinge on it, so that a dog folds up and stretches out by a third of its length. The shoulder blade is held by muscle alone and swings with the leg. A foot that
// stands stays where it is on the ground; between two steps it goes the way it was seen to go, and the joints above follow from where it is, as in life. All of it hangs on one phase, so nothing in it can
// fall out of step.
import * as THREE from 'three';
import type { Bones, Build, Leg } from './bones.ts';
import { along, type Seen } from './seen.ts';

const TAU = Math.PI * 2, wrap = (x: number) => ((x % 1) + 1) % 1, half = (x: number) => wrap(x + 0.5) - 0.5, ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); }, lerp = (a: number, b: number, t: number) => a + (b - a) * t, deg = THREE.MathUtils.degToRad, toDeg = THREE.MathUtils.radToDeg;
type P2 = [number, number];
/** Where along the trunk the four lines of the back that were seen belong, as shares of its length: behind the first it is hips, before the last it is chest, and both are stiff. */
const SEEN_AT = [-0.33, -0.2, -0.04, 0.1] as const;
/** The line the back bends about runs under the skin of the back, not through the middle of the body: that is why a back that bends draws the legs together. In depths of the chest. */
const SPINE = 0.2;
export interface Way { /** Its length in heights, and the share of it each foot stands, at the most. */ stride: number; duty: { fore: number; hind: number }; /** How much of what was seen it does: 1 flat out, less at an easy pace. */ much: number; /** How far the back gives, beside the one that was seen. */ supple: number; seen: Seen; /** How straight a leg may be at the ends of a step, as a share of its length. */ reach?: number; /** How far shoulder and hip go towards a foot that the leg does not reach, in heights. */ gives?: { fore: number; hind: number } }
export interface Pace { bones: Bones; /** Degrees the toes hang down from the ball of the foot. */ tip: number[]; /** The top of each shoulder blade, and nothing for a hind leg. */ blades: (THREE.Vector3 | null)[]; /** How the tail is carried at a share of its length (rig.ts). */ tail(f: number): { up: number; much: number; wave: number; aside: number }; nod: number }

/** One curve through points, smooth to the second degree. With `ends` it leaves the first and comes to the last at those speeds; without, it comes round after `round`. */
function through(x: number[], y: number[], ends: P2 | null, round = 1): (at: number) => number {
  if (!ends) { const n = x.length, X = [...x.slice(-3).map(v => v - round), ...x, ...x.slice(0, 3).map(v => v + round)], Y = [...y.slice(-3), ...y, ...y.slice(0, 3)], f = through(X, Y, [(Y[1] - Y[0]) / (X[1] - X[0]), (Y[n + 5] - Y[n + 4]) / (X[n + 5] - X[n + 4])]); return at => f(x[0] + (((at - x[0]) % round) + round) % round); }
  const n = x.length, a = new Array<number>(n).fill(0), b = new Array<number>(n).fill(0), c = new Array<number>(n).fill(0), d = new Array<number>(n).fill(0); b[0] = 1; d[0] = ends[0]; b[n - 1] = 1; d[n - 1] = ends[1];
  for (let i = 1; i < n - 1; i++) { const l = x[i] - x[i - 1], r = x[i + 1] - x[i]; a[i] = r; b[i] = 2 * (l + r); c[i] = l; d[i] = 3 * ((r * (y[i] - y[i - 1])) / l + (l * (y[i + 1] - y[i])) / r); }
  for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; } const m = new Array<number>(n); m[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
  return at => { const q = Math.max(x[0], Math.min(x[n - 1], at)); let i = 0; while (i < n - 2 && q > x[i + 1]) i++; const h = x[i + 1] - x[i], t = (q - x[i]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h * m[i + 1]; };
}

interface Limb { l: Leg; upper: number; lower: number; last: number; /** How near wrist or heel may come to the joint the leg hangs on. */ least: number; ball: number; mid: number; duty: number; /** Where on its way over the ground the foot is in the middle of its step. */ stand: number; /** In the air, ahead of the joint the leg hangs on and above it, from where the foot leaves the ground to where it comes down; and the ways of its last bone and its toes, all the way round. */ ahead(u: number): number; up(u: number): number; way(u: number): number; toes(u: number): number }
/** One gait of one animal. */
export class Stride {
  private readonly b: Build; private readonly rest: Bones; private readonly w: Way; private readonly H: number; private readonly L: number; private readonly D: number; private readonly W: number; private readonly hip: P2; private readonly shoulder: P2; /** Where each leg hangs on the trunk before that slopes: the slope is put on with the rest of what the back does, and not twice. */ private readonly hung: Map<Leg, P2>; private readonly high: number; private readonly limbs: Limb[]; private readonly legs: number;
  /** How much of the time its feet were to stand they do: less than all of it where its steps are too long for its legs. */
  get stood(): number { return Math.min(1, ...this.limbs.filter(q => !q.l.free).map(q => q.duty / this.w.duty[q.l.fore ? 'fore' : 'hind'])); }
  constructor(rest: Bones, way: Way) {
    const b = rest.build; this.b = b; this.rest = rest; this.w = way; this.H = b.height; this.L = b.trunk.length * this.H; this.D = b.trunk.deep * this.H; this.W = b.trunk.wide * this.H; const s = way.seen, H = this.H;
    const front = rest.legs.find(l => l.fore && !l.dz) ?? rest.legs[0], back = rest.legs.find(l => !l.fore) ?? rest.legs[rest.legs.length - 1]; const from = rest.trunk(0, 0), level = (v: THREE.Vector3): P2 => { const d = v.clone().sub(from); d.x = 0; return [d.dot(rest.ahead), d.dot(rest.up)]; }; this.hung = new Map(rest.legs.map(l => [l, level(l.root)])); this.hip = this.hung.get(back)!; this.shoulder = this.hung.get(front)!; this.high = (back.root.y + front.root.y) / 2; this.legs = Math.min(1.1, front.root.y / H / 0.72);
    const flat = (a: THREE.Vector3, c: THREE.Vector3): number => Math.hypot(a.z - c.z, a.y - c.y);
    this.limbs = rest.legs.map((l): Limb => {
      const kind = l.fore ? 'fore' as const : 'hind' as const, steps = s.feet[kind], held = s.held[kind] / 2, q: Limb = { l, upper: flat(l.root, l.bend), lower: flat(l.bend, l.ankle), last: flat(l.ankle, l.foot), least: 0, ball: flat(l.ankle, l.ball), /* a pair in the middle steps between the others */ mid: wrap(s.middle[kind][l.side > 0 ? 0 : 1] + (l.dz ? 0.5 : 0)), duty: way.duty[kind], stand: 0, ahead: () => 0, up: () => 0, way: () => 0, toes: () => 0 }; q.least = Math.sqrt(q.upper ** 2 + q.lower ** 2 - 2 * q.upper * q.lower * Math.cos(deg(s.folds[kind]))); if (l.free) return q;
      const all = q.upper + q.lower + q.last, k = all / H / s.leg[kind], root = (u: number): THREE.Vector3 => this.blade(l, this.trunkAt(wrap(q.mid + u)), half(u), q.duty / 2).root, under = steps.find(e => e[0] === 0)![1]; q.stand = root(0).z + under * k * H;
      // No step is longer than the leg: at both ends of it the foot is within its reach. Where it is too far behind, the whole step goes forward, and where it is too far both ways it is shorter.
      const far = (u: number): number => { const r = root(u); return Math.hypot(r.z - (q.stand - u * way.stride * H), r.y) / all; }; const most = (way.reach ?? 0.95) + ((way.gives?.[kind] ?? 0) * H) / all; for (let n = 0; n < 60; n++) { const a = far(-q.duty / 2), c = far(q.duty / 2); if (a <= most && c <= most) break; if (Math.abs(a - c) > 0.012) q.stand += (c > a ? 1 : -1) * 0.01 * H; else q.duty *= 0.965; }
      // On the ground a foot belongs to the ground, and in the air to the shoulder or the hip it swings from. Its times are those of the one that was seen, but for how long it stands; how far it swings
      // goes from where this one leaves the ground to where it comes down, and at an easy pace it is lifted less.
      const h = q.duty / 2, when = (u: number): number => (Math.abs(u) <= held ? (u * h) / held : h + ((u - held) * (1 - 2 * h)) / (1 - 2 * held)), off = steps.find(e => e[0] === held)!, on = steps[0], /* it is wrist and heel that go the way they were seen to: from there a longer last bone reaches further down and back, and does not push the knee up */ extra = q.last / H - s.last[kind] * k, high = lerp(0.72, 1, way.much), air = steps.filter(e => e[0] > held + 1e-6), x = [h, ...air.map(e => when(e[0])), 1 - h], R = (u: number): P2 => { const v = root(u); return [v.z / H, v.y / H]; }, speed = (u: number): P2 => { const a = R(u - 2e-3), c = R(u + 2e-3); return [(c[0] - a[0]) / 4e-3, (c[1] - a[1]) / 4e-3]; }, a = R(h), c = R(1 - h), va = speed(h), vc = speed(1 - h);
      const from = q.stand / H - way.stride * h - a[0], to = q.stand / H + way.stride * h - c[0]; q.ahead = through(x, [from, ...air.map(e => from + ((e[1] - off[1]) * (to - from)) / (on[1] - off[1]) + extra * Math.cos(deg(e[3]))), to], [-way.stride - va[0], -way.stride - vc[0]]); const sole = b.legs.feet === 'pads'; q.up = through(x, [-a[1], ...air.map((e, i) => { const y = R(x[i + 1])[1]; return (sole && e[5] !== undefined ? Math.max(0.006, e[5] * k) : Math.max(0.02, (s.low ? s.low[kind] * k : y) + e[2] * k + extra * Math.sin(deg(e[3])))) * high - y; }), -c[1]], [0.5 * high - va[1], -0.9 * high - vc[1]]);
      const xs = steps.map(e => when(e[0])); q.way = through(xs, steps.map(e => deg(e[3])), null); q.toes = through(xs, steps.map(e => e[4]), null); return q;
    });
  }
  /** The trunk at a phase: the frame at any place along it, and where the whole of it is. */
  private trunkAt(p: number): { at(z: number, y: number, x?: number): THREE.Vector3; turn(z: number): { pitch: number; yaw: number; roll: number } } {
    const { seen: s, much, supple } = this.w, { L, D, H } = this, k = much * supple, all = s.back.map(c => deg(along(c, p))), tilt = 0.2 * all[0] + 0.25 * all[1] + 0.25 * all[2] + 0.3 * all[3], back = all.map(a => deg(this.b.trunk.pitch) + much * tilt + k * (a - tilt));
    const aside = deg(along(s.aside, p)) * much * Math.sqrt(supple), lean = s.lean.map(c => deg(along(c, p)) * much), turn = (z: number) => {
      const q = z / L, o = ease((q - SEEN_AT[0]) / (SEEN_AT[3] - SEEN_AT[0])); let i = 0; while (i < 2 && q > SEEN_AT[i + 1]) i++; const u = Math.max(0, Math.min(1, (q - SEEN_AT[i]) / (SEEN_AT[i + 1] - SEEN_AT[i]))), /* through all four, level at both ends */ m = (n: number): number => (n === 0 || n === 3 ? 0 : (back[n + 1] - back[n - 1]) / 2), u2 = u * u, u3 = u2 * u;
      return { pitch: (2 * u3 - 3 * u2 + 1) * back[i] + (u3 - 2 * u2 + u) * m(i) + (3 * u2 - 2 * u3) * back[i + 1] + (u3 - u2) * m(i + 1), yaw: aside * Math.max(-1.1, Math.min(1.1, (2.3 * z) / L)), roll: lerp(lean[0], lean[1], o) };
    };
    // The line of the back, laid piece on piece from the hips to the shoulders.
    const N = 20, z0 = -0.5 * L, step = L / N, line: P2[] = [[0, 0]]; for (let i = 0; i < N; i++) { const a = turn(z0 + (i + 0.5) * step).pitch, q = line[i]; line.push([q[0] + step * Math.cos(a), q[1] + step * Math.sin(a)]); }
    const on = (z: number): P2 => { const f = (z - z0) / step, i = Math.max(0, Math.min(N - 1, Math.floor(f))), t = f - i, a = line[i], c = line[i + 1]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; }, y0 = H - SPINE * D, flat = (z: number, y: number): P2 => { const c = on(z), a = turn(z).pitch; return [c[0] - Math.sin(a) * (y - y0), c[1] + Math.cos(a) * (y - y0)]; };
    // It is hung up by the middle between its hips and its shoulders, which goes on evenly and only rises and falls.
    const h = flat(...this.hip), f = flat(...this.shoulder), k2 = much * this.legs * H, dz = (this.hip[0] + this.shoulder[0]) / 2 + k2 * along(s.ahead, p) - (h[0] + f[0]) / 2, dy = this.high * (1 - s.sinks * much) + (k2 * (along(s.hip, p) + along(s.shoulder, p))) / 2 - (h[1] + f[1]) / 2;
    return { turn, at: (z, y, x = 0) => { const q = flat(z, y), r = turn(z); return new THREE.Vector3(x * Math.cos(r.roll) - (y - y0) * Math.sin(r.roll), q[1] + dy + x * Math.sin(r.roll), q[0] + dz - x * Math.sin(r.yaw)); } };
  }
  /** The top of the shoulder blade, and where the leg hangs on it. The blade swings with the leg: forwards when it reaches out, backwards while the body goes over the foot. `u`: from the middle of the step, `h`: half of it. */
  private blade(l: Leg, t: ReturnType<Stride['trunkAt']>, u: number, h: number): { top: THREE.Vector3; root: THREE.Vector3 } {
    const { H, D, L, W } = this, top = t.at(0.215 * L + l.dz, H - 0.16 * D, l.side * 0.2 * W), at = this.hung.get(l)!, root = t.at(at[0], at[1], l.root.x); if (!l.fore) return { top: root, root };
    const w = Math.abs(u) <= h ? -Math.sin((Math.PI * u) / (2 * h)) : -Math.cos((Math.PI * ((u > 0 ? u : u + 1) - h)) / (1 - 2 * h)), a = deg(this.w.seen.slides) * this.w.much * (0.4 + 0.6 * Math.min(1, this.w.supple)) * w, c = Math.cos(a), s = Math.sin(a), dz = root.z - top.z, dy = root.y - top.y; root.z = top.z + dz * c - dy * s; root.y = top.y + dz * s + dy * c; return { top, root };
  }
  at(phase: number, bow = 0): Pace {
    const { H, D, L, W } = this, { seen: s, much, stride } = this.w, p = wrap(phase), t = this.trunkAt(p), tip: number[] = [], blades: (THREE.Vector3 | null)[] = [], thick = this.b.legs.thick * H;
    const legs = this.limbs.map((q): Leg => {
      const l = q.l, u = half(p - q.mid), h = q.duty / 2, at = this.hung.get(l)!, hang = t.at(at[0], at[1], l.root.x);
      if (l.free) { const r = t.turn(at[0]).pitch - this.rest.pitch, go = (v: THREE.Vector3): THREE.Vector3 => { const d = v.clone().sub(l.root); return new THREE.Vector3(hang.x + d.x, hang.y + d.y * Math.cos(r) + d.z * Math.sin(r), hang.z + d.z * Math.cos(r) - d.y * Math.sin(r)); }; tip.push(l.tip ?? 0); blades.push(null); return { ...l, root: hang, bend: go(l.bend), ankle: go(l.ankle), ball: go(l.ball), foot: go(l.foot) }; }
      const stands = Math.abs(u) <= h, v = u < h ? u + 1 : u, { top, root } = this.blade(l, t, u, h), gives = (this.w.gives?.[l.fore ? 'fore' : 'hind'] ?? 0) * H, z = stands ? q.stand - H * u * stride : root.z + H * q.ahead(v);
      // The toes lie flat under the weight, roll off at the end of the step and hang loose until just before the next; and none of them goes into the ground.
      const loose = u < -h ? ease((-h - u) / 0.08) : ease((u - 0.2 * h) / (0.8 * h + 0.06)), a = Math.max(-18, Math.min(150, -q.toes(u))) * loose, low = Math.max(0, 1.35 * thick * Math.sin(deg(Math.max(0, Math.min(90, a)))) - 0.4 * thick), over = (stands ? 0 : Math.max(0, root.y + H * q.up(v))) - low, y = low + (over + Math.sqrt(over * over + 0.09 * low * low)) / 2;
      const foot = new THREE.Vector3(l.side * W * lerp(0.34, l.fore ? s.apart.fore : s.apart.hind, much), y, z);
      // In the air it goes no further from the body than the leg is long and comes no closer than the leg can fold, and slows before it gets there.
      if (!stands) { const all = q.upper + q.lower + q.last + gives, dz = z - root.z, dy = y - root.y, d = Math.max(1e-6, Math.hypot(dz, dy)), near = Math.min(0.6 * all, q.last + q.least), k = 1 + ((d > 0.84 * all ? 0.95 * all - 0.11 * all * Math.exp(-(d - 0.84 * all) / (0.11 * all)) : d < near + 0.09 * all ? near + 0.09 * all * Math.exp((d - near) / (0.09 * all) - 1) : d) / d - 1) * Math.min(ease((v - h) / 0.09), ease((1 - h - v) / 0.09)); foot.z = root.z + dz * k; foot.y = Math.max(low, root.y + dy * k); }
      // A leg that is a post does not stretch, and the body on top of it does not go up and down: the shoulder and the hip, deep in the flesh, go along by as much as is wanting.
      if (gives) { const all = q.upper + q.lower + q.last, dz = foot.z - root.z, dy = foot.y - root.y, d = Math.hypot(dz, dy), over = d - 0.985 * all, by = Math.min(gives, (over + Math.sqrt(over * over + (0.03 * all) ** 2)) / 2) / d; root.z += dz * by; root.y += dy * by; }
      const way = this.heel(root, foot, q.way(u), q.upper + q.lower, q.least, q.last), ankle = new THREE.Vector3(foot.x + (root.x - foot.x) * 0.3, foot.y - q.last * Math.sin(way), foot.z - q.last * Math.cos(way)), bend = this.joint(root, ankle, q.upper, q.lower, l.fore); bend.x = l.bend.x * (l.fore ? 0.94 : 1.04); tip.push(a); blades.push(l.fore ? top : null);
      return { ...l, root, bend, ankle, foot, ball: ankle.clone().lerp(foot, q.ball / Math.max(1e-9, q.last)), tip: a };
    });
    const N = this.b.neck.length * H, own = this.b.neck.rise, rise = lerp(Math.min(1, s.carried + 0.35), s.carried, much) * own + much * along(s.neck, p), level = this.rest.level, from = t.at(0.36 * L, H - (0.27 + 0.15 * level) * D), inside = t.at(0.2 * L, H - 0.4 * D), chest = t.turn(0.3 * L).pitch, /* where it leaves the chest it goes with the chest */ first = lerp(deg(rise), chest + deg(own), 0.55), second = 2 * deg(rise) - first;
    const about = (v: THREE.Vector3, f: number) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg(bow) * f), way = (a: number): THREE.Vector3 => new THREE.Vector3(0, Math.sin(a), Math.cos(a)), mid = from.clone().add(about(way(first).multiplyScalar(N / 2), 0.45)), end = mid.clone().add(about(way(second).multiplyScalar(N / 2), 1)), over = new THREE.Vector3(0, Math.cos(deg(rise)), -Math.sin(deg(rise)));
    const hangs = s.tail.map(c => c[0]), off = s.tail.map((c, i) => along(c, p) - hangs[i]), hips = toDeg(t.turn(-0.4 * L).pitch);
    const bones: Bones = { build: this.b, pose: 'stand', haunch: false, legs, hip: t.at(this.hip[0], this.hip[1]), pitch: chest, trunk: (z, y, x) => t.at(z, y, x), bent: z => { const q = t.turn(z); return { pitch: q.pitch - chest, yaw: q.yaw, roll: q.roll }; }, ahead: way(chest), up: new THREE.Vector3(0, Math.cos(chest), -Math.sin(chest)), level, neck: [inside, from, mid, end], neckEnd: end, neckWay: about(way(second), 0.9), neckOver: about(over, 0.9), neckSide: about(new THREE.Vector3(1, 0, 0), 0.9) };
    return { bones, tip, blades, nod: much * along(s.face, p) * 0.8, tail: f => {
      // Seen at three places along it; between them it goes over from one into the next.
      const x = Math.max(0, Math.min(2, f * 2.6 - 0.3)), i = Math.min(1, Math.floor(x)), g = ease(x - i); return { up: -lerp(hangs[i], hangs[i + 1], g), much: s.streams * (0.4 + 0.6 * much), wave: -lerp(off[i], off[i + 1], g) * (0.75 + 0.5 * f) * much + 0.35 * hips * s.streams * (1 - f), aside: 7 * much * Math.sin(TAU * (p - 0.2 - 0.35 * f)) * (0.3 + f) };
    } };
  }
  /** Which way the last bone goes down to the foot. As it was seen to; but where the two bones above it run out of length it gives before they are straight, the heel comes up, the wrist opens; and the other way round where they would have to fold up flat. */
  private heel(root: THREE.Vector3, foot: THREE.Vector3, seen: number, two: number, least: number, last: number): number {
    const az = foot.z - last * Math.cos(seen), ay = foot.y - last * Math.sin(seen), d = Math.hypot(root.z - az, root.y - ay), most = 0.992 * two, soft = 0.09 * two, long = d > most - soft, short = d < least + soft; if (!long && !short) return seen;
    const vz = root.z - foot.z, vy = root.y - foot.y, D = Math.max(1e-6, Math.hypot(vz, vy)), to = Math.atan2(vy, vz), own = Math.atan2(ay - foot.y, az - foot.z), side = Math.sin(own - to) >= 0 ? 1 : -1;
    // As the heel passes through the line from hip to foot it is nearest to the hip, and may be: held off there it would jump from one side of the line to the other.
    const want = long ? most - soft * Math.exp(-(d - most + soft) / soft) : d + (least + soft * Math.exp((d - least - soft) / soft) - d) * (Math.cos(own - to) > 0 ? ease(Math.abs(Math.sin(own - to)) / 0.5) : 1), turn = Math.acos(Math.max(-1, Math.min(1, (last * last + D * D - want * want) / (2 * last * D)))); return to + side * turn + Math.PI;
  }
  /** The joint between two bones, in the upright plane they lie in: an elbow points behind the way from root to end, a knee before it. */
  private joint(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, back: boolean): THREE.Vector3 {
    const dz = end.z - root.z, dy = end.y - root.y, d = Math.max(1e-6, Math.hypot(dz, dy)), k = d > (a + b) * 0.998 ? d / ((a + b) * 0.998) : 1, A = a * k, C = b * k, along = Math.max(-A, Math.min(A, (A * A - C * C + d * d) / (2 * d))), out = Math.sqrt(Math.max(0, A * A - along * along)) * (back ? 1 : -1), uz = dz / d, uy = dy / d;
    return new THREE.Vector3(0, root.y + uy * along - uz * out, root.z + uz * along + uy * out);
  }
}
