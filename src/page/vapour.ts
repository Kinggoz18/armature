// Steam, smoke, mist, dust, breath: a body of air with something in it. A program that had no word for it put white balls round a locomotive. It is
// drawn as a stack of sheets that always face the camera, far to near, each showing how thick the air is where it cuts through: so it goes behind
// and before things as real smoke does, without knowing anything of what stands in it. How thick is a plume or a bank, broken up by a
// noise in space; the light comes from the scene's own lamps and sun, weaker the more of it lies between.
import * as THREE from 'three';
import { brief, mended, nearest } from './mend.ts';
import { seeded } from './geo/noise.ts';

export const VAPOURS = ['steam', 'smoke', 'mist', 'dust', 'breath', 'whirl'] as const;
export type Vapour = (typeof VAPOURS)[number];
export interface SmokeSpec {
  kind?: Vapour | string;
  /** Where it comes from (a plume), or its middle on the ground (a bank of mist or dust). */ at?: number[];
  /** How broad it is at the end, how high it goes. */ width?: number; height?: number;
  /** How far the wind takes it by the time it is up there, in metres to the right (and nearer). */ drift?: number | number[];
  /** 0 a breath, 1 what cannot be seen through. */ thick?: number; color?: string; moves?: boolean;
  /** How soon light is lost in it, beside smoke at 1: what is white throws it on from drop to drop, and is bright all through. */ dims?: number;
}
interface Way { color: string; thick: number; width: number; height: number; /** How broad where it begins, beside its end. */ root: number; /** How torn, 0 to 1. */ torn: number; /** How soon it thins out on its way up. */ thins: number; bank: boolean; rise: number }
/** Steam and mist are drops of water, white in the sun; smoke is soot. */
const DIMS: Record<Vapour, number> = { steam: 0.4, breath: 0.4, mist: 0.55, dust: 0.8, smoke: 1, whirl: 0.7 };
const WAYS: Record<Vapour, Way> = {
  steam: { color: '#f4f6f7', thick: 0.6, width: 1.3, height: 2.2, root: 0.24, torn: 0.62, thins: 0.45, bank: false, rise: 0.8 },
  smoke: { color: '#77777a', thick: 0.6, width: 1.4, height: 4, root: 0.18, torn: 0.55, thins: 0.6, bank: false, rise: 0.9 },
  breath: { color: '#eef2f5', thick: 0.22, width: 0.22, height: 0.2, root: 0.15, torn: 0.6, thins: 0.3, bank: false, rise: 0.3 },
  mist: { color: '#dfe5e8', thick: 0.3, width: 14, height: 1.2, root: 1, torn: 0.5, thins: 0, bank: true, rise: 0.06 },
  whirl: { color: '#8f8c86', thick: 0.75, width: 1, height: 2.6, root: 0.12, torn: 0.5, thins: 0.9, bank: false, rise: 0.5 },
  dust: { color: '#b89c74', thick: 0.4, width: 3, height: 1.1, root: 1, torn: 0.55, thins: 0, bank: true, rise: 0.12 },
};
const ALSO: Record<string, Vapour> = { ash: 'smoke', soot: 'smoke', gas: 'smoke', plume: 'smoke', puff: 'smoke', rise: 'smoke', rising: 'smoke', powder: 'dust', pollen: 'dust', chalk: 'dust', drift: 'dust', wind: 'dust', gust: 'dust', sandstorm: 'dust', vapour: 'steam', vapor: 'steam', fume: 'smoke', fumes: 'smoke', exhaust: 'smoke', fog: 'mist', haze: 'mist', cloud: 'steam', spray: 'mist', sand: 'dust', flour: 'dust', tornado: 'whirl', twister: 'whirl', funnel: 'whirl', whirlwind: 'whirl', waterspout: 'whirl', vortex: 'whirl', swirl: 'whirl', helix: 'whirl', spiral: 'whirl' };
/** Whether a word is a body of air by one of its names. */
export const isVapour = (kind: unknown): boolean => { const k = typeof kind === 'string' ? kind.toLowerCase().trim() : ''; return (VAPOURS as readonly string[]).includes(k) || k in ALSO; };
export const SHEETS = 30; const SIDE = 40;

