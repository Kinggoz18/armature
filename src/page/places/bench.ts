// The workbench places are made on: every piece of a house or a room (a brick wall, a sill, a sash bar, a chair leg, a slate) is cut
// here and put with the others of the same material, so that a building of ten thousand pieces is a dozen meshes. Pieces have soft
// edges, their grain runs along them, each has its own tone, and each corner knows how grimy its place is (skins.ts draws that).
import * as THREE from 'three';
import { seeded } from '../geo/noise.ts';

export type V3 = [number, number, number];
export type V2 = [number, number];
export type RGB = [number, number, number];
/** What a piece is of: a skin (skins.ts), its colour, how much its tone differs from piece to piece, and how grimy it is, 0 to 1. */
export interface Paint { skin: string; c: RGB; vary?: number; grime?: number }
const DEG = Math.PI / 180;
export const rgb = (c: THREE.ColorRepresentation): RGB => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dim = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const paint = (skin: string, c: THREE.ColorRepresentation | RGB, o: { vary?: number; grime?: number } = {}): Paint => ({ skin, c: Array.isArray(c) ? c : rgb(c), ...o });

/** Numbers in a row that grow without being copied each time. */
class Row { a: Float32Array; n = 0; constructor(size = 3072) { this.a = new Float32Array(size); } room(k: number): void { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } }
class Bag { p = new Row(); n = new Row(); t = new Row(2048); c = new Row(4096); i: number[] = []; count = 0; }

// A box as 24 corners, three at each of its eight, each facing one side: the sides are flat, and the strips and corners between them turn
// from one side's direction to the next, so that a narrow bevel reads as a rounded edge for 44 triangles.
const AXES = [0, 1, 2], SIGNS = [1, -1];
const cornerOf = (axis: number, s: number[]): number => { const b = (axis + 1) % 3, c = (axis + 2) % 3; return 4 * (2 * axis + (s[axis] < 0 ? 1 : 0)) + (s[c] < 0 ? (s[b] < 0 ? 0 : 1) : s[b] < 0 ? 3 : 2); };
const BOX = (() => {
  const at = (axis: number, s: number[]) => new THREE.Vector3(...AXES.map(k => s[k] * (k === axis ? 1 : 0.8)) as V3), faces: number[][] = [], edges: { i: number[]; f: number[] }[] = [], side = (a: number, x: number) => 2 * a + (x < 0 ? 1 : 0);
  const turned = (list: [number, number[]][], out: THREE.Vector3) => { const p = list.map(([a, s]) => at(a, s)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])), ids = list.map(([a, s]) => cornerOf(a, s)); return n.dot(out) < 0 ? ids.reverse() : ids; };
  for (const a of AXES) for (const s of SIGNS) { const b = (a + 1) % 3, c = (a + 2) % 3, S = (x: number, y: number) => { const v = [0, 0, 0]; v[a] = s; v[b] = x; v[c] = y; return v; }, q = turned([[a, S(-1, -1)], [a, S(1, -1)], [a, S(1, 1)], [a, S(-1, 1)]], new THREE.Vector3().setComponent(a, s)); faces.push([q[0], q[1], q[2], q[0], q[2], q[3]]); }
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (const x of SIGNS) for (const y of SIGNS) { const c = 3 - a - b, S = (z: number) => { const v = [0, 0, 0]; v[a] = x; v[b] = y; v[c] = z; return v; }, q = turned([[a, S(-1)], [a, S(1)], [b, S(1)], [b, S(-1)]], new THREE.Vector3().setComponent(a, x).setComponent(b, y)); edges.push({ i: [q[0], q[1], q[2], q[0], q[2], q[3]], f: [side(a, x), side(b, y)] }); }
  for (const x of SIGNS) for (const y of SIGNS) for (const z of SIGNS) edges.push({ i: turned([[0, [x, y, z]], [1, [x, y, z]], [2, [x, y, z]]], new THREE.Vector3(x, y, z)), f: [side(0, x), side(1, y), side(2, z)] });
  return { faces, edges };
})();
/** Sides of a box, for those that nobody sees: { skip: [BACK, BOTTOM] }. */
export const RIGHT = 0, LEFT = 1, TOP = 2, BOTTOM = 3, FRONT = 4, BACK = 5;
export interface BoxOptions { /** How round its edges are, in metres. */ r?: number; /** Degrees about x, y and z, round its own middle. */ turn?: V3; /** The way its grain runs: 0, 1 or 2 for x, y, z (its longest side). */ grain?: number; skip?: number[]; tone?: number; /** Laid in courses, as brick and stone are: level on every side. */ courses?: boolean }
export interface LatheOptions { at?: V3; seg?: number; /** Degrees. */ from?: number; to?: number; /** Which way its axis points (up). */ axis?: V3; /** Corners sharper than this many degrees stay corners. */ crease?: number; tone?: number; /** Radius for the angle: ribs, facets, a spout. */ shape?: (a: number, v: number) => number }
export interface SweepOptions { closed?: boolean; /** The way out of the plane the path lies in: up for a cornice, towards the viewer for a picture frame. */ up?: V3; crease?: number; tone?: number; ends?: boolean }

/** How something goes by itself, from the time alone, in seconds: turned about a line through the middle of the frame it is made in, by degrees; moved along; or, cloth and fire,
 * each place of it shifted. It is where it was made when the time is nought. */
