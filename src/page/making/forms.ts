// The forms a part to be made is cut from, in millimetres: box, cylinder, thread, gear, an outline drawn out, half a section turned. Each is about its own middle, or
// where `at` puts its middle; y is up. They are only described here and worked out all at once by the solid kernel (geo/manifold.ts, carve), so a hole of 5 mm is one.
import type { Shape } from '../geo/manifold.ts';
import { mended, nearest } from '../mend.ts';

export type V3 = [number, number, number]; type V2 = [number, number]; type Axis = 'x' | 'y' | 'z'; type Bag = Record<string, unknown>;
const plain = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), bag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Solid);
/** How many sides a round thing of this radius needs so that no flat of it is further than a hundredth of a millimetre from the circle; a multiple of four, so that it is as wide as it was said. */
export const sidesOf = (r: number): number => Math.max(24, Math.min(256, 4 * Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - 0.01 / Math.max(r, 0.02))) / 4)));

/** A solid that is described and not yet made: it can be added to, cut, moved and repeated. Every one of these gives a new one. */
export class Solid {
  readonly shape: Shape; readonly where: string;
  constructor(shape: Shape, where: string) { this.shape = shape; this.where = where; }
  private with(is: 'add' | 'cut' | 'keep', l: unknown[]): Solid { const of = l.flat(3).filter((q): q is Solid => q instanceof Solid); if (!of.length) { mended(`${this.where}: .${is}() was given nothing that is a solid`); return this; } return new Solid({ is, of: [this.shape, ...of.map(q => q.shape)] }, this.where); }
  add = (...l: unknown[]): Solid => this.with('add', l); union = this.add; join = this.add; and = this.add;
  cut = (...l: unknown[]): Solid => this.with('cut', l); subtract = this.cut; minus = this.cut; difference = this.cut; remove = this.cut;
  keep = (...l: unknown[]): Solid => this.with('keep', l); intersect = this.keep;
  move = (...l: unknown[]): Solid => new Solid({ is: 'move', of: this.shape, by: three(l) }, this.where); translate = this.move; at = this.move;
  /** Degrees about x, then y, then z, about 0, 0, 0. */
  turn = (...l: unknown[]): Solid => new Solid({ is: 'turn', of: this.shape, by: three(l) }, this.where); rotate = this.turn;
  mirror = (axis: unknown = 'x'): Solid => new Solid({ is: 'mirror', of: this.shape, across: [axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0].some(v => v) ? [axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0] : [1, 0, 0] }, this.where);
  /** So many of it, each so far from the one before. */
  row = (n: unknown, ...by: unknown[]): Solid => { const k = many(n), d = three(by); return new Solid({ is: 'add', of: Array.from({ length: k }, (_, i) => ({ is: 'move', of: this.shape, by: [d[0] * i, d[1] * i, d[2] * i] as V3 })) }, this.where); };
  /** So many of it round the upright through 0, 0, 0, or round another axis. */
  ring = (n: unknown, axis: unknown = 'y'): Solid => { const k = many(n), a = bag(axis) ? axis.along ?? axis.axis ?? 'y' : axis; return new Solid({ is: 'add', of: Array.from({ length: k }, (_, i) => ({ is: 'turn', of: this.shape, by: ['x', 'y', 'z'].map(q => (q === a ? (360 * i) / k : 0)) as V3 })) }, this.where); };
}
const many = (n: unknown): number => Math.max(1, Math.min(400, Math.round(Number(n) || 1)));
/** Three numbers, however they were given: 1, 2, 3 or [1, 2, 3] or { x: 1 }. */
function three(l: unknown[]): V3 { const a = l[0]; if (Array.isArray(a)) return [0, 1, 2].map(i => (plain(a[i]) ? a[i] : 0)) as V3; if (bag(a)) return ['x', 'y', 'z'].map(k => (plain(a[k]) ? a[k] : 0)) as V3; return [0, 1, 2].map(i => (plain(l[i]) ? l[i] : 0)) as V3; }

