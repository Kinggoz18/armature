// What flies and swims, described: see bird.ts, fish.ts and insect.ts. This is the one door to the folder, so that an export of a scene without any of it can leave it out.
export { sizeBird, holdOn, aimHead, buildBird, birdSaid, type BirdSpec, type Ground, type Made, type Piece } from './bird.ts';
export { groundUnder, liftOver, footing } from './perch.ts';
export { buildFish, buildSchool, fishSaid, type FishSpec } from './fish.ts';
export { makeSea, padsOf, type SeaOptions, type Bed } from './sea.ts';
export { coralsOf, coralSkin, littleFish } from './reef.ts';
export { leavesBehind, SEASONS, type Season } from './leaves.ts';
export { sizeInsect, insectSaid, type InsectSpec } from './insect.ts';
export { manySaid, swarmOf, type Bit } from './swarm.ts';
export { jointedAs, jointedIn, asJointed } from './names.ts';
export { BIRD_MOVES, BIRD_MOVE_LIKE, builtIn, inAir } from './flight.ts';
export { INSECT_MOVES, INSECT_MOVE_LIKE, borne } from './crawl.ts';
export { FISH_MOVES, FISH_MOVE_LIKE } from './swim.ts';
export { kindOf, type Mover, type MoveSpec } from './going.ts';
