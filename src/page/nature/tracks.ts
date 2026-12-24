// What somebody or something left in soft ground as it came: the ruts of wheels, prints of feet, paws and hooves, the lines of runners and skis. They lie along a line,
// and are reckoned for each point of the picture from how far along it that is and how far to its side: as sharp a hand's breadth away as from across the field.
import { held, named, type V2 } from './tools.ts';

export const TRACKS = ['wheels', 'feet', 'paws', 'hooves', 'sledge', 'skis'] as const;
export type TrackKind = (typeof TRACKS)[number];
export interface TracksSpec { kind?: TrackKind; /** Where they run, from who made them backwards; left out, they come from what stands in the middle. */ along?: V2[]; /** How far the left ones are from the right ones, in metres. */ wide?: number; /** From one step to the next. */ pace?: number; /** How deep they are. */ deep?: number }
const LIKE: Record<string, TrackKind> = { wheel: 'wheels', tyre: 'wheels', tire: 'wheels', tyres: 'wheels', tires: 'wheels', 'tyre-tracks': 'wheels', 'tire-tracks': 'wheels', 'wheel-tracks': 'wheels', ruts: 'wheels', car: 'wheels', cart: 'wheels', vehicle: 'wheels', rover: 'wheels', foot: 'feet', footprints: 'feet', footprint: 'feet', footsteps: 'feet', steps: 'feet', boots: 'feet', prints: 'feet', person: 'feet', walking: 'feet', paw: 'paws', 'paw-prints': 'paws', pawprints: 'paws', animal: 'paws', hoof: 'hooves', 'hoof-prints': 'hooves', hoofprints: 'hooves', sled: 'sledge', sleigh: 'sledge', runners: 'sledge', ski: 'skis', skiing: 'skis' };
/** Between the tracks of one and of another in the list that the skin of the ground takes. */
export const BREAK: V2 = [1e6, 1e6];
/** As the skin of the ground takes it. */
export interface Tracks { /** All of them one after the other, with a break between two. */ line: V2[]; /** Which of the kinds, from 1. */ kind: number; /** How far apart the two sides are, how broad one print or rut is, how far one step is from the next, how deep it is, and how long all of it is. */ apart: number; broad: number; pace: number; deep: number; long: number }
/** How far apart, how broad, how far from step to step, for something `size` metres broad: a cart, a person, a beast. */
const USUAL: Record<TrackKind, (size: number) => [number, number, number]> = { wheels: s => [0.84 * s, Math.min(0.75, 0.125 * s), 1], feet: s => [0.36 * s, 0.2 * s, 1.35 * s], paws: s => [0.5 * s, 0.24 * s, 1.1 * s], hooves: s => [0.42 * s, 0.24 * s, 1.5 * s], sledge: s => [0.86 * s, 0.09 * s, 1], skis: s => [0.45 * s, 0.17 * s, 1] };
/** How deep a print is in what: metres. */
const SOFT: Record<string, number> = { snow: 0.06, sand: 0.028, mud: 0.035, ash: 0.03, dust: 0.022, earth: 0.014, leaves: 0.02, needles: 0.012, gravel: 0.012, grass: 0.012, moss: 0.014 };
export function tracksOf(given: unknown, line: V2[], size: number, cover: string, kind0: TrackKind): Tracks | null {
  const o = (given && typeof given === 'object' && !Array.isArray(given) ? given : { kind: given === true ? undefined : given }) as TracksSpec, w = 'land tracks', kind = named(`${w}.kind`, o.kind, TRACKS, kind0, LIKE), pts = line; if (pts.length < 2) return null; const [a0, b, p] = USUAL[kind](size), apart = held(`${w}.wide`, o.wide, 0.02, 12, a0), k = o.wide === undefined ? 1 : apart / a0; let long = 0, run = 0; for (let i = 0; i + 1 < pts.length; i++) { if (pts[i] === BREAK || pts[i + 1] === BREAK) { run = 0; continue; } run += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); long = Math.max(long, run); }
  return { line: pts, kind: TRACKS.indexOf(kind) + 1, apart, broad: Math.max(0.012, b * k), pace: held(`${w}.pace`, o.pace, 0.05, 4, p * k), deep: held(`${w}.deep`, o.deep, 0.002, 0.4, (SOFT[cover] ?? 0.012) * (kind === 'wheels' && cover !== 'snow' ? 1.25 : 1)), long };
}
/** From behind what stands at a place and faces `way`, back to where it came from, in an easy bend. */
export function behind(x: number, z: number, way: number, from: number, bend: number): V2[] { const out: V2[] = []; let a = way + Math.PI, px = x + Math.sin(a) * from, pz = z + Math.cos(a) * from, t = 0; for (let i = 0; i < 32; i++) { out.push([px, pz]); const l = 0.6 + 0.24 * i; t += l; a += bend * l * (t > 5 ? 1 : 0.25) * Math.cos(t / 17); px += Math.sin(a) * l; pz += Math.cos(a) * l; } return out; }
/** For the skin of the ground: how deep a place is pressed in, in shares of the depth (below 0 where it was thrown up beside), and what that does to it. */
export const TRAIL = `
uniform vec2 gTrail[ 64 ]; uniform vec4 gTrailHow, gTrailOf;
vec4 gTrailAt( vec2 p ) { float best = 1e9, went = 0.0; bool first = true; vec4 o = vec4( - 1.0, 1e3, 1.0, 0.0 ); for ( int i = 0; i < 63; i ++ ) { if ( float( i + 1 ) >= gTrailHow.x ) break; vec2 a = gTrail[ i ], b = gTrail[ i + 1 ]; if ( a.x > 9e5 ) { first = true; went = 0.0; continue; } if ( b.x > 9e5 ) continue; b -= a; float l = max( length( b ), 1e-5 ); vec2 u = b / l; float raw = dot( p - a, u ), t = clamp( raw, 0.0, l ); bool last = float( i + 2 ) >= gTrailHow.x || gTrail[ min( i + 2, 63 ) ].x > 9e5; vec2 q = p - a - u * t; float d = dot( q, q ); if ( d < best ) { best = d; o = vec4( last && raw > l ? - 1.0 : went + ( first ? raw : t ), dot( p - a, vec2( u.y, - u.x ) ), u ); } went += l; first = false; } return o; }
float gOval( vec2 q, vec2 at, vec2 r ) { return length( ( q - at ) / r ); }
float gPrint( float t, float d ) {
  float k = gTrailHow.y, half1 = gTrailHow.z * 0.5, w = gTrailHow.w; if ( k < 1.5 || k > 4.5 ) { float s = d < 0.0 ? - 1.0 : 1.0, x = ( d - s * half1 ) / ( 0.5 * w ), e = abs( x ), groove = smoothstep( 1.0, 0.82, e ), rim = smoothstep( 0.96, 1.16, e ) * smoothstep( 1.8, 1.2, e ) * ( 0.6 + 0.8 * gN( vec2( t * 3.0 / max( w, 0.02 ) * 0.2, s * 5.0 ) ) ); if ( k < 1.5 ) groove *= 0.76 + 0.24 * smoothstep( 0.2, 0.36, abs( fract( t / ( 0.42 * w ) + 0.45 * e ) - 0.5 ) ); return groove - 0.36 * rim; }
  float i = floor( t / gTrailOf.x ), s = mod( i, 2.0 ) * 2.0 - 1.0; vec2 j = vec2( gH( vec2( i, 3.0 ) ), gH( vec2( i, 9.0 ) ) ) - 0.5, q = vec2( - ( fract( t / gTrailOf.x ) - 0.5 ) * gTrailOf.x + 0.12 * gTrailOf.x * j.x, d - s * half1 + 0.2 * w * j.y ); q.y -= s * q.x * 0.1; float m;
  if ( k < 2.5 ) { float L = 2.75 * w; m = min( min( gOval( q, vec2( 0.2 * L, 0.0 ), vec2( 0.3 * L, 0.5 * w ) ), gOval( q, vec2( - 0.32 * L, 0.0 ), vec2( 0.18 * L, 0.39 * w ) ) ), gOval( q, vec2( - 0.05 * L, 0.0 ), vec2( 0.26 * L, 0.33 * w ) ) ); }
  else if ( k < 3.5 ) { m = gOval( q, vec2( - 0.12 * w, 0.0 ), vec2( 0.34 * w, 0.42 * w ) ); for ( int n = 0; n < 4; n ++ ) { float a = ( float( n ) - 1.5 ) * 0.5; m = min( m, gOval( q, vec2( 0.5 * cos( a ), 0.62 * sin( a ) ) * w, vec2( 0.17, 0.13 ) * w ) ); } }
  else { m = max( gOval( q, vec2( 0.0 ), vec2( 0.62 * w, 0.5 * w ) ), 1.9 - 7.0 * abs( q.y ) / w * step( - 0.1 * w, q.x ) ); m = min( m, max( gOval( q, vec2( 0.0 ), vec2( 0.62 * w, 0.5 * w ) ), 1.7 - 9.0 * abs( q.y ) / w ) ); }
  return smoothstep( 1.06, 0.8, m ) - 0.34 * smoothstep( 1.0, 1.14, m ) * smoothstep( 1.62, 1.2, m );
}`;
