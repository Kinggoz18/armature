// The describing calls, as a model reads them: one page for the frame of a program, one for each family of things, one for light and camera.
// A build reads the frame, the light and the pages of what its scene needs, which it names first (described.ts). The page on shapes of its own is
// only given when it is asked for: as long as every model had it, small ones built a stool from a cylinder and a counter from a box beside calls that make both.
export const FRAME = `ARMATURE: you write one ES module that describes a scene; the harness builds it, frames it, lights it, measures it and shows it to you.
  export default async function (arm) {
    const { CALLS } = arm.sdk;
    ...
    photo({ of: subject, fill: 0.65, touches: ['cook right hand > ladle', 'ladle > soup-pot inside'], shows: ['shelf behind cook'] });
    await solve();
  }
Metres, the ground at y = 0. The viewer stands at +z and looks towards -z: +x is right, +z is nearer, -z is farther away. The back wall, the far end of a street, the wood behind the subject have a negative z; the subject is at 0, and nothing stands between it and the viewer. A thing faces +z, the viewer; facing: degrees turns it to its left. No canvas, renderer, loop or loader: the harness has them.
Describe, do not model. Everything in the scene is made by one of the calls below, and a few numbers and words become finished detail there. Give the numbers thought: they are what makes it this thing and no other. Every tool, machine, sign, pot, toy, food or small object that no other call makes is a thing(), as its page says. People, animals, plants, land, rooms, furniture, buildings and vehicles have calls of their own.
What stands on something else is made after it and says on: 'its name' and at: [right, nearer] from the middle of its top; its height is found. Hands and paws hold what they are given. What is really in the air has air: true.
touches: what touches what. The happening of a picture is made of these, and the kit makes each one so: it brings the hand, the tool and whoever holds it there, so give no numbers for them. 'ID PLACE > ID PLACE', by the names in your calls, the one that comes to the other first, the most telling first, at most 8. A shirt is ironed: 'maid right hand > iron handle', 'iron > shirt', 'maid left hand > shirt'. A shepherd rests by a rock: 'shepherd seat > ground', 'shepherd back > rock'. A baby is given its spoon: 'father right hand > spoon', 'spoon tip > baby mouth'. PLACE, of people: right hand, left hand, both hands, mouth, ear, hair, shoulder, back, lap, knees, right foot, seat; of animals: mouth, nose, forepaws, feet, back, belly; of things: top, inside, front, handle, tip, rim, the id of a part, or nothing. The ground, the water and the wall are there by name. 'dog > cat near': close by and turned to it; 'boy eyes > bird': he looks at it. Every verb of the request is one or two of these: go through it word by word.
shows: where things are besides, in short sentences by the same names: 'barn behind cart', 'lamp over table', 'cat beside stove' (on, in, beside, against, in front of, behind, under, over).
Colours are what things are by daylight; the hour and the light change them. Say '#rrggbb'.`;