let grain: THREE.Data3DTexture | null = null;
/** Lumps in space, the same at both ends of it, so that it can be laid one after another without a seam and drawn past for ever. */
export function lumps(): THREE.Data3DTexture {
  if (grain) return grain; const n = SIDE, out = new Uint8Array(n ** 3), rnd = seeded(90817), nets = [4, 8, 16].map(k => ({ k, v: Float32Array.from({ length: k ** 3 }, () => rnd()) }));
  const at = ({ k, v }: { k: number; v: Float32Array }, x: number, y: number, z: number): number => { const X = x * k, Y = y * k, Z = z * k, i = Math.floor(X), j = Math.floor(Y), l = Math.floor(Z), s = (t: number) => t * t * (3 - 2 * t), a = s(X - i), b = s(Y - j), c = s(Z - l), g = (p: number, q: number, r: number) => v[(((i + p) % k) * k + ((j + q) % k)) * k + ((l + r) % k)], m = (p: number, q: number, t: number) => p + (q - p) * t; return m(m(m(g(0, 0, 0), g(1, 0, 0), a), m(g(0, 1, 0), g(1, 1, 0), a), b), m(m(g(0, 0, 1), g(1, 0, 1), a), m(g(0, 1, 1), g(1, 1, 1), a), b), c); };
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0, k = 1; for (const net of nets) { s += k * at(net, x / n, y / n, z / n); w += k; k *= 0.52; } out[(z * n + y) * n + x] = Math.round(255 * (s / w)); }
  grain = new THREE.Data3DTexture(out, n, n, n); grain.format = THREE.RedFormat; grain.type = THREE.UnsignedByteType; grain.minFilter = grain.magFilter = THREE.LinearFilter; grain.wrapS = grain.wrapT = grain.wrapR = THREE.RepeatWrapping; grain.unpackAlignment = 1; grain.needsUpdate = true; return grain;
}

const AIR = `uniform highp sampler3D vapLumps; uniform vec3 vapAt, vapGo, vapTint; uniform vec4 vapHow, vapForm; uniform float vapTime, vapSheet, vapDims; varying vec3 vVap;
float vapThick(vec3 p) {
  vec3 q = p - vapAt; float up = q.y / vapForm.y, edge;
  if (vapHow.w > 1.5) {
    // A whirl: narrow at the foot and wide at its top, its axis bent, thickest in its wall, and all of it wound round.
    if (up < 0.0 || up > 1.0) return 0.0; float sway = 0.85 * vapForm.x * sin(3.1416 * min(1.0, up * 1.15)); vec2 c = q.xz - vapGo.xz * pow(up, 1.35) - sway * vec2(sin(up * 5.2 + 0.6), 0.6 * cos(up * 4.1)); float r = vapForm.x * mix(vapForm.z, 1.0, pow(up, 1.9)), d = length(c) / r; if (d > 1.15) return 0.0; float a = atan(c.y, c.x) / 6.2831853;
    float n = texture(vapLumps, vec3(a * 2.0 + up * 3.2 - vapTime, up * 2.6 - a, d * 0.35)).r * 0.6 + texture(vapLumps, vec3(a * 5.0 + up * 7.0 - 2.0 * vapTime, up * 6.0 - 2.0 * a, d * 0.8 + 0.4)).r * 0.4; edge = smoothstep(1.12, 0.8, d) * mix(0.62, 1.0, smoothstep(0.25, 0.85, d)) * smoothstep(0.0, 0.03, up) * (1.0 - smoothstep(vapHow.z, 1.0, up));
    return clamp((n - 0.5) * 2.1 + 0.5 * edge + 0.12, 0.0, 1.0) * edge; }
  if (vapHow.w > 0.5) { vec3 e = q / vec3(vapForm.x, vapForm.y, vapForm.x); e.y = max(e.y, -e.y * 6.0); edge = 1.0 - dot(e, e); edge = clamp(edge * 1.3, 0.0, 1.0); }
  else { if (up < 0.0 || up > 1.0) return 0.0; float r = vapForm.x * mix(vapForm.z, 1.0, pow(up, 0.75)); vec2 c = q.xz - vapGo.xz * pow(up, 1.35); float d = length(c) / r; edge = clamp(1.25 * (1.0 - d * d), 0.0, 1.0) * smoothstep(0.0, 0.025, up) * (1.0 - smoothstep(vapHow.z, 1.0, up)); }
  if (edge <= 0.0) return 0.0; vec3 s = q / (vapForm.w * mix(0.55, 1.15, clamp(up, 0.0, 1.0))); s.y -= vapTime; float n = texture(vapLumps, s * 0.5).r * 0.62 + texture(vapLumps, s * 1.27 + 0.37).r * 0.38;
  return clamp((n - mix(0.66, 0.16, pow(edge, 0.7)) * vapHow.y - 0.04) * 3.2, 0.0, 1.0) * smoothstep(0.0, 0.45, edge);
}`;

