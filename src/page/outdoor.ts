// Outdoor light (look.outdoor): a sky to see and to be lit by, a sun that casts shadows, and haze for depth.
//
// Three things separate a picture of a model from a picture of a place: something behind it, shadows that tie
// each thing to the ground, and distance that reads as distance. None needs a file: the sky is painted on a
// canvas from the run's seed, and the sun's shadow is fitted to whatever the scene holds each time that changes.
import * as THREE from 'three';
import { mended, nearest } from './mend.ts';
import { num, options } from './geo/check.ts';
import type { Arm } from './arm.ts';
import { isBackdropMesh } from './sense.ts';

interface Time { zenith: string; horizon: string; ground: string; sun: number; sunPower: number; sky: number; elevation: number; haze: number; glow: string }
const TIMES: Record<string, Time> = {
  day: { zenith: '#1f66bd', horizon: '#a8cdea', ground: '#6f7a66', sun: 0xfff1dc, sunPower: 3.2, sky: 0.9, elevation: 48, haze: 0xd3e4ee, glow: 'rgba(255,250,235,' },
  morning: { zenith: '#4b8fd0', horizon: '#f3dcc0', ground: '#75725f', sun: 0xffe2bd, sunPower: 2.8, sky: 0.8, elevation: 24, haze: 0xeadfce, glow: 'rgba(255,236,200,' },
  golden: { zenith: '#5a7fb8', horizon: '#f6b77a', ground: '#6d5a4a', sun: 0xffb46e, sunPower: 3.0, sky: 0.6, elevation: 12, haze: 0xf0c49a, glow: 'rgba(255,200,130,' },
  overcast: { zenith: '#aeb6bd', horizon: '#d7dbde', ground: '#77796f', sun: 0xffffff, sunPower: 0.7, sky: 1.6, elevation: 60, haze: 0xd4d8db, glow: 'rgba(255,255,255,' },
  dusk: { zenith: '#27335e', horizon: '#e08a6a', ground: '#3a3440', sun: 0xff9a70, sunPower: 1.4, sky: 0.5, elevation: 5, haze: 0x9a7f8c, glow: 'rgba(255,170,120,' },
  night: { zenith: '#070b18', horizon: '#1b2740', ground: '#10131a', sun: 0xb9ccff, sunPower: 0.9, sky: 0.25, elevation: 40, haze: 0x141c2c, glow: 'rgba(200,215,255,' },
};
/** The sky that is seen, as against the one that lights: the film curve takes a third of a colour's strength away, and a clear day came out grey. */
const vivid = (hex: string): string => { const h = { h: 0, s: 0, l: 0 }, c = new THREE.Color(hex); c.getHSL(h, THREE.SRGBColorSpace); return `#${c.setHSL(h.h, Math.min(1, h.s * 1.45), h.l * 0.97, THREE.SRGBColorSpace).getHexString()}`; };
const seen = (t: Time): Time => ({ ...t, zenith: vivid(t.zenith), horizon: vivid(t.horizon) });
export const TIMES_OF_DAY = Object.keys(TIMES);
export interface OutdoorOptions { time?: string; sun?: { azimuth?: number; elevation?: number }; clouds?: number; haze?: number; shadows?: boolean;
  /** Ground out to the horizon: a surface kind, or { kind, color, y }. Laid by the kit. */
  ground?: string | { kind: string; color?: THREE.ColorRepresentation; y?: number } }
export interface Outdoor { time: string; azimuth: number; elevation: number; clouds: number; haze: number; shadows: boolean; sun: THREE.DirectionalLight; fog: THREE.Fog | null; sky: THREE.Texture; lit: THREE.Texture; active: boolean; lines: string[];
  /** A wide land fits the sun's shadow and the haze itself (nature/site.ts): called in place of the fit to a box. */ wide?: () => void }

