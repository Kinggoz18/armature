// One part being made: what was said of it, where it sits, and how to lay pieces there.
import * as THREE from 'three';
import { mended } from '../mend.ts';
import { FONTS } from './faces.ts';
import { held, named, pair, FACES, type Body, type Face, type Maker, type Seat } from './maker.ts';
import { colour, type Stuff, type StuffSpec } from './stuff.ts';
import { OUT, type Piece, type V2, type V3 } from './mesh.ts';

export type Spec = Record<string, unknown>;
/** What the kit lends. */
export interface Lent { form(m: { path?: V3[]; r?: number | (number | [number, number])[]; at?: V3; size?: V3; turn?: V3; square?: number; blend?: number; cut?: boolean; mirror?: boolean; up?: V3; color?: number }[], o: Record<string, unknown>): THREE.BufferGeometry; seed: number }
/** What one part was given, read with patience: a word for a number, a colour by its name, a member nobody has. */
export class Said {
  readonly where: string; readonly o: Spec; private used = new Set<string>(['part', 'kind', 'id', 'on', 'face', 'at', 'size', 'mm', 'turn', 'roll', 'row', 'rows', 'gap', 'around', 'ring', 'mirror', 'square', 'tilt', 'sink', 'hang', 'inset']);
  constructor(where: string, o: Spec) { this.where = where; this.o = o; }
  has(k: string): boolean { this.used.add(k); return this.o[k] !== undefined && this.o[k] !== null && this.o[k] !== false && this.o[k] !== 'none'; }
  raw(k: string): unknown { this.used.add(k); return this.o[k]; }
  num(k: string, lo: number, hi: number, d: number): number { this.used.add(k); return held(`${this.where} ${k}`, this.o[k], lo, hi, d); }
  /** A length that is a share of the part's own size, or metres: whichever of the two is nearer to what such a part has. */
  tall(k: string, lo: number, hi: number, d: number, own: number): number { this.used.add(k); const x = Number(this.o[k]); if (this.o[k] === undefined || this.o[k] === null || !Number.isFinite(x) || x <= 0) return d; const m = x / Math.max(own, 1e-9), off = (r: number) => (r < lo * 0.5 || r > hi * 1.5 ? 9 : Math.abs(Math.log(r / d))); return held(`${this.where} ${k}`, off(m) <= off(x) ? m : x, lo, hi, d); }
  word<T extends string>(k: string, all: readonly T[], d: T): T { this.used.add(k); const x = this.o[k]; return typeof x === 'object' ? d : named(`${this.where} ${k}`, x, all, d); }
  text(k: string, d = ''): string { this.used.add(k); const x = this.o[k]; return typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, 200) : d; }
  yes(k: string, d: boolean): boolean { this.used.add(k); const x = this.o[k]; return x === undefined || x === null ? d : x !== false && x !== 'none' && x !== 'no' && x !== 0; }
  col(k: string, d: string): THREE.Color { this.used.add(k); return colour(`${this.where} ${k}`, this.o[k], d); }
  /** The colour of a dial's or a screen's face: `paper`, or `face` where that is a colour and not a side. */
  paper(d: string): THREE.Color { const f = this.o.face; return this.has('paper') || typeof f !== 'string' || (FACES as readonly string[]).includes(f) ? this.col('paper', d) : this.col('face', d); }
  pair(k: string, d: V2): V2 { this.used.add(k); return pair(this.o[k], d); }
  points(k: string, dims: 2 | 3): number[][] { this.used.add(k); const x = this.o[k]; if (!Array.isArray(x)) return []; const good = x.map(p => (Array.isArray(p) && p.length === 2 && dims === 3 ? [...p, 0] : p && typeof p === 'object' && !Array.isArray(p) && 'x' in p ? [(p as { x: number }).x, (p as unknown as { y: number }).y, (p as { z?: number }).z ?? 0] : p)).filter((p): p is number[] => Array.isArray(p) && p.length >= dims && p.slice(0, dims).every(q => typeof q === 'number' && Number.isFinite(q))); if (good.length < x.length) mended(`${this.where} ${k}: a point is ${dims} numbers; ${x.length - good.length} of ${x.length} are left out`); return good.map(p => p.slice(0, dims)); }
  list(k: string): unknown[] { this.used.add(k); const x = this.o[k]; return Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]; }
  stuff(k: string): StuffSpec | undefined { this.used.add(k); if ((this.o[k] as { isMaterial?: boolean } | undefined)?.isMaterial) return this.o[k] as StuffSpec; this.used.add('color'); this.used.add('colour'); this.used.add('wear'); this.used.add('finish'); const x = this.o[k] as StuffSpec | undefined; if (k !== 'material') return x === undefined || typeof x === 'string' || typeof x === 'object' ? x ?? undefined : undefined; const c = this.o.color ?? this.o.colour, w = this.o.wear, f = this.o.finish; return x === undefined && c === undefined && w === undefined && f === undefined ? undefined : { ...(typeof x === 'object' && x ? x : { material: typeof x === 'string' ? x : undefined }), ...(c !== undefined ? { color: c as string } : {}), ...(typeof w === 'number' ? { wear: w } : {}), ...(typeof f === 'string' ? { finish: f } : {}) }; }
  font(d: keyof typeof FONTS): string { this.used.add('font'); return FONTS[named(`${this.where} font`, this.o.font, Object.keys(FONTS), String(d))] ?? FONTS.sans; }
  /** Members the part does not have are said once: a silent one teaches nothing. */
  rest(all: string): void { const over = Object.keys(this.o).filter(k => !this.used.has(k)); if (over.length) mended(`${this.where}: it has no ${over.slice(0, 5).map(k => `"${k.slice(0, 24)}"`).join(', ')}${all ? ` (it has ${all})` : ''}`); }
  known(): string { return [...this.used].filter(k => !['part', 'kind', 'colour', 'square', 'sink'].includes(k)).join(', '); }
}
export class Job {
  readonly m: Maker; readonly q: Said; readonly s: Seat; /** Its size on the face in metres. */ readonly w: number; readonly h: number; readonly n: number; readonly count: number; readonly kit: Lent; readonly metal: StuffSpec | undefined; private readonly stand: THREE.Matrix4;
  constructor(m: Maker, q: Said, s: Seat, w: number, h: number, n: number, count: number, kit: Lent, metal?: StuffSpec) { this.m = m; this.q = q; this.s = s; this.w = w; this.h = h; this.n = n; this.count = count; this.kit = kit; this.metal = metal; this.stand = s.m.clone().multiply(OUT); }
  get d(): number { return Math.min(this.w, this.h); }
  stuff(k: string, d: string): Stuff { return this.m.stuff(this.q.stuff(k), d); }
  /** The metal this thing's fittings are of, unless this one says otherwise. */
  fit(k: string, d: string): Stuff { return this.m.stuff(this.q.stuff(k) ?? this.metal, d); }
  /** A piece that stands on y = 0, set on the face. */
  up(p: Piece, s: Stuff, x?: THREE.Matrix4, tint?: THREE.Color): void { this.m.lay(p, s, x ? this.stand.clone().multiply(x) : this.stand, tint); }
  /** A piece whose front is +Z already. */
  out(p: Piece, s: Stuff, x?: THREE.Matrix4, tint?: THREE.Color): void { this.m.lay(p, s, x ? this.s.m.clone().multiply(x) : this.s.m, tint); }
  /** A picture on the face, `z` above it. */
  print(t: THREE.Texture, w: number, h: number, z: number, o: { clear?: boolean; rough?: number; metal?: number; bump?: THREE.Texture; round?: boolean; lit?: number; x?: number; y?: number } = {}): void { const mat = printed(t, o); const n = o.round ? 48 : 0, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = []; if (n) { for (let i = 0; i <= n; i++) { const a = i ? (Math.PI * 2 * i) / n : 0, r = i ? 1 : 0; P.push((Math.cos(a) * r * w) / 2, (Math.sin(a) * r * h) / 2, z); N.push(0, 0, 1); U.push(0.5 + (Math.cos(a) * r) / 2, 0.5 + (Math.sin(a) * r) / 2); if (i) I.push(0, i, i === n ? 1 : i + 1); } } else { P.push(-w / 2, -h / 2, z, w / 2, -h / 2, z, w / 2, h / 2, z, -w / 2, h / 2, z); N.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(0, 1, 2, 0, 2, 3); } this.out({ P, N, U, I }, this.m.own('print', mat), o.x || o.y ? new THREE.Matrix4().makeTranslation(o.x ?? 0, o.y ?? 0, 0) : undefined); }
}
/** The material of something printed: paper, enamel, engraved metal. A clear one shows only what is drawn. */
export function printed(t: THREE.Texture, o: { clear?: boolean; rough?: number; metal?: number; bump?: THREE.Texture; lit?: number } = {}): THREE.MeshPhysicalMaterial { const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0, ...(o.clear ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {}), ...(o.bump ? { bumpMap: o.bump, bumpScale: 1.5 } : {}), ...(o.lit ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.lit } : {}) }); m.userData.armatureLiving = `print-${t.uuid}`; return m; }
/** `on: 'case front'`: which body, and which face of it. */
export function whereOn(m: Maker, on: unknown, face: unknown, where: string): { body: Body | null; face?: Face; at?: V2; named: boolean } {
  const words = typeof on === 'string' ? on.trim().split(/\s+/) : [], nums = words.filter(w => /^-?\d*\.?\d+,?$/.test(w)).map(w => parseFloat(w)), rest = words.filter(w => !/^-?\d*\.?\d+,?$/.test(w)); let f: Face | undefined = typeof face === 'string' && (FACES as readonly string[]).includes(face.trim().toLowerCase()) ? face.trim().toLowerCase() as Face : undefined; const last = rest[rest.length - 1]?.toLowerCase(); if (last && (FACES as readonly string[]).includes(last) && !m.bodies.has(last)) { f ??= last as Face; rest.pop(); }
  const name = rest.filter(w => !/^(the|of|on)$/i.test(w)).join('-'); return { body: name ? m.body(name) : m.main, ...(f ? { face: f } : {}), ...(nums.length >= 2 ? { at: [nums[0], nums[1]] as V2 } : {}), named: !!name };
}
