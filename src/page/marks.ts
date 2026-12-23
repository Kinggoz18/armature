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
/** Several such groups that one call made together (the houses of a street, its pavement and its lamps): what stands for them all. */
export const KIN = new WeakMap<THREE.Object3D, THREE.Object3D>();
export const wholeOf = (o: THREE.Object3D): THREE.Object3D | null => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (WHOLE.has(p)) return KIN.get(p) ?? p; return null; };
/** What lives and stands by its own strength: it has to touch what bears it, but it is not dropped as a stiff block to see whether it falls over. A statue is no such thing. */
export const LIVES = new WeakSet<THREE.Object3D>();
/** What the kit grew on its own land by the thousand (blades, fallen leaves, pebbles, far trees): whether one of them lies in one plane with the land or with
 * another is not asked face by face; flicker still shows in the pictures drawn for it. */
export const GROWN = new WeakSet<THREE.Object3D>();
/** Of those, what was set out over the whole land in one mesh (a wood, a field of rocks): kept clear of everything else as it was set out, and not measured against it. */
export const STREWN = new WeakSet<THREE.Object3D>();
/** Land described to the kit (nature/site.ts): how high it lies at a place, how far water in the middle of it reaches to one side, that a picture is of it alone, and, where it falls away before what stands on it, how far down, how much of that a picture should show, and how near the brink is. */
export interface Country { (x: number, z: number): number; reach(dx: number, dz: number): number; alone(): void; drop(): { tall: number; show: number; set: number; /** The land made itself a headland for what stands on it: its rock is to be seen, however large the picture was to be filled. */ open?: boolean } | null; /** How low an eye may be there: on the land, or on the water that covers it. */ over(x: number, z: number): number; /** The hollow in rock all this is in, if it is one: how wide and how high, and whether the sky is seen in its roof. */ hall?(): { wide: number; high: number; deep: number; above: boolean } | null; /** How high a crop stands in whose middle one is. */ crop?(): number; /** A great wave in the sea all this is on: where whoever rides it is, which way it runs (radians from +z) and which way along it they go, how high it is, how high the sea lies, how far from its middle, and places on its lip and its crest that belong into the picture of who rides it. */ wave?(): { x: number; z: number; way: number; along: 1 | -1; high: number; level: number; off: number; rides: boolean; lip: [number, number, number][] } | null; /** The mouth of a tunnel or a cave in a hillside: the middle of its threshold, which way it opens (radians from +z), half how wide and how high it is. */ mouth?(): { x: number; z: number; way: number; half: number; high: number } | null; /** The canal that runs under what lies in it: which way, how wide to each side, how high its water stands, and how much is built along it towards that way and the other. */ lane?(): { x: number; z: number; way: number; half: number; level: number; built: [number, number] | null } | null; /** How tall the trees are that stand about its middle, 0 where there are none: a view over it is not to cut their crowns off. */ tops(): number }
export const COUNTRY = new WeakMap<THREE.Object3D, Country>();
