// How ground, rock and leaves take the light. All are three.js's standard material with a few lines put in: ground is worked out for each point of
// the picture from tiles seen in close up (tiles.ts), blended where the masks say and ragged by their own relief, so that no edge is soft
// and no tile is seen to repeat; leaves let light through; and what is far off goes over to the colour of the air before it.
import * as THREE from 'three';
import { tile, MEASURE, SIDE, TOP, type Bark, type Tile } from './tiles.ts';
import { CRAG, type Crag } from './crag.ts';
import { WIND } from '../wind.ts';
import { TURN } from '../darkroom.ts';
import { lerp, smooth, type RGB } from './tools.ts';

/** The air between the eye and what is far: how thick it is, how that grows with distance, and how much bluer it is above the horizon. */
export interface Air { /** How soon it is thick, how that grows, and how far out it begins: about what the picture is of, not at the eye. */ thick: { value: THREE.Vector3 }; high: { value: THREE.Color }; /** What lies low between the trunks and over the fields: how soon it is thick, how soon it ends upwards, how much of what is behind it it takes at most, and where the ground is. */ mist: { value: THREE.Vector4 }; /** The moment, as a place on a circle that is gone round once in the time all of it takes to come round: x and y; and that time's share, 0 to 1. */ time: { value: THREE.Vector4 }; /** The water things stand in: how high it is, how far over it they are wet, and whether there is any. */ wet: { value: THREE.Vector3 };
  /** Mist that lies in a place, up to three layers of it: about where, over what height and how far round (0: everywhere); how thick it is at its foot, how soon it ends upwards, how torn it is; its colour as it is lit; and which way the light comes, which it glows against. */ banks: { at: { value: THREE.Vector4[] }; how: { value: THREE.Vector4[] }; tint: { value: THREE.Color[] }; sun: { value: THREE.Vector4 } } }
