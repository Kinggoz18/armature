// The describing calls, as a model reads them: one page for the frame of a program, one for each family of things, one for shapes of its own.
// A build reads the frame, the shapes and the pages of what its scene needs, which it names first (described.ts).
export const FRAME = `ARMATURE: you write one ES module that describes a scene; the harness builds it, frames it, lights it, measures it and shows it to you.
  import * as THREE from 'three';
  export default async function (arm) {
    const { body, part, assembly, geo, mat, look, photo, solve } = arm.sdk;   // take what you use
    ...
    photo({ of: thing, fill: 0.65 });
    await solve();
  }
Metres, +Y up, the ground at y = 0, a thing faces +Z (towards the viewer); facing: degrees turns it to its left. No canvas, renderer, loop or loader: the harness has them.
Describe, do not model: the calls below turn a few numbers and words into finished detail, better than masses and boxes you place yourself. Give the numbers thought: they are what makes it this thing and no other. What no call describes you build from the shapes at the end.`;

export interface Page { /** What it is for, in a line. */ about: string; /** The calls of the kit it explains. */ calls: string[]; text: string }
export const PAGES: Record<string, Page> = {
  bodies: { about: 'animals and invented creatures on legs', calls: ['body'], text: `BODIES: body(id, spec) makes any animal or invented creature that stands on legs, with its flesh, eyes, coat and markings. It knows no species: your numbers make it one. All lengths but height are shares of the height. Leave out what does not matter; every member has a default.
  const b = body('beast', {
    height: 0.62,                     // at the top of the shoulder when standing, metres
    at: [0, 0, 0], facing: 55,        // 0 faces the viewer, 90 is a plain side view with the head to the right, -90 to the left; 40 to 65 shows an animal best
    pose: 'stand',                    // stand walk trot gallop sit lie crouch rear graze; or { name: 'stand', raise: 'fore-left', by: 0.2 }
    torso: { length: 1.05, deep: 0.46, wide: 0.3, waist: 0.8, rump: 0, hump: 0, belly: 0, pitch: 0 },   // chest to buttock; depth and width of the chest; depth at the waist against the chest; rump higher (+) or lower (-) than the shoulder; a hump; a hanging belly; pitch: degrees nose up, 70 for one that stands upright like a meerkat
    neck: { length: 0.35, thick: 0.26, rise: 40 },          // rise: degrees it is carried above level
    head: { length: 0.36, wide: 0.18, deep: 0.19, muzzle: 0.5, snout: 0.6, stop: 0.4, jaw: 1, brow: 1, look: 'viewer' },   // muzzle: its share of the head's length; snout: how thick its end is (0.5 pointed, 0.8 blunt, 1.1 square and heavy); stop: the step from forehead to muzzle; look: 'viewer' or [x, y, z] turns the head there, or give turn and nod in degrees
    mouth: 'closed',                                         // open (panting, calling), wide (roaring)
    ears: { shape: 'pointed', length: 0.14, wide: 0.1, out: 20 },    // pointed round leaf long hanging fan (broad sheets at the sides of the head, as an elephant's, length and wide 0.4 and more), or ears: 'none'; out: degrees from upright
    eyes: { color: '#8a5a1c', size: 1, pupil: 'round', side: 38 },   // size 1 for a dog, 1.6 for a cat, 0.7 for a bear; round slit bar all (all dark); side: 25 looks ahead like a hunter, 75 sideways like prey
    legs: { thick: 0.09, feet: 'paws', pairs: 2, fore: 1, sprawl: 0 },   // paws hooves cloven pads claws; pairs: 1 to 5; fore: 0.3 gives small arms, and the animal walks on its hind legs with its torso level (pitch 0 to 15), balanced by a thick tail; sprawl: 1 puts them out sideways like a lizard's
    tail: { length: 0.5, thick: 0.1, shape: 'brush', hold: 'down' }, // thin brush tuft hair stub thick (as heavy as the body it grows from), or 'none'; hold: down level up curled round (round: about the feet of one that sits)
    coat: { kind: 'fur', length: 0.05 },                             // fur (long) hair (short, close, as on a horse) wool bare scales
    color: '#9a7b52',
    paint: { belly: '#e8dcc6', back: '#5a4630' },                    // colours by place: back sides belly chest throat neck nape rump shoulders thighs legs socks (lower legs) feet tail tail-tip tail-under face crown forehead bridge muzzle chin cheeks eyes ears ear-tips ear-insides nose hooves claws
    pattern: { kind: 'spots', color: '#221a12', scale: 0.08, amount: 0.45 },   // stripes spots rosettes patches net mottle bands; or a list; on: ['back', 'sides'] keeps it to places
    horns: { length: 0.3, thick: 0.05, curve: 'up', out: 35 },       // up back forward round branched (antlers)
    tusks: { length: 0.3 }, mane: { kind: 'hanging', length: 0.18, color: '#2a1c12' },   // hanging upright ruff (all round the neck and face)
    armour: { kind: 'scutes', size: 0.2, color: '#5a5a40', rows: 5 },   // scutes (overlapping plates down the back) plates (standing) spines ridge shell
    wings: { span: 3, color: '#7a2a20', hold: 'raised' },            // wings of skin: spread raised folded
    nose: 'leather',                                                 // leather, skin, or one that hangs, as an elephant's: { length: 0.9, thick: 0.14, hold: 'down' }
  });
b is one assembly; b.places.back, .withers, .head, .nose, .mouth, .neck, .chest, .rump, ['fore-foot-left'] ... are [x, y, z] where other things can be put. For a statue or a toy give material: mat.pbr({...}) with coat: 'bare'.
Real proportions, to start from: a dog-like hunter has torso length 1.1, deep 0.45, head 0.35, legs 0.085; a cat torso 1.3, deep 0.4, a short round head 0.32 with muzzle 0.35; cattle torso 1.25, deep 0.55, wide 0.42; a horse torso 1.02, deep 0.45, neck 0.5, head 0.4, legs 0.075; deer legs 0.05, neck 0.45; heavy beasts deep 0.6, legs 0.16.` },

  birds: { about: 'birds', calls: ['bird'], text: `BIRDS: bird(id, spec) makes anything with feathers: eyes, bill, feet and every feather, in rows that follow the body. It knows no species: your numbers and colours make it one. All lengths but length and height are shares of its BODY (breast to root of the tail). Every member has a default; leave out what this bird does not have.
  const b = bird('bird', {
    length: 0.3,                      // tip of the bill to end of the tail, as field guides give it, metres; or height: as it stands
    on: branch,                       // the part it sits on (branch, post, wire, wall): its toes close round it; at: [x, y, z] picks the place along it. Without on, at is where it stands, swims or flies
    facing: 60,                       // 0 faces the viewer, 90 a plain side view with the head to the right, -90 to the left; 30 to 65 shows a bird best
    pose: 'perched',                  // perched standing one-leg walking wading sitting swimming pecking calling sleeping; in the air gliding flapping hovering diving landing
    upright: 44,                      // degrees the body is raised: 5 to 20 for most birds on the ground or on water, long-legged ones too; 45 a songbird on a twig, 75 an owl, 82 a penguin; bank: 25 leans one that flies into a turn
    body: { deep: 0.56, wide: 0.52, plump: 1 },
    neck: { length: 0.12, thick: 0.3, hold: 's' },   // hold: s up tucked forward down; hackles: 1 gives a cock's long pointed neck feathers
    head: { size: 0.4, wide: 0.86, deep: 0.86, look: 'viewer' },   // size: how long it is; wide, deep: against that; look: 'viewer' or [x, y, z], or give turn and nod in degrees; flat: 1 a broad flat face with both eyes in front, an owl's; brow: 1 stern
    bill: { length: 0.22, deep: 0.08, wide: 0.06, shape: 'straight', color: '#3a3432' },   // straight down up hooked flat (duck) spoon bent (flamingo); color: one, or a list from root to tip; lower: another colour; open: 1
    eyes: { color: '#241a14', size: 1 },             // ring: a colour round it
    legs: { length: 0.45, thick: 0.034, feet: 'perching', color: '#5a4a40', feathered: 0.4 },   // feet: perching webbed wading talons running; feathered: 0.4 to the heel, 0.95 to the toes
    tail: { length: 0.7, shape: 'round' },           // square round forked wedge fan streamers sickle (a cock's) train (long plumes; spread: 200 raises them in a wheel); spread: degrees; hold: degrees above level, if not in line with the back
    wings: { hold: 'folded', length: 1.9, tip: 'rounded' },   // folded half spread (spread by itself in the air); length: shoulder to tip when open; tip: pointed rounded fingered flipper; breadth; beat: 1 raised, 0 level, -1 down
    color: '#8a7660',                 // all over, and then by place:
    paint: { breast: '#d8742a', belly: '#f0ece2' },   // upperparts underparts head crown forehead face cheek throat chin nape eye-stripe eyebrow moustache lores disc disc-rim neck collar breast breast-band belly flanks vent back shoulders rump wings coverts greater-coverts wing-bar flight primaries speculum wing-tips underwing tail tail-tip tail-edges tail-coverts undertail thighs crest
    fluff: 0.4,                       // 0 sleek, 1 puffed up
  });
Only where the bird has them: crest: { shape: 'swept', length: 0.7, raise: 34, color } (swept plumes fan rays ears puff; its length in heads); comb: { height: 0.5, points: 5 }; wattle: { length: 0.5 }; bare: ['face'] (skin, no feathers); gloss: { on: ['head', 'back'], color: '#2a4ab0' } (shines, and turns to this colour seen from the side); pattern: { kind: 'bars', color: '#2a2018', size: 0.07, amount: 0.4, on: ['tail', 'flight'] } or a list (bars spots streaks scales speckles tips patches, eyes for a peacock's).
b is one assembly; b.places.head, ['bill-tip'], .back, .breast, ['tail-tip'], ['foot-left'] ... are [x, y, z].
Real ones, to start from: robin length 0.14, head 0.43, bill 0.2, tail 0.85, legs 0.5, wings 1.6. Crow 0.47, head 0.36, bill 0.3 deep 0.11, wings 2.4. Barn owl 0.34, upright 74, neck 0.02, head 0.52 wide 1.1 flat 1, bill 0.13 hooked, wings 2.6. Duck 0.58, neck 0.4, head 0.3, bill 0.23, legs 0.26, tail 0.3, wings 1.7. Swan 1.5, neck 1.05 thick 0.13, head 0.2, bill 0.19. Heron 0.94, neck 1.25 thick 0.12, head 0.22, bill 0.36, legs 1.1. Flamingo height 1.35, upright 14, neck 1.8 thick 0.11, head 0.24, bill 0.32 deep 0.15, legs 2.1, tail 0.2. Eagle 0.88, neck 0.24, head 0.3, bill 0.2 deep 0.14, talons, wings 2.7 fingered. Hummingbird 0.1, head 0.5, bill 0.8 deep 0.05. Cock height 0.6, upright 34, neck 0.5, head 0.24, bill 0.13, legs 0.7, tail 1.1. Parrot 0.85, bill 0.24 deep 0.24 hooked, tail 2 wedge.` },

  nature: { about: 'the land, near and far: ground and what grows on it, water, trees, plants, flowers, rocks, mountains', calls: ['land', 'trees', 'plants', 'rocks'], text: `NATURE: land, trees, plants and rocks make a place out to the horizon, by itself or round a subject. Take them from arm.sdk like the rest. They stand on the land, keep clear of the subject and of the view to it, and are fine near the eye and light far off. No name of a species is known: your numbers and colours make it. Leave out what does not matter; a few lines make a whole place. They need look.outdoor.
  const ground = land({
    relief: 'rolling',               // level rolling hills dunes valley gorge terraces cliff edge (you stand at the brink) slope; or { kind, height, size, side, from }: metres high, metres from rise to rise, on which side (behind left right both), how far off it begins
    cover: ['grass', 'stones'],      // one, or two in patches: grass meadow (with flowers) lawn heath moss leaves (fallen) needles earth mud sand snow gravel stones rock; or { kind: 'meadow', color: ['#667b38', '#8f944c'], height: 0.36, amount: 0.5, flowers: ['#fff', '#f2c832'], dry: 0 }   (amount: how much of the second one)
    rock: '#8b857b', bands: 0.25,    // steep places: colour or two, how strongly it lies in bands
    path: { wide: 1.5, kind: 'earth' },   // true, or along: [[x, z], ...]
    water: { kind: 'lake', side: 'behind', from: 9, wide: 90, waves: 0.1, clear: 0.5, color: '#1d4147' },   // lake pond river stream sea fall (a waterfall with its cliff, height: 13) flood (terraces under water) puddles; ice: true; from: metres from the middle to its edge
    far: { kind: 'mountains', height: 620, from: 1300, snow: 0.4, forest: 0.3 },   // mountains hills mesas cliffs islands; snow and forest: shares of the height
  });
  trees('wood', {                    // a tree if at is given, else a wood
    leaf: 'broad',                   // broad needle palm bare
    crown: 'round',                  // round oval spreading flat (umbrella) column cone weeping open
    height: [9, 13], width: 8, bare: 0.2, density: 0.6, droop: 0.1,   // bare: share of the height without branches
    trunk: 0.4, stems: 1, bark: 'furrowed', barkColor: '#7a6754',     // metres thick; furrowed smooth papery (white, peeling) plates ringed
    season: 'summer',                // spring summer autumn winter; or color: '#5f8430' or a list
    leafShape: 'oval', leafSize: 0.1, blossom: '#f6cfdc', snow: 0, moss: 0,   // oval round long lobed hand heart
    where: 'behind', from: 12, to: 90, amount: 0.6,
  });
  plants('reeds', {
    form: 'reed',                    // flower tuft (grass, corn, rice) reed (stalks with leaves) fern bush mushroom cactus rosette (agave) pads (on water) vine (on: part, climbs it)
    height: [1.5, 2.3], width: 0.7, stems: 13, density: 0.6, droop: 0.2, color: ['#76863f', '#98914f'],
    head: 'club', flower: '#5c3b22', headSize: 0.18, petals: 14,   // daisy cup bell spike (lavender) ball umbel plume ear (wheat) club none; flower is its colour; cactus: arms: 2, ribs: 13
    rows: 1.6,                       // metres between rows, for a field
    where: 'shore', to: 30, each: 0.5,
  });
  rocks('boulders', { shape: 'boulder', size: [0.3, 2], sharp: 0.4, tall: 0.7, layers: 0.3, color: '#8b857b', moss: 0.3, snow: 0, stack: 1, where: 'around', from: 3, to: 60 });   // boulder slab spire columns; sharp: 0 worn round, 1 broken; stack: 5 piles them up
WHERE, for the three: at: [x, z] (or a list) sets single ones, built finely; else where: around behind left right sides front near (at its feet) shore water path, as the viewer sees it, from and to metres from the middle, count, or amount 0 to 1 of the space, each: metres apart; along: [[x, z], ...] in a line.
ground.at(x, z) is the height of the land there. trees(...).perches and rocks(...).perches are [{ at: [x, y, z] }], places on boughs or on top. The subject stands at the middle, where it is level.
A picture of the land itself, with nothing in it as its subject: photo({ of: 'land', lens: 30 }) looks over it from eye height; side: degrees walks round the middle.
What makes a place: a cover with a second one in patches, something near (plants, stones), something in the middle distance (trees, rocks), something far, and light from the side (sun azimuth -60 or 60, elevation 20 to 40). Two or three calls of trees and plants, not one.
Real sizes: broad trees 8 to 20 high, birch-like oval 15 with bare 0.35 trunk 0.22, needle trees 12 to 30, palms 6 to 14, bushes 1 to 2.5, reeds 2, ferns 0.6, meadow grass 0.4, wheat 0.9 with each 0.2.` },

  vehicles: { about: 'whatever goes on wheels: cars, lorries, trams, trains, carts, bicycles', calls: ['vehicle'], text: `VEHICLES: vehicle(id, {...}) makes whatever goes on wheels, finished to its lamps, seats and tyres, as one assembly (body() makes animals, never this). Your measures and members make it a car, a lorry, a tractor, a bicycle or something new. Metres; but places ALONG it are shares, 0 its front and 1 its back, and the heights in its side line are shares of the whole height.
  const v = vehicle('saloon', {
    length: 4.3, width: 1.7, height: 1.45, clearance: 0.2, facing: 40,    // 0 has its front to the viewer; photo({ of: v, fill: 0.85, height: 12 })
    paint: 'cream', second: 'dark green', roof: 'white', trim: 'chrome',  // second: below the waist; words or '#8a1420'
    wheels: { diameter: 0.62, width: 0.17, rim: 'steel', tyre: 'road' }, // rim steel alloy wire wood solid rail; tyre road lugs smooth whitewall; spokes
    axles: [0.18, 0.78],                                                 // or [{ at: 0.13, diameter: 0.7, width: 0.16, track: 1.2, twin: true }, ...] when they differ
    body: { nose: 0.55, bonnet: 0.66, screen: [0.29, 0.4], roof: 1, rear: [0.7, 0.86], boot: 0.66, waist: 0.65, round: 0.5, soft: 0.5, wings: 0 },
    doors: 4, windows: { panes: 2, to: 1 }, lamps: { style: 'round', size: 0.17 }, grille: { shape: 'rect', style: 'bars' }, bumper: 'blade', interior: 'red leather', dirt: 0, wear: 0 });
SIDE LINE (member body), from front to back: heights of nose and bonnet; screen: where the windscreen starts and where it reaches the roof; rear: where the roof ends and where the rear window meets the boot; height of the boot. screen: [0.01, 0.04] is flat-fronted, rear: [0.98, 1] square-backed. round and soft 0 to 1, wings 0 to 1 swell over the wheels; open: true has no roof; from, to: the part of the length it covers; cabin: false is only an engine cover. doors: 4 or [{ at: 0.1, width: 1, style: 'folding', glass: true }]; lamps round square slit; grille rect oval arch shield with bars slats mesh; bumper blade bar moulded tube.
PATTERNS to change and combine (all other members as above):
  van { length: 4.7, width: 1.85, height: 2.15, body: { screen: [0.02, 0.12], rear: [0.98, 1], waist: 0.52, soft: 0.6 }, windows: { to: 0.36 } }
  lorry { length: 7, width: 2.4, height: 3.2, wheels: { diameter: 1 }, axles: [0.13, { at: 0.76, twin: true }], body: { to: 0.27, screen: [0.01, 0.05], roof: 0.8 }, box: { from: 0.3, style: 'planks' } }; instead of box (panels planks ribs slats canvas): bed: { from: 0.3, sides: 0.4 }, tank, or a bed with canopy: { from: 0.28, posts: 4 } and what lies on it, parts: [{ part: 'case', on: 'bed top', at: [0, 0], size: [0.42, 0.3, 0.6], row: 3, rows: 4, material: 'red plastic' }]
  bus { length: 10, width: 2.5, height: 3, body: { screen: [0, 0.02], rear: [0.98, 1], waist: 0.5 }, windows: { panes: 7 } }; a tram also has wheels: { rim: 'rail' }, rails: true
  tractor { length: 3.1, width: 1.8, height: 1.5, axles: [{ at: 0.13, diameter: 0.7, width: 0.16, track: 1.2 }, { at: 0.75, diameter: 1.35, width: 0.34, track: 1.4, tyre: 'lugs' }], body: { cabin: false, to: 0.58, width: 0.52, low: 0.92, nose: 0.86, bonnet: 0.93 }, engine: { at: [0.3, 0.72] }, exhaust: { height: 1.9 }, mudguards: { style: 'flat', axles: [2] }, seat: { at: [0.76, 1.28], style: 'pan' }, steering: { at: [0.63, 1.32] } }
  steam engine { length: 8.6, width: 2.5, height: 3.7, trim: 'brass', wheels: { rim: 'rail', diameter: 1.2 }, axles: [0.24, 0.42, 0.6], boiler: { from: 0.03, to: 0.66, diameter: 1.45, up: 2.05 }, body: { from: 0.66, to: 0.86, low: 1.3, doors: 0 }, deck: { height: 1.3, material: 'matt black' }, rods: true, rails: true }
  cart { wheels: { rim: 'wood', diameter: 1.1 }, axles: [0.7], bed: { from: 0.4, low: 1, sides: 0.4 } }
  bicycle { length: 1.7, height: 1, frame: 'diamond', fork: true, bars: 'drop', saddle: 'racing', cranks: true }; or frame step, bars flat or swept, saddle sprung; basket: 'front', mudguards: true
  motorcycle { length: 2.1, height: 1.1, wheels: { diameter: 0.64, width: 0.1, rim: 'wire' }, frame: 'cradle', engine: 'single', petrol: true, fork: true, bars: 'swept', saddle: 'long', mudguards: true, exhaust: true }
  scooter { length: 1.75, height: 1.05, wheels: { diameter: 0.43, width: 0.09 }, shield: true, fork: 'link', bars: 'swept', saddle: 'long', mudguards: { axles: [1] }, body: { from: 0.47, cabin: false, width: 0.44, low: 0.2, nose: 0.6, bonnet: 0.55, round: 1, soft: 1 } }
parts: [...] fits any part of thing() to it, on: 'body top', 'body right' or 'box left'. v.moves['wheel-1-left'].rotateX(a) rolls a wheel.` },

  boats: { about: 'whatever floats', calls: ['boat'], text: `BOATS: boat(id, {...}) makes whatever floats, as one assembly. Metres; places along it are shares, 0 its bow and 1 its stern.
  const b = boat('yawl', {
    length: 7.5, beam: 2.4, draft: 0.8, sheer: [1.1, 0.7, 0.85],   // draft: how deep it lies; sheer: its rail above the water at bow, middle and stern
    bow: 'raked', stern: 'transom', section: 'round',              // bow raked plumb spoon clipper flat; stern transom double counter round; section round vee flat
    hull: 'white paint', below: 'dark red', stripe: 'white', rail: 'varnished teak', planks: true, wear: 0.2,   // below: under water; planks: false for steel
    deck: 'teak', cabin: { from: 0.42, to: 0.62, height: 0.6, width: 1.5, material: 'white paint', windows: 'portholes' },   // or windows: 3
    mast: { at: 0.36, height: 8 }, sails: { style: 'gaff', material: 'tan canvas' }, jib: true, name: 'ANNA' });
OPEN boats: open: true instead of deck, with seats: 3 and oars: true. WORKING boats: cabin may be a list, and one inside another stands on top of it: [{ from: 0.3, to: 0.64, height: 2.2, material: 'varnished teak' }, { from: 0.31, to: 0.45, height: 2.2 }]; funnel: { at: 0.55, height: 3, band: 'red paint' }; fenders: 'tyres'; mast: [{ at: 0.4, height: 7 }, { at: 0.82, height: 4 }] without sails. sails gaff bermuda lug lateen square furled. parts: [...] fits the parts of thing() to it, on: 'deck top' or 'cabin top'.
It floats at its depth where there is water: look.outdoor({ time: 'morning', ground: { kind: 'water' } }) first; without water it stands on chocks. facing: 0 has the bow towards the viewer, 50 shows it best; photo({ of: b, fill: 0.8, height: 8 }).
Real sizes: rowing boat 3.9 x 1.45, sheer [0.7, 0.45, 0.6]; dinghy 4.5 x 1.7, mast 6; fishing boat 12 x 4, draft 1.5, sheer [2.4, 1, 1.4], house 2.3 high; tug 18 x 5.4, draft 1.9, sheer [2.9, 1.3, 1.7], bow plumb, stern counter; longship 18 x 3.8, double, section vee; barge 20 x 4.5, bow flat, section flat.` },

  things: { about: 'made objects: tools, machines, instruments, lamps, pots, toys', calls: ['thing'], text: `THINGS: thing(id, { parts: [...] }) makes any made object, from a teapot to a typewriter, as one assembly. You say what it is put together from and where each part goes; every part comes finished (rounded edges, screws, wear, glass, printed scales). It knows no object: your parts and numbers make it one. MAIN PARTS come first; FITTINGS sit on them, turned to their surface. All sizes are metres; everything is written inside parts.
  const t = thing('radio', {
    at: [0, 0, 0], facing: 20, metal: 'brass', material: 'walnut', wear: 0.3,   // metal: what its small metal parts are of; wear 0 new to 1 old
    parts: [
      { part: 'case', id: 'box', size: [0.3, 0.2, 0.12], edge: 0.1 },            // stands on the ground at the middle unless it has at: [x, y, z]
      { part: 'dial', on: 'box front', at: [0.5, 0.3], size: 0.09, from: 55, to: 160, value: 90 },
      { part: 'knob', on: 'box front', at: [0.5, -0.6], size: 0.024, row: 3 },
    ] });
PLACE: on: '<its id> <face>'; faces front back left right top bottom, end and start of a tube or cast. at: [across, up] from -1 to 1 as you look at that face, [0, 0] is its middle and [1, 1] its upper right corner. size: how wide it is, or [w, h]. Copies: row: 5, rows: 3, gap; around: 8 (round a round body, or in a ring: 0.8 on a face); mirror: true (also at -across); at: 'corners'. turn: degrees round a body; roll: degrees on the face; tilt.
MAIN PARTS: vessel (anything turned and round: bottle, cup, pot, barrel, tube, wheel hub) { width, height, profile: [[radius 0..1, up 0..1], ...] from foot to lip, solid: true or hollow with wall, sides: 6, flutes: 12, fill: { color, level } }; case { size: [w, h, d] or width, height, depth, edge 0..0.5, corner 0..0.5, shape: 'box' | 'slope' (front leans back; slope: [front height, depth of top]) | 'arch' | 'oval' | 'taper' | 'soft' (a bag, a cushion), layers: [{ to: 0.2, material }, ...] from below, seam: 0.5, plinth, cornice, feet, screws, open }; cast (an arm, a handset, a stand, a curved body) { path: [[x, y, z], ...], thick: [[w, h] at each], square 0..1 }; tube (pipe, rail, wire, frame) { path, thick, bend, section: 'round' | 'flat' | 'square' }; ball { width }. A main part may also stand on another: on: 'box top', with its own width and height.
FITTINGS: knob { style: fluted knurled plain pointer ball pull crown, numbers }, button { text, lit }, switch { style: toggle rocker slide lever }, keys { letters: ['QWERTYUIOP', 'ASDFGHJKL'], style: round square piano }, dial { style: gauge clock compass finger scale, from, to, value, numbers, text, time: '10:09', paper, ink }, screen { text }, lens { tall, rings, text }, lamp { lit, pod }, bulb { lit }, window, grille { style: bars slats mesh holes cloth rays louvres, shape: rect round arch slot }, drawer, handle { style: bail bar strap ear ring cup loop, tall }, hinge, latch, wheel { spokes, tall }, crank { angle }, gear { teeth }, spring, screw { style: slot cross hex rivet }, foot, leg { long, style: taper turned hairpin cabriole }, plate { text }, label { text, sub }, text { text }, ornament, ring { style: bead band groove flange knurled } round a round body, pad { style: ring round square }, cord { from: 'box back', to: [x, y, z], thick, coil: turns }, chain, strap { path or on a face, wide, buckle, holes }, stitch, guard, spout, lid { style: dome flat screw cork stopper, knob }, tap, antenna { long }, horn { long, petals, bend }, roller { paper }, spool, disc { grooves }, needle { long }, flame.
MATERIALS are words: a kind, with a colour and an age before it: 'worn brass', 'black enamel', 'dark walnut', 'red leather', 'green glass', 'frosted glass'. Kinds: steel chrome nickel silver gold brass copper bronze aluminium pewter iron rust, enamel paint lacquer matt crinkle hammered, bakelite plastic ivory rubber, porcelain stoneware terracotta marble, oak walnut mahogany pine beech ebony rosewood teak, leather leatherette suede cloth canvas velvet felt braid rope, cork paper glass. Any part takes material, color, wear.
LIGHT for one thing by itself: look.studio({ background: '#d8d7d3' }), light: 'soft' | 'hard' | 'low', with its own ground and soft shadow. t.places has where each part is; t.moves.<id> is a group that turns about its own axle (wheel, crank, hands, disc).` },

};

