// What fire leaves on the land. Where something burns the ground is scorched black, with grey ash and glowing embers in the middle of that, coals and charred ends of
// wood about it, and nothing grows; ash that was said to glow has embers in it wherever it lies.
import { Heap, clamp, lerp, seeded, smooth, times, type RGB, type V2, type V3 } from './tools.ts';

/** Where it burns or burnt: the place, how far it reached, and how hot it is still, 0 to 1. */
export interface Burn { x: number; z: number; r: number; heat: number }
export const BURNS = 4;
/** How far something is singed at a place: 1 where it burns, less towards the edge, 0 where the fire did not come. */
export const singed = (list: readonly Burn[], x: number, z: number): number => { let k = 0; for (const b of list) k = Math.max(k, smooth(1.75 * b.r, 0.95 * b.r, Math.hypot(x - b.x, z - b.z))); return k; };

/** What the ground's own drawing needs for it: gBurn holds the places. */
export const EMBERS = /* glsl */`
uniform vec4 gBurn[ ${BURNS} ];
/** Coals side by side, each a hand's breadth and less: how hot the gaps between them are at a place, and in y how high a coal is. */
vec2 gEmber( vec2 p, float foot ) { float a = gPlates( p * 11.0 ), b = gPlates( p * 27.0 + 3.0 ), n = gN( p * 5.0 + 8.0 ), see = 1.0 - smoothstep( 0.012, 0.06, foot ), hot = ( smoothstep( 0.34, 0.02, a ) * 0.8 + 0.5 * smoothstep( 0.3, 0.0, b ) ) * smoothstep( 0.32, 0.62, n ); return vec2( mix( 0.42 * smoothstep( 0.3, 0.6, n ), hot, see ), smoothstep( 0.0, 0.5, a ) * see ); }`;
export const BURNT = /* glsl */`
  // Where something burns: black at the edge, and in the middle ash with embers in it.
  for ( int i = 0; i < ${BURNS}; i ++ ) { vec4 B = gBurn[ i ]; if ( B.z <= 0.0 ) break; float q = length( p - B.xy ) / B.z; if ( q > 1.9 ) continue; q += 0.42 * ( gN( p * 2.6 / B.z + 7.0 ) - 0.5 ) + 0.3 * ( gN( p * 9.0 / B.z ) - 0.5 );
    float n = gN( p * 34.0 ), black = smoothstep( 1.4, 0.95, q ), ash = smoothstep( 0.86, 0.5, q + 0.34 * ( gN( p * 13.0 ) - 0.5 ) ); vec2 e = gEmber( p, foot ); gOut.c = mix( gOut.c, vec3( 0.017, 0.015, 0.014 ) * ( 0.6 + 1.1 * n ), 0.96 * black ); gOut.c = mix( gOut.c, mix( vec3( 0.13, 0.12, 0.115 ), vec3( 0.42, 0.405, 0.39 ), 0.35 * n + 0.65 * e.y ), 0.8 * ash ); gOut.r = mix( gOut.r, 0.96, black ); gOut.ao = mix( gOut.ao, 0.55 + 0.45 * e.y, ash );
    float heat = e.x * B.w * smoothstep( 1.0, 0.25, q ); gFire += gHeat( heat ) * heat * 1.5 * step( 0.02, heat ); }`;

