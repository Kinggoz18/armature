// What flies and swims, described: see bird.ts, fish.ts and insect.ts. This is the one door to the folder, so that an export of a scene without any of it can leave it out.
export { sizeBird, holdOn, aimHead, buildBird, type BirdSpec, type Ground, type Made, type Piece } from './bird.ts';
export { groundUnder, liftOver, footing } from './perch.ts';
export { buildFish, buildSchool, type FishSpec } from './fish.ts';
export { makeSea, padsOf, coralsOf, type SeaOptions, type Bed } from './sea.ts';
export { sizeInsect, type InsectSpec } from './insect.ts';