export const SHAPES = `SHAPES of your own, when no call above describes the thing: part(id, shape, material, { at: [x, y, z], yaw: degrees }) puts one in the scene; assembly(id, [parts]) makes several one object. Shapes, centred on themselves: geo.box(w, h, d, { radius }), geo.cylinder(r, h), geo.frustum(rTop, rBottom, h), geo.cone(r, h), geo.sphere(r), geo.capsule(r, h), geo.torus(R, r), geo.lathe([[radius, y], ...]) turned about its axis, geo.extrude([[x, y], ...], depth), geo.tube([[x, y, z], ...], r), geo.subtract(a, b), geo.union(a, b), geo.merge(a, b, ...). They have three.js's rotateX, rotateY, rotateZ, translate, scale (radians); part() itself turns only about the vertical.
Soft things: geo.form([{ path: [[x, y, z], ...], r: [radius at each] }, { at: [x, y, z], size: [half x, half y, half z], turn: [degrees] }, ...], { color, cell }) melts masses into one skin; mirror: true repeats one at -x, cut: true carves it out. geo.strands([{ path, r: [...], color }]) is wire, rope, hair, grass.
MATERIALS: mat.surface(kind, { color, scale, relief }) with kinds roof-tiles shingles thatch plaster brick blocks stone-wall concrete planks bark paving cobbles gravel sand earth grass rock foliage water metal skin leather cloth hair; mat.pbr({ color, roughness, metalness, clearcoat, emissive, emissiveIntensity, opacity, transmission }); mat.preset('oak' | 'walnut' | 'brass' | 'steel' | 'glass' | 'ceramic' | 'rubber' | 'fabric' ...).
LIGHT, one of: look.outdoor({ time: 'day' | 'morning' | 'golden' | 'overcast' | 'dusk' | 'night', sun: { azimuth: -40, elevation: 35 }, clouds: 0.3, haze: 0.3, ground: { kind: 'grass', color: 0x7c8a55 } }) for a scene outside (sun azimuth: 0 behind the viewer, -40 from the left, 180 facing the viewer); look.preset('studio-soft') for a product or a portrait, with arm.scene.background = new THREE.Color(0xd8d8d6) for a plain backdrop.
CAMERA: photo({ of: thing, fill: 0.65, lens: 60, side: 0, height: 'eye' }): the viewer stands at +Z and looks along -Z. of: what a call returned, its id, or a list; fill: how much of the picture it spans, 0.3 to 0.9; side: degrees the viewer walks round to the right (30 sees it more from the right); height: 'eye' (level with it), 'low', 'high', 'above', or degrees. Turn the thing itself with facing to show the side you want. For a wide place rather than a thing, your own: const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 2000); cam.position.set(...); cam.lookAt(...); arm.camera('hero', cam).`;

