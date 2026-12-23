// What comes down through the air: snow, rain, leaves from the trees, petals, ash. Each is a small card before the eye with a place of its own in the air; where it is at a
// moment follows from the moment alone, and all of it is back where it began after a round. In a still picture it hangs where that moment finds it.
import * as THREE from 'three';
import { WIND } from '../wind.ts';
import type { Eye, Ground } from './ground.ts';
import type { Piece } from './grove.ts';
import { clamp, colours, held, known, lerp, named, seeded, type RGB } from './tools.ts';
import { AIR, AIR_PARS, honest, inAir, type Air } from './shade.ts';
import { BRIGHT, groundSheet, sheetTexture } from './sprites.ts';

export const FALLS = ['snow', 'rain', 'leaves', 'petals', 'ash', 'none'] as const;
export type FallKind = (typeof FALLS)[number];
export interface FallingSpec { kind?: FallKind; /** How much of it, 0 to 1. */ amount?: number; color?: string | string[] }
const LIKE: Record<string, FallKind> = { snowfall: 'snow', snowing: 'snow', flakes: 'snow', snowflakes: 'snow', blizzard: 'snow', snowstorm: 'snow', raining: 'rain', rainfall: 'rain', drizzle: 'rain', shower: 'rain', downpour: 'rain', storm: 'rain', leaf: 'leaves', foliage: 'leaves', petal: 'petals', blossom: 'petals', blossoms: 'petals', embers: 'ash', cinders: 'ash', dust: 'ash', false: 'none', nothing: 'none' };
export interface Falling { kind: FallKind; amount: number; tints: RGB[] }
export function fallingOf(given: unknown): Falling | null {
  if (given === undefined || given === null || given === false) return null; const o: FallingSpec = typeof given === 'object' ? given as FallingSpec : { kind: given as FallKind }, w = 'land falling'; known(w, o, ['kind', 'amount', 'color']); const said = String(o.kind ?? '').toLowerCase(), kind = named(`${w}.kind`, o.kind, FALLS, 'snow', LIKE); if (kind === 'none') return null;
  const usual = /blizzard|storm|downpour/.test(said) ? 1 : /drizzle/.test(said) ? 0.25 : kind === 'leaves' || kind === 'petals' ? 0.4 : 0.5; return { kind, amount: held(`${w}.amount`, o.amount, 0.02, 1, usual), tints: colours(o.color, kind === 'snow' ? ['#ffffff'] : kind === 'rain' ? ['#dfe8ee'] : kind === 'leaves' ? ['#c4661f', '#d9a02e', '#8c3f1c'] : kind === 'petals' ? ['#f3c6d2', '#fbe9ee'] : ['#8b8780', '#5f5b56']) };
}
/** How fast it falls (metres in a second), how wide one is and how much of that differs, how far it swings, how many there are at most, how far the wind takes it. */
const HOW: Record<Exclude<FallKind, 'none'>, { fast: number; size: number; swing: number; most: number; blown: number }> = { snow: { fast: 1.1, size: 0.0095, swing: 0.1, most: 15000, blown: 3.5 }, rain: { fast: 8, size: 0.0014, swing: 0, most: 6500, blown: 7 }, leaves: { fast: 0.9, size: 0.036, swing: 0.25, most: 900, blown: 3 }, petals: { fast: 0.7, size: 0.011, swing: 0.2, most: 2600, blown: 3.5 }, ash: { fast: 0.6, size: 0.006, swing: 0.2, most: 1600, blown: 3.5 } };