/** The stack of sheets that a body of air in a ball of radius `R` is drawn on. To whatever draws the scene in another material (what is where, how deep it is) there is nothing here: its corners are only known to its own. */
export function sheets(R: number, box: THREE.Box3): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(), pos = new Float32Array(SHEETS * 12), index: number[] = []; for (let k = 0; k < SHEETS; k++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], i) => { pos.set([x, y, k / SHEETS], 12 * k + 3 * i); }); index.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3); }
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SHEETS * 12), 3)); geometry.setAttribute('vapC', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(SHEETS * 12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geometry.setIndex(index); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R); geometry.boundingBox = box; return geometry;
}
export interface Smoke { mesh: THREE.Mesh; /** Seconds until it is again as it was. */ round: number; at(t: number): void }
/** The body of it as one mesh, round `at`, and how it goes on in time. */
export function vapour(where: string, spec: SmokeSpec, seed: number): Smoke {
  const g = spec && typeof spec === 'object' ? spec : {}, said = String(g.kind ?? 'steam').toLowerCase().trim(), kind = (VAPOURS as readonly string[]).includes(said) ? said as Vapour : ALSO[said] ?? (nearest(said, VAPOURS) as Vapour | null) ?? 'steam'; if (kind !== said && !ALSO[said]) mended(`${where} kind: there is no "${said.slice(0, 24)}"; "${kind}" is used (there are ${VAPOURS.join(', ')}, fire, jet, beam, fireworks, snow, splash, sand, earth, sparks, petals, leaves, confetti, feathers, paper, bubbles, sparkles)`);
  const W = WAYS[kind], num = (what: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const v = Math.max(lo, Math.min(hi, x)); if (v !== x) mended(`${where} ${what} is from ${lo} to ${hi} and was ${brief(x)}; ${v} is used`); return v; };
  const scale = typeof g.height === 'number' && g.width === undefined && !W.bank ? g.height / W.height : 1, high = num('height', g.height, 0.03, 4000, typeof g.width === 'number' && !W.bank ? (W.height * g.width) / W.width : W.height), wide = num('width', g.width, 0.03, 6000, W.width * scale) / 2, thick = num('thick', g.thick, 0, 1, W.thick), wind = Array.isArray(g.drift) ? [Number(g.drift[0]) || 0, Number(g.drift[g.drift.length - 1]) || 0] : [typeof g.drift === 'number' ? g.drift : W.bank ? 0 : 0.3 * high, 0], at = new THREE.Vector3(Number(g.at?.[0]) || 0, Number(g.at?.[1]) || 0, Number(g.at?.[2]) || 0);
  // A wall of dust as high as a tower that is said by its middle stands on the ground all the same.
  if (W.bank && high > 3 && at.y > 0.3 * high && at.y < 0.8 * high) { mended(`${where}: ${Math.round(at.y)} m is about half its height, so it was meant as its middle; a bank of ${kind} lies on the ground, and it does`); at.y = 0; }
  // All of it lies in one ball.
  const box = W.bank ? new THREE.Box3(new THREE.Vector3(-wide, -high / 6, -wide), new THREE.Vector3(wide, high, wide)) : new THREE.Box3(new THREE.Vector3(Math.min(0, wind[0]) - wide, 0, Math.min(0, wind[1]) - wide), new THREE.Vector3(Math.max(0, wind[0]) + wide, high, Math.max(0, wind[1]) + wide)), mid = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2;
  const geometry = sheets(R, box.clone().translate(mid.clone().negate()));
  const lump = Math.max(0.02, Math.min(wide * 1.5, high * 0.8)), u = {
    vapLumps: { value: lumps() }, vapAt: { value: at.clone() }, vapGo: { value: new THREE.Vector3(wind[0], 0, wind[1]) }, vapTint: { value: new THREE.Color(g.color ?? W.color) }, vapHow: { value: new THREE.Vector4((0.4 + 9 * thick * thick + 2 * thick) / Math.max(0.02, Math.min(wide, W.bank ? high : wide)), 0.7 + W.torn * 0.6, W.thins, kind === 'whirl' ? 2 : W.bank ? 1 : 0) }, vapForm: { value: new THREE.Vector4(wide, high, W.root, lump) }, vapTime: { value: 0 }, vapSheet: { value: (2 * R) / SHEETS }, vapBall: { value: R }, vapDims: { value: 0.8 * (typeof g.dims === 'number' ? g.dims : DIMS[kind]) },
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    // The sheets stand across the way the camera looks, and start at another place for each look through the lens, so that their edges are lost in the mean of them.
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float vapBall; attribute vec3 vapC; varying vec3 vVap;').replace('#include <project_vertex>', `
 vec4 vapMid = viewMatrix * modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); float vapOff = fract( sin( projectionMatrix[ 2 ][ 0 ] * 9173.1 + projectionMatrix[ 2 ][ 1 ] * 5231.7 ) * 43758.5 );
 vec4 mvPosition = vec4( vapMid.xy + vapC.xy * vapBall * 1.12, vapMid.z - vapBall + 2.0 * vapBall * ( vapC.z + vapOff / ${SHEETS}.0 ), 1.0 ); vVap = ( inverse( viewMatrix ) * mvPosition ).xyz; gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n vec4 worldPosition = vec4( vVap, 1.0 );\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${AIR}`)
      .replace('#include <color_fragment>', `float vapD = vapThick( vVap ); if ( vapD < 0.004 ) discard; diffuseColor.rgb = vapTint; diffuseColor.a = 1.0 - exp( - vapD * vapHow.x * vapSheet );`)
      // Lit from the side the light comes in by, and through and through by what is thrown about inside.
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; float vapE = vapForm.w * 0.16; vec3 vapN = vec3( vapThick( vVap - vec3( vapE, 0.0, 0.0 ) ) - vapThick( vVap + vec3( vapE, 0.0, 0.0 ) ), vapThick( vVap - vec3( 0.0, vapE, 0.0 ) ) - vapThick( vVap + vec3( 0.0, vapE, 0.0 ) ) + 0.12, vapThick( vVap - vec3( 0.0, 0.0, vapE ) ) - vapThick( vVap + vec3( 0.0, 0.0, vapE ) ) );
 vec3 normal = normalize( ( viewMatrix * vec4( vapN + 1e-4, 0.0 ) ).xyz ); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 #if NUM_DIR_LIGHTS > 0
 { vec3 vapL = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix ); float vapIn = vapThick( vVap + vapL * vapE * 1.6 ) + vapThick( vVap + vapL * vapE * 3.6 ) + vapThick( vVap + vapL * vapE * 6.5 ), vapLet = exp( - vapDims * vapIn ); reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, directionalLights[ 0 ].color * RECIPROCAL_PI * diffuseColor.rgb * 0.75, 0.55 ) * vapLet; }
 #endif`)
      .replace('#include <aomap_fragment>', '');
  };
  // Over a land mist lies in the air itself, and not in a heap of its own (nature/site.ts, bank).
  const lies = kind === 'mist' || (kind === 'dust' && high < 8 && wide > 3 * high) ? { at: g.at ? at.toArray() : null, wide: g.width === undefined ? 0 : wide, high, thick, color: g.color ?? null, ...(kind === 'dust' ? { dust: true } : {}) } : null;
  m.customProgramCacheKey = () => 'armature-vapour'; m.userData.armatureLiving = `vapour ${kind} ${seed}`;
  const mesh = new THREE.Mesh(geometry, m); mesh.position.copy(at).add(mid); mesh.renderOrder = 6; mesh.frustumCulled = false /* its corners are known to its own way of being drawn only: measured anew it is a point, and gone when that is out of the picture */; mesh.castShadow = false; mesh.receiveShadow = false; if (lies) mesh.userData.armatureBank = lies; const round = (2 * lump) / Math.max(0.02, W.rise * Math.sqrt(Math.max(0.1, high)));
  // It is drawn where the mesh is by then: what it comes out of may have taken it along since its own time was set.
  mesh.onBeforeRender = () => { u.vapAt.value.setFromMatrixPosition(mesh.matrixWorld).sub(mid); };
  // How wide it is where it comes out, once it is known what of (airFrom in rules/setting.ts).
  if (!W.bank) mesh.userData.armatureRoot = (r: number) => { u.vapForm.value.z = Math.max(0.03, Math.min(1, r / wide)); };
  return { mesh, round, at: t => { const f = t / round; u.vapTime.value = 2 * (f - Math.floor(f)); } };
}
