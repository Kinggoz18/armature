// One part being made: what was said of it, where it sits, and how to lay pieces there.
import * as THREE from 'three';
import { SAYS } from './pattern.ts';
import { reading } from './safe.ts';
import { mended } from '../mend.ts';
import { FONTS } from './faces.ts';
import { held, named, pair, FACES, type Body, type Face, type Maker, type Seat } from './maker.ts';
import { colour, type Stuff, type StuffSpec } from './stuff.ts';
import { finely, moved, OUT, type Piece, type V2, type V3 } from './mesh.ts';

export type Spec = Record<string, unknown>;
/** What the kit lends. */
export interface Lent { form(m: { path?: V3[]; r?: number | (number | [number, number])[]; at?: V3; size?: V3; turn?: V3; square?: number; blend?: number; cut?: boolean; mirror?: boolean; up?: V3; color?: number }[], o: Record<string, unknown>): THREE.BufferGeometry; seed: number; /** How much less fine it may be: one of many, or far away. */ far?: number }
/** What one part was given, read with patience: a word for a number, a colour by its name, a member nobody has. */
export class Said {
  readonly where: string; readonly o: Spec; private used = new Set<string>(['part', 'kind', 'id', 'on', 'face', 'at', 'size', 'mm', 'turn', 'roll', 'row', 'rows', 'gap', 'around', 'ring', 'mirror', 'square', 'tilt', 'sink', 'hang', 'inset', 'stoodOpen']);
  constructor(where: string, o: Spec) { this.where = where; this.o = o; }
  private read(k: string): void { this.used.add(k); reading.where = this.where; reading.key = k; }
  has(k: string): boolean { this.read(k); return this.o[k] !== undefined && this.o[k] !== null && this.o[k] !== false && this.o[k] !== 'none'; }
  raw(k: string): unknown { this.read(k); return this.o[k]; }
  num(k: string, lo: number, hi: number, d: number): number { this.read(k); return held(`${this.where} ${k}`, this.o[k], lo, hi, d); }
  /** A length that is a share of the part's own size, or metres: whichever of the two is nearer to what such a part has. */
  tall(k: string, lo: number, hi: number, d: number, own: number): number { this.read(k); const x = Number(this.o[k]); if (this.o[k] === undefined || this.o[k] === null || !Number.isFinite(x) || x <= 0) return d; const m = x / Math.max(own, 1e-9), off = (r: number) => (r < lo * 0.5 || r > hi * 1.5 ? 9 : Math.abs(Math.log(r / d))); return held(`${this.where} ${k}`, off(m) <= off(x) ? m : x, lo, hi, d); }
  /** A width, an edge or a wall that is said as a share of the part's own size. A small model writes metres there as well, 0.002 for an edge of two millimetres: whichever of the two is nearer to what such a part has. */
  share(k: string, lo: number, hi: number, d: number, own: number): number { const x = this.o[k]; return x === 0 && lo <= 0 ? (this.read(k), 0) : typeof x === 'number' && x > 0 ? this.tall(k, Math.max(lo, 1e-4), hi, Math.max(d, 1e-4), own) : this.num(k, lo, hi, d); }
  word<T extends string>(k: string, all: readonly T[], d: T): T { this.read(k); const x = this.o[k]; return typeof x === 'object' ? d : named(`${this.where} ${k}`, x, all, d); }
  text(k: string, d = ''): string { this.read(k); const x = this.o[k]; return typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, 200) : d; }
  yes(k: string, d: boolean): boolean { this.read(k); const x = this.o[k]; return x === undefined || x === null ? d : x !== false && x !== 'none' && x !== 'no' && x !== 0; }
  col(k: string, d: string): THREE.Color { this.read(k); return colour(`${this.where} ${k}`, this.o[k], d); }
  /** The colour of a dial's or a screen's face: `paper`, or `face` where that is a colour and not a side. */
  paper(d: string): THREE.Color { const f = this.o.face; return this.has('paper') || typeof f !== 'string' || (FACES as readonly string[]).includes(f) ? this.col('paper', d) : this.col('face', d); }
  pair(k: string, d: V2): V2 { this.read(k); return pair(this.o[k], d); }
  points(k: string, dims: 2 | 3): number[][] { this.read(k); const x = this.o[k]; if (!Array.isArray(x)) return []; const good = x.map(p => (Array.isArray(p) && p.length === 2 && dims === 3 ? [...p, 0] : p && typeof p === 'object' && !Array.isArray(p) && 'x' in p ? [(p as { x: number }).x, (p as unknown as { y: number }).y, (p as { z?: number }).z ?? 0] : p)).filter((p): p is number[] => Array.isArray(p) && p.length >= dims && p.slice(0, dims).every(q => typeof q === 'number' && Number.isFinite(q))); if (good.length < x.length) mended(`${this.where} ${k}: a point is ${dims} numbers; ${x.length - good.length} of ${x.length} are left out`); return good.map(p => p.slice(0, dims)); }
  list(k: string): unknown[] { this.read(k); const x = this.o[k]; return Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]; }
  /** Its stripes are laid by the body itself, strip by strip: a ball, a parasol, an awning. */ sewn = false;
  stuff(k: string): StuffSpec | undefined { this.read(k); if ((this.o[k] as { isMaterial?: boolean } | undefined)?.isMaterial) return this.o[k] as StuffSpec; this.used.add('color'); this.used.add('colour'); this.used.add('wear'); this.used.add('finish'); const x = this.o[k] as StuffSpec | undefined; if (k !== 'material') return x === undefined || typeof x === 'string' || typeof x === 'object' ? x ?? undefined : undefined; const c = this.o.color ?? this.o.colour, w = this.o.wear, f = this.o.finish, says: Spec = {}; for (const p of SAYS) { const y = this.o[p]; if (y === undefined || y === null || y === false || (p === 'stripes' && this.sewn && Array.isArray(y)) || (p === 'waves' && typeof y !== 'object')) continue; says[p] = y; this.used.add(p); } if (Array.isArray(says.stripes) && typeof this.o.count === 'number' && this.o.count > 1) { says.pattern = { kind: 'stripes', colors: says.stripes, count: this.o.count }; delete says.stripes; this.used.add('count'); } const some = Object.keys(says).length > 0; return x === undefined && c === undefined && w === undefined && f === undefined && !some ? undefined : { ...says, ...(typeof x === 'object' && x ? x : { material: typeof x === 'string' ? x : undefined }), ...(c !== undefined ? { color: c as string } : {}), ...(typeof w === 'number' ? { wear: w } : {}), ...(typeof f === 'string' ? { finish: f } : {}) }; }
  font(d: keyof typeof FONTS): string { this.used.add('font'); return FONTS[named(`${this.where} font`, this.o.font, Object.keys(FONTS), String(d))] ?? FONTS.sans; }
  /** Members the part does not have are said once: a silent one teaches nothing. */
  rest(all: string): void { const over = Object.keys(this.o).filter(k => !this.used.has(k)); if (over.length) mended(`${this.where}: it has no ${over.slice(0, 5).map(k => `"${k.slice(0, 24)}"`).join(', ')}${all ? ` (it has ${all})` : ''}`); }
  known(): string { return [...this.used].filter(k => !['part', 'kind', 'colour', 'square', 'sink', 'stoodOpen'].includes(k)).join(', '); }
}
export class Job {
  readonly m: Maker; readonly q: Said; readonly s: Seat; /** Its size on the face in metres. */ readonly w: number; readonly h: number; readonly n: number; readonly count: number; readonly kit: Lent; readonly metal: StuffSpec | undefined; private readonly stand: THREE.Matrix4;
  constructor(m: Maker, q: Said, s: Seat, w: number, h: number, n: number, count: number, kit: Lent, metal?: StuffSpec) { this.m = m; this.q = q; this.s = s; this.w = w; this.h = h; this.n = n; this.count = count; this.kit = kit; this.metal = metal; this.stand = s.m.clone().multiply(OUT); }
  get d(): number { return Math.min(this.w, this.h); }
  /** On something round it goes round with it: a door in a stove, a plate on a boiler. */
  follow = false;
  /** A piece in the seat's frame, bent to the surface behind it. */
  private bent(p0: Piece): Piece {
    const b = this.s.on, lim = this.d * 0.14; if (!b) return p0; const p = finely(p0, lim), deep = new Map<string, number>(), M = this.s.m, N = new THREE.Vector3(0, 0, -1).transformDirection(M), far = this.m.size, at = (x: number, y: number): number => { const k = `${Math.round(x / lim * 40)}|${Math.round(y / lim * 40)}`, had = deep.get(k); if (had !== undefined) return had; const o = new THREE.Vector3(x, y, far).applyMatrix4(M), h = b.bvh?.raycastFirst(new THREE.Ray(o, N), THREE.DoubleSide), z = h ? far - h.distance : 0; deep.set(k, z); return z; }, P = new Array<number>(p.P.length), Q = new Array<number>(p.N.length), e = lim * 0.4; for (let i = 0; i < p.P.length; i += 3) { const x = p.P[i], y = p.P[i + 1], z = at(x, y), gx = (at(x + e, y) - at(x - e, y)) / (2 * e), gy = (at(x, y + e) - at(x, y - e)) / (2 * e), s = p.P[i + 2]; P[i] = x - gx * s * 0.8; P[i + 1] = y - gy * s * 0.8; P[i + 2] = z + s; const nx = p.N[i] - gx * p.N[i + 2], ny = p.N[i + 1] - gy * p.N[i + 2], nz = p.N[i + 2] + gx * p.N[i] + gy * p.N[i + 1], l = Math.hypot(nx, ny, nz) || 1; Q[i] = nx / l; Q[i + 1] = ny / l; Q[i + 2] = nz / l; } return { P, N: Q, U: p.U, I: p.I, ...(p.E ? { E: p.E } : {}) };
  }
  stuff(k: string, d: string): Stuff { return this.m.stuff(this.q.stuff(k), d); }
  /** The metal this thing's fittings are of, unless this one says otherwise. */
  fit(k: string, d: string): Stuff { return this.m.stuff(this.q.stuff(k) ?? this.metal, d); }
  /** A piece that stands on y = 0, set on the face. */
  up(p: Piece, s: Stuff, x?: THREE.Matrix4, tint?: THREE.Color): void { if (this.follow) { this.out(p, s, OUT.clone().multiply(x ?? new THREE.Matrix4()), tint); return; } this.m.lay(p, s, x ? this.stand.clone().multiply(x) : this.stand, tint); }
  /** A piece whose front is +Z already. */
  out(p: Piece, s: Stuff, x?: THREE.Matrix4, tint?: THREE.Color, grain?: 'x' | 'y' | 'z'): void { if (this.follow) { this.m.lay(this.bent(x ? moved(p, x) : p), s, this.s.m, tint, grain); return; } this.m.lay(p, s, x ? this.s.m.clone().multiply(x) : this.s.m, tint, grain); }
  /** A picture on the face, `z` above it. */
  print(t: THREE.Texture, w: number, h: number, z: number, o: { clear?: boolean; rough?: number; metal?: number; bump?: THREE.Texture; round?: boolean; lit?: number; x?: number; y?: number } = {}): void { const mat = printed(t, o); const n = o.round ? 48 : 0, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = []; if (n) { for (let i = 0; i <= n; i++) { const a = i ? (Math.PI * 2 * i) / n : 0, r = i ? 1 : 0; P.push((Math.cos(a) * r * w) / 2, (Math.sin(a) * r * h) / 2, z); N.push(0, 0, 1); U.push(0.5 + (Math.cos(a) * r) / 2, 0.5 + (Math.sin(a) * r) / 2); if (i) I.push(0, i, i === n ? 1 : i + 1); } } else { P.push(-w / 2, -h / 2, z, w / 2, -h / 2, z, w / 2, h / 2, z, -w / 2, h / 2, z); N.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(0, 1, 2, 0, 2, 3); } this.out({ P, N, U, I }, this.m.own('print', mat), o.x || o.y ? new THREE.Matrix4().makeTranslation(o.x ?? 0, o.y ?? 0, 0) : undefined); }
}
/** The material of something printed: paper, enamel, engraved metal. A clear one shows only what is drawn. */
export function printed(t: THREE.Texture, o: { clear?: boolean; rough?: number; metal?: number; bump?: THREE.Texture; lit?: number } = {}): THREE.MeshPhysicalMaterial { const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0, ...(o.clear ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {}), ...(o.bump ? { bumpMap: o.bump, bumpScale: 1.5 } : {}), ...(o.lit ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.lit } : {}) }); m.userData.armatureLiving = `print-${t.uuid}`; return m; }
/** `on: 'case front'`: which body, and which face of it. */
export function whereOn(m: Maker, on: unknown, face: unknown, where: string): { body: Body | null; face?: Face; at?: V2; named: boolean } {
  const words = typeof on === 'string' ? on.trim().split(/\s+/) : [], nums = words.filter(w => /^-?\d*\.?\d+,?$/.test(w)).map(w => parseFloat(w)), rest = words.filter(w => !/^-?\d*\.?\d+,?$/.test(w)); let f: Face | undefined = typeof face === 'string' && (FACES as readonly string[]).includes(face.trim().toLowerCase()) ? face.trim().toLowerCase() as Face : undefined; const last = rest[rest.length - 1]?.toLowerCase(); if (last && (FACES as readonly string[]).includes(last) && !m.bodies.has(last)) { f ??= last as Face; rest.pop(); }
  const name = rest.filter(w => !/^(the|of|on)$/i.test(w)).join('-'); if (/^(ground|floor|nothing)$/i.test(name) && !m.bodies.has(name.toLowerCase())) return { body: null, face: 'top', named: true }; return { body: name ? m.body(name) : m.main, ...(f ? { face: f } : {}), ...(nums.length >= 2 ? { at: [nums[0], nums[1]] as V2 } : {}), named: !!name };
}