/** All of it, in the air between the eye and what is behind the subject. `near` is how far off what the picture is of stands. */
export function falling(f: Falling, eye: Eye, ground: Ground, air: Air, seed: number, near: number): Piece[] {
  const h = HOW[f.kind as Exclude<FallKind, 'none'>], r = seeded(seed * 73 + 19), n = Math.round(h.most * f.amount ** 1.3), d0 = clamp(0.16 * near, 0.25, 4), d1 = clamp((f.kind === 'leaves' ? 4 : 5) * near, 9, 34), lift = eye.up / Math.sqrt(Math.max(0.05, 1 - eye.up * eye.up)), sheet = f.kind === 'leaves' ? groundSheet(seed) : null;
  // Each has a pillar of air to itself, as high as the picture is where it stands; it comes down that a whole number of times in a round, or it would jump when the round begins again.
  const P = new Float32Array(n * 12), N = new Float32Array(n * 12), U = new Float32Array(n * 8), C = new Float32Array(n * 12), F = new Float32Array(n * 16), G = new Float32Array(n * 16), I = new Uint32Array(n * 6), px = 550 / eye.tan;
  for (let i = 0; i < n; i++) {
    const d = f.kind === 'rain' ? Math.sqrt(lerp(d0 * d0, d1 * d1, r() ** 1.2)) : lerp(d0, d1, r() ** (f.kind === 'leaves' ? 1.3 : 1.7)), side = (r() * 2 - 1) * (eye.wide * d * 1.15 + 1.2), x = eye.at[0] + eye.way[0] * d - eye.way[1] * side, z = eye.at[2] + eye.way[1] * d + eye.way[0] * side, foot = Math.max(ground.height(x, z) - 0.03, eye.at[1] + (lift - 1.2 * eye.tan) * d - 0.1), head = Math.max(foot + 0.3, eye.at[1] + (lift + 1.2 * eye.tan) * d + 0.1), u = r(), least = (f.kind === 'rain' ? 0.8 : f.kind === 'leaves' ? 3.2 : 1.6) / (px / d), size = Math.max(Math.min(h.size * (0.55 + 0.9 * r() ** 1.6), f.kind === 'rain' ? (2.1 * d) / px : Infinity /* seen from a hand's breadth away a drop would be a post */), least), c = f.tints[Math.floor(r() * f.tints.length)], k = 0.85 + 0.3 * r(), dim = Math.min(1, (h.size * 0.9) / least) ** 0.7, cell = sheet ? sheet.leaves[Math.floor(r() * 6)] : [0, 0, 1, 1], seeds = [r(), r(), 1 + Math.floor(r() * 4)];
    for (let j = 0; j < 4; j++) { const a = j === 1 || j === 2 ? 1 : 0, b = j > 1 ? 1 : 0, q = 4 * i + j; P.set([x, foot, z], 3 * q); N.set([0, 1, 0], 3 * q); U.set([lerp(cell[0], cell[2], a), lerp(cell[1], cell[3], b)], 2 * q); C.set([c[0] * k, c[1] * k, c[2] * k], 3 * q); F.set([u, seeds[0], seeds[1], seeds[2]], 4 * q); G.set([(a * 2 - 1) * size, (b * 2 - 1) * size, dim, head - foot], 4 * q); } I.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('fall', new THREE.BufferAttribute(F, 4)); g.setAttribute('card', new THREE.BufferAttribute(G, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const flat = f.kind === 'leaves' || f.kind === 'petals', m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide, ...(flat ? { alphaTest: 0.4, ...(sheet ? { map: sheetTexture(sheet.sheet) } : {}) } : { transparent: true, depthWrite: false }) }); if (sheet) m.color.setScalar(BRIGHT); (m as unknown as { armatureOwn: string }).armatureOwn = 'falling';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...inAir(air), gTime: WIND.time, gWind: WIND.way, fHow: { value: new THREE.Vector4(h.fast, 0, 0, h.swing) }, fGo: { value: new THREE.Vector4(h.blown, f.kind === 'rain' ? 1 : flat ? 2 : 0, 0, 0) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 fall; attribute vec4 card; uniform vec4 gTime, gWind, fHow, fGo; varying vec3 vCard;`).replace('#include <begin_vertex>', `float fH = card.w, fT = 6.283185 * gTime.z, fU = fract( fall.x - max( 1.0, floor( fHow.x * 12.0 / fH + 0.5 ) ) * gTime.z ), fGone = 1.0 - fU; vCard = vec3( sign( card.xy ), card.z ); vec3 fDrift = vec3( gWind.x, 0.0, gWind.y ) * gWind.z * fGo.x * fH / fHow.x;
vec3 transformed = vec3( position.x, position.y + fH * fU, position.z ) + fDrift * ( fGone - 0.5 ) + min( fHow.w, 0.2 * fH ) * vec3( sin( fT * ( fall.w + 1.0 ) + fall.y * 6.28 ), 0.0, sin( fT * fall.w + fall.z * 6.28 ) ); vec3 fWay = normalize( vec3( 0.0, - fH, 0.0 ) + fDrift );
if ( fGo.y > 1.5 ) { float a = fT * ( fall.w + 2.0 ) + fall.y * 6.28, b = fT * ( fall.w * 2.0 - 1.0 ) + fall.z * 6.28; vec3 X = vec3( cos( a ), 0.35 * sin( b ), sin( a ) ), Y = vec3( - sin( a ) * sin( b ), cos( b ), cos( a ) * sin( b ) ); X = normalize( X ); Y = normalize( Y - X * dot( X, Y ) ); transformed += X * card.x + Y * card.y; }`).replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
if ( fGo.y < 0.5 ) mvPosition.xy += card.xy; else if ( fGo.y < 1.5 ) { vec2 w = ( viewMatrix * vec4( fWay, 0.0 ) ).xy; float l = max( length( w ), 0.2 ); w /= l; mvPosition.xy += w * sign( card.y ) * ( 0.09 + 0.1 * fall.y ) * l + vec2( - w.y, w.x ) * card.x; }
gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCard; uniform vec4 fGo;').replace('#include <fog_pars_fragment>', AIR_PARS).replace('#include <fog_fragment>', AIR).replace('#include <alphatest_fragment>', `if ( fGo.y < 0.5 ) diffuseColor.a *= smoothstep( 1.0, 0.35, length( vCard.xy ) ) * vCard.z; else if ( fGo.y < 1.5 ) diffuseColor.a *= ( 1.0 - vCard.x * vCard.x ) * smoothstep( 1.0, 0.3, abs( vCard.y ) ) * vCard.z * 0.5;${flat && !sheet ? ' else { vec2 q = vCard.xy; diffuseColor.a *= step( length( q * vec2( 1.25, 1.0 ) + vec2( 0.0, 0.25 * q.x * q.x ) ), 0.96 ); }' : ''}
#include <alphatest_fragment>`)
      // Thin and turning as it is, it takes the light from whatever side that comes.
      .replace('#include <lights_physical_pars_fragment>', honest(THREE.ShaderChunk.lights_physical_pars_fragment).replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', `float dotNL = ${flat ? '0.65' : '0.95'};`));
  };
  m.customProgramCacheKey = () => `armature-falling-${flat ? (sheet ? 'leaf' : 'petal') : 'drop'}`; return [{ name: `land-${f.kind === 'leaves' ? 'falling-leaves' : f.kind === 'petals' ? 'falling-petals' : f.kind}`, geometry: g, material: m, casts: false, open: true }];
}