export interface Page { /** What it is for, in a line. */ about: string; /** The calls of the kit it explains. */ calls: string[]; text: string }
export const PAGES: Record<string, Page> = {
  animals: { about: 'animals and invented creatures on legs', calls: ['body'], text: `BODIES: body(id, spec) makes any animal or invented creature on legs. What you say makes it one. Leave out what is as on most. What has jointed legs and a shell (crab, lobster, spider): insect().
  const b = body('beast', {
    real: { body: 1.2, height: 0.75, tail: 0.4, weight: 38, ear: 0.11, hair: 0.04 },   // FIRST every size, in metres, as a book gives it: body from the nose to the root of the tail, height at the shoulder, weight in kg; and what else shows: head neck ear tuft horn hair foot tailThick mane beard dewlap tusk trunk (a nose that hangs) span (wings).
    on: log,   // a branch(), rock, table made before; 'water', deep: 0.5 (so far up it); at: [x, y, z]
    facing: 55,   // 0 faces the viewer, 90 a side view, head to the right; 40 to 65 is best
    pose: 'stand',   // stand walk trot gallop leap sit crouch (stalking) rear graze (drinks) lie kneel side (asleep) back bow (to play, to stretch) sit-up (on its haunches) swim hang (on: a branch; 'hang by its feet') climb (on: a tree, a wall; 'climb head down'); with these or alone: howl roar yawn call asleep curled ball (rolled up; 'rolling up' half) ('sit yawn')
    hold: nut,   // or a list; in the paws of one that sits up or lies, else in its mouth
    torso: { waist: 0.8, hump: 0, pitch: 0 },   // waist 0.6 a greyhound's; hump: 0.4 over the shoulders, { high: 0.7, at: 'middle', count: 2 } a camel's; pitch: 58 on two legs
    head: { muzzle: 0.5, snout: 0.6, stop: 0.4, look: 'viewer' },   // muzzle: its share of the head: 0.28 a cat, 0.42 a lion, 0.5 a dog, 0.6 a cow; snout: how thick its end is: 0.45 pointed, 0.75 blunt, 1.1 broad; stop: the step from forehead to muzzle; jaw, brow: 1.4 heavy; look: 'viewer' 'up' 'down' or [x, y, z]
    mouth: 'closed',   // open (panting) wide (teeth)
    ears: { shape: 'pointed', out: 20 },   // pointed round leaf (deer, cow) long hanging fan (an elephant's), or 'none'; out: degrees from upright, 85 to the side
    eyes: { color: '#8a5a1c', pupil: 'round', side: 38 },   // pupil: round slit bar all; side: 25 ahead like a hunter, 70 sideways like prey; closed: true
    legs: { feet: 'paws' },   // paws claws hooves (one toe) cloven (two) pads (an elephant's); sprawl: 0.7 a lizard's; fore: 0.3 small arms (on two legs)
    tail: { shape: 'brush', hold: 'down' },   // thin brush tuft hair stub thick paddle (a beaver's), or 'none'; hold: down level up curled round coil
    coat: 'fur',   // fur hair (short, a cow's) wool bare wrinkled (an elephant's) scales
    color: '#9a7b52',
    paint: { belly: '#e8dcc6', back: '#5a4630' },   // by place: back sides belly chest throat neck nape rump shoulders thighs legs socks feet tail tail-tip tail-under face crown forehead bridge muzzle nose chin cheeks eyes mask eye-line tears brows blaze ears ear-tips ear-insides hooves claws
    pattern: { kind: 'spots', color: '#221a12', scale: 0.08, amount: 0.4 },   // stripes spots rosettes patches net mottle bands, or a list; scale: from one to the next, in heights; on: ['back'] only there; { kind: 'bands', on: 'tail' } rings a tail
  });
Only where it has them: horns: { curve: 'out, then up', color } (up out back forward down round (a ram's) twisted branched (antlers) broad (a moose's); or on: 'nose'); tusks: { color }; mane: { kind: 'ruff', color } (hanging upright ruff (a lion's) fringe (over the eyes)); beard: { color }; dewlap: { kind: 'fold' } (skin hanging at the throat; fold bell (a moose's) fan); udder: true; whiskers: true; nose: 'disc' (a pig's), 'skin', or { hold: 'up' } for one that hangs; armour: { kind: 'scutes', size: 0.1, color, rows: 5 } (scutes plates spines quills shell bands (tiles in bands that slide)); wings: { hold: 'raised', color } (of skin; spread raised folded wrapped: round one that hangs).
Flippers (seals, turtles): legs: { feet: 'flippers', hind: 'back' } (under: a sea lion's; out: a turtle's; none, with tail: { shape: 'paddle' } or 'fluke'); real: body, weight, flipper, tusk, no height; pose: lie prop swim; tusks: { hold: 'down' }.
No legs (snakes, worms): legs: 'none', real: { length, weight }, pose: crawl coiled raised strike hang loops; hood: true; tail: { shape: 'rattle' }; pattern: also diamonds zigzag; a worm's head: 'none'.
Scaled ones (lizards, dinosaurs): coat: 'scales'; crest: 'casque' (tube sail); eyes: { turret: true }. On any: tongue: 'out', 'up' (over its nose) or { to: fly }; glow: '#8cf'. frill: {} a shield of bone, { spread: 1 } skin round the neck, opened.
Soft ones (octopus, squid, jellyfish): arms: { count: 8 }, no legs: see fish. What stands upright with arms and hands, and what has only a shape and a face: see characters.
Frogs, toads: legs: { hind: 'folded', feet: 'webbed' } (discs: one that climbs), coat: 'bare', throat: 'blown'.
Snails: torso: { shape: 'foot' }, shell: { kind: 'spiral', color } (none: a slug), real: { length, shell }; a shell alone: torso: 'none', kind: spiral tower flat fan (a scallop's) clam cone.
b.places.back .head .nose .mouth .neck .chest .rump ['fore-foot-left'] are [x, y, z]. made: 'bronze' is a statue, 'plush' a toy.` },

  characters: { about: 'monsters, robots, ghosts and creatures that stand and act like people; a face, arms and legs on anything (a teapot, a star, a book)', calls: [], text: `CHARACTERS: creatures that stand and act like people, a ghost, a star, and anything at all with a face. A real person is human().
UPRIGHT, with arms and hands: body(id, spec) with arms (arms: true is enough), its height to the top of its head, and no length:
  const t = body('creature', {
    real: { height: 1.7, weight: 110 },   // the weight makes it slim or heavy: at this height 55 is thin, 75 usual, 110 stout, 170 a heap
    pose: 'stand',   // stand walk run crouch kneel leap sit (on: a stool made before, or on the ground)
    arms: { right: 'wave', left: { to: 'hip' } },   // down forward up out across wave menace; to: hip chest belly chin mouth eyes head knee behind, or a thing, or [x, y, z]; { reach: 'forward', bend: 60 }
    hold: { right: mug },   // something made before it; what is large it takes in both hands
    head: { muzzle: 0.3, snout: 0.9, look: 'viewer' }, eyes: { count: 2, color: '#c8a040' },   // one, three, as many as it has
    legs: { feet: 'claws' }, coat: 'bare', color: '#6b7a4a' });   // feet: none said: bare ones; claws, cloven, paws. ears, horns, tusks, beard, mane, tail, paint, pattern, wings, glow: as for any body()
A SHAPE WITH A FACE: body(id, { torso: { shape: 'egg' }, real: { height: 0.5 }, color: '#e8c050', face: 'smile' })
shape: ball egg pear drop (its point up) taper (its point down) box can star heart cloud sheet (a cloth over somebody); wide, deep: shares of its height; leaves: '#3f8f2e' on top; paint: { belly, back, top, tip }; clear: 0.4 lets light through; glow: true.
A FACE ON ANYTHING: the same members in thing(id, { parts: [...], face: 'grin', arms, legs, cape }): the shape is your own, a pot, a book, a robot. Its front is the side that facing turns to the viewer.
MADE OF SOMETHING, a man of snow, of straw, of wood, a doll, a puppet, a golem: body('snowman', { real: { height: 1.6 }, pose: 'run', face: 'grin', buttons: 3, hat: 'top-hat', scarf: '#c23a34' })
Its name says what it is of, and so how it is put together: what is cut from a sheet flat, snow in balls, straw or cloth stuffed, wood jointed (strings: true), stone in blocks, clay round. It has arms and legs; arms as above. wear: ['shirt', { kind: 'trousers', color: '#3d4a66' }, 'straw-hat'] (dress shoes gloves belt bow-tie beanie); icing: 'white' on dough.
face: a word: calm smile grin laughing sad angry grumpy stern determined scared surprised worried sleepy asleep shy proud thoughtful; or { expression: 'smile', eyes: { count, size, color } or 'dots', mouth: 'laugh' (smile flat frown round wavy teeth), brows: 'none', cheeks: '#f08080', nose: 'long', look: 'left', at: [0, 0.3], size: 1 } (at: from the middle, -1 to 1).
arms: true, or told as above, with hands: 'white gloves', color, length; legs: true, or { length, color, shoes: 'red' }: it is lifted onto them. pose: 'walk' run jump. hold: { right: spoon }. cape: 'red'.
b.places.mouth .eyes ['right-hand'] ['left-foot'] and .top or ['head-top'] are [x, y, z].` },

  people: { about: 'people, dressed, in any pose: standing, sitting, at work, or a head and shoulders', calls: ['human'], text: `PEOPLE: human(id, spec) makes any person, dressed, in any pose or work. What is left out is usual. Metres, kilograms, degrees, hair in centimetres. right and left are the person's own.
CALLED WHAT THEY ARE ('ski-racer', 'violinist', 'mermaid') they have what goes with it: clothes, tools, pose.
AT WORK: what somebody does goes in doing, not in arms. Make what it is done to first:
  human('gardener', { doing: { what: 'dig', with: 'spade', at: [0.6, 0, 0.8] } })
  human('clerk', { on: 'chair', doing: { what: 'type', at: typewriter } })   // the chair is drawn up to it
what: push sweep dig chop hammer cut stir toss pour write paint sew knead wipe carry reach point feed play type drink kick, or any other word; with: what is in the hands: a thing you made, [violin, bow], or a word: spoon brush pencil knife cup cloth broom spade rake hose; at: the thing, the person or the point [x, y, z] it is done to. Hands, place and gaze are found from the shapes: give no facing, arms, spine, legs, look or hold with it.
By themselves: doing: 'waves', 'claps', 'sleeping'; pose: 'skis', 'dives', 'leaps', 'handstand'.
WITH SOMEBODY made before: doing: { what: 'dances with', with: 'father' }, or hugs, shakes hands with, whispers to, carries, holds the hand of; tell only the second. { what: 'combs the hair', at: 'child' }.
ON SOMETHING made before: on: 'bench' (a chair, a step, a bed) and they sit on it; on: 'bike' (a scooter, an animal) and they ride it. On the ground: pose: 'cross-legged', 'lying', 'face down', 'one knee'. against: 'rock' has it at their back, pose: 'sit' or standing.
TO MOVE: move: 'walk', or run wave nod shake look talk clap dance spin idle; true with doing. { kind: 'walk', along: [[x, z], [x, z]] } goes over the ground. Leave out pose, arms and legs.
WHO:
  const m = human('neighbour', {
    at: [0, 0, 0], facing: 20,   // 0 looks at the viewer, 90 to the right
    sex: 'female', age: 34, height: 1.68, weight: 61,   // build: 'athletic' (slim stocky frail pregnant)
    skin: 'light',   // pale fair light medium olive tan brown dark deep, or a colour
    heritage: 'asian',   // or african, european, a people ('Korean'), or shares { asian: 0.5, european: 0.5 }; every name has a face of its own
    hair: { length: 'shoulder', color: 'dark brown', parting: 'left', wave: 0.3 },   // bald cropped short bob long, or cm; curl: 0.9 is tight; tied: bun ponytail plaits; fringe: true; grey: 0 to 1
    beard: 'full',   // stubble goatee moustache, { length: 'very long' }
    wear: [
      { kind: 'shirt', color: 'light blue', pattern: { kind: 'stripes', color: '#334' }, sleeves: 'rolled' },
      { kind: 'trousers', color: '#2a2c33' }, 'shoes' ],
    pose: 'stand',   // walk run sit kneel crouch lean; arms and legs only to change it
    arms: { right: { reach: 'forward', bend: 80 }, left: { to: 'hip' } },   // to: pocket knee chest elbow (folded) chin head, or [x, y, z]; reach: down forward out up; hand: fist flat point
    spine: { bend: 10, twist: 0 }, head: { turn: 0, nod: 0, tilt: 0 },   // + is forward, to the person's left, down
    look: 'viewer',
    hold: { right: 'umbrella' },   // only held; a thing you made, or a word: basket bucket handbag newspaper open-book tray bouquet (both: for a tray); { part: cup, to: 'mouth' }
    expression: 'calm',   // smile laughing angry sad surprised thoughtful; mouth: 'open'; eyes: 'closed'
    face: { jaw: 1, chin: 1, lips: 1, nose: { length: 1, width: 1 }, eyes: { color: 'brown' } },   // 1 is usual
  });
HURT: sling: 'left', plaster: 'right leg', patch: 'left' (over an eye). OF TALES: wings: 'butterfly' (dragonfly feathers bat, { kind, color, span, open }); horns: 'ram' (goat bull antlers feelers halo); tail: 'fish', for legs; ears: 'pointed'; fangs: true; eyes: { count: 3 }.
TO WEAR: shirt blouse t-shirt jumper hoodie waistcoat jacket suit coat cloak lab-coat scrubs uniform armour dress gown robe sari kimono overalls spacesuit apron; trousers jeans shorts skirt kilt; shoes boots trainers sandals heels; hat cap hard-hat helmet crown wizard-hat headscarf; glasses belt tie scarf shawl gloves backpack; others by name.
Any may have color, material (wool denim silk leather), pattern (stripes check tartan dots flowers), fit (tight loose), length (waist hip thigh knee calf floor), sleeves (none short rolled long wide), collar (crew v shirt stand lapels hood), open (0 to 1), buttons.
m.places.eyes, .chest, .lap, ['head-top'], ['finger-right'], ['tool-tip'] ... are [x, y, z]. made: 'white marble', stand: 'plinth' is a statue.
A PORTRAIT: photo({ of: m, crop: 'bust' }) head and shoulders, 'half' to the hips.
At most three people in a scene.` },

  birds: { about: 'birds', calls: ['bird'], text: `BIRDS: bird(id, spec), not body(). It knows no species: your facts and colours make it one. Leave out what is as on most.
  const b = bird('bird', {
    real: { length: 0.47, span: 0.95, weight: 0.5, tail: 0.18 },   // FIRST every size, in metres, as a reference book gives it: length from the tip of the bill to the end of the tail, span from wing tip to wing tip, weight in kg; and what else shows: bill billDeep leg neck head crest comb wattle; a long-legged or upright one its height. Body, neck, head, legs and wings follow: say no other sizes
    on: branch,                       // what it sits or lands on (a branch(), post, wire, wall, rock), made before it; at: [x, y, z] picks the place on it. Without on, at is where it stands, swims or flies
    hold: fish,                       // only if it has something in its bill, made before it, or a list
    facing: 60,                       // 0 faces the viewer, 90 a side view, head to the right, -90 to the left; 30 to 65 is best
    pose: 'perched',                  // perched standing one-leg walking running chasing (wings up, at somebody) wading sitting swimming pecking calling (singing) sleeping clinging hammering (these two on: a trunk, a wall); in the air: gliding flapping hovering diving landing
    upright: 44,                      // degrees the body is raised: 5 to 20 on the ground or on water, 45 on a twig, 62 a puffin, 75 an owl, 82 a penguin; bank: 25 leans a flying one
    neck: { hold: 's' },              // s up tucked forward down; hackles: 1 gives a cock's long neck feathers
    head: { look: 'viewer' },         // or [x, y, z], or turn and nod in degrees; flat: 1 a broad flat face with both eyes in front, an owl's; brow: 1 stern
    bill: { shape: 'straight', color: '#3a3432' },   // straight down up hooked flat (duck) spoon bent (flamingo); pouch: 0.3; color: one, or a list from root to tip; lower: another colour.
    eyes: { color: '#241a14' },       // ring: a colour round it
    legs: { feet: 'perching', color: '#5a4a40', feathered: 0.4 },   // feet: perching webbed wading talons running; feathered: 0.4 to the heel, 0.95 to the toes
    tail: { shape: 'round' },         // square round forked wedge fan streamers sickle (a cock's) train (long plumes); hold: degrees above level; spread: 15 closed; a fan of 150, a train of 200 degrees stands up behind it as a wheel
    wings: { hold: 'folded', tip: 'rounded' },   // folded arched (over the back, a proud swan's) half spread; tip: pointed rounded fingered (an eagle's) flipper; beat: 1 raised, 0 level, -1 down
    color: '#8a7660',                 // all over, and then by place:
    paint: { breast: '#d8742a', belly: '#f0ece2' },   // upperparts underparts head crown forehead face cheek throat chin nape eye-stripe eyebrow moustache lores disc disc-rim neck collar breast breast-band belly flanks vent back shoulders rump wings coverts greater-coverts wing-bar flight primaries speculum wing-tips underwing tail tail-tip tail-edges tail-coverts undertail thighs crest
    fluff: 0.4,                       // 1 puffed up; body: { plump: 1.2 } fat
  });
Only where it has them: crest: { shape: 'swept', raise: 34, color } (swept plumes fan rays ears (an owl's) puff); comb: { points: 5 }; wattle: {}; bare: ['face'] (skin, no feathers); gloss: { on: ['head', 'back'], color: '#2a4ab0' } (shines in this colour from the side); pattern: { kind: 'bars', color: '#2a2018', size: 0.07, amount: 0.4, on: ['tail', 'flight'] } or a list (bars spots streaks scales speckles tips patches, eyes with ring, pupil for a peacock's). flock: 40, or { count, spread }: as many, flying or standing about.
On a branch('bough', { thick: 0.04, season: 'autumn' }) with look.outdoor({ time: 'golden' }) and no land(), leaves of that hour and season are behind it, out of focus. Else:
  look.outdoor({ time: 'morning' }); land({ relief: 'level', cover: ['grass', 'meadow'] }); trees('wood', { leaf: 'broad', where: 'behind', from: 14, to: 60 });
Wading or swimming it finds the depth of land({ water: { kind: 'pond', side: 'middle' } }).
b.places.head, ['bill-tip'], .back, .breast, ['tail-tip'], ['foot-left'] are [x, y, z].
What makes which: owl: flat 1, hooked, talons, feathered 0.9. Eagle, hawk: hooked, talons, fingered. Duck, goose, swan: webbed, bill flat, tip pointed. Heron, stork, crane: wading. Flamingo: webbed, bent. Penguin: webbed, flipper. Cock: upright 30, running, sickle, comb, wattle, hackles 1. Parrot: upright 50, hooked, wedge.` },

  fish: { about: 'fish, sharks, whales and all that swims, and light under water', calls: ['fish'], text: `FISH, and all that swims: fish(id, spec), not body(). Your facts and colours make it a shark, an eel, a ray, a whale or a seahorse. (Seals and turtles: body() with flippers.)
  const f = fish('fish', {
    real: { length: 0.6, weight: 3.5 },   // FIRST its sizes in metres, as a book gives them: nose to end of the tail, weight in kg; depth (back to belly) of a deep one, span of a ray, bill of a dolphin. Places and measures below are shares of its BODY, 0 the nose, 1 the root of the tail fin
    at: [0, 1, 0], facing: 70,        // at: its middle; 90 a side view, nose to the right; 55 to 80 is best; pitch: degrees nose up; roll
    pose: 'swimming',                 // swimming turning still leaping upright (a seahorse) lying (on: a part)
    bend: 0.3,                        // how strongly it bends as it swims, -1 to 1
    body: { full: 0.36, root: 0.1 },  // full: where it is deepest; root: depth where the tail begins; belly: 1 a paunch; hump: 1 a high back; spikes: 0.06; rings: 34 bony rings; taper: 1 a thin hind part
    head: { length: 0.25, snout: 0.4 },              // snout: 0 pointed, 1 blunt
    mouth: { at: 'front', size: 0.3, open: 0 },      // front up under (a shark's); size: against the head; open, teeth: 0 to 1
    whiskers: 4,                                     // a carp's; or { count: 6, length: 0.2 }
    eyes: { size: 1, color: '#c8a850' },             // high: 1 on top
    gills: 'cover',                                  // cover slits (sharks) none (whales)
    scales: { size: 0.03, shine: 0.55 },             // or 'none'
    fins: {                                          // at: where its root begins; length: of the root; height: how far it stands out; any of them 'none'
      dorsal: { at: 0.34, length: 0.34, height: 0.12, shape: 'rounded' },   // rounded pointed spiny sail ribbon (low and long, an eel's) veil (flowing) blade (a shark's)
      anal: { at: 0.66, length: 0.17, height: 0.1 }, pectoral: { height: 0.17 }, pelvic: { height: 0.12 },   // pectoral shape 'wing', length 0.8, height 0.8 is a ray's; dorsal2: a second one behind
    },
    tail: { shape: 'forked', length: 0.22, height: 0.34 },   // forked crescent rounded square pointed veil fluke (level, a whale's) whip none; upper: 1.3 a longer upper half
    color: '#8c9aa0',                 // all over, and then by place:
    paint: { back: '#4a5a66', belly: '#eceae2' },    // back sides belly head face forehead snout cheek gill-cover throat chin lips eye-band back-line side-line belly-line tail-root front-half hind-half fins fin-tips dorsal anal pectoral pelvic tail tail-tips
    pattern: { kind: 'spots', color: '#2a2018', size: 0.05, amount: 0.4, on: ['back', 'sides'] },   // bars (across) stripes (along) spots patches net maze speckles eyespot; or a list; at: [0.27, 0.56, 0.9] puts bars there, edge: a colour round them; on: 'fins' too
  });
f.places.head .nose .mouth .back .belly ['tail-tip'] are [x, y, z]. school: { count: 40, spread: 1.5 } makes many small ones round at.
No backbone: body(id, { real: { body: 0.2, arm: 0.6 }, arms: { count: 8, curl: 'in' }, torso: { shape: 'sac' }, pose: 'creep', on: jar, color }). shape: sac (octopus) torpedo (squid; feelers: 2) oval (cuttlefish) bell (jellyfish; threads: 60, clear: 0.6) disc (starfish; count: 5) column (anemone; count: 90); curl: in out loose; pose: creep rest swim hang reach (reach: [x, y, z]); paint: arms tips suckers web rim. Its arms lie over what it is on.
Under water, in place of look.outdoor: look.underwater({ water: 'pond' }): pond lake river reef 'open sea'. It lays its own bed at y = 0 with stones, plants or corals and small fish, the surface and the light: no land(), rocks() or plants() of yours. To change it: color, clear (metres one sees), light: 0.7, beams, surface (its height: 1.6 a pond, 7 a reef), floor: 'none'. Put the fish between bed and surface, the camera level with it or a little below, two or three of its lengths away.
Koi: snout 0.4, dorsal at 0.36 length 0.38, whiskers 4, scales 0.04, white with patches size 0.22. Clownfish: depth 0.4 of its length, snout 0.75, dorsal spiny at 0.27 length 0.56, tail rounded, white bars edged black. Shark: snout 0.12, mouth under, scales none, dorsal blade at 0.38 length 0.14 height 0.14, pectoral height 0.26, tail crescent height 0.36 upper 1.3. Dolphin: real bill, scales none, dorsal blade, tail fluke. Whale: mouth 0.75, eyes 0.25, fluke. Eel: scales none, ribbon fins, tail pointed. Ray: pectoral wing, tail whip.` },

  insects: { about: 'insects, butterflies and spiders', calls: ['insect'], text: `INSECTS, SPIDERS, CRABS, LOBSTERS, PRAWNS, CENTIPEDES, all with jointed legs and a shell: insect(id, spec), not body(). Such a name as id gives it its claws, its tail and as many legs; your numbers and colours do the rest. Leave out what it does not have.
  const i = insect('insect', {
    real: { length: 0.03, span: 0.09 },   // FIRST its sizes in metres, as a book gives them: front of the head to the end of the hind body, wing tip to wing tip (a spider: across its legs); and leg antenna jaw horn where you know them. What follows is in shares of its length
    on: 'daisy',                      // what it stands on: a part, or flower('daisy', { form: 'rays', height: 0.3, size: 0.05 }), with leaves out of focus behind; at: [x, y, z] another place on it, or in the air
    hold: 'crumb',                    // in its jaws or claws
    facing: 50,                       // 0 faces the viewer, 90 a side view, head to the right, -90 to the left
    pose: 'standing',                 // standing walking resting (wings spread flat) feeding flying landing; pitch: degrees nose up
    head: { length: 0.17, wide: 0.26 },                          // deep; nod: degrees it looks down
    thorax: { length: 0.3, wide: 0.3, deep: 0.26 },              // the middle, that carries legs and wings; shape: 'shield' a beetle's plate
    abdomen: { length: 0.53, wide: 0.32, deep: 0.27, shape: 'oval', rings: 6 },   // oval round long pointed waisted (on a thin stalk, a wasp's or an ant's); droop: degrees; sting: 0.08
    legs: { thick: 0.036, pairs: 3 },                            // pairs: 4 for a spider; hind: 2 long jumping ones; spines: 0 to 1; fur: 0 to 1
    eyes: { size: 1, color: '#1c100c' },                         // size: 2.2 for a dragonfly; count: 8
    antennae: { shape: 'thread' },                               // thread club (a butterfly's) feather (a moth's) elbow (a bee's) horns
    wings: { kind: 'clear', length: 0.95, breadth: 0.42, hold: 'folded', shape: 'narrow' },   // kind: clear (skin with veins) scaled (coloured, a butterfly's or moth's: length 1.4, breadth 1) shell (hard cases over folded wings, a beetle's); hold: spread raised (together over the back) folded roof (a moth at rest) open (cases lifted); open: 0.5 between shut (0) and flat (1); shape: rounded pointed tailed narrow broad; pairs: 1 for a fly
    color: '#3a2c22',                 // all over, and then by place:
    paint: { thorax: '#2a2018', wings: '#e8a030' },   // head face collar thorax abdomen abdomen-tip belly shell legs knees feet antennae antenna-tips jaws fur wings hindwings wing-edges wing-tips wing-roots veins
    pattern: [{ kind: 'bars', color: '#f0b81c', amount: 0.4, on: ['abdomen'] }],   // on bodies and cases: bars (one to a ring) stripes spots speckles patches; on: ['wings']: veins (dark along them) edge (a border) edge-spots (a row in the border) eyes spots bars patches; at: [0.6, 0.7] puts an eye: front edge to hind edge, root to rim; size, amount
    shine: 0.6,                       // gloss: '#2a8a5a' a metal colour over it
  });
Only where it has them: fur: { length: 0.08, on: ['thorax', 'abdomen'] } (or color); jaws: { shape: 'pincers', length: 0.12, color } (pincers, antlers a stag beetle's 0.42 with wings shell, fangs a spider's); horn: 0.4; tongue: 0.5; glow: '#d6ff52' (a light in its tail); swarm: 120, or { count, spread }: as many in the air.
Crabs and what is built like them have claws: pincers: { length: 0.66, hold: 'raised', big: 1.3, open: 20 } (ready raised out tucked; big: one larger), with abdomen: { shape: 'tucked' } (a crab's; real: { width: 0.18, claw: 0.1, span }), 'fan' and rings: 6 (a lobster's; droop: 50 a prawn's) 'sting' (a scorpion's, over its back) or 'house' (a hermit crab's, in a snail's shell); eyes: { stalks: 0.1 }; paint: shell claws claw-tips.
A long body of rings with a pair of legs to each: legs: { pairs: 19 } (flat, a centipede's; 34: round; 7: vaulted, a woodlouse's); pose: 'curled'.
i.places.head .back ['wing-tip-left'] are [x, y, z].
To start from: honey bee length 0.014, thorax wide 0.36, abdomen wide 0.36, fur 0.05 on thorax, elbow antennae 0.3. Butterfly 0.03, thorax wide 0.17, abdomen long wide 0.12, scaled wings length 1.4, club antennae, legs 0.6 thick 0.018, pattern veins, edge and edge-spots. Dragonfly 0.07, head 0.1 wide 0.17, thorax 0.2 wide 0.14, abdomen 0.7 wide 0.06 long rings 9, wings length 0.72 breadth 0.2 spread. Ladybird 0.007, thorax 0.16 wide 0.5, abdomen 0.74 round wide 0.8 deep 0.74, shell with spots size 0.22, legs 0.5. Ant 0.01, head 0.24, thorax wide 0.15, waisted wide 0.3. Spider 0.015, head 0.16, thorax wide 0.4, abdomen round wide 0.5 rings 0, fangs 0.16, fur 0.05.` },

  nature: { about: 'the land, near and far: ground and what grows on it, water, trees, plants, flowers, rocks, mountains', calls: ['land', 'trees', 'plants', 'rocks', 'branch'], text: `NATURE: a place out to the horizon, round a subject or alone. All has defaults. Add look.outdoor (weather: 'storm' rain snow hail fog; wind: 0.3, 0.9 bends trees).
  const ground = land({
    relief: 'rolling', // level rolling hills dunes craters; valley gorge cliff terraces slope; the subject ON it: hill, headland (over sea or valley), edge (looks down); island; glacier (its front); tunnel, cave: below. ONE great form behind: cone (volcano; crater: 0.4) peak mesa dome ridge crater. Or { kind, height, size, side, from }
    streams: 'lava', snow: 0.3, // down a great form: lava water snow ice scree; how far white
    cover: ['grass', 'stones'], // one, or two in patches: grass meadow lawn heath moss leaves needles earth mud cracked sand dust salt snow gravel stones rock lava ash embers wheat barley stubble furrows; paving cobbles tarmac concrete; deep snow in drifts: { kind: 'snow', height: 0.5 }; or { kind: 'meadow', color: ['#667b38'], height: 0.36, flowers: ['#fff', '#f2c832'] }
    rock: '#8b857b', bands: 0.25, // steep places: a colour, basalt, chalk
    path: { wide: 1.5, kind: 'earth' }, // gravel tarmac cobbles paving; kerb: true; along: [[x, z], ...]
    tracks: 'wheels', // behind the subject: wheels feet paws hooves sledge skis
    water: { kind: 'river', side: 'left', from: 5, wide: 9, waves: 0.2, clear: 0.5, color: '#1d4147' }, // lake pond river canal stream sea (tide: 'low') ocean (no land) fjord shallows (deep: 0.3) fall (height: 13) flood (on terraces) puddles; waves: 1 a storm, breaking: true one great wave, the middle on its face; ice: true, 0.4 floes; from: metres to its edge; side: 'middle': the subject is in it
    far: { kind: 'hills', height: 110, from: 380, snow: 0, forest: 0.6 }, // mountains hills mesas cliffs islands city; volcano; or 'none'
    falling: 'snow', // rain hail leaves petals ash; or { kind, amount }
  });
  trees('wood', { // with at: one tree
    leaf: 'broad', // broad needle palm bare
    crown: 'round', // round oval spreading flat column cone weeping open
    height: [9, 13], width: 8, bare: 0.2, density: 0.6, droop: 0.1, // bare: stem without boughs
    trunk: 0.4, stems: 1, bend: 0, roots: 'stilts', bark: 'furrowed', barkColor: '#7a6754', // bend: 1 bows double in wind, else crooked; roots: buttress surface aerial; bark: smooth papery plates ringed
    season: 'summer', // or color: '#5f8430'
    leafShape: 'oval', leafSize: 0.1, blossom: '#f6cfdc', fruit: { color: '#c42a1e', size: 0.08 }, snow: 0, moss: 0, // oval round long lobed hand heart
    where: 'behind', from: 12, to: 90, amount: 0.6,
  });
  plants('reeds', {
    form: 'reed', // flower tuft reed fern bush mushroom cactus rosette (agave) bamboo maize banana cabbage pumpkin heather tumbleweed hedge (along a line; crown: 'ball') vine (on: what it climbs; support: 'cane' 'wires'); in water kelp eelgrass pads duckweed, wrack (on: 'boulders')
    height: [1.5, 2.3], width: 0.7, stems: 13, droop: 0.2, color: ['#76863f', '#98914f'],
    head: 'club', flower: '#5c3b22', headSize: 0.18, petals: 14, // daisy cup bell spike ball umbel plume ear club none; flower is its colour; fruit as trees
    where: 'shore', each: 0.5,
  });
  rocks('boulders', { shape: 'boulder', size: [0.3, 2], sharp: 0.5, tall: 0.7, color: '#8b857b', moss: 0.3, where: 'around', from: 3, to: 60 }); // boulder slab spire columns (basalt) floe; sharp: 0 worn, 1 broken; slab, tall: 0.9: standing stones
  branch('bough', { from: [-1.6, 1.1, 0], to: [1.5, 1.25, 0], thick: 0.12, bend: 0.2, moss: 0.4, twigs: 0.5, leaf: 'broad' }); // on: bough sits there; lying: true a log, or id 'log'; stump: true
WHERE: at: [x, z] (or a list): single ones, in: 'pot'; else where, in the picture: left right sides near behind front, or around shore water path; from, to: metres from the middle; count (id 'cabbage-pile': a pile), or amount 0 to 1; each: metres apart; rows: between rows; along: [[x, z], ...].
ground.at(x, z): its height; .perches of a tree or rock: [{ at: [x, y, z] }].
A CAVE from within: relief: { kind: 'cave', wide: 16, height: 8, deep: 24, opening: 'end', hangs: 0.3, stands: 0.2 }, rock: 'sandstone'. opening: above end front left right none (then a lamp); rock: limestone (drips) basalt sandstone ice granite; also mine overhang slot ice-cave sea-cave.
From OUTSIDE: relief: { kind: 'tunnel', wide: 6, height: 6, mouth: 'stone' }: a hillside with a mouth; a train facing the viewer comes out. mouth: brick concrete timber rock; { kind: 'cave', seen: 'outside' }.` },

  flowers: { about: 'flowers seen from close by, a bunch in a vase, a flower bed', calls: ['flower'], text: `FLOWERS seen from close by: flower(id, spec) makes one, a bunch in a vase or a bed of them, fine enough to fill the picture: petals with veins and light through them. It knows no species: say how this one is built. (Those of a meadow are land's.) Every member has a default for its form; leave out what this one has not.
  const f = flower('flower', {
    at: [0, 0],                       // [x, z] where it stands, each its own; on a pond it floats, its leaves round it
    form: 'rays',                     // rays (round a disc) rings (petals within petals) cup star (spread or bent back) trumpet bell (it hangs) spike (many small ones up the stem) umbel (many on stalks from one point) ball
    height: 0.35, size: 0.065,        // metres: to its top, and across the head (a spike: how long it is)
    open: 0.9, tilt: 38, facing: 0,   // 0 a bud, 1 wide open, 1.3 bent back; [1.4, 0.2] outer ring bent back, inner shut (iris); tilt: 0 looks up, 90 level, 150 hangs; facing 0 the viewer
    petals: { count: 22, rings: 1, width: 0.24, tip: 'round', curl: 0.1, cup: 0.35, ruffle: 0.05, color: ['#e8d9a0', '#f6f4ee'] },   // count: in each ring; width: a share of the length, 1.2 broader than long; tip: round pointed notched square fringed; curl: the ends bend back; cup: hollow across; color: one, or from root to tip
    disc: { size: 0.3, high: 0.35, color: ['#b98a1c', '#e0aa22'] },   // the middle, a share of the head; in a cup or star its seed pod
    stamens: { count: 6, length: 0.36, color: '#d9dcae', tips: '#8a4a1c' },
    crown: { length: 0.4, width: 0.4, color: '#ef9a12', ruffle: 0.5 },   // a trumpet in the middle of a star
    florets: { count: 60, form: 'lips', size: 0.014, nod: 60, color: '#7a68c0' },   // the small ones of a spike, umbel or ball, enough to cover it: star cup bell lips moth (orchid); size in metres; nod: 120 hang down; side: true all to one side
    stem: { thick: 0.004, bend: 0.25, hairs: true, thorns: true, color: '#5c7a34' },
    leaves: { shape: 'oval', length: 0.08, width: 0.5, count: 6, where: 'along', parts: 1, edge: 'toothed', color: '#4c6e2c' },   // oval long lobed round heart hand strap (blades from the ground); where: along pairs base; parts: leaflets to one leaf; false for none
    heads: 1, buds: 0,   // more of them on side shoots
    count: 1, spread: 0.2,   // a bed: so many within so many metres
    bunch: 'twine',   // cut, tied: ribbon paper; lies at [x, z], held up at [x, y, z]
  });
In a vase, jar or pot: make that first, then flower('roses', { in: 'vase', count: 5, height: 0.3, ... }), height above its rim; more kinds with the same in join them.
insect('bee', { on: f }) sits on it; f.places.head, .petal, .leaf (head-2 ...) are [x, y, z].
Real ones, to start from: daisy rays 0.2 high, size 0.04, petals 30 width 0.18, disc 0.36. Sunflower rays 1.7, size 0.3, petals 32 rings 2 pointed, disc 0.5 brown, leaves heart 0.2. Rose rings 0.6, size 0.1, petals 5 rings 8, open 0.55, leaves parts 5, thorns. Peony rings, size 0.15, petals 8 rings 9 ruffle 0.45. Tulip cup 0.45, size 0.07, open 0.3, leaves strap 3. Poppy cup, open 0.85, tilt 35, petals 4 width 1.25 ruffle 0.5, disc 0.17, stamens 70 length 0.17 black, hairs. Lily star 0.9, size 0.18, curl 0.9, heads 2 buds 2. Daffodil star, open 1, petals width 0.6, crown, leaves strap. Foxglove spike 1.4, size 0.65, florets 52 bell 0.058 nod 118 side true. Cow parsley umbel 1.0, florets 250 size 0.006, leaves lobed parts 9. Allium ball 0.8, florets 150 star 0.015.` },

  places: { about: 'buildings, streets, fences, steps and bridges; rooms and furniture', calls: ['building', 'street', 'fence', 'way', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted'], text: `PLACES. Whatever has walls or a roof is one building() call, never boxes. c: a colour. //: other words.

INDOORS: room() first; it brings light, view and camera: no look, no photo. Its name says what it is for.
  room('kitchen', { size: [4.8, 4, 2.75], time: 'day', weather: 'clear', view: 'garden',  // wide, deep, high; viewer at +z; morning golden dusk night; rain snow; hills sea street city
    floor: { made: 'boards', color: c, holds: ['toys'] },  // parquet tiles stone carpet mats; colors: [c, c] chequers; covered: 'shavings' (leaves straw paper clothes), deep: 0.2
    walls: { made: 'plaster', color: c, lower: { made, color } },  // paper panels boards brick stone tiles framed logs metal shoji drapes; 'glass': a glasshouse with plant beds
    ceiling: 'plaster', trim: c,  // beams boards coffers; attic: true: under the roof
    windows: [{ wall: 'left', along: 0, width, height, sill, kind, curtains: c }],  // along -1 to 1; wall: 'roof'; curtains 'none'
    door: { wall, along }, fireplace: { wall, made: 'stone' }, alcove: { wall, along } })  // brick marble; iron: a stove
Each takes width, depth, height, made, color; its kind, or its name (seat('park-bench')), gives the rest. No place said: it goes where people put it; or against: a wall, along; at: [x, z], facing: degrees or an id; on: an id, 'sill', 'alcove'; rows: [3, 2].
  table(id, { kind: 'desk', made: 'wood', chairs: 1, cloth: c, holds: [...] })  // workbench counter bar island coffee bedside picnic market-stall; awning: [c, c]; parasol: c; shape: 'round'; planks marble glass; holds plates: laid
  seat(id, { kind: 'sofa', made: 'leather', cushions: [c] })  // armchair stool pew bench; rocking deck chair; swings hammock; velvet linen; sag: 0.7 worn out; lay: 'side': any piece that fell over
  shelf(id, { kind: 'wardrobe', holds: [...], top: [...] })  // bookcase dresser sideboard fridge range lockers washing machine; kitchen: counter: 'marble', sink, hob
  basin(id, { width: 1.7, made: 'enamel' })  // a bath; china copper stone; seat: 'wood', a toilet
  bed(id, { cover: c, throw: c })  // single bunk cot four-poster
  lamp(id, { kind: 'table', shade: c, lit: true })  // floor desk hanging chandelier wall candles string spot
  rug(id, { kind: 'persian', colors: [c] })  // runner kilim round cowhide; flies: true
  hanging(id, { kind: 'picture', shows: 'sea', y })  // mirror clock scroll tools coats pans blackboard neon: text; stand: 'easel'; 'flag', on: a house
  potted(id, { leaves: 'palm' }), stairs(id, { spiral: true })
  holds: books plates cups jars bottles baskets bread flowers clock tools toys paints flasks boxes

The request names a country or a town? in: 'japan' in room(), building() and street() builds as people do there: walls, roofs, colours, letters on signs (china india morocco greece italy paris alps dutch sweden cuba mexico nigeria ...).

OUTDOORS, with look.outdoor and photo:
  building(id, { at: [x, z], facing: 0,  // at [x, y, z]: on a rise y high. Its name counts: 'mill', 'barn', 'canopy' have what such have
    width: 8.5, depth: 6.5, storeys: 2, height: 2.8,
    walls: { made: 'brick', color: c },  // stone blocks plaster boards battens logs shingles framed adobe concrete glass metal open
    windows: { across: 3, sides: 2, size: [1, 1.5], shape: 'flat', kind: 'sash', shutters: c, lit: 0.3 },  // round pointed; casement plain steel leaded stained slit
    door: { at: 0, made: 'panels', color: c, porch: 'hood' },  // boards glass barn portcullis; gable columns veranda
    roof: { kind: 'gable', made: 'slate', color: c, pitch: 42, gables: 'sides' },  // hip gambrel mansard shed flat battlements spire cone dome onion pagoda; tiles shingles straw metal canvas
    trim: c, age: 0.35, green: 0.35, ground: 'grass',  // earth gravel paving snow
    climbers: 'roses',  // climbing round the door and up the walls: ivy wisteria vine jasmine; { kind, where: 'door', much: 0.7, color }; on fences too
    plan: 'round', dormers, chimneys, smoke, balcony, terrace, bunting, lanterns: [c], grilles, pots: 4, clock, bridge, snow: 0.7, ruin: 0.6, shop: { sign, awning: [c, c] }, arcade, buttresses, towers: [{ at: 'front-left', plan, width, storeys, roof }], wings: [{ side: 'left', width, depth }] })
  street(id, { houses: 10, sides: 2, house: {...}, colors: [c], road: 'cobbles', width: 5,
    rails: true, washing: 3, bunting: 4, trees: 4, parked: 2, stalls: 4, poles: true, end: {...} })  // brings its camera; sides: 2 runs along z; width: 22, end: a square; road: 'water': a canal
Who is on a part of a house: on: 'house balcony' (porch terrace steps doorway roof).
What stands in it takes in: its id, along and side, -1 to 1: vehicle('tram', { in: 'lane' })
  fence(id, { points: [[x, z], ...], made: 'stone', height, gate: 0.5 })  // brick pickets boards rails iron hedge
  way(id, { points, made: 'cobbles', width: 2 })  // flags rails; arches: 2 a bridge; 'jetty' 'pier'; cleared: true, banks: { of: 'snow', high: 1.4 }: a road cleared through deep drifts
  basin(id, { kind: 'pool', size: [5, 10], depth: 1.5, shape: 'kidney', tiles: c, edge: 'boards' })  // sunk in; lanes: 4; 'fountain': width, tiers, jets; 'well' 'trough'; 'pit' 'trench' 'grave': a hole, with its heap of earth
moves: true on these, a door, a gate: it moves.` },

  buildings: { about: 'whole buildings worked out, to start from: mill, church, barn, keep, ruin, tower block, glass house, temple, cabin, whatever stands on legs or columns', calls: ['building'], text: `MORE PATTERNS for building(): a mill's water wheel or sails, tall chimney, church tower, dome, castle, ruin, glass house, stilts
Whatever has walls or a roof is ONE building() call. Members of it, never thing()s set beside it: wheel: { side: 'left' }, in its race; sails: true; chimneys, smoke; towers, domes, crosses; clock; bridge; legs; snow. Take the pattern nearest in SHAPE and change its numbers, colours and parts. Its name counts: 'castle', 'pagoda', 'factory' have what such have. Metres; height is one storey's, or a list from the ground up. A tower stands on the ground with its own storeys; what it or a wing does not say, it takes from the house. facing: 25 shows two sides.
by a stream: watermill { width: 8, depth: 7, storeys: 2, walls: 'stone', roof: 'gable', wheel: { side: 'left', diameter: 4.6 }, smoke: true }
round, leaning in, sails: windmill { plan: 'round', width: 7, taper: 0.4, storeys: 4, walls: { made: 'plaster', color: 'white' }, windows: { across: 2, size: [0.8, 1.1] }, door: 'boards', roof: { kind: 'dome', made: 'shingles' }, sails: true }
long, a tower before it: church { width: 8, depth: 15, storeys: 1, height: 5.6, walls: 'stone', windows: { across: 0, sides: 4, size: [1.1, 2.9], shape: 'pointed', kind: 'leaded' }, door: 'none', roof: { kind: 'gable', pitch: 50, gables: 'front' }, buttresses: true, towers: [{ at: 'front', width: 4.6, storeys: 4, height: 3.8, clock: true, door: { made: 'boards', shape: 'pointed' }, roof: { kind: 'spire', made: 'shingles', finial: 'cross' } }] }
wide roof, big doors, a silo: barn { width: 11, depth: 17, storeys: 1, height: 4.2, walls: { made: 'battens', color: '#8f3a2c' }, trim: 'white', windows: { across: 2, sides: 4, gable: 'loft' }, door: { made: 'barn', width: 3.4, height: 3.4 }, roof: { kind: 'gambrel', made: 'shingles', gables: 'front' }, towers: [{ at: 'back-left', plan: 'round', width: 4.4, storeys: 3, height: 3.6, walls: 'concrete', windows: 'none', roof: { kind: 'dome', made: 'metal' } }] }
corner towers: keep { width: 13, depth: 12, storeys: 4, height: 3.8, walls: 'stone', windows: { across: 3, sides: 3, size: [0.7, 1.5], shape: 'round' }, door: { made: 'boards', shape: 'round', width: 2 }, roof: 'battlements', towers: ['front-left', 'front-right', 'back-left', 'back-right'].map(at => ({ at, plan: 'round', width: 5, storeys: 5, windows: 'slit' })) }
fallen in: abbey { width: 10, depth: 24, storeys: 1, height: 10, walls: 'blocks', windows: { across: 1, sides: 6, size: [1.7, 5.6], shape: 'pointed' }, roof: { kind: 'gable', pitch: 50, gables: 'front' }, buttresses: true, ruin: 0.55, green: 0.6 }
tall and plain: office { width: 24, depth: 18, storeys: 14, height: [5, 3.7], walls: { made: 'glass', color: '#8d979c' }, roof: 'flat', door: 'glass' }
all of glass: greenhouse { width: 6, depth: 14, storeys: 1, height: 2.6, walls: { made: 'glass', color: 'white' }, trim: 'white', roof: { kind: 'gable', made: 'glass', pitch: 35, gables: 'front' }, door: 'glass', foot: { height: 0.6, made: 'brick' } }
a dome in the middle: mosque { width: 18, depth: 18, storeys: 1, height: 8, walls: { made: 'blocks', color: '#d8c8a4' }, windows: { across: 4, sides: 4, size: [1.2, 3.2], shape: 'pointed' }, door: { made: 'boards', shape: 'pointed', width: 2.6, height: 4.6 }, roof: 'flat', towers: [{ at: 'middle', plan: 'round', width: 12, storeys: 1, height: 11.5, windows: { across: 8, size: [0.9, 1.6], sill: 8.8 }, roof: { kind: 'dome', finial: 'spike' } }, { at: 'front-left', plan: 'round', width: 2.4, storeys: 5, height: 4.4, windows: 'slit', roof: 'cone' }] }
of logs, a veranda: cabin { width: 8, depth: 6, storeys: 1, walls: 'logs', windows: { across: 2 }, door: { made: 'boards', porch: 'veranda' }, roof: { made: 'shingles', pitch: 38 } }
up on legs: tank { plan: 'round', width: 6, storeys: 1, height: 4.6, walls: 'boards', windows: 'none', door: 'none', roof: { kind: 'cone', made: 'metal', pitch: 28 }, legs: { height: 9, made: 'steel' } }; a hut: legs: 2
open sides: pavilion { plan: 'eight', width: 8, storeys: 1, height: 3, walls: { made: 'open', rail: true }, foot: { height: 0.8 }, roof: { kind: 'cone', made: 'metal' } }; a canopy: wings: [{ side: 'front', height: 4.6, walls: 'open', roof: 'flat' }]
on columns: temple { width: 14, depth: 26, storeys: 1, height: 8.5, walls: { made: 'open', posts: 'stone' }, foot: { height: 1.2 }, roof: { kind: 'gable', made: 'tiles', pitch: 15, gables: 'front' } }; before a house: wings: [{ side: 'front', height: 7, walls: 'open', roof: 'gable' }]` },

  vehicles: { about: 'whatever goes on wheels: cars, lorries, trams, trains, carts, bicycles', calls: ['vehicle'], text: `VEHICLES: vehicle(id, { kind, ... }) makes whatever goes on wheels, rails or tracks, finished to its lamps and seats. The KIND gives the whole body with its measures: say it, and besides it only what is special about yours. Metres; places ALONG it are shares, 0 its front and 1 its back.
  const v = vehicle('post-van', { kind: 'van', paint: '#c8201f', wear: 0.2 });
  photo({ of: v, side: 40, height: 12, fill: 0.9 });      // side 40: its front and its left; -40: its front and its right
KINDS: saloon estate hatchback coupe jeep taxi 'vintage car'; van minibus camper caravan ambulance pickup; lorry tanker 'cement mixer' dustcart 'fire engine' 'old fire engine' 'milk float'; bus double-decker 'bonneted bus' (for schools); tram metro 'steam engine' diesel 'high-speed train' 'railway carriage' 'goods wagon'; tractor trailer plough digger bulldozer forklift 'horse box'; cart wagon 'covered wagon' carriage; bicycle tricycle motorcycle scooter 'three-wheeler' (a tuk-tuk); 'tower crane' { height: 42, arm: { boom: 30, raise: 0, drop: 14, tool: 'hook' } }.
ALL OF THEM: length, width, height, clearance; paint; second (a colour below the waist) with split: { at: 0.5, side: 'above' }; trim: 'chrome'; roof: 'white'; interior: 'red leather'; wear and dirt 0 to 1; facing (0 looks at the viewer); pitch: 12 its nose up; length: 0.3 makes a toy of it.
FOR ITS WORK, in a word each:
  tows: 'caravan', or ['railway carriage', { kind: 'goods wagon', paint: 'grey' }]     coupled behind it one after the other: a trailer, a plough, a 'horse box', carriages on the same rails
  load: 'hay', or two of them: hay logs planks sacks crates containers barrels churns coal sand pumpkins apples bricks tyres luggage. It lies on bed, roof or forks, or hangs from the hook; so does a thing you made: load: crate.
  ladder: true or { raise: 30, material: 'oak' }; beacon: 'blue', 'amber' or 'blue bar'; sign: '24  CITY' (over the windscreen of a bus, in a lit box on a car); band: { colors: ['#111', '#fff'], style: 'checks', wide: 0.12 } along its sides (checks blocks plain); counter: { side: 'right', awning: ['red', 'white'] } to sell from; curtains: 'cream cotton'; spare: 'back' ('bonnet', 'left') a wheel to change
  box: { from: 0.29, style: 'panels' } (panels planks ribs slats canvas shutters), or instead bed: { from: 0.29, sides: 0.5, tip: 35 }, tank: { material: 'steel' }, canopy: { from: 0.28, posts: 4 } or { shape: 'arch' } cloth on hoops over a bed
  tracks: { width: 0.5, height: 0.84 }, house: true (a cab that turns, swing: -25), arm: { boom: 4.5, stick: 2.4, raise: 47, bend: 98, tool: 'bucket' } (or tool: 'hook' with drop: 3, on a lorry too), blade: { height: 1.2, style: 'V' or 'bucket' }, forks: { lift: 0.5 }
ON TWO WHEELS: frame diamond step cradle spine; bars drop flat swept; saddle racing sprung long; cranks: 'front' (pedals on the front wheel); basket: true; mudguards: true; engine single vee flat inline. ON RAILS: rails: true lays a track under it, false leaves that out; pole: true or 'pantograph'.
ITS PARTS, to change one: wheels: { diameter: 0.62, width: 0.17, rim: 'steel', tyre: 'road' } (rim steel alloy wire wood solid; tyre road lugs smooth whitewall studs); axles: [0.18, 0.78] or [{ at: 0.13, diameter: 0.7 }, { at: 0.76, twin: true }]; doors: 4, { open: true } or 'all' standing open, or [{ at: 0.1, width: 1, style: 'folding' | 'sliding', side: 'left', open: 60, glass: true, color: 'red' }]; windows: { panes: 3, rows: 2, front: 2, mask: true } (front: so many side by side in front, mask: black round them); lamps: { style: 'round' | 'square' | 'slit', size: 0.17 }; grille: 'none' or { shape: 'oval', style: 'bars' }; bumper blade bar moulded tube none; mirrors, plate, wipers: 'none'.
A SHAPE OF ITS OWN: body: { nose: 0.55, bonnet: 0.66, screen: [0.29, 0.4], roof: 1, rear: [0.7, 0.86], boot: 0.66, waist: 0.65, round: 0.5, soft: 0.5, wings: 0.3 }. Heights are shares of the whole height. screen: where the windscreen begins and where it reaches the roof ([0, 0.02] is flat in front); rear: where the roof ends and the rear window meets the boot ([0.98, 1] is square behind); round and soft 0 boxy to 1; wings swell over the wheels; from, to: what of the length it covers; open: true has no roof; cabin: false is only the cover of an engine.
parts: [...] puts any part of thing() on it, on: 'body top', 'box left', 'bed top': { part: 'text', on: 'box left', text: 'DAIRY', size: [2, 0.5] }.` },

  craft: { about: 'whatever floats or flies on wings: boats, ships, aeroplanes', calls: ['boat', 'aircraft'], text: `BOATS: boat(id, { kind, ... }) makes whatever floats, finished to its cleats and ropes. The KIND gives the hull, its houses and its rig with their measures: say it, and besides it only what is special about yours. Metres; places along it are shares, 0 its bow and 1 its stern.
  look.outdoor({ time: 'morning', ground: { kind: 'water' } });      // first: with water it floats at its depth; without any it stands on chocks
  const b = boat('trawler', { kind: 'trawler', hull: '#1f4e6e', stripe: 'white paint', gear: ['winch', 'net', 'boxes'] });
  photo({ of: b, side: 50, height: 8, fill: 0.85 });                 // facing: 0 has its bow towards the viewer
KINDS: 'rowing boat' dinghy canoe punt gondola longship; yacht schooner 'sailing ship'; motorboat trawler tug ferry steamer 'paddle steamer' narrowboat barge.
ALL OF THEM: length, beam, draft; hull (its colour or wood), below (under water), stripe, rail, inside, deck; planks true or false; name: 'ROSIE'; wear 0 to 1.
HOW IT LIES: heel: 12 leans it over under sail, pitch: 3 lifts its bow, beached: true lays a small one on the sand on its side with its oars in it.
ON IT: open: true with seats: 3 and oars: true or 16; cabin: { from: 0.42, to: 0.62, height: 0.6, width: 1.5, material: 'white paint', windows: 4 } or 'portholes', and a list of them stands one on the other; mast: { at: 0.36, height: 8 } or a list; screen: true a deck before the seats with a windscreen and a wheel; engines: 2 on its stern; wake: true the white trail behind it, under way; sails: { style: 'gaff', material: 'tan canvas' } (gaff bermuda lug lateen square furled), jib: true; funnel: { at: 0.55, height: 3, band: 'red paint' } or a list; load: 'coal' (hay logs crates containers barrels sacks ...); gear: ['winch', 'net', 'boxes', 'gallows', 'boom']; fenders: 'tyres'; canopy: { from: 0.3, to: 0.75, shape: 'arch' | 'flat', material: 'cream canvas', second: 'red' } a roof of cloth; paddles: 2 in a canoe, true for a wheel at each side of a steamer; aerials: true; foam: 0 to 1.
A HULL OF ITS OWN: sheer: [1.1, 0.7, 0.85], its rail above the water at bow, middle and stern; bow raked plumb spoon clipper flat; stern transom double counter round flat; section round vee flat.
parts: [...] fits any part of thing() to it, on: 'deck top' or 'cabin top'.
AIRCRAFT: aircraft(id, { kind, ... }) makes whatever flies on wings or a rotor. 0 is its nose and 1 its tail.
  const a = aircraft('mail-plane', { kind: 'biplane', paint: '#c8281f', second: 'cream', flying: 6, bank: 12 });      // second: fin, cowl, spinner
KINDS: biplane triplane monoplane 'bush plane' seaplane glider airliner 'old airliner' 'private jet' helicopter.
IN THE AIR: flying: 40 is metres up, bank: 15 leans it into a turn, pitch: 5 lifts its nose; with look.outdoor(). Without flying it stands on its wheels.
ITS PARTS: length, span, thick (of the body); wings: { count: 2, chord: 1.4, place: 'low' | 'mid' | 'high', taper: 0.55, sweep: 0, dihedral: 5 }; nose radial inline pointed round jet; propeller: { blades: 2 }; engines: 2; windows: 26; cockpit: { style: 'open', seats: 2 } (open bubble glazed flush); gear wheels nosewheel floats skids up; tail: { style: 't' }; stripe: true; 'cream canvas' as paint shows the ribs.
WHAT HAS NO WINGS (balloon, airship, rocket, paraglider, kite) is a thing() of parts: an envelope is { part: 'turned', solid: true, crisp: false, profile: [...], stripes: ['red', 'cream'], count: 24 }, sewn of so many strips; a rotor { part: 'blades', style: 'rotor', on: 'mast top', size: 9.6, count: 3 }. With air: true beside parts it stays up.` },

  space: { about: 'out in space, and worlds in any sky: planets, moons, suns, rings, stars, clouds of gas; astronauts and spacecraft are on the pages of people and craft', calls: ['planet'], text: `SPACE. look.space({ planet: 'earth', sun: { azimuth: -50, elevation: 30 } }) is the light and the background of all that is out in space: black, stars, one hard sun, nothing underfoot; people and things float where at: [x, y, z] puts them. planet: a word, { kind, color, across, right, up }, or a list of several. nebula: '#5a3a9a' lays clouds of glowing gas among the stars.
WORLDS. planet('saturn', { kind: 'gas', color: ['#d9c08c', '#b8966a', '#efe0b9'], rings: { color: '#d8c7a0', inner: 1.25, outer: 2.2 }, tilt: 24, size: 10 }). kinds: earth (sea, land, weather), rock (dry), moon (grey, craters), gas (bands of cloud), ice, lava, sun. color: one, or up to three: most of it, what lies over that, its light patches. clouds craters sea ice: 0 to 1. air: the colour of the light at its edge, or false. rings: true, a colour, or as above in its own radii.
What the picture is of is as large as size says, in metres: photo({ of: 'saturn', fill: 0.8 }). Behind anything else a world hangs in the sky by itself, a little to one side: across: how many degrees of the sky it takes (a far moon 3, a large one 25, the Earth under who floats above it 120), right and up: degrees from the middle of the picture.
OVER LAND. look.outdoor({ time: 'dusk', planets: [{ kind: 'gas', color: '#7a4fb0', rings: true, across: 24 }, { kind: 'moon', across: 4 }] }) with land() and rocks() is a place on another world. The Moon itself: look.space({ planet: 'earth' }) with land({ relief: 'rolling', cover: 'dust' }). Mars: look.outdoor({ sky: 'mars' }) with the same land in red.` },

  making: { about: 'parts that are to be made, 3D printed or milled, with exact sizes in millimetres: brackets, cases with lids, holes for screws, threads, gears', calls: ['solid'], text: `PARTS TO BE MADE: solid(id, spec), all of it in millimetres. It is cut from true solids, measured against what was asked for, and saved as STL or 3MF. Nothing goes round it: no room, no people.
  look.studio({ background: '#d8d7d3' });
  const holder = solid('holder', {
    size: [60, 40, 30],                                   // as THEY asked for it: wide (x), high (y), deep (z), null for what they left open. Measured on the finished part
    check: [{ hole: 5, at: [15, 2, 0] }, { wall: 4, at: [0, 2, 10], along: 'y' }],   // what else was asked for, each measured there
    color: '#3b6ea5',
    build(s) {                                            // 0, 0, 0 is the middle of its underside, y is up; at is the middle of a form
      const foot = s.box(60, 4, 30, { at: [0, 2, 0], corners: 3 }), back = s.box(4, 40, 30, { at: [-28, 20, 0] }), rib = s.prism([[-26, 4], [-6, 4], [-26, 24]], 4);
      return foot.add(back, rib).cut(s.hole(5, { at: [15, 4, 0], sink: 9 }), s.hole(5, { at: [-30, 28, 0], along: 'x' }));
    } });
  photo({ of: holder, fill: 0.6, height: 'high' });
s.box(w, h, d, { at, round, corners (upright edges only), bevel, hollow: 2 (its walls), open: 'top' }), s.cylinder(d, h, { at, along: 'x', top: 8 (its width at the far end), bevel, hollow: 2, open: 'both' }), s.sphere(d), s.prism([[x, y], ...], depth, { at, along: 'z', holes }), s.turned([[from the middle, height], ...]) (half its section), s.thread({ d: 20, pitch: 2.5, long: 12, at, inside: true (what is cut out of a nut or a cap for it, as long as the thread in it) }), s.gear({ teeth: 20, mod: 1.5, thick: 6, bore: 5 }), s.hole(d, { at: [..] (on the face it starts from), along: 'y', deep: 8 (else right through), sink: 9 or head: [9, 4] (room for the head of a screw) }), s.hull(a, b).
Each has .add(...) .cut(...) .keep(...) .move(x, y, z) .turn(x, y, z) .mirror('x') .row(3, [10, 0, 0]) .ring(6).
y is up and z is nearer: what lies on the table and is 80 wide, 50 deep and 30 high is s.box(80, 30, 50, { at: [0, 15, 0] }), its middle at x 0, z 0 and at half its height. Work out every other at from the sizes. Forms that are to be one piece go a little into each other; what is cut goes past the face it opens.
check: { hole: 5, deep: 8 }, { gap: 20 } (free room), { wall: 2 }: at is a place in the middle of the hole, the gap or the wall, along the way it is measured.
Two parts are two solids: solid('lid', { size, at: [80, 0] (beside the other), fits: { on: 'case', at: [0, 28, 0], play: 0.2 }, build }): at is where 0, 0, 0 of the lid is in the case when it is on; it is tried there. For a thread: fits: { on: 'bottle', at, thread: true }.
Printed well: walls from 1.2, a flat underside, holes 0.2 to 0.4 wider than the screw, nothing wide that hangs over the air.` },
  things: { about: 'made objects: tools, machines, instruments, lamps, pots, toys, food', calls: ['thing'], text: `THINGS: thing(id, { real, build(g, mat) { ... } }) makes any object. Its form is yours, in three.js, as well as you would model it alone; the kit does the rest: its true size, its foot on what it stands on, the hand that holds it, contacts, light.
  look.studio({ background: '#d8d7d3' });
  const t = thing('kettle', { real: [0.29, 0.27, 0.21], facing: 20, build(g, mat) {   // real: wide, high, deep in life
    const copper = mat('worn copper'), brass = mat('polished brass #c9a24b');
    const put = (shape, stuff, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(shape, stuff); m.position.set(x, y, z); g.add(m); return m; };
    const turned = line => new THREE.LatheGeometry(new THREE.SplineCurve(line.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48), 64);   // smooth; without SplineCurve its corners stay
    const tube = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 48, r, 16);
    put(turned([[0, 0], [0.09, 0], [0.105, 0.012], [0.105, 0.05], [0.094, 0.09], [0.062, 0.125], [0.05, 0.14], [0, 0.14]]), copper).name = 'body';
    put(turned([[0.052, 0], [0.056, 0.004], [0.04, 0.018], [0, 0.024]]), copper, 0, 0.14).name = 'lid';
    put(new THREE.SphereGeometry(0.012, 24, 16), brass, 0, 0.172);
    put(tube([[0.09, 0.05, 0], [0.13, 0.07, 0], [0.15, 0.11, 0], [0.175, 0.13, 0]], 0.014), copper).name = 'spout';
    put(tube([[-0.07, 0.13, 0], [-0.075, 0.2, 0], [0, 0.245, 0], [0.075, 0.2, 0], [0.07, 0.13, 0]], 0.007), brass).name = 'handle';
    for (const x of [-0.07, 0.07]) put(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 16), brass, x, 0.128);
  } });
  photo({ of: t, side: 30, height: 14, fill: 0.85 });
g is its group: metres, y up, standing on y = 0 round the middle, its front to +z. THREE is there.
First what everybody knows it by: its outline, then its parts where they join, each in the right proportion, then the small things that make it real: rims, seams, rivets, grips, stitches, wear. 20 to 80 meshes for what the picture is about, and most of your program; 3 to 10 for what stands behind. What is round is turned (LatheGeometry) or a tube along a curve; what is flat is an ExtrudeGeometry with a bevel; what is soft has its vertices moved; what is repeated comes from a loop. Parts reach into each other a little, so that nothing hangs loose. No bare boxes, lights, images, loaders or lines.
A cylinder stands upright as three.js makes it: a disc, dial or wheel that faces the front needs geometry.rotateX(Math.PI / 2), one that faces a side rotateZ(Math.PI / 2); a ring is a TorusGeometry, which faces front already. What is on a face sits just proud of it: what is inside a solid is never seen.
mat('glossy enamel #d8232a'): the kit's materials by words, with their wear and grain, and the exact colour as you know it, clear and not dull. Metals, woods, stones, cloths and foods by name (worn brass, oak, marble, red velvet), enamel paint lacquer matt plastic rubber porcelain leather rope paper wax glass. A MeshPhysicalMaterial of your own is as good.
Name what a hand holds or something touches: m.name = 'handle'. Then it is said by its name: 'cook right hand > kettle handle'.
Beside build: on: 'table', at: [right, nearer]; lay: [-90, 0, 0] lays it on its back, [0, 0, 90] on its side; stands: true keeps up what has no foot; air: true what is in the air.
A line of the reference book that shows the thing, or nearly, is the better start: change that line.` },

  parts: { about: 'things made of parts, as the reference book has them', calls: [], text: `PARTS: the lines of the reference book make a thing of parts, thing(id, { parts: [...] }). Change such a line by the same members; what no line shows you build yourself.
  look.studio({ background: '#d8d7d3' });
  const t = thing('kettle', { real: [0.29, 0.27, 0.21], facing: 20, metal: 'brass', material: 'copper', wear: 0.3, parts: [   // real: wide, high, deep in life; metal: its small parts
    { part: 'vessel', id: 'pot', width: 0.21, height: 0.14, profile: [[0.88, 0], [1, 0.05], [1, 0.3], [0.9, 0.62], [0.6, 0.9], [0.5, 1]] },   // [radius, up], shares
    { part: 'spout', on: 'pot right', at: [0, -0.2] }, { part: 'lid', on: 'pot top', knob: 'brass' }, { part: 'handle', style: 'bail', on: 'pot top', size: 0.17 } ] });
  photo({ of: t, side: 30, height: 14, fill: 0.85 });
PLACE: on: '<id> <face>', faces front back left right top bottom, inside, end or start of a tube. at: [across, up] from -1 to 1 as you look at that face; on a top, up is to the back. size: its width, or [w, h]. roll, tilt, turn: degrees. Beside parts, lay: [-90, 0, 0] lays the whole on its back, stands: true keeps up what has no foot.
MANY of a part: row: 5, rows: 3; around: 8, ring: 0.7; mirror: true, 'back' or 'both'; copies: 4, by: [dx, dy, dz], shrink: 0.8.
MAIN PARTS first. Without on they stand by themselves, at: [x, y, z] the middle of their foot, 0 the ground.
  vessel, anything turned { width, height, profile, section: square oval flat six, lie: true or 'front' on its side, fill: { color, level } } (it rises from empty with pours: 'pour' on the thing, a stream from above, or pours: 'fill'; say so where the clip has it filled); staves, hoops: 6 of wood; turned, the same but solid, wedge: 50 cut out, inside: ['sponge', 'cream', 'sponge']
  case { size: [w, h, d], edge, corner 0 to 0.5, shape: box slope arch oval taper soft (a cushion), outline: [[across, up], ...] cut out flat, holes: [{ at, size }], seam, feet, open, inside: 'red velvet', shelves: 3, slats: 7 apart, fire: true in a stove, shape: 'octagon' star }
  bag { size, flap: 0.5, straps: 2, pocket, handle, shoulders, open }, or { tied: true } a sack; ball { width }
  frame, a chair { bars: [[[x, y, z], [x, y, z]], ...], thick: 0.03 or [w, d] }; lattice, a mast, a girder { height or path, width: [foot, top] }
  shell, thin and curved { size: [w, h], shape: fan leaf petal feather oval drop shield square, or outline, deep: 0.3 hollow or bulge: 0.3, ribs: 11, rings, edge: wavy scalloped toothed torn, curl, fold, twist }: a petal, a mask, a fin; seashell { size, style: fan spiral, open }
  sheet, cloth or board { corners: 3 or 4 points, sag } or over a rail { over: [a, b], drop: [front, back] }
  cast, a curved arm { path: [[x, y, z], ...], thick: [[w, h] at each point], square 0 to 1, open }; tube, a pipe { path, thick, bend, closed, section: round flat square, open }
  book { size, open, picture }; lump, a stone { size }; banner, a flag { size, torn } (it and clothes wave with sways: 1 on the thing; say so where the wind has them); mitt, a glove { size, fingers }; upper, a shoe { size: [w, h, long], cut: low ankle calf knee, sole, cap }, laces on its top; garment { cut: shirt dress coat robe skirt trousers, hanger: true }; canopy, on ribs { width, shaft, open: 1, 1.4 inside out }
  bars: 24, rings: 3 or mesh: 0.02 on a vessel, case or ball makes it of wire
  heap of small things, or a tangle of spaghetti, hay, wool { of: 'coins' or a list, on: 'box inside' or a top, high: 0.1, 0 is strewn, size, style: 'hang' }; slice, limp { size, thick, limp }
  fruit, nuts, leaves, sweets, bread, piped cream by name: { part: 'raspberry', on: 'tart top', around: 8, ring: 0.7 } (walnut bagel rosette); icing { on: 'tart', drips: 12 } runs down it
FITTINGS and their styles: knob (fluted pull), button, switch (toggle rocker lever), controls { rows: ['screens 2', 'dials 6'], lit }, keys { letters: ['QWERTY'] }, dial (gauge clock compass) { value, time, text }, pointer, gem, screen, lens, lamp, bulb, flame, window, grille (bars slats mesh holes cloth), drawer, door (panel flat glass oven), hob, handle (bail bar strap ear ring), hinge, latch, keyhole, key (on a ring), wheel { spokes }, crank, gear, belt { to }, spring, screw, foot, leg (taper turned hairpin tube; splay: 20), plate, label, sticker or text { text }, laces { rows, bow }, patch or tear in cloth, ribbon round a box, ring round a vessel (bead band groove), cord { from, to, coil }, chain, strap { wide, buckle }, tuft { long, count }, spout, lid (dome flat screw cork), tap, antenna, horn, roller, spool, disc, blades (fan propeller), bell, strings.
OPEN: a lid, door or drawer with open: true, 'half' or degrees. HURT: broken: true, chips: 4, cracks: 3, dents: 2, damage: 'smashing' ('smashed'); missing: ['knob']; leaks: '#5a0f1c', over: 'beer' (froth).
MATERIALS are words, colour first: 'worn brass'. Metals, woods, stones, cloths, foods, gems by name (oak marble gingham), enamel paint lacquer matt plastic rubber porcelain leather rope paper wax glass. Any part takes material, color, lit: true or a colour (it glows), stripes: ['red', 'white'], or checks, dots, plaid.
THREE WAYS things hold together:
Parts on the faces of one body; lie: 'front' turns a round one to the viewer.
  thing('alarm-clock',{metal:'nickel',parts:[{part:'turned',id:'clock',lie:'front',width:.12,height:.06,material:'green enamel'},{part:'dial',style:'clock',on:'clock front',size:.112,time:'10:09'},{part:'bell',on:'clock top',at:[.5,0],size:.045,mirror:true},{part:'striker',on:'clock top',size:.024},{part:'leg',style:'tube',on:'clock bottom',at:'corners',inset:.4,size:.01,splay:16}]})
Bars and cloth between points in space; mirror: true makes the other side.
  thing('garden-swing',{metal:'steel',material:'pine',parts:[{part:'frame',bars:[[[0,2,0],[1.15,2,0]],[[1.05,0,.65],[1,2,0]],[[1.05,0,-.65],[1,2,0]]],thick:.085,joints:'bolts',mirror:true},{part:'case',id:'seat',at:[0,.48,0],size:[.5,.035,.2]},{part:'tube',id:'rope',path:[[.215,.47],[.215,1.97]],thick:.016,material:'rope',mirror:true}]})
Parts on parts: a path begins where its part is fitted, and what is on a mirrored leg or arm comes on both.
  thing('tin-robot',{metal:'chrome',material:'blue enamel',parts:[{part:'case',id:'body',size:[.12,.13,.08]},{part:'case',id:'head',on:'body top',size:[.075,.06,.06]},{part:'lamp',on:'head front',at:[.4,.2],size:.02,mirror:true},{part:'turned',id:'leg',on:'body bottom',at:[.5,0],width:.035,height:.09,mirror:true},{part:'case',on:'leg bottom',size:[.045,.022,.075]},{part:'tube',id:'arm',on:'body right',at:[0,.7],path:[[0,0,0],[.03,0,0],[.035,-.08,.02]],thick:.018,mirror:true},{part:'ball',on:'arm end',width:.03}]})` },

  shapes: { about: 'bare boxes, cylinders, melted masses and strands, for the rare thing that no call and no thing() can make', calls: ['part', 'geo', 'mat'], text: `SHAPES of your own, when no call above describes the thing: part(id, shape, material, { at: [x, y, z], yaw: degrees }) puts one in the scene; assembly(id, [parts]) makes several one object. Shapes, centred on themselves, h upright: geo.box(w, h, d, { radius }), geo.cylinder(r, h) (rotateZ(Math.PI / 2) lays it along x), geo.frustum(rTop, rBottom, h), geo.cone(r, h), geo.sphere(r), geo.capsule(r, h), geo.torus(R, r), geo.lathe([[radius, y], ...]) turned about its axis, geo.extrude([[x, y], ...], depth), geo.tube([[x, y, z], ...], r), geo.subtract(a, b), geo.union(a, b), geo.merge(a, b, ...). They have three.js's rotateX, rotateY, rotateZ, translate, scale (radians); part() itself turns only about the vertical.
Soft things: geo.form([{ path: [[x, y, z], ...], r: [radius at each] }, { at: [x, y, z], size: [half x, half y, half z], turn: [degrees] }, ...], { color, cell }) melts masses into one skin; mirror: true repeats one at -x, cut: true carves it out. geo.strands([{ path, r: [...], color }]) is wire, rope, hair, grass.
MATERIALS: mat.surface(kind, { color, scale, relief }) with kinds roof-tiles shingles thatch plaster brick blocks stone-wall concrete planks bark paving cobbles gravel sand earth grass rock foliage water metal skin leather cloth hair; mat.pbr({ color, roughness, metalness, clearcoat, emissive, emissiveIntensity, opacity, transmission }); mat.preset('oak' | 'walnut' | 'brass' | 'steel' | 'glass' | 'ceramic' | 'rubber' | 'fabric' ...).` },

};

export const LIGHT = `LIGHT, one of these: look.outdoor({ time: 'day' | 'morning' | 'golden' | 'overcast' | 'dusk' | 'night', sun: { azimuth: -40, elevation: 35 }, clouds: 0.3, haze: 0.3, ground: { kind: 'grass' } }) for a scene outside (sun azimuth: 0 behind the viewer, -40 from the left, 180 facing the viewer; wet: 0.6 after rain, when roads and paving shine and mirror windows and lamps; weather: 'rain' 'storm' 'snow' 'fog'; sky: 'aurora' 'milky way' 'rainbow' 'lightning' 'shooting stars'; moon: 'full' 'crescent'); look.studio({ background: '#d8d7d3', light: 'soft' }) for one object by itself, or a portrait, before a plain background (light: soft hard low); whoever does something does it somewhere, in a room(), in a street() or on land(); a room() has the light of its windows and lamps. Say it once.
CAMERA: photo({ of: thing, fill: 0.65, lens: 60, side: 0, height: 'eye' }): the viewer stands at +z and looks towards -z. of: what a call returned, its id, or a list (what the picture is of first); fill: how much of the picture it spans, 0.3 to 0.9, more for one thing by itself; side: degrees the viewer walks round to the right (30 sees it more from the right), or the side of the thing itself that is to be seen, 'front', 'left', 'right', 'side' or 'behind', whichever way it faces; height: 'eye' (level with it), 'low', 'high', 'above', or degrees. Turn the thing itself with facing to show the side you want. It is the only camera: place none yourself. A wide view is photo({ of: 'land' }), or a thing in it at a smaller fill.
AIR, when there is some to be seen: smoke('steam', { kind: 'steam', from: kettle, width: 0.3, height: 0.5, drift: 0.15, thick: 0.6 }); kinds: steam smoke breath rise from their place (at: [x, y, z]) or from what they come out of, to width across at height above it, drift metres to the right with the wind; mist dust lie along the ground round at. thick: 0 a veil to 1 a wall; color; thrown up and falling again: snow (from under a ski) splash sand earth sparks { at or from, drift or to: [x, z] where it comes down, width, height }; shining: fire (flames, width at the foot, height), beam (of light) and jet (of water from a hose or a fountain) from at to: [x, y, z] or a thing, fireworks; whirl: a tornado, magic smoke that winds; floating down or up: petals leaves confetti feathers paper money bubbles sparkles { at, width, height, color: [several] }; moves: true in a scene that moves.`;
/** The page that is not offered with the others: bare shapes. */
export const LAST = 'shapes';
/** The page that comes with the lines of the reference book that need it, and is not offered by itself: the language of parts they are written in. */
export const BOOKISH = 'parts';

/** Read as well when the scene is to move. */
export const MOVES_TOO = `MOVEMENT: the scene is to move. Everything that moves is a function of time, so any moment can be looked at.
  body(id, { ..., move: 'idle' }) breathes, looks about and swishes its tail, in any pose; 'walk', 'trot', 'gallop' go on the spot (for a view that goes along); { kind: 'trot', circle: 4 } goes round a circle of that radius about where it stands; { kind: 'walk', along: [[x, z], [x, z], ...], speed: 1.4 } goes over the ground through those points, and round for ever if it ends where it began. photo() goes along with what travels far and keeps a short way whole in the picture.
  What has no backbone: 'creep' (its arms hold on and step), 'swim' (jets, its arms behind it), 'drift' (a bell pulses, its threads trail), 'stir' (an anemone).
  human(id, { ..., move: 'walk' }) or run, wave, nod, shake, look, talk, clap, dance, spin (skirts fly out), idle (breathes, looks about); { kind: 'walk', along: [[x, z], [x, z]] } over the ground. With doing: '...' it is move: true, and the work goes on.
  bird(id, { ..., move: 'fly' }) beats its wings; 'glide', 'soar' (round and round, leaning into it), 'hover', and on the ground 'walk', 'hop', 'peck', 'idle' (looks about, on a branch too), 'swim' on water. { kind: 'fly', along: [[x, y, z], [x, y, z], ...], speed: 9 } flies through those points and banks in the turns; one that walks goes along [x, z].
  fish(id, { ..., move: 'swim' }) or 'hover', along: [[x, y, z], ...] in the water; a school goes together. insect(id, { ..., move: 'crawl' }) along: [[x, z], ...]; 'fly', 'flutter' (a butterfly), 'hover', 'idle'.
  For all of them: leave the pose out, it goes with the move; a way that ends where it began, or circle: 3 (metres), goes on for ever; without either it moves on the spot. How fast wings, legs and tails go follows from the size.
  vehicle(id, { ..., move: 'drive' }) goes straight on and its wheels roll; { kind: 'drive', along: [[x, z], [x, z], ...], speed: 9 } follows a road and steers. boat(id, { ..., move: 'rock' }) lies on the waves; { kind: 'sail', along: [[x, z], ...] } goes over the water. aircraft(id, { ..., flying: 40, move: 'fly' }) flies on, its propellers turning; circle: 90 goes round and leans into it. Who sits in it goes along.
  thing(id, { parts: [...], move: { disc: 33, pendulum: { swing: 8, every: 2 }, lid: { open: 40, every: 4 }, drawer: { by: [0, 0, 0.2], every: 5 } } }), by the ids of its parts: a number is turns a minute, every the seconds there and back. What hangs on ropes takes them along, and whoever sits on it: move: { seat: { swing: 20, every: 2.8, with: 'rope' } }.
  thing(id, { ..., move: 'topples' }), 'falls', 'rolls', 'slides' or 'bounces': as a thing of its size does on Earth, once, and then it lies there; a ball bounces on. { kind: 'topples', towards: 'left' }, towards a name or [x, z]; { kind: 'falls', from: 1.2 }, metres up; { kind: 'rolls', to: [x, z] }; after: 1 waits a second. What lies on it goes with it. What it is made of counts (rubber bounces, ice slides).
  What hangs: thing(id, { ..., hangs: { from: [x, y, z] or a name, length: 0.8 }, move: 'swings' }) swings on its rope; without move it just hangs.
  building(), street(), room(), lamp(), hanging(): moves: true sets going what can: sails, a wheel, the hands of a clock, a flag, a vane, smoke: true from the chimneys; washing and bunting; curtains and a fire; candles. moves: 2 is twice as fast.
  What opens says so itself: door: { open: 0.6, moves: true } goes from 0.6 open to shut and back; so do windows: { shutters: { moves: true } }, a portcullis, fence(..., { gate: { at: 0.5, moves: true } }) and bridge: { moves: true }, a drawbridge let down before the door.
  When the time is 0 everything is as it was said; all of it comes round in 12 seconds.
  smoke(id, { ..., moves: true }) rises and drifts.
  Anything else: arm.sdk.animate('name', t => { thing.rotation.y = t * 0.8; thing.position.y = 1 + 0.1 * Math.sin(t * 2); }, { duration: 8, loop: 'repeat', objects: [thing] }) with t in seconds; let a loop end as it began (whole turns, whole waves). part() and assembly() return three.js objects with position and rotation.`;
/** Things as they are asked for where each is modelled in a request of its own (forms.ts), in place of their page; and what that request is answered with. */
export const LOOKS = `THINGS: thing(id, { real, looks }) makes any object that no other call makes: tools, machines, instruments, pots, toys, food, signs.
  thing('kettle', { real: [0.29, 0.27, 0.21], looks: 'squat round copper kettle #b46a42, worn, dented on one side; swan-neck spout to the right; brass handle #c9a24b arched over the lid; lid with a round brass knob, a little open', on: 'stove', at: [0.2, 0], facing: 20 });   // real: wide, high, deep in life, in metres
You model its form yourself, in a request of its own that follows this program, and there you see nothing but looks. So say in it all that makes it this one: what kind it is, its outline, its parts and where they sit, its colours as '#rrggbb', what it is of, how old, and the state it is in here (lid open, half full, cut through, broken). 20 to 60 words for what the picture is about, 6 to 12 for what stands behind.
Call the parts that a hand holds or that something touches by plain names there (handle, lid, spout); touches speaks of them so: 'cook right hand > kettle handle'.
Beside that: on: 'table', at: [right, nearer]; lay: [-90, 0, 0] lays it on its back, [0, 0, 90] on its side; stands: true keeps up what has no foot; air: true what is in the air.
Other words in looks have it modelled anew: say what is wrong with it now and how it is to be.
A line of the reference book that shows this very thing is the better start: take it as it is written there, parts and all, with your sizes, colours and place. Every other thing has looks and no parts.`;
export const MODELLER = `You are a modeller who writes single objects in three.js.

${PAGES.things.text}`;
/** The frame, the pages of these names (all of them but the last when none are given) and the light. `apart`: the form of each thing is modelled in a request of its own. */
export const book = (names: string[] = Object.keys(PAGES).filter(n => n !== LAST && n !== BOOKISH), apart = false): string => [FRAME.replace('CALLS', [...Object.keys(PAGES).filter(n => names.includes(n)).flatMap(n => PAGES[n].calls), 'look', 'smoke', 'photo', 'solve'].join(', ')), ...Object.keys(PAGES).filter(n => names.includes(n)).map(n => (apart && n === 'things' ? LOOKS : PAGES[n].text)), LIGHT].join('\n\n');
/** The pages whose calls a program makes. */
export const pagesOf = (program: string): string[] => Object.keys(PAGES).filter(n => (n === 'parts' ? /\bparts\s*:\s*\[/.test(program) && /\bthing\s*\(/.test(program) : false) || PAGES[n].calls.some(c => new RegExp(`\\b${c}\\s*\\(`).test(program)));
