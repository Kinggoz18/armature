// What the kit itself laid (ground to the horizon, mirroring water, a scatter), remembered here and not only on the
// object: checks go easier on these, and a program can write any userData it likes.
import type * as THREE from 'three';
export const HORIZON = new WeakSet<THREE.Object3D>(), WATER = new WeakSet<THREE.Object3D>(), SCATTER = new WeakSet<THREE.Object3D>();
/** A sheet that lies on the land and follows it (a street, a path, a field): it is land (assist.ts finds them). */
export const LAID = new WeakSet<THREE.Object3D>();
/** What gives way to what it touches: a coat, a mane, hanging cloth. It may reach a little into things without that being a fault. */
export const SOFT = new WeakSet<THREE.Object3D>();
/** Groups the kit itself made as one thing (an animal with its coat, eyes and claws): their pieces belong together by the way they are made, and are not measured against each other. */
export const WHOLE = new WeakSet<THREE.Object3D>();
export const wholeOf = (o: THREE.Object3D): THREE.Object3D | null => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (WHOLE.has(p)) return p; return null; };
/** What lives and stands by its own strength: it has to touch what bears it, but it is not dropped as a stiff block to see whether it falls over. A statue is no such thing. */
export const LIVES = new WeakSet<THREE.Object3D>();
