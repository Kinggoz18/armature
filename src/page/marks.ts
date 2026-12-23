// What the kit itself laid (ground to the horizon, mirroring water, a scatter), remembered here and not only on the
// object: checks go easier on these, and a program can write any userData it likes.
import type * as THREE from 'three';
export const HORIZON = new WeakSet<THREE.Object3D>(), WATER = new WeakSet<THREE.Object3D>(), SCATTER = new WeakSet<THREE.Object3D>();
/** A sheet that lies on the land and follows it (a street, a path, a field): it is land (assist.ts finds them). */
export const LAID = new WeakSet<THREE.Object3D>();
/** What the kit grew on its own land by the thousand (blades, fallen leaves, pebbles, far trees): whether one of them lies in one plane with the land or with
 * another is not asked face by face; flicker still shows in the pictures drawn for it. */
export const GROWN = new WeakSet<THREE.Object3D>();
/** Of those, what was set out over the whole land in one mesh (a wood, a field of rocks): kept clear of everything else as it was set out, and not measured against it. */
export const STREWN = new WeakSet<THREE.Object3D>();
/** Land described to the kit (nature/site.ts): how high it lies at a place, how far water in the middle of it reaches to one side, and that a picture is of it alone. */
export interface Country { (x: number, z: number): number; reach(dx: number, dz: number): number; alone(): void }
export const COUNTRY = new WeakMap<THREE.Object3D, Country>();
