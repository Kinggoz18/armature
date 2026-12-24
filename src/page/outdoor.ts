// Outdoor light (look.outdoor): a sky to see and to be lit by, a sun that casts shadows, and haze for depth.
//
// Three things separate a picture of a model from a picture of a place: something behind it, shadows that tie
// each thing to the ground, and distance that reads as distance. None needs a file: the sky is painted on a
// canvas from the run's seed, and the sun's shadow is fitted to whatever the scene holds each time that changes.
import type { Bed } from './wings/sea.ts';
import * as THREE from 'three';
import { mended, nearest } from './mend.ts';
import { num, options } from './geo/check.ts';
import type { Arm } from './arm.ts';
import { COUNTRY, GROWN, SCATTER, STREWN } from './marks.ts';
import { isBackdropMesh } from './sense.ts';
import { drawSky, type Shows, type SkyLook } from './sky.ts';
import { NIGHT } from './output.ts';

interface Time { zenith: string; horizon: string; mid?: string; ground: string; sun: number; sunPower: number; sky: number; elevation: number; haze: number; glow: string;
  /** The colour the sky lights with near the horizon, where it is not the colour that is seen: a low sun reddens the edge of the sky, and what it leaves in shadow is still lit by the blue above. */ fill?: string }
const TIMES: Record<string, Time> = {
  day: { zenith: '#1f66bd', horizon: '#a8cdea', ground: '#6f7a66', sun: 0xfff1dc, sunPower: 3.2, sky: 0.9, elevation: 48, haze: 0xd3e4ee, glow: 'rgba(255,250,235,' },
  morning: { zenith: '#4089d2', horizon: '#f4e3c8', mid: '#bcd8e8', ground: '#75725f', sun: 0xffebd0, sunPower: 2.8, sky: 0.8, elevation: 24, haze: 0xeadfce, glow: 'rgba(255,236,200,' },
  golden: { zenith: '#4d86c6', horizon: '#f6cf93', mid: '#c9d8dc', ground: '#6d6154', sun: 0xffd9a8, sunPower: 3.4, sky: 0.85, elevation: 14, haze: 0xeec9a4, glow: 'rgba(255,214,150,', fill: '#c9c6cf' },
  overcast: { zenith: '#aeb6bd', horizon: '#d7dbde', ground: '#77796f', sun: 0xffffff, sunPower: 0.7, sky: 1.6, elevation: 60, haze: 0xd4d8db, glow: 'rgba(255,255,255,' },
  dusk: { zenith: '#2f4a86', horizon: '#eeb088', mid: '#93a3bd', ground: '#4a4652', sun: 0xffb48c, sunPower: 1.9, sky: 1.25, elevation: 7, haze: 0xa88f9c, glow: 'rgba(255,190,140,', fill: '#8f9abf' },
  night: { zenith: '#0a1122', horizon: '#2a3a58', ground: '#181d28', sun: 0xc2d2ff, sunPower: 3.0, sky: 2.4, elevation: 40, haze: 0x1e2a40, glow: 'rgba(200,215,255,', fill: '#5a6f9c' },
  /** Where there is no air: one hard white light, and next to none from anywhere else. */
  space: { zenith: '#000000', horizon: '#000000', ground: '#000000', sun: 0xffffff, sunPower: 4.4, sky: 0.5, elevation: 32, haze: 0x000000, glow: 'rgba(255,255,255,', fill: '#39404c' },
};
/** While the moon hides the sun: deep twilight overhead, and the glow of an evening low down on all sides at once. */
const ECLIPSED: Time = { zenith: '#0e1730', horizon: '#c98456', mid: '#38456a', ground: '#23252f', sun: 0xcdd8f2, sunPower: 0.85, sky: 0.9, elevation: 45, haze: 0x5a5262, glow: 'rgba(210,220,255,', fill: '#56648c' };
/** What people call the weather. */
export const WEATHERS = ['clear', 'fair', 'overcast', 'rain', 'storm', 'snow', 'fog'] as const; export type Weather = (typeof WEATHERS)[number];
/** The weather that words speak of, or null. */
export const weatherOf = (said: unknown): Weather | null => { const w = typeof said === 'string' ? said.toLowerCase() : ''; return !w ? null : /storm|thunder|tempest|squall|gale|hail/.test(w) && !/after/.test(w) ? 'storm' : /snow|blizzard|flurr/.test(w) ? 'snow' : /\brain|drizzl|shower|pouring|downpour/.test(w) && !/after/.test(w) ? 'rain' : /\bfog|\bmist/.test(w) ? 'fog' : /overcast|cloudy|\bgr[ae]y\b/.test(w) ? 'overcast' : /clear|sunny|cloudless|bright/.test(w) ? 'clear' : /\bfair\b|\bfine\b/.test(w) ? 'fair' : null; };
/** Before a storm the sky is slate, and what light there is comes in low from where it is still open: warm when the sun stands low, pale otherwise. */
const stormy = (time: string): Time => { const t = TIMES[time], low = time === 'golden' || time === 'dusk' || time === 'morning'; return time === 'night' ? { ...t, zenith: '#080b12', horizon: '#1c2433', sunPower: 1.1, sky: 1.7 } : { ...t, zenith: low ? '#3c4148' : '#464c52', horizon: low ? '#d9c09a' : '#b6bbbc', mid: undefined, sun: low ? t.sun : 0xeef2f4, sunPower: low ? 2.7 : 0.8, sky: low ? 0.8 : 1.15, haze: low ? 0xb9a590 : 0x9aa1a5, glow: 'rgba(255,238,214,', fill: '#7f8a96' }; };
/** Thin air full of red dust: a sky of butterscotch, and a small sun with a pale glow about it. */
const MARS: Time = { zenith: '#9c6a45', horizon: '#ddb48b', ground: '#7a4028', sun: 0xffecd6, sunPower: 2.7, sky: 0.8, elevation: 30, haze: 0xd3a27a, glow: 'rgba(236,238,248,' };
export const ofMars = (said: unknown): boolean => typeof said === 'string' && /\bmars\b|\bmartian\b|\bred planet\b/i.test(said);
/** The sky that is seen, as against the one that lights: the film curve takes a third of a colour's strength away, and a clear day came out grey. */
const vivid = (hex: string): string => { const h = { h: 0, s: 0, l: 0 }, c = new THREE.Color(hex); c.getHSL(h, THREE.SRGBColorSpace); return `#${c.setHSL(h.h, Math.min(1, h.s * 1.45), h.l * 0.97, THREE.SRGBColorSpace).getHexString()}`; };
const seen = (t: Time): Time => ({ ...t, ...(t === TIMES.night || t === TIMES.dusk || t === TIMES.space || !Object.values(TIMES).includes(t) ? {} : { zenith: vivid(t.zenith), horizon: vivid(t.horizon) }) });
export const TIMES_OF_DAY = Object.keys(TIMES);
export interface OutdoorOptions { time?: string; sun?: { azimuth?: number; elevation?: number }; clouds?: number; haze?: number; shadows?: boolean; /** clear, fair, overcast, rain, storm, snow or fog. */ weather?: string;
  /** What is to be seen in it: 'aurora', 'milky way', 'rainbow', 'lightning', 'shooting stars', one or several, or { aurora: 0.8 }. */ sky?: unknown;
  /** 'full', 'half', 'crescent', or { size, full, azimuth, elevation }. */ moon?: unknown;
  /** Worlds that stand in it: 'saturn', { kind: 'gas', color, rings: true, across: 20, right: -10, up: 14 }, or several. */ planets?: unknown;
  /** In space: clouds of glowing gas among the stars, in a colour. */ nebula?: string;
  /** Ground out to the horizon: a surface kind, or { kind, color, y }. Laid by the kit. */
  ground?: string | { kind: string; color?: THREE.ColorRepresentation; y?: number } }
