// The plan of a room: what stands where, so that a thing put down finds its place as it would by hand. A lamp given a spot over a table
// stands on the table; a shelf asked for in front of the window goes beside it; a chair drawn up to a desk looks at the desk; nothing
// stands half in a wall or in something else. What was moved, and why, is said.
import { AUTO } from './habit.ts';
import * as THREE from 'three';
import type { V3 } from './bench.ts';
import { spot, held, named, type Say } from './words.ts';
import { mended, nearest } from '../mend.ts';
import type { Made } from './furniture.ts';
import type { RoomMade } from './room.ts';

/** The ground a thing takes up, and from what height to what height. */
export interface Foot { name: string; kind: string; x: number; z: number; hw: number; hd: number; /** Radians. */ yaw: number; y0: number; y1: number; /** A seat does not go under it. */ closed?: boolean; /** What it is called and what kind it was said to be. */ as?: string }
interface Top { M: THREE.Matrix4; top: NonNullable<Made['top']>; /** Something to lie on: only what is asked for is put there. */ bed?: boolean }
/** What is to be put down: `wall` things hang on one, `flat` things are walked on, `hung` ones come down from the ceiling, `small` ones stand on tables and shelves. */
export interface Piece { kind: string; name: string; where: string; size: V3; given: Say; wall?: boolean; flat?: boolean; hung?: boolean; small?: boolean; /** It stands exactly where it was put: whoever put it there has seen to the rest. */ put?: boolean; /** The height a wall thing hangs at when none is given. */ high?: number; /** How far its back leans out behind its seat. */ rake?: number; /** How far it hangs down below its own height. */ below?: number }
export interface Stood { at: V3; facing: number; on: string | null; wall: string | null }

const WALLS = ['back', 'left', 'right', 'front'] as const; type Wall = (typeof WALLS)[number];
const WALLS_LIKE: Record<string, Wall> = { north: 'back', west: 'left', east: 'right', south: 'front', behind: 'back', rear: 'back', far: 'back', wall: 'back', true: 'back' }, TOPS_LIKE: Record<string, string> = { windowsill: 'sill', window: 'sill', 'window-sill': 'sill', mantelpiece: 'mantel', fireplace: 'mantel', hearth: 'mantel', niche: 'alcove', recess: 'alcove', tokonoma: 'alcove' }, UP = /^(gallery|mezzanine|balcony|upstairs|loft)$/i;
const FACING: Record<Wall, number> = { back: 0, front: 180, left: 90, right: -90 }, DEG = Math.PI / 180;
const corners = (f: Foot): [number, number][] => { const c = Math.cos(f.yaw), s = Math.sin(f.yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [f.x + a * f.hw * c + b * f.hd * s, f.z - a * f.hw * s + b * f.hd * c]); };
/** How far, and which way, to push the first out of the second; null when they do not meet. */
function push(a: Foot, b: Foot): [number, number] | null {
  if (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < 0.02) return null; const A = corners(a), B = corners(b); let least = Infinity, way: [number, number] = [0, 0];
  for (const f of [a, b]) for (const q of [0, Math.PI / 2]) { const x = Math.cos(f.yaw + q), z = -Math.sin(f.yaw + q), pa = A.map(p => p[0] * x + p[1] * z), pb = B.map(p => p[0] * x + p[1] * z), l = Math.max(...pb) - Math.min(...pa), r = Math.max(...pa) - Math.min(...pb); if (l <= 0 || r <= 0) return null; const d = Math.min(l, r); if (d < least) { least = d; way = l < r ? [x * d, z * d] : [-x * d, -z * d]; } }
  return least > 0.004 ? way : null;
}
/** Said to go elsewhere than where its place is. */
const placedOff = (g: Say): boolean => g.against !== undefined || g.wall !== undefined;
const turned = (a: number): number => ((a % 360) + 540) % 360 - 180;

export class Plan {
  readonly feet: Foot[] = [];
  readonly tops = new Map<string, Top>();
  /** What stands on each of them, in its own measure. */
  private readonly standing = new Map<string, { x: number; z: number; w: number; d: number }[]>();
  room: RoomMade | null = null;
  /** From where the room is looked at. */
  eye: THREE.PerspectiveCamera | null = null;