const SAME: Record<string, string> = { position: 'at', pos: 'at', center: 'at', centre: 'at', axis: 'along', direction: 'along', dir: 'along', radius: 'round', fillet: 'round', chamfer: 'bevel', wall: 'hollow', shell: 'hollow', depth: 'deep', length: 'long', height: 'long', h: 'long', diameter: 'd', size: 'd', countersink: 'sink', counterbore: 'head', clearance: 'play', gap: 'play', internal: 'inside', inner: 'inside', female: 'inside', teethCount: 'teeth', thickness: 'thick', module: 'mod', m: 'mod', number: 'teeth' };
/** The numbers of a call and its options: box(40, 5, 20, { at }) and box([40, 5, 20], { at }) are the same. What it has no option for is said. */
function read(where: string, l: unknown[], n: number, has: string[]): { a: number[]; o: Bag } {
  const flat = l.flatMap(x => (Array.isArray(x) && x.every(plain) ? x : [x])), a = flat.filter(plain).slice(0, n), o: Bag = {}; for (const b of l.filter(bag)) for (const [k, v] of Object.entries(b)) { const as = has.includes(k) ? k : SAME[k] !== undefined && has.includes(SAME[k]) ? SAME[k] : nearest(k, has) ?? null; if (as) o[as] = v; else mended(`${where}: it has no "${k.slice(0, 24)}" (it has ${has.join(', ')})`); }
  return { a, o };
}
const size = (where: string, what: string, x: unknown, d: number): number => { if (!plain(x) || x <= 0) { if (x !== undefined) mended(`${where}: ${what} is a size in millimetres and was ${String(x).slice(0, 20)}; ${d} is used`); return d; } return Math.min(5000, Math.max(0.01, x)); };
/** An axis, and which way along it. */
const way = (x: unknown, d: Axis): { axis: Axis; sign: 1 | -1 | 0 } => { const m = /^([+-]?)\s*([xyz])$/i.exec(String(x ?? '').trim()); return m ? { axis: m[2].toLowerCase() as Axis, sign: m[1] === '-' ? -1 : m[1] === '+' ? 1 : 0 } : { axis: d, sign: 0 }; };
/** What stands up along y, laid along another axis. */
const laid = (s: Shape, along: Axis): Shape => (along === 'x' ? { is: 'turn', of: s, by: [0, 0, -90] } : along === 'z' ? { is: 'turn', of: s, by: [90, 0, 0] } : s);
const put = (s: Shape, at: unknown): Shape => { const by = three([at]); return by.some(v => v) ? { is: 'move', of: s, by } : s; };
/** Half the section of a cylinder or a cone, its two rims rounded or bevelled. */
function rod(r0: number, r1: number, long: number, round: number, bevel: number): V2[] {
  const y = long / 2, c = Math.min(round || bevel, 0.499 * long, 0.98 * Math.min(r0, r1)), out: V2[] = [[0, -y]]; if (!(c > 0)) out.push([r0, -y], [r1, y]);
  else if (bevel && !round) out.push([r0 - c, -y], [r0, -y + c], [r1, y - c], [r1 - c, y]);
  else { const n = 8; for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); out.push([r0 - c + c * Math.sin(a), -y + c - c * Math.cos(a)]); } for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); out.push([r1 - c + c * Math.cos(a), y - c + c * Math.sin(a)]); } }
  out.push([0, y]); return out.filter((p, i) => !i || p[0] !== out[i - 1][0] || p[1] !== out[i - 1][1]);
}
/** The usual pitch of a screw of this size. */
const pitchOf = (d: number): number => { const l: V2[] = [[2, 0.4], [2.5, 0.45], [3, 0.5], [4, 0.7], [5, 0.8], [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [16, 2], [20, 2.5], [24, 3]]; for (const [w, p] of l) if (d <= w * 1.08) return p; return 3; };

export interface Forms { box(...a: unknown[]): Solid; cylinder(...a: unknown[]): Solid; sphere(...a: unknown[]): Solid; prism(...a: unknown[]): Solid; turned(...a: unknown[]): Solid; thread(...a: unknown[]): Solid; gear(...a: unknown[]): Solid; hole(...a: unknown[]): Solid; hull(...a: unknown[]): Solid }
/** What build(s) is given. `big` is how far a hole that goes right through has to reach. */
export function formsFor(where: string, big: number): Forms {
  const make = (s: Shape): Solid => new Solid(s, where);
  const forms: Forms = {
    box(...l) {
      const w = `${where} box`, { a, o } = read(w, l, 3, ['at', 'round', 'corners', 'bevel', 'along', 'hollow', 'open', 'd']), given = Array.isArray(o.d) ? o.d as unknown[] : a, [x, y, z] = [0, 1, 2].map(i => size(w, ['its width', 'its height', 'its depth'][i], given[i], plain(given[0]) ? given[0] as number : 10)), least = Math.min(x, y, z), cap = (v: unknown, most: number): number => (plain(v) && v > 0 ? Math.min(v, most * 0.499) : 0), along = way(o.along, 'y').axis, corner = along === 'y' ? Math.min(x, z) : along === 'z' ? Math.min(x, y) : Math.min(y, z);
      const outer: Shape = { is: 'box', size: [x, y, z], round: cap(o.round, least), corners: cap(o.corners, corner), bevel: cap(o.bevel, least), along }; let s: Shape = outer;
      if (o.hollow !== undefined && o.hollow !== false) {
        // A case: walls all round and a floor, open on top unless another side is named.
        const t = size(w, 'hollow, the thickness of its walls,', o.hollow === true ? 2 : o.hollow, 2), open = String(o.open ?? 'top'), side: Record<string, V3> = { top: [0, 1, 0], bottom: [0, -1, 0], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0] }, out = side[open] ?? (open === 'none' || open === 'false' ? [0, 0, 0] : side.top), inner: V3 = [x, y, z].map((v, i) => Math.max(0.1, v - 2 * t) + (out[i] ? t + 1 : 0)) as V3;
        const c = o.corners ? cap((o.corners as number) - t, corner - 2 * t) : 0, r = o.round && !out.some(v => v) ? cap((o.round as number) - t, least - 2 * t) : 0; s = { is: 'cut', of: [outer, { is: 'move', of: { is: 'box', size: inner, round: r, corners: c || (o.round ? cap((o.round as number) - t, corner - 2 * t) : 0), bevel: 0, along }, by: out.map(v => (v * (t + 1)) / 2) as V3 }] };
      }
      return make(put(s, o.at));
    },
    cylinder(...l) {
      const w = `${where} cylinder`, { a, o } = read(w, l, 2, ['at', 'along', 'top', 'round', 'bevel', 'hollow', 'open', 'd', 'long']), d = size(w, 'its width', a[0] ?? o.d, 10), long = size(w, 'its length', a[1] ?? o.long, d), top = o.top === 0 ? 0.02 : size(w, 'top, its width at the far end,', o.top ?? d, d), n = sidesOf(Math.max(d, top) / 2); let s: Shape = { is: 'turned', section: rod(d / 2, top / 2, long, plain(o.round) ? o.round : 0, plain(o.bevel) ? o.bevel : 0), sides: n };
      if (o.hollow !== undefined && o.hollow !== false) { const t = size(w, 'hollow, the thickness of its wall,', o.hollow === true ? 2 : o.hollow, 2), both = /both|through|ends|tube/.test(String(o.open ?? 'top')), none = /none|false/.test(String(o.open)), y0 = both ? -long / 2 - 1 : -long / 2 + t, y1 = none ? long / 2 - t : long / 2 + 1, at = (y: number): number => Math.max(0.05, d / 2 + ((top - d) / 2) * ((y + long / 2) / long) - t); s = { is: 'cut', of: [s, { is: 'turned', section: [[0, y0], [at(y0), y0], [at(y1), y1], [0, y1]], sides: n }] }; }
      return make(put(laid(s, way(o.along, 'y').axis), o.at));
    },
    sphere(...l) { const w = `${where} sphere`, { a, o } = read(w, l, 1, ['at', 'd']), d = size(w, 'its width', a[0] ?? o.d, 10); return make(put({ is: 'ball', r: d / 2, sides: sidesOf(d / 2) }, o.at)); },
    prism(...l) {
      const w = `${where} prism`, line = (x: unknown): V2[] => (Array.isArray(x) ? x.filter((p): p is V2 => Array.isArray(p) && plain(p[0]) && plain(p[1])).map(p => [p[0], p[1]] as V2) : []), first = l.find(x => Array.isArray(x) && Array.isArray(x[0])), { a, o } = read(w, l.filter(x => x !== first), 1, ['at', 'along', 'holes', 'twist', 'top', 'long', 'deep']), pts = line(first); if (pts.length < 3) throw new Error(`${w}: an outline needs three points or more, prism([[0, 0], [20, 0], [0, 10]], 5)`);
      const long = size(w, 'how deep it is', a[0] ?? o.deep ?? o.long, 10), twist = plain(o.twist) ? o.twist : 0, axis = way(o.along, 'z').axis, holes = (Array.isArray(o.holes) ? o.holes : []).map(line).filter(h => h.length > 2), s: Shape = { is: 'prism', outline: pts, holes, long, twist, steps: Math.min(200, Math.ceil(Math.abs(twist) / 4)), top: plain(o.top) && o.top > 0 ? o.top : 1 };
      // The outline is drawn as it is seen from the front; along y as it is seen from above, [x, z], and along x from the side, [z, y].
      return make(put(axis === 'z' ? s : axis === 'y' ? { is: 'mirror', of: { is: 'turn', of: s, by: [90, 0, 0] }, across: [0, 1, 0] } : { is: 'mirror', of: { is: 'turn', of: s, by: [0, 90, 0] }, across: [0, 0, 1] }, o.at));
    },
    turned(...l) {
      const w = `${where} turned`, first = l.find(x => Array.isArray(x) && Array.isArray(x[0])), { o } = read(w, l.filter(x => x !== first), 0, ['at', 'along']), pts = (Array.isArray(first) ? first : []).filter((p): p is V2 => Array.isArray(p) && plain(p[0]) && plain(p[1])).map(p => [Math.max(0, p[0]), p[1]] as V2); if (pts.length < 2) throw new Error(`${w}: half its section is needed as points of [distance from the middle, height]`);
      return make(put(laid({ is: 'turned', section: pts[0][0] > 0 && pts.at(-1)![0] > 0 && pts.length === 2 ? [[0, pts[0][1]], ...pts, [0, pts[1][1]]] : pts, sides: sidesOf(Math.max(...pts.map(p => p[0]))) }, way(o.along, 'y').axis), o.at));
    },
    thread(...l) {
      // A screw thread as it is on a drawing; `inside` is what is cut out of a nut or a cap for one, a little wider, so that the two run.
      const w = `${where} thread`, { a, o } = read(w, l, 2, ['d', 'pitch', 'long', 'at', 'along', 'inside', 'play']), d = size(w, 'its width', a[0] ?? o.d, 20), long = size(w, 'its length', a[1] ?? o.long, d), P = size(w, 'its pitch', o.pitch, pitchOf(d)), inside = !!o.inside, play = inside ? (plain(o.play) && o.play >= 0 ? o.play : 0.2) : 0, R = d / 2 + play, foot = Math.max(0.2, d / 2 - (inside ? 0.5413 : 0.6134) * P + play), L = long + (inside ? 2 : 0);
      const s: Shape = { is: 'screw', crest: R, foot, pitch: P, long: L, inside };
      return make(put(laid(s, way(o.along, 'y').axis), o.at));
    },
    gear(...l) {
      // The flanks are involutes of a circle at a pressure angle of 20 degrees: two of the same module run on each other, their middles half their teeth times the module apart.
      const w = `${where} gear`, { a, o } = read(w, l, 0, ['teeth', 'mod', 'thick', 'bore', 'at', 'along', 'play']), z = Math.max(6, Math.min(300, Math.round(Number(o.teeth ?? a[0]) || 20))), m = size(w, 'its module', o.mod, 1.5), thick = size(w, 'its thickness', o.thick, 6), play = plain(o.play) && o.play >= 0 ? o.play : 0.1, rp = (m * z) / 2, rb = rp * Math.cos(Math.PI / 9), ra = rp + m, rf = Math.max(0.3 * m, rp - 1.25 * m), inv = (r: number): number => { const t = Math.acos(Math.min(1, rb / Math.max(r, rb))); return Math.tan(t) - t; }, half = Math.PI / (2 * z) - play / (2 * rp) + inv(rp), pts: V2[] = [];
      for (let k = 0; k < z; k++) { const mid = (2 * Math.PI * k) / z, from = Math.max(rb, rf), flank = Array.from({ length: 9 }, (_, i) => { const r = from + ((ra - from) * i) / 8; return [r, Math.max(0.002, half - inv(r))] as V2; }), at = (r: number, q: number): void => { pts.push([r * Math.cos(q), r * Math.sin(q)]); }; const wide = flank[0][1], next = (2 * Math.PI) / z; at(rf, mid - Math.min(wide, 0.48 * next)); for (const [r, q] of flank) at(r, mid - q); for (const [r, q] of [...flank].reverse()) at(r, mid + q); at(rf, mid + Math.min(wide, 0.48 * next)); }
      const wheel: Shape = { is: 'turn', of: { is: 'prism', outline: pts, holes: [], long: thick, twist: 0, steps: 0, top: 1 }, by: [-90, 0, 0] }, bore = plain(o.bore) && o.bore > 0 ? Math.min(o.bore, 1.8 * rf) : 0; return make(put(laid(bore ? { is: 'cut', of: [wheel, { is: 'turned', section: rod(bore / 2, bore / 2, thick + 2, 0, 0), sides: sidesOf(bore / 2) }] } : wheel, way(o.along, 'y').axis), o.at));
    },
    hole(...l) {
      // What is cut away for it: right through the part, or from its mouth so deep into the material; wider at the mouth for the head of a screw.
      const w = `${where} hole`, { a, o } = read(w, l, 1, ['d', 'at', 'along', 'deep', 'sink', 'head']), d = size(w, 'its width', a[0] ?? o.d, 5), g = way(o.along, 'y'), at = three([o.at]), axis = 'xyz'.indexOf(g.axis) as 0 | 1 | 2, deep = o.deep === undefined || o.deep === true ? 0 : size(w, 'how deep it is', o.deep, d), n = sidesOf(d / 2);
      // Built with its mouth at 0 and going down, then turned to where it goes.
      const list: Shape[] = [{ is: 'turned', section: deep ? [[0, -deep], [d / 2, -deep], [d / 2, 1], [0, 1]] : [[0, -big], [d / 2, -big], [d / 2, big], [0, big]], sides: n }]; if (plain(o.sink) && o.sink > d) { const r = o.sink / 2; list.push({ is: 'turned', section: [[0, -(r - d / 2)], [d / 2, -(r - d / 2)], [r, 0], [r, big], [0, big]], sides: sidesOf(r) }); }
      if (Array.isArray(o.head) && plain(o.head[0]) || plain(o.head)) { const [hd, hh] = Array.isArray(o.head) ? [o.head[0] as number, plain(o.head[1]) ? o.head[1] : (o.head[0] as number) / 2] : [o.head as number, (o.head as number) / 2]; if (hd > d) list.push({ is: 'turned', section: [[0, -hh], [hd / 2, -hh], [hd / 2, big], [0, big]], sides: sidesOf(hd / 2) }); }
      return make({ is: 'drill', tool: list.length > 1 ? { is: 'add', of: list } : list[0], r: d / 2, at, axis, way: g.sign });
    },
    hull(...l) { const of = l.flat(3).filter((q): q is Solid => q instanceof Solid); if (!of.length) throw new Error(`${where} hull: it is drawn round solids, hull(a, b)`); return make({ is: 'hull', of: of.map(q => q.shape) }); },
  };
  // Other names for the same, as people have them from other kits.
  const also: Record<string, keyof Forms> = { cube: 'box', cuboid: 'box', block: 'box', plate: 'box', rod: 'cylinder', disc: 'cylinder', disk: 'cylinder', tube: 'cylinder', cone: 'cylinder', ball: 'sphere', extrude: 'prism', extruded: 'prism', outline: 'prism', lathe: 'turned', revolve: 'turned', screw: 'thread', bore: 'hole', drill: 'hole' };
  return new Proxy(forms, { get: (f, k) => { const n = String(k); if (n in f) return f[n as keyof Forms]; if (also[n]) return n === 'tube' ? (...l: unknown[]) => f.cylinder(...l, ...(l.some(q => bag(q) && (q.hollow !== undefined || q.wall !== undefined)) ? [] : [{ hollow: 2 }]), { open: 'both' }) : f[also[n]]; if (typeof k === 'symbol' || n === 'then') return undefined; throw new Error(`${where}: build(s) has no s.${n}() (it has ${Object.keys(f).join(', ')})`); } });
}
