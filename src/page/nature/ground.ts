// The lie of the land: how high it is everywhere, out to the horizon. A few words and numbers say what kind of country it is; water lies in it
// and a path runs over it because the land gives way to them, and it is level where something stands. Height is a function, so whatever grows
// or lies on the land can ask for it; the mesh is made from it last, when it is known where the eye is, fine there and coarse far away.
import * as THREE from 'three';
import { clamp, lerp, smooth, held, named, spots, known, Noise, TAU, type V2, type V3 } from './tools.ts';
import { Cave, type CaveSpec } from './cave.ts';
import { isHard } from './covers.ts';

export const RELIEFS = ['level', 'rolling', 'hills', 'dunes', 'valley', 'gorge', 'terraces', 'cliff', 'edge', 'headland', 'slope', 'cave'] as const;
export type ReliefKind = (typeof RELIEFS)[number];
export const SIDES = ['behind', 'left', 'right', 'front', 'both'] as const;
export type Side = (typeof SIDES)[number];
export interface ReliefSpec extends CaveSpec { kind?: ReliefKind; height?: number; size?: number; side?: Side; from?: number }
export const WATERS = ['lake', 'pond', 'river', 'stream', 'sea', 'fall', 'flood', 'puddles', 'shallows'] as const;
export type WaterKind = (typeof WATERS)[number];
export interface WaterSpec { kind?: WaterKind; side?: Side; from?: number; wide?: number; long?: number; at?: V2; along?: V2[]; level?: number; deep?: number; color?: string; clear?: number; waves?: number; height?: number; ice?: boolean | number; /** How far the sea has gone out: 'low' bares wet sand with pools in it. */ tide?: 'low' | 'high' | number }
export const FARS = ['mountains', 'hills', 'mesas', 'cliffs', 'islands', 'none'] as const;
export type FarKind = (typeof FARS)[number];
export interface FarSpec { kind?: FarKind; height?: number; from?: number; side?: Side | 'around'; snow?: number; forest?: number; color?: string }
const FAR_LIKE: Record<string, FarKind> = { mountain: 'mountains', peaks: 'mountains', alps: 'mountains', range: 'mountains', ridge: 'hills', ridges: 'hills', dunes: 'hills', dune: 'hills', downs: 'hills', buttes: 'mesas', plateau: 'mesas', plateaus: 'mesas', tableland: 'mesas', canyon: 'mesas', island: 'islands', headland: 'cliffs', coast: 'cliffs', trees: 'hills', forest: 'hills', forests: 'hills', wood: 'hills', woods: 'hills', treeline: 'hills', 'tree-line': 'hills', jungle: 'hills', fields: 'hills', farmland: 'hills', countryside: 'hills', nothing: 'none', false: 'none' };
/** How high each kind of far country is, how far off it begins, and how broad its forms are for their height. */
const FAR_USUAL: Record<FarKind, [number, number, number]> = { mountains: [620, 1300, 2.3], hills: [120, 330, 4.4], mesas: [150, 520, 3.4], cliffs: [70, 260, 3], islands: [110, 700, 3.2], none: [0, 1e9, 1] };
export interface Far { kind: FarKind; tall: number; from: number; side: Side | 'around'; snow: number; forest: number; wide: number; color?: string }
export interface PathSpec { along?: V2[]; wide?: number; kind?: string; color?: string; /** Stones set on edge along both its sides. */ kerb?: boolean | string }

const RELIEF_LIKE: Record<string, ReliefKind> = { cavern: 'cave', caves: 'cave', grotto: 'cave', tunnel: 'cave', mine: 'cave', mineshaft: 'cave', 'mine-shaft': 'cave', gallery: 'cave', underground: 'cave', 'lava-tube': 'cave', 'ice-cave': 'cave', 'sea-cave': 'cave', 'slot-canyon': 'cave', overhang: 'cave', alcove: 'cave', 'rock-shelter': 'cave', hollow: 'cave', flat: 'level', plain: 'level', none: 'level', steppe: 'level', gentle: 'rolling', undulating: 'rolling', hilly: 'hills', mountains: 'hills', mountainous: 'hills', dune: 'dunes', canyon: 'gorge', ravine: 'gorge', 'terraced': 'terraces', steps: 'terraces', 'cliff-edge': 'edge', promontory: 'headland', cape: 'headland', crag: 'headland', bluff: 'headland', stack: 'headland', 'sea-stack': 'headland', 'sea stack': 'headland', seastack: 'headland', islet: 'headland', bluffs: 'headland', plateau: 'headland', clifftop: 'headland', 'cliff-top': 'headland', 'sea-cliff': 'headland', outcrop: 'headland', precipice: 'edge', wall: 'cliff', hillside: 'slope', incline: 'slope', beach: 'level', shore: 'level', coast: 'level' };
const SIDE_LIKE: Record<string, Side> = { ahead: 'behind', back: 'behind', far: 'behind', beyond: 'behind', background: 'behind', north: 'behind', foreground: 'front', near: 'front', viewer: 'front', sides: 'both', around: 'both', all: 'both', across: 'behind', center: 'behind', centre: 'behind', middle: 'behind' };
const WATER_LIKE: Record<string, WaterKind> = { ocean: 'sea', beach: 'sea', coast: 'sea', shore: 'sea', brook: 'stream', creek: 'stream', waterfall: 'fall', falls: 'fall', cascade: 'fall', pool: 'pond', paddy: 'flood', flooded: 'flood', puddle: 'puddles', lagoon: 'lake', tarn: 'lake', shallow: 'shallows', shoal: 'shallows', shoals: 'shallows', flats: 'shallows', tidal: 'shallows', wading: 'shallows', ford: 'shallows', canal: 'river', channel: 'river', moat: 'river', ditch: 'stream', rill: 'stream', torrent: 'stream', bay: 'sea', fjord: 'sea', estuary: 'sea', marsh: 'shallows', swamp: 'shallows', bog: 'puddles', reservoir: 'lake', mere: 'lake', loch: 'lake' };
/** What each kind of country is like when only its name is given: metres from low to high, metres from one rise to the next. */
const USUAL: Record<ReliefKind, [number, number]> = { level: [0.5, 26], rolling: [3.5, 55], hills: [16, 130], dunes: [5, 34], valley: [38, 26], gorge: [34, 15], terraces: [17, 5.5], cliff: [26, 20], edge: [30, 14], headland: [18, 30], slope: [16, 60], cave: [7.5, 15] };

export interface Water {
  kind: WaterKind; /** How high it lies. */ level: number; deep: number; waves: number; clear: number; ice: number; color?: string; /** How far a place is from its edge: below 0 in it. */ edge(x: number, z: number): number; /** The middle line of what flows. */ line: Line | null; half: number; from: number; side: Side; /** Where a fall drops from and to. */ fall?: Fall; /** The same with the smaller one behind it, the one that is seen first last. */ falls?: Fall[]; /** People dug it: straight, with stone along its edges and level ground beside it. */ made?: boolean; /** Which side of it the path runs on that boats were drawn from. */ tow?: 1 | -1; /** How much wet sand lies bare before it, in metres. */ flats?: number;
}
export interface Fall { x: number; z: number; top: number; bottom: number; wide: number; way: V2; /** How far out from its lip it comes down. */ lands?: number }
/** Something that stands somewhere and must stand level: the land meets it. */
export interface Pad { x: number; z: number; rx: number; rz: number; y: number; soft: number; /** A hill and no terrace: level for `rx` round its middle, and falling away unevenly on every side. */ round?: boolean }
export interface Path { line: Line; half: number; kind: string; color?: string; /** It was laid, and is not trodden. */ hard: boolean; /** The colour of the stones on edge along its sides. */ kerb: string | null }

/** The nearest place of a line of points to a place: how far off, and how far along; null when it is further than `reach`. Its pieces are kept in squares,
 * since the ground asks this for every one of its points. */