const SEEN_UP_THERE: [keyof Omit<Shows, 'moon' | 'auroraTint' | 'view' | 'nebula'>, RegExp, number][] = [['aurora', /aurora|borealis|australis|(?:northern|southern|polar) lights?/, 0.9], ['milky', /milky|galaxy|galactic|star(?:ry|s) band|starlit sky/, 0.9], ['rainbow', /rainbow/, 0.85], ['eclipse', /(?<!lunar )(?<!moon )\beclips/, 1], ['bolts', /lightning|\bthunder(?!ing|ous|ed\b)/, 1], ['meteors', /shooting[- ]?stars?|^shooting$|\bmeteors?\b|meteor shower|falling stars?|perseid/, 3]];
/** What words say is to be seen in the sky, and of the moon; null when nothing is. */
export function showsOf(sky: unknown, moon?: unknown): Shows | null {
  const out: Shows = {}, read = (v: unknown): void => { if (typeof v === 'string') { const t = v.toLowerCase(); for (const [k, r, d] of SEEN_UP_THERE) if (r.test(t)) out[k] = d; const m = /\bmoon\b/.test(t) ? moonOf((t.match(/(?:[\w-]+\s+){0,3}moon\b(?:\s+[\w-]+){0,2}/g) ?? [t]).join(' ')) : null; if (m) out.moon = m; } else if (Array.isArray(v)) v.forEach(read); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v as object)) { const hit = SEEN_UP_THERE.find(([n, r]) => n === k || r.test(k.toLowerCase().replace(/_|-/g, ' '))); if (hit) { if (x === true) out[hit[0]] = hit[2]; else if (typeof x === 'number' && x > 0) out[hit[0]] = hit[0] === 'bolts' || hit[0] === 'meteors' ? Math.max(1, x) : Math.min(1, x); else if (x && typeof x === 'object' && hit[0] === 'aurora') { out.aurora = Math.min(1, Number((x as { amount?: unknown }).amount) || 0.9); const c = (x as { color?: unknown }).color; if (typeof c === 'string') out.auroraTint = [c, '#a35cff']; } } else if (/moon/i.test(k)) out.moon = moonOf(x) ?? out.moon; } };
  read(sky); if (out.moon && typeof sky === 'string' && /\b(?:against|before|in front of|past|across|silhouetted|framed by|crossing)\b[^.]{0,30}\bmoon\b/i.test(sky)) out.moon = { ...out.moon, size: Math.max(6, out.moon.size ?? 0), behind: true };
  if (moon !== undefined) out.moon = moonOf(moon) ?? out.moon; return Object.keys(out).length ? out : null;
}
function moonOf(v: unknown): Shows['moon'] | null {
  if (typeof v === 'string') { const t = v.toLowerCase(); if (!/moon|full|half|crescent|new|huge|giant|big/.test(t) || /moonlit(?!.*moon\b)|moonlight(?!.*moon\b)/.test(t)) return null; const big = /huge|giant|enormous|supermoon/.test(t) ? 5 : /big|large|full/.test(t) ? 2.6 : 2; return { size: big, full: /crescent|sickle|thin/.test(t) ? 0.16 : /half|quarter/.test(t) ? 0.5 : 1 }; }
  if (v && typeof v === 'object') { const q = v as Record<string, unknown>, n = (k: string, lo: number, hi: number): number | undefined => (typeof q[k] === 'number' && Number.isFinite(q[k]) ? Math.max(lo, Math.min(hi, q[k] as number)) : undefined), phase = typeof q.phase === 'string' ? moonOf(`${q.phase} moon`)?.full : n('phase', 0, 1); return { size: n('size', 0.3, 12) ?? 2, full: n('full', 0, 1) ?? phase ?? 1, ...(n('azimuth', -360, 360) === undefined ? {} : { azimuth: n('azimuth', -360, 360) }), ...(n('elevation', 1, 85) === undefined ? {} : { elevation: n('elevation', 1, 85) }) }; }
  return null;
}
export interface Outdoor { /** What its sky was drawn from, and what else is seen in it. */ paints?: SkyLook; shows?: Shows | null; time: string; /** What was said of the weather. */ weather?: Weather | null; /** The colours of its light where they are not those of the hour. */ tone?: Time; azimuth: number; elevation: number; clouds: number; haze: number; shadows: boolean; sun: THREE.DirectionalLight; fog: THREE.Fog | null; sky: THREE.Texture; lit: THREE.Texture; active: boolean; lines: string[]; /** Under water instead: the colour it all goes out into, and how it is fitted to what is there. */ sea?: { tint: THREE.Color; /** How many metres one sees. */ clear: number; /** What is laid on the bed where the program lays nothing, and how high the surface is. */ bed: Bed | null; top: number | null; fit(centre: THREE.Vector3, size: number, eye: number): void };
  /** A wide land fits the sun's shadow and the haze itself (nature/site.ts): called in place of the fit to a box. */ wide?: () => void }

