// Automatic segment counts and bevels. Faceting is a screen-space
// quantity: a curve of radius r drawn with n segments misses the true curve by the sagitta
// s = r (1 - cos(pi / n)), which at distance d, vertical field of view fovy and a viewport H pixels
// high covers s * H / (2 d tan(fovy / 2)) pixels. Every number here is a starting value (a guess).
import * as THREE from 'three';

/** The view assumed while a program is still building, before any shot is solved: the part seen
 * from three radii away, 40 degrees, 1024 pixels high. */
export const VIEW = { height: 1024, fovy: 40, radii: 3 };
export const SAGITTA_PX = 0.5;
export const pixels = (length: number, distance: number, fovy = VIEW.fovy, height = VIEW.height): number => (length * height) / (2 * distance * Math.tan(THREE.MathUtils.degToRad(fovy) / 2));
export const sagittaPx = (r: number, n: number, distance: number, fovy = VIEW.fovy, height = VIEW.height): number => pixels(r * (1 - Math.cos(Math.PI / n)), distance, fovy, height);
/** The smallest multiple of 4 from 12 to 128 whose sagitta is at most half a pixel. */
export function autoSegments(r: number, distance = VIEW.radii * r): number {
  for (let n = 12; n < 128; n += 4) if (sagittaPx(r, n, distance) <= SAGITTA_PX) return n;
  return 128;
}
/** The bevel of a box or an extrusion: 2% of its smallest dimension, from half a millimetre to a
 * centimetre, and never more than a quarter of that dimension. */
export const autoRadius = (minDimension: number): number => Math.min(Math.min(Math.max(0.02 * minDimension, 0.0005), 0.01), minDimension / 4);
/** Three segments across a bevel; two when it would be under 2 px wide in the assumed view, one (a
 * chamfer) under 1 px: detail under a pixel does not show and costs triangles. */
export function autoEdgeSegments(radius: number, maxDimension: number): number {
  const px = pixels(radius, VIEW.radii * maxDimension / 2);
  return px < 1 ? 1 : px < 2 ? 2 : 3;
}
