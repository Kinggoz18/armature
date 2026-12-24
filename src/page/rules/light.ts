// The light a picture tells of: the day, the sky and what is to be seen in it, space with its worlds, under water; wind and wet ground.
import * as THREE from 'three';
import { mended, nearest, asPoint } from '../mend.ts';
import type { LandSpec } from '../nature/index.ts';
import { coverWord, type CoverKind } from '../nature/covers.ts';
import { makeSea, type Bed, type SeaOptions } from '../wings/index.ts';
import { farGround, SURFACES } from '../surface.ts';
import { planet as makeWorld, worldOf as worldWord, type Planet, type PlanetSpec } from '../planet.ts';
import { HORIZON, WATER, WHOLE, LAID } from '../marks.ts';
import { soak } from '../wet.ts';
import { ROUND, WIND, calm, cloudsGo, setMoment, windOf } from '../wind.ts';
import { ofMars, weatherOf, makeOutdoor, showInSky, showsOf, hazeToSky, fitOutdoor, removeOutdoor, type OutdoorOptions } from '../outdoor.ts';
import { Kit as PlainKit, fail, num, only, mat, normalId } from '../sdk.ts';
import { Photographing } from './photo.ts';

/** And how light it may be in the full light of that hour. */
const FULL_SUN: Record<string, number> = { day: 0.64, morning: 0.62, golden: 0.6, overcast: 0.62, dusk: 0.44, night: 0.36, space: 0.6 };
/** How bright a grey card stands at each time of day: night is dark, and a sunny noon is brighter than a room. */
const BY_TIME: Record<string, [number, number]> = { day: [0.46, 0.6], morning: [0.44, 0.58], golden: [0.4, 0.54], overcast: [0.42, 0.56], dusk: [0.26, 0.38], night: [0.19, 0.29], space: [0.3, 0.44] };