/** The sky that lights, as an equirectangular picture (the one that is seen is drawn in sky.ts): zenith to horizon above, ground colour below, a glow where the sun is, clouds. */
function paintSky(t: Time, time: string, azimuth: number, elevation: number, clouds: number, seed: number): THREE.CanvasTexture {
  const W = 1024, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const up = g.createLinearGradient(0, 0, 0, H / 2); up.addColorStop(0, t.zenith); up.addColorStop(0.62, mixHex(t.zenith, t.horizon, 0.35)); up.addColorStop(0.84, mixHex(t.zenith, t.horizon, 0.62)); up.addColorStop(0.985, t.horizon); up.addColorStop(1, t.horizon); g.fillStyle = up; g.fillRect(0, 0, W, H / 2);
  const down = g.createLinearGradient(0, H / 2, 0, H); down.addColorStop(0, t.horizon); down.addColorStop(0.45, t.horizon); down.addColorStop(1, t.ground); g.fillStyle = down; g.fillRect(0, H / 2, W, H / 2);
  // three reads an equirectangular picture with u = 0.5 at -Z... the sun's place is found the same way the renderer looks it up.
  const dir = sunDirection(azimuth, elevation), u = Math.atan2(dir.z, dir.x) / (2 * Math.PI) + 0.5, v = Math.asin(Math.max(-1, Math.min(1, dir.y))) / Math.PI + 0.5;
  const sx = u * W, sy = (1 - v) * H;
  for (const dx of [-W, 0, W]) { const glow = g.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, 150); glow.addColorStop(0, t.glow + '0.95)'); glow.addColorStop(0.07, t.glow + '0.6)'); glow.addColorStop(1, t.glow + '0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H / 2 + 20); }
  let x = (seed * 2654435761) >>> 0 || 1; const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lit = time === 'night' ? '70,80,105' : time === 'dusk' || time === 'golden' ? '255,214,190' : '255,255,255';
  for (let i = 0; i < Math.round(clouds * 46); i++) {
    const cx = rnd() * W, cy = H * (0.2 + rnd() * 0.27), size = 0.5 + rnd();
    for (let j = 0; j < 18; j++) { const px = cx + (rnd() - 0.5) * 150 * size, py = cy + (rnd() - 0.5) * 22 * size, rx = (20 + rnd() * 46) * size, ry = (7 + rnd() * 12) * size; g.fillStyle = `rgba(${lit},${0.05 + rnd() * 0.1})`;
      for (const dx of [-W, 0, W]) { g.beginPath(); g.ellipse(px + dx, py, rx, ry, 0, 0, Math.PI * 2); g.fill(); } }
  }
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const mixHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/** Azimuth is measured from +Z (towards a camera that looks along -Z) round towards +X; elevation up from the horizon. */
function sunDirection(azimuth: number, elevation: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuth), e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

/** The colours of the sky that is seen, for who paints it anew (nature/sky.ts). */
export const skyColours = (o: Outdoor): { zenith: THREE.Color; horizon: THREE.Color; light: THREE.Color; dir: THREE.Vector3 } => { const t = seen(o.tone ?? TIMES[o.time]); return { zenith: new THREE.Color(t.zenith), horizon: new THREE.Color(t.horizon), light: new THREE.Color(t.sun), dir: sunDirection(o.azimuth, o.elevation) }; };
/** The haze ends in the colour the sky has at the horizon as it is shown, so ground that fades away leaves no line. */
export function hazeToSky(o: Outdoor, level: number): void { if (o.sea) o.fog?.color.copy(o.sea.tint).multiplyScalar(level); else o.fog?.color.set(seen(o.tone ?? TIMES[o.time]).horizon).multiplyScalar(level); }
const SAID_OF_TIME: Record<string, string> = { noon: 'day', midday: 'day', daytime: 'day', afternoon: 'day', sunny: 'day', clear: 'day', dawn: 'morning', sunrise: 'morning', sunset: 'golden', evening: 'golden', 'late afternoon': 'golden', 'golden hour': 'golden', 'golden-hour': 'golden', twilight: 'dusk', 'blue hour': 'dusk', midnight: 'night', 'outer space': 'space', orbit: 'space', cosmos: 'space', cloudy: 'overcast', grey: 'overcast', gray: 'overcast', foggy: 'overcast', rain: 'overcast', rainy: 'overcast', storm: 'overcast', stormy: 'overcast', winter: 'overcast' };
export function makeOutdoor(arm: Arm, opts: OutdoorOptions, fail: (m: string) => never): Outdoor {
  opts = { ...options<OutdoorOptions>('look.outdoor', opts ?? {}, ['time', 'sun', 'clouds', 'haze', 'shadows', 'weather', 'sky', 'moon', 'planets', 'nebula']) }; let shows = showsOf(opts.sky, opts.moon); if (typeof opts.nebula === 'string') shows = { ...shows, nebula: opts.nebula };
  // The weather may be said by itself or in place of the hour ("stormy", "a foggy morning").
  const weather = weatherOf(opts.weather) ?? (typeof opts.time === 'string' && !TIMES[opts.time] ? weatherOf(opts.time) : null), grey = weather !== null && weather !== 'clear' && weather !== 'fair'; if (typeof opts.time === 'string' && !TIMES[opts.time] && weather) { const hour = Object.keys(SAID_OF_TIME).concat(TIMES_OF_DAY).find(k => new RegExp(`\\b${k}\\b`, 'i').test(opts.time!) && weatherOf(k) === null); opts.time = hour ? SAID_OF_TIME[hour] ?? hour : 'overcast'; }
  // A sun that is said to stand under the horizon says the hour: it is night, or the light after it has set. What light there is then comes from where that hour has it.
  const deep = opts.sun && typeof opts.sun === 'object' && typeof opts.sun.elevation === 'number' && opts.sun.elevation < 2 ? opts.sun.elevation : null;
  let time = opts.time ?? (deep !== null && deep < 0 ? (deep < -6 ? 'night' : 'dusk') : grey ? 'overcast' : 'day'); if (weather && weather !== 'storm' && grey && time !== 'night' && time !== 'dusk') time = 'overcast'; if (!TIMES[time]) { const like = (SAID_OF_TIME[String(time).toLowerCase().trim()] ?? nearest(String(time), TIMES_OF_DAY) ?? fail(`look.outdoor: unknown time "${String(time).slice(0, 40)}"; use one of ${TIMES_OF_DAY.join(', ')}`)) as typeof time; mended(`look.outdoor: there is no time "${String(time).slice(0, 40)}"; "${like}" is used (the times are ${TIMES_OF_DAY.join(', ')})`); time = like; }
  const red = time !== 'space' && [opts.sky].flat().some(ofMars), hid = !red && time !== 'space' && !!showsOf(opts.sky)?.eclipse, t = red ? MARS : hid ? ECLIPSED : weather === 'storm' ? stormy(time) : TIMES[time], within = (name: string, v: unknown, lo: number, hi: number, d: number): number => (typeof v !== 'number' || !Number.isFinite(v) ? d : num('look.outdoor', name, v, lo, hi));
  if (opts.sun !== undefined && (typeof opts.sun !== 'object' || opts.sun === null)) { mended('look.outdoor: sun is { azimuth, elevation } in degrees; what was given is left out'); delete opts.sun; }
  const azimuth = within('sun.azimuth', opts.sun?.azimuth, -360, 360, -40), own = weather === 'storm' && time === 'overcast' ? 34 : t.elevation, elevation = deep !== null ? (time === 'night' || deep < -6 ? own : 2) : within('sun.elevation', opts.sun?.elevation, 2, 90, own);
  const clouds = time === 'space' || red ? 0 : within('clouds', opts.clouds, 0, 1, weather === 'clear' ? 0.06 : weather === 'fair' ? 0.35 : grey || time === 'overcast' ? 1 : 0.4), haze = time === 'space' ? 0 : within('haze', opts.haze, 0, 1, red ? 0.45 : weather === 'fog' ? 0.95 : weather === 'rain' || weather === 'snow' ? 0.6 : weather === 'storm' ? 0.35 : 0.3), shadows = opts.shadows !== false;
  // The outdoor light has a mark of its own: a light.rig declared beside it replaces a preset's lights, not the sun.
  for (const o of [...arm.scene.children]) if (o.userData.armatureLook || o.userData.armatureOutdoor) arm.scene.remove(o);
  const look = seen(t), paints: SkyLook = { zenith: look.zenith, horizon: look.horizon, ground: look.ground, ...(look.mid ? { mid: look.mid } : {}), sun: t.sun, to: sunDirection(azimuth, elevation), clouds, kind: weather === 'storm' && time !== 'night' ? 'storm' : time === 'space' ? 'space' : time === 'night' ? 'night' : time === 'overcast' ? 'overcast' : time === 'day' ? 'day' : 'low', seed: arm.seed, ...(shows ? { shows } : {}) }, sky = drawSky(arm.renderer, paints), lit = paintSky(t.fill ? { ...t, horizon: t.fill } : t, time, azimuth, elevation, weather === 'storm' ? 0.2 : clouds, arm.seed);
  arm.scene.background = sky; arm.scene.environment = lit; arm.scene.environmentIntensity = t.sky * 0.55;
  arm.renderer.toneMapping = THREE.AgXToneMapping;
  const mark = <T extends THREE.Object3D>(o: T, name: string): T => { o.userData.armatureOutdoor = true; o.name = name; arm.scene.add(o); return o; };
  mark(new THREE.HemisphereLight(new THREE.Color(t.fill ?? t.horizon), new THREE.Color(t.ground), t.sky * 0.5), 'look-sky');
  const sun = mark(new THREE.DirectionalLight(t.sun, t.sunPower), 'look-sun'); mark(sun.target, 'look-sun-target');
  // How broad the sun is as it shines, in degrees from its middle: a clear one half a degree, through haze and thin cloud more, and behind a closed sky it is nowhere.
  sun.userData.armatureSize = time === 'overcast' && weather !== 'storm' ? 12 : weather === 'storm' ? (time === 'overcast' ? 7 : 1.6) : 0.4 + 1.1 * clouds * clouds + 0.9 * haze;
  const fog = haze > 0 ? new THREE.Fog(t.haze, 1e5, 1e6) : null; arm.scene.fog = fog;
  NIGHT.value = time === 'night' ? 1 : time === 'dusk' ? 0.2 : 0;
  const out: Outdoor = { time, azimuth, elevation, clouds, haze, shadows, sun, fog, sky, lit, active: true, lines: [], weather, paints, shows: null, ...(weather === 'storm' || red || hid ? { tone: t } : {}) };
  if (shows) showInSky(arm, out, shows); return out;
}
/** The same sky with something to be seen in it, and the light that comes from there: green from northern lights, a flash from where the lightning is. */
export function showInSky(arm: Arm, o: Outdoor, shows: Shows): void {
  if (!o.paints || o.sea) return; o.shows = shows; const sky = drawSky(arm.renderer, { ...o.paints, shows }); if (arm.scene.background === o.sky || !arm.scene.background) arm.scene.background = sky; o.sky = sky;
  for (const c of [...arm.scene.children]) if (c.userData.armatureSkyLight) arm.scene.remove(c); const mark = <T extends THREE.Object3D>(q: T, name: string): T => { q.userData.armatureOutdoor = true; q.userData.armatureSkyLight = true; q.name = name; arm.scene.add(q); return q; }, dark = o.time === 'night' || o.time === 'dusk';
  if (shows.aurora && dark) mark(new THREE.HemisphereLight(new THREE.Color(shows.auroraTint?.[0] ?? '#58ff9c'), new THREE.Color('#12301f'), 0.22 * shows.aurora * o.sun.intensity), 'look-aurora');
  if (shows.bolts) { const flash = mark(new THREE.DirectionalLight(0xd4dcff, (dark ? 1.1 : 0.7) * o.sun.intensity), 'look-lightning'); flash.position.set(6, 22, -30); mark(flash.target, 'look-lightning-target'); }
}
/** The box of what the scene holds, backdrops aside, with every transform up to date. Hidden things count: a level of
 * detail that is not showing now, or a part a claim switches on, must fall inside the shadow too. */
export function sceneBox(arm: Arm, skip?: (m: THREE.Mesh) => boolean): THREE.Box3 {
  arm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3(), one = new THREE.Box3();
  arm.scene.traverse(o => { if (Array.isArray(o.userData.armatureWay)) for (const p of o.userData.armatureWay as THREE.Vector3[]) box.expandByPoint(p);   // and all the places it goes to
    const m = o as THREE.Mesh; if (!m.isMesh || isBackdropMesh(m) || !m.geometry || m.userData.armatureHorizon || skip?.(m)) return; const of = m.parent?.userData.armatureLodOf; if (of && of !== m) return;   // a lower level of detail follows its part only at a render
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const im = m as THREE.InstancedMesh; if (im.isInstancedMesh) im.computeBoundingBox(); box.union(one.copy(im.isInstancedMesh ? im.boundingBox! : m.geometry.boundingBox!).applyMatrix4(m.matrixWorld)); });
  return box;
}
/** Fit the sun's shadow and the haze to what the scene holds. Called when the program has finished and at each solve,
 * never from inside a render: a measuring pass swaps materials and hides objects, and a fit taken then would be of
 * that pass, not of the scene. */
export function fitOutdoor(arm: Arm, o: Outdoor): void {
  if (!o.active) return;
  // Under water the light is about what swims there, not about the bed, which goes on to the horizon.
  const some = o.sea ? sceneBox(arm, m => COUNTRY.has(m) || GROWN.has(m) || STREWN.has(m) || SCATTER.has(m) || /^(bed-|lily-|corals)/.test(m.name) || /^(bed-|lily-)/.test(m.parent?.name ?? '')) : null, box = some && !some.isEmpty() ? some : sceneBox(arm); if (!box.isEmpty()) fit(arm, o, o.tone ?? TIMES[o.time], box);
}
/** Take the outdoor light out again (a look.preset after it replaces it). */
export function removeOutdoor(arm: Arm, o: Outdoor): void {
  o.active = false; NIGHT.value = 0;
  for (const x of [...arm.scene.children]) if (x.userData.armatureOutdoor) arm.scene.remove(x);
  if (arm.scene.fog === o.fog) arm.scene.fog = null;
  if (arm.scene.environment === o.lit) arm.scene.environment = null;
  if (arm.scene.background === o.sky) arm.scene.background = null;
}
/** Make a directional light cast shadows over everything in `box`, from where it stands: the shadow's frame covers the
 * box as seen along the light, and what casts and receives is set (backdrops and clear materials do not cast). */
export function castShadows(arm: Arm, light: THREE.DirectionalLight, box: THREE.Box3): void {
  arm.renderer.shadowMap.enabled = true; arm.renderer.shadowMap.type = THREE.PCFShadowMap; light.castShadow = true; light.shadow.radius = 2.5;
  // One shadow map over a land kilometres wide has texels metres wide, and lays dark squares on the grass: it covers what is near the camera then.
  const NEAR = 150, eye = arm.cameras.values().next().value?.camera; if (eye && box.getSize(new THREE.Vector3()).length() / 2 > NEAR * 1.6) { eye.updateMatrixWorld(true); const at = eye.getWorldPosition(new THREE.Vector3()), way = eye.getWorldDirection(new THREE.Vector3()).setY(0); if (way.lengthSq() > 1e-6) at.addScaledVector(way.normalize(), NEAR * 0.75); const near = new THREE.Box3(at.clone().subScalar(NEAR), at.clone().addScalar(NEAR)).intersect(box); if (!near.isEmpty()) box = near; }
  const centre = box.getCenter(new THREE.Vector3()), r = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
  light.updateMatrixWorld(); light.target.updateMatrixWorld();
  const from = light.getWorldPosition(new THREE.Vector3()), dir = light.target.getWorldPosition(new THREE.Vector3()).sub(from).normalize();
  // A margin, so something that moves a little (motion is sampled later) stays inside the shadow.
  const along = centre.clone().sub(from).dot(dir), off = centre.clone().sub(from).addScaledVector(dir, -along).length(), half = (r + off) * 1.1;
  const cam = light.shadow.camera; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = Math.max(0.01, along - r * 1.05); cam.far = Math.max(cam.near + 0.1, along + r * 1.05); cam.updateProjectionMatrix();
  const size = half > 40 ? 4096 : 2048; if (light.shadow.mapSize.x !== size) { light.shadow.mapSize.set(size, size); light.shadow.map?.dispose(); light.shadow.map = null as never; }
  // A texel of shadow covers 2 * half / size metres: the offsets that hide shadow acne scale with it.
  light.shadow.normalBias = Math.min(0.03, Math.max(0.002, ((2 * half) / size) * 1.5)); light.shadow.bias = -Math.max(0.00005, ((2 * half) / size) * 0.01);
  arm.scene.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; const back = isBackdropMesh(m), clear = (Array.isArray(m.material) ? m.material : [m.material]).some(k => k?.transparent && k.opacity < 0.9); m.castShadow = !back && !clear && !m.userData.armatureFlat; m.receiveShadow = !back; });
}
function fit(arm: Arm, o: Outdoor, t: Time, box: THREE.Box3): void {
  const centre = box.getCenter(new THREE.Vector3()), r = Math.max(0.5, box.getSize(new THREE.Vector3()).length() / 2), dir = sunDirection(o.azimuth, o.elevation);
  o.sun.target.position.copy(centre); o.sun.position.copy(centre).addScaledVector(dir, r * 2.5); o.sun.target.updateMatrixWorld(); o.sun.updateMatrixWorld();
  if (o.sea) { o.sea.fit(centre, r, Math.max(r * 2, ...[...arm.cameras.values()].map(c => c.camera.position.distanceTo(centre)))); if (o.wide) o.wide(); else if (o.shadows) castShadows(arm, o.sun, box); return; }
  if (o.wide) { o.wide(); return; }
  if (o.shadows) castShadows(arm, o.sun, box);
  // Haze: nothing within the scene's own width is touched; a far backdrop fades towards the sky's horizon colour.
  // The fog object was made with the sky and is only resized here: a measuring pass sets scene.fog aside while it
  // draws and puts back what it found, so a fog first made during such a pass would be lost.
  // It starts behind the subject as every camera sees it: a close view of a car stood four metres into its own haze.
  if (o.fog) {
    // By night the air is lighter than the ground under it: it is seen sooner, and the land goes up into the sky and not into a black band.
    const dark = o.time === 'night' || o.time === 'dusk' ? 0.45 : 1;
    const behind = Math.max(0, ...[...arm.cameras.values()].map(c => c.camera.position.distanceTo(centre) + r));
    o.fog.near = Math.max(r * (3 - 2 * o.haze), Math.min(behind, r * 12)); o.fog.near *= dark < 1 ? 0.8 : 1; o.fog.far = Math.max(r * (30 - 24 * o.haze) * dark, o.fog.near + (40 + 260 * (1 - o.haze)) * dark);
  }
}