export class Line {
  readonly points: V2[]; readonly reach: number; readonly length: number; private readonly cell: number; private readonly squares = new Map<number, number[]>(); private readonly run: number[] = [0];
  constructor(points: V2[], reach: number) {
    this.points = points; this.reach = reach; this.cell = Math.max(2, reach); for (let i = 0; i + 1 < points.length; i++) { const [ax, az] = points[i], [bx, bz] = points[i + 1]; this.run.push(this.run[i] + Math.hypot(bx - ax, bz - az)); const c = this.cell, x0 = Math.floor((Math.min(ax, bx) - reach) / c), x1 = Math.floor((Math.max(ax, bx) + reach) / c), z0 = Math.floor((Math.min(az, bz) - reach) / c), z1 = Math.floor((Math.max(az, bz) + reach) / c); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = (x + 5e5) * 1e6 + z + 5e5; (this.squares.get(k) ?? this.squares.set(k, []).get(k)!).push(i); } } this.length = this.run[this.run.length - 1];
  }
  near(x: number, z: number): { d: number; t: number; x: number; z: number } | null {
    const list = this.squares.get((Math.floor(x / this.cell) + 5e5) * 1e6 + Math.floor(z / this.cell) + 5e5); if (!list) return null; let best = this.reach * this.reach, bt = -1, bx = 0, bz = 0;
    for (const i of list) { const [ax, az] = this.points[i], dx = this.points[i + 1][0] - ax, dz = this.points[i + 1][1] - az, l2 = dx * dx + dz * dz || 1e-9, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), px = ax + dx * t, pz = az + dz * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < best) { best = d; bt = this.run[i] + Math.sqrt(l2) * t; bx = px; bz = pz; } } return bt < 0 ? null : { d: Math.sqrt(best), t: bt, x: bx, z: bz };
  }
  /** The place a length along it, and the way it goes there. */
  at(t: number): { x: number; z: number; wx: number; wz: number } { let i = 0; while (i + 2 < this.run.length && this.run[i + 1] < t) i++; const [ax, az] = this.points[i], [bx, bz] = this.points[i + 1], l = this.run[i + 1] - this.run[i] || 1e-9, k = clamp((t - this.run[i]) / l); return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, wx: (bx - ax) / l, wz: (bz - az) / l }; }
}
/** A line with fewer points, those kept where it bends most. */
export function thinned(p: V2[], most: number): V2[] {
  if (p.length <= most) return p; const keep = [0, p.length - 1]; while (keep.length < most) { let best = -1, after = 0, far = 1e-3; for (let i = 0; i + 1 < keep.length; i++) { const a = p[keep[i]], b = p[keep[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9; for (let j = keep[i] + 1; j < keep[i + 1]; j++) { const t = clamp(((p[j][0] - a[0]) * dx + (p[j][1] - a[1]) * dz) / l), d = Math.hypot(p[j][0] - a[0] - dx * t, p[j][1] - a[1] - dz * t); if (d > far) { far = d; best = j; after = i + 1; } } } if (best < 0) break; keep.splice(after, 0, best); } return keep.map(i => p[i]);
}
/** A line through a few places, rounded, as many points as it bends. */
export function rounded(p: V2[], each = 10): V2[] { if (p.length < 3) return p; const c = new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(q[0], 0, q[1])), false, 'centripetal'); return c.getPoints(Math.min(120, (p.length - 1) * each)).map(q => [q.x, q.z]); }

export class Ground {
  readonly kind: ReliefKind; readonly tall: number; readonly size: number; readonly side: Side; clear: number; readonly from: number;
  /** A hollow in rock: its walls and its roof. */ readonly cave: Cave | null = null;
  readonly noise: Noise; readonly rough: Noise; readonly far: Far | null = null; water: Water | null = null; path: Path | null = null; pads: Pad[] = [];
  /** From where the place is seen, once that is known: how high the eye is, how far before it the middle lies, half the picture's height as a slope, and how far what stands there reaches. Water is brought to where it can be seen as water. */
  view: { high: number; deep: number; tan: number; clear: number } | null = null;
  /** Lines from the eye to the water: the land keeps below them, so that a rise before it does not hide it. */
  views: { eye: V3; to: V3; half: number }[] = [];
  /** Heights that were asked for before it was known from where the land is seen: it keeps to them. */
  promised: { x: number; z: number; y: number }[] = [];
  /** What was laid over it (a street, a yard, a floor): how high the land may come at a place without coming through, null where nothing lies. */
  laid: ((x: number, z: number) => number | null) | null = null;
  /** The eye and what it looks at: between them the land keeps below the line of sight. */
  sight: { eye: V3; to: V3; half: number }[] = [];
  /** What floats: x, z, how far its hull reaches from its middle, how deep it lies. Water that was only said to be on one side comes to where it lies,
   * and is deep enough under it; what stands on dry land keeps its feet dry. */
  /** Bridges: where their middle is, which way they go (radians from +z). What flows runs under them, from the boat that is on its way there, if there is one. */
  over: { x: number; z: number; way: number }[] = [];
  afloat: { x: number; z: number; facing: number; long: number; beam: number; draft: number }[] = []; ashore: { x: number; z: number; rx: number; rz: number }[] = [];
  /** Turned so that behind is behind as the viewer sees it: the angle of the viewer about the upright, 0 at +Z. */
  private turn = 0; private c = 1; private s = 0; private readonly spec: { relief?: ReliefKind | ReliefSpec; water?: WaterKind | WaterSpec | false; path?: PathSpec | V2[] | false };
  /** Small unevenness, by what covers the ground. */
  lumps: { high: number; wide: number } = { high: 0.05, wide: 1.3 };
  /** Ploughed: ridges side by side, how far from one to the next and how high; made so near the eye, and painted further off, where a net of points is too wide for them. */
  ridges: { every: number; high: number; way: V2; eye: V2; share: (x: number, z: number) => number } | null = null;
  constructor(spec: { rock?: unknown; relief?: ReliefKind | ReliefSpec; water?: WaterKind | WaterSpec | false; path?: PathSpec | V2[] | false; clear?: number; far?: FarKind | FarSpec | false }, seed: number) {
    const w = 'land relief', r = typeof spec.relief === 'string' ? { kind: spec.relief } : spec.relief ?? {}; known(w, r, ['kind', 'height', 'size', 'side', 'from', 'wide', 'deep', 'opening', 'hangs', 'stands', 'long', 'grows', 'timber']); this.spec = spec; this.noise = new Noise(seed); this.rough = new Noise(seed + 71);
    this.kind = named(`${w}.kind`, r.kind, RELIEFS, 'level', RELIEF_LIKE); this.tall = held(`${w}.height`, r.height, 0, 400, USUAL[this.kind][0]); this.size = held(`${w}.size`, r.size, 1, 800, USUAL[this.kind][1]); this.side = named(`${w}.side`, r.side, SIDES, this.kind === 'valley' || this.kind === 'gorge' ? 'both' : this.kind === 'headland' ? 'front' : 'behind', SIDE_LIKE);
    if (this.kind === 'cave') this.cave = new Cave(r as CaveSpec, String(r.kind ?? '').toLowerCase(), spec.rock, String((spec.water as WaterSpec | undefined)?.kind ?? spec.water ?? ''), seed);
    // What is built on a headland finds level ground there; its brink comes near once it is known what that is.
    this.clear = held('land clear', spec.clear, 0.2, 60, this.kind === 'headland' ? 10 : 2.5); this.from = held(`${w}.from`, r.from, 1, 400, this.kind === 'gorge' ? 7 : this.kind === 'valley' ? 14 : this.kind === 'edge' ? 7 : this.kind === 'headland' ? 1 : this.kind === 'cliff' ? 13 : 10); if (spec.far) { const o: FarSpec = typeof spec.far === 'string' ? { kind: spec.far } : spec.far, q = 'land far'; known(q, o, ['kind', 'height', 'from', 'side', 'snow', 'forest', 'color']); const kind = named(`${q}.kind`, o.kind, FARS, 'mountains', FAR_LIKE), leafy = /tree|forest|wood|jungle/i.test(String(o.kind ?? '')), u = FAR_USUAL[kind]; if (kind !== 'none') { const tall = held(`${q}.height`, o.height, 1, 4000, u[0]); this.far = { kind, tall, from: held(`${q}.from`, o.from, 40, 4000, u[1]), side: named(`${q}.side`, o.side, [...SIDES, 'around'] as const, 'around'), snow: held(`${q}.snow`, o.snow, 0, 1, 0), forest: held(`${q}.forest`, o.forest, 0, 1, leafy ? 1 : kind === 'islands' ? 0.6 : 0), wide: tall * u[2], ...(typeof o.color === 'string' ? { color: o.color } : {}) }; } }
    this.face(0);
  }
  /** How high the far country stands at a place. */
  private away(x: number, z: number): number {
    const f = this.far; if (!f || (this.cave && !this.cave.outside(this.seen(x, z)[1]))) return 0; const d = this.out(x, z); if (d < f.from * 0.8) return 0; const [a, b] = this.seen(x, z), n = this.noise, S = f.wide, H = f.tall, at = Math.atan2(a, b), part = f.side === 'around' ? 1 : f.side === 'behind' ? smooth(1.5, 0.7, Math.abs(at)) : f.side === 'left' ? smooth(0.12, -0.35, at) : f.side === 'right' ? smooth(-0.12, 0.35, at) : f.side === 'both' ? smooth(0.12, 0.45, Math.abs(at)) : smooth(1.6, 2.4, Math.abs(at)); if (part <= 0) return 0;
    const wx = x + 0.3 * S * n.at(x / (S * 0.9) + 3, z / (S * 0.9)), wz = z + 0.3 * S * n.at(x / (S * 0.9), z / (S * 0.9) + 8);
    if (f.kind === 'mountains') { const rise = smooth(f.from, f.from * 1.9, d + 0.22 * f.from * n.at(at * 5, 2)), m = clamp(0.5 + 0.7 * n.at(x / (S * 2.2) + 1, z / (S * 2.2))), r = n.ridge(wx / S, wz / S, 6, 0.46); return part * H * rise * (0.05 + 0.2 * m + (0.45 + 0.5 * m) * r ** 1.2); }
    if (f.kind === 'hills') { const rise = smooth(f.from, f.from * 2.1, d + 0.2 * f.from * n.at(at * 4, 2)), h = 0.5 + 0.5 * n.sum(wx / S, wz / S, 4, 0.44); return part * H * rise * (0.12 + 1.15 * h ** 1.25) * (0.8 + 0.25 * smooth(f.from, f.from * 6, d)); }
    if (f.kind === 'islands') { const v = n.sum(wx / S + 5, wz / S, 3, 0.5), k = smooth(0.1, 0.42, v) * smooth(f.from * 0.85, f.from * 1.2, d); return part * k * H * (0.35 + 0.85 * n.ridge(wx / (S * 0.6), wz / (S * 0.6), 5, 0.5)); }
    // Tables left standing by the weather: a skirt of rubble, a wall in steps, a flat top.
    const v = n.sum(wx / S + 2, wz / S + 2, 5, 0.52) + (f.kind === 'cliffs' ? 0.55 * smooth(f.from, f.from * 1.5, d) : 0.06), rise = smooth(f.from * 0.9, f.from * 1.15, d), tall = 0.72 + 0.5 * n.at(x / (S * 1.7) + 9, z / (S * 1.7)), skirt = smooth(-0.06, 0.1, v) * 0.34, wall = smooth(0.1, 0.135, v) * 0.36 + smooth(0.17, 0.2, v) * 0.3; return part * rise * H * tall * (skirt + wall + 0.03 * n.at(x / 60, z / 60) * smooth(0.12, 0.2, v));
  }
  /** Turn what was said in words to where the viewer stands. */
  face(turn: number, mid: V2 = this.mid): void { this.turn = turn; this.mid = mid; this.c = Math.cos(turn); this.s = Math.sin(turn); this.makeWater(); this.makePath(); }
  /** Nothing stands in the middle: the place is looked over by itself. */
  bare = false;
  /** How far water that lies in the middle of the place reaches to one side: a view over the land stands back from it. */
  reach(dx: number, dz: number): number { const w = this.water, [x, z] = this.mid; if (!w || w.kind === 'flood' || w.kind === 'puddles' || w.kind === 'shallows' || w.edge(x, z) > 0) return 0; let r = 1; while (r < 120 && w.edge(x + dx * r, z + dz * r) < 0) r += 0.5; return r < 120 ? r : 0; }
  /** The middle of the place: what the picture is of, or what the eye looks at. */
  mid: V2 = [0, 0];
  get turned(): number { return this.turn; }
  /** To the right of the viewer's line, and away from them. */
  seen(x: number, z: number): V2 { return this.turnedBy(x - this.mid[0], z - this.mid[1]); }
  private turnedBy(x: number, z: number): V2 { return [x * this.c - z * this.s, -(x * this.s + z * this.c)]; }
  /** How far from the middle a place is. */
  out(x: number, z: number): number { return Math.hypot(x - this.mid[0], z - this.mid[1]); }
  /** And back: a place given as right and away. */
  place(a: number, b: number): V2 { return [this.mid[0] + a * this.c - b * this.s, this.mid[1] - a * this.s - b * this.c]; }
  /** How far to a side a place is. */
  private off(side: Side, a: number, b: number): number { return side === 'left' ? -a : side === 'right' ? a : side === 'front' ? -b : side === 'both' ? Math.abs(a) : b; }