/** A flat face, its outer side away from the middle of what it belongs to. */
function face(h: Heap, mid: V3, a: V3, b: V3, c: V3, k: RGB): void { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, out = n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2]) >= 0, e = (out ? 1 : -1) / l, at = (q: V3): number => h.at(q[0], q[1], q[2], n[0] * e, n[1] * e, n[2] * e, 0, 0, k[0], k[1], k[2]), i = at(a), j = at(b), m = at(c); if (out) h.tri(i, j, m); else h.tri(i, m, j); }
/** Coals, and ends of charred wood, lying in and about it. The hot ones shine by themselves. */
export function coals(list: readonly Burn[], h: (x: number, z: number) => number, seed: number, most = 9000): { dark: Heap; hot: Heap } {
  const dark = new Heap(), hot = new Heap(), r = seeded(seed + 83), left = (): boolean => dark.triangles + hot.triangles < most;
  const lump = (to: Heap, x: number, z: number, s: V3, a: number, c: RGB): void => { const y = h(x, z) + 0.32 * s[1], n: V3[] = [], turn = r() * 6.28; /* A lump with flat broken faces: an octahedron whose corners were pushed about. */ for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const q = 0.78 + 0.44 * r(), u = i * s[0] * q, w = k * s[2] * q, v = j * s[1] * q; n.push([x + u * Math.cos(a) + w * Math.sin(a), y + v + 0.14 * u * Math.sin(turn), z - u * Math.sin(a) + w * Math.cos(a)]); } for (const f of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) { const k = 0.75 + 0.5 * r(); face(to, [x, y, z], n[f[0]], n[f[1]], n[f[2]], times(c, k)); } };
  for (const b of list) {
    const size = clamp(0.055 * Math.sqrt(b.r), 0.018, 0.16), n = Math.min(260, Math.round(70 + 60 * b.r)); for (let i = 0; i < n && left(); i++) { const q = Math.sqrt(r()) * 1.18, a = r() * 6.28, x = b.x + Math.cos(a) * q * b.r, z = b.z + Math.sin(a) * q * b.r, s = size * (0.45 + 0.9 * r() ** 2), glow = b.heat > 0.05 && r() < 0.42 * b.heat * smooth(1, 0.2, q); lump(glow ? hot : dark, x, z, [s * (1 + 0.7 * r()), 0.7 * s, s * (0.8 + 0.4 * r())], r() * 6.28, glow ? [1, lerp(0.09, 0.3, r()), lerp(0.004, 0.05, r())] : r() < 0.22 ? [0.3, 0.29, 0.28] : [0.022, 0.02, 0.019]); }
    // Ends of wood that burnt through, pointing in from all sides.
    for (let i = 0, m = 5 + Math.floor(3 * r()); i < m && left(); i++) { const a = (6.28 * (i + 0.6 * r())) / m, q = 0.66 + 0.34 * r(), long = b.r * (0.3 + 0.3 * r()), w = clamp(0.05 * b.r + 0.015, 0.02, 0.12) * (0.7 + 0.6 * r()), at: V2 = [b.x + Math.cos(a) * q * b.r, b.z + Math.sin(a) * q * b.r], to: V2 = [at[0] - Math.cos(a + 0.4 * (r() - 0.5)) * long, at[1] - Math.sin(a + 0.4 * (r() - 0.5)) * long], n = 6, ring = (p: V2, y: number, k: number): V3[] => Array.from({ length: n }, (_, j) => { const t = (6.28 * j) / n, dx = -(to[1] - at[1]) / long, dz = (to[0] - at[0]) / long; return [p[0] + dx * Math.cos(t) * w * k, y + Math.sin(t) * w * k, p[1] + dz * Math.cos(t) * w * k] as V3; }), A = ring(at, h(...at) + 0.85 * w, 1), B = ring(to, h(...to) + 1.5 * w, 0.62), wood: RGB = [0.1, 0.066, 0.042], burnt: RGB = [0.016, 0.014, 0.013]; const mid: V3 = [(at[0] + to[0]) / 2, (h(...at) + h(...to)) / 2 + 1.1 * w, (at[1] + to[1]) / 2]; for (let j = 0; j < n; j++) { const j2 = (j + 1) % n; face(dark, mid, A[j], B[j], B[j2], burnt); face(dark, mid, A[j], B[j2], A[j2], times(wood, 0.8 + 0.4 * r())); } for (let j = 1; j + 1 < n; j++) { face(dark, mid, A[0], A[j], A[j + 1], wood); face(b.heat > 0.3 ? hot : dark, mid, B[0], B[j], B[j + 1], b.heat > 0.3 ? [1, 0.17, 0.012] : burnt); } }
  }
  return { dark, hot };
}