/** One that also lights it as the picture tells. */
export class Lighting extends Photographing {
  /** The presets and the studio of any kit (sdk.ts), with the light of day, of space and under water. */
  override readonly look = (({ preset, presets, studio, ...rest }) => ({ preset, presets, studio,
    /** The ground under the open sky. */
    outdoorGround: (ground: NonNullable<OutdoorOptions['ground']> | { kind: string; color?: string } | string): void => { const g = typeof ground === 'string' ? { kind: ground } : ground, kind = String(g.kind ?? 'grass'), cover = this.arm.hands && !SURFACES.includes(kind) ? coverWord(kind) : null, like = SURFACES.includes(kind) || mat.presets().includes(kind) ? kind : ({ meadow: 'grass', lawn: 'grass', field: 'grass', heather: 'grass', heath: 'grass', moor: 'grass', moss: 'grass', leaves: 'foliage', forest: 'foliage', wood: 'foliage', soil: 'earth', dirt: 'earth', mud: 'earth', clay: 'earth', stubble: 'thatch', straw: 'thatch', hay: 'thatch', stone: 'rock', stones: 'gravel', pebbles: 'gravel', shingle: 'gravel', tarmac: 'concrete', asphalt: 'concrete', road: 'concrete', pavement: 'paving', flagstones: 'paving', cobble: 'cobbles', beach: 'sand', desert: 'sand', ice: 'snow', boards: 'planks', deck: 'planks', wooden: 'planks' } as Record<string, string>)[kind.toLowerCase()] ?? nearest(kind, SURFACES) ?? 'grass'; this.asked1 = cover && { kind: cover, ...(typeof (g as { color?: unknown }).color === 'string' ? { color: (g as { color: string }).color } : {}) }; if (cover) return; if (like !== kind) mended(`look.outdoor ground: there is no "${kind.slice(0, 24)}"; "${like}" is used`); this.layGround({ ...g, kind: like } as NonNullable<OutdoorOptions['ground']>); },
    /** A sky to see and be lit by, a sun that casts shadows, haze for depth; exposure is solved unless one is declared. */
    outdoor: (opts: OutdoorOptions & { /** Wind for all that grows, for water and what falls: a strength from 0 to 1, a word, or { power, from } with where it comes from in degrees as the sun has it. The scene moves with it. */ wind?: number | string | { power?: number; from?: number } } = {}) => {
      if (opts && typeof opts === 'object') { const g = opts.ground as { kind?: unknown; water?: unknown } | string | undefined, kind = String((typeof g === 'object' && g ? g.kind : g) ?? ''), wet = /^(water|lake|pond|river|stream|sea|ocean|canal|shallows|flood|puddles|marsh|swamp)$/i.test(kind), w = (opts as { water?: unknown }).water ?? (typeof g === 'object' && g ? g.water : undefined) ?? (wet ? { kind: /^water$/i.test(kind) ? 'lake' : kind.toLowerCase() } : undefined); if (w && w !== true) { this.wetness = w as LandSpec['water']; const { water: _w, ...rest } = opts as Record<string, unknown>; void _w; if (wet) delete rest.ground; opts = rest as typeof opts; } this.groundKind = typeof opts.ground === 'string' ? opts.ground : opts.ground?.kind ?? null; }
      if (typeof opts === 'string') opts = { time: opts }; if (opts === null || typeof opts !== 'object') opts = {}; opts = this.wetIn(opts) as typeof opts;
      this.darken();
      // No ground at all, at night, is out in space.
      { const g0 = (opts as { ground?: unknown }).ground, none = /^(none|void|nothing|space|empty)$/i.test(String((g0 && typeof g0 === 'object' ? (g0 as { kind?: unknown }).kind : g0) ?? '')); if (none) { const { ground: _none, ...rest } = opts as Record<string, unknown>; void _none; opts = { ...rest, ...(/^(undefined|night|dusk|midnight|dark)$/i.test(String(rest.time)) ? { time: 'space' } : {}) } as typeof opts; } }
      const { ground: ground0, wind: wind0, ...rest } = opts, ground = /^(space|outer space|orbit|cosmos)$/i.test(String(rest.time)) ? undefined : ground0, wind = wind0 ?? (weatherOf(rest.weather) === 'storm' ? 0.5 : undefined), power = windOf(wind); this.windSaid = power === null ? null : { power, from: typeof (wind as { from?: unknown } | undefined)?.from === 'number' ? (wind as { from: number }).from : null }; calm(); this.outdoorSaid = rest; this.outdoor = makeOutdoor(this.arm, rest, fail); if (this.outdoor.time === 'space') { this.high = true; const land = this.arm.scene.getObjectByName('land'); if (land && HORIZON.has(land)) { land.removeFromParent(); this.ids.delete('land'); } }
      for (const w of [rest.planets].flat().filter(Boolean)) { const s = typeof w === 'string' ? { kind: w } : w && typeof w === 'object' ? { ...w as PlanetSpec } : null; if (!s) continue; const n = normalId(String(s.kind ?? 'planet')) || 'planet'; let id = n, i = 2; while (this.ids.has(id)) id = `${n}-${i++}`; this.planet(id, s); this.worlds.at(-1)!.sky = true; }
      // A ground nobody has heard of ("meadow", "tarmac", "heather") is the nearest there is, and not the end of the program.
      // A place that was paved with land() stays so: what the light says of the ground (how wet it is) is added to it.
      this.groundSaid = ground && typeof ground === 'object' ? ground as Record<string, unknown> : null; if (this.pavedAs) this.groundKind = this.pavedAs.kind; const under = this.pavedAs ? { ...(this.groundSaid ?? {}), ...this.pavedAs } as unknown as typeof ground : ground; if (under !== undefined) this.look.outdoorGround(under);
      fitOutdoor(this.arm, this.outdoor);
      if (this.arm.hands && !this.exposures.length) this.exposures.push({ shot: null, band: BY_TIME[this.outdoor.time] ?? [0.44, 0.58], card: true, top: FULL_SUN[this.outdoor.time] ?? 0.62 });
      return { time: this.outdoor.time, sun: { azimuth: this.outdoor.azimuth, elevation: this.outdoor.elevation } };
    },
    /** Out in space: black, stars, one hard sun, nothing underfoot; with a planet, if one is said, large under who floats above it or to one side. */
    space: (opts: { planet?: unknown; planets?: unknown; sun?: { azimuth?: number; elevation?: number }; nebula?: string; sky?: unknown } | string = {}): void => {
      const g = typeof opts === 'string' ? { planet: opts } : opts && typeof opts === 'object' ? opts : {}; this.look.outdoor({ time: 'space', ...(g.sun ? { sun: g.sun } : {}), ...(g.nebula ? { nebula: g.nebula } : {}), ...(g.sky ? { sky: g.sky } : {}), planets: [g.planet, g.planets].flat().filter(Boolean) } as OutdoorOptions);
    },
    /** Light under water, in place of the light of day (wings/sea.ts); `floor` is laid as look.outdoor lays its ground. */
    underwater: (opts: SeaOptions = {}) => { this.drowned = true;
      void this.geo; if (this.outdoor) removeOutdoor(this.arm, this.outdoor); const o = typeof opts === 'string' ? { water: opts } : opts && typeof opts === 'object' ? opts : {}, kind = typeof o.floor === 'string' ? o.floor : (o.floor as { kind?: unknown } | undefined)?.kind, cover = o.water !== undefined && typeof kind === 'string' ? ({ pebbles: 'gravel', stone: 'stones', rocks: 'stones', silt: 'mud', dirt: 'mud', soil: 'mud' }[kind] ?? kind) : null, f = o.floor === undefined || o.floor === true || (cover !== null && ['sand', 'gravel', 'stones', 'mud', 'rock'].includes(cover)) ? null : o.floor; this.outdoor = makeSea(this.arm, o); const sea = this.outdoor.sea!, bare = f === null && o.water !== undefined && sea.bed === null;
      // A bed that was named is laid as it was said; else the water brings its own, once it is known whether the program lays one.
      const bed = sea.bed ?? { land: { relief: { kind: 'rolling', height: 0.16, size: 2.2 }, cover: ['sand', 'stones'] }, plants: [], pads: 0 };
      this.bedOf = f === null && (!bare || cover !== null) ? cover === null || f !== null ? bed : { ...bed, land: { ...bed.land, cover: [cover, cover === 'stones' ? 'gravel' : 'stones'] } } : null; if (f !== null && !(typeof f === 'string' && /^(none|no|off)$/i.test(f)) && f !== (false as unknown)) this.layGround(typeof f === 'string' ? { kind: f, ...(f === 'sand' ? { color: 0xb9ad88 } : {}) } : f as { kind: string }); fitOutdoor(this.arm, this.outdoor);
      if (this.arm.hands && !this.exposures.length) this.exposures.push({ shot: null, band: [0.34, 0.48], card: true });
    },
    ...rest,
  }))((this as PlainKit).look);
  /** The light there was, taken away before another is put in. */
  protected override darken(): void { if (this.outdoor) { removeOutdoor(this.arm, this.outdoor); this.outdoor = null; } super.darken(); }
  /** What look.outdoor was asked to lay, where that is a cover of the land: it is laid as one. */ protected asked1: { kind: CoverKind; color?: string } | null = null;
  /** The program said that it is indoors, by a word of its own. */ protected insideSaid = false;
  /** How wet the ground is, where somebody said so: of the street, the land or the day, or of what the picture is to show. */
  protected soaked = 0;
  protected drowned = false;
  protected wetIn(spec: unknown): unknown {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || (spec as THREE.Object3D).isObject3D) return spec; const g = { ...(spec as Record<string, unknown>) }; let any = false; const say = (v: unknown): void => { this.soaked = Math.max(this.soaked, v === true || typeof v === 'string' ? 0.65 : typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0); };
    for (const k of ['wet', 'rain', 'wetness', 'puddles']) if (k in g) { say(g[k]); delete g[k]; any = true; }
    for (const [k, v] of Object.entries(g)) { if (typeof v === 'string' && /\b(wet|rainy|rain-?soaked)\b/i.test(v)) { g[k] = v.replace(/\b(wet|rainy|rain-?soaked)\b[\s-]*/gi, '').trim() || true; say(true); any = true; } else if (v && typeof v === 'object' && !Array.isArray(v) && (k === 'ground' || k === 'road' || k === 'path' || k === 'pavement')) { const w = this.wetIn(v); if (w !== v) { g[k] = w; any = true; } } }
    return any ? g : spec;
  }
  /** The ground takes the rain in: the road, the paving, the land round what is looked at. */
  protected wetGround(): void {
    if (!this.arm.hands || !this.outdoor) return; let amount = this.soaked; if (this.natureInstance?.rains) amount = Math.max(amount, 0.75); if (!amount && this.said.some(s => /\b(wet|puddles?|after (?:the )?rain|rain-?(?:soaked|slick|washed)|glisten\w*)\b/i.test(s) && /\b(road|street|ground|paving|pavement|cobble\w*|tarmac|asphalt|path|square|yard|quay|deck|reflect\w*)\b/i.test(s))) amount = 0.65; if (!amount) return;
    const ground: THREE.Mesh[] = []; this.arm.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !WATER.has(m) && (LAID.has(m) || HORIZON.has(m))) ground.push(m); }); if (!ground.length) return;
    const main = this.photographed()[0], c = main ? new THREE.Box3().setFromObject(main).getCenter(new THREE.Vector3()) : new THREE.Vector3(), ray = new THREE.Raycaster(new THREE.Vector3(c.x, c.y + 300, c.z), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObjects(ground, false).sort((a, b) => b.point.y - a.point.y)[0], level = hit?.point.y ?? 0;
    const soft = (m: THREE.Mesh): boolean => m === this.arm.scene.getObjectByName('land') && !/^(mud|sand|earth|gravel|rock|pebbles|stones|cobbles|paving|concrete|shingle)/.test(String([this.coverSaid].flat()[0] ?? 'grass')); for (const m of ground) soak(this.arm.scene, m, { amount, level }, !soft(m));
  }
  /** What was asked of the daylight, for when more is heard of the sky afterwards. */
  protected outdoorSaid: OutdoorOptions = {};
  /** What the picture tells of the sky is to be seen in it: "an igloo under the northern lights", "a full moon over the rooftops", with the hour and the weather it needs, and the view has room for it. */
  protected skySaid(): void {
    if (this.outdoor && !this.outdoor.sea && !this.outdoor.tone && this.outdoor.time !== 'space' && this.said.some(ofMars) && !/\b(?:poster|picture|map|model|book|film|chocolate)\b/i.test(this.said.join(' '))) { const was = this.outdoor, next = makeOutdoor(this.arm, { ...this.outdoorSaid, sky: 'mars' }, fail); if (was.wide) next.wide = was.wide; this.outdoor = next; mended("look.outdoor: the picture tells of Mars: the sky is of dust there, and red (sky: 'mars' says so)"); }
    const o = this.outdoor; if (!o || o.sea) return; const text = this.said.join(' . '), told = !o.shows, shows = o.shows ?? (this.said.length ? showsOf(text) : null); if (shows && told && this.worlds.some(w => w.made.kind === 'moon')) delete shows.moon; if (!shows || !Object.keys(shows).length) return; const dark = o.time === 'night' || o.time === 'dusk', needs: OutdoorOptions = {}, side = Number((this.shots[0] as { from?: { side?: number } } | undefined)?.from?.side) || 0;
    if ((shows.aurora || shows.milky || shows.meteors || (shows.moon && /\b(night|midnight|dark|evening)\b/i.test(text))) && !dark) needs.time = 'night';
    if (shows.rainbow) { if (dark) needs.time = 'day'; const off = Math.abs(((((o.azimuth - side) % 360) + 540) % 360) - 180); if (off > 32 || o.elevation > 32) needs.sun = { azimuth: side - 16, elevation: 25 }; if (o.clouds > 0.75) needs.clouds = 0.55; }
    if (shows.bolts && o.weather !== 'storm') needs.weather = 'storm';
    // In an eclipse the day is dark, and the sun and the moon that were put up for it are the ones that are seen.
    if (shows.eclipse && !(o.tone && o.shows?.eclipse && !told)) { needs.time = 'dusk'; if (o.clouds > 0.4) needs.clouds = 0.25; const put = this.worlds.filter(w => /moon|sun|corona|eclipse|disc|disk|halo/i.test(w.shell.name) || w.made.kind === 'moon' || w.made.kind === 'sun'), gone = (x: unknown): boolean => put.some(w => w.shell === x); for (const w of put) { this.worlds.splice(this.worlds.indexOf(w), 1); w.shell.removeFromParent(); this.ids.delete(w.shell.name); } this.photoOf = this.photoOf.filter(x => !gone(x)); for (const q of this.shots) if (q.subject?.some(gone)) { const rest = q.subject.filter(x => !gone(x)), land = this.arm.scene.getObjectByName('land'); q.subject = rest.length ? rest : land ? [land] : this.described().filter(x => !gone(x)); } delete shows.moon; }
    if (Object.keys(needs).length) { const next = makeOutdoor(this.arm, { ...this.outdoorSaid, sky: shows.eclipse ? 'eclipse' : undefined, moon: undefined, ...needs }, fail); if (o.wide) next.wide = o.wide; this.outdoor = next; } if (told || Object.keys(needs).length) showInSky(this.arm, this.outdoor!, shows);
    // Room for it: a wider view, with what the picture is of low in it.
    const q = this.shots[0], P = q?.photo, room = q && !q.solved && !P?.crop ? (shows.rainbow ? 28 : shows.aurora || shows.milky || shows.eclipse ? 30 : shows.bolts || shows.meteors ? 35 : shows.moon && !shows.moon.behind ? 50 : 0) : 0; let wider = ''; if (room && P) { if (q.lens > room) q.lens = room; const most = room === 50 ? 0.62 : 0.44; if (q.fill > most) q.fill = most; P.lead = [P.lead?.[0] ?? 0, Math.min(P.lead?.[1] ?? 0, room === 50 ? -0.2 : -0.42)]; wider = ', and the picture has room for it above what it is of'; }
    const names = [shows.aurora && 'northern lights', shows.milky && 'the Milky Way', shows.rainbow && 'a rainbow', shows.eclipse && 'an eclipse of the sun', shows.bolts && 'lightning', shows.meteors && 'shooting stars', shows.moon && 'the moon'].filter(Boolean).join(' and '); if (told || Object.keys(needs).length) mended(`look.outdoor: ${told ? `the picture tells of ${names}; it is seen in the sky` : `${names} in the sky`}${needs.time || needs.weather || needs.sun ? `, and the light is of that hour and weather (${[needs.time, needs.weather, needs.sun && 'the sun behind the viewer'].filter(Boolean).join(', ')})` : ''}${wider}${told ? " (sky: 'aurora' | 'milky way' | 'rainbow' | 'eclipse' | 'lightning' | 'shooting stars', moon: 'full' say it in the call)" : ''}`);
  }
  /** How the picture looks out: degrees to the right of -z and up, and half of what it takes in. */
  private looksOut(): { turn: number; up: number; half: [number, number]; at: THREE.Vector3; camera: THREE.PerspectiveCamera } | null {
    const c = this.arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined; if (!c?.isPerspectiveCamera) return null; c.updateMatrixWorld(true); const f = c.getWorldDirection(new THREE.Vector3()), tan = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2), round = (v: number): number => +v.toFixed(1);
    return { turn: round(THREE.MathUtils.radToDeg(Math.atan2(f.x, -f.z))), up: round(THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, f.y))))), half: [round(THREE.MathUtils.radToDeg(Math.atan(tan * this.arm.shape))), round(c.fov / 2)], at: c.getWorldPosition(new THREE.Vector3()), camera: c };
  }
  // ---------- worlds: planets, moons and suns ----------
  protected readonly worlds: { shell: THREE.Group; spec: PlanetSpec; made: Planet; sky: boolean; radius: number }[] = [];
  /** A planet, a moon or a sun. By itself, or as what the picture is of, it is a thing as wide as size says; behind anything else it is as far off as the sky. */
  planet = (id: string, spec: PlanetSpec & { at?: number[] } = {}): THREE.Group => {
    const g: PlanetSpec & { at?: number[] } = spec && typeof spec === 'object' ? { ...spec } : typeof spec === 'string' ? { kind: spec } : {}, name = normalId(id); if (typeof g.kind !== 'string' || !worldWord(g.kind)) { if (typeof g.kind === 'string') mended(`planet "${name}" kind: there is no "${String(g.kind).slice(0, 30)}"; ${worldWord(id) ? `"${id}" is` : 'a dry world of rock is'} made (kinds: earth rock moon gas ice lava sun)`); g.kind = worldWord(id) ? id : 'rock'; }
    const size = typeof g.size === 'number' && g.size > 0 ? Math.min(1e5, g.size) : typeof g.across === 'number' ? 4 : 2, radius = size / 2, at = asPoint(g.at), made = makeWorld(`planet "${name}"`, g, radius, this.arm.seed + 7 * this.worlds.length), shell = made.group; shell.name = this.takeId(name); made.ball.name = `${name}-ball`; shell.position.set(at?.[0] ?? 0, at?.[1] ?? radius, at?.[2] ?? 0); this.arm.scene.add(shell); WHOLE.add(shell); shell.userData.armatureDescribed = 'subject'; shell.userData.armatureStays = true; this.arm.allow.floating(shell, 'a world hangs in space');
    this.worlds.push({ shell, spec: { ...g, ...(at ? { at } : {}) } as PlanetSpec, made, sky: g.across !== undefined || g.right !== undefined || g.up !== undefined, radius }); return shell;
  };
  /** A ball that is called the Earth, a moon or a gas giant is that world, with the rings that were laid about it. */
  protected asWorld(id: unknown, spec: unknown): THREE.Group | null {
    const g = spec && typeof spec === 'object' ? spec as { parts?: unknown; real?: unknown; at?: number[]; kind?: unknown; color?: unknown } : null, words = `${String(id).replace(/[-_]+/g, ' ')} ${typeof g?.kind === 'string' ? g.kind : ''}`.toLowerCase(); if (!g || !Array.isArray(g.parts) || !g.parts.length) return null; const parts = g.parts.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    // "Rings" by themselves belong to the world that was made before them.
    if (/^(?:the |planet |planetary |saturn'?s? )*(?:rings?|ring system)$/.test(words.trim()) && this.worlds.length) { const w = this.worlds.at(-1)!; if (w.spec.rings) return w.shell; const color = [...parts.map(x => x.color), g.color].find((c): c is string => typeof c === 'string'), own = w.shell.name; w.shell.removeFromParent(); this.ids.delete(own); this.worlds.pop(); const next = this.planet(own, { ...w.spec, rings: color ?? true } as PlanetSpec); this.standsFor.set(w.shell, next); mended(`thing "${id}": it is the rings of ${own} (planet('${own}', { rings: true }))`); return next; }
    if (!/\b(?:earth|planet|moon|mars|venus|mercury|jupiter|saturn|neptune|uranus|pluto|sun|gas giant|asteroid|exoplanet|world)\b/.test(words) || /globe|lamp|model|toy|mobile|ball\b|stand|flower|ornament|clock|dial|sign|door|hat/.test(words) || !parts.every(x => /^(ball|sphere|orb|globe|ring|torus|disc|disk|band|vessel|turned|tube)$/.test(String(x.part)))) return null; const ball = parts.find(x => /^(ball|sphere|orb|globe)$/.test(String(x.part))); if (!ball) return null;
    const color = [ball.color, ball.lit, g.color, ball.material].find((c): c is string => typeof c === 'string' && /^#|^rgb/.test(c)), ring = parts.find(x => /^(ring|torus|disc|disk|band|tube)$/.test(String(x.part)) || /ring/.test(String(x.id))), wide = [ball.width, ball.size, Array.isArray(g.real) ? g.real[0] : g.real].flat().find((v): v is number => typeof v === 'number' && v > 0), named = worldWord(words)!, plain = named.kind === 'rock' && !/mars|rock/.test(words), a = asPoint(g.at), b = asPoint(ball.at), at = a || b ? [0, 1, 2].map(k => (a?.[k] ?? 0) + (b?.[k] ?? 0)) : undefined, big = parts.length > 1 || !!ring;
    const made = this.planet(String(id), { kind: plain && ring ? 'gas' : words, ...(color && named.kind !== 'earth' ? { color } : {}), ...(ring ? { rings: [ring.color, ring.stroke, ring.lit].find((c): c is string => typeof c === 'string') ?? true } : {}), ...(wide ? { size: wide } : {}), ...(at ? { at } : {}) }); void big; mended(`thing "${id}": a ball that is a world is made as one (planet('${id}', { kind, color, rings, across }))`); return made;
  }
  /** Whether the picture is of worlds alone, out in space: then they are things as large as they were said to be. */
  private worldsAlone(): boolean { return !this.natureInstance?.landed && (!this.photoOf.length || (this.worlds.some(w => w.shell === this.photoOf[0]) && this.photoOf.every(q => this.worlds.some(w => w.shell === q)))); }
  /** Those that will hang in the sky are out of the way until it is known where: they throw no shadow on the land, and the picture is framed by the others. */
  protected worldsAway(): void {
    if (!this.worlds.length) return; const alone = this.worldsAlone(), sky = this.worlds.filter(w => w.sky || !alone); if (!sky.length) return; for (const w of sky) w.shell.visible = false; const gone = (o: unknown): boolean => sky.some(w => w.shell === o);
    this.photoOf = this.photoOf.filter(o => !gone(o)); for (const s of this.shots) if (s.subject?.some(gone)) { const rest = s.subject.filter(o => !gone(o)), land = this.arm.scene.getObjectByName('land'), told = this.described().filter(o => !gone(o)); s.subject = rest.length ? rest : told.length ? told : land ? [land] : s.subject; }
  }
  /** Worlds behind what the picture is of hang where it sees them, as far off as the sky: large under who floats above one, else to one side and high. */
  private worldsFit(): void {
    if (!this.worlds.length) return; const v = this.looksOut(), o = this.outdoor, sun = o?.sun ?? this.arm.scene.children.find((q): q is THREE.DirectionalLight => (q as THREE.DirectionalLight).isDirectionalLight && (q as THREE.DirectionalLight).intensity > 0), to = sun ? sun.position.clone().sub(sun.target.position).normalize() : new THREE.Vector3(-0.5, 0.5, 0.7).normalize(), power = Math.max(0.3, (sun?.intensity ?? 3) / Math.PI) * 1.1, text = this.said.join(' . ').toLowerCase(), under = /\b(?:above|over|orbit\w*|circling|around|round)\s+(?:the\s+|a\s+|an\s+)?(?:[a-z-]+\s+){0,2}(?:earth|planet|moon|mars|world|gas giant|jupiter|saturn|neptune|venus)\b/.test(text), behind = /\b(?:past|before|against|in front of|across|silhouetted against|framed by|crossing)\s+(?:the\s+|an?\s+)?(?:[a-z-]+\s+){0,2}(?:moon|sun|planet|earth|mars|saturn|jupiter)\b/.test(text), first = this.photoOf[0], alone = this.worldsAlone() && !this.worlds.some(w => !w.shell.visible); let k = 0, low: THREE.Vector3 | null = null;
    if (v) for (const w of this.worlds) {
      if (alone && !w.sky) continue; w.shell.visible = true; const [hx, hy] = v.half, g = w.spec as PlanetSpec & { at?: number[] }, big = under && !k && g.across === undefined, dead = (() => { if (!behind || !first || this.worlds.some(q => q.shell === first)) return [0, 0.12] as [number, number]; const c = new THREE.Box3().setFromObject(first).getCenter(new THREE.Vector3()).sub(v.at), r = ((THREE.MathUtils.radToDeg(Math.atan2(c.x, -c.z)) - v.turn + 540) % 360) - 180, u = THREE.MathUtils.radToDeg(Math.asin(c.y / Math.max(1e-6, c.length()))); return [r / hx, (u - v.up) / hy + 0.12] as [number, number]; })() /* right behind who is before it */, spots: [number, number][] = [behind ? dead : [0.42, 0.3], [-0.55, 0.55], [0.12, 0.72], [-0.2, 0.42]], q = spots[k % 4]; k++;
      // Where the program put it is kept, if the picture sees it there.
      const p = asPoint(g.at), d = p ? new THREE.Vector3(...(p as [number, number, number])).sub(v.at) : null, far = d?.length() ?? 0, r0 = d ? ((THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)) - v.turn + 540) % 360) - 180 : null, u0 = d ? THREE.MathUtils.radToDeg(Math.asin(d.y / Math.max(1e-6, far))) : null, saw = d && far > w.radius ? 2 * THREE.MathUtils.radToDeg(Math.asin(w.radius / far)) : 0, seen = r0 !== null && Math.abs(r0) < 0.85 * hx && Math.abs(u0! - v.up) < 0.85 * hy;
      const across = Math.max(0.3, Math.min(150, g.across ?? (big ? 118 : Math.min(1.7 * hy, Math.max(behind && k === 1 ? 0 : saw, k === 1 ? (behind ? 1.25 : 1.15) * hy : 0.22 * hy))))), right = g.right ?? (big ? 0.2 * hx : seen && !(behind && k === 1) ? r0! : q[0] * hx), up = g.up ?? (big ? v.up - 0.18 * hy - across / 2 : seen && !(behind && k === 1) ? u0! : this.natureInstance?.landed && !(behind && k === 1) ? Math.max(v.up + q[1] * hy, 0.3 * across) : v.up + q[1] * hy);
      const D = 5200, a = THREE.MathUtils.degToRad(180 - right - v.turn), e = THREE.MathUtils.degToRad(up), way = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); w.shell.position.copy(v.at).addScaledVector(way, D); w.shell.scale.setScalar((D * Math.sin(THREE.MathUtils.degToRad(across / 2))) / w.radius); if (v.camera.far < 2.4 * D) { v.camera.far = 2.4 * D; v.camera.updateProjectionMatrix(); }
      w.shell.traverse(m => { if ((m as THREE.Mesh).isMesh) { this.arm.backdrop(m); m.castShadow = m.receiveShadow = false; m.frustumCulled = false; } });
      // Over a land the most of its face is lit, from the side its sun is on: with the sun behind it there would be a black disc.
      if (o && o.time !== 'space') { const back = way.clone().negate(), l = to.clone(), side = new THREE.Vector3().crossVectors(back, new THREE.Vector3(0, 1, 0)).normalize(), left = l.dot(side) < 0 ? -1 : 1; if (l.dot(back) < 0.55) l.copy(back).multiplyScalar(0.72).addScaledVector(side, 0.6 * left).add(new THREE.Vector3(0, 0.34, 0)).normalize(); w.made.inSky(l); } delete w.shell.userData.armatureDescribed; if (big || across > 40) low = way;
    }
    for (const w of this.worlds) { const c = w.shell.getWorldPosition(new THREE.Vector3()), far = v ? c.distanceTo(v.at) : 0, R = w.radius * w.shell.scale.x; w.made.sun(to, power, far > R ? (THREE.MathUtils.degToRad(0.42) * Math.sqrt(far * far - R * R)) / R : undefined); }
    // What the sun does not reach would be black: a little light comes from where the picture is taken, as it does off the ship and the photographer.
    if (o?.time === 'space' && v && !this.arm.scene.getObjectByName('look-fill')) { const l = new THREE.DirectionalLight(0xdfe8ff, 0.16 * o.sun.intensity); l.name = 'look-fill'; l.userData.armatureOutdoor = true; l.target.userData.armatureOutdoor = true; l.position.copy(v.at).add(new THREE.Vector3(0, 0.35 * v.at.length() + 1, 0)); const q = new THREE.Box3(); for (const x of this.photoOf) q.expandByObject(x); if (!q.isEmpty()) l.target.position.copy(q.getCenter(new THREE.Vector3())); this.arm.scene.add(l, l.target); }
    // A world that fills half the sky lights what is before it.
    if (low && o?.time === 'space' && !this.arm.scene.getObjectByName('look-worldlight')) { const w = this.worlds.find(q => q.made)!, l = new THREE.DirectionalLight(new THREE.Color(w.made.kind === 'earth' ? '#8fb7ff' : '#ffe2c0'), 0.22 * o.sun.intensity); l.name = 'look-worldlight'; l.userData.armatureOutdoor = true; l.position.copy(low).multiplyScalar(40); this.arm.scene.add(l, l.target); l.target.userData.armatureOutdoor = true; }
  }
  /** What is to be seen in the sky is put where the camera sees it, once that is known. */
  private skyFits(): void {
    this.worldsFit(); const o = this.outdoor, out = this.looksOut(); if (!o?.shows || o.sea || !out) return;
    const view = { turn: out.turn, up: out.up, half: out.half }; if (JSON.stringify(o.shows.view) === JSON.stringify(view)) return; const level = this.arm.scene.backgroundIntensity; showInSky(this.arm, o, { ...o.shows, view }); this.arm.scene.backgroundIntensity = level;
  }
  /** Water asked for with the light ("ground: { kind: 'water' }"), or as a cover: it is the land's, and is given to it. */
  protected wetness: LandSpec['water'] | null = null;
  /** What a town's ground was said to be of by land(): the light may be asked for afterwards. */
  protected pavedAs: { kind: string; color?: string } | null = null;
  protected groundSaid: Record<string, unknown> | null = null;
  /** The bed that a water brings, until it is laid. */
  protected bedOf: Bed | null = null;
  /** Ground out to the horizon, for look.outdoor and look.underwater. */
  protected layGround(ground: NonNullable<OutdoorOptions['ground']>): void {
    // Ground that runs to the horizon, so the scene has no edge: a disc a little below the scene's own ground, fading into the haze.
    const g = typeof ground === 'string' ? { kind: ground } : ground; only('look.outdoor ground', g as object, ['kind', 'color', 'y']); if ((g as { kind?: unknown }).kind === undefined) (g as { kind: string }).kind = 'earth';
    // The program's own land is the land: one laid under it would only be in its way.
    const own = this.arm.scene.getObjectByName('land'); if (own) this.arm.notes.push('look.outdoor: the part named "land" is the ground, so none is laid under it');
    else { const water = g.kind === 'water', disc = this.geo.cylinder(900, 0.2, { segments: 72, edge: 0 });
    const skin = this.mat.surface(String(g.kind), { scale: 1, ...(g.color === undefined ? {} : { color: g.color }) });
    const m = this.part('land', disc, water ? skin : farGround(skin), { at: [0, (g.y === undefined ? 0 : num(g.y, 'look.outdoor ground.y')) - 0.1 - (water ? 0 : 0.004), 0], fixed: true, finish: false });
    m.userData.armatureHorizon = true; HORIZON.add(m); m.userData.armatureBackdrop = false; }
  }

  /** What was said of the wind (look.outdoor). */
  protected windSaid: { power: number; from: number | null } | null = null;
  /** With wind the clouds go over, whatever else there is; so they do, slowly, where something else moves. */
  protected skies(): void {
    this.skyFits();
    const o = this.outdoor, power = this.windSaid ? this.windSaid.power : this.motion.motions.length ? 0.16 : 0, w = WIND.way.value; if (!o?.active || !power || o.sea || o.time === 'night' || !(this.arm.scene.background instanceof THREE.Texture)) return;
    if (!(w.z > 0)) { const c = [...this.arm.cameras.values()][0]?.camera, a = this.windSaid?.from == null ? null : THREE.MathUtils.degToRad(this.windSaid.from), v = a !== null ? new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)) : c ? new THREE.Vector3(1, 0, -0.35).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize() : new THREE.Vector3(1, 0, 0); w.set(v.x, v.z, power, 0); }
    cloudsGo(w.x, w.y, power, o.sun.position.clone().sub(o.sun.target.position).normalize()); if (!this.motion.motions.some(m => m.name === 'wind')) this.motion.animate('wind', setMoment, { duration: ROUND, loop: 'repeat', objects: [] });
  }
  /** The painted sky is a picture, not a lamp: it is drawn as bright as it was painted whatever exposure the ground asks
   * for. (Dimmed with the rest, a clear day came out as dusk.) */
  protected override skyLevel(exposure: number): void { if (this.outdoor && exposure > 0) { const level = Math.min(20, 1.1 / exposure); this.arm.scene.backgroundIntensity = level; hazeToSky(this.outdoor, level); } }
}