  private relief(x: number, z: number): number {
    const [a, b] = this.seen(x, z), n = this.noise, H = this.tall, S = this.size, far = this.out(x, z);
    switch (this.kind) {
      case 'level': return H * (0.8 * n.sum(x / S, z / S, 3) + 0.0014 * far * n.at(x / (S * 5) + 7, z / (S * 5)));
      case 'rolling': return H * (n.sum(x / S + 3, z / S, 3, 0.42) * 0.9 + 0.25 * smooth(20, 220, far) + 0.003 * far * (0.5 + n.at(x / (S * 3), z / (S * 3) + 5)));
      case 'hills': { const w = 0.5 * n.at(x / (S * 1.7), z / (S * 1.7)), h = n.sum(x / S + w, z / S - w, 4, 0.45) * 0.5 + 0.5; return H * (1.35 * h ** 1.5 - 0.25 + 0.5 * smooth(40, 400, far)); }
      case 'dunes': {
        const one = (s0: number, seed: number) => { const q = x * 0.42 - z * 0.91, along = x * 0.91 + z * 0.42, u = (q + s0 * (0.55 * n.at(along / (s0 * 1.5) + seed, q / (s0 * 2.6)) + 0.16 * n.at(along / (s0 * 0.5), q / s0 + seed))) / s0, i = Math.floor(u), f = u - i, tall = 0.42 + 0.58 * smooth(-0.5, 0.6, n.at(i * 0.73 + seed, along / (s0 * 2.1))), k = f < 0.7 ? (f / 0.7) ** 1.55 : 1 - smooth(0, 1, (f - 0.7) / 0.3) ** 0.85; return tall * k; };
        /* Far off they are broader, not steeper: a field of dunes that grew with the distance stood up in spikes. */ const near = far < 760 ? one(S, 3) * (1 + Math.min(far, 420) / 260) : 0, wide = far > 240 ? 2.1 * one(S * 3.6, 5) : 0; return H * (lerp(near, wide, smooth(240, 760, far)) + 0.16 * one(S * 0.31, 11) * smooth(500, 200, far) - 0.22);
      }
      case 'valley': { const q = this.off(this.side, a - (this.side === 'both' ? 0.6 * S * n.at(b / (S * 3.2), 4) : 0), b), u = Math.max(0, q - this.from) / S, r = n.ridge(x / (S * 1.9), z / (S * 1.9), 4); return H * ((u / (1 + 0.55 * u)) ** 1.45 * (0.55 + 0.75 * r)) + 0.5 * n.sum(x / 20, z / 20, 3); }
      case 'gorge': {
        const q = this.off(this.side, a - (this.side === 'both' ? 0.9 * S * n.at(b / (S * 2.6), 2) + 0.25 * S * n.at(b / (S * 0.8), 8) : 0), b), u = (q - this.from + 0.42 * S * n.sum(x / (S * 0.95), z / (S * 0.95), 2, 0.4)) / (S * 0.62); if (u <= 0) return 0.35 * n.sum(x / 9, z / 9, 3);
        const steps = 4.4, t = Math.min(u, 1.6) * steps, i = Math.floor(t), f = t - i, face = (i + smooth(0.48, 0.92, f) + 0.12 * f) / steps; return H * Math.min(1.25, face * 1.05) * (0.86 + 0.3 * n.at(x / (S * 3), z / (S * 3) + 9)) + 0.6 * n.sum(x / 7, z / 7, 3) * smooth(0, 0.3, u);
      }
      case 'terraces': { const each = this.each, u = this.terrace(x, z), i = Math.floor(u), f = u - i, rim = this.water?.kind === 'flood' ? 0.24 * smooth(0.0, 0.03, f) * smooth(0.12, 0.07, f) - 0.1 * smooth(0.08, 0.13, f) * smooth(0.86, 0.8, f) : 0; return each * (i + smooth(0.84, 0.985, f)) + rim - (this.water?.kind === 'flood' ? 0.13 : 0); }
      case 'cliff': { const q = this.off(this.side, a, b) - this.from + 0.35 * S * n.sum(x / (S * 0.85), z / (S * 0.85), 2, 0.42), u = q / (S * 0.36), foot = smooth(-1.9, 0.3, u) * 0.12, t = clamp(u) * 3.2, i = Math.floor(t), f = t - i, face = clamp((i + smooth(0.2, 0.86, f)) / 3.2); return H * (foot + 0.88 * face * (0.8 + 0.34 * n.at(x / (S * 1.8) + 3, z / (S * 1.8)))) + 0.05 * H * smooth(1, 6, u) * n.sum(x / 14, z / 14, 3) + 0.3 * n.sum(x / 12, z / 12, 3); }
      case 'edge': { const q = this.off(this.side, a, b) - this.from + 0.3 * S * n.sum(x / (S * 0.8), z / (S * 0.8), 2, 0.42), u = q / (S * 0.32), t = clamp(u) * 3.4, i = Math.floor(t), f = t - i; return -H * clamp((i + smooth(0.1, 0.8, f)) / 3.4) + 0.35 * n.sum(x / 14, z / 14, 3); }
      case 'cave': return this.cave!.floor(a, b);
      case 'headland': { // Level ground to the brink, then rock in ledges down to the sea, or to low ground with what has fallen lying at its foot.
        const q = this.brink(x, z), R = this.drop, u = -q / R, lip = 0.4 * Math.exp(-Math.max(0, q) / 0.9), top = (0.6 * n.sum(x / 21, z / 21, 3) + 0.03 * Math.max(0, q - 4) + 0.2 * H * n.sum(x / (S * 1.1) + 5, z / (S * 1.1), 2) * smooth(this.clear + 1, this.clear + 0.8 * S, far)) * smooth(0, 9, q); if (u <= 0) return top - lip;
        const e = clamp(u), t = Math.max(0, e * 3.3 + 2.2 * e * (1 - e) * (n.at(x / (S * 0.45) + 3, z / (S * 0.45)) + 0.4 * n.at(x / (S * 0.16), z / (S * 0.16) + 6))), i = Math.floor(t), f = t - i, face = clamp((i + smooth(0.1, 0.8, f) + 0.12 * f) / 3.3), dry = this.water?.kind !== 'sea'; return -lip - H * face * (1 + (dry ? 0.05 * n.at(x / (S * 0.9), z / (S * 0.9)) : 0)) + (dry && u > 1 ? 0.1 * H * Math.exp((1 - u) * 1.1) - 0.1 * H + 0.12 * H * n.sum(x / (S * 2.4), z / (S * 2.4), 3) * smooth(1, 5, u) : 0) + 0.25 * n.sum(x / 5, z / 5, 3) * smooth(0, 0.2, u); }
      default: { const sea = this.water?.kind === 'sea' ? this.water : null, q = sea ? -this.off(sea.side, a, b) : this.off(this.side, a, b), u = q / S; return sea ? H * (0.22 * u / (1 + 0.6 * Math.abs(u)) + 0.12 * n.sum(x / S, z / S, 3)) : H * (u * 0.9 + 0.4 * n.sum(x / S, z / S, 3)); }
    }
  }
  /** How wide the rock face of a headland is, seen from above. */
  private get drop(): number { return 0.3 * this.tall + 1.5; }
  /** How far before the middle its brink is. */
  get set(): number { return Math.max(this.from, this.clear + 0.35); }
  /** How far inside the brink of a headland a place is; below 0 it is over the drop. A tongue of land, its tip towards where it falls, that widens to the country behind. */
  private brink(x: number, z: number): number {
    const [a, b] = this.seen(x, z), S = this.size, n = this.noise, out = this.out(x, z), W = Math.max(S * 0.5, this.clear * 1.3), from = this.set, [p, s] = this.side === 'behind' ? [b, a] : this.side === 'left' ? [-a, b] : this.side === 'right' ? [a, b] : [-b, a], k = Math.abs(s) / W;
    const q = (from - W * k ** 1.35 - p) / Math.hypot(1, 1.35 * k ** 0.35) + 0.32 * S * n.sum(x / (S * 0.7), z / (S * 0.7), 2, 0.42) * smooth(this.clear * 0.8, this.clear + 0.35 * S, out); return Math.max(q, 1.6 * (this.clear + 0.3 - out));
  }
  /** The wall that a fall drops down: at the head of the place, whatever the land is beside it. */
  private head: { tall: number; from: number; at: number; wide: number; /** How far behind the lip the upper step is. */ step: number } | null = null;
  private wall(x: number, z: number, notch: boolean): number {
    // Over the breadth of the water the rock is as it is in its middle: a fall comes off one edge, and does not hang in folds.
    const q = this.head!, [a, b] = this.seen(x, z); if (!notch) return this.wallAt(x, z, a, b, false); const k = smooth(q.wide * 0.5, q.wide * 0.85, Math.abs(a - q.at)); if (k >= 1) return this.wallAt(x, z, a, b, true); const c = this.place(q.at, b), y = this.wallAt(c[0], c[1], q.at, b, true); return k > 0 ? lerp(y, this.wallAt(x, z, a, b, true), k) : y;
  }
  private wallAt(x: number, z: number, a: number, b: number, notch: boolean): number {
    const q = this.head!, S = 9 + q.tall * 0.35, n = this.noise, off = Math.abs(a - q.at), u = (b - q.from - 0.012 * (a - q.at) ** 2 + 0.3 * S * n.sum(x / (S * 0.85), z / (S * 0.85), 2, 0.42) * (notch ? smooth(q.wide * 0.4, q.wide * 1.3, off) : 1)) / (S * 0.34), t = clamp(u) * 3.2, i = Math.floor(t), f = t - i, face = clamp((i + smooth(0.16, 0.84, f)) / 3.2), high = q.tall * (0.97 + 0.3 * n.at(x / (S * 1.8) + 3, z / (S * 1.8))), top = face * high + 0.1 * q.tall * smooth(1, 7, u) * (0.5 + n.at(x / 14, z / 14)); if (!notch || u < 0) return top;
    // The stream has cut its way down through the edge: it comes over a first step further back, where it is seen from below, runs between two shoulders of rock and over the lip.
    const back = (u - 1) * S * 0.34, bed = q.tall * 0.6 * face + 0.05 * Math.max(0, back) + 0.33 * q.tall * smooth(q.step, q.step + 0.9, back), side = smooth(q.wide * 0.47, q.wide * 0.47 + 0.6 + 0.05 * q.tall, off + 0.2 * n.at(x / 1.9, z / 1.9)); return lerp(Math.min(bed, top), top, side);
  }
  /** Where flooded terraces hold their water. */
  floodAt(x: number, z: number): number { if (this.kind !== 'terraces') return this.water!.level + 0.04; return this.each * Math.floor(this.terrace(x, z)) - 0.06; }
  /** How high one step of a terraced land is: what was said, if that is what a step can be, or a share of the whole. */
  private get each(): number { return this.tall <= 4 ? Math.max(0.25, this.tall) : Math.max(0.6, this.tall / 14); }
  /** How far up its step a place is, and which step it is. */
  step(x: number, z: number): { i: number; f: number } { const t = this.terrace(x, z), i = Math.floor(t); return { i, f: t - i }; }
  /** The nearest place on the rim of a step, or at the foot of the next, no further off than a corner of the land's mesh may be moved. */
  rim(x: number, z: number, cell: number): V2 | null {
    if (this.kind !== 'terraces') return null; const t = this.terrace(x, z), e = 0.15, gx = (this.terrace(x + e, z) - this.terrace(x - e, z)) / (2 * e), gz = (this.terrace(x, z + e) - this.terrace(x, z - e)) / (2 * e), g = Math.hypot(gx, gz); if (g < 1e-4) return null;
    for (const f of [this.water?.kind === 'flood' ? 0.05 : 0, 0.84]) { const d = (Math.round(t - f) + f - t) / g; if (Math.abs(d) < 0.5 * cell) return [x + (gx / g) * d, z + (gz / g) * d]; } return null;
  }
  /** The nearest place on the water's edge, no further off than a corner of the land's mesh may be moved, and a hair above the water: the shore is a line then, and no saw, however large the squares are there. */
  shore(x: number, z: number, cell: number): [number, number, number] | null {
    const w = this.water; if (!w || w.fall || w.kind === 'flood' || w.kind === 'puddles' || Math.abs(w.edge(x, z)) > cell * 0.46) return null; let X = x, Z = z; for (let k = 0; k < 2; k++) { const d = w.edge(X, Z), e = 0.06, gx = (w.edge(X + e, Z) - w.edge(X - e, Z)) / (2 * e), gz = (w.edge(X, Z + e) - w.edge(X, Z - e)) / (2 * e), g = gx * gx + gz * gz; if (g < 0.02) return null; X -= (d * gx) / g; Z -= (d * gz) / g; }
    if (w.made) return Math.hypot(X - x, Z - z) < cell * 0.6 ? [X, Z, w.level + 0.39] : null; return Math.hypot(X - x, Z - z) < cell * 0.6 && Math.abs(this.height(X, Z) - w.level) < 0.12 ? [X, Z, w.level + 0.006] : null;
  }
  /** Which step of a terraced land a place is on. Looked over by itself it is a valley: down from where the viewer stands to its floor, and up again beyond.
   * With something in its middle it is the hillside behind that, falling a little towards the viewer, so that nothing rises before it. The middle lies in the middle of a step. */
  private terrace(x: number, z: number): number { const [a, b] = this.seen(x, z), D = clamp(this.size * 11, 24, 260), q = this.off(this.side === 'both' ? 'behind' : this.side, a, b), u = (q - D) / D, H = 14, v = !this.bare ? (q < 0 ? 0.3 * q / D : 0.95 * (q / D) / (1 + 0.12 * q / D)) : u < 1.7 ? 0.45 * (u * u - 1) : 0.85 + 0.5 * (u - 1.7) / (1 + 0.5 * (u - 1.7)), n = this.noise, bend = (x: number, z: number) => 0.34 * n.at(x / (D * 0.8) + 2, z / (D * 0.8)) + 0.13 * n.at(x / (D * 0.27), z / (D * 0.27) + 7); const t = H * (v + bend(x, z) - bend(this.mid[0], this.mid[1])) + 0.42; return this.bare ? t : 0.42 + (t - 0.42) * smooth(this.clear * 0.95, this.clear + Math.max(4, 1.6 * this.clear), this.out(x, z)); }
  /** A rise behind what the picture is of, where nobody said what lies there: the land goes on instead of ending at a ruled line. */
  swell: { at: V2; way: V2; from: number; high: number; long: number } | null = null;
  private behind(x: number, z: number): number { const s = this.swell; if (!s) return 0; const dx = x - s.at[0], dz = z - s.at[1], d = dx * s.way[0] + dz * s.way[1]; if (d < 0.4 * s.from) return 0; const a = dx * s.way[1] - dz * s.way[0], n = this.noise, wide = 2.2 * s.from + 2 * s.long, t = d - s.from * (1 + 0.35 * n.at(a / (1.5 * s.from) + 5, 2)); return s.high * smooth(0, s.long, t) * clamp(0.82 + 0.75 * n.at(a / wide, d / (1.6 * wide) + 7) + 0.25 * n.at(a / (0.37 * wide) + 3, d / wide), 0.3, 1.5); }
  /** How high the land lies. */
  height(x: number, z: number): number {
    const far = this.out(x, z), soft = Math.max(1.5, Math.min(40, this.kind === 'terraces' ? 1.5 : this.kind === 'headland' ? 0.8 : this.kind === 'cliff' || this.kind === 'edge' || this.kind === 'gorge' || this.kind === 'valley' ? Math.max(1, this.from - this.clear) : Math.max(this.size * 0.42, this.tall * 1.5))), /* Level ground in the middle is for what stands there: where nothing does, the land has its shape there too. */ m = this.bare && (this.kind === 'terraces' || this.kind === 'dunes' || this.kind === 'rolling' || this.kind === 'hills' || this.kind === 'level' || this.kind === 'slope') ? 1 : smooth(this.clear, this.clear + soft, far);
    let y = m > 0 ? this.relief(x, z) * m : 0; if (this.far) y += this.away(x, z);
    y += this.behind(x, z); if (this.head) { const q = this.head, w = this.wall(x, z, true), [a, b] = this.seen(x, z), bed = smooth(q.wide * 0.66, q.wide * 0.5, Math.abs(a - q.at)) * smooth(q.from - 4, q.from - 1, b); /* In the bed of the stream nothing but its rock: the sides of the place do not reach into it. */ y = lerp(Math.max(y, w), w, bed); } const l = this.lumps, lump = l.high ? l.high * (this.rough.at(x / l.wide, z / l.wide) + 0.42 * this.rough.at(x / (l.wide * 0.31) + 9, z / (l.wide * 0.31))) : 0; y += lump * (0.3 + 0.7 * smooth(this.clear * 0.6, this.clear * 1.6, far));
    const f = this.ridges; if (f) { const near = smooth(22, 9, Math.hypot(x - f.eye[0], z - f.eye[1])); if (near > 0) { const a = ((x * f.way[0] + z * f.way[1]) / f.every) % 1, t = Math.abs((a + 1) % 1 - 0.5) * 2; y += near * f.share(x, z) * f.high * (smooth(0.1, 0.9, t) - 0.5 + 0.22 * this.rough.at(x / 0.21, z / 0.21)) * (0.4 + 0.6 * smooth(this.clear * 0.5, this.clear * 1.3, far)); } }
    const p = this.path; if (p) { const q = p.line.near(x, z), e = q ? q.d / p.half : 9; if (q && e < 2.4) { const even = smooth(2.4, 0.9, e), bed = (m > 0 ? this.relief(q.x, q.z) * smooth(this.clear, this.clear + soft, this.out(q.x, q.z)) : 0) + this.behind(q.x, q.z);
      // Trodden ground lies in a hollow; a road that was laid is even, a little higher in its middle so that the rain runs off, and no higher than the land beside it.
      y = p.hard ? lerp(y, bed - 0.012 + 0.014 * Math.min(p.half, 3) * (1 - Math.min(1, e * e)), even) : lerp(y, bed + lump * 0.5, even * 0.85) - 0.07 * Math.min(1, p.half) * smooth(1.25, 0.7, e); } }
    const w = this.water; if (w && w.kind !== 'flood' && w.kind !== 'shallows') { const wet = w.flats ?? 0, d0 = w.edge(x, z), d = d0 > 0 ? Math.max(0, d0 - wet) + Math.min(d0, wet) * 1e-6 : d0, bank = w.kind === 'sea' ? (this.kind === 'headland' ? 0.4 : 14) : Math.min(4, 0.8 + w.half * 0.14); if (w.made) { const top = w.level + 0.4; if (d < 10) y = d > 0 ? lerp(top, y, smooth(3.4, 10, d)) : w.level - Math.min(w.deep, 1.4) * smooth(0, -0.2, d); } else if (d0 > 0 && d0 < wet) { // Bare at low tide: nearly level, in long low bars along the water, with hollows that keep it.
      const [a, b] = this.seen(x, z), n = this.rough, u = w.side === 'left' || w.side === 'right' ? b : a, bars = n.at(d0 / 3.4 + 2.2 * n.at(u / 21, d0 / 30), u / 26), pit = smooth(-0.02, 0.24, n.sum(u / 6.2 + 3, d0 / 3.4, 2)); y = w.level + 0.02 + 0.0036 * d0 + 0.045 * bars * smooth(0, 4, d0) - 0.17 * pit * smooth(1, 5, d0) * smooth(wet, wet * 0.88, d0) + 0.006 * n.at(x / 0.5, z / 0.5); } else if (d < bank * 1.6) { const shore = w.level + (w.kind === 'sea' ? (wet ? 0.17 : 0) + 0.055 * Math.max(0, d) : 0.05 * smooth(0, bank, d) * bank * 0.3); const isle = this.far?.kind === 'islands' && far > this.far.from * 0.8 ? this.away(x, z) : 0; y = isle > 1 ? w.level - 1 + isle : d <= 0 ? w.level - Math.min(w.deep, 0.02 - d * (w.kind === 'sea' ? 0.09 : 0.34)) * (0.86 + 0.2 * this.rough.at(x * 0.4, z * 0.4)) + 0.3 * lump : lerp(Math.min(y, shore + 0.02 + 0.4 * lump), y, smooth(0, bank * 1.6, d)); if (d > 0) y = Math.max(y, w.level + 0.012 + 0.02 * Math.min(1, d)); } }
    if (w) for (const f of this.afloat) { const d = Math.hypot(x - f.x, z - f.z), R = f.long * 0.62 + 0.3; if (d < R && w.edge(x, z) < 0) y = Math.min(y, lerp(y, w.level - f.draft - Math.max(0.6, 0.3 * f.draft), smooth(R, R * 0.6, d) * smooth(0, 0.5, -w.edge(x, z)))); }
    // Bent down under the lines of sight, not cut off by them: once, under the lowest of them, and only where it comes near it. Level land that lies well below a line stays level.
    if (this.kind !== 'headland') { const S = this.sight, V = this.views; let u = Infinity, far = 0; for (let i = 0; i < S.length + V.length; i++) { const q = i < S.length ? S[i] : V[i - S.length], v = this.under(q, x, z); if (v < u) { u = v; far = Math.hypot(x - q.to[0], z - q.to[2]); } } const k = Math.min(0.05 + 0.05 * far, clamp(0.07 * this.tall, 0.12, 1)); if (u < y + k) { const h = clamp(0.5 + (0.5 * (y - u)) / k); y = lerp(y, u, h) - k * h * (1 - h); } }
    // Then up or down to meet what stands on it.
    for (const q of this.promised) { const d2 = (x - q.x) ** 2 + (z - q.z) ** 2; if (d2 > 900) continue; const k = smooth(3.5, 0.7, Math.sqrt(d2)); if (k > 0) y = lerp(y, q.y, k); }
    for (const q of this.pads) { let e = 0; if (q.round) { const d = Math.hypot(x - q.x, z - q.z); if (d > q.rx + 1.5 * q.soft) continue; e = Math.max(0, d - q.rx); e *= 1 - 0.3 * this.rough.at((x - q.x) / (0.7 * q.soft) + 3, (z - q.z) / (0.7 * q.soft)) * smooth(0, 0.3 * q.soft, e); } else e = Math.max(Math.abs(x - q.x) - q.rx, Math.abs(z - q.z) - q.rz, 0); const k = smooth(q.soft, 0, e); if (k > 0) y = lerp(y, q.y - 0.004, k); }
    // However the land was bent, the bank stays above the water beside it: else the water's own mesh is seen to end there.
    if (w && w.kind !== 'flood' && w.kind !== 'puddles' && !w.flats && !w.made && y < w.level + 0.012) { const d = w.edge(x, z); if (d > 0 && d < 11) y = lerp(w.level + 0.012, y, smooth(1.8, 11, d)); }
    if (this.laid) { const l = this.laid(x, z); if (l !== null && l < y) y = l; }
    return y;
  }
  /** As high as the land may be at a place without coming into the line of sight. */
  private under(q: { eye: V3; to: V3; half: number }, x: number, z: number): number {
    const dx = q.to[0] - q.eye[0], dz = q.to[2] - q.eye[2], l2 = dx * dx + dz * dz; if (l2 < 1e-6) return Infinity; const t = ((x - q.eye[0]) * dx + (z - q.eye[2]) * dz) / l2; if (t < -0.15 || t > 1) return Infinity; const l = Math.sqrt(l2), side = Math.abs((x - q.eye[0]) * dz - (z - q.eye[2]) * dx) / l, wide = q.half + (1 - clamp(t)) * 0.4 * l; const line = lerp(q.eye[1] - 0.3 * Math.min(1, q.eye[1]), q.to[1], clamp(t)); return line + Math.max(0, side - wide) * 0.8;
  }
  /** Rise over run, and which way is down. */
  slope(x: number, z: number, e = 0.25): { up: number; nx: number; nz: number } { const gx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), gz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e); return { up: Math.hypot(gx, gz), nx: -gx, nz: -gz }; }

  /** Where water lies when boats lie in it: on the side where they are and nothing stands on land between, begun before the first of them. Null when
   * no side is like that, and the boats have to go to the water instead. */
  private moored(side: Side, from: number, said: boolean): { side: Side; from: number; mid: number } | null {
    const F = this.afloat; if (!F.length || this.kind === 'edge' || this.kind === 'headland' || this.kind === 'cliff' || this.kind === 'gorge') return null; let best: { side: Side; from: number; mid: number } | null = null, least = Infinity;
    for (const s of said ? [side] : [side, 'behind', 'right', 'left', 'front'] as Side[]) { if (s === 'both') continue; const off = (x: number, z: number) => { const [a, b] = this.seen(x, z); return this.off(s, a, b); }, across = (x: number, z: number) => { const [a, b] = this.seen(x, z); return s === 'left' || s === 'right' ? b : a; }, ex = off(1, 0) - off(0, 0), ez = off(0, 1) - off(0, 0), near = Math.min(...F.map(f => { const a = (f.facing * Math.PI) / 180, l = Math.abs(ex * Math.sin(a) + ez * Math.cos(a)), b = Math.abs(ex * Math.cos(a) - ez * Math.sin(a)); return off(f.x, f.z) - 0.5 * (l * f.long + b * f.beam) - clamp(f.long * 0.22, 0.7, 9); })), land = Math.max(-Infinity, ...this.ashore.map(q => off(q.x, q.z) + Math.abs(ex) * q.rx + Math.abs(ez) * q.rz + 0.5)), to = Math.min(from, near); if (land > to + 0.4) continue; const cost = Math.abs(to - from) + (s === side ? 0 : 6); if (cost < least) { least = cost; best = { side: s, from: to, mid: F.reduce((n, f) => n + across(f.x, f.z), 0) / F.length }; } } return best;
  }
  /** Where water begins, no further off than it can be seen as more than a line, or at the side of the picture and not beyond it. */
  private brought(kind: WaterKind, side: Side, from: number, level: number, long: number): number {
    const v = this.view; if (!v || (kind !== 'lake' && kind !== 'pond' && kind !== 'sea') || this.kind === 'edge' || this.kind === 'cliff' || this.kind === 'headland') return from; const least = v.clear + 0.35, high = Math.max(0.2, v.high - level), share = (f: number) => (Math.atan(high / (v.deep + f)) - Math.atan(high / (v.deep + f + long))) / (2 * Math.atan(v.tan)); if (from <= least) return from;
    if (side === 'behind') { let f = from; while (f > least && share(f) < 0.1) f *= 0.88; return Math.max(least, f); } if (side === 'left' || side === 'right') return Math.max(least, Math.min(from, v.deep * 1.9 * v.tan * 0.55)); return from;
  }
  /** Water on the floor of a cave is as large as the cave has room for: a pool from wall to wall, a stream along one side, the sea as far in as the light is. */
  private underground(o: WaterSpec): WaterSpec { const c = this.cave; if (!c) return o; const k = String(o.kind ?? 'pond').toLowerCase(), still = /lake|pond|pool|tarn|mere|water/.test(k); return still ? { wide: (/lake|mere/.test(k) ? 1.4 : 0.8) * c.wide, long: (/lake|mere/.test(k) ? 0.8 : 0.42) * c.deep, from: 1.4, clear: 0.8, waves: 0.015, level: -0.16, ...o, kind: 'pond' } : /sea|ocean/.test(k) ? { from: 0.42 * c.deep, ...o } : /puddle|shallow|flood/.test(k) ? o : { wide: clamp((/stream|brook|creek|rill/.test(k) ? 0.12 : 0.3) * c.wide, 0.5, 9), ...o }; }
  private makeWater(): void {
    const given = this.spec.water; this.water = null; if (!given) return; const o: WaterSpec = this.underground(typeof given === 'string' ? { kind: given } : given === (true as never) ? {} : given), w = 'land water'; known(w, o, ['kind', 'side', 'from', 'wide', 'long', 'at', 'along', 'level', 'deep', 'color', 'clear', 'waves', 'height', 'ice', 'tide']);
    const along = o.along ? spots(`${w}.along`, o.along) : [], word = named(`${w}.kind`, o.kind, WATERS, along.length > 1 ? 'river' : 'lake', WATER_LIKE), /* Without steps to hold it a flood is water a hand deep over all of it. */ kind: WaterKind = word === 'flood' && this.kind !== 'terraces' ? 'shallows' : word, flows = kind === 'river' || kind === 'stream' || kind === 'fall', side0 = named(`${w}.side`, o.side, SIDES, flows && kind !== 'fall' ? 'both' : 'behind', SIDE_LIKE), sea = kind === 'sea', hulls = o.at || along.length > 1 ? [] : this.afloat, big = Math.max(0, ...hulls.map(f => f.long)), broad = Math.max(0, ...hulls.map(f => f.beam));
    const wide = Math.max(held(`${w}.wide`, o.wide, 0.2, 2000, { lake: 90, pond: 9, river: 9, stream: 1.6, sea: 2000, fall: 5, flood: 10, puddles: 1.4, shallows: 2000 }[kind]), kind === 'lake' || kind === 'pond' ? big * 2.6 : kind === 'river' || kind === 'stream' ? broad * 2.4 : 0), from0 = this.brought(kind, side0, held(`${w}.from`, o.from, 0, 400, sea ? (o.tide === undefined || /high|in|full/i.test(String(o.tide)) ? 11 : 1.5) : kind === 'lake' ? 9 : kind === 'pond' ? 3.5 : kind === 'puddles' ? 1 : 0), held(`${w}.level`, o.level, -200, 100, sea ? -0.7 : -0.3), sea ? 1e5 : o.long ?? wide * 0.7), long = Math.max(held(`${w}.long`, o.long, 0.2, 2000, kind === 'pond' ? wide * 0.75 : wide * 0.7), kind === 'lake' || kind === 'pond' ? big * 2.2 : 0), moor = hulls.length && (sea || kind === 'lake' || kind === 'pond') ? this.moored(side0, from0, o.side !== undefined) : null, side = moor?.side ?? side0, from = moor?.from ?? from0;
    // In the shallows the bed is where the land has it, and what stands in the middle stands in the water as deep as that is.
    const deep = held(`${w}.deep`, o.deep, 0.02, kind === 'shallows' ? 3 : 100, { lake: 3, pond: 0.8, river: 1.1, stream: 0.3, sea: 6, fall: 1.2, flood: 0.1, puddles: 0.07, shallows: word === 'flood' ? 0.1 : 0.3 }[kind]), level = held(`${w}.level`, o.level, -200, 100, (this.kind === 'edge' || this.kind === 'headland') && sea ? -this.tall * 0.95 : { lake: -0.4, pond: -0.2, river: -0.55, stream: -0.28, sea: -0.7, fall: -0.4, flood: 0, puddles: -0.035, shallows: deep }[kind]);
    const canal = kind === 'river' && /canal|moat|\block\b|gracht|channel/i.test(String(o.kind ?? '')), out = o.tide === undefined ? 0 : /low|out|ebb/i.test(String(o.tide)) ? 1 : typeof o.tide === 'number' ? 1 - held(`${w}.tide`, o.tide, 0, 1, 1) : 0, flats = sea && this.kind !== 'headland' && this.kind !== 'edge' ? 30 * out : 0; let tow: 1 | -1 = 1;
    const n = this.noise, half = wide / 2, at = o.at ? spots(`${w}.at`, o.at)[0] : undefined; this.head = null; let line: V2[] = along.length > 1 ? rounded(along) : [], edge: Water['edge'];
    if (kind === 'fall') { // The wall stands behind, a pool at its foot, and from the pool a stream runs forward and away past one side.
      const by = from || Math.max(9, this.clear + wide * 1.1 + 4), x = side === 'left' ? -wide * 0.9 : side === 'right' ? wide * 0.9 : wide * 0.35, q = x < 0 ? -1 : 1; this.head = { tall: held(`${w}.height`, o.height, 1, 200, 13), from: by, at: x, wide, step: 2.4 + 0.3 * wide }; line = rounded([[x, by - 0.4], [x + q * 0.4 * wide, by - wide * 0.9], [q * (this.clear + wide * 0.75), 1.5], [q * (this.clear + wide * 0.9) + 1.5 * q, -8], [q * (this.clear + 5), -30]].map(p => this.place(p[0], p[1])), 10); }
    if (canal && !line.length) { // Straight, along the way one looks, and the path beside it where the viewer stands.
      const q = side === 'left' ? -1 : 1, by = side === 'behind' ? from || this.clear + half + 6 : from ? from + half : half + (this.bare ? 1.5 : this.clear + 1.8); tow = side === 'behind' ? 1 : -q as 1 | -1; line = (side === 'behind' ? [[-170, by], [170, by]] : [[q * by, -50], [q * by, 460]]).map(p => this.place(p[0], p[1])); }
    if (flows && !line.length && this.bare && this.view && half < 2 && side !== 'behind') { // Nothing stands in the middle: the brook is the picture. It comes from before the viewer's feet and winds away, as wide a swing far off as near.
      const D = this.view.deep, T = this.view.tan, lead = side === 'left' ? -0.3 : side === 'right' && o.side !== undefined ? 0.3 : 0.06, pts: V2[] = []; for (let i = 0; i <= 18; i++) { const q = 1.1 * 150 ** (i / 18), a = 1.75 * Math.log(q / 1.1) + 0.9; pts.push(this.place(q * T * (lead + 0.36 * Math.sin(a) * smooth(0.6, 5, q)) - 0.12, q - D)); } line = rounded(pts, 5); }
    if (flows && !line.length) {
      // What flows comes from far behind and passes by on one side, or crosses; it bends as water does.
      const q = side === 'left' ? -1 : 1, by = from || half + this.clear + 1.2, pts: V2[] = []; for (let i = 0; i <= 12; i++) { const b = lerp(-40, 230, i / 12), k = this.kind === 'gorge' || this.kind === 'valley' ? 0.9 * this.size * n.at(b / (this.size * 2.6), 2) * 0.8 : 0.16 * Math.max(0, b) ** 0.92 * -q * 0.4 + (5 + 0.05 * Math.max(0, b)) * n.at(b / 34, 5); pts.push(side === 'behind' ? this.place(lerp(-150, 150, i / 12), by + 4 * n.at(i * 0.7, 3)) : this.place(q * by + k, b)); } line = rounded(pts, 8);
      const f = hulls[0]; if (f && (kind === 'river' || kind === 'stream')) { let n = 0; line.forEach((p, i) => { if (Math.hypot(p[0] - f.x, p[1] - f.z) < Math.hypot(line[n][0] - f.x, line[n][1] - f.z)) n = i; }); const dx = f.x - line[n][0], dz = f.z - line[n][1]; if (Math.hypot(dx, dz) < 60 && !this.ashore.some(q => line.some(p => Math.hypot(Math.max(0, Math.abs(p[0] + dx - q.x) - q.rx), Math.max(0, Math.abs(p[1] + dz - q.z) - q.rz)) < half * 1.25))) line = line.map(p => [p[0] + dx, p[1] + dz] as V2); }
    }
    const B = this.over[0]; if (B && !along.length && (kind === 'river' || kind === 'stream')) {
      const f = hulls[0]; let dx = Math.cos(B.way), dz = -Math.sin(B.way); if (f && Math.hypot(B.x - f.x, B.z - f.z) > 1) { const l = Math.hypot(B.x - f.x, B.z - f.z); dx = (B.x - f.x) / l; dz = (B.z - f.z) / l; } const bend = (t: number): number => (0.1 * Math.abs(t) + 4) * n.at(t / 38, 5) * smooth(7, 46, Math.abs(t)), far = f ? Math.hypot(B.x - f.x, B.z - f.z) : 0;
      line = rounded([-190, -120, -70, -38, -18, 0, 18, 38, 70, 120, 190].map(t => { const e = t < 0 && -t < far + 12 ? 0 : bend(t); return [B.x + dx * t - dz * e, B.z + dz * t + dx * e] as V2; }), 8);
    }
    const run = flows ? new Line(line, half * 1.3 + 14) : null; if (run && kind === 'fall') { const [px, pz] = this.place(this.head!.at, this.head!.from - wide * 0.55), pool = wide * 0.95; edge = (x, z) => { const d = run.near(x, z), a = !d ? 14 : d.d - half * 0.62 * (1 + 0.25 * n.at(d.t / (3 + wide), 7)) + 0.3 * n.at(x / 1.7, z / 1.7), b = Math.hypot(x - px, z - pz) - pool * (1 + 0.16 * n.at(x / 3.1, z / 3.1)) + 0.25 * n.at(x / 1.3, z / 1.3); return Math.min(a, b); }; }
    else if (run && canal) edge = (x, z) => { const d = run.near(x, z); return !d ? 14 : d.d - half; };
    else if (run) edge = (x, z) => { const d = run.near(x, z); return !d ? 14 : d.d - half * (1 + 0.2 * n.at(d.t / (3 + wide), 7)) + 0.12 * Math.min(wide, 4) * n.at(x / 1.7, z / 1.7); };
    else if (sea && this.kind === 'headland') edge = (x, z) => this.brink(x, z) + this.drop * 0.95;
    else if (sea) edge = (x, z) => { const [a, b] = this.seen(x, z); return from + flats - this.off(side, a, b) + 5 * n.at((side === 'left' || side === 'right' ? b : a) / 34, 6) + 1.2 * n.at((side === 'left' || side === 'right' ? b : a) / 7, 9) + 0.35 * n.at(x / 1.6, z / 1.6); };
    else if (kind === 'puddles') edge = (x, z) => 0.55 * wide * (0.2 - n.sum(x / (wide * 1.9), z / (wide * 1.9), 3)) - 0.03;
    else if (kind === 'flood') edge = () => -1; else if (kind === 'shallows') edge = () => -6;
    else { const c = at ?? (/^(cent(er|re)|middle|here)$/i.test(String(o.side ?? '')) ? this.place(0, 0) : side === 'left' ? this.place(-from - half, 2) : side === 'right' ? this.place(from + half, 2) : side === 'front' ? this.place(0, -from - long / 2) : this.place(0, from + long / 2)), sideways = side === 'left' || side === 'right'; if (moor) { const m = sideways ? this.place(0, moor.mid) : this.place(moor.mid, 0), z0 = this.place(0, 0), f = hulls[0], in0 = Math.min(half, long / 2); c[0] += m[0] - z0[0] - (sideways ? this.place(0, 2)[0] - z0[0] : 0); c[1] += m[1] - z0[1] - (sideways ? this.place(0, 2)[1] - z0[1] : 0); const d = Math.hypot(c[0] - f.x, c[1] - f.z), most = Math.max(0, 0.68 * in0 - f.long * 0.55); if (d > most) { const k = most / d; c[0] = f.x + (c[0] - f.x) * k; c[1] = f.z + (c[1] - f.z) * k; } } edge = (x, z) => { const [a, b] = this.turnedBy(x - c[0], z - c[1]), ra = sideways ? half : half, rb = long / 2, q = Math.hypot(a / ra, b / rb), least = Math.min(ra, rb), t = Math.atan2(b / rb, a / ra); return (q - 1) * least + 0.24 * least * n.at(Math.cos(t) * 1.4 + 3, Math.sin(t) * 1.4) + 0.05 * least * n.at(Math.cos(t) * 5, Math.sin(t) * 5 + 3) + 0.2 * n.at(x / 1.5, z / 1.5); }; }
    this.water = { ...(canal ? { made: true, tow } : {}), ...(flats ? { flats } : {}), kind, level: canal && o.level === undefined ? -0.42 : level, deep, line: run, half, edge, from, side, waves: held(`${w}.waves`, o.waves, 0, 1, sea ? 0.4 : flows ? 0.25 : 0.08), clear: held(`${w}.clear`, o.clear, 0, 1, kind === 'stream' || kind === 'puddles' || kind === 'shallows' ? 0.85 : 0.5), ...(typeof o.color === 'string' ? { color: o.color } : {}), ice: o.ice === true ? 1 : typeof o.ice === 'number' ? held(`${w}.ice`, o.ice, 0, 1, 1) : 0 };
    if (this.head) { // Its lip is where the land falls away steepest below the notch; the upper step the same, further back.
      const q = this.head, H = (b: number) => this.wall(...this.place(q.at, b), true), lip = (from: number, to: number): { b: number; low: number } => { let best = from, k = -1; for (let b = from; b < to; b += 0.1) { const d = H(b + 0.3) - H(b - 0.3); if (d > k) { k = d; best = b; } } let b = best; while (b < to && H(b + 0.15) - H(b) > 0.05) b += 0.1; let low = best; while (low > from && H(low) - H(low - 0.15) > 0.03) low -= 0.1; return { b, low: H(low) }; }, make = (b: number, bottom: number): Fall => { const [fx, fz] = this.place(q.at, b), [tx, tz] = this.place(q.at, b - 1); return { x: fx, z: fz, top: H(b) + 0.12, bottom, wide: q.wide * (b > q.from + 0.8 * q.step ? 0.7 : 0.84), way: [tx - fx, tz - fz] }; };
      let b = q.from - 3; while (b < q.from + 40 && H(b) < q.tall * 0.56) b += 0.1; const main = make(b, level), up = lip(b + q.step * 0.6, b + q.step * 1.8 + 2); this.water.fall = main; this.water.falls = [make(up.b, up.low + 0.1), main]; }
  }
  private makePath(): void {
    let g = this.spec.path; this.path = null; const dug = this.water; if (g === undefined && dug?.made && dug.line) { const l = dug.line, side = (q: number): V2[] => [l.at(0), l.at(l.length)].map(p => [p.x + p.wz * q * (dug.half + 1.75), p.z - p.wx * q * (dug.half + 1.75)] as V2), away = (v: V2[]): number => { const c = new Line(v, 400).near(this.mid[0], this.mid[1]); return c ? c.d : 1e6; }, [one, two] = [side(1), side(-1)], turned = away(one) <= away(two) ? one : two; g = { along: turned, wide: 1.9, kind: 'gravel', color: '#a99a80' }; }
    if (!g) return; const o: PathSpec = Array.isArray(g) ? { along: g as V2[] } : typeof g === 'object' ? g : {}; known('land path', o, ['along', 'wide', 'kind', 'color', 'kerb']); let line = o.along ? spots('land path.along', o.along) : [];
    // Without a line it comes from beside the viewer, passes what stands in the middle and goes away, bending.
    if (line.length < 2) { const n = this.noise, c = this.clear; line = [[1.5, -14], [c + 0.6, -3], [c + 1, 3], [c * 0.4 - 1, 14], [-7 + 4 * n.at(1, 2), 34], [2 + 9 * n.at(3, 1), 70], [-9, 130]].map(p => this.place(p[0], p[1])); }
    const half = held('land path.wide', o.wide, 0.2, 30, 1.5) / 2; const hard = isHard(String(o.kind ?? 'earth')); this.path = { line: new Line(rounded(line, 9), half * 2.6 + (hard ? 0.6 : 0)), half, kind: String(o.kind ?? 'earth'), hard, kerb: o.kerb ? (typeof o.kerb === 'string' && /^#/.test(o.kerb) ? o.kerb : '#9a968c') : null, ...(typeof o.color === 'string' ? { color: o.color } : {}) };
  }
}

/** Where the eye is and which way it looks: what is near it and before it is made finely. */
export interface Eye { at: V3; /** Where it looks, on the ground plane, and how far up. */ way: V2; up: number; /** Half the picture's height, and half its width, as a slope. */ tan: number; wide: number; /** Half the picture's width for half its height: what is to be seen at its sides is set by that. */ shape?: number }
/** The land as triangles: small where the eye is near and where the land bends, large far off and out of the picture. No cracks: each square is
 * never more than twice its neighbour, and is cut to meet the smaller one. */
export function groundMesh(h: (x: number, z: number) => number, eye: Eye, o: { reach?: number; fine?: number; most?: number; /** Where a corner is better put, given how large the squares about it are, and how high: on the rim of a step or the edge of the water, so that it is a line. */ rim?: (x: number, z: number, cell: number) => V2 | [number, number, number] | null; /** What stands there: x, z and how far it reaches. The land is fine under it, however little is spent elsewhere. */ keen?: [number, number, number]; /** How far a steep place is drawn back, behind the beds of rock that stand before it. */ crag?: ((x: number, z: number, up: number) => number) | undefined } = {}): THREE.BufferGeometry {
  const reach = o.reach ?? 5600, D = 18, unit = (2 * reach) / 2 ** D, eyeY = Math.max(0.12, eye.at[1] - h(eye.at[0], eye.at[2])), ys = new Map<number, number>(), F = 2 ** D + 1, x0 = -reach + eye.at[0], z0 = -reach + eye.at[2];
  const y = (i: number, j: number): number => { const k = i * F + j; let v = ys.get(k); if (v === undefined) { v = h(x0 + i * unit, z0 + j * unit); if (!Number.isFinite(v)) v = 0; ys.set(k, v); } return v; };
  const key = (l: number, i: number, j: number) => (l * 2 ** 19 + i) * 2 ** 19 + j, leaf = new Map<number, [number, number, number]>(), turn = Math.atan2(eye.way[0], eye.way[1]), half = Math.atan(eye.wide * 1.25);
  const wants = (l: number, i: number, j: number, fine: number): boolean => {
    const s = (2 * reach) / 2 ** l, cx = -reach + (i + 0.5) * s, cz = -reach + (j + 0.5) * s, d = Math.hypot(Math.max(0, Math.abs(cx) - s / 2), Math.max(0, Math.abs(cz) - s / 2)), far = Math.hypot(d, eyeY); if (o.keen && s > Math.max(0.045, o.keen[2] / 9) && Math.hypot(cx + eye.at[0] - o.keen[0], cz + eye.at[2] - o.keen[1]) < o.keen[2] * 1.1 + s * 0.71) return true; if (s < 0.03 || (s < 0.1 && far > 3)) return false; const away = Math.hypot(cx, cz), a = Math.abs(((Math.atan2(cx, cz) - turn + 3 * Math.PI) % TAU) - Math.PI), inView = d < s || a - Math.atan2(s * 0.75, Math.max(away, 1e-6)) < half, k = inView ? fine : fine * 3.4; if (s > k * far) return true; if (!inView && far < 400) return false;
    // Where the land bends more than the eye would forgive.
    const q = 2 ** (D - l), I = i * q, J = j * q, m = y(I + q / 2, J + q / 2), a0 = y(I, J), b0 = y(I + q, J), c0 = y(I, J + q), d0 = y(I + q, J + q), e = Math.max(Math.abs(m - (a0 + b0 + c0 + d0) / 4), 0.7 * Math.abs(y(I + q / 2, J) - (a0 + b0) / 2), 0.7 * Math.abs(y(I, J + q / 2) - (a0 + c0) / 2)); return e > far * 0.0016 && s > k * far * 0.16;
  };
  const grow = (fine: number) => { leaf.clear(); const go = (l: number, i: number, j: number): void => { if (l < 4 || (l < D && wants(l, i, j, fine))) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) go(l + 1, 2 * i + a, 2 * j + b); } else leaf.set(key(l, i, j), [l, i, j]); }; go(0, 0, 0); };
  let fine = o.fine ?? 0.034; const most = o.most ?? 17_000; for (let n = 0; n < 4; n++) { grow(fine); if (leaf.size <= most) break; fine *= Math.sqrt(leaf.size / most) * 1.06; }
  /** The leaf that holds a square of this size, if it is as large or larger. */
  const over = (l: number, i: number, j: number): [number, number, number] | null => { const w = 2 ** l; if (i < 0 || j < 0 || i >= w || j >= w) return null; for (let q = l; q >= 0; q--) { const f = leaf.get(key(q, i >> (l - q), j >> (l - q))); if (f) return f; } return null; };
  const line = [...leaf.values()].sort((a, b) => b[0] - a[0]); while (line.length) { const c = line.pop()!, [l, i, j] = c; if (!leaf.has(key(l, i, j))) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = over(l, i + a, j + b); if (f && f[0] < l - 1) { leaf.delete(key(f[0], f[1], f[2])); for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k: [number, number, number] = [f[0] + 1, 2 * f[1] + p, 2 * f[2] + q]; leaf.set(key(...k), k); line.push(k); } line.push(c); break; } } }
  const pos: number[] = [], idx: number[] = [], at = new Map<number, number>(), point = (i: number, j: number): number => { const k = i * F + j; let v = at.get(k); if (v === undefined) { v = pos.length / 3; pos.push(x0 + i * unit, y(i, j), z0 + j * unit); at.set(k, v); } return v; };
  const cell: number[] = [], finer = (l: number, i: number, j: number): boolean => { const w = 2 ** l; return i >= 0 && j >= 0 && i < w && j < w && !over(l, i, j); };
  for (const [l, i, j] of leaf.values()) {
    const q = 2 ** (D - l), I = i * q, J = j * q, h2 = q / 2, n = finer(l, i, j - 1), e = finer(l, i + 1, j), s = finer(l, i, j + 1), w = finer(l, i - 1, j), a = point(I, J), b = point(I + q, J), c = point(I + q, J + q), d = point(I, J + q); if (o.rim) for (const v of [a, b, c, d]) cell[v] = Math.min(cell[v] ?? Infinity, q * unit);
    if (!n && !e && !s && !w) { if (Math.abs(pos[3 * a + 1] - pos[3 * c + 1]) < Math.abs(pos[3 * b + 1] - pos[3 * d + 1])) idx.push(a, d, c, a, c, b); else idx.push(a, d, b, b, d, c); continue; }
    const round = [a, ...(w ? [point(I, J + h2)] : []), d, ...(s ? [point(I + h2, J + q)] : []), c, ...(e ? [point(I + q, J + h2)] : []), b, ...(n ? [point(I + h2, J)] : [])], m = point(I + h2, J + h2); if (o.rim) for (const v of [m, ...round]) cell[v] = Math.min(cell[v] ?? Infinity, h2 * unit); for (let k = 0; k < round.length; k++) idx.push(m, round[k], round[(k + 1) % round.length]);
  }
  if (o.rim) for (let v = 0; v < cell.length; v++) { if (!(cell[v] < 6)) continue; const p = o.rim(pos[3 * v], pos[3 * v + 2], cell[v]); if (p) { pos[3 * v] = p[0]; pos[3 * v + 1] = p.length > 2 ? p[2]! : h(p[0], p[1]); pos[3 * v + 2] = p[1]; } }
  const g = new THREE.BufferGeometry(), raw = new Float32Array((pos.length / 3) * 2); for (let v = 0; v < raw.length / 2; v++) { raw[2 * v] = pos[3 * v]; raw[2 * v + 1] = pos[3 * v + 2]; } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(raw, 2)); g.setIndex(idx); g.computeVertexNormals(); if (!o.crag) return g;
  const P = g.getAttribute('position'), Q = g.getAttribute('normal'); for (let v = 0; v < P.count; v++) { const ny = Math.max(0.02, Q.getY(v)), l = Math.hypot(Q.getX(v), Q.getZ(v)); if (l / ny < 0.5) continue; const b = o.crag(P.getX(v), P.getZ(v), l / ny); if (b > 0) P.setXYZ(v, P.getX(v) - (Q.getX(v) / l) * b, P.getY(v), P.getZ(v) - (Q.getZ(v) / l) * b); } g.computeVertexNormals(); return g;
}