  /** The thing meant by a name: itself, another word for it, or the nearest there is. */
  meant(name: unknown): string | null { const q = String(name && typeof name === 'object' && 'name' in name ? (name as { name: unknown }).name : name).trim(); return this.tops.has(q) ? q : TOPS_LIKE[q] && this.tops.has(TOPS_LIKE[q]) ? TOPS_LIKE[q] : nearest(q, [...this.tops.keys()]); }
  /** What has its top under a place, the one nearest to a height that was given. */
  private under(x: number, z: number, y: number | null, reach = 0.03): string | null {
    let best: string | null = null, least = Infinity; for (const [k, t] of this.tops) { if (t.bed) continue; const p = new THREE.Vector3(x, 0, z).applyMatrix4(t.M.clone().invert()), Y = t.M.elements[13] + t.top.y, dz = p.z - (t.top.z ?? 0), out = Math.max(Math.abs(p.x) - t.top.w / 2, Math.abs(dz) - t.top.d / 2); if (out > (k.startsWith('alcove') && p.z > 0 ? 0.6 : reach)) continue; const d = (y === null ? 3 - Y : Math.abs(Y - y)) + Math.max(0, out); if (y !== null && Math.abs(Y - y) > 0.45) continue; if (d < least) { least = d; best = k; } } return best;
  }
  /** A place on a top: where it was asked for, else its free corner; never over the edge. */
  private onTop(p: Piece, name: string, at: V3, asked: boolean, along: number | null): number {
    const { M, top: t } = this.tops.get(name)!, [W, , D] = p.size, small = t.w < 0.75, q = new THREE.Vector3(at[0], 0, at[2]).applyMatrix4(M.clone().invert()), lx = Math.max(0, t.w / 2 - W * 0.42), lz = Math.max(0, t.d / 2 - D * 0.42), x0 = asked ? q.x : along !== null ? along * lx : small ? -t.w * 0.06 : -t.w * 0.3, z = Math.max(-lz, Math.min(lz, asked ? q.z - (t.z ?? 0) : small ? 0 : -t.d * 0.18)), there = this.standing.get(name) ?? this.standing.set(name, []).get(name)!, hit = (x: number) => there.some(e => Math.abs(e.x - x) < (e.w + W) * 0.5 && Math.abs(e.z - z) < (e.d + D) * 0.5); let x = Math.max(-lx, Math.min(lx, x0));
    // Beside what stands there already, where there is room for both.
    if (hit(x)) for (let k = 1; k < 120; k++) { const c = [x + k * 0.02, x - k * 0.02].find(v => Math.abs(v) <= lx + 1e-6 && !hit(v)); if (c !== undefined) { x = c; break; } } there.push({ x, z, w: W, d: D }); const r = new THREE.Vector3(x, t.y, (t.z ?? 0) + z).applyMatrix4(M); at[0] = r.x; at[1] = r.y; at[2] = r.z; return (Math.atan2(M.elements[8], M.elements[10]) * 180) / Math.PI;
  }
  /** How much of the picture a thing covers from where the room is looked at. */
  hides(f: Foot): number {
    const c = this.eye; if (!c) return 0; c.updateMatrixWorld(true); const inv = c.matrixWorld.clone().invert(), t = Math.tan((c.fov * DEG) / 2), v = new THREE.Vector3(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, near = Infinity; for (const [x, z] of corners(f)) for (const y of [f.y0, f.y1]) { v.set(x, y, z).applyMatrix4(inv); near = Math.min(near, -v.z); const d = Math.max(0.12, -v.z), X = v.x / (d * t * 1.45), Y = v.y / (d * t); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    const cut = (a: number) => Math.max(-1, Math.min(1, a)); return near < -1.5 ? 0 : ((cut(x1) - cut(x0)) * (cut(y1) - cut(y0))) / 4;
  }
  /** A room has no wall on the viewer's side. What is tall and stands there with its back to them, or right before the lens, was meant for the far end by somebody who took +z for farther away. */
  private foremost(p: Piece, at: V3, facing: number, said: boolean): boolean {
    const R = this.room!, [W, H, D] = p.size, seat = p.kind === 'seat'; if (/^(rug|stairs|human|body|lamp|bed|bank)$/.test(p.kind) || (H < 0.86 && !seat) || at[2] < R.d * 0.08) return false;
    const back = Math.abs(turned(facing - 180)) < 60, side = Math.min(at[0] + R.w / 2, R.w / 2 - at[0]) < Math.max(W, D) / 2 + 0.5, out = Math.abs(turned(facing)) < 50 && at[2] + D / 2 > R.d / 2 - 0.75 && (said || !side), hides = this.hides(this.foot(p, [at[0], 0, at[2]], facing)); return seat ? back && hides > 0.2 : (at[2] > R.d / 6 && (back || out)) || hides > 0.2;
  }
  /** Whether two things stand clear of each other. */
  apart(a: Foot, b: Foot): boolean { return !push(a, b); }
  /** Whether something could stand there: inside the walls, out of everything but what it is drawn up to. */
  free(f: Foot, but?: string): boolean {
    const R = this.room; if (R) { const c = corners(f), H = f.y1 - f.y0, e = R.foot - 0.004, x0 = Math.min(...c.map(q => q[0])), x1 = Math.max(...c.map(q => q[0])), z0 = Math.min(...c.map(q => q[1])), z1 = Math.max(...c.map(q => q[1])); const F = this.fire(); if (F && f.kind !== 'litter' && push(f, F)) return false; if (x0 < -R.w / 2 + e + this.before('left', -z1, -z0, H) || x1 > R.w / 2 - e - this.before('right', z0, z1, H) || z0 < -R.d / 2 + e + this.before('back', x0, x1, H) || z1 > R.d / 2) return false; } return !this.feet.some(q => q.name !== but && push(f, q));
  }
  /** The top somebody means who gives a small thing a place in the air: the one of about that height that is nearest. */
  atHeight(x: number, z: number, y: number): string | null { let best: string | null = null, least = 2.8; for (const [k, t] of this.tops) { if (t.bed) continue; const Y = t.M.elements[13] + t.top.y; if (Math.abs(Y - y) > (k.startsWith('sill') ? 0.65 : 0.32)) continue; const p = new THREE.Vector3(x, 0, z).applyMatrix4(t.M.clone().invert()), d = Math.hypot(Math.max(0, Math.abs(p.x) - t.top.w / 2), Math.max(0, Math.abs(p.z - (t.top.z ?? 0)) - t.top.d / 2)) + (k.startsWith('sill') ? 0.8 : 2) * Math.abs(Y - y); if (d < least) { least = d; best = k; } } return best; }
  /** The free stretch of a wall nearest to a place on it that is long enough, or else the longest: its middle and its length. */
  stretch(wall: 'back' | 'left' | 'right', want: number, W: number, D: number, H: number): { s: number; w: number } | null {
    const R = this.room; if (!R) return null; const flat = wall === 'back', run = flat ? R.w : R.d, sign = wall === 'left' ? -1 : 1, step = 0.05, half = run / 2 - (flat ? R.foot + 0.01 : 0.04), runs: [number, number][] = []; let from: number | null = null; for (let s = -half; s <= half + step; s += step) { const c = sign * s, gap = R.foot + 0.06, f: Foot = { name: '', kind: 'shelf', x: flat ? s : (wall === 'left' ? -1 : 1) * (R.w / 2 - gap - D / 2), z: flat ? -R.d / 2 + gap + D / 2 : s, hw: flat ? step / 2 : D / 2, hd: flat ? D / 2 : step / 2, yaw: 0, y0: 0, y1: H }, ok = s <= half && !R.taken[wall].some(q => c > q.a && c < q.b && H > q.y0 + (q.what === 'window' || q.what === 'curtain' ? 0.3 : 0.03)) && !this.feet.some(q => push(f, q)); if (ok) from ??= s; else if (from !== null) { runs.push([from, s - step]); from = null; } }
    const long = runs.filter(r => r[1] - r[0] > 0.3), fits = long.filter(r => r[1] - r[0] >= W), off = (r: [number, number]) => Math.abs(Math.max(r[0] + W / 2, Math.min(r[1] - W / 2, want)) - want), best = fits.length ? fits.sort((a, b) => off(a) - off(b))[0] : long.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0]; if (!best) return null; const w = Math.min(W, best[1] - best[0]); return { s: Math.max(best[0] + w / 2, Math.min(best[1] - w / 2, want)), w };
  }
  /** The stretches of a wall with nothing on them, before them or in them from one height to another: from where to where, along x for the back wall and along z for the others. */
  bare(wall: 'back' | 'left' | 'right', y0: number, y1: number): [number, number][] {
    const R = this.room; if (!R) return []; const flat = wall === 'back', half = (flat ? R.w : R.d) / 2 - 0.1, sign = wall === 'left' ? -1 : 1, step = 0.05, out: [number, number][] = []; let from: number | null = null; for (let s = -half; s <= half + step; s += step) { const c = sign * s, f: Foot = { name: '', kind: 'wall', x: flat ? s : (wall === 'left' ? -1 : 1) * (R.w / 2 - 0.3), z: flat ? -R.d / 2 + 0.3 : s, hw: flat ? step / 2 : 0.26, hd: flat ? 0.26 : step / 2, yaw: 0, y0, y1 }, ok = s <= half && !R.taken[wall].some(q => c > q.a - 0.03 && c < q.b + 0.03 && y1 > q.y0 && y0 < q.y1) && !this.feet.some(q => push(f, q)); if (ok) from ??= s; else if (from !== null) { out.push([from, s - step]); from = null; } } return out;
  }
  /** The breast of the fire, which stands out from its wall: nothing stands in it. */
  private fire(): Foot | null { const q = this.room?.breast; return q ? { name: 'the fireplace', kind: 'fire', x: q.x, z: q.z, hw: q.hw, hd: q.hd, yaw: 0, y0: 0, y1: 9 } : null; }
  /** Pieces that stand elsewhere than they were said to, with their foot as it was said. Whoever put a radio on a sideboard by the sideboard's own numbers meant the
   * sideboard, and chairs that were set round a table are that table's: they go where it went. */
  private readonly went: { name: string; kind: string; hw: number; hd: number; from: THREE.Matrix4; to: THREE.Matrix4; turn: number }[] = [];
  moved(p: Piece, was: V3, said: number, at: V3, facing: number): void { if (Math.hypot(at[0] - was[0], at[2] - was[2]) < 0.1 && Math.abs(turned(facing - said)) < 20) return; const M = (q: V3, a: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(a * DEG).setPosition(q[0], 0, q[2]); this.went.push({ name: p.name, kind: p.kind, hw: p.size[0] / 2, hd: p.size[2] / 2, from: M(was, said), to: M(at, facing), turn: turned(facing - said) }); }
  /** Everything goes by so much, but what a wall holds: so does what is known of what was moved before. */
  goBy(T: THREE.Matrix4, stays: (name: string) => boolean): void { for (const q of this.went) if (!stays(q.name)) { q.from.premultiply(T); q.to.premultiply(T); } }
  follow(name: string, kind: string, at: V3): { at: V3; turn: number; by: string } | null {
    for (let i = this.went.length - 1; i >= 0; i--) { const q = this.went[i], near = kind === 'seat' && q.kind === 'table' ? 0.62 : 0.03; if (q.name === name) continue; const p = new THREE.Vector3(at[0], 0, at[2]).applyMatrix4(q.from.clone().invert()); if (Math.abs(p.x) > q.hw + near || Math.abs(p.z) > q.hd + near) continue; p.applyMatrix4(q.to); return { at: [p.x, at[1], p.z], turn: q.turn, by: q.name }; } return null;
  }
  foot(p: Piece, at: V3, facing: number): Foot { const k = (p.rake ?? 0) / 2; return { name: p.name, kind: p.kind, x: at[0] - Math.sin(facing * DEG) * k, z: at[2] - Math.cos(facing * DEG) * k, hw: p.size[0] / 2, hd: p.size[2] / 2 + k, yaw: facing * DEG, y0: at[1], y1: at[1] + p.size[1] }; }
  /** What one thing is pushed out of. A chair at a table counts from its back, for its seat goes under. */
  private meets(f: Foot): { by: string; way: [number, number] } | null {
    const back = (p: Foot): Foot => { const k = 0.34, off = p.hd * (1 - k); return { ...p, x: p.x - Math.sin(p.yaw) * off, z: p.z - Math.cos(p.yaw) * off, hd: p.hd * k }; }; for (const q of this.feet) { const way = push(f.kind === 'seat' && q.kind === 'table' && !q.closed && q.y1 > 0.52 /* nothing goes under a low one */ ? back(f) : f, q.kind === 'seat' && f.kind === 'table' && f.y1 > 0.52 ? back(q) : q); if (way) return { by: q.name, way }; } return null;
  }

  place(p: Piece): Stood {
    const g = p.given, w = p.where, R = this.room, [W, H] = p.size, { at, high } = spot(`${w} at`, g.at ?? g.position), placed = g.at !== undefined || g.position !== undefined, turn = g.facing ?? g.yaw ?? g.rotation, along = held(`${w} along`, g.along, -1, 1, 0), wallAsked = g.against ?? g.wall, stood: Stood = { at, facing: 0, on: null, wall: null };
    // Which way it looks: degrees, a place, or something that is there already.
    const word = typeof turn === 'string' && !Number.isFinite(Number(turn)), to = Array.isArray(turn) ? turn.map(Number) : word ? (() => { const f = this.feet.find(q => q.name === turn) ?? this.feet.find(q => q.name === nearest(String(turn), this.feet.map(e => e.name))); if (!f) mended(`${w}: there is no "${String(turn).slice(0, 30)}" to face (${this.feet.map(q => q.name).join(', ') || 'nothing was made before it'})`); return f ? [f.x, f.z] : null; })() : null; let facing = to && Number.isFinite(to[0]) ? (Math.atan2(to[0] - at[0], to[to.length - 1] - at[2]) * 180) / Math.PI : held(`${w} facing`, word || Array.isArray(turn) ? undefined : turn, -720, 720, 0);
    // Upstairs, on the gallery; or on the back of an alcove.
    if (R?.gallery && typeof g.on === 'string' && UP.test(g.on)) { const G = R.gallery, y = G.y + 0.02, wall = wallAsked !== undefined && wallAsked !== false ? named(`${w} against`, wallAsked, WALLS, G.sides[0], WALLS_LIKE) : null, side = wall && (G.sides as string[]).includes(wall) ? wall : G.sides[0]; if (wall || !placed) { at[1] = y; this.against(p, side, at, placed && g.along === undefined ? (side === 'back' ? at[0] : at[2]) : null, along, true); stood.wall = side; stood.facing = FACING[side]; } else { at[1] = y; stood.facing = facing; } stood.on = null; return stood; }
    let inAlcove: string | null = R?.alcoves.length && (g.on !== undefined || /^(alcove|niche|recess|tokonoma)/i.test(String(wallAsked))) ? this.meant(g.on ?? wallAsked) : null; if (p.wall && R && g.on === undefined && !placedOff(g) && placed) for (const [i, a] of R.alcoves.entries()) { const q = new THREE.Vector3(at[0], 0, at[2]).applyMatrix4(a.M.clone().invert()); if (Math.abs(q.x) < a.w / 2 + 0.1 && q.z > -a.d && q.z < a.d / 2 + 0.6 && W < a.w && H < a.h) inAlcove = i ? `alcove${i + 1}` : 'alcove'; }
    if (p.wall && R && inAlcove?.startsWith('alcove')) { const k = inAlcove, a = R.alcoves[Number(k.slice(6) || 1) - 1] ?? R.alcoves[0], q = new THREE.Vector3(along * Math.max(0, a.w / 2 - W / 2), held(`${w} y`, typeof g.y === 'number' ? g.y - a.M.elements[13] : undefined, H / 2, Math.max(H / 2, a.h - H / 2), Math.max(H / 2 + 0.02, Math.min(a.h - H / 2 - 0.08, a.h * 0.58))), -a.d / 2 + 0.002).applyMatrix4(a.M); stood.at = [q.x, q.y, q.z]; stood.facing = (Math.atan2(a.M.elements[8], a.M.elements[10]) * 180) / Math.PI; stood.wall = 'alcove'; return stood; }
    if (p.put) { stood.facing = facing; return stood; }
    if (p.flat || p.hung) { /* What lies on the floor lies inside the walls. */ if (p.flat && R) { const a = (facing * Math.PI) / 180, c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), hw = (W * c + p.size[2] * q) / 2, hd = (W * q + p.size[2] * c) / 2; for (const [i, half, own] of [[0, R.w / 2, hw], [2, R.d / 2, hd]] as const) { const lim = Math.max(0, half - own - R.foot); at[i] = Math.max(-lim, Math.min(lim, at[i])); } } if (p.flat) at[1] = 0; else if (!high) at[1] = 0; stood.facing = facing; return stood; }
    // Whoever is put where the stage is stands on it.
    const S = this.tops.get('stage'); if (R && S && g.on === undefined && placed && !p.wall && wallAsked === undefined && p.kind !== 'bank' && Math.abs(at[0]) < S.top.w / 2 + 0.6 && at[2] < S.M.elements[14] + S.top.d / 2 + 0.05) { stood.at = [Math.max(-S.top.w / 2 + W / 2, Math.min(S.top.w / 2 - W / 2, at[0])), S.M.elements[13] + (high && at[1] > S.M.elements[13] + 0.02 ? at[1] - S.M.elements[13] : 0), Math.max(S.M.elements[14] - S.top.d / 2 + p.size[2] / 2, at[2])]; stood.on = 'stage'; stood.facing = facing; return stood; }
    // On something: said, or meant by a place that lies over it.
    let on: string | null = null; if (g.on !== undefined && g.on !== null && g.on !== false) { on = this.meant(g.on); if (!on) mended(`${w}: there is no "${String(g.on).slice(0, 30)}" to put it on (${[...this.tops.keys()].join(', ') || 'nothing with a top was made before it'})`); } if (!on && p.small && placed) { on = this.under(at[0], at[2], high ? at[1] : null) ?? (high && at[1] > 0.25 ? this.under(at[0], at[2], at[1], 0.45) : null); if (on && high && Math.abs(this.tops.get(on)!.M.elements[13] + this.tops.get(on)!.top.y - at[1]) > 0.04) mended(`${w} is set down on ${on}, which is under it`); }
    if (on) { const f = this.onTop(p, on, at, placed && Array.isArray(g.at ?? g.position), g.along === undefined ? null : along); stood.on = on; stood.facing = turn === undefined ? f : facing; return stood; }
    // A height given for what stands on the floor is its middle, or a slip.
    const shelfHigh = p.kind === 'shelf' && !g.counter && (typeof g.y === 'number' || (high && at[1] > 0.3 && Math.abs(at[1] - H / 2) > H * 0.2)) ? (typeof g.y === 'number' ? g.y - H / 2 : at[1]) : null; if (high && !p.wall && shelfHigh === null) { if (R && at[1] > 0.02 && Math.abs(at[1] - H / 2) > 0.03 && at[1] > 0.12) mended(`${w} had nothing under it at a height of ${at[1].toFixed(2)}; it stands on the floor`); if (R) at[1] = 0; } if (shelfHigh !== null) at[1] = shelfHigh < 0.42 ? 0 : shelfHigh;
    let wall: Wall | null = wallAsked !== undefined && wallAsked !== false && wallAsked !== 'none' ? named(`${w} against`, wallAsked, WALLS, 'back', WALLS_LIKE) : null; if (!wall && R && (p.wall || (shelfHigh !== null && at[1] > 0.2))) { const near: [Wall, number][] = [['back', at[2] + R.d / 2], ['left', at[0] + R.w / 2], ['right', R.w / 2 - at[0]]]; wall = placed ? near.sort((a, b) => a[1] - b[1])[0][0] : 'back'; }
    if (wall === 'front' && R && p.size[1] > 0.86) { wall = 'back'; mended(`${w}: there is no wall on the viewer's side; it is put against the back wall`); }
    if (R && !wall && !p.small && this.foremost(p, at, facing, turn !== undefined)) { const z = at[2]; at[2] = -z; if (p.kind === 'seat') facing = turned(facing + 180); else { wall = ([['back', at[2] + R.d / 2 - 0.4], ['left', at[0] + R.w / 2], ['right', R.w / 2 - at[0]]] as [Wall, number][]).sort((a, b) => a[1] - b[1])[0][0]; at[1] = 0; } mended(`${w} stood before the viewer at z = ${z.toFixed(2)} and hid the room; its far end is at negative z, and it is put ${wall ? `against the ${wall} wall` : 'there'}`); }
    if (wall && R) { const across = placed && g.along === undefined ? (wall === 'back' || wall === 'front' ? at[0] : at[2]) : null; let full = this.against(p, wall, at, across, along, high); if (full) for (const other of (['back', 'left', 'right'] as const).filter(q => q !== wall)) if (!this.against(p, other, at, null, other === 'back' ? 0 : -0.4, high)) { mended(`${w}: ${full} takes up the ${wall} wall; it is put against the ${other} wall`); full = null; wall = other; break; } if (full) { this.against(p, wall, at, across, along, high); mended(`${w} is in the way of ${full}, and there is no free place for its ${W.toFixed(2)} m along any wall`); } this.keep(p, wall, at); stood.wall = wall; stood.facing = FACING[wall]; return stood; }
    if (R) facing = this.sense(p, at, facing, turn !== undefined);
    // What was put where the fire is: with its back to a wall it goes along that wall to where there is room, or to another one; what one sits on, and what is low, stands before the fire.
    const F = this.fire(); if (R && F && placed && push(this.foot(p, at, facing), F)) {
      const side = R.breast!.side, front = p.kind === 'seat' || p.kind === 'human' || (p.kind === 'table' && H < 0.6); if (!front) { let to: Wall | null = null; const was: V3 = [...at]; at[1] = 0; if (!this.against(p, side, at, side === 'back' ? was[0] : was[2], 0, false)) to = side; else for (const o of (['back', 'left', 'right'] as const).filter(q => q !== side)) if (!this.against(p, o, at, null, o === 'back' ? 0 : -0.35, false)) { to = o; mended(`${w} stood in the fireplace; it is put against the ${o} wall`); break; } if (to) { stood.wall = to; stood.facing = FACING[to]; return stood; } at.splice(0, 3, ...was); }
      const c = corners(this.foot(p, at, facing)), out = 0.42; if (side === 'back') at[2] += F.z + F.hd + out - Math.min(...c.map(q => q[1])); else if (side === 'left') at[0] += F.x + F.hw + out - Math.min(...c.map(q => q[0])); else at[0] -= Math.max(...c.map(q => q[0])) - (F.x - F.hw - out);
    }
    // Free on the floor: out of the walls, and out of what is there.
    const x0 = at[0], z0 = at[2], walls = (): void => {
      if (!R) return; const e = R.foot, c = corners(this.foot(p, at, facing)), xs = c.map(q => q[0] - at[0]), zs = c.map(q => q[1] - at[2]), x0 = -Math.min(...xs), x1 = Math.max(...xs), z0 = -Math.min(...zs), z1 = Math.max(...zs), l = e + this.before('left', -at[2] - z1, -at[2] + z0, H), r = e + this.before('right', at[2] - z0, at[2] + z1, H); if (x0 + x1 < R.w - l - r) at[0] = Math.max(-R.w / 2 + x0 + l, Math.min(R.w / 2 - x1 - r, at[0]));
      const b = e + this.before('back', at[0] - x0, at[0] + x1, H); if (at[2] < -R.d / 2 + z0 + b) at[2] = -R.d / 2 + z0 + b; if (at[2] > R.d / 2 - z1 - 0.01) at[2] = R.d / 2 - z1 - 0.01;
    }; walls(); let met = ''; for (let k = 0; k < 14; k++) { const q = this.meets(this.foot(p, at, facing)); if (!q) break; at[0] += q.way[0] * 1.02; at[2] += q.way[1] * 1.02; met ||= q.by; walls(); }
    // Pushed to and fro between two things, it goes to the nearest place that is clear of all of them.
    if (R && met && this.meets(this.foot(p, at, facing))) for (let r = 0.15, found = false; r < 4.5 && !found; r += 0.15) for (let k = 0; k < 20; k++) { const a = (k / 20) * 2 * Math.PI, q: V3 = [x0 + r * Math.cos(a), at[1], z0 + r * Math.sin(a)]; if (this.free(this.foot(p, q, facing))) { at[0] = q[0]; at[2] = q[2]; found = true; break; } }
    const far = Math.hypot(at[0] - x0, at[2] - z0); if (far > 0.08 && !(g as Record<symbol, unknown>)[AUTO]) mended(`${w} stood in ${met || 'a wall'} at [${x0.toFixed(2)}, ${z0.toFixed(2)}]; it is moved to [${at[0].toFixed(2)}, ${at[2].toFixed(2)}]`); stood.facing = facing; return stood;
  }

  /** How high the ceiling is at a place across the room: under a sloping roof it comes down to both sides. */
  over(x: number): number { const R = this.room; return R?.curve ? R.curve(x) : R ? R.h - (R.h - R.low) * Math.min(1, Math.abs(x) / (R.w / 2)) : 99; }
  /** How far out from a wall a thing this high keeps for the window or the curtain behind it, or for the roof that comes down there. */
  private before(side: 'back' | 'left' | 'right', a: number, b: number, up: number): number { const R = this.room!, eaves = side !== 'back' && R.low < R.h - 0.05 && up > R.low - 0.04 ? ((up - R.low + 0.08) / (R.h - R.low)) * (R.w / 2) : 0; if (eaves > 0) return Math.min(eaves, R.w * 0.42); const meets = this.room!.taken[side].filter(q => b > q.a + 0.02 && a < q.b - 0.02 && up > q.y0 - 0.4); return meets.some(q => q.what === 'curtain') ? 0.16 : meets.some(q => q.what === 'window') ? 0.05 : 0; }
  /** What a lamp or a pot that was given a height, but nothing under it, is meant to stand on: what its own name names, else the nearest thing with a top. */
  meantFor(name: string, x: number, z: number): string | null { const words = name.toLowerCase().split(/[^a-z]+|(?=[A-Z])/).filter(w => w.length > 2), all = [...this.tops].filter(([, t]) => !t.bed), by = all.find(([k]) => words.some(w => k.toLowerCase() === w || k.toLowerCase().startsWith(w))); if (by) return by[0]; let best: string | null = null, least = 0.9; for (const [k, t] of all) { const d = Math.hypot(t.M.elements[12] - x, t.M.elements[14] - z) - Math.min(t.top.w, t.top.d) / 2; if (d < least) { least = d; best = k; } } return best; }
  /** Whether there is something with a top under a place, whatever its height. */
  upon(x: number, _y: number, z: number): boolean { return this.under(x, z, null) !== null; }
  /** Whether something has its top there. */
  rests(x: number, z: number, y: number): boolean { return (this.under(x, z, y) ?? this.under(x, z, y, 0.45)) !== null; }

  /** Nobody puts a bookcase with its face to the wall, or sits at a table with their back to it. */
  private sense(p: Piece, at: V3, facing: number, said: boolean): number {
    const R = this.room!, near: [Wall, number][] = ([['back', at[2] + R.d / 2], ['left', at[0] + R.w / 2], ['right', R.w / 2 - at[0]]] as [Wall, number][]).sort((a, b) => a[1] - b[1]), [wall, away] = near[0], off = (a: number) => Math.abs(turned(facing - a));
    if (p.kind === 'shelf' && away < p.size[2] / 2 + 0.6 && off(FACING[wall]) > 50) { if (said) mended(`${p.where} had its face to the wall; its back is to the ${wall} wall now`); return FACING[wall]; }
    if ((p.kind === 'bed' || (p.kind === 'seat' && p.size[0] > 0.68)) && said) { const front = p.size[2] / 2 + (p.kind === 'bed' ? 0.25 : 0.4); for (const [q, d] of near) if (d < front && off(FACING[q] + 180) < 40) { mended(`${p.where} looked into the ${q} wall from close by; it is turned round`); return turned(facing + 180); } }
    if (p.kind === 'seat' && p.size[0] < 0.7) for (const t of this.feet) if (t.kind === 'table' && t.y1 > 0.58 && t.hw > 0.4) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw), dx = at[0] - t.x, dz = at[2] - t.z, lx = dx * c - dz * s, lz = dx * s + dz * c, ox = Math.abs(lx) - t.hw, oz = Math.abs(lz) - t.hd; if (Math.max(ox, oz) > 0.6) continue; const yaw = (t.yaw * 180) / Math.PI + (oz >= ox ? (lz > 0 ? 180 : 0) : lx > 0 ? -90 : 90); if (Math.abs(turned(facing - yaw)) > 62) { if (said) mended(`${p.where} had its back to ${t.name}; it is turned to face it`); return turned(yaw); } }
    return facing;
  }

  /** The wall is taken where this hangs now. */
  private keep(p: Piece, wall: Wall, at: V3): void { if (wall === 'front' || p.kind === 'lamp' || (!p.wall && at[1] <= 0.2)) return; const s = wall === 'back' ? at[0] : wall === 'left' ? -at[2] : at[2], [W, H] = p.size, low = p.wall ? at[1] - Math.max(H / 2, p.below ?? 0) : at[1]; this.room!.taken[wall].push({ a: s - W / 2, b: s + W / 2, y0: low, y1: low + H, what: p.name }); }
  /** With its back to a wall, where it was asked for if that is free, else at the nearest place along the wall that is. What takes the whole of it up is given back. */
  private against(p: Piece, wall: Wall, at: V3, across: number | null, along: number, high: boolean): string | null {
    const R = this.room!, g = p.given, [W, H, D] = p.size, flatSide = wall === 'back' || wall === 'front', side = wall === 'front' ? null : R.taken[wall], lamp = p.kind === 'lamp', gap = p.wall ? R.proud : R.foot, run = flatSide ? R.w : R.d, y = p.wall ? held(`${p.where} y`, g.y ?? (high ? at[1] : undefined), 0.05, R.h, Math.min(Math.max(p.high ?? 1.55, !lamp && !p.below && R.dado && H < 1.7 ? R.dado.top + H / 2 + 0.1 : 0), R.h - H / 2 - 0.12)) : at[1], lim = Math.max(0, run / 2 - W / 2 - (p.wall ? 0.08 : flatSide ? R.foot + 0.004 : 0.03)), low = p.wall ? y - (lamp ? 0.05 : Math.max(H / 2, p.below ?? 0)) : y, up = p.wall ? y + (lamp ? 0.3 : H / 2) : y + H, sign = wall === 'left' ? -1 : 1; let out = 0; at[1] = y;
    const put = (s: number) => { const back = (p.wall ? 0 : D / 2 + (p.rake ?? 0)) + gap + out; if (flatSide) { at[0] = s; at[2] = (wall === 'back' ? -1 : 1) * (R.d / 2 - back); } else { at[2] = s; at[0] = (wall === 'left' ? -1 : 1) * (R.w / 2 - back); } };
    // Low things may stand under a window and before a curtain; tall ones would hide it.
    const rail = p.wall && H < 0.4 && /rail|barre/i.test(`${p.name} ${String(g.kind ?? '')}`), clash = (s: number): string | null => { const c = sign * s, glass = rail && (side ?? []).some(q => /mirror/i.test(q.what) && c + W / 2 > q.a && c - W / 2 < q.b), meets = (side ?? []).filter(q => !(rail && /mirror/i.test(q.what)) && c + W / 2 > q.a + 0.004 && c - W / 2 < q.b - 0.004 && up > q.y0 - 0.4 && low < q.y1 - 0.004), t = meets.find(q => up > q.y0 + (p.wall || (q.what !== 'window' && q.what !== 'curtain') ? 0.004 : 0.3)); if (t) return `the ${t.what}`; if (wall === 'back' && R.low < R.h - 0.05 && up > this.over(Math.abs(s) + W / 2) - 0.02) return 'the slope of the roof'; out = p.wall ? Math.max(glass ? 0.045 : 0, R.dado && low < R.dado.top - 0.01 && up > 0.1 ? R.dado.out - R.proud : 0) : meets.some(q => q.what === 'curtain') ? 0.16 : meets.some(q => q.what === 'window') ? 0.05 : 0; put(s); if (p.wall && lamp) return null; const f = this.foot(p, at, FACING[wall]); if (p.wall) { f.y0 = low; f.y1 = up; f.hd = p.below ? 0.1 : 0.03; } return this.meets(f)?.by ?? null; };
    const first = Math.max(-lim, Math.min(lim, across ?? along * lim)), what = clash(first); let s = first; if (what) { let found: number | null = null; for (let k = 1; k <= 200 && found === null; k++) for (const e of [k, -k]) { const c = first + e * 0.04; if (Math.abs(c) <= lim + 1e-6 && !clash(c)) { found = c; break; } } if (found !== null) { if ((across !== null || p.given.along !== undefined) && !(p.given as Record<symbol, unknown>)[AUTO]) mended(`${p.where} would be in ${what}; it is moved ${Math.abs(found - first).toFixed(2)} m along the ${wall} wall`); s = found; clash(s); } else return what; } put(s); return null;
  }
}
