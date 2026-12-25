// What a program calls to describe a scene, by name. An exported page takes along the parts of the kit that its program names, since it may call on them later, on a
// click, and not when the scene was made (src/host/doors.ts).

/** By the family of the kit (src/page/<family>) that makes it. */
export const FAMILIES: Record<string, string[]> = { life: ['body', 'movement'], people: ['human'], wings: ['bird', 'fish', 'insect', 'underwater'], nature: ['land', 'trees', 'plants', 'rocks', 'branch', 'flower', 'outdoor'], places: ['building', 'street', 'fence', 'way', 'stairs', 'basin', 'monument', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted'], things: ['thing', 'vehicle', 'boat', 'aircraft'], making: ['solid'] };
/** What the rules for described scenes (src/page/rules) make by themselves. */
export const RULES = ['photo', 'smoke', 'planet', 'atWork'];
/** What they add to look. */
export const LIGHT = ['outdoorGround', 'outdoor', 'space', 'underwater'];
/** What looks for values (src/page/search.ts), as far as a program could ask for it. */
export const SEARCHING = ['sweep', 'meter'];
/** The kinds of smoke() that are called by their own names. */
export const SMOKES = ['fire', 'flames', 'flame', 'steam', 'mist', 'fog', 'dust', 'breath', 'splash', 'sparks', 'embers', 'beam', 'jet', 'fireworks', 'petals', 'leaves', 'confetti', 'feathers', 'bubbles', 'sparkles', 'rain', 'snow', 'magic', 'tornado'];