export type Go = { about: V3; turn(t: number): number; seconds: number; /** It goes on for ever and does not come round. */ on?: boolean } | { slide: V3; by(t: number): number; seconds: number } | { /** It stands still, and is a thing of its own all the same: it can be named, looked at and turned. */ still: true; seconds: number } | { /** `i` is which corner it is of what was made with one skin. */ shift(p: THREE.Vector3, t: number, to: THREE.Vector3, i: number, skin: string): void; seconds: number };
export interface Mover { name: string; bench: Bench; frame: THREE.Matrix4; go: Go }
export class Bench {
  readonly bags = new Map<string, Bag>();
  readonly rnd: () => number;
  /** Where what is made now goes. */
  at = new THREE.Matrix4();
  /** Bends or leans what is laid out flat, before it is put in its place: x, y, z and the direction it faces. */
  warp: ((q: Float64Array) => void) | null = null;
  /** How grimy a place of the scene is, 0 to 1. */
  grime: ((x: number, y: number, z: number, up: number) => number) | null = null;
  /** Edges rounder than this are drawn round: what is seen from across a street needs no soft edge on a sash bar. */
  fine = 0;
  /** There are hundreds of everything here: each is made with the fewest faces that still say what it is. */
  spare = false;
  /** The colour of the light behind the windows, where it is not that of a lamp. */
  glow: RGB | null = null;
  private readonly q = new Float64Array(6);
  constructor(seed: number | (() => number)) { this.rnd = typeof seed === 'number' ? seeded(seed) : seed; }
  /** How fast what can move by itself does; at 0 it stands still. */
  pace = 0;
  goes(k: number): this { this.pace = k; return this; }
  paced(k: number, make: () => void): void { const was = this.pace; this.pace = k; try { make(); } finally { this.pace = was; } }
  /** What was made to move by itself, each on a bench of its own. */
  readonly movers: Mover[] = [];
  /** Make something with parts of its own, so that it can move. Without a way to go, or where it is bent round something, it is made like the rest. */
  apart(name: string, go: Go | null, make: (b: Bench) => void): void {
    if (!go || this.warp) { make(this); return; } const frame = this.at.clone(), b = new Bench(this.rnd), g = this.grime, v = new THREE.Vector3(); b.fine = this.fine; b.pace = this.pace; if (g) b.grime = (x, y, z, up) => { v.set(x, y, z).applyMatrix4(frame); return g(v.x, v.y, v.z, up); };
    make(b); this.movers.push({ name, bench: b, frame, go }); for (const m of b.movers) this.movers.push({ ...m, frame: frame.clone().multiply(m.frame) });
  }