export const newAir = (): Air => ({ thick: { value: new THREE.Vector3(1 / 900, 1.15, 0) }, high: { value: new THREE.Color(1, 1, 1) }, mist: { value: new THREE.Vector4(1 / 140, 1 / 12, 0, 0) }, time: WIND.time, wet: { value: new THREE.Vector3(-1e4, 0.05, 0) }, banks: { at: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, how: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, tint: { value: [0, 1, 2].map(() => new THREE.Color(1, 1, 1)) }, sun: { value: new THREE.Vector4(0, 1, 0, 0) } } });
/** All of it, as what a shader is given. */
export const inAir = (a: Air): Record<string, THREE.IUniform> => ({ gAir: a.thick, gHigh: a.high, gMist: a.mist, gBankAt: a.banks.at, gBankHow: a.banks.how, gBankTint: a.banks.tint, gBankSun: a.banks.sun, gBankTime: a.time, gBankTurn: TURN });
const AIR_PARS = `#include <fog_pars_fragment>
uniform vec3 gAir; uniform vec3 gHigh; uniform vec4 gMist;
#ifdef USE_FOG
uniform vec4 gBankAt[ 3 ], gBankHow[ 3 ], gBankSun, gBankTime; uniform vec3 gBankTint[ 3 ]; uniform float gBankTurn;
float airH( vec3 p ) { uvec3 q = uvec3( ivec3( p ) ); uint h = q.x * 374761393u + q.y * 668265263u + q.z * 2246822519u; h = ( h ^ ( h >> 13u ) ) * 1274126177u; return float( ( h ^ ( h >> 16u ) ) & 65535u ) / 65535.0; }
float airN( vec3 x ) { vec3 i = floor( x ), f = x - i; f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( airH( i ), airH( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ), mix( airH( i + vec3( 0.0, 1.0, 0.0 ) ), airH( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ), mix( mix( airH( i + vec3( 0.0, 0.0, 1.0 ) ), airH( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ), mix( airH( i + vec3( 0.0, 1.0, 1.0 ) ), airH( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z ); }
/** Mist that lies in a layer: what of it is on the way from the eye to here, felt for at a few places of that way, more of them near; in wisps that are longer than they are high. */
vec4 airBank( vec3 from, vec3 to ) {
  vec3 way = to - from, col = vec3( 0.0 ); float L = length( way ), through = 1.0, jit = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + gBankTurn * 0.618034 ), glow = 1.0 + gBankSun.w * pow( max( 0.0, dot( way / max( L, 1e-3 ), gBankSun.xyz ) ), 5.0 );
  for ( int k = 0; k < 3; k ++ ) { vec4 A = gBankAt[ k ], H = gBankHow[ k ]; if ( H.x <= 0.0 ) continue; float top = A.y + 3.6 / H.y, a = 0.0, b = 1.0, sum = 0.0; if ( from.y > top && to.y > top ) continue; if ( from.y > top ) a = ( top - from.y ) / way.y; else if ( to.y > top ) b = ( top - from.y ) / way.y; b = min( b, a + 260.0 / max( L, 1e-3 ) );
    for ( float i = 0.0; i < 7.0; i ++ ) { float u = ( i + jit ) / 7.0, s = mix( a, b, u * u ); vec3 p = from + way * s; float d = length( p.xz - A.xz ), m = A.w > 0.0 ? 1.0 - smoothstep( 0.25 * A.w, 1.5 * A.w, d ) : 1.0; if ( m <= 0.0 ) continue; float f = airN( vec3( p.x * 0.13 + gBankTime.x, p.y * H.y * 0.9, p.z * 0.13 + gBankTime.y ) + 91.0 ) * 0.62 + airN( vec3( p.x * 0.41 - gBankTime.y, p.y * H.y * 1.7, p.z * 0.41 ) + 47.0 ) * 0.38; sum += 2.0 * u * m * exp( - max( 0.0, p.y - A.y ) * H.y ) * max( 0.0, 1.0 + H.z * ( f - 0.5 ) * 4.0 ); }
    float od = H.x * sum / 7.0 * ( b - a ) * L, veil = exp( - H.w * ( 1.0 - exp( - od / H.w ) ) ); col += through * ( 1.0 - veil ) * gBankTint[ k ] * glow; through *= veil; }
  return vec4( col, through );
}
#endif`;
const AIR = `#ifdef USE_FOG
if ( gBankHow[ 0 ].x > 0.0 ) { vec4 bank = airBank( cameraPosition, cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz ); gl_FragColor.rgb = gl_FragColor.rgb * bank.a + bank.rgb; }
{ float airL = length( vViewPosition ), airD = max( 0.0, airL - gAir.z ), airF = 1.0 - exp( - pow( airD * gAir.x, gAir.y ) ), airUp = ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).y / airL; float airM = gMist.z * ( 1.0 - exp( - pow( airD * gMist.x, 1.8 ) ) ) * exp( - max( 0.0, cameraPosition.y + airUp * airL - gMist.w ) * gMist.y ); vec3 airC = fogColor * mix( vec3( 1.0 ), gHigh, smoothstep( 0.0, 0.22, airUp ) );
// Low mist is paler and has less of the sky's blue than what lies between here and the hills.
airC = mix( airC, vec3( dot( airC, vec3( 0.36, 0.44, 0.2 ) ) ) * 1.05, 0.6 * airM * ( 1.0 - airF ) / max( 1e-4, 1.0 - ( 1.0 - airF ) * ( 1.0 - airM ) ) ); airF = 1.0 - ( 1.0 - airF ) * ( 1.0 - airM );
gl_FragColor.rgb = mix( gl_FragColor.rgb, airC, airF ); }
#endif`;
const HASH = `
float gH( vec2 p ) { uint h = uint( int( p.x ) ) * 374761393u + uint( int( p.y ) ) * 668265263u; h = ( h ^ ( h >> 13u ) ) * 1274126177u; return float( ( h ^ ( h >> 16u ) ) & 65535u ) / 65535.0; }
float gN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gH( i ), gH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gH( i + vec2( 0.0, 1.0 ) ), gH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
/** Light that the waves above draw together on what lies under water: bright lines that part and meet, larger where it is deeper. */
export const WEB = `
float gWeb( vec2 p ) { vec2 o = gTime.xy, q = p + 0.34 * vec2( gN( p * 1.7 + o ), gN( p * 1.7 + 17.0 - o.yx ) ); float a = abs( gN( q * 2.1 + 0.7 * o.yx ) * 2.0 - 1.0 ), b = abs( gN( q * 3.4 + 7.7 - 0.8 * o ) * 2.0 - 1.0 ), l = min( a, b * 1.15 ); return pow( 1.0 - clamp( l * 2.1, 0.0, 1.0 ), 3.0 ); }
float gBelow( vec2 p, float under, float eye ) { return under <= 0.0 ? 1.0 : 1.0 + smoothstep( 0.0, 0.1, under ) * exp( - under * 0.5 ) * exp( - eye * 0.03 ) * ( gWeb( p * 1.9 / ( 0.55 + under ) ) * 2.5 - 0.42 ); }`;
export const hash = (x: number, y: number): number => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 65535) / 65535; };
/** The same slow noise the ground is coloured by, for what grows on it. */
export function slow(x: number, y: number): number { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
/** The colour the ground has at a place, by which of its covers lies there. */
export function hueAt(i: number, tint: RGB, other: RGB, x: number, z: number): RGB { const a = slow(x * 0.9 + i * 3.1, z * 0.9 + i * 3.1), b = slow(x * 0.17 + i * 5.7, z * 0.17 + i * 5.7), c = slow(x * 0.031 + 11, z * 0.031 + 11), t = smooth(0.3, 0.72, b * 0.55 + a * 0.25 + c * 0.2), k = 0.8 + 0.22 * a + 0.2 * c; return [lerp(tint[0], other[0], t) * k, lerp(tint[1], other[1], t) * k, lerp(tint[2], other[2], t) * k]; }
let made = 0;
/** A mark in the material's own properties: two that differ only in what their shader is given are not taken for one when still parts are joined (batch.ts). */
const own = <M extends THREE.Material>(m: M, key: string): M => { (m as unknown as { armatureOwn: number }).armatureOwn = ++made; m.customProgramCacheKey = () => key; return m; };

const atlases = new Map<string, THREE.DataArrayTexture>();
/** The tiles a scene uses, one above the other in one picture. */
export function tilesOf(kinds: Tile[], seed: number): THREE.DataArrayTexture {
  const key = `${kinds.join()}|${seed}`, had = atlases.get(key); if (had) return had; const each = SIDE * SIDE * 4, data = new Uint8Array(each * kinds.length * 2);
  kinds.forEach((k, i) => { const t = tile(k, seed + i); data.set(t.colour, 2 * i * each); data.set(t.relief, (2 * i + 1) * each); });
  const t = new THREE.DataArrayTexture(data, SIDE, SIDE, kinds.length * 2); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; atlases.set(key, t); return t;
}
const TILING = `
precision highp sampler2DArray;
uniform sampler2DArray gTiles;
struct Face { vec3 c; float h; vec2 n; float ao; };
/** One tile at a place: laid twice, turned and sized differently, and the one or the other seen by a slow noise, so that nothing repeats. */
Face gTile( float layer, float s, vec2 p, vec2 dx, vec2 dy ) {
  float k = smoothstep( 0.42, 0.58, gN( p * s * 0.41 + layer * 7.3 ) ); vec4 a = vec4( 0.0 ), b = vec4( 0.0 );
  if ( k < 0.999 ) { a = textureGrad( gTiles, vec3( p * s, layer * 2.0 ), dx * s, dy * s ); b = textureGrad( gTiles, vec3( p * s, layer * 2.0 + 1.0 ), dx * s, dy * s ); }
  if ( k > 0.001 ) { mat2 R = mat2( 0.61, 0.7924, - 0.7924, 0.61 ); float z = s * 0.79; vec2 q = R * p * z + 0.37; vec4 c = textureGrad( gTiles, vec3( q, layer * 2.0 ), R * dx * z, R * dy * z ), d = textureGrad( gTiles, vec3( q, layer * 2.0 + 1.0 ), R * dx * z, R * dy * z ); d.xy = ( ( d.xy * 2.0 - 1.0 ) * R ) * 0.5 + 0.5; a = mix( a, c, k ); b = mix( b, d, k ); }
  return Face( a.rgb * ${TOP.toFixed(1)}, a.a, b.xy * 2.0 - 1.0, b.b );
}`;

/** What covers the ground in one place: its tile, its two colours that take turns over the land, how strong its relief is, how wide a tile is laid. */
export interface Skin { tile: Tile; tint: RGB; other: RGB; relief?: number; scale?: number; rough?: number; /** How much darker it is under what grows on it, seen near. */ under?: number }
export interface GroundLook { /** The beds its rock is made of, and where that is wet: x, z, how far round, how much. */ crag?: Crag | null; wet?: [number, number, number, number]; skins: { base: Skin; second: Skin; path: Skin; shore: Skin; steep: Skin }; near: THREE.Texture; far: THREE.Texture; nearAt: [number, number, number]; farAt: [number, number, number];
  /** From where to where blades and leaves stop being drawn one by one, in metres from the eye. */ blades: [number, number]; /** The height of the water, how high it wets the shore, and how wide the shore's own cover is above it. */ water: [number, number, number]; /** Bands of the rock: how strong and how high each. */ bands: [number, number]; snow?: { color: RGB; from: number }; /** Far slopes grown with wood: its colour, from how far off, and how high up. */ wood?: { tint: RGB; from: number; top: number }; /** Furrows: across which way they lie, how many to a metre, and on which cover (0 or 1). */ ridges?: [number, number, number, number] }
export function groundMaterial(o: GroundLook, air: Air, seed: number): THREE.MeshStandardMaterial {
  const order = ['base', 'second', 'path', 'shore', 'steep'] as const, kinds = [...new Set([...order.map(k => o.skins[k].tile), ...(o.wood ? ['moss' as const] : [])])], tiles = tilesOf(kinds, seed), m = own(new THREE.MeshStandardMaterial({ color: new THREE.Color(...o.skins.base.tint), roughness: 1, metalness: 0 }), 'armature-ground');   // (the colour is for a viewer that does not run what follows)
  const v3 = (c: RGB) => new THREE.Vector3(...c), S = order.map(k => o.skins[k]);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...inAir(air), gTime: air.time, gTiles: { value: tiles }, gSkin: { value: S.map(k => new THREE.Vector4(kinds.indexOf(k.tile), 1 / (MEASURE[k.tile].wide * (k.scale ?? 1)), k.relief ?? 1, k.rough ?? MEASURE[k.tile].rough)) }, gTint: { value: S.map(k => v3(k.tint)) }, gOther: { value: S.map(k => v3(k.other)) }, gUnder: { value: S.map(k => k.under ?? 1) }, gEven: { value: order.map(k => (o.skins[k].tile === 'snow' ? 0.72 : 0)) }, cBeds: { value: o.crag?.map ?? null }, cHow: { value: o.crag ? new THREE.Vector4(o.crag.slant[0], o.crag.slant[1], o.crag.span, o.crag.thick) : new THREE.Vector4(0, 0, 1, 0) }, cTurn: { value: new THREE.Vector4(Math.cos(o.crag?.turn ?? 0), Math.sin(o.crag?.turn ?? 0), o.crag?.wide ?? 1, 0) }, cWet: { value: new THREE.Vector4(...(o.wet ?? [0, 0, 1, 0])) }, gNear: { value: o.near }, gFar: { value: o.far }, gNearAt: { value: v3(o.nearAt as RGB) }, gFarAt: { value: v3(o.farAt as RGB) }, gBlades: { value: new THREE.Vector2(...o.blades) }, gWater: { value: v3(o.water as RGB) }, gBands: { value: new THREE.Vector2(...o.bands) }, gSnow: { value: new THREE.Vector4(...(o.snow?.color ?? [1, 1, 1]), o.snow?.from ?? 1e6) }, gWood: { value: new THREE.Vector4(o.wood ? kinds.indexOf('moss') : -1, o.wood?.from ?? 0, o.wood?.top ?? 0, 0) }, gWoodTint: { value: v3(o.wood?.tint ?? [0, 0, 0]) }, gRidge: { value: new THREE.Vector4(...(o.ridges ?? [1, 0, 0, 0])) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut; varying vec3 vRaw;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vOut = mat3( modelMatrix ) * objectNormal; vRaw = vec3( uv.x, vAt.y, uv.y );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; varying vec3 vOut;
uniform vec4 gSkin[ 5 ]; uniform vec3 gTint[ 5 ]; uniform vec3 gOther[ 5 ]; uniform float gUnder[ 5 ]; uniform float gEven[ 5 ]; uniform sampler2D gNear, gFar; uniform vec3 gNearAt, gFarAt; uniform vec2 gBlades; uniform vec3 gWater; uniform vec2 gBands; uniform vec4 gSnow, gWood, cWet, gTime, gRidge; uniform vec3 gWoodTint; float gLit = 1.0;
${HASH}${WEB}${TILING}
struct Lay { vec3 c; float h; vec3 n; float ao; float r; };
void gOver( inout Lay l, Lay s, float m ) { if ( m <= 0.0 ) return; float k = m >= 1.0 ? 1.0 : smoothstep( 0.0, 1.0, ( s.h - l.h ) * 1.5 + ( m - 0.5 ) * 5.0 + 0.5 ); l.c = mix( l.c, s.c, k ); l.h = mix( l.h, s.h, k ); l.n = mix( l.n, s.n, k ); l.ao = mix( l.ao, s.ao, k ); l.r = mix( l.r, s.r, k ); }
vec3 gHue( int i, vec2 p ) { float a = gN( p * 0.9 + float( i ) * 3.1 ), b = gN( p * 0.17 + float( i ) * 5.7 ), c = gN( p * 0.031 + 11.0 ); return mix( gTint[ i ], gOther[ i ], smoothstep( 0.3, 0.72, b * 0.55 + a * 0.25 + c * 0.2 ) ) * mix( 0.8 + 0.22 * a + 0.2 * c, 1.0, gEven[ i ] ); }
Lay gFlat( int i, vec2 p, vec2 dx, vec2 dy, float near ) { Face f = gTile( gSkin[ i ].x, gSkin[ i ].y, p, dx, dy ); return Lay( gHue( i, p ) * f.c * mix( gUnder[ i ], 1.0, 1.0 - near ), f.h, vec3( f.n.x, 0.0, f.n.y ) * gSkin[ i ].z, f.ao, gSkin[ i ].w ); }
${CRAG}
/** What is steep is seen from the side: laid on along the way it faces. */
Lay gSteep( int i, vec3 p, vec3 N, vec3 dx, vec3 dy ) {
  vec3 w = pow( abs( N ), vec3( 5.0 ) ); w /= w.x + w.y + w.z; Lay l = Lay( vec3( 0.0 ), 0.0, vec3( 0.0 ), 0.0, gSkin[ i ].w ); float s = gSkin[ i ].y * ( length( vViewPosition ) > 420.0 ? 0.022 : length( vViewPosition ) > 90.0 ? 0.16 : 1.0 ), L = gSkin[ i ].x, z = gSkin[ i ].z;
  if ( w.x > 0.02 ) { Face f = gTile( L, s, p.zy + vec2( 37.3, 19.1 ), dx.zy, dy.zy ); l.c += f.c * w.x; l.h += f.h * w.x; l.ao += f.ao * w.x;   // (moved on, or a slanting wall would show its two sides as mirror pictures)
    l.n += vec3( 0.0, f.n.y, f.n.x ) * w.x * z; }
  if ( w.y > 0.02 ) { Face f = gTile( L, s, p.xz + vec2( 11.7, 53.9 ), dx.xz, dy.xz ); l.c += f.c * w.y; l.h += f.h * w.y; l.ao += f.ao * w.y; l.n += vec3( f.n.x, 0.0, f.n.y ) * w.y * z; }
  if ( w.z > 0.02 ) { Face f = gTile( L, s, p.xy, dx.xy, dy.xy ); l.c += f.c * w.z; l.h += f.h * w.z; l.ao += f.ao * w.z; l.n += vec3( f.n.x, f.n.y, 0.0 ) * w.z * z; }
  float close = 1.0 - smoothstep( 5.0, 16.0, length( vViewPosition ) ); if ( close > 0.0 ) { float k = s * 5.3; bool side = w.x > w.z; Face f = gTile( L, k, side ? p.zy + vec2( 5.7, 9.3 ) : p.xy + vec2( 3.1, 1.9 ), side ? dx.zy : dx.xy, side ? dy.zy : dy.xy ); l.c *= mix( vec3( 1.0 ), clamp( f.c * 1.05, 0.55, 1.5 ), 0.6 * close ); l.n += ( side ? vec3( 0.0, f.n.y, f.n.x ) : vec3( f.n.x, f.n.y, 0.0 ) ) * 0.55 * close * z; l.ao *= mix( 1.0, f.ao, 0.5 * close ); }
  float bend = gN( p.xz * 0.05 ) * 3.0 + gN( p.xz * 0.4 ) * 0.5, y = p.y / gBands.y + bend, b = gN( vec2( y, 3.0 ) ) * 0.6 + gN( vec2( y * 3.3, 9.0 ) ) * 0.4, big = gN( p.xz * 0.09 + p.y * 0.07 );
  if ( cHow.w <= 0.0 ) { vec3 hue = mix( gTint[ i ], gOther[ i ], clamp( mix( big, smoothstep( 0.34, 0.62, b ), gBands.x ), 0.0, 1.0 ) ); l.c *= hue * ( 0.84 + 0.3 * big ); return l; }
  // Rock of beds: each its own shade, dark where it is undercut or split, streaked by what runs down it, black and shining where it is wet.
  float far = length( vViewPosition ); vec3 cr = cragAt( vRaw, N, far ); float run = gN( vec2( ( abs( N.x ) > abs( N.z ) ? p.z : p.x ) * 0.9, p.y * 0.05 ) ), run2 = gN( vec2( ( abs( N.x ) > abs( N.z ) ? p.z : p.x ) * 3.7, p.y * 0.11 + 7.0 ) );
  vec3 hue = mix( gTint[ i ], gOther[ i ], clamp( mix( big * 0.6 + 0.4 * cr.x, smoothstep( 0.3, 0.7, cr.x ), gBands.x ), 0.0, 1.0 ) ); l.c = mix( vec3( dot( l.c, vec3( 0.33 ) ) ), l.c, 0.6 ) * hue * ( 0.62 + 0.52 * cr.x + 0.2 * big ) * ( 1.0 - 0.66 * cr.y ) * ( 1.0 - 0.34 * smoothstep( 0.5, 0.8, run ) * ( 0.5 + run2 ) ); l.ao *= 1.0 - 0.55 * cr.y; l.h += 0.3 * cr.z;
  float round = length( p.xz - cWet.xy ) / max( cWet.z, 0.01 ) + ( run2 - 0.5 ) * 0.5 + ( gN( p.xz * 0.7 + p.y * 0.3 ) - 0.5 ) * 0.4, tide = gWater.z > 0.5 ? smoothstep( 2.1, 0.7, p.y - gWater.x + ( run2 - 0.5 ) * 1.4 ) : 0.0, wet = max( cWet.w * smoothstep( 1.25, 0.65, round ), tide ); l.c = mix( l.c, l.c * vec3( 0.36, 0.39, 0.37 ), wet ); l.r = mix( l.r, 0.42, wet ); l.n *= 1.0 - 0.45 * wet; return l;
}
Lay gOut;`).replace('#include <fog_pars_fragment>', AIR_PARS)
      .replace('#include <map_fragment>', `
{ vec3 N = normalize( vOut ), dx = dFdx( vAt ), dy = dFdy( vAt ); vec2 p = vAt.xz; float eye = length( vViewPosition ), near = 1.0 - smoothstep( gBlades.x, gBlades.y, eye );
  vec2 a = ( p - gNearAt.xy ) * gNearAt.z, b = ( p - gFarAt.xy ) * gFarAt.z; float edge = smoothstep( 0.5, 0.44, max( abs( a.x - 0.5 ), abs( a.y - 0.5 ) ) ); vec4 M = mix( texture2D( gFar, b ), texture2D( gNear, a ), edge );
  float flatness = N.y + ( gN( p * 0.8 ) - 0.5 ) * 0.1 + ( gN( p * 3.1 ) - 0.5 ) * 0.06, steep = smoothstep( 0.86, 0.72, flatness );
  if ( steep < 1.0 ) gOut = gFlat( 0, p, dx.xz, dy.xz, near ); else gOut = Lay( vec3( 0.0 ), 0.0, vec3( 0.0 ), 1.0, 1.0 );
  if ( M.r > 0.004 && steep < 1.0 ) gOver( gOut, gFlat( 1, p, dx.xz, dy.xz, near ), M.r );
  // Ploughed: each ridge has a side in the light and a side in the shade, as far as they can be told apart.
  if ( gRidge.z > 0.0 ) { float q = dot( p, gRidge.xy ) * gRidge.z, w = fwidth( q ), k = smoothstep( 9.0, 20.0, eye ) * ( 1.0 - smoothstep( 0.3, 0.75, w ) ) * ( gRidge.w > 0.5 ? M.r : 1.0 - M.r ) * ( 1.0 - M.g ), t = fract( q ) * 6.2832; gOut.n += vec3( gRidge.x, 0.0, gRidge.y ) * sin( t ) * 0.75 * k; gOut.c *= 1.0 - 0.3 * k * ( 0.5 + 0.5 * cos( t ) ); }
  float up = vAt.y - gWater.x, rag = ( gN( p * 1.3 ) - 0.5 ) * 0.5 + ( gN( p * 5.0 ) - 0.5 ) * 0.2, by = smoothstep( 0.0, 0.35, M.a ), shore = smoothstep( 1.0 + rag, 0.72 + rag, up / gWater.z ) * step( 0.02, M.a ) * by;
  if ( shore > 0.0 && steep < 1.0 ) gOver( gOut, gFlat( 3, p, dx.xz, dy.xz, near ), shore );
  if ( steep > 0.0 ) gOver( gOut, gSteep( 4, vAt, N, dx, dy ), steep );
  if ( M.g > 0.004 ) gOver( gOut, gFlat( 2, p, dx.xz, dy.xz, near ), M.g );
  // A wooded slope far off: crowns beside crowns, thin near its upper edge and in the steepest places.
  if ( gWood.x >= 0.0 && eye > gWood.y ) { gOver( gOut, gSteep( 4, vAt, N, dx, dy ), 0.9 * smoothstep( gWood.y, gWood.y * 1.3, eye ) ); float k = smoothstep( gWood.y, gWood.y * 1.25, eye + ( gN( p * 0.02 ) - 0.5 ) * 60.0 ) * smoothstep( 0.0, 0.14, ( gWood.z - vAt.y ) / max( gWood.z, 1.0 ) + ( gN( p * 0.011 ) - 0.5 ) * 0.5 + ( gN( p * 0.05 ) - 0.5 ) * 0.2 ) * smoothstep( 0.5, 0.66, N.y + ( gN( p * 0.03 ) - 0.5 ) * 0.14 ); if ( k > 0.0 ) { Face f = gTile( gWood.x, 0.0105, p, dx.xz, dy.xz ); gOver( gOut, Lay( gWoodTint * ( 0.62 + 0.7 * gN( p * 0.013 ) ) * f.c * mix( 0.32, 1.25, smoothstep( 0.2, 0.75, f.h ) ), f.h + 0.3, vec3( f.n.x, 0.0, f.n.y ) * 2.6, f.ao * f.ao, 1.0 ), k ); } }
  float snow = smoothstep( gSnow.w - 12.0, gSnow.w + 12.0, vAt.y + ( gN( p * 0.006 ) - 0.5 ) * 110.0 + ( gN( p * 0.05 ) - 0.5 ) * 40.0 ) * smoothstep( 0.6, 0.74, N.y + ( gN( p * 0.04 ) - 0.5 ) * 0.2 ); gOut.c = mix( gOut.c, gSnow.rgb, snow ); gOut.ao = mix( gOut.ao, 1.0, snow ); gOut.n *= 1.0 - 0.8 * snow;
  // Wet ground is darker and shines.
  float wet = max( smoothstep( gWater.y * ( 1.0 + rag ), gWater.y * 0.25, up ) * by, step( gWater.x, - 9000.0 ) * smoothstep( 0.5, 0.9, M.a ) ); gOut.c *= mix( 1.0, gWater.z < 0.0 ? 0.74 : 0.5, wet ); if ( gWater.x > -9000.0 && by > 0.01 ) gLit = mix( 1.0, gBelow( p, - up, eye ), by ); gOut.r = mix( gOut.r, 0.32, wet * 0.85 ); gOut.n *= 1.0 - 0.5 * wet;
  gOut.c *= mix( 1.0, M.b, 0.92 ); gOut.n = normalize( N + gOut.n * 1.0 );
  diffuseColor.rgb = gOut.c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gOut.r;').replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( gOut.n, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.35 + 0.65 * gOut.ao; reflectedLight.directDiffuse *= ( 0.7 + 0.3 * gOut.ao ) * gLit; reflectedLight.indirectSpecular *= gOut.ao * ( 1.0 - 0.7 * gOut.r ); reflectedLight.directSpecular *= 1.0 - 0.6 * gOut.r;').replace('#include <fog_fragment>', AIR);
  };
  return m;
}

/** Light on leaves, blades and petals: the same from both sides, soft round the edge of the light, and shining through from behind. */
/** What shines on a surface takes its share of the light from how the surface lies, also where the light that is let through or round it does not: with neither the light nor the eye on its side it was divided by nothing, and a leaf here and there was white hot. */
export const honest = (chunk: string): string => chunk.replace('reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * specularBRDF');
export function leafMaterial(o: { map?: THREE.Texture; cut?: number; rough?: number; through?: number; soft?: number; color?: number }, air: Air): THREE.MeshStandardMaterial {
  const m = own(new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, map: o.map ?? null, roughness: o.rough ?? 0.72, metalness: 0, side: THREE.DoubleSide, vertexColors: true, ...(o.map ? { alphaTest: o.cut ?? 0.42, alphaToCoverage: true } : {}) }), 'armature-leaf');
  m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...inAir(air), gThrough: { value: new THREE.Vector2(o.through ?? 0.55, o.soft ?? 0.35) } });
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', AIR_PARS + '\nuniform vec2 gThrough;').replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_physical_pars_fragment>', honest(THREE.ShaderChunk.lights_physical_pars_fragment).replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\n\tvec3 irradiance = dotNL * directLight.color;', `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + gThrough.y ) / ( 1.0 + gThrough.y ) );
	float behind = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 2.0 ) * gThrough.x; vec3 irradiance = ( dotNL + behind * vec3( 1.1, 1.0, 0.55 ) ) * directLight.color;`)).replace('#include <fog_fragment>', AIR);
  };
  return m;
}
/** What is thin and seen from near, a petal or a leaf with a form of its own: each side has its own light, and what falls on the other side comes
 * through it in the deeper colour of what it has passed. `relief` is how far its veins stand up or lie deep, in metres. */
export function thinMaterial(o: { veins?: { map: THREE.Texture; bump: THREE.Texture }; through?: number; rough?: number; relief?: number; sheen?: number }, air: Air): THREE.MeshStandardMaterial {
  const m = own(new THREE.MeshPhysicalMaterial({ color: o.veins ? new THREE.Color(1.15, 1.15, 1.15) : 0xffffff, map: o.veins?.map ?? null, bumpMap: o.veins?.bump ?? null, bumpScale: o.relief ?? 0.0005, roughness: o.rough ?? 0.6, metalness: 0, side: THREE.DoubleSide, vertexColors: true, ...(o.sheen ? { sheen: o.sheen, sheenRoughness: 0.55, sheenColor: new THREE.Color(1, 0.97, 0.92) } : {}) }), 'armature-thin'); m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { ...inAir(air), gThin: { value: o.through ?? 0.5 } }); s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', AIR_PARS + '\nuniform float gThin;').replace('#include <fog_fragment>', AIR)
    .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color; { float other = saturate( - dot( geometryNormal, directLight.direction ) ), glow = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3.0 ); vec3 deep = material.diffuseColor / max( max( material.diffuseColor.r, max( material.diffuseColor.g, material.diffuseColor.b ) ), 0.08 ); reflectedLight.directDiffuse += ( other * 0.85 + glow * 0.35 ) * gThin * deep * directLight.color * BRDF_Lambert( material.diffuseColor ); }`)); }; return m;
}
/** Stone: the colour its points have, broken up by the tile of it, sized to the stone (the first of its two picture numbers), and what lies on it from above. */
export function rockMaterial(o: { top?: { tile: Tile; tint: RGB; other: RGB; amount: number }; wet?: number }, air: Air, seed: number): THREE.MeshStandardMaterial {
  const kinds: Tile[] = ['rock', ...(o.top ? [o.top.tile] : [])], tiles = tilesOf(kinds, seed), m = own(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, vertexColors: true }), 'armature-rock'); m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...inAir(air), gTiles: { value: tiles }, gTop: { value: new THREE.Vector4(1, 1 / MEASURE[o.top?.tile ?? 'moss'].wide, o.top?.amount ?? 0, MEASURE[o.top?.tile ?? 'moss'].rough) }, gTopA: { value: new THREE.Vector3(...(o.top?.tint ?? [1, 1, 1])) }, gTopB: { value: new THREE.Vector3(...(o.top?.other ?? [1, 1, 1])) }, gWet: { value: o.wet ?? -1e4 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vOut = mat3( modelMatrix ) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; varying vec3 vOut; uniform vec4 gTop; uniform vec3 gTopA, gTopB; uniform float gWet; vec3 gNormal; float gRough; float gOpen;
${HASH}${TILING}`).replace('#include <fog_pars_fragment>', AIR_PARS).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 N = normalize( vOut ), p = vAt, w = pow( abs( N ), vec3( 4.0 ) ), dx = dFdx( vAt ), dy = dFdy( vAt ), c = vec3( 0.0 ), n = vec3( 0.0 ); float ao = 0.0, s = vUv.x / ${MEASURE.rock.wide.toFixed(1)}; w /= w.x + w.y + w.z;
  if ( w.x > 0.03 ) { Face f = gTile( 0.0, s, p.zy, dx.zy, dy.zy ); c += f.c * w.x; ao += f.ao * w.x; n += vec3( 0.0, f.n.y, f.n.x ) * w.x; }
  if ( w.y > 0.03 ) { Face f = gTile( 0.0, s, p.xz, dx.xz, dy.xz ); c += f.c * w.y; ao += f.ao * w.y; n += vec3( f.n.x, 0.0, f.n.y ) * w.y; }
  if ( w.z > 0.03 ) { Face f = gTile( 0.0, s, p.xy, dx.xy, dy.xy ); c += f.c * w.z; ao += f.ao * w.z; n += vec3( f.n.x, f.n.y, 0.0 ) * w.z; }
  gRough = 0.9; float lie = 0.0; if ( gTop.z > 0.0 ) { Face f = gTile( gTop.x, gTop.y, p.xz, dx.xz, dy.xz ); lie = smoothstep( 0.0, 0.3, N.y - ( 0.95 - gTop.z * 1.15 ) + ( gN( p.xz * 2.3 + p.y ) - 0.5 ) * 0.5 + ( gN( p.xz * 9.0 ) - 0.5 ) * 0.22 + ( f.h - 0.5 ) * 0.25 ); c = mix( c, f.c * mix( gTopA, gTopB, gN( p.xz * 1.7 ) ) / max( vColor.rgb, vec3( 0.02 ) ), lie ); n = mix( n, vec3( f.n.x, 0.0, f.n.y ), lie ); ao = mix( ao, f.ao, lie ); gRough = mix( gRough, gTop.w, lie ); }
  float wet = smoothstep( gWet + 0.16, gWet + 0.02, p.y + ( gN( p.xz * 6.0 ) - 0.5 ) * 0.1 ); c *= mix( 1.0, 0.5, wet ); gRough = mix( gRough, 0.3, wet ); gNormal = normalize( N + n * 1.2 ); gOpen = ao; diffuseColor.rgb *= c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( gNormal, 0.0 ) ).xyz );').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.3 + 0.7 * gOpen; reflectedLight.directDiffuse *= 0.72 + 0.28 * gOpen; reflectedLight.indirectSpecular *= gOpen * 0.5; reflectedLight.directSpecular *= 0.6;').replace('#include <fog_fragment>', AIR);
  };
  return m;
}
const barks = new Map<string, [THREE.DataTexture, THREE.DataTexture]>();
/** A trunk and its boughs: the bark laid round them, the colour their points have, moss up from the ground on one side of them, snow along what lies flat. */
export function barkMaterial(kind: Bark, o: { moss?: number; snow?: number }, air: Air, seed: number): THREE.MeshStandardMaterial {
  const key = `${kind}|${seed}`; let had = barks.get(key); if (!had) { const t = tile(kind, seed), flat = (d: Uint8Array) => { const q = new THREE.DataTexture(d, SIDE, SIDE, THREE.RGBAFormat); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.magFilter = THREE.LinearFilter; q.minFilter = THREE.LinearMipmapLinearFilter; q.generateMipmaps = true; q.anisotropy = 6; q.needsUpdate = true; return q; }; for (let i = 0; i < t.relief.length; i += 4) { const x = t.relief[i] / 127.5 - 1, y = t.relief[i + 1] / 127.5 - 1; t.relief[i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); t.colour[i + 3] = 255; } had = [flat(t.colour), flat(t.relief)]; barks.set(key, had); }
  const m = plainMaterial({ color: new THREE.Color(TOP, TOP, TOP), map: had[0], normalMap: had[1], normalScale: new THREE.Vector2(1.1, 1.1), roughness: MEASURE[kind].rough, metalness: 0, vertexColors: true }, air, 'armature-bark', s => {
    s.uniforms.gLies = { value: new THREE.Vector2(o.moss ?? 0, o.snow ?? 0) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vOut = mat3( modelMatrix ) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vOut; uniform vec2 gLies;\n${HASH}`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 N = normalize( vOut ); float a = gN( vAt.xz * 5.0 + vAt.y * 3.1 ), b = gN( vAt.xy * 17.0 + vAt.z * 13.0 ), moss = smoothstep( 0.0, 0.35, gLies.x * 1.3 - 0.75 + 0.35 * N.y + 0.25 * N.z - 0.12 * N.x + ( a - 0.5 ) * 0.9 + ( b - 0.5 ) * 0.3 ), snow = smoothstep( 0.2, 0.42, N.y + ( a - 0.5 ) * 0.3 ) * step( 0.01, gLies.y );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.11, 0.135, 0.035 ) * ( 0.6 + 0.8 * b ), moss ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.9, 0.96 ), snow ); }`);
  }); return m;
}
/** Anything else made here, with the air before it. `more` puts lines in after the colour is known. */
export function plainMaterial(o: THREE.MeshStandardMaterialParameters, air: Air, key = 'armature-plain', more?: (s: THREE.WebGLProgramParametersWithUniforms) => void): THREE.MeshStandardMaterial {
  const m = own(new THREE.MeshStandardMaterial(o), key); m.onBeforeCompile = s => { Object.assign(s.uniforms, { ...inAir(air) }); s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', AIR_PARS).replace('#include <fog_fragment>', AIR); more?.(s); }; return m;
}
/** A mushroom's flesh: a moist cap, a dry stem and gills, and light that comes a little way through what is thin. */
export const capMaterial = (air: Air): THREE.MeshStandardMaterial => plainMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 }, air, 'armature-cap', s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShine; varying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = uv.x; vOwn = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vShine; varying vec3 vOwn;\n${HASH}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.85, 0.5 + 0.2 * gN( vOwn.xz * 90.0 ), vShine );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.05;');
});
const airedBy = new WeakMap<THREE.Material, unknown>(), airedWet = new WeakMap<THREE.Material, boolean>();
/** What stands in water is dark and shines as far up as that has reached, and under the surface the light comes in a net. */
const SOAKED = `if ( gWet.z > 0.5 ) { vec3 soakAt = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz; float soakUp = soakAt.y - gWet.x, soak = smoothstep( gWet.y * ( 0.45 + 1.1 * soakN( vec2( atan( soakAt.x, soakAt.z ) * 9.0 + soakAt.x * 23.0, soakAt.z * 23.0 ) ) ), 0.0, soakUp ); diffuseColor.rgb *= mix( 1.0, 0.52, soak ); SOAKR if ( soakUp < 0.0 ) diffuseColor.rgb *= soakBelow( soakAt.xz, - soakUp, length( vViewPosition ) ); }`;
/** Whatever else stands on the land has the land's air before it, or it looks set down on a picture. What a material already does to its shader is done first and stays. Plain
 * colours, points and lines know no distance from the eye and keep three's own haze; what is made here has its air already. */
export function aired(m: THREE.Material, air: Air): void {
  const q = m as THREE.MeshStandardMaterial & { isMeshPhongMaterial?: boolean; isMeshLambertMaterial?: boolean; isMeshToonMaterial?: boolean; armatureOwn?: number }; if (q.fog === false || q.armatureOwn !== undefined || !(q.isMeshStandardMaterial || q.isMeshPhongMaterial || q.isMeshLambertMaterial || q.isMeshToonMaterial) || airedBy.get(m) === m.onBeforeCompile) { if (airedBy.has(m) && airedBy.get(m) === m.onBeforeCompile && airedWet.get(m) !== air.wet.value.z > 0.5) { airedWet.set(m, air.wet.value.z > 0.5); m.needsUpdate = true; } return; }
  const had = m.onBeforeCompile, key = m.customProgramCacheKey, plain = key === THREE.Material.prototype.customProgramCacheKey, then: typeof had = (s, r) => { had.call(m, s, r); if (!s.fragmentShader.includes('#include <fog_fragment>') || s.fragmentShader.includes('uniform vec3 gAir')) return; Object.assign(s.uniforms, { ...inAir(air) }); s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', AIR_PARS).replace('#include <fog_fragment>', AIR); if (air.wet.value.z > 0.5 && s.fragmentShader.includes('#include <emissivemap_fragment>')) { Object.assign(s.uniforms, { gWet: air.wet, gTime: air.time }); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 gWet; uniform vec4 gTime;\n${(HASH + WEB).replace(/\bg(H|N|Web|Below)\b/g, 'soak$1')}`).replace('#include <emissivemap_fragment>', `${SOAKED.replace('SOAKR', q.isMeshStandardMaterial ? 'roughnessFactor = mix( roughnessFactor, 0.24, 0.85 * soak );' : '')}\n#include <emissivemap_fragment>`); } };
  m.onBeforeCompile = then; airedBy.set(m, then); airedWet.set(m, air.wet.value.z > 0.5); m.customProgramCacheKey = () => `${plain ? had.toString() : key.call(m)}|air${air.wet.value.z > 0.5 ? '|wet' : ''}`; m.needsUpdate = true;
}
export { AIR, AIR_PARS, HASH, TILING };
