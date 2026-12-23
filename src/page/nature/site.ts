// One place in nature, from its description. The ground is there at once; whatever grows or lies on it is only noted, and is made when the
// camera is known (grow): then what is near can be fine and what is far light, and the view to what the picture is of stays free.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';
import { stamp } from '../geo/check.ts';
import { mended } from '../mend.ts';
import { COUNTRY, LAID, LIVES, HORIZON, GROWN, SCATTER, SOFT, STREWN, WATER } from '../marks.ts';
import { isBackdropMesh } from '../sense.ts';
import { skyColours, type Outdoor } from '../outdoor.ts';
import { paintedSky } from './sky.ts';
import { clamp, held, known, lerp, lin, seeded, mixed, smooth, times, type RGB, type V2, type V3 } from './tools.ts';
import { Ground, groundMesh, type Eye, type Pad, type FarKind, type FarSpec, type PathSpec, type ReliefKind, type ReliefSpec, type WaterKind, type WaterSpec } from './ground.ts';
import { coverOf, lumpsOf, type Cover, type CoverKind, type CoverSpec } from './covers.ts';
import { aired, barkMaterial, groundMaterial, leafMaterial, newAir, plainMaterial, thinMaterial, type Air } from './shade.ts';
import { Things, Taken, lightOf, reachOf } from './things.ts';
import { bed } from './bed.ts';
import type { Stage } from './place.ts';
import { waters } from './water.ts';
import { berth, type Hulk, type Waters } from '../things/afloat.ts';
import { cragOf, faces, steepAt, type Crag, type Kept, type Rock } from './crag.ts';
import { kindOf, lone, wood, type Dress, type Piece, type TreesSpec } from './grove.ts';
import { growPlant, plantKind, type PlantsSpec } from './plants.ts';
import { climb, plantSkin, plot } from './plot.ts';
import { drape, isWeed, weeds, weedSkin } from './weed.ts';
import { waterline, type Bather, type Waterline } from './rings.ts';
import { Heap } from './tools.ts';
import { flowerKind, grow, type FlowerSpec, type Vessel } from './flower.ts';
import { bough, trunkOf, type Bough, type BranchSpec } from './bough.ts';
import { veinsOf } from './veins.ts';
import { lonely, rockKind, rockSkin, strewn, type RocksSpec } from './rocks.ts';