  /** Make things inside another frame: moved, then turned about the vertical (degrees), or by a matrix. */
  within(m: THREE.Matrix4 | { x?: number; y?: number; z?: number; yaw?: number; pitch?: number; roll?: number; scale?: number }, make: () => void): void {
    const was = this.at, M = m instanceof THREE.Matrix4 ? m : new THREE.Matrix4().compose(new THREE.Vector3(m.x ?? 0, m.y ?? 0, m.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler((m.pitch ?? 0) * DEG, (m.yaw ?? 0) * DEG, (m.roll ?? 0) * DEG, 'YXZ')), new THREE.Vector3().setScalar(m.scale ?? 1));
    this.at = was.clone().multiply(M); try { make(); } finally { this.at = was; }
  }
  /** The frame a bend was made in, and what is being made now as seen from it. */
  private frame: { at: THREE.Matrix4; inv: THREE.Matrix4 } | null = null; private rel = new THREE.Matrix4(); private relOf: THREE.Matrix4 | null = null;
  /** Flat work bent round something: undone when it is made. It bends in the frame it is asked for in, whatever is moved and turned inside it: the arch over a window of a round tower goes round the tower and not round its own middle. */
  bent(warp: ((q: Float64Array) => void) | null, make: () => void): void { const was = this.warp, f = this.frame; this.warp = warp; this.frame = warp ? { at: this.at, inv: this.at.clone().invert() } : null; this.relOf = null; try { make(); } finally { this.warp = was; this.frame = f; this.relOf = null; } }
  /** Pieces longer than this are bent and not only their ends. */
  private readonly bend = 0.24;
  any = (a: number, b: number): number => a + (b - a) * this.rnd();
  pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(this.rnd() * list.length))];
  bag(skin: string): Bag { let b = this.bags.get(skin); if (!b) this.bags.set(skin, (b = new Bag())); return b; }
  private toneOf(P: Paint, given?: number): number { return (given ?? 1) * (1 + (P.vary ?? 0.05) * (this.rnd() * 2 - 1)); }

  private seen(): number[] { if (this.relOf !== this.at) { this.rel.copy(this.frame!.inv).multiply(this.at); this.relOf = this.at; } return this.rel.elements; }

  /** One corner: its place, the way it faces, its place in the skin's pattern in metres, its tone. */
  vert(P: Paint, b: Bag, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, tone = 1, grime = 0): number {
    let e = this.at.elements; if (this.warp) {
      const q = this.q, F = this.frame!; q[0] = x; q[1] = y; q[2] = z; q[3] = nx; q[4] = ny; q[5] = nz; if (this.at !== F.at) { const r = this.seen(); q[0] = r[0] * x + r[4] * y + r[8] * z + r[12]; q[1] = r[1] * x + r[5] * y + r[9] * z + r[13]; q[2] = r[2] * x + r[6] * y + r[10] * z + r[14]; q[3] = r[0] * nx + r[4] * ny + r[8] * nz; q[4] = r[1] * nx + r[5] * ny + r[9] * nz; q[5] = r[2] * nx + r[6] * ny + r[10] * nz; } this.warp(q); [x, y, z, nx, ny, nz] = q; e = F.at.elements;
    }
    const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14], A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz, C = e[2] * nx + e[6] * ny + e[10] * nz, l = 1 / (Math.sqrt(A * A + B * B + C * C) || 1);
    const { p, n, t, c } = b; p.room(3); n.room(3); t.room(2); c.room(4); let i = p.n; p.a[i] = X; p.a[i + 1] = Y; p.a[i + 2] = Z; n.a[i] = A * l; n.a[i + 1] = B * l; n.a[i + 2] = C * l; p.n = n.n = i + 3; i = t.n; t.a[i] = u; t.a[i + 1] = v; t.n = i + 2;
    const g = 1 - (1 - Math.min(1, P.grime ?? 0)) * (1 - Math.min(1, grime)) * (1 - (this.grime ? this.grime(X, Y, Z, B * l) : 0)); i = c.n; c.a[i] = P.c[0] * tone; c.a[i + 1] = P.c[1] * tone; c.a[i + 2] = P.c[2] * tone; c.a[i + 3] = 1 - g; c.n = i + 4; return b.count++;
  }

  box(P: Paint, x: number, y: number, z: number, w: number, h: number, d: number, o: BoxOptions = {}): void {
    // A long piece round a bend is made of short ones that share a tone.
    if (this.warp && !o.turn && Math.abs(w) > this.bend && Math.abs(this.at === this.frame!.at ? 1 : this.seen()[0]) > 0.5) { const n = Math.min(40, Math.ceil(Math.abs(w) / this.bend)), l = w / n, tone = this.toneOf(P, o.tone); for (let i = 0; i < n; i++) this.block({ ...P, vary: 0 }, x - w / 2 + (i + 0.5) * l, y, z, l, h, d, { ...o, tone, grain: o.grain ?? 0, skip: [...(o.skip ?? []), ...(i ? [LEFT] : []), ...(i < n - 1 ? [RIGHT] : [])] }); return; }
    this.block(P, x, y, z, w, h, d, o);
  }
  private block(P: Paint, x: number, y: number, z: number, w: number, h: number, d: number, o: BoxOptions): void {
    const b = this.bag(P.skin), H = [Math.abs(w) / 2, Math.abs(h) / 2, Math.abs(d) / 2], least = Math.min(...H), r0 = Math.min(least * 0.9, o.r ?? Math.min(0.006, least * 0.3)), r = r0 < this.fine ? 0 : r0, g = o.grain ?? (H[0] >= H[1] && H[0] >= H[2] ? 0 : H[1] >= H[2] ? 1 : 2), p1 = (g + 1) % 3, p2 = (g + 2) % 3, tone = this.toneOf(P, o.tone), U = this.rnd() * 7, V = this.rnd() * 7, base = b.count, m = o.turn ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.turn[0] * DEG, o.turn[1] * DEG, o.turn[2] * DEG)).elements : null, v = [0, 0, 0], n = [0, 0, 0];
    for (let k = 0; k < 24; k++) {
      const a = k >> 3, s = (k >> 2) & 1 ? -1 : 1, c = k & 3, B = (a + 1) % 3, C = (a + 2) % 3; v[a] = s * H[a]; v[B] = (c === 1 || c === 2 ? 1 : -1) * (H[B] - r); v[C] = (c >= 2 ? 1 : -1) * (H[C] - r); n[0] = n[1] = n[2] = 0; n[a] = s;
      // Round the piece the pattern runs on from side to side; on its ends it lies flat.
      let tu: number, tv: number; if (o.courses) { tu = U + (a === 0 ? v[2] : v[0]); tv = (a === 1 ? v[2] : y + v[1]); } else if (a === g) { tu = U + v[p1]; tv = V + v[p2]; } else { tu = U + v[g]; tv = V + (a === p1 ? (s > 0 ? H[p2] + v[p2] : 3 * H[p2] + 2 * H[p1] - v[p2]) : s > 0 ? 2 * H[p2] + H[p1] - v[p1] : 4 * H[p2] + 3 * H[p1] + v[p1]); }
      let [X, Y, Z] = v, [A, D, E] = n; if (m) { [X, Y, Z] = [m[0] * X + m[4] * Y + m[8] * Z, m[1] * X + m[5] * Y + m[9] * Z, m[2] * X + m[6] * Y + m[10] * Z]; [A, D, E] = [m[0] * A + m[4] * D + m[8] * E, m[1] * A + m[5] * D + m[9] * E, m[2] * A + m[6] * D + m[10] * E]; }
      this.vert(P, b, x + X, y + Y, z + Z, A, D, E, tu, tv, tone);
    }
    for (let f = 0; f < 6; f++) if (!o.skip?.includes(f)) for (const k of BOX.faces[f]) b.i.push(base + k);
    if (r > 1e-5) for (const e of BOX.edges) if (!o.skip || !e.f.some(k => o.skip!.includes(k))) for (const k of e.i) b.i.push(base + k);
  }
  /** A straight piece from one point to another, w across and h the other way; `up` says which way h goes. */
  beam(P: Paint, a: V3, c: V3, w: number, h = w, o: { r?: number; up?: V3; tone?: number; over?: number; skip?: number[] } = {}): void {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...c).sub(A), L = D.length(); if (L < 1e-6) return; const X = D.clone().divideScalar(L), Y = new THREE.Vector3(...(o.up ?? [0, 1, 0])); let Z = X.clone().cross(Y); if (Z.lengthSq() < 1e-6) Z = X.clone().cross(new THREE.Vector3(0, 0, 1)); Z.normalize(); Y.crossVectors(Z, X);
    this.within(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(A.addScaledVector(D, 0.5)), () => this.box(P, 0, 0, 0, L + 2 * (o.over ?? 0), h, w, { r: o.r, grain: 0, tone: o.tone, skip: o.skip }));
  }

  /** A flat outline (anticlockwise) cut out of a board: its face at z1, its back at z0, its rim between. Corners flatter than 40 degrees are drawn round. */
  slab(P: Paint, line: V2[], z0: number, z1: number, o: { holes?: V2[][]; back?: boolean; r?: number; tone?: number; rim?: Paint; grain?: number } = {}): void {
    const b = this.bag(P.skin), R = this.bag((o.rim ?? P).skin), tone = this.toneOf(P, o.tone), U = this.rnd() * 5, r = (o.r ?? 0) < this.fine ? 0 : Math.min(o.r ?? 0, (z1 - z0) * 0.45), side = (ring: V2[]) => {
      const n = ring.length, dir = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as V2; }); let run = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = ring[i], c = ring[j], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1e-7) continue; const soft = (k: V2, e: V2): V2 => { if (k[0] * e[0] + k[1] * e[1] < 0.76) return e; const x = k[0] + e[0], y = k[1] + e[1], q = Math.hypot(x, y) || 1; return [x / q, y / q]; }, na = soft(dir[(i + n - 1) % n], dir[i]), nc = soft(dir[j], dir[i]), T = o.rim ?? P;
        const zs = r > 0 ? [z0, z1 - r] : [z0, z1], v = zs.flatMap(z => [this.vert(T, R, a[0], a[1], z, na[0], na[1], 0, z, run, tone), this.vert(T, R, c[0], c[1], z, nc[0], nc[1], 0, z, run + l, tone)]); R.i.push(v[0], v[1], v[3], v[0], v[3], v[2]);
        if (r > 0) { const e = [this.vert(T, R, a[0] - na[0] * r, a[1] - na[1] * r, z1, 0, 0, 1, z1, run, tone), this.vert(T, R, c[0] - nc[0] * r, c[1] - nc[1] * r, z1, 0, 0, 1, z1, run + l, tone)]; R.i.push(v[2], v[3], e[1], v[2], e[1], e[0]); } run += l;
      }
    };
    const inset = (ring: V2[]): V2[] => (r <= 0 ? ring : ring.map((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length], d1 = [p[1] - a[1], a[0] - p[0]], d2 = [c[1] - p[1], p[0] - c[0]], l1 = Math.hypot(d1[0], d1[1]) || 1, l2 = Math.hypot(d2[0], d2[1]) || 1; let x = d1[0] / l1 + d2[0] / l2, y = d1[1] / l1 + d2[1] / l2; const q = Math.hypot(x, y) || 1; x /= q; y /= q; return [p[0] - x * r, p[1] - y * r]; }));
    const turn = (q: V2[], left: boolean) => { let s = 0; for (let i = 0; i < q.length; i++) { const e = q[(i + 1) % q.length]; s += q[i][0] * e[1] - e[0] * q[i][1]; } return s > 0 === left ? q : [...q].reverse(); }; line = turn(line, true); const cutouts = (o.holes ?? []).map(h => turn(h, false)), outer = inset(line), holes = cutouts.map(inset), all = [outer, ...holes].flat(), tris = THREE.ShapeUtils.triangulateShape(outer.map(p => new THREE.Vector2(...p)), holes.map(h => h.map(p => new THREE.Vector2(...p))));
    const face = (z: number, s: number) => { const base = b.count; for (const p of all) this.vert(P, b, p[0], p[1], z, 0, 0, s, (o.grain === 0 ? p[0] : p[1]) + U, (o.grain === 0 ? p[1] : p[0]) + U, tone); for (const [i, j, k] of tris) { const up = (all[j][0] - all[i][0]) * (all[k][1] - all[i][1]) - (all[j][1] - all[i][1]) * (all[k][0] - all[i][0]) > 0; if (up === s > 0) b.i.push(base + i, base + j, base + k); else b.i.push(base + i, base + k, base + j); } };
    face(z1, 1); if (o.back) face(z0, -1); side(line); for (const h of cutouts) side(h);
  }

  /** A turned piece: [radius, height] from its foot to its top, about an axis. */
  lathe(P: Paint, profile: V2[], o: LatheOptions = {}): void {
    const b = this.bag(P.skin), pts = profile.filter((p, i) => !i || Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]) > 1e-6), most = Math.max(...pts.map(p => p[0])), seg = o.seg ?? Math.max(8, Math.min(48, Math.round(10 + most * 60))), a0 = (o.from ?? 0) * DEG, a1 = (o.to ?? 360) * DEG, tone = this.toneOf(P, o.tone), cut = Math.cos((o.crease ?? 38) * DEG), U = this.rnd() * 5, axis = o.axis ? new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...o.axis).normalize())) : new THREE.Matrix4(); if (o.at) axis.setPosition(...o.at);
    const nor = pts.slice(1).map((p, i) => { const x = p[1] - pts[i][1], y = pts[i][0] - p[0], l = Math.hypot(x, y) || 1; return [x / l, y / l] as V2; }), rows: { r: number; y: number; n: V2; v: number }[][] = []; let v = 0;
    for (let i = 0; i + 1 < pts.length; i++) { const soft = (j: number): V2 => { const q = nor[j]; if (!q || q[0] * nor[i][0] + q[1] * nor[i][1] < cut) return nor[i]; const x = q[0] + nor[i][0], y = q[1] + nor[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); rows.push([{ r: pts[i][0], y: pts[i][1], n: soft(i - 1), v }, { r: pts[i + 1][0], y: pts[i + 1][1], n: soft(i + 1), v: v + l }]); v += l; }
    this.within(axis, () => { for (const row of rows) { const base = b.count; for (const q of row) for (let k = 0; k <= seg; k++) { const a = a0 + ((a1 - a0) * k) / seg, s = Math.sin(a), c = Math.cos(a), R = q.r * (o.shape ? o.shape(a, q.v / v) : 1); this.vert(P, b, R * s, q.y, R * c, q.n[0] * s, q.n[1], q.n[0] * c, U + q.v, a * most, tone); } for (let k = 0; k < seg; k++) { const p = base + k, q = p + seg + 1; if (row[0].r > 1e-6) b.i.push(p, p + 1, q + 1); if (row[1].r > 1e-6) b.i.push(p, q + 1, q); } } });
  }
  /** A moulding: its section, [out, up] from foot to top, drawn along a path with mitred corners. A path that runs anticlockwise seen from `up` has its outside on the right. */
  sweep(P: Paint, section: V2[], path: V3[], o: SweepOptions = {}): void {
    const b = this.bag(P.skin), up = new THREE.Vector3(...(o.up ?? [0, 1, 0])).normalize(), pts = path.map(p => new THREE.Vector3(...p)), n = pts.length, closed = !!o.closed, cut = Math.cos((o.crease ?? 34) * DEG), tone = this.toneOf(P, o.tone), dir = Array.from({ length: closed ? n : n - 1 }, (_, i) => pts[(i + 1) % n].clone().sub(pts[i]).normalize()), out = dir.map(d => d.clone().cross(up).normalize()), U = this.rnd() * 5;
    const nor = section.slice(1).map((p, i) => { const x = p[1] - section[i][1], y = section[i][0] - p[0], l = Math.hypot(x, y) || 1; return [x / l, y / l] as V2; }); let run = 0;
    const mitre = (i: number, side: number): THREE.Vector3 => { const a = out[(i + out.length - 1) % out.length], c = out[i % out.length]; if (!closed && (i === 0 || i === n - 1)) return out[i === 0 ? 0 : out.length - 1].clone(); const m = a.clone().add(c), l = m.length(); if (l < 0.2) return (side ? c : a).clone(); m.divideScalar(l); return m.multiplyScalar(1 / Math.max(0.3, m.dot(c))); };
    for (let k = 0; k < dir.length; k++) {
      const p = pts[k], q = pts[(k + 1) % n], m0 = mitre(k, 1), m1 = mitre(k + 1, 0), L = p.distanceTo(q), soft = (j: number): THREE.Vector3 => { const e = out[(j + out.length) % out.length]; if ((!closed && (j < 0 || j >= out.length)) || e.dot(out[k]) < 0.8) return out[k]; return e.clone().add(out[k]).normalize(); }, n0 = soft(k - 1), n1 = soft(k + 1); let v = 0;
      for (let i = 0; i + 1 < section.length; i++) {
        const [s, t] = [section[i], section[i + 1]], l = Math.hypot(t[0] - s[0], t[1] - s[1]); if (l < 1e-7) continue; const near = (j: number): V2 => { const e = nor[j]; if (!e || e[0] * nor[i][0] + e[1] * nor[i][1] < cut) return nor[i]; const x = e[0] + nor[i][0], y = e[1] + nor[i][1], w = Math.hypot(x, y) || 1; return [x / w, y / w]; }, na = near(i - 1), nb = near(i + 1);
        const put = (c: THREE.Vector3, m: THREE.Vector3, w: THREE.Vector3, e: V2, f: V2, a: number, d: number) => this.vert(P, b, c.x + m.x * e[0] + up.x * e[1], c.y + m.y * e[0] + up.y * e[1], c.z + m.z * e[0] + up.z * e[1], w.x * f[0] + up.x * f[1], w.y * f[0] + up.y * f[1], w.z * f[0] + up.z * f[1], a, d, tone);
        const A = put(p, m0, n0, s, na, U + run, v), B = put(q, m1, n1, s, na, U + run + L, v), C = put(q, m1, n1, t, nb, U + run + L, v + l), D = put(p, m0, n0, t, nb, U + run, v + l); b.i.push(A, B, C, A, C, D); v += l;
      }
      run += L;
    }
    if (!closed && o.ends !== false && section.length > 2) for (const [p, m, d, s] of [[pts[0], out[0], dir[0], -1], [pts[n - 1], out[out.length - 1], dir[dir.length - 1], 1]] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][]) { const tris = THREE.ShapeUtils.triangulateShape(section.map(e => new THREE.Vector2(...e)), []), base = b.count, w = new THREE.Vector3(); for (const e of section) { w.copy(p).addScaledVector(m, e[0]).addScaledVector(up, e[1]); this.vert(P, b, w.x, w.y, w.z, d.x * s, d.y * s, d.z * s, e[0], e[1], tone); } for (const [i, j, k] of tris) { const a = section[i], c = section[j], e = section[k], z = (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) > 0; if (z === s < 0) b.i.push(base + i, base + j, base + k); else b.i.push(base + i, base + k, base + j); } }
  }
  /** A round piece along a path: pipes, rails, branches, wires. */
  tube(P: Paint, path: V3[], r: number | number[], o: { sides?: number; steps?: number; closed?: boolean; tone?: number; flat?: number } = {}): void {
    const b = this.bag(P.skin), raw = path.map(p => new THREE.Vector3(...p)); if (raw.length < 2) return; const curve = raw.length > 2 ? new THREE.CatmullRomCurve3(raw, !!o.closed, 'centripetal') : null, n = o.steps ?? (raw.length > 2 ? (raw.length - (o.closed ? 0 : 1)) * 5 : 1), pts = curve ? curve.getPoints(n) : raw, S = o.sides ?? 8, tone = this.toneOf(P, o.tone), rs = Array.isArray(r) ? r : [r], at = (t: number) => { const f = t * (rs.length - 1), i = Math.min(rs.length - 1, Math.floor(f)), j = Math.min(rs.length - 1, i + 1); return rs[i] + (rs[j] - rs[i]) * (f - i); }, T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), base = b.count, U = this.rnd() * 5; let run = 0; const m = pts.length;
    for (let i = 0; i < m; i++) {
      T.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); if (o.closed && (i === 0 || i === m - 1)) T.copy(pts[1]).sub(pts[m - 2]); T.normalize(); if (!i) { A.set(0, 1, 0); if (Math.abs(T.y) > 0.9) A.set(1, 0, 0); } A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A); const R = at(i / (m - 1)); if (i) run += pts[i].distanceTo(pts[i - 1]);
      for (let k = 0; k <= S; k++) { const a = (2 * Math.PI * k) / S, c = Math.cos(a), s = Math.sin(a) * (o.flat ?? 1), x = A.x * c + B.x * s, y = A.y * c + B.y * s, z = A.z * c + B.z * s; this.vert(P, b, pts[i].x + x * R, pts[i].y + y * R, pts[i].z + z * R, x, y, z, U + run, a * R, tone); }
    }
    for (let i = 0; i + 1 < m; i++) for (let k = 0; k < S; k++) { const p = base + i * (S + 1) + k, q = p + S + 1; b.i.push(p, p + 1, q + 1, p, q + 1, q); }
    if (!o.closed) for (const [i, s] of [[0, -1], [m - 1, 1]]) { const R = at(i / (m - 1)); if (R < 0.0008) continue; T.copy(pts[Math.min(m - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); const c = this.vert(P, b, pts[i].x, pts[i].y, pts[i].z, T.x * s, T.y * s, T.z * s, 0, 0, tone); for (let k = 0; k < S; k++) { const p = base + i * (S + 1) + k; if (s > 0) b.i.push(c, p, p + 1); else b.i.push(c, p + 1, p); } }
  }
  /** A surface through nu + 1 by nv + 1 places; it faces the way u turns into v. Its pattern is laid out in metres unless `uv` says otherwise. */
  grid(P: Paint, nu: number, nv: number, f: (u: number, v: number) => V3, o: { closed?: boolean; uv?: (u: number, v: number) => V2; tone?: (u: number, v: number) => number; grime?: (u: number, v: number) => number; both?: boolean; color?: (u: number, v: number) => RGB } = {}): void {
    const b = this.bag(P.skin), W = nu + 1, X: V3[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) X.push(f(i / nu, j / nv)); const get = (i: number, j: number): V3 => X[Math.max(0, Math.min(nv, j)) * W + (o.closed ? (i < 0 ? nu + i : i > nu ? i - nu : i) : Math.max(0, Math.min(nu, i)))], base = b.count, t0 = this.toneOf(P), lens: number[] = [];
    for (let i = 0, l = 0; i <= nu; i++) { if (i) { const a = get(i, nv >> 1), c = get(i - 1, nv >> 1); l += Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]); } lens.push(l); }
    const cols = Array.from({ length: W }, () => 0), nor: V3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = get(i + 1, j), c = get(i - 1, j), d = get(i, j + 1), e = get(i, j - 1), ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
      if (l < 1e-12) { const k = nor[(j - 1) * W + i] ?? nor[j * W + i - 1] ?? [0, 1, 0]; [nx, ny, nz] = k; } else { nx /= l; ny /= l; nz /= l; } nor.push([nx, ny, nz]); const p = X[j * W + i]; if (j) { const q = X[(j - 1) * W + i]; cols[i] += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
      const u = i / nu, v = j / nv, [s, t] = o.uv ? o.uv(u, v) : [lens[i], cols[i]], was = P.c; if (o.color) P = { ...P, c: o.color(u, v) }; this.vert(P, b, p[0], p[1], p[2], nx, ny, nz, s, t, t0 * (o.tone ? o.tone(u, v) : 1), o.grime ? o.grime(u, v) : 0); if (o.color) P = { ...P, c: was };
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * W + i, q = p + W; b.i.push(p, p + 1, q + 1, p, q + 1, q); }
    // A cloth is seen from behind too: the same again, turned over, a hair behind it.
    if (o.both) { const n = b.count - base; for (let k = 0; k < n; k++) { const i = base + k, p = b.p.a, m = b.n.a, e = 0.0008; b.p.room(3); b.n.room(3); b.t.room(2); b.c.room(4); for (let a = 0; a < 3; a++) { b.p.a[b.p.n + a] = p[3 * i + a] - m[3 * i + a] * e; b.n.a[b.n.n + a] = -m[3 * i + a]; } b.p.n += 3; b.n.n += 3; for (let a = 0; a < 2; a++) b.t.a[b.t.n++] = b.t.a[2 * i + a]; for (let a = 0; a < 4; a++) b.c.a[b.c.n++] = b.c.a[4 * i + a] * (a < 3 ? 0.9 : 1); b.count++; } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + n + j * W + i, q = p + W; b.i.push(p, q + 1, p + 1, p, q, q + 1); } }
  }
  /** Something soft and stuffed, w by h by d: `round` is how much of its half thickness its edges turn over, `puff` how far its sides swell, `press` a push along the surface's own direction for each place (-1 to 1 each way). */
  pad(P: Paint, x: number, y: number, z: number, w: number, h: number, d: number, o: { round?: number; puff?: number | V3; n?: V3; turn?: V3; press?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number; grime?: (x: number, y: number, z: number) => number; skip?: number[] } = {}): void {
    const b = this.bag(P.skin), H = [w / 2, h / 2, d / 2], least = Math.min(...H), R = least * Math.max(0.02, Math.min(1, o.round ?? 0.6)), puff = typeof o.puff === 'number' || o.puff === undefined ? [o.puff ?? 0, o.puff ?? 0, o.puff ?? 0] : o.puff, N = o.n ?? (H.map(v => Math.max(4, Math.min(22, Math.round(6 + (v / least) * 5)))) as V3), tone = this.toneOf(P), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...((o.turn ?? [0, 0, 0]).map(v => v * DEG) as V3))), U = this.rnd() * 3;
    this.within(new THREE.Matrix4().makeTranslation(x, y, z).multiply(m), () => {
      for (const a of AXES) for (const s of SIGNS) {
        if (o.skip?.includes(2 * a + (s < 0 ? 1 : 0))) continue; const B = (a + 1) % 3, C = (a + 2) % 3, nb = N[B], nc = N[C], pts: V3[] = [], W = nb + 1;
        // Rows crowd towards the edges, where it turns over.
        const ease = (t: number) => { const e = 2 * t - 1; return Math.sign(e) * (1 - (1 - Math.abs(e)) ** 1.5); };
        for (let j = -1; j <= nc + 1; j++) for (let i = -1; i <= nb + 1; i++) {
          const v = [0, 0, 0], over = (k: number, n: number) => (k < 0 ? -1 - (ease(1 / n) + 1) : k > n ? 1 + (ease(1 / n) + 1) : ease(k / n)); let eb = over(i, nb), ec = over(j, nc), ea = 1; if (eb < -1 || eb > 1) { ea = Math.max(-1, 1 - (Math.abs(eb) - 1) * (H[B] / H[a])); eb = Math.sign(eb); } if (ec < -1 || ec > 1) { ea = Math.min(ea, Math.max(-1, 1 - (Math.abs(ec) - 1) * (H[C] / H[a]))); ec = Math.sign(ec); } v[a] = s * ea * H[a]; v[B] = eb * H[B]; v[C] = ec * H[C];
          // To the rounded block: the nearest place of the inner block, and out from it by the radius.
          const q = v.map((k, e) => Math.max(-(H[e] - R), Math.min(H[e] - R, k))), e0 = v.map((k, e) => k - q[e]), l = Math.hypot(...e0) || 1, n = e0.map(k => k / l), p = q.map((k, e) => k + n[e] * R), f = p.map((k, e) => k / H[e]);
          for (const e of AXES) { const o1 = (e + 1) % 3, o2 = (e + 2) % 3; p[e] += n[e] * puff[e] * Math.max(0, 1 - f[o1] ** 2) * Math.max(0, 1 - f[o2] ** 2); } if (o.press) { const g = o.press(f[0], f[1], f[2], n[0], n[1], n[2]); for (const e of AXES) p[e] += n[e] * g; } pts.push(p as V3);
        }
        const V = W + 2, g = (i: number, j: number) => pts[(j + 1) * V + i + 1], base = b.count; for (let j = 0; j <= nc; j++) for (let i = 0; i <= nb; i++) { const p = g(i, j), r = g(i + 1, j), l = g(i - 1, j), t = g(i, j + 1), e = g(i, j - 1), ux = r[0] - l[0], uy = r[1] - l[1], uz = r[2] - l[2], vx = t[0] - e[0], vy = t[1] - e[1], vz = t[2] - e[2], k = s; this.vert(P, b, p[0], p[1], p[2], (uy * vz - uz * vy) * k, (uz * vx - ux * vz) * k, (ux * vy - uy * vx) * k, U + p[B] + (a === 1 ? 0 : p[a] * 0.5), U + p[C] + p[a] * 0.5, tone, o.grime ? o.grime(p[0] / H[0], p[1] / H[1], p[2] / H[2]) : 0); }
        for (let j = 0; j < nc; j++) for (let i = 0; i < nb; i++) { const p = base + j * W + i, q = p + W; if (s > 0) b.i.push(p, p + 1, q + 1, p, q + 1, q); else b.i.push(p, q + 1, p + 1, p, q, q + 1); }
      }
    });
  }
  /** A flat blade from a to its tip, w wide at its widest, bent over by `bend`: leaves, petals, grass. Seen from both sides by its skin. */
  blade(P: Paint, a: V3, tip: V3, w: number, o: { bend?: V3; side?: V3; tone?: number; full?: number } = {}): void {
    const b = this.bag(P.skin), A = new THREE.Vector3(...a), D = new THREE.Vector3(...tip).sub(A), S = o.side ? new THREE.Vector3(...o.side) : new THREE.Vector3(-D.z, 0.001, D.x); if (S.lengthSq() < 1e-12) S.set(1, 0, 0); S.normalize().multiplyScalar(w / 2); const N = S.clone().cross(D).normalize(); if (N.y < 0) N.negate(); const tone = this.toneOf(P, o.tone), m = o.full ?? 0.45, k = o.bend ?? [0, 0, 0], M = A.clone().addScaledVector(D, m).add(new THREE.Vector3(...k)), v = [A, M.clone().sub(S), M.clone().add(S), A.clone().add(D)].map((p, i) => this.vert(P, b, p.x, p.y, p.z, N.x + (i === 1 ? -S.x * 6 : i === 2 ? S.x * 6 : 0), N.y, N.z + (i === 1 ? -S.z * 6 : i === 2 ? S.z * 6 : 0), i === 1 ? 0 : i === 2 ? 1 : 0.5, i === 0 ? 0 : i === 3 ? 1 : 0.5, tone * (i ? 1 : 0.72)));
    b.i.push(v[0], v[2], v[1], v[1], v[2], v[3]);
  }
  /** Four corners in order (anticlockwise from outside), with their places in the pattern. */
  quad(P: Paint, a: V3, c: V3, d: V3, e: V3, uv: V2[] = [[0, 0], [1, 0], [1, 1], [0, 1]], o: { n?: V3; tone?: number | number[]; grime?: number[] } = {}): void {
    const b = this.bag(P.skin), ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]; let n = o.n ?? [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; if (!o.n && Math.hypot(...n) < 1e-12) { const x = d[0] - a[0], y = d[1] - a[1], z = d[2] - a[2]; n = [uy * z - uz * y, uz * x - ux * z, ux * y - uy * x]; } const t = typeof o.tone === 'number' || o.tone === undefined ? this.toneOf(P, o.tone) : 1, i = [a, c, d, e].map((p, k) => this.vert(P, b, p[0], p[1], p[2], n[0], n[1], n[2], uv[k][0], uv[k][1], Array.isArray(o.tone) ? o.tone[k] : t, o.grime?.[k] ?? 0)); b.i.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  tri(P: Paint, a: V3, c: V3, d: V3, uv: V2[] = [[0, 0], [1, 0], [0.5, 1]], tone = 1): void { const b = this.bag(P.skin), n: V3 = [(c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]), (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]), (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0])], i = [a, c, d].map((p, k) => this.vert(P, b, p[0], p[1], p[2], n[0], n[1], n[2], uv[k][0], uv[k][1], tone)); b.i.push(...i); }

  /** What was only set down on a piece and gives way to what a program puts in its place: the room it takes, and which corners are its. */
  readonly loose: { min: V3; max: V3; of: { skin: string; from: number; to: number }[] }[] = [];
  set(make: () => void): void { const was = new Map([...this.bags].map(([k, q]) => [k, q.count])); make(); const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity], of: { skin: string; from: number; to: number }[] = []; for (const [skin, q] of this.bags) { const from = was.get(skin) ?? 0; if (q.count === from) continue; of.push({ skin, from, to: q.count }); for (let i = from * 3; i < q.count * 3; i++) { const v = q.p.a[i], k = i % 3; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; } } if (of.length) this.loose.push({ min, max, of }); }
  /** Feet are cut level with the floor: the end of a leg that stands askew reaches a few millimetres below it, and would stand in the boards. */
  /** All that was made so far is turned, and let down until it lies: on its back, on its side, on its face or upside down, resting on what it touches the ground with. Gives its size as it lies, and how it was brought there. */
  tip(how: 'back' | 'side' | 'face' | 'top'): { size: V3; M: THREE.Matrix4 } {
    const all = new THREE.Matrix4(), v = new THREE.Vector3(), turn = (M: THREE.Matrix4): void => { all.premultiply(M); const N = new THREE.Matrix3().getNormalMatrix(M); for (const q of this.bags.values()) for (let i = 0; i < q.count * 3; i += 3) { v.set(q.p.a[i], q.p.a[i + 1], q.p.a[i + 2]).applyMatrix4(M); q.p.a[i] = v.x; q.p.a[i + 1] = v.y; q.p.a[i + 2] = v.z; v.set(q.n.a[i], q.n.a[i + 1], q.n.a[i + 2]).applyMatrix3(N).normalize(); q.n.a[i] = v.x; q.n.a[i + 1] = v.y; q.n.a[i + 2] = v.z; } };
    turn(how === 'side' ? new THREE.Matrix4().makeRotationZ(-Math.PI / 2) : how === 'top' ? new THREE.Matrix4().makeRotationX(Math.PI) : new THREE.Matrix4().makeRotationX(how === 'face' ? Math.PI / 2 : -Math.PI / 2));
    // What it rests on, seen from the side and then from the front: the two places of its underside between which its middle lies.
    for (const k of [2, 0]) { const pts: V2[] = []; let mid = 0; for (const q of this.bags.values()) for (let i = 0; i < q.count * 3; i += 3) { pts.push([q.p.a[i + k], q.p.a[i + 1]]); mid += q.p.a[i + k]; } if (pts.length < 3) break; mid /= pts.length; pts.sort((a, c) => a[0] - c[0] || a[1] - c[1]); const low: V2[] = []; for (const p of pts) { while (low.length > 1) { const [a, c] = [low[low.length - 2], low[low.length - 1]]; if ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) <= 0) low.pop(); else break; } low.push(p); } const j = low.findIndex((p, i) => i > 0 && p[0] >= mid), a = low[Math.max(0, j - 1)], c = low[Math.max(1, j)]; if (!a || !c || c[0] - a[0] < 1e-6) continue; const s = Math.atan2(c[1] - a[1], c[0] - a[0]); if (Math.abs(s) < 1.1) turn(k === 2 ? new THREE.Matrix4().makeRotationX(s) : new THREE.Matrix4().makeRotationZ(-s)); }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const q of this.bags.values()) for (let i = 0; i < q.count * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], q.p.a[i]); hi[i % 3] = Math.max(hi[i % 3], q.p.a[i]); } turn(new THREE.Matrix4().makeTranslation(-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2)); return { size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], M: all };
  }
  level(): void { for (const q of this.bags.values()) for (let i = 1; i < q.count * 3; i += 3) if (q.p.a[i] < 0 && q.p.a[i] > -0.03) q.p.a[i] = 0; }
  /** From where to where it reaches: three least and three greatest. */
  extent(): [number, number, number, number, number, number] { const e: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]; for (const q of this.bags.values()) for (let i = 0; i < q.count * 3; i++) { const v = q.p.a[i], k = i % 3; if (v < e[k]) e[k] = v; if (v > e[k + 3]) e[k + 3] = v; } return e; }
  get triangles(): number { let n = 0; for (const b of this.bags.values()) n += b.i.length / 3; return n; }
  /** What was made, one geometry for each skin. */
  done(): { skin: string; geometry: THREE.BufferGeometry }[] {
    return [...this.bags].filter(([, b]) => b.i.length).map(([skin, b]) => { const g = new THREE.BufferGeometry(); for (const [k, r, w] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.t, 2], ['color', b.c, 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(r.a.slice(0, b.count * w), w)); g.setIndex(new THREE.BufferAttribute(b.count > 65535 ? Uint32Array.from(b.i) : Uint16Array.from(b.i), 1)); return { skin, geometry: g }; });
  }
}