/** The sky as an equirectangular picture: zenith to horizon above, ground colour below, a glow where the sun is, clouds. */
function paintSky(t: Time, time: string, azimuth: number, elevation: number, clouds: number, seed: number, heaps = false): THREE.CanvasTexture {
  const W = heaps ? 2048 : 1024, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const up = g.createLinearGradient(0, 0, 0, H / 2); up.addColorStop(0, t.zenith); up.addColorStop(0.62, mixHex(t.zenith, t.horizon, 0.35)); up.addColorStop(0.84, mixHex(t.zenith, t.horizon, 0.62)); up.addColorStop(0.985, t.horizon); up.addColorStop(1, t.horizon); g.fillStyle = up; g.fillRect(0, 0, W, H / 2);
  const down = g.createLinearGradient(0, H / 2, 0, H); down.addColorStop(0, t.horizon); down.addColorStop(0.45, t.horizon); down.addColorStop(1, t.ground); g.fillStyle = down; g.fillRect(0, H / 2, W, H / 2);
  // three reads an equirectangular picture with u = 0.5 at -Z... the sun's place is found the same way the renderer looks it up.
  const dir = sunDirection(azimuth, elevation), u = Math.atan2(dir.z, dir.x) / (2 * Math.PI) + 0.5, v = Math.asin(Math.max(-1, Math.min(1, dir.y))) / Math.PI + 0.5;
  const sx = u * W, sy = (1 - v) * H;
  for (const dx of [-W, 0, W]) { const glow = g.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, 150); glow.addColorStop(0, t.glow + '0.95)'); glow.addColorStop(0.07, t.glow + '0.6)'); glow.addColorStop(1, t.glow + '0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H / 2 + 20); }
  let x = (seed * 2654435761) >>> 0 || 1; const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lit = time === 'night' ? '70,80,105' : time === 'dusk' || time === 'golden' ? '255,214,190' : '255,255,255';
  if (heaps && clouds > 0 && time !== 'overcast') paintHeaps(g, W, H, t, lit, dir, clouds, rnd);
  else for (let i = 0; i < Math.round(clouds * 46); i++) {
    const cx = rnd() * W, cy = H * (0.2 + rnd() * 0.27), size = 0.5 + rnd();
    for (let j = 0; j < 18; j++) { const px = cx + (rnd() - 0.5) * 150 * size, py = cy + (rnd() - 0.5) * 22 * size, rx = (20 + rnd() * 46) * size, ry = (7 + rnd() * 12) * size; g.fillStyle = `rgba(${lit},${0.05 + rnd() * 0.1})`;
      for (const dx of [-W, 0, W]) { g.beginPath(); g.ellipse(px + dx, py, rx, ry, 0, 0, Math.PI * 2); g.fill(); } }
  }
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
/** Fair-weather clouds: heaps with a flat, shaded foot and bright tops on the sun's side, larger overhead and smaller towards the
 * horizon, where most pictures look. */
function paintHeaps(g: CanvasRenderingContext2D, W: number, H: number, t: Time, lit: string, sun: THREE.Vector3, clouds: number, rnd: () => number): void {
  const shade = new THREE.Color(t.zenith).lerp(new THREE.Color(t.horizon), 0.62).lerp(new THREE.Color('#8f9aa8'), 0.42), s = shade.getHex(THREE.SRGBColorSpace), dark = `${(s >> 16) & 255},${(s >> 8) & 255},${s & 255}`, su = Math.atan2(sun.z, sun.x) / (2 * Math.PI) + 0.5;
  const puff = (x: number, y: number, r: number, rgb: string, a: number) => { for (const dx of [-W, 0, W]) { if (x + dx < -r || x + dx > W + r) continue; const q = g.createRadialGradient(x + dx, y, r * 0.12, x + dx, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.62, `rgba(${rgb},${a * 0.85})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y - r, 2 * r, 2 * r); } };
  const list = Array.from({ length: Math.round(6 + clouds * 34) }, () => ({ e: 3 + 34 * rnd() ** 1.5, u: rnd(), k: 0.6 + 0.9 * rnd() })).sort((a, b) => a.e - b.e);
  for (const { e, u, k } of list) {
    const size = (W / 2048) * k * (26 + e * 4.4), x0 = u * W, foot = H * (0.5 - e / 180), long = size * (1.7 + 1.5 * rnd()), tall = size * (0.5 + 0.55 * rnd()), left = ((su - u + 1.5) % 1) - 0.5 > 0 ? 1 : -1, faint = Math.min(1, 0.4 + e / 16), heads = Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => ({ at: (rnd() - 0.5) * 1.3, h: 0.55 + 0.45 * rnd() }));
    const n = 46, spots = Array.from({ length: n }, () => { const a = (rnd() * 2 - 1), top = Math.max(0.12, ...heads.map(p => p.h * Math.exp(-(((a - p.at) / 0.36) ** 2)))) * (1 - Math.abs(a) ** 3), b = rnd() ** 0.8 * top; return { x: x0 + a * long, y: foot - b * tall, r: size * (0.2 + 0.26 * rnd()) * (1 - 0.35 * Math.abs(a)), b: b / Math.max(0.2, top) }; }).sort((p, q) => p.b - q.b);
    for (const p of spots) puff(p.x, p.y + size * 0.05, p.r * 1.12, dark, 0.34 * faint);
    for (const p of spots) puff(p.x + left * p.r * 0.22, p.y - p.r * 0.24, p.r * 0.92, lit, (0.16 + 0.62 * p.b) * faint);
  }
}
const mixHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/** Azimuth is measured from +Z (towards a camera that looks along -Z) round towards +X; elevation up from the horizon. */
function sunDirection(azimuth: number, elevation: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuth), e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

/** The colours of the sky that is seen, for who paints it anew (nature/sky.ts). */
export const skyColours = (o: Outdoor): { zenith: THREE.Color; horizon: THREE.Color; light: THREE.Color; dir: THREE.Vector3 } => { const t = seen(TIMES[o.time]); return { zenith: new THREE.Color(t.zenith), horizon: new THREE.Color(t.horizon), light: new THREE.Color(t.sun), dir: sunDirection(o.azimuth, o.elevation) }; };
/** The haze ends in the colour the sky has at the horizon as it is shown, so ground that fades away leaves no line. */
export function hazeToSky(o: Outdoor, level: number): void { o.fog?.color.set(seen(TIMES[o.time]).horizon).multiplyScalar(level); }
const SAID_OF_TIME: Record<string, string> = { noon: 'day', midday: 'day', daytime: 'day', afternoon: 'day', sunny: 'day', clear: 'day', dawn: 'morning', sunrise: 'morning', sunset: 'golden', evening: 'golden', 'late afternoon': 'golden', 'golden hour': 'golden', 'golden-hour': 'golden', twilight: 'dusk', 'blue hour': 'dusk', midnight: 'night', cloudy: 'overcast', grey: 'overcast', gray: 'overcast', foggy: 'overcast', rain: 'overcast', rainy: 'overcast', storm: 'overcast', stormy: 'overcast', winter: 'overcast' };
export function makeOutdoor(arm: Arm, opts: OutdoorOptions, fail: (m: string) => never): Outdoor {
  opts = { ...options<OutdoorOptions>('look.outdoor', opts ?? {}, ['time', 'sun', 'clouds', 'haze', 'shadows']) };
  let time = opts.time ?? 'day'; if (!TIMES[time]) { const like = (SAID_OF_TIME[String(time).toLowerCase().trim()] ?? nearest(String(time), TIMES_OF_DAY) ?? fail(`look.outdoor: unknown time "${String(time).slice(0, 40)}"; use one of ${TIMES_OF_DAY.join(', ')}`)) as typeof time; mended(`look.outdoor: there is no time "${String(time).slice(0, 40)}"; "${like}" is used (the times are ${TIMES_OF_DAY.join(', ')})`); time = like; }
  const t = TIMES[time], within = (name: string, v: unknown, lo: number, hi: number, d: number): number => (typeof v !== 'number' || !Number.isFinite(v) ? d : num('look.outdoor', name, v, lo, hi));
  if (opts.sun !== undefined && (typeof opts.sun !== 'object' || opts.sun === null)) { mended('look.outdoor: sun is { azimuth, elevation } in degrees; what was given is left out'); delete opts.sun; }
  const azimuth = within('sun.azimuth', opts.sun?.azimuth, -360, 360, -40), elevation = within('sun.elevation', opts.sun?.elevation, 2, 90, t.elevation);
  const clouds = within('clouds', opts.clouds, 0, 1, time === 'overcast' ? 1 : 0.4), haze = within('haze', opts.haze, 0, 1, 0.3), shadows = opts.shadows !== false;
  // The outdoor light has a mark of its own: a light.rig declared beside it replaces a preset's lights, not the sun.
  for (const o of [...arm.scene.children]) if (o.userData.armatureLook || o.userData.armatureOutdoor) arm.scene.remove(o);
  const sky = paintSky(seen(t), time, azimuth, elevation, clouds, arm.seed, true), lit = paintSky(t, time, azimuth, elevation, clouds, arm.seed);
  arm.scene.background = sky; arm.scene.environment = lit; arm.scene.environmentIntensity = t.sky * 0.55;
  arm.renderer.toneMapping = THREE.AgXToneMapping;
  const mark = <T extends THREE.Object3D>(o: T, name: string): T => { o.userData.armatureOutdoor = true; o.name = name; arm.scene.add(o); return o; };
  mark(new THREE.HemisphereLight(new THREE.Color(t.horizon), new THREE.Color(t.ground), t.sky * 0.5), 'look-sky');
  const sun = mark(new THREE.DirectionalLight(t.sun, t.sunPower), 'look-sun'); mark(sun.target, 'look-sun-target');
  const fog = haze > 0 ? new THREE.Fog(t.haze, 1e5, 1e6) : null; arm.scene.fog = fog;
  const out: Outdoor = { time, azimuth, elevation, clouds, haze, shadows, sun, fog, sky, lit, active: true, lines: [] };
  return out;
}
/** The box of what the scene holds, backdrops aside, with every transform up to date. Hidden things count: a level of
 * detail that is not showing now, or a part a claim switches on, must fall inside the shadow too. */
export function sceneBox(arm: Arm): THREE.Box3 {
  arm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3(), one = new THREE.Box3();
  arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || isBackdropMesh(m) || !m.geometry || m.userData.armatureHorizon) return; const of = m.parent?.userData.armatureLodOf; if (of && of !== m) return;   // a lower level of detail follows its part only at a render
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const im = m as THREE.InstancedMesh; if (im.isInstancedMesh) im.computeBoundingBox(); box.union(one.copy(im.isInstancedMesh ? im.boundingBox! : m.geometry.boundingBox!).applyMatrix4(m.matrixWorld)); });
  return box;
}
/** Fit the sun's shadow and the haze to what the scene holds. Called when the program has finished and at each solve,
 * never from inside a render: a measuring pass swaps materials and hides objects, and a fit taken then would be of
 * that pass, not of the scene. */
export function fitOutdoor(arm: Arm, o: Outdoor): void {
  if (!o.active) return;
  const box = sceneBox(arm); if (!box.isEmpty()) fit(arm, o, TIMES[o.time], box);
}
/** Take the outdoor light out again (a look.preset after it replaces it). */
export function removeOutdoor(arm: Arm, o: Outdoor): void {
  o.active = false;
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
  arm.scene.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; const back = isBackdropMesh(m), clear = (Array.isArray(m.material) ? m.material : [m.material]).some(k => k?.transparent && k.opacity < 0.9); m.castShadow = !back && !clear; m.receiveShadow = !back; });
}
function fit(arm: Arm, o: Outdoor, t: Time, box: THREE.Box3): void {
  const centre = box.getCenter(new THREE.Vector3()), r = Math.max(0.5, box.getSize(new THREE.Vector3()).length() / 2), dir = sunDirection(o.azimuth, o.elevation);
  o.sun.target.position.copy(centre); o.sun.position.copy(centre).addScaledVector(dir, r * 2.5); o.sun.target.updateMatrixWorld(); o.sun.updateMatrixWorld();
  if (o.wide) { o.wide(); return; }
  if (o.shadows) castShadows(arm, o.sun, box);
  // Haze: nothing within the scene's own width is touched; a far backdrop fades towards the sky's horizon colour.
  // The fog object was made with the sky and is only resized here: a measuring pass sets scene.fog aside while it
  // draws and puts back what it found, so a fog first made during such a pass would be lost.
  // It starts behind the subject as every camera sees it: a close view of a car stood four metres into its own haze.
  if (o.fog) {
    const behind = Math.max(0, ...[...arm.cameras.values()].map(c => c.camera.position.distanceTo(centre) + r));
    o.fog.near = Math.max(r * (3 - 2 * o.haze), Math.min(behind, r * 12)); o.fog.far = Math.max(r * (30 - 24 * o.haze), o.fog.near + 40 + 260 * (1 - o.haze));
  }
}