export interface LandSpec { relief?: ReliefKind | ReliefSpec; cover?: CoverKind | CoverSpec | (CoverKind | CoverSpec)[]; rock?: string | string[]; bands?: number; path?: PathSpec | V2[] | false; water?: WaterKind | WaterSpec | false; far?: FarKind | FarSpec | false; clear?: number; seed?: number }
/** What the kit lends. */
export interface Lent {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; seed: number;
  /** A part of the scene, under a name of its own, and several as one. */ part(id: string, g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh; assembly(id: string, parts: THREE.Object3D[]): THREE.Group;
  /** Takes a part out of the scene again, and its name with it. */ forget(m: THREE.Mesh): void;
  camera(): THREE.PerspectiveCamera | null; /** What the picture is of. */ subject(): THREE.Object3D[]; outdoor(): Outdoor; note(t: string): void;
}
export interface Land { /** The height of the ground. */ at(x: number, z: number): number; /** The height of the water, if there is any. */ water: number | null; mesh: THREE.Mesh }

const NEAR = 512, FAR = 256;
/** Something that stands in one place of its own, asked for by where: its meshes go up or down with the land. */
interface Stood { /** On water, and level with that. */ floats?: boolean; group: THREE.Object3D; x: number; z: number; y: number; r: number; trunk: number; low: number }
/** What a call gives back: the thing itself, to be framed or put in an assembly (a wood set out over the land is only an empty name until the camera is known), and */
export type Grown = THREE.Group & { /** where each stands. */ at: V3[]; /** Places on it for something else: along boughs, or on top of a rock, and which way the bough goes. */ perches: { at: V3; way: V3 }[] };
/** A branch, a log or a stump: itself, with places on it, and the top of it at any share of its length. */
/** A flower or a bunch of them: where its heads and petals are, and where each stands. */
export type Flower = THREE.Object3D & { places: Record<string, V3>; perches: { at: V3 }[]; feet: V3[] };
export type Branch = THREE.Group & { places: Record<string, V3>; at(u: number): V3; /** What of it is held up by nothing in the scene. */ hangs: THREE.Object3D[] };
const took = (l: { geometry: THREE.BufferGeometry }[]): number => l.reduce((n, q) => n + q.geometry.index!.count / 3, 0);
export class Nature implements Stage {
  clear = 2.5; tall = 1; private skyFor: THREE.Texture | null = null; private readonly noted: { id: string; /** It lies on what others are, and is made after them. */ late?: boolean; /** What it may take, where it is little and nobody asked for it. */ light?: number; /** Gives how many triangles it took. */ make: (budget: number, salt: number) => number }[] = []; private lean = false; private stood: Stood[] = []; private canopy: { x: number; z: number; r: number; dark: number }[] = [];
  readonly lent: Lent; ground!: Ground; eye!: Eye; readonly seed: number; things = new Things(); taken = new Taken(); private readonly made = new Map<string, THREE.Mesh>(); private mesh: THREE.Mesh | null = null; private spec: LandSpec = {}; covers: [Cover, Cover | null] = [coverOf('land cover', undefined, 'grass'), null]; readonly air: Air = newAir(); private sun: SunLight | null = null; private grown = '';
  constructor(lent: Lent) { this.lent = lent; this.seed = lent.seed; }
  get landed(): boolean { return !!this.mesh; }
  /** Whether nothing was said of a place: no land, and nothing that needs any; a branch comes from out of the picture. */
  get placeless(): boolean { return !this.mesh && !this.ground && !this.noted.length && !this.stood.length; }
  /** What floats, told by whoever made it. Where the water lies is only known with the camera: then it comes to them, or they are brought to it. */
  readonly floats: { of: THREE.Object3D; name: string; hulk: Hulk; said: boolean }[] = [];
  /** The water a boat can lie in: how high it stands, and where, if that was said in the world and not as a side of the picture. */
  water(): { level: number; settled: boolean; waters: Waters } | null {
    const g = this.ground as Ground | undefined, w = g?.water; if (!g || !w || w.kind === 'puddles' || w.ice > 0.5) return null; const o = this.spec.water && typeof this.spec.water === 'object' ? this.spec.water : {}; return { level: w.kind === 'flood' ? w.level + 0.04 : w.level, settled: !!o.at || (Array.isArray(o.along) && o.along.length > 1), waters: { level: (x, z) => (w.edge(x, z) < -0.12 ? w.level : null), bed: () => -Infinity } };
  }
  /** A boat lies in the water of this land. The land that stands in until the camera is known gives way to it at once: a hull below the level of a
   * meadow was looked for through the grass. */
  float(f: { of: THREE.Object3D; name: string; hulk: Hulk; said: boolean }): void {
    this.floats.push(f); const g = this.ground as Ground | undefined; if (!g || !this.mesh || this.grown) return; this.told2(); g.face(g.turned, g.mid); const old = this.mesh.geometry; this.mesh.geometry = stamp(groundMesh((x, z) => g.height(x, z), { at: [f.hulk.x, 3, f.hulk.z + Math.max(12, f.hulk.long)], way: [0, -1], up: -0.1, tan: 0.4, wide: 2 }, { fine: 0.09, most: 9000 }), 'terrain', { painted: false }, this.seed); old.dispose();
  }
  /** A bridge goes over what flows: the water comes to where it was put, and where there is none a stream does. Its ends lie on the banks. */
  private readonly bridges: { of: THREE.Object3D; x: number; z: number; way: number; long: number }[] = [];
  cross(b: { of: THREE.Object3D; x: number; z: number; way: number; long: number; /** How wide the water may be. */ room: number }): void {
    const g0 = this.ground as Ground | undefined; if (!g0 || !this.mesh || this.grown) return; if (!g0.water) { this.land({ water: { kind: 'stream', wide: clamp(b.room, 1.2, 8) } }); mended(`${b.of.name}: a bridge goes over something; a stream runs under it (land({ water: { kind: 'stream' } }) says which)`); } const { room: _r, ...q } = b; void _r; this.bridges.push(q); for (const e of [-1, 1]) this.hills.push({ x: b.x + e * Math.sin(b.way) * (b.long / 2 + 0.2), z: b.z + e * Math.cos(b.way) * (b.long / 2 + 0.2), rx: 0.7, rz: 0.7, y: 0.02, soft: 1.2, round: true });
    const g = this.ground; this.told2(); g.face(g.turned, g.mid);
  }
  /** How wide what flows is, and what it is; null where nothing does. */
  flow(): { kind: string; wide: number } | null { const w = (this.ground as Ground | undefined)?.water; return w && (w.kind === 'stream' || w.kind === 'river') ? { kind: w.kind, wide: 2 * w.half } : null; }
  /** Where a boat brought the water its own way, the bridge turns across it. */
  private span(): void { const L = this.ground?.water?.line; if (L && this.floats.length) for (const b of this.bridges) { if (!b.of.parent) continue; const q = L.near(b.x, b.z); if (!q) continue; const p = L.at(q.t), want = Math.atan2(p.wz, -p.wx), turn = ((want - b.way + 3.5 * Math.PI) % Math.PI) - Math.PI / 2, up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(b.x, 0, b.z); if (Math.abs(turn) < 0.03) continue; b.of.position.sub(c).applyAxisAngle(up, turn).add(c); b.of.rotateOnWorldAxis(up, turn); b.of.updateMatrixWorld(true); b.way += turn; } }
  /** What floats, and what stands on dry land beside it. */
  private told2(): void {
    const g = this.ground; g.over = this.bridges.filter(b => b.of.parent).map(b => ({ x: b.x, z: b.z, way: b.way })); const afloat = this.floats.filter(f => f.of.parent), hulls = new Set(afloat.map(f => f.of)); g.afloat = afloat.map(f => ({ ...f.hulk })); g.ashore = afloat.length ? this.others().filter(o => !hulls.has(o) && !this.hung.has(o)).flatMap(o => { const b = new THREE.Box3(), q = new THREE.Box3(); o.traverse(m => { if (!(m as THREE.Mesh).isMesh) return; q.setFromObject(m, false); if (q.max.y - q.min.y > 0.3) b.union(q); }); const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); return b.isEmpty() || Math.max(s.x, s.z) > 80 || b.min.y > 2 || this.within(c) ? [] : [{ x: c.x, z: c.z, rx: s.x / 2, rz: s.z / 2 }]; }) : [];
  }
  /** Whether a place is inside one of the hulls: who stands there is aboard. */
  private within(c: THREE.Vector3, f0?: Hulk): boolean { return (f0 ? [f0] : this.floats.map(f => f.hulk)).some(h => { const a = THREE.MathUtils.degToRad(h.facing), x = c.x - h.x, z = c.z - h.z; return Math.abs(x * Math.sin(a) + z * Math.cos(a)) < h.long * 0.5 && Math.abs(x * Math.cos(a) - z * Math.sin(a)) < h.beam * 0.5; }); }
  /** Whoever stands in a boat goes with it. */
  private aboard(f: { of: THREE.Object3D; hulk: Hulk }, dx: number, dz: number, turn: number): void {
    const h = f.hulk, up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(h.x, 0, h.z), hulls = new Set(this.floats.map(q => q.of)); for (const o of this.others()) { if (hulls.has(o)) continue; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty() || b.max.x - b.min.x > h.long || !this.within(b.getCenter(new THREE.Vector3()), h)) continue; if (turn) { o.position.sub(c).applyAxisAngle(up, THREE.MathUtils.degToRad(turn)).add(c); o.rotateOnWorldAxis(up, THREE.MathUtils.degToRad(turn)); } o.position.x += dx; o.position.z += dz; o.updateMatrixWorld(true); }
  }
  /** Boats that would lie dry in the land as it is seen go to the nearest water with room for them, where the picture shows it. */
  private moor(eye: Eye): boolean {
    const w = this.water(); let any = false; if (!w) return false; for (const f of this.floats) { if (!f.of.parent) continue; const h = f.hulk, line = this.ground.water!.line, tries = [h.facing]; if (line) { const q = line.near(h.x, h.z); if (q) { const p = line.at(q.t), a = (Math.atan2(p.wx, p.wz) * 180) / Math.PI; tries.push(...[a, a + 180].sort((m, n) => Math.abs(((m - h.facing + 540) % 360) - 180) - Math.abs(((n - h.facing + 540) % 360) - 180))); } }
      const out = (x: number, z: number): number => { const dx = x - eye.at[0], dz = z - eye.at[2], deep = dx * eye.way[0] + dz * eye.way[1], side = Math.abs(dx * eye.way[1] - dz * eye.way[0]); return deep < h.long ? 60 : side > deep * eye.wide * 0.85 ? 25 : 0; };
      for (const a of tries) { const to = berth(w.waters, { ...h, facing: a }, 260, out); if (!to) continue; const dx = to.x - h.x, dz = to.z - h.z, turn = a - h.facing; if (Math.hypot(dx, dz) < 0.02 && Math.abs(turn) < 0.5) break; if (turn) { f.of.position.sub(new THREE.Vector3(h.x, 0, h.z)).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(turn)).add(new THREE.Vector3(h.x, 0, h.z)); f.of.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(turn)); } f.of.position.x += dx; f.of.position.z += dz; f.of.updateMatrixWorld(true); any = true; this.aboard(f, dx, dz, turn);
        if (Math.hypot(dx, dz) > 0.3 || Math.abs(turn) > 4) mended(`${f.name} lay at [${h.x.toFixed(1)}, ${h.z.toFixed(1)}], where the land is dry; it lies in the water at [${to.x.toFixed(1)}, ${to.z.toFixed(1)}]${Math.abs(turn) > 4 ? ', along it' : ''}`); h.x = to.x; h.z = to.z; h.facing = a; break; } } return any;
  }
  get plain(): boolean { return !this.rocky; }
  get stone(): [RGB, RGB] { return this.rockTones(); }
  private rocky = false; private wooded = false; private crag: Crag | null = null; walls: ((x: number, z: number) => number) | null = null; ledges: Kept[] = [];

  private standing: Land | null = null;
  land(given: LandSpec): Land {
    const w = 'land'; let spec = given && typeof given === 'object' ? given : {};
    // There is one land: a second call adds what the first left open, and what the first said stands (two lands in one place were two skins through each other).
    if (this.mesh && this.standing) {
      const had = this.spec as Record<string, unknown>, more = Object.entries(spec).filter(([k, v]) => v !== undefined && had[k] === undefined && k !== 'relief' && k !== 'seed');
      mended(`land() was called again: there is one land, and ${more.length ? `${more.map(([k]) => k).join(', ')} of the second call ${more.length > 1 ? 'are' : 'is'} added to it` : 'it stays as the first call said'}`);
      if (!more.length || this.grown) return this.standing; spec = { ...this.spec, ...Object.fromEntries(more) }; this.lent.forget(this.mesh);
    }
    known(w, spec, ['relief', 'cover', 'rock', 'bands', 'path', 'water', 'far', 'clear', 'seed']); this.spec = spec; const seed = held('land seed', spec.seed, 0, 1e6, this.lent.seed);
    this.ground = new Ground({ relief: spec.relief, water: spec.water, path: spec.path, clear: spec.clear, far: (spec.far === undefined ? this.yonder(spec) : spec.far) as FarSpec | undefined }, seed);
    const list = (Array.isArray(spec.cover) ? spec.cover : [spec.cover]).slice(0, 2); this.covers = [coverOf('land cover', list[0], 'grass'), list[1] === undefined ? null : coverOf('land cover[1]', list[1], 'earth')]; const l = lumpsOf(this.covers[0].kind); this.ground.lumps = { high: l[0], wide: l[1] };
    this.mesh = this.lent.part('land', stamp(groundMesh((x, z) => this.ground.height(x, z), { at: [0, 3, 12], way: [0, -1], up: -0.1, tan: 0.4, wide: 2 }, { fine: 0.09, most: 9000 }), 'terrain', { painted: false }, seed), new THREE.MeshStandardMaterial({ color: new THREE.Color(...this.covers[0].tints[0]), roughness: 1 })); LAID.add(this.mesh); COUNTRY.set(this.mesh, Object.assign((x: number, z: number) => this.ground.height(x, z), { reach: (x: number, z: number) => this.ground.reach(x, z), alone: () => { this.ground.bare = true; }, drop: () => (this.ground.kind === 'headland' ? { tall: this.ground.tall, show: this.ground.tall * (this.ground.water?.kind === 'sea' ? 1.42 : 0.75), set: this.ground.set, open: this.raised } : null), tops: () => this.tallest, over: (x: number, z: number) => { const w = this.ground.water, y = this.ground.height(x, z); return w && y < w.level ? w.level : y; } }));
    return this.standing = { at: (x, z) => { const y = this.ground.height(x, z); if (!this.grown && Number.isFinite(y) && this.asked.length < 80 && !this.asked.some(q => q.x === x && q.z === z)) this.asked.push({ x, z, y }); return y; }, water: this.ground.water?.level ?? null, mesh: this.mesh };
  }

  /** What is far off where nobody said: low hills in the haze, of what the land is made of. */
  private yonder(spec: LandSpec): FarSpec { const c = coverOf('land cover', (Array.isArray(spec.cover) ? spec.cover : [spec.cover])[0], 'grass').kind; return c === 'sand' ? { kind: 'hills', height: 30, from: 380 } : { kind: 'hills', height: 85, from: 900, snow: c === 'snow' ? 1 : 0, forest: ['stones', 'gravel', 'rock', 'earth', 'mud', 'heath', 'snow'].includes(c) ? 0 : 0.55 }; }
  private yond = false;
  /** Nobody said what lies behind: the ground rises a little there, and trees stand on it. A floor of fallen leaves has the wood they fell from; open land a line of trees and bushes; sand and stones have the rise alone. */
  private carryOn(eye: Eye, subject: THREE.Box3): void {
    const g = this.ground; g.swell = null; if (this.spec.far !== undefined || !['level', 'rolling', 'hills', 'dunes'].includes(g.kind)) return; const sea = g.water?.kind === 'sea' || g.water?.kind === 'shallows', c = this.covers.map(q => q?.kind), H = g.height(eye.at[0], eye.at[2]), E = Math.max(0.1, eye.at[1] - H); let S = 6, from = 70;
    if (!subject.isEmpty()) { const m = subject.getCenter(new THREE.Vector3()), z = subject.getSize(new THREE.Vector3()), at: V2 = [m.x, m.z]; S = clamp(Math.max(z.x, z.y, z.z), 0.05, 40); from = 8 * S + 1; for (const b of this.things.boxes) if (b.max.x - b.min.x < 80 && b.max.z - b.min.z < 80) for (const [x, y] of [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]]) from = Math.max(from, (x - at[0]) * eye.way[0] + (y - at[1]) * eye.way[1] + 0.6 * S + 1);
      if (!sea && !(g.water && g.water.edge(m.x + eye.way[0] * from, m.z + eye.way[1] * from) < 2) && from < 12 * S + 40) { const high = clamp(1.05 * E + 0.2 * S, 0.2, 5), small = smooth(1.1, 0.35, S); g.swell = { at, way: eye.way, from, high, long: lerp(9 * high + 4, 3.4 * high + 0.6, small) }; } }
    if (this.yond || sea) return; this.yond = true; const snow = c[0] === 'snow', bare = c.some(k => k === 'sand' || k === 'rock' || k === 'stones' || k === 'gravel' || k === 'heath') || c[0] === 'mud'; if (this.wooded || this.noted.length > 5 || (bare && !snow)) return;
    // Where leaves lie there is a wood; needles and moss lie under dark trees.
    if (c.includes('leaves') || c.includes('needles') || (c[0] === 'moss' && c[1] !== 'snow')) { const dark = c.includes('needles'); this.trees('land-wood', { where: 'behind', from: Math.max(3.2, 5 * S + 2), to: Math.max(80, 9 * S + 60), leaf: dark ? 'needle' : 'broad', height: [9, 17], bare: 0.42, season: c.includes('leaves') ? 'autumn' : 'summer', amount: 0.6 }); return; }
    const D = clamp(46 / (eye.tan * 1.0), 70, 330), was = this.wooded; this.trees('land-trees', { where: 'behind', from: D * 0.85, to: D * 1.7, count: 130, height: [5, 13], leaf: snow ? 'needle' : 'broad', ...(snow ? { snow: 0.7 } : {}) }); this.trees('land-hedge', { where: 'behind', from: D * 0.8, to: D * 1.2, count: 120, height: [1.6, 3.6], bare: 0, crown: 'round', leaf: snow ? 'needle' : 'broad', ...(snow ? { snow: 0.7 } : {}) }); this.wooded = was; for (const q of this.noted) if (q.id === 'land-trees' || q.id === 'land-hedge') q.light = 3000;
  }

  /** How light what the picture is of is, and how much darker a wood behind it stands for that. */
  private tone: number | null = null; private dim = 1;
  private tallest = 0; private fringed = false; private wetGrown = false; private palm: TreesSpec | null = null;
  /** Where fresh water meets soil something always grows: reeds in clumps and sedge, where nobody said what, and what stands about it when it was young. */
  private fringe(): void {
    const g = this.ground, w = g.water, c = this.covers[0].kind; if (this.fringed || !w || !['lake', 'pond', 'river', 'stream'].includes(w.kind) || w.ice > 0) return; this.fringed = true; const was = this.wooded, still = w.kind === 'lake' || w.kind === 'pond', dry = c === 'sand';
    if (!this.wetGrown && !['snow', 'stones', 'gravel', 'rock'].includes(c) && g.kind !== 'gorge') { if (still || dry) this.plants('land-reeds', { form: 'reed', where: 'shore', height: [1, 1.8], amount: dry ? 0.7 : 0.45 }); this.plants('land-sedge', { form: 'tuft', where: 'shore', height: [0.35, 0.8], color: dry ? ['#6d8a34', '#93a24a'] : ['#6a8136', '#8d9a4b'], amount: dry ? 1 : 0.7 }); for (const q of this.noted) if (q.id === 'land-reeds' || q.id === 'land-sedge') q.light = 9000; }
    if (this.palm && still) { const h = this.palm.height, t = Array.isArray(h) ? (h[0] + h[1]) / 2 : typeof h === 'number' ? h : 9; const { at: _at, along: _along, height: _h, bare: _b, width: _w, from: _f, to: _t, each: _e, amount: _a, ...like } = this.palm; this.trees('land-young', { ...like, height: [0.16 * t, 0.42 * t], bare: 0.12, where: 'shore', count: 9 }); } this.wooded = was;
  }

  private handle(id: string): Grown { const g = new THREE.Group(); g.name = id.toLowerCase(); return Object.assign(g, { at: [], perches: [] }); }
  /** What a picture can be of: a wood, a field of flowers or strewn rocks are not framed but looked over, as the land they are on is. */
  subjects(list: (THREE.Object3D | string)[]): (THREE.Object3D | string)[] { const areas = new Set(this.noted.map(q => q.id.toLowerCase())), left = list.filter(o => !areas.has(typeof o === 'string' ? o.toLowerCase() : o.name)); if (left.length === list.length || !this.mesh) return list; if (left.length) return left; this.lent.note(`put right: a picture of "${typeof list[0] === 'string' ? list[0] : list[0].name}", which is set out over the land, is a view over the land: subject: 'land' is used`); return [this.mesh]; }
  /** Trees and bushes: one or a few where they are said to be, built at once; a wood of them noted, and made when the camera is known. */
  trees(id: string, given: TreesSpec): Grown {
    const k = kindOf(id, given, this.seed + this.noted.length * 13 + this.stood.length * 7 + 1), out = this.handle(id);
    if (k.single && k.place.spots.length <= 4) {
      const parts: THREE.Object3D[] = []; let d: Dress | undefined; k.place.spots.forEach(([x, z], i) => { const t = lone(k, i, this.air, d); d = t.dress; const y = this.ground ? this.ground.height(x, z) : 0, n = k.place.spots.length > 1 ? `${id}-${i + 1}` : id, own: THREE.Object3D[] = [], add = (name: string, g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = this.lent.part(name, g, m); mesh.position.set(x, y, z); mesh.updateMatrixWorld(true); GROWN.add(mesh); SCATTER.add(mesh); own.push(mesh); }; add(`${n}-wood`, t.tree.wood.geometry(), t.dress.wood); if (t.tree.leaf.triangles) add(`${n}-leaves`, t.tree.leaf.geometry(), t.dress.leaf); this.asked.push({ x, z, y }); for (const m of own) this.stood.push({ group: m, x, z, y, r: t.tree.wide / 2, trunk: 0.02 * t.tree.tall, low: k.low }); parts.push(...own); out.at.push([x, y, z]); for (const q of t.tree.perch) out.perches.push({ at: [q.at[0] + x, q.at[1] + y, q.at[2] + z], way: q.way }); });
      return Object.assign(this.lent.assembly(id, parts), { at: out.at, perches: out.perches });
    }
    if ((k.tall[0] + k.tall[1]) / 2 > 3.5 && k.place.from < 60) { this.wooded = true; if (!/^land-/.test(id) && k.place.from < 40) this.tallest = Math.max(this.tallest, 0.5 * (k.tall[0] + k.tall[1]) * 1.04); } if (k.bears === 'palm' && !/^land-/.test(id)) this.palm = given;
    this.noted.push({ id, make: (budget, salt) => { const w = wood(this, k, this.lent.renderer, budget, salt, this.lean); for (const q of w.pieces) { const m = q.material as THREE.MeshStandardMaterial, was = (m.userData.armatureOwnColor ??= m.color.toArray()) as RGB; m.color.setRGB(...times(was, this.dim)); } this.group(id, w.pieces.map(q => this.put(q.name, q.geometry, q.material, false, q.casts, q.open))); for (const q of w.stood) { this.taken.add(q.x, q.z, q.trunk); this.canopy.push({ x: q.x, z: q.z, r: q.r, dark: 0.34 }); } return took(w.pieces); } }); return out;
  }

  /** What the camera sees, as far as it matters for what is made. */
  private eyeOf(c: THREE.PerspectiveCamera): Eye { c.updateMatrixWorld(true); const p = c.getWorldPosition(new THREE.Vector3()), d = c.getWorldDirection(new THREE.Vector3()), l = Math.hypot(d.x, d.z) || 1e-6, tan = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2) / (c.zoom || 1); return { at: [p.x, p.y, p.z], way: [d.x / l, d.z / l], up: d.y, tan, wide: tan * Math.max(1.75, c.aspect || 1) }; }

  /** A mesh of the place under its own name; made again, it takes the place of the one before. */
  private put(name: string, g: THREE.BufferGeometry, m: THREE.Material, land: boolean, casts: boolean, open = false): THREE.Mesh {
    let mesh = this.made.get(name); if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; mesh.material = m; mesh.visible = true; } else { mesh = this.lent.part(name, g, m); this.made.set(name, mesh); } (land ? LAID : SCATTER).add(mesh); GROWN.add(mesh); STREWN.add(mesh); mesh.userData.armatureLight = !casts; if (open) this.unshaded.add(mesh); return mesh;
  }
  /** The colours of the rock of this land. */
  private rockTones(): [RGB, RGB] { const g = this.ground as Ground | undefined, r = this.spec.rock, l = Array.isArray(r) ? r.map(c => lin(c)) : typeof r === 'string' ? [lin(r)] : [lin(g && (g.kind === 'gorge' || g.far?.kind === 'mesas') ? '#a4663f' : '#8b857b')]; return [l[0], l[1] ?? mixed(times(l[0], 0.72), l[0], 0.25)]; }
  /** Rocks: one or a few where they are said to be, or strewn over the land. */
  rocks(id: string, given: RocksSpec): Grown {
    this.rocky = true;
    const k = rockKind(id, given, this.seed + this.noted.length * 17 + this.stood.length * 5 + 3, this.rockTones()), out = this.handle(id), skin = () => rockSkin(k, this.air, this.seed, this.ground?.water?.level);
    if (k.single && k.place.spots.length <= 6) { const m = skin(), parts: THREE.Object3D[] = []; k.place.spots.forEach(([x, z], i) => { const q = lonely(k, i), y = this.ground ? this.ground.height(x, z) : 0, mesh = this.lent.part(k.place.spots.length > 1 ? `${id}-${i + 1}` : `${id}-rock`, q.heap.geometry(), m); mesh.position.set(x, y, z); mesh.updateMatrixWorld(true); GROWN.add(mesh); SCATTER.add(mesh); parts.push(mesh); this.asked.push({ x, z, y }); this.stood.push({ group: mesh, x, z, y, r: 0, trunk: q.r * 0.72, low: 0 }); out.at.push([x, y, z]); out.perches.push({ at: [x, y + q.top, z], way: [0, 1, 0] }); }); return Object.assign(this.lent.assembly(id, parts), { at: out.at, perches: out.perches }); }
    this.noted.push({ id, make: (budget, salt) => { const w = strewn(this, k, Math.min(budget, 60_000), salt); if (w.heap.triangles) this.group(id, [this.put(`${id}-rocks`, w.heap.geometry(), skin(), false, true)]); for (const q of w.stood) this.taken.add(q.x, q.z, q.r); return w.heap.triangles; } }); return out;
  }
  /** Plants of one kind: one or a few where they are said to be, up something, or over the land. A bush is grown as a tree is, from the ground. */
  plants(id: string, given: PlantsSpec): Grown {
    const o: PlantsSpec = given && typeof given === 'object' ? given : {}, k = plantKind(id, o, this.seed + this.noted.length * 19 + this.stood.length * 3 + 5), out = this.handle(id); if (['reed', 'tuft', 'pads'].includes(k.form) && (k.place.where === 'shore' || k.place.where === 'water')) this.wetGrown = true;
    if (k.form === 'bush') { const mid = (k.tall[0] + k.tall[1]) / 2; return this.trees(id, { leaf: 'broad', crown: 'round', height: k.tall, width: k.wide, bare: 0.03, stems: Math.min(9, k.stems), trunk: 0.03 * mid, density: Math.min(1, k.density + 0.15), droop: k.droop, color: k.tints.map(c => `#${new THREE.Color(...c).getHexString()}`), leafSize: o.leafSize ?? clamp(0.045 * mid + 0.012, 0.015, 0.09), leafShape: k.shape, bark: 'smooth', barkColor: '#6b5a48', from: o.from ?? 2.5, to: o.to ?? 60, ...(o.flower === undefined ? {} : { blossom: Array.isArray(o.flower) ? o.flower[0] : o.flower }), ...(o.snow === undefined ? {} : { snow: o.snow }), ...Object.fromEntries((['at', 'along', 'where', 'count', 'each', 'amount', 'seed'] as const).filter(q => o[q] !== undefined).map(q => [q, o[q]])) }); }
    // What grows in water is made when its depth is known; on a rock or a post it is laid over that as far up as the tide comes.
    if (isWeed(k.form)) { const on = o.on; this.noted.push({ id, late: on !== undefined && on !== null, make: (budget, salt) => { let pieces: Piece[]; if (on !== undefined && on !== null) { const name = typeof on === 'string' ? on.toLowerCase() : '', thing = on instanceof THREE.Object3D ? (on.parent || (on as THREE.Mesh).isMesh ? on : this.made.get(`${on.name}-rocks`) ?? null) : this.lent.scene.getObjectByName(name) ?? this.made.get(`${name}-rocks`) ?? null; if (!thing) { this.lent.note(`put right: plants "${id}": on is what it grows on, a part or the id of one; there is none, and it lies on the shore`); k.place.where = 'shore'; pieces = weeds(this, k, Math.min(budget, 60_000), salt).pieces; } else { const e = this.eye.at, at = new THREE.Box3().setFromObject(thing).getCenter(new THREE.Vector3()), h = drape(k, thing, this.surface(at.x, at.z) ?? this.ground.water?.level ?? null, Math.min(budget, 60_000), (x, z) => Math.hypot(x - e[0], z - e[2]) < 26); pieces = h.triangles ? [{ name: `${id}-plants`, geometry: h.geometry(), material: weedSkin(this.air), casts: true }] : []; } } else { const w = weeds(this, k, Math.min(budget, 70_000), salt); pieces = w.pieces; for (const q of w.stood) this.taken.add(q.x, q.z, q.r); } this.group(id, pieces.map(q => this.put(q.name, q.geometry, q.material, false, q.casts, q.open))); return took(pieces); } }); return out; }
    const target = o.on === undefined || o.on === null ? null : o.on instanceof THREE.Object3D ? o.on : typeof o.on === 'string' ? this.lent.scene.getObjectByName(o.on.toLowerCase()) ?? null : null;
    if (k.form === 'vine' || target) { if (!target) { this.lent.note(`plants "${id}": a vine climbs something: give it on: a part, an assembly or the id of one; without it there is nothing to climb and it is left out`); return out; } const h = climb(k, target); if (h.triangles) { const m = this.lent.part(`${id}-vine`, h.geometry(), plantSkin(k, this.air)); GROWN.add(m); SCATTER.add(m); STREWN.add(m); this.climbers.add(m); return Object.assign(this.lent.assembly(id, [m]), { at: out.at, perches: out.perches }); } return out; }
    // A handful close about the middle is a thing of its own, that a picture can be of.
    if (!k.single && k.place.count !== null && k.place.count <= 14 && k.place.to <= 3 && (k.place.where === 'around' || k.place.where === 'near')) { const r = seeded(k.seed + 71); k.single = true; for (let i = 0; i < 400 && k.place.spots.length < k.place.count; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * Math.min(k.place.to, Math.sqrt(k.place.count) * k.wide * 1.15), x = Math.sin(a) * d, z = Math.cos(a) * d; if (k.place.spots.every(q => Math.hypot(q[0] - x, q[1] - z) > k.wide * 0.8)) k.place.spots.push([x, z]); } }
    if (k.single && k.place.spots.length <= 14) { const m = plantSkin(k, this.air), parts: THREE.Object3D[] = []; k.place.spots.forEach(([x, z], i) => { const h = growPlant(k, 0, k.seed * 7 + i * 5 + 1), wet = k.form === 'pads' && this.ground?.water, y = wet ? this.ground.water!.level : this.ground ? this.ground.height(x, z) : 0, mesh = this.lent.part(k.place.spots.length > 1 ? `${id}-${i + 1}` : `${id}-plant`, h.geometry(), m), b = h.reach(); mesh.position.set(x, y, z); mesh.updateMatrixWorld(true); GROWN.add(mesh); SCATTER.add(mesh); parts.push(mesh); if (!wet) this.stood.push({ group: mesh, x, z, y, r: 0, trunk: k.solid || k.form === 'rosette' ? b.r * 0.6 : 0.02, low: 0 }); out.at.push([x, y, z]); if (!wet) this.asked.push({ x, z, y }); const heads = [...h.heads].sort((p, q) => q.at[1] - p.at[1]); if (heads.length) for (const q of heads) out.perches.push({ at: [x + q.at[0], y + q.at[1], z + q.at[2]], way: q.way }); else out.perches.push({ at: [x, y + b.top, z], way: [0, 1, 0] }); }); return Object.assign(this.lent.assembly(id, parts), { at: out.at, perches: out.perches }); }
    this.noted.push({ id, make: (budget, salt) => { const w = plot(this, k, this.lent.renderer, Math.min(budget, 70_000), salt); this.group(id, w.pieces.map(q => this.put(q.name, q.geometry, q.material, false, q.casts, q.open))); for (const q of w.stood) this.taken.add(q.x, q.z, q.r); return took(w.pieces); } }); return out;
  }
  private readonly unshaded = new Set<THREE.Object3D>();
  /** Where the height of the ground was asked for, or something single was stood that others may sit on: it is kept there. */
  private asked: { x: number; z: number; y: number }[] = [];
  private readonly climbers = new Set<THREE.Object3D>();
  /** What was set out in one call is one thing, by the name it was given. */
  private readonly groups = new Map<string, THREE.Group>();
  private blooms = 0; private petalled = 0; /** Where flowers were set, each call a circle. */ private readonly beds: { x: number; z: number; r: number }[] = []; private readonly loose: { id: string; group: THREE.Object3D; x: number; y: number; z: number; tall: number; potted: boolean }[] = []; private readonly vases = new Map<THREE.Object3D, Vessel>();
  /** The mouth of what a bunch is put in, by its own points: how wide it is inside at its upper edge, and how far down it goes. Bunches in one vase share it. */
  private vessel(id: string, given: unknown): Vessel | null {
    const o = given instanceof THREE.Object3D ? given : typeof given === 'string' ? this.lent.scene.getObjectByName(given.toLowerCase()) ?? null : null; if (!o) { this.lent.note(`put right: flower "${id}": in is the vase or pot it stands in, a part or the id of one; there is none, and it stands on the ground`); return null; }
    const had = this.vases.get(o); if (had) return had; o.updateWorldMatrix(true, true); const v = new THREE.Vector3(), all: V3[] = []; o.traverse(q => { const m = q as THREE.Mesh, P = m.isMesh ? m.geometry?.getAttribute('position') : null; if (P) for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); all.push([v.x, v.y, v.z]); } }); if (!all.length) return null; const top = all.reduce((a, p) => Math.max(a, p[1]), -Infinity), low = all.reduce((a, p) => Math.min(a, p[1]), Infinity), tall = top - low, rim = all.filter(p => p[1] > top - 0.05 * tall), mid = rim.reduce((a, p) => [a[0] + p[0] / rim.length, a[1] + p[2] / rim.length], [0, 0]), far = rim.reduce((a, p) => Math.max(a, Math.hypot(p[0] - mid[0], p[2] - mid[1])), 0);
    // Its opening is as wide as a line across it finds it, a little under the edge; a pot is widest at its edge and not tall, and has earth in it; glass has none.
    const ray = new THREE.Raycaster(), hits: number[] = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ray.set(new THREE.Vector3(mid[0], top - 0.06 * tall, mid[1]), new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); const h = ray.intersectObject(o, true)[0]; if (h && h.distance > 0.15 * far) hits.push(h.distance); } hits.sort((a, b) => a - b); const wide = hits.length > 5 ? hits[Math.floor(hits.length / 3)] : 0.76 * far, body = all.reduce((a, p) => Math.max(a, Math.hypot(p[0] - mid[0], p[2] - mid[1])), 0); let glass = false; o.traverse(q => { for (const m of [(q as THREE.Mesh).material].flat()) if (m && ((m as THREE.MeshPhysicalMaterial).transmission > 0.2 || (m.transparent && m.opacity < 0.8))) glass = true; });
    const out: Vessel = { at: [mid[0], top, mid[1]], r: Math.max(0.004, wide * 0.94), deep: 0.86 * tall, had: 0, soil: !glass && far > 0.055 && far > 0.78 * body && tall < 3 * far ? top - 0.1 * tall : null }; this.vases.set(o, out); return out;
  }
  /** What stands where a flower was set and is no larger than a pot: open above, the flower is in it; closed, it grows out of the top of it. */
  private potAt(x: number, z: number, tall: number, high: number | null): { thing: THREE.Object3D; open: boolean; top: number } | null {
    const own = new Set<THREE.Object3D>([...this.made.values(), ...this.groups.values(), ...this.stood.map(q => q.group), ...this.climbers, ...this.hung, ...this.loose.map(q => q.group), ...(this.mesh ? [this.mesh] : [])]), ray = new THREE.Raycaster(), box = new THREE.Box3(), s = new THREE.Vector3(); let best: { thing: THREE.Object3D; open: boolean; top: number } | null = null, least = Infinity;
    const look = (o: THREE.Object3D, deep: number): void => { if (own.has(o) || LIVES.has(o) || HORIZON.has(o) || COUNTRY.has(o) || !o.visible || (o as THREE.Light).isLight || (o as THREE.Camera).isCamera) return; box.setFromObject(o); if (box.isEmpty()) return; box.getSize(s); const wide = Math.max(s.x, s.z); if (deep < 2 && !(o as THREE.Mesh).isMesh && (wide > 1.2 || s.y > 1.2)) { for (const c of o.children) look(c, deep + 1); return; }
      if (wide > Math.max(0.6, 0.9 * tall) || s.y < 0.3 * wide || s.y > 1.2 || wide > least || Math.abs(x - (box.min.x + box.max.x) / 2) > 0.42 * s.x || Math.abs(z - (box.min.z + box.max.z) / 2) > 0.42 * s.z || (high !== null && (high < box.min.y - 0.01 || high > box.max.y + 0.03))) return; ray.set(new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 0.01, (box.min.z + box.max.z) / 2), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(o, true)[0]; least = wide; best = { thing: o, open: !h || h.point.y < box.max.y - 0.3 * s.y, top: h ? h.point.y : box.max.y }; };
    this.lent.scene.updateMatrixWorld(true); for (const o of this.lent.scene.children) look(o, 0); return best;
  }
  /** A place beside what is there already, not before it, for a flower of which nobody said where. */
  private beside(r: number): V2 {
    const boxes: THREE.Box3[] = []; for (const o of this.lent.scene.children) if (o.visible && !HORIZON.has(o) && !COUNTRY.has(o) && !(o as THREE.Light).isLight && !this.made.has(o.name)) { const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()); if (!b.isEmpty() && Math.max(s.x, s.z) < 2.5) boxes.push(b.expandByScalar(0.6 * r)); }
    const free = (x: number, z: number): boolean => this.beds.every(b => Math.hypot(b.x - x, b.z - z) > 0.92 * (b.r + r) && !(z > b.z && Math.abs(x - b.x) < 0.8 * (b.r + r) && z - b.z < 12 * (b.r + r))) && (this.beds.length > 0 || boxes.every(b => x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z)); for (let i = 0; i < 400; i++) { const d = 1.1 * r * Math.sqrt(i), a = i * 2.39996 + 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d; if (free(x, z)) return [x, z]; } return [0, 0];
  }
  /** The earth in a pot, a little higher in the middle. */
  private earth(id: string, v: Vessel, seed: number): THREE.Mesh {
    v.full = true; const h = new Heap(), n = 18, r = v.r * 1.03, y = v.soil!, tone = lin('#3d2f22'), bump = seeded(seed), mid = h.at(v.at[0], y + 0.05 * r, v.at[2], 0, 1, 0, 0, 0, ...tone), rings = [0.4, 0.75, 1].map((q, j) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k2 = 0.7 + 0.6 * bump(); return h.at(v.at[0] + Math.cos(a) * r * q, y + (0.05 - 0.05 * q * q) * r + 0.03 * r * (bump() - 0.5) * (j < 2 ? 1 : 0), v.at[2] + Math.sin(a) * r * q, 0.3 * (bump() - 0.5), 1, 0.3 * (bump() - 0.5), 0, 0, tone[0] * k2, tone[1] * k2, tone[2] * k2); })); for (let i = 0; i < n; i++) { const e = (i + 1) % n; h.tri(mid, rings[0][e], rings[0][i]); for (let j = 0; j < 2; j++) h.quad(rings[j][i], rings[j][e], rings[j + 1][e], rings[j + 1][i]); }
    const m = this.lent.part(`${id}-soil`, h.geometry(), plainMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }, this.air)); GROWN.add(m); return m;
  }
  /** A pot made after the flower that stands in it gets its earth when all is there. */
  private pots(): void {
    for (const f of this.loose) { if (f.potted) continue; const pot = this.potAt(f.x, f.z, f.tall, f.y); if (!pot?.open) continue; f.potted = true; const v = this.vessel(f.id, pot.thing); if (!v || v.soil === null || v.full) continue; if (f.y > v.soil - 0.5 * v.deep) v.soil = Math.min(v.at[1] - 0.02 * v.deep, Math.max(f.y + 0.004, v.soil - 0.2 * v.deep)); f.group.add(this.earth(f.id, v, this.seed + 5)); }
  }
  /** A flower to be seen from close by, a bunch in a vase or a bed (flower.ts). It is there at once, for an insect or a bird to come to. */
  flower(id: string, given: FlowerSpec): Flower {
    const g = this.ground as Ground | undefined, k = flowerKind(id, given, this.lent.seed + 11 + 23 * this.blooms++), room = k.count > 1 ? 0.5 * (k.spread || Math.max(0.9 * k.look.size * Math.sqrt(k.count), 0.1 * k.tall)) + 0.5 * k.look.size : Math.max(0.6 * k.look.size, 0.13 * k.tall); let vase = given?.in ? this.vessel(id, given.in) : null, held = false;
    if (!vase) { const pot = this.potAt(k.at[0], k.at[1], k.tall, k.high), name = pot?.thing.name || 'what stands there'; if (pot?.open) { vase = this.vessel(id, pot.thing); if (vase) this.lent.note(`put right: flower "${id}" was set where ${name} stands and is put in it (in: '${name}')`); } else if (pot && k.high === null) { k.high = pot.top; held = true; this.lent.note(`put right: flower "${id}" was set where ${name} stands and grows out of the top of it`); } else if (given?.at === undefined && (this.beds.length || k.count === 1)) { k.at = this.beside(room); if (Math.hypot(k.at[0], k.at[1]) > 1e-6) this.lent.note(`put right: flower "${id}": nothing is said of where it stands, and the middle is taken; it stands beside at: [${k.at.map(v => v.toFixed(2)).join(', ')}]`); } }
    // In a pot it stands upright in the earth, in a vase it leans out of the neck.
    const potted = vase?.soil != null ? vase : null; if (potted) { k.at = [potted.at[0], potted.at[2]]; k.high = potted.soil; k.spread = k.count > 1 ? Math.min(k.spread || Infinity, 1.1 * potted.r) : 0; } if (!vase) this.beds.push({ x: k.at[0], z: k.at[1], r: room }); const wet = !vase && k.high === null ? this.waterAt(k.at[0], k.at[1]) : null, floats = !!wet && wet.top - wet.bed > 0.03; held ||= k.high !== null && k.high > (g ? g.height(k.at[0], k.at[1]) : 0) + 0.03; const b = grow(k, (x, z) => (g ? g.height(x, z) : 0), potted ? null : vase, clamp(150_000 - this.petalled, 24_000, 92_000), (x, z) => this.waterAt(x, z)?.top ?? null), parts: THREE.Mesh[] = [], add = (name: string, h: { triangles: number; geometry(): THREE.BufferGeometry }, m: () => THREE.Material, thin: boolean): void => { if (!h.triangles) return; const mesh = this.lent.part(`${id}-${name}`, h.geometry(), m()); if (thin) GROWN.add(mesh); parts.push(mesh); }; if (vase) vase.had += k.count; this.petalled += b.petals.triangles + b.leaves.triangles + b.stems.triangles + b.heart.triangles;
    add('stem', b.stems, () => plainMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }, this.air), true); add('petals', b.petals, () => thinMaterial({ veins: veinsOf('petal', k.seed), through: 0.8, rough: 0.6, relief: 0.004 * b.size, sheen: 0.08 }, this.air), true);
    add('leaves', b.leaves, () => thinMaterial({ veins: veinsOf(b.leafy === 'strap' ? 'strap' : 'leaf', k.seed), through: 0.7, rough: 0.5, relief: 0.01 * k.folk.long }, this.air), true); add('heart', b.heart, () => plainMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }, this.air), true);
    if (potted && !potted.full) parts.push(this.earth(id, potted, k.seed));
    const group = this.lent.assembly(id, parts); /* The land keeps to what it was here, or the flower would go up or down with it after its picture was set up, and what sits on it would not. */ if (!vase && !held && !floats && g && !this.grown && room < 0.3) this.asked.push({ x: k.at[0], z: k.at[1], y: b.feet.reduce((a, q) => a + q[1] / b.feet.length, 0) }); this.loose.push({ id, group, x: k.at[0], y: b.feet[0][1], z: k.at[1], tall: k.tall, potted: !!vase }); if (vase || held) this.hung.add(group); else if (g) this.stood.push({ group, x: k.at[0], z: k.at[1], y: floats ? wet!.top : g.height(k.at[0], k.at[1]), floats, r: 0, trunk: Math.max(0.02, k.count > 1 ? 0.2 * (k.spread || k.tall) : 0), low: 0 }); if (!vase) { const low = Math.min(...parts.filter(p => /-(petals|heart)$/.test(p.name)).map(p => { p.geometry.computeBoundingBox(); return p.geometry.boundingBox!.min.y; })); if (Number.isFinite(low)) group.userData.armatureFrameLow = low - 0.85 * b.size; } return Object.assign(group, { places: b.places, perches: Object.entries(b.places).filter(([n]) => n.startsWith('head')).map(([, at]) => ({ at })), feet: b.feet });
  }
  private readonly boughs: { id: string; b: Bough }[] = []; private readonly hung = new Set<THREE.Object3D>();
  /** A branch that carries something, a log that lies, a stump (bough.ts). It is there at once, for others to stand on; the trunk it grows from is made when it is known what is seen of it. */
  branch(id: string, given: BranchSpec): Branch {
    const g = this.ground as Ground | undefined, b = bough(id, given, this.lent.seed + 3 + 17 * this.boughs.length, (x, z) => (g ? g.height(x, z) : 0)), size = b.thick(0.5), parts: THREE.Mesh[] = [], add = (name: string, h: { triangles: number; geometry(): THREE.BufferGeometry }, m: () => THREE.Material, light = false): void => { if (!h.triangles) return; const mesh = this.lent.part(`${id}-${name}`, h.geometry(), m()); if (light) { SOFT.add(mesh); GROWN.add(mesh); } parts.push(mesh); };
    add('wood', b.wood, () => barkMaterial(b.kind.bark, {}, this.air, b.kind.seed % 7)); add('twigs', b.twig, () => barkMaterial('smooth', {}, this.air, 1), true); add('moss', b.soft, () => leafMaterial({ rough: 0.95, through: 0.3, soft: 0.5 }, this.air), true); add('snow', b.snow, () => plainMaterial({ vertexColors: true, roughness: 0.78 }, this.air), true);
    add('leaves', b.leaves, () => (b.kind.bears === 'needle' ? leafMaterial({ rough: 0.55, through: 0.3, soft: 0.3 }, this.air) : thinMaterial({ veins: veinsOf('leaf', b.kind.seed), through: 0.75, rough: 0.52, relief: 0.012 * b.kind.leafSize }, this.air)), true); add('blossom', b.bloom, () => thinMaterial({ veins: veinsOf('petal', b.kind.seed), through: 0.7, rough: 0.6, relief: 0.0002 }, this.air), true);
    const group = this.lent.assembly(id, parts), hangs: THREE.Object3D[] = [], stands = b.kindOfIt !== 'branch', places: Record<string, V3> = { top: b.top(0.5), start: b.top(0.05), end: b.top(0.95) }; if (stands && g) { const p = b.top(0.5); this.stood.push({ group, x: p[0], z: p[2], y: g.height(p[0], p[2]), r: 0, trunk: Math.max(size, 0.3), low: 0 }); } else if (!stands) { this.boughs.push({ id, b }); if (b.far.triangles) { const m = this.lent.part(`${id}-far`, b.far.geometry(), barkMaterial(b.kind.bark, {}, this.air, b.kind.seed % 7)); for (const s of [SCATTER, GROWN, STREWN]) s.add(m); hangs.push(m); } hangs.push(group); for (const o of hangs) this.hung.add(o); }
    return Object.assign(group, { places, at: (u: number) => b.top(Number.isFinite(u) ? u : 0.5), hangs });
  }
  /** The trunks of the branches that were said: as much of one as is seen, or a whole tree where that is. */
  private trunks(c: THREE.PerspectiveCamera): void {
    c.updateMatrixWorld(true); const eye = this.eyeOf(c), lie = (x: number, z: number) => (this.ground as Ground | undefined)?.height(x, z) ?? 0; for (const { id, b } of this.boughs) {
      const q = b.root, p = new THREE.Vector3(...q.at).project(c), dx = q.at[0] - eye.at[0], dz = q.at[2] - eye.at[2], deep = dx * eye.way[0] + dz * eye.way[1]; if (q.side === 'none' || (q.side === 'far' && (deep < 0.05 || Math.abs(p.x) > 1.12 || Math.abs(p.y) > 1.3))) continue; const over = eye.at[1] + Math.max(0.1, deep) * Math.tan(Math.asin(clamp(eye.up, -0.99, 0.99)) + Math.atan(eye.tan)) - q.at[1] + 0.6;
      if (over < 7) { const m = this.put(`${id}-trunk`, trunkOf(b, lie(q.at[0], q.at[2]), Math.max(0.8, over), this.seed).geometry(), barkMaterial(b.kind.bark, {}, this.air, b.kind.seed % 7), false, true); this.group(`${id}-tree`, [m]); continue; }
      const R = q.trunk, tall = Math.max(9, q.at[1] - lie(q.at[0], q.at[2]) + 7), k = kindOf(`${id}-tree`, { leaf: b.kind.bears === 'bare' ? 'bare' : b.kind.bears, height: tall, trunk: Math.min(2 * R, 0.06 * tall), bare: clamp((q.at[1] + 1.2) / tall, 0.1, 0.8), bark: b.kind.bark, leafShape: b.kind.shape, color: b.kind.leaves.map(v => `#${new THREE.Color(...v).getHexString()}`), at: [q.at[0] - q.way[0] * R * 0.7, q.at[2] - q.way[2] * R * 0.7] }, this.seed + 5), t = lone(k, 0, this.air), at = k.place.spots[0], y = lie(at[0], at[1]);
      this.group(`${id}-tree`, [this.put(`${id}-tree-wood`, t.tree.wood.geometry().translate(at[0], y, at[1]), t.dress.wood, false, true), ...(t.tree.leaf.triangles ? [this.put(`${id}-tree-leaves`, t.tree.leaf.geometry().translate(at[0], y, at[1]), t.dress.leaf, false, true)] : [])]);
    }
  }
  private group(id: string, parts: THREE.Mesh[]): void { if (!parts.length) return; const g = this.groups.get(id); if (!g) this.groups.set(id, this.lent.assembly(id, parts)); else for (const p of parts) if (p.parent !== g) g.add(p); }
  /** What the program put here itself: whole assemblies, and parts that stand alone. */
  private others(): THREE.Object3D[] {
    const mine = new Set<THREE.Object3D>([...this.made.values(), ...this.groups.values(), ...(this.mesh ? [this.mesh] : []), ...this.stood.map(q => q.group), ...this.climbers]), out: THREE.Object3D[] = []; for (const o of this.lent.scene.children) { if (mine.has(o) || (o as THREE.Light).isLight || HORIZON.has(o) || o.userData.armatureAloft) continue;   // what hangs in the air or in the water asks nothing of the ground
      let any = false; o.traverse(x => { if ((x as THREE.Mesh).isMesh && !isBackdropMesh(x) && !mine.has(x)) any = true; }); if (any) out.push(o); } return out;
  }
  /** Before anything is framed: what stands or grows needs land under it, and there is one ground, not two. */
  settle(): void {
    const scene = this.lent.scene; if (!this.mesh && this.noted.length) { let floor = false, kind: string | undefined, color: string | undefined; scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || floor) return; if (HORIZON.has(m)) { const s = (m.material as THREE.Material)?.userData?.armatureSurface as { kind?: string; opts?: { color?: THREE.ColorRepresentation } } | undefined; kind = s?.kind; if (s?.opts?.color !== undefined) color = `#${new THREE.Color(s.opts.color).getHexString()}`; return; } if (GROWN.has(m)) return; const b = new THREE.Box3().setFromObject(m), q = b.getSize(new THREE.Vector3()); if (q.x > 7 && q.z > 7 && q.y < 0.5 * Math.min(q.x, q.z) && Math.abs(b.max.y) < 0.3 + 0.5 * q.y) floor = true; }); if (!floor) { mended(`land() was not called, and what grows needs ground: land({ cover: '${kind ?? 'grass'}' }) is used`); this.land({ relief: 'level', cover: { kind: (kind ?? 'grass') as CoverKind, ...(color ? { color } : {}) } }); } }
    if (this.mesh) for (const o of [...scene.children]) if (HORIZON.has(o)) scene.remove(o);
    // What has fallen from a sea cliff lies in the surf at its foot.
    const g = this.ground as Ground | undefined; if (g?.kind === 'headland' && g.water?.kind === 'sea' && !this.rocky && !this.noted.some(q => q.id === 'land-foot')) { this.rocks('land-foot', { shape: 'boulder', sharp: 0.65, tall: 0.75, size: [0.6, clamp(0.15 * g.tall, 1, 6)], where: 'shore', to: 90, amount: 0.55 }); this.rocky = false; }
  }
  /** The surface of the water at a place and the bed under it, before either is drawn: what wades or swims there is set by it. */
  /** How high the water stands at a place: the land's own, or that which the whole scene lies under. */
  surface(x: number, z: number): number | null { return this.waterAt(x, z)?.top ?? this.lent.outdoor().sea?.top ?? null; }
  private line: Waterline | null = null;
  /** Where what stands in the water or swims in it meets the surface. What lives stirs it; what swims goes the way it faces. */
  waterline(): Waterline | null {
    const w = this.ground?.water; this.line = null; this.air.wet.value.z = 0; if (!w || w.kind === 'flood' || w.kind === 'puddles' || w.kind === 'fall') return null; const list: Bather[] = [], b = new THREE.Box3(), c = new THREE.Vector3(); for (const o of [...this.others(), ...this.stood.filter(q => !q.floats).map(q => q.group), ...[...this.made].filter(([n]) => /-rocks$/.test(n)).map(([, m]) => m)]) { b.setFromObject(o); if (b.isEmpty() || b.min.y > w.level || b.max.y < w.level) continue; b.getCenter(c); const own = this.made.has(o.name), lives = LIVES.has(o); if (!own && ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => w.edge(c.x + (p * (b.max.x - b.min.x)) / 2, c.z + (q * (b.max.z - b.min.z)) / 2) < 0)) continue; const deep = b.min.y > this.ground.height(c.x, c.z) + 0.02, facing = o.userData.armatureFacing as number | undefined; list.push({ thing: o, life: lives ? 1 : deep && !own ? 0.7 : 0.25, swims: lives && deep && facing !== undefined && b.max.y - w.level < 0.75 * (b.max.y - b.min.y) ? (facing * Math.PI) / 180 : null }); }
    this.line = waterline(list, w.level); if (this.line && list.some(q => q.life > 0.25 || !this.made.has(q.thing.name))) this.air.wet.value.set(w.level, 0.07 + 0.05 * w.waves, 1); return this.line;
  }
  waterAt(x: number, z: number): { top: number; bed: number } | null { const w = this.ground?.water; return w && w.edge(x, z) < 0 ? { top: w.level, bed: Math.min(w.level, this.ground.height(x, z)) } : null; }
  /** The ground comes up, or goes down, to a height at a place: where something wades there is a shallow. */
  meetAt(x: number, z: number, y: number): void { this.asked.push({ x, z, y }); }
  /** Hills under what stands high: the land itself rises there. */
  private readonly hills: Pad[] = [];
  hill(p: Pad): void { this.hills.push(p); }
  /** What the picture is of, if that is something in the place and not the place itself. */
  private about(): THREE.Object3D[] { const own = new Set<THREE.Object3D>([...this.groups.values(), ...this.made.values(), ...(this.mesh ? [this.mesh] : [])]); return this.lent.subject().filter(o => !own.has(o)); }
  /** The land comes up or goes down to what was stood on it. */
  private meet(): void {
    // A stone, a tree or a log of the land's own is where the land is already.
    const own = new Set<THREE.Object3D>(this.stood.map(q => q.group)), rooted = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (own.has(p)) return true; let all = o.children.length > 0; for (const c of o.children) if (!own.has(c)) all = false; return all; };
    const g = this.ground, low = new Map<THREE.Object3D, number>(); g.pads.push(...this.hills); for (const f of this.things.feet) low.set(f.of, Math.min(low.get(f.of) ?? Infinity, f.box.min.y)); for (const { of, box: b, tall } of this.things.feet) {
      if (this.hung.has(of) || rooted(of) || b.min.y > low.get(of)! + 0.08 + 0.03 * tall) continue;   // a shutter or a lamp of a house that stands on the ground itself
      const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), y = g.height(c.x, c.z), slack = Math.min(0.4 + 0.25 * tall, 0.02 + 1.5 * Math.max(tall, s.x, s.z)); if (Math.max(s.x, s.z) >= 80 || b.min.y >= y + slack || b.min.y <= y - slack - 0.6) continue;
      // What reaches below the ground it was made for is sunk in it, and no pit is dug; what floats has no ground brought up to it.
      // Under paving that is one thin sheet the ground stays a little lower than under a foot: seen from afar, two sheets a few millimetres apart flicker.
      const at = b.min.y + Math.min(0.012, 0.012 * tall) - (tall < 0.02 && Math.min(s.x, s.z) > 1.5 ? 0.014 : 0), wet = !!g.water && g.water.edge(c.x, c.z) < 0 && at < g.water.level + 0.05, told = this.asked.some(q => Math.hypot(q.x - c.x, q.z - c.z) < Math.max(s.x, s.z) * 0.5 + 0.6) || this.hills.some(q => Math.hypot(q.x - c.x, q.z - c.z) < q.rx); if (wet && at > y + 0.4) continue;
      g.pads.push({ x: c.x, z: c.z, rx: s.x / 2, rz: s.z / 2, y: wet || at >= y ? at : Math.max(at, Math.min(told ? y : 0, y)), soft: clamp(0.5 * Math.max(s.x, s.z), 0.12, 6) });
    }
  }
  /** How many triangles may still be drawn: a page holds a million, everything counted as often as it is drawn (for the picture, for the creases, twice for each
   * shadow, once more in water). */
  private left(): number { return Math.max(60_000, 840_000 - this.drawn(false)); }
  /** How many triangles are drawn, with what grew here or without: once more for the creases, for what is seen through glass and for what is seen in water. */
  private drawn(all: boolean): number {
    const mine = new Set<THREE.Object3D>(all ? [] : this.made.values()), wet = this.ground.water ? 1 : 0; let n = 0, glass = 0; this.lent.scene.traverseVisible(o => { if ([(o as THREE.Mesh).material].flat().some(m => (m as THREE.MeshPhysicalMaterial | undefined)?.transmission)) glass = 1; }); this.lent.scene.traverseVisible(o => {
      const m = o as THREE.Mesh, P = m.geometry?.getAttribute?.('position'); if (!m.isMesh || !P || mine.has(m)) return; const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material | undefined, t = ((m.geometry.index ?? P).count / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1), clear = !!mat?.transparent, back = isBackdropMesh(m);
      n += t * (1 + (clear ? 0 : glass) + (clear || back ? 0 : 1) + (wet && !clear ? 1 : 0) + (m === this.mesh ? (this.steep() ? 2 : 0) : clear || back || m.userData.armatureLight ? 0 : 2)); }); return n;
  }
  /** How many squares the land itself may have: fewer where the scene is full already, more where its steps are what there is to see. */
  private fineness(): number { const g = this.ground, mesh = this.mesh!, was = mesh.visible; mesh.visible = false; const free = this.left(); mesh.visible = was; return Math.round(clamp((free * 0.36) / (2 * (2 + (this.steep() ? 2 : 0) + (g.water ? 1 : 0))), 6000, g.kind === 'terraces' ? 42_000 : g.far ? 27_000 : 17_000)); }
  /** Too much to draw still: what is small throws no shadow then, the pebbles first and the trunks last. */
  private afford(): void { for (const end of ['land-litter', 'land-stones', '-plants', '-leaves', '-rocks', '-wood']) for (const [name, m] of this.made) { if (this.drawn(true) < 850_000) return; if (m.visible && name.endsWith(end)) m.userData.armatureLight = true; } }
  /** What grows on the banks between steps: the plants of either cover, or grass where the fields are wet. Nothing where all is bare earth. */
  get bank(): [RGB, RGB] | null { const g = this.ground; if (g.kind !== 'terraces' || this.spec.rock) return null; const c = this.covers.find(q => q && ['grass', 'meadow', 'lawn', 'moss', 'heath'].includes(q.kind)); return c ? c.tints : g.water?.kind === 'flood' ? [lin('#5f7a34'), lin('#858f45')] : null; }
  /** Whether the land throws shadows on itself that matter: a rolling field does not. */
  private steep(): boolean { return !['level', 'rolling', 'hills', 'slope'].includes(this.ground.kind) || !!this.ground.water?.fall; }
  /** The middle of the place is where its subject stands; without one it is the origin, or, when the eye looks the other way, what it looks at. */
  private middle(eye: Eye, subject: THREE.Box3): V2 { if (!subject.isEmpty()) { const c = subject.getCenter(new THREE.Vector3()); return Math.hypot(c.x, c.z) < 0.6 ? [0, 0] : [c.x, c.z]; } const deep = -eye.at[0] * eye.way[0] - eye.at[2] * eye.way[1], side = Math.abs(eye.at[0] * eye.way[1] - eye.at[2] * eye.way[0]); return deep > 1.5 && side < Math.max(6, deep) ? [0, 0] : [eye.at[0] + eye.way[0] * 12, eye.at[2] + eye.way[1] * 12]; }
  /** The land turns to who looks at it, its middle where its subject stands, with level ground a little wider than that. */
  private facing(eye: Eye, subject: THREE.Box3): void {
    const g = this.ground, mid = g.mid = this.middle(eye, subject); g.bare = subject.isEmpty(); if (this.spec.clear === undefined) g.clear = this.room4(mid);
    this.told2();
    this.told(eye, subject); g.face(Math.atan2(-eye.way[0], -eye.way[1]), mid); g.pads = []; g.sight = []; g.views = []; if (this.moor(eye)) this.told2(); this.span();
  }
  /** How much level ground what stands in the middle needs; on a headland no more than it covers, so that it stands near the brink. */
  private room4(mid: V2): number { const b = new THREE.Box3(); for (const o of this.about()) b.expandByObject(o); if (b.isEmpty()) return 2.5; const x = Math.max(b.max.x - mid[0], mid[0] - b.min.x), z = Math.max(b.max.z - mid[1], mid[1] - b.min.z); return this.ground.kind === 'headland' ? 0.4 + Math.max(x, z) : Math.max(2.5, 0.8 + Math.hypot(x, z)); }
  /** What the ground needs to know of who looks at it. */
  private told(eye: Eye, subject: THREE.Box3): void { const c = subject.isEmpty() ? new THREE.Vector3(this.ground.mid[0], 0, this.ground.mid[1]) : subject.getCenter(new THREE.Vector3()), q = subject.isEmpty() ? 0.3 : Math.max(subject.max.x - subject.min.x, subject.max.z - subject.min.z) * 0.55, deep = (c.x - eye.at[0]) * eye.way[0] + (c.z - eye.at[2]) * eye.way[1]; this.ground.view = deep > 0.2 ? { high: eye.at[1], deep, tan: eye.tan, clear: q } : null; }
  /** Lines from the eye to the nearest water in the picture, across it. */
  private towards(eye: Eye): void {
    const g = this.ground, w = g.water; if (!w || w.kind === 'flood' || w.kind === 'puddles' || w.kind === 'shallows' || g.kind === 'edge' || g.kind === 'headland') return; const from = Math.max(0.5, (g.view?.deep ?? 4) * 1.05), ex = -eye.way[1], ez = eye.way[0]; for (const q of [-0.7, -0.35, 0, 0.35, 0.7]) for (let f = from; f < 260; f *= 1.05) { const a = q * f * eye.tan * 1.12, x = eye.at[0] + eye.way[0] * f + ex * a, z = eye.at[2] + eye.way[1] * f + ez * a; if (w.edge(x, z) > -0.25) continue; if (eye.at[1] > w.level + 0.15) g.views.push({ eye: eye.at, to: [x, w.level + 0.03, z], half: f * eye.tan * 0.22 }); break; }
  }
  private raised = false;
  /** Something stands in the middle of a land that has a cliff and water: it is meant to stand on the cliff. The land becomes a headland under it, its rock towards the viewer and the water at its foot. A beach below a cliff stays one. */
  private raise(): boolean {
    const g = this.ground as Ground | undefined, w = g?.water; if (!g || !this.mesh || this.raised || (g.kind !== 'cliff' && g.kind !== 'edge') || !w || (w.kind !== 'sea' && w.kind !== 'lake') || this.covers[0].kind === 'sand') return false; const b = reachOf(this.about()); if (b.isEmpty() || Math.abs(b.min.y) > 1.2 || w.edge((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) < 0) return false;
    const r = this.spec.relief && typeof this.spec.relief === 'object' ? this.spec.relief : {}, o: WaterSpec = this.spec.water && typeof this.spec.water === 'object' ? this.spec.water : {}, lake = w.kind === 'lake', side = r.side === 'left' || r.side === 'right' ? r.side : undefined; this.raised = true;
    const next = new Ground({ relief: { kind: 'headland', ...(r.height === undefined ? {} : { height: r.height }), ...(side ? { side } : {}) }, water: { kind: 'sea', waves: o.waves ?? (lake ? 0.08 : 0.5), ...(o.clear === undefined ? {} : { clear: o.clear }), ...(o.color || lake ? { color: o.color ?? '#1d4147' } : {}) }, path: this.spec.path, clear: this.spec.clear, far: (this.spec.far === undefined ? this.yonder(this.spec) : this.spec.far) as FarSpec | undefined }, held('land seed', this.spec.seed, 0, 1e6, this.lent.seed)); next.lumps = g.lumps; this.ground = next; if (this.standing) (this.standing as { water: number | null }).water = next.water?.level ?? null;
    this.lent.note(`put right: land relief: a ${g.kind} beside ${lake ? 'a lake' : 'the sea'} with something standing in the middle is a headland: "${this.about()[0]?.name ?? 'it'}" stands on its top, and the rock falls to the water before it (relief: 'headland')`); this.settle(); return true;
  }
  /** Turn a land that has a front and a back to the viewer, before the view to its subject is settled. Says whether it turned. */
  turn(c: THREE.PerspectiveCamera): boolean {
    const up = this.raise(), g = this.ground as Ground | undefined; if (!g || !this.mesh || !this.about().length || !['valley', 'gorge', 'terraces', 'cliff', 'edge', 'headland', 'slope'].includes(g.kind)) return false; const e = this.eyeOf(c), to = Math.atan2(-e.way[0], -e.way[1]), by = Math.abs(((to - g.turned + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); const b = reachOf(this.about()); if (!up && by < 0.12 && !(g.kind === 'headland' && this.spec.clear === undefined && Math.abs(this.room4(this.middle(e, b)) - g.clear) > 0.3)) return false;
    this.facing(e, b); this.things = new Things(); for (const o of this.others()) this.things.add(o); this.meet(); const old = this.mesh.geometry; this.mesh.geometry = stamp(groundMesh((x, z) => g.height(x, z), { ...e, at: [0, 3, 0] }, { fine: 0.09, most: 9000 }), 'terrain', { painted: false }, this.seed); old.dispose(); return true;
  }
  /** Everything that was said, made: once, when it is known where the camera is; again if that has changed. */
  grow(): void {
    this.pots(); const cam = this.lent.camera(); if (!cam || (!this.ground && !this.noted.length)) { if (cam && this.boughs.length) this.trunks(cam); return; } const mark = [...cam.position.toArray(), ...cam.quaternion.toArray(), cam.fov].map(v => v.toFixed(3)).join(); if (this.grown === mark) return; this.grown = mark; this.raise(); { const of = this.about(); this.tone = of.length ? lightOf(of) : null; this.dim = this.tone === null ? 1 : lerp(1, 0.5, smooth(0.22, 0.46, this.tone)); }
    // Without land of its own a wood stands on level ground, which the program laid itself.
    if (!this.ground) { this.ground = new Ground({ relief: { kind: 'level', height: 0 } }, this.seed); this.ground.lumps = { high: 0, wide: 1 }; }
    const g = this.ground; let eye = this.eyeOf(cam); const subject = reachOf(this.about()); this.things = new Things(); this.taken = new Taken(); this.canopy = []; for (const o of this.others()) this.things.add(o);
    g.swell = null; this.facing(eye, subject); if (this.floats.length) { this.things = new Things(); for (const o of this.others()) this.things.add(o); } g.promised = []; for (const q of this.asked) if (Math.abs(g.height(q.x, q.z) - q.y) > 0.002) g.promised.push(q);
    // The land meets what was stood about where the land is, and keeps below the line from the eye to what the picture is of.
    this.meet();
    if (!subject.isEmpty()) { const c = subject.getCenter(new THREE.Vector3()), s = subject.getSize(new THREE.Vector3()); const foot = clamp(g.height(c.x, c.z), subject.min.y, subject.max.y); g.sight.push({ eye: eye.at, to: [c.x, foot + 0.12 * (subject.max.y - foot), c.z], half: Math.max(s.x, s.z) * 0.6 }); const reach = g.out(c.x, c.z) + Math.max(s.x, s.z) * 0.55 + 0.04; this.clear = this.spec.clear === undefined ? reach : Math.max(g.clear, reach); this.tall = subject.max.y; } else { this.clear = this.spec.clear === undefined ? 0.2 : g.clear; this.tall = 1; }
    this.towards(eye); this.carryOn(eye, subject); this.fringe(); for (const q of this.asked) if (!g.promised.includes(q) && Math.abs(g.height(q.x, q.z) - q.y) > 0.002) g.promised.push(q);
    // Room under the eye, in keeping with how near it is to what it looks at: beside a beetle a hand's breadth is far.
    const under = g.height(eye.at[0], eye.at[2]), off = subject.isEmpty() ? 12 : subject.distanceToPoint(new THREE.Vector3(...eye.at)), need = clamp(0.3 * off, 0.02, 0.2); if (eye.at[1] < under + need) g.pads.unshift({ x: eye.at[0], z: eye.at[2], rx: Math.min(0.4, 0.2 * off), rz: Math.min(0.4, 0.2 * off), y: eye.at[1] - (subject.isEmpty() ? 0.5 : 1.5 * need), soft: Math.min(6, 0.6 * off) }); eye = this.eye = this.eyeOf(cam);
    // Rock comes first: the land is drawn back behind its beds.
    const H = (x: number, z: number): number => g.height(x, z), f = g.water?.fall, wide = clamp(7 * Math.max(g.tall, f ? f.top - f.bottom : 0), 26, 150), close = steepAt(H, eye, wide), reach = Math.min(wide, 14 + 6 * close); let rock: Rock | null = null; this.crag = g.kind === 'dunes' || g.kind === 'terraces' || (g.kind === 'level' && !f) || g.kind === 'rolling' ? null : cragOf(this.seed, f ? (g.water!.falls?.[0] ?? f).top - f.bottom : g.tall, close);
    if (this.mesh && this.crag) { const all = g.water?.falls ?? (f ? [f] : []), calm = f ? (x: number, z: number, y: number): { k: number; top: number } => { let k = 0, top = Infinity; for (const q of all) { const a = Math.abs((x - q.x) * -q.way[1] + (z - q.z) * q.way[0]), b = (x - q.x) * q.way[0] + (z - q.z) * q.way[1], behind = q === f && all.length > 1 ? Math.hypot(all[0].x - f.x, all[0].z - f.z) - 0.7 : 1.8, m = y > q.top + 0.2 || y < q.bottom - 3 || b < -behind ? 0 : smooth(q.wide * 0.76, q.wide * 0.58, a); if (m > 0) { k = Math.max(k, m); top = Math.min(top, q.top - 0.16); } } return { k, top }; } : undefined; rock = faces(H, eye, this.crag, { reach, most: clamp(this.left() * 0.055, 9000, 44_000), calm }); }
    this.walls = rock?.heap.triangles ? rock.steep : null; this.ledges = rock?.kept ?? [];
    if (this.mesh) { const old = this.mesh.geometry; this.mesh.geometry = stamp(groundMesh(H, eye, { most: this.fineness(), crag: rock?.heap.triangles ? rock.back : undefined, ...(subject.isEmpty() ? {} : { keen: [(subject.min.x + subject.max.x) / 2, (subject.min.z + subject.max.z) / 2, 0.5 * Math.hypot(subject.max.x - subject.min.x, subject.max.z - subject.min.z)] as V3 }), ...(g.kind === 'terraces' ? { rim: (x: number, z: number, cell: number) => g.rim(x, z, cell) } : g.water ? { rim: (x: number, z: number, cell: number) => g.shore(x, z, cell) } : {}) }), 'terrain', { painted: false }, this.seed); old.dispose(); }
    for (const q of this.stood) { const y = q.floats && g.water ? g.water.level : g.height(q.x, q.z); q.group.position.y += y - q.y; q.y = y; q.group.updateMatrixWorld(true); this.taken.add(q.x, q.z, q.trunk); if (q.r) this.canopy.push({ x: q.x, z: q.z, r: q.r, dark: 0.2 }); }
    for (const m of this.made.values()) m.visible = false;
    if (this.mesh && rock?.heap.triangles) this.put('land-rock', rock.heap.geometry(), this.mesh.material as THREE.Material, true, true);
    this.trunks(cam);
    // What the program itself draws comes first; what grows is fitted into what is left, trees and plants before the grass.
    const free = this.left(), n = this.noted.filter(q => !q.light).length, twice = 2 + (g.water ? 1 : 0), dear = free < 330_000; this.lean = dear; let pool = clamp((free * 0.62) / (dear ? twice + 0.7 : twice + 2), 9000, 115_000); [...this.noted.filter(q => !q.late), ...this.noted.filter(q => q.late)].forEach((q, i) => { const used = q.make(q.light ?? pool / Math.max(1, n - i), 200 + i * 31); pool = Math.max(3000, pool - used); });
    const grass = clamp(((n ? 0.38 : 0.94) * free) / 2.15, 9000, 100_000);
    if (this.mesh && g.water) { for (const q of waters(this, g.water.ice, () => ['land-blades', 'land-sprays', 'land-stones'].map(n => this.made.get(n)).filter((m): m is THREE.Mesh => !!m))) { const m = this.put(q.name, q.geometry, q.material, false, false); if (q.water) WATER.add(m); q.after?.(m); m.receiveShadow = false; } }
    if (this.mesh) { for (const b of bed(this, grass)) { this.put(b.name, b.geometry, b.material, true, !!b.casts); } this.mesh.material = this.groundSkin(eye); const beds = this.made.get('land-rock'); if (beds) beds.material = this.mesh.material; } this.afford(); this.lens(cam, eye); const o = this.lent.outdoor(); o.wide = () => this.light(eye); this.light(eye);
  }
  /** The camera sees to the horizon, and begins as far out as what is near it allows: a depth buffer that begins at a finger's breadth cannot tell one far hill from the next. */
  private lens(c: THREE.PerspectiveCamera, eye: Eye): void {
    const p = new THREE.Vector3(...eye.at); let near = Math.max(0.02, eye.at[1] - this.ground.height(eye.at[0], eye.at[2])); for (const b of this.things.boxes) near = Math.min(near, Math.max(0.02, b.distanceToPoint(p))); for (const m of this.made.values()) if (m.visible) { const P = m.geometry.getAttribute('position'); for (let i = 0; i < P.count; i += 7) { const d = (P.getX(i) - p.x) ** 2 + (P.getY(i) - p.y) ** 2 + (P.getZ(i) - p.z) ** 2; if (d < near * near) near = Math.sqrt(d); } }
    c.near = clamp(near * 0.45, 0.01, 2); if (c.far < 9000) c.far = 9000; c.updateProjectionMatrix();
  }
  /** How high something may stand at a place: not into what is over it, not into the line of sight, not up against the eye. */
  room(x: number, z: number): number {
    const g = this.ground, y = g.height(x, z), e = this.eye; let h = 99; if (this.taken.gap(x, z, 0.02) < 0.01) return 0; const over = this.things.over(x, z, 0.012); if (over < Infinity) h = Math.min(h, (over - y) * 0.9 - 0.004); else if (this.things.over(x, z, 0.17) < y + 0.3) h = Math.min(h, 0.1);   // beside what stands there it is trodden down, and does not lean into it
    const d = Math.hypot(x - e.at[0], z - e.at[2]), up = e.at[1] - y; if (d < up * 2.4) h = Math.min(h, up * 0.8);
    for (const q of g.sight) { const dx = q.to[0] - q.eye[0], dz = q.to[2] - q.eye[2], l2 = dx * dx + dz * dz || 1e-6, t = ((x - q.eye[0]) * dx + (z - q.eye[2]) * dz) / l2, l = Math.sqrt(l2); if (t < 0.02 || t > 1) continue; const side = Math.abs((x - q.eye[0]) * dz - (z - q.eye[2]) * dx) / l, wide = q.half * (0.35 + 0.75 * t); if (side < wide * 1.6) h = Math.min(h, Math.max(0.012, q.eye[1] + (q.to[1] - q.eye[1]) * t - y) + 4 * Math.max(0, side - wide)); } return Math.max(0, h);
  }

  private groundSkin(eye: Eye): THREE.Material {
    const g = this.ground, [one, two] = this.covers, rock = this.rockTones(), rockB = rock[1], water = g.water, path = g.path;
    // Near the eye the masks are fine, further off coarse: what covers a place is the same for the picture of the ground and for what grows on it.
    const size = clamp(Math.hypot(eye.at[0], eye.at[2]) * 2.4 + 50, 60, 220), mid: V2 = [eye.at[0] + eye.way[0] * size * 0.36, eye.at[2] + eye.way[1] * size * 0.36], big = 3000;
    const paint = (N: number, x0: number, z0: number, wide: number, fine: boolean): THREE.DataTexture => {
      const d = new Uint8Array(N * N * 4), e = wide / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + (i + 0.5) * e, z = z0 + (j + 0.5) * e, o = 4 * (j * N + i); d[o] = two ? 255 * this.second(x, z) : 0; d[o + 1] = path ? 255 * this.onPath(x, z) : 0; d[o + 2] = fine ? 255 * this.open(x, z) : 255; d[o + 3] = water ? 255 * this.wetness(x, z) : 0; }
      for (const q of this.canopy) { const R = q.r * 1.15, i0 = Math.max(0, Math.floor((q.x - R - x0) / e)), i1 = Math.min(N - 1, Math.ceil((q.x + R - x0) / e)), j0 = Math.max(0, Math.floor((q.z - R - z0) / e)), j1 = Math.min(N - 1, Math.ceil((q.z + R - z0) / e)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = Math.hypot(x0 + (i + 0.5) * e - q.x, z0 + (j + 0.5) * e - q.z) / R; if (u < 1) d[4 * (j * N + i) + 2] *= 1 - q.dark * smooth(1, 0.3, u); } }
      const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
    };
    const nearAt: V3 = [mid[0] - size / 2, mid[1] - size / 2, 1 / size], farAt: V3 = [eye.at[0] - big / 2, eye.at[2] - big / 2, 1 / big], pathSkin = coverOf('land path', { kind: (path?.kind ?? 'earth') as CoverKind, ...(path?.color ? { color: path.color } : {}) }, 'earth').skin, shore = g.kind === 'headland' ? { tile: 'rock' as const, tint: times(this.rockTones()[0], 0.42), other: times(this.rockTones()[1], 0.4), relief: 1.4 } : water?.kind === 'shallows' ? one.skin : coverOf('land shore', water?.kind === 'sea' ? 'sand' : water?.kind === 'lake' || water?.kind === 'pond' ? (one.kind === 'sand' ? 'grass' : 'earth') : 'gravel', 'earth').skin;
    return groundMaterial({ crag: this.crag, ...(water?.fall ? { wet: [water.fall.x, water.fall.z, water.fall.wide * 1.1 + 0.22 * (water.fall.top - water.fall.bottom), 0.95] as [number, number, number, number] } : {}), skins: { base: one.skin, second: two?.skin ?? one.skin, path: pathSkin, shore, steep: g.kind === 'dunes' ? { ...one.skin } : g.kind === 'terraces' && !this.spec.rock ? (this.bank ? { tile: 'turf', tint: times(this.bank[0], 0.75), other: times(this.bank[1], 0.62), relief: 1.2 } : { ...one.skin, ...(one.skin.tile === 'mud' ? { tile: 'soil' as const } : {}) }) : { tile: 'rock', tint: rock[0], other: rockB, relief: 1.5 } }, near: paint(NEAR, nearAt[0], nearAt[1], size, true), far: paint(FAR, farAt[0], farAt[1], big, false), nearAt, farAt, blades: [6, 26], water: water?.kind === 'shallows' ? [water.level, 0.06, -0.001] : water && water.kind !== 'flood' ? [water.level, water.kind === 'sea' ? 0.3 : 0.12, water.kind === 'sea' ? 1.0 : one.kind === 'sand' ? 0.5 : 0.22] : [-1e4, 0.1, 0.1], bands: [this.spec.bands === undefined ? (g.kind === 'gorge' || g.far?.kind === 'mesas' ? 0.75 : 0.25) : held('land bands', this.spec.bands, 0, 1, 0.25), Math.max(0.5, (g.far && (g.far.kind === 'mesas' || g.far.kind === 'cliffs') ? g.far.tall : g.tall) / 9)], ...(g.far?.snow ? { snow: { color: [0.86, 0.9, 0.97] as RGB, from: g.far.tall * lerp(1.05, 0.12, g.far.snow) } } : {}), ...(g.far?.forest ? { wood: { tint: lin(g.far.color ?? '#3f5a30'), from: g.far.from * 0.75, top: g.far.tall * g.far.forest } } : {}) }, this.air, this.lent.seed);
  }
  /** How much of the second cover a place has: patches of it, ragged, as large as the kind of land has them. */
  second(x: number, z: number): number { const two = this.covers[1]; if (!two) return 0; const n = this.ground.rough, v = n.sum(x / 7.5 + 40, z / 7.5, 3, 0.55) * 0.62 + n.at(x / 1.1, z / 1.1 + 7) * 0.16, line = 0.62 - 1.24 * two.amount; return smooth(line - 0.13, line + 0.13, v); }
  /** How near the water a place is: 1 in it, 0 where it no longer tells. */
  private wetness(x: number, z: number): number { const g = this.ground, w = g.water!; if (w.kind === 'flood') return smooth(g.floodAt(x, z) + 0.1, g.floodAt(x, z) + 0.02, g.height(x, z)); const e = w.edge(x, z); return smooth(w.kind === 'sea' ? 16 : 3.2, w.kind === 'sea' ? 2 : 0.4, e); }
  /** How much of the sky the ground sees there. */
  private open(x: number, z: number): number { const g = this.taken.gap(x, z, 1.2); let o = this.things.all.length ? this.things.open(x, z, this.ground.height(x, z)) : 1; if (g < 1.2) o *= 0.45 + 0.55 * smooth(-0.1, 1.1, g); return o; }
  onPath(x: number, z: number): number { const p = this.ground.path; if (!p) return 0; const q = p.line.near(x, z); if (!q) return 0; const e = q.d / p.half + 0.22 * this.ground.rough.sum(x / 0.9, z / 0.9, 2); return smooth(1.12, 0.78, e); }

  /** One air for everything that is there. */
  private breathe(): void { if (!this.mesh) return; const own = new Set<THREE.Object3D>(this.made.values()); this.lent.scene.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh || own.has(m) || m === this.mesh || isBackdropMesh(m)) return; for (const q of Array.isArray(m.material) ? m.material : [m.material]) if (q) aired(q, this.air); }); }
  /** Light and air for a wide land: the sun's shadow in two depths, fine about what is near, and haze that parts the distances. */
  private light(eye: Eye): void {
    const o = this.lent.outdoor(), r = this.lent.renderer, of = this.about(), near = Math.max(of.length ? 1.5 : 15, ...of.map(s => new THREE.Box3().setFromObject(s)).filter(b => !b.isEmpty()).map(b => b.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(...eye.at)) + b.getSize(new THREE.Vector3()).length() * 0.7), 0);
    // Under water there is no sky to paint and no sun to follow: the haze is the water's, and all else is as look.underwater set it.
    if (o.sea) { this.air.thick.value.set(1.2 / o.sea.clear, 1.3, 0); this.air.high.value.setRGB(1, 1, 1); this.air.mist.value.z = 0; this.breathe(); this.lent.scene.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && !isBackdropMesh(m)) { m.castShadow = m !== this.mesh && !m.userData.armatureLight && !m.userData.armatureFlat; m.receiveShadow = !this.unshaded.has(m); } }); return; }
    if (this.skyFor !== o.sky && this.mesh) { const c = skyColours(o), sky = paintedSky(r, { zenith: c.zenith, horizon: c.horizon, light: c.light, sun: c.dir, clouds: o.clouds, sheet: o.time === 'overcast', night: o.time === 'night', low: smooth(30, 4, o.elevation), seed: this.seed }); if (this.lent.scene.background === o.sky) this.lent.scene.background = sky as unknown as THREE.Texture; o.sky = this.skyFor = sky as unknown as THREE.Texture; }
    if (!this.sun) { this.sun = new SunLight(0xffffff, 1); this.sun.name = 'look-sun-wide'; this.sun.userData.armatureOutdoor = true; this.sun.shadow = new WideShadow(); this.lent.scene.add(this.sun); }
    const s = this.sun, dir = o.sun.position.clone().sub(o.sun.target.position).normalize(), sh = s.shadow as WideShadow; if (o.sun.intensity > 0) { s.color.copy(o.sun.color); s.intensity = o.sun.intensity; o.sun.intensity = 0; } o.sun.castShadow = false; s.position.copy(dir); s.castShadow = o.shadows; s.userData.armatureSize = o.sun.userData.armatureSize;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; sh.split = near * 1.35; sh.camera.far = clamp(near * 14, 90, 170); sh.mapSize.set(3072, 3072); sh.radius = 2; sh.bias = 0; sh.normalBias = 0.004;
    this.breathe();
    this.lent.scene.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; const back = isBackdropMesh(m), clear = (Array.isArray(m.material) ? m.material : [m.material]).some(k => k?.transparent && k.opacity < 0.9); m.castShadow = !back && !clear && !m.userData.armatureLight && !m.userData.armatureFlat && (m !== this.mesh || this.steep()); m.receiveShadow = !back && !this.unshaded.has(m); });
    // Shade out of doors is lit by the whole sky and by the sunlit ground round it, and is not as blue as the sky overhead: the painted sky gives less of it, the soft light more, and paler.
    const soft = this.lent.scene.getObjectByName('look-sky') as THREE.HemisphereLight | undefined; if (soft && soft.userData.armatureWas === undefined) { const k = soft.intensity; soft.userData.armatureWas = k; soft.color.lerp(new THREE.Color(1, 0.97, 0.93), 0.5); soft.groundColor.lerp(new THREE.Color(...this.covers[0].tints[0]), 0.6).multiplyScalar(1.4); soft.intensity = k * 1.15; this.lent.scene.environmentIntensity *= 0.5; }
    // Nothing near is touched by the haze; a range on the horizon keeps about a third of its own colour on an ordinary day.
    const f = this.spec.far ? this.ground.far : null, clear = Math.max(2500 * (1 - o.haze) ** 2 + 120, f ? f.from * (f.kind === 'mountains' ? 3.6 : 3) * (1.3 - o.haze) : 0); this.air.thick.value.set(1 / clear, 1.05, of.length ? Math.min(70, 0.5 * near) : 0); if (o.fog) { o.fog.near = near * 2.5 + 8; o.fog.far = clear * 1.8; }
    // Between trunks the air is full of light; over open ground a little lies low.
    this.air.mist.value.set(this.wooded ? 1 / 48 : 1 / 170, this.wooded ? 1 / 16 : 1 / 11, clamp((this.wooded ? 0.1 : 0.05) + 0.38 * o.haze, 0, 0.5), this.ground.height(eye.at[0] + eye.way[0] * 20, eye.at[2] + eye.way[1] * 20));
    // What the picture is of stands off from what is behind it: something dark before pale mist, something light before a wood in its own shade (dim). Where the hour has no light to give, it is left.
    const m = this.air.mist.value, pale = o.fog ? 0.21 * o.fog.color.r + 0.72 * o.fog.color.g + 0.07 * o.fog.color.b : 0; if (this.tone !== null && of.length && near < 90) { const dark = smooth(0.2, 0.09, this.tone) * smooth(0.16, 0.4, pale), k = clamp(near, 1.5, 40); if (dark > 0) { m.set(lerp(m.x, 1 / (7 + 1.7 * k), dark), lerp(m.y, 1 / 26, dark), Math.max(m.z, 0.52 * dark * clamp(0.5 + 1.7 * o.haze, 0.5, 1)), m.w); this.air.thick.value.z = lerp(this.air.thick.value.z, Math.min(70, 0.97 * near), dark); } else if (this.dim < 0.9 && o.haze < 0.55) m.z *= lerp(1, 0.3, (1 - this.dim) * 2); }
  }
}
/** The sun's shadow over a wide land: one map for what is near the eye, as far as `split`, and one for the rest. three.js shares the depth out by the
 * camera's planes alone, which gave an animal two metres away the shadow of a wood. */