/** Read as well when the scene is to move. */
export const MOVES_TOO = `MOVEMENT: the scene is to move. Everything that moves is a function of time, so any moment can be looked at.
  body(id, { ..., move: 'idle' }) breathes, looks about and swishes its tail, in any pose; 'walk', 'trot', 'gallop' go on the spot (for a view that goes along); { kind: 'trot', circle: 4 } goes round a circle of that radius about where it stands; { kind: 'walk', along: [[x, z], [x, z], ...], speed: 1.4 } goes over the ground through those points, and round for ever if it ends where it began. photo() goes along with what travels far and keeps a short way whole in the picture.
  Anything else: arm.sdk.animate('name', t => { thing.rotation.y = t * 0.8; thing.position.y = 1 + 0.1 * Math.sin(t * 2); }, { duration: 8, loop: 'repeat', objects: [thing] }) with t in seconds; let a loop end as it began (whole turns, whole waves). part() and assembly() return three.js objects with position and rotation.`;
/** The frame, the pages of these names (all of them when none are given) and the shapes. */
export const book = (names: string[] = Object.keys(PAGES)): string => [FRAME, ...Object.keys(PAGES).filter(n => names.includes(n)).map(n => PAGES[n].text), SHAPES].join('\n\n');
/** The pages whose calls a program makes. */
export const pagesOf = (program: string): string[] => Object.keys(PAGES).filter(n => PAGES[n].calls.some(c => new RegExp(`\\b${c}\\s*\\(`).test(program)));