export class WideShadow extends SunLightShadow {
  split = 12; /** How far towards the sun something may stand and still throw its shadow here. */ over = 140;
  override updateMatrices(light: THREE.Light, view?: THREE.Camera): void {
    const c = view as THREE.PerspectiveCamera | undefined; if (!c) return; const me = this as unknown as { _cameras: THREE.OrthographicCamera[]; _matrices: THREE.Matrix4[]; _frustums: THREE.Frustum[]; _viewports: THREE.Vector4[]; _cascadeData: THREE.Vector4[]; _updateMatrix(c: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, v: THREE.Vector4): void };
    const inset = Math.min(0.25, (Math.ceil(this.radius) + 1) / this.mapSize.x), res = this.mapSize.x * (1 - 2 * inset), far = Math.max(c.near * 4, Math.min(this.camera.far, c.far)), cut = clamp(this.split, c.near * 2, far * 0.6), way = new THREE.Vector3().setFromMatrixPosition(light.matrixWorld).negate().normalize(), turn = new THREE.Matrix4().lookAt(new THREE.Vector3(), way, Math.abs(way.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)), toLight = turn.clone().transpose().multiply(c.matrixWorld), P = c.projectionMatrix.elements, tx = 1 / P[0], ty = 1 / P[5], fade = cut * 0.88;
    for (let i = 0; i < 2; i++) {
      me._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset); const [a, b] = i ? [fade, far] : [c.near, cut]; me._cascadeData[i].set(i ? fade : -1e10, b, i ? far * 0.9 : fade, 0);
      const corner = [a, b].flatMap(d => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => (c.isPerspectiveCamera ? new THREE.Vector3(x * tx * d, y * ty * d, -d) : new THREE.Vector3(x * tx, y * ty, -d)).applyMatrix4(toLight))), mid = corner.reduce((t, q) => t.add(q), new THREE.Vector3()).multiplyScalar(1 / 8), r = Math.max(...corner.map(q => q.distanceTo(mid))) * (1 + 1 / res), texel = (2 * r) / res, low = Math.min(...corner.map(q => q.z)) - 4, top = Math.max(...corner.map(q => q.z)) + this.over;
      mid.x = Math.round(mid.x / texel) * texel; mid.y = Math.round(mid.y / texel) * texel; mid.z = top + 0.5; mid.applyMatrix4(turn); const s = me._cameras[i]; s.position.copy(mid); s.quaternion.setFromRotationMatrix(turn); s.left = s.bottom = -r; s.right = s.top = r; s.near = 0.5; s.far = top - low + 1; s.updateProjectionMatrix(); s.updateMatrixWorld();
      // Each map is set off from what throws the shadow by a little more than one of its own points: a few millimetres near, a hand's breadth far.
      me._updateMatrix(s, me._matrices[i], me._frustums[i], me._viewports[i]); me._matrices[i].premultiply(new THREE.Matrix4().makeTranslation(0, 0, -(texel * 1.5) / (s.far - s.near)));
    }
  }
}
