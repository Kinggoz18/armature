// The describing calls, as a model reads them: one page for the frame of a program, one for each family of things, one for light and camera.
// A build reads the frame, the light and the pages of what its scene needs, which it names first (described.ts). The page on shapes of its own is
// only given when it is asked for: as long as every model had it, small ones built a stool from a cylinder and a counter from a box beside calls that make both.
export const FRAME = `ARMATURE: you write one ES module that describes a scene; the harness builds it, frames it, lights it, measures it and shows it to you.
  export default async function (arm) {
    const { CALLS } = arm.sdk;
    ...
    photo({ of: subject, fill: 0.65 });
    await solve();
  }
Metres, the ground at y = 0. The viewer stands at +z and looks towards -z: +x is right, +z is nearer, -z is farther away. The back wall, the far end of a street, the wood behind the subject have a negative z; the subject is at 0, and nothing stands between it and the viewer. A thing faces +z, the viewer; facing: degrees turns it to its left. No canvas, renderer, loop or loader: the harness has them.
Describe, do not model. Everything in the scene is made by one of the calls below, and a few numbers and words become finished detail there. Give the numbers thought: they are what makes it this thing and no other. Every tool, machine, sign, pot or small object that no other call makes is a thing(), put together from its parts; no bare boxes or cylinders, no three.js.
What stands on something else is made after it and says on: 'its name' and at: [right, nearer] from the middle of its top; its height is found. Hands and paws hold what they are given. What is really in the air has air: true.
Colours are what things are by daylight; the hour and the light change them. Say '#rrggbb'.`;

export interface Page { /** What it is for, in a line. */ about: string; /** The calls of the kit it explains. */ calls: string[]; text: string }
export const PAGES: Record<string, Page> = {
  bodies: { about: 'animals and invented creatures on legs', calls: ['body'], text: `BODIES: body(id, spec) makes any animal or invented creature that stands on legs, with its flesh, eyes, coat and markings. It knows no species: what you say makes it one. Leave out what does not matter; every member has a default.
  const b = body('beast', {
    real: { body: 1.2, height: 0.75, tail: 0.4, weight: 38 },   // FIRST, the facts a reference book gives: nose to root of the tail, height at the shoulder, tail, in metres; weight in kg (an invented creature: what it would measure and weigh). Its chest, legs, neck and head follow from them, so it comes out right without the numbers below
    at: [0, 0, 0], on: log,           // on: only if it is not on the ground: the branch(), rock or table it stands on, made before it
    facing: 55,                       // 0 faces the viewer, 90 is a plain side view with the head to the right, -90 to the left; 40 to 65 shows an animal best
    pose: 'stand',                    // stand walk trot gallop leap sit crouch (stalking) rear graze (also drinks) lie (on its chest) side (flat on its flank, asleep) back (on its back; afloat where there is water) sit-up (upright on its haunches, forepaws free) swim; or { name: 'stand', raise: 'fore-left', by: 0.2 }
    hold: nut,                        // only if it holds something, made before it: between the forepaws when it sits up, lies or is on its back, else in its mouth; mouth: stick puts it into the mouth
    torso: { waist: 0.8, rump: 0, hump: 0, belly: 0, pitch: 0 },   // depth at the waist against the chest; rump higher (+) or lower (-) than the shoulder; a hump; a hanging belly; pitch: degrees nose up, 70 for one that stands upright like a meerkat. Without real also length 1.05, deep 0.46, wide 0.3, shares of the height, as all lengths below are
    neck: { rise: 40 },          // degrees it is carried above level; length: 0.35 and thick: 0.26 for one unlike others of its weight (0.65 a giraffe's)
    head: { muzzle: 0.5, snout: 0.6, stop: 0.4, jaw: 1, brow: 1, look: 'viewer' },   // muzzle: its share of the head's length, 0.3 a cat's flat face, 0.45 a bear's, 0.5 a dog's, 0.6 a cow's; snout: how thick its end is (0.5 pointed, 0.8 blunt, 1.1 square and heavy); stop: the step from forehead to muzzle; look: 'viewer' or [x, y, z] turns the head there, or give turn and nod in degrees
    mouth: 'closed',                                         // open (panting, calling), wide (roaring)
    ears: { shape: 'pointed', length: 0.14, wide: 0.1, out: 20 },    // pointed round leaf long hanging fan (broad sheets at the sides of the head, as an elephant's, length and wide 0.4 and more), or ears: 'none'; out: degrees from upright
    eyes: { color: '#8a5a1c', size: 1, pupil: 'round', side: 38 },   // size 1 for a dog, 1.6 for a cat, 0.7 for a bear; round slit bar all (all dark); side: 25 looks ahead like a hunter, 75 sideways like prey
    legs: { feet: 'paws', pairs: 2, fore: 1, sprawl: 0 },   // paws hooves cloven pads claws; pairs: 1 to 5; fore: 0.3 gives small arms, and the animal walks on its hind legs with its torso level (pitch 0 to 15), balanced by a thick tail; sprawl: 1 puts them out sideways like a lizard's
    tail: { length: 0.5, thick: 0.1, shape: 'brush', hold: 'down' }, // thin brush tuft hair stub thick (as heavy as the body it grows from), or 'none'; hold: down level up curled round (round: about the feet of one that sits)
    coat: { kind: 'fur', length: 0.05 },                             // fur (long) hair (short, close, as on a cow) wool bare scales
    color: '#9a7b52',
    paint: { belly: '#e8dcc6', back: '#5a4630' },                    // colours by place: back sides belly chest throat neck nape rump shoulders thighs legs socks (lower legs) feet tail tail-tip tail-under face crown forehead bridge muzzle chin cheeks eyes mask (a band across both eyes) eye-line (from the nose through the eye to the ear) tears (from each eye down to the mouth) brows (a spot over each eye) blaze (a stripe down the face) ears ear-tips ear-insides nose hooves claws
    pattern: { kind: 'spots', color: '#221a12', scale: 0.08, amount: 0.45 },   // stripes spots rosettes patches net mottle bands; or a list; on: ['back', 'sides'] keeps it to places: { kind: 'bands', on: 'tail' } rings a tail
    horns: { length: 0.3, thick: 0.05, curve: 'up', out: 35 },       // up back forward round branched (antlers)
    tusks: { length: 0.3 }, mane: { kind: 'hanging', length: 0.18, color: '#2a1c12' },   // hanging upright ruff (all round the neck and face)
    armour: { kind: 'scutes', size: 0.2, color: '#5a5a40', rows: 5 },   // scutes (overlapping plates down the back) plates (standing) spines ridge shell
    wings: { span: 3, color: '#7a2a20', hold: 'raised' },            // wings of skin: spread raised folded
    nose: 'leather',                                                 // leather, skin, or one that hangs, as an elephant's: { length: 0.9, thick: 0.14, hold: 'down' }
  });
b is one assembly; b.places.back, .withers, .head, .nose, .mouth, .neck, .chest, .rump, ['fore-foot-left'] ... are [x, y, z] where other things can be put. For a statue or a toy give material: mat.pbr({...}) with coat: 'bare'.
What makes which, as muzzle, snout; ears; the rest. Cat, lynx: 0.3, 0.75; pointed 0.18; pupil slit, size 1.5, side 28. Lion, tiger, leopard: 0.42, 1; round 0.09, out 48; thin tail (a lion: tuft and mane ruff). Wolf, dog: 0.5, 0.6, stop 0.35; pointed; brush. Bear: 0.42, 0.85; round 0.1, out 45; stub, claws, eyes 0.6. Otter, weasel, seal: 0.32, 0.95; round 0.06, out 70; thick tail, all-dark eyes. Badger, raccoon: 0.42, 0.6. Squirrel, mouse, rat: 0.32, 0.6; eyes all, 1.4, side 65; a squirrel's tail brush, thick 0.4, curled. Rabbit, hare: 0.35, 0.8; long 0.5; stub. Deer, antelope: 0.55, 0.65; leaf 0.18, out 65; cloven, coat hair, eyes side 70, nose skin. Goat, sheep: 0.54, 0.75; leaf, out 80; pupil bar; horns back or round. Cattle: 0.58, 1.1; leaf, out 88; tuft; horns out 60. Pig, boar: 0.58, 0.85, stop 0; leaf; nose skin. Lizard, crocodile, dinosaur: coat scales, ears none, tail thick, claws; armour where they have it.` },

  people: { about: 'people, dressed, in any pose: standing, sitting, at work, or a head and shoulders', calls: ['human'], text: `PEOPLE: human(id, spec) makes any person, dressed, in any pose. Say what you know of them (age, height, weight, sex, skin, hair, what they wear and do); what you leave out is what most have. Metres, kilograms, degrees, hair in centimetres. right and left are the person's own.
  const m = human('waiter', {
    at: [0, 0, 0], facing: 20,          // facing 0 looks at the viewer, 90 to the right, -90 to the left. at: 'armchair', the id of a chair made before, with pose: 'sit' puts them in it, turned as it is
    sex: 'female', age: 34, height: 1.68, weight: 61,   // 'girl' or 'boy' with its age is a child; build: 'athletic' (slim stocky frail)
    skin: 'light',                      // pale fair light medium olive tan brown dark deep, or a colour
    hair: { length: 'shoulder', color: 'dark brown', parting: 'left', wave: 0.3, curl: 0, volume: 0.5 },   // bald shaved cropped short medium bob shoulder long, or cm; curl: 0.9 is tight; sweep: back forward side up; tied: bun ponytail plait plaits pigtails; fringe: true; recede, grey: 0 to 1
    beard: 'full',                      // stubble short full long goatee moustache
    wear: [
      { kind: 'shirt', color: '#dfe3e6', pattern: { kind: 'stripes', color: '#334' }, sleeves: 'rolled' },
      { kind: 'waistcoat', color: '#2a2c33' }, { kind: 'trousers', color: '#2a2c33' }, 'shoes' ],
    pose: 'stand',                      // stand walk run sit kneel crouch lean; give arms and legs only to change it
    arms: { right: { reach: 'forward', bend: 80 }, left: { to: 'hip' } },   // to: hip thigh knee chest belly together pray elbow (arms folded) chin cheek head back pocket, or a point [x, y, z] of the scene; or reach: down forward out up back across, bend at the elbow; hand: relaxed fist flat point open
    legs: { left: { raise: 'back', by: 40, bend: 20 } },   // forward back out
    spine: { bend: 10, side: 0, twist: 0 }, head: { turn: 0, nod: 0, tilt: 0 },   // + is forward, to the person's left, down
    look: 'viewer',                     // or [x, y, z]: head and eyes turn there
    hold: { right: lantern },           // see HOLDING
    expression: 'calm',                 // smile grin laughing stern angry effort sad surprised thoughtful singing
    face: { jaw: 1, chin: 1, cheekbones: 1, cheeks: 1, brow: 1, lips: 1, nose: { length: 1, width: 1, bump: 0 }, eyes: { color: 'brown', size: 1 } }, freckles: 0,   // 1 is usual, 0.8 less, 1.2 more: change two or three
  });
HOLDING: hold is part of the spec, not a call. Make the thing first, at its own origin: the hand closes round its [0, 0, 0], its length runs along y. The arm goes where the use needs it, so give no arms for it:
  hold: { right: lantern },                               // carried, +y up; { part, points: 'forward' } turns its +y
  hold: { right: { part: pen, to: [0.1, 0.76, 0.4] } },   // its +y end touches that point (pen on paper); or to: 'mouth' (cup, flute) 'eye' 'ear' 'chin'
  hold: { left: { part: violin, to: 'chin' }, right: { part: bow, across: 'left' } },   // laid at a right angle over what the other hand holds (strings on its +z side)
  hold: { both: tray },   // a tray, box, ball or open book before the body; a spade or a broom that stands on the ground
TO WEAR: shirt blouse t-shirt vest jumper cardigan hoodie waistcoat jacket puffer blazer coat raincoat chef-jacket scrubs dress gown robe leotard overalls dungarees spacesuit (with its helmet, gloves, boots, pack) apron; trousers jeans shorts tights skirt; shoes boots trainers sandals slippers heels ballet barefoot socks; hat straw-hat cap flat-cap beanie toque hard-hat hood headscarf; glasses; belt braces tie bow-tie scarf shawl gloves; bag backpack.
Any may have color, material (cotton wool tweed denim knit silk velvet leather canvas nylon), pattern (stripes hoops check tartan dots flowers), fit (tight close regular loose), length (waist hip thigh knee calf ankle floor), sleeves (none short elbow rolled long wide), collar (crew v scoop shirt stand roll lapels hood), open (0 to 1), buttons, pockets, trim. Everybody is dressed: what is missing is filled in.
m is one assembly; m.places.eyes, .chest, .waist, .lap, ['head-top'], ['right-hand'], ['left-foot'] ... are [x, y, z].
A PORTRAIT: photo({ of: m, crop: 'bust' }) for head and shoulders, 'half' to the hips: the person is whole, the picture's edge cuts it.
Men are 1.76 and 78 kg, women 1.63 and 64; a child of ten 1.39 and 32; a chair seat is 0.45. At most three people in a scene.` },

  birds: { about: 'birds', calls: ['bird'], text: `BIRDS: bird(id, spec), not body(). It knows no species: your facts and colours make it one.
  const b = bird('bird', {
    real: { length: 0.47, span: 0.95, weight: 0.5, tail: 0.18 },   // FIRST, the facts a reference book gives: from the tip of the bill to the end of the tail, from wing tip to wing tip, the tail, in metres; weight in kg; for a long-legged or upright one its height; bill and leg if you know them. Body, head, neck, legs and wings follow: leave their numbers out below (shares of its body, breast to root of the tail)
    on: branch,                       // the part it sits or lands on (branch, post, wire, wall): its toes close round it; at: [x, y, z] picks the place on it. Without on, at is where it stands, swims or flies
    facing: 60,                       // 0 faces the viewer, 90 a side view, head to the right, -90 to the left; 30 to 65 is best
    pose: 'perched',                  // perched standing one-leg walking wading sitting swimming pecking calling sleeping; in the air: gliding flapping hovering diving landing
    upright: 44,                      // degrees the body is raised: 5 to 20 on the ground or on water, long-legged ones too; 45 on a twig, 75 an owl, 82 a penguin; bank: 25 leans a flying one
    body: { plump: 1 },               // 0.9 lean, 1.2 fat
    neck: { hold: 's' },              // length, thick;   hold: s up tucked forward down; hackles: 1 gives a cock's long neck feathers
    head: { look: 'viewer' },         // size: how long it is; wide, deep: against that, 0.86; look: 'viewer' or [x, y, z], or turn and nod in degrees; flat: 1 a broad flat face with both eyes in front, an owl's; brow: 1 stern
    bill: { shape: 'straight', deep: 0.08, color: '#3a3432' },   // straight down up hooked flat (duck) spoon bent (flamingo); color: one, or a list from root to tip; lower: another colour; open: 1; bristles: 1 at its root
    eyes: { color: '#241a14', size: 1 },             // ring: a colour round it
    legs: { feet: 'perching', color: '#5a4a40', feathered: 0.4 },   // feet: perching webbed wading talons running; feathered: 0.4 to the heel, 0.95 to the toes
    tail: { shape: 'round' },         // square round forked wedge fan streamers sickle (a cock's) train (long plumes; spread: 200 raises them in a wheel); spread: degrees; hold: degrees above level, if not in line with the back
    wings: { hold: 'folded', tip: 'rounded' },   // folded arched (raised over the back, a proud swan's) half spread (spread by itself in the air); tip: pointed rounded fingered flipper; breadth; beat: 1 raised, 0 level, -1 down
    color: '#8a7660',                 // all over, and then by place:
    paint: { breast: '#d8742a', belly: '#f0ece2' },   // upperparts underparts head crown forehead face cheek throat chin nape eye-stripe eyebrow moustache lores disc disc-rim neck collar breast breast-band belly flanks vent back shoulders rump wings coverts greater-coverts wing-bar flight primaries speculum wing-tips underwing tail tail-tip tail-edges tail-coverts undertail thighs crest
    fluff: 0.4,                       // 1 puffed up
  });
Only where it has them: crest: { shape: 'swept', length: 0.7, raise: 34, color } (swept plumes fan rays ears puff; its length in heads); comb: { height: 0.5, points: 5 }; wattle: { length: 0.5 }; bare: ['face'] (skin, no feathers); gloss: { on: ['head', 'back'], color: '#2a4ab0' } (shines in this colour from the side); pattern: { kind: 'bars', color: '#2a2018', size: 0.07, amount: 0.4, on: ['tail', 'flight'] } or a list (bars spots streaks scales speckles tips patches, eyes for a peacock's).
Never before nothing, but in its place:
  look.outdoor({ time: 'morning', haze: 0.35 }); land({ relief: 'level', cover: ['grass', 'meadow'] }); plants('tufts', { form: 'tuft', where: 'around', from: 1, to: 6 }); trees('wood', { leaf: 'broad', where: 'behind', from: 14, to: 60 });
It sits on: tree.perches[0], a rock, a post; wading or swimming it finds the depth of land({ water: { kind: 'pond', side: 'middle' } }).
b.places.head, ['bill-tip'], .back, .breast, ['tail-tip'], ['foot-left'] are [x, y, z].
What makes which: owl upright 70, head flat 1, hooked, talons, feathered 0.9. Eagle, hawk: hooked, talons, fingered. Crow upright 22, tail square. Duck, goose, swan: webbed, bill flat, tip pointed. Heron, stork, crane: wading. Flamingo: webbed, bent. Penguin: webbed, flipper. Cock: upright 30, running, sickle, comb, wattle, hackles 1. Parrot: upright 50, hooked, wedge.` },

  fish: { about: 'fish, sharks, whales and all that swims, and light under water', calls: ['fish'], text: `FISH, and all that swims: fish(id, spec), not body(). It knows no species: your facts and colours make it one; sharks, eels, rays, whales and seahorses too.
  const f = fish('fish', {
    real: { length: 0.6, weight: 3.5 },   // FIRST, the facts a reference book gives: nose to end of the tail in metres, weight in kg; depth: from back to belly, for a deep-bodied one; span: a ray's (an invented one: what it would). How deep and broad it is follows. Measures and places below are shares of its BODY: 0 the nose, 1 the root of the tail fin
    at: [0, 1, 0], facing: 70,        // at: its middle; 90 a side view, nose to the right, -90 to the left; 55 to 80 is best; pitch: degrees nose up; roll
    pose: 'swimming',                 // swimming turning still leaping upright (a seahorse) lying (on: a part)
    bend: 0.3,                        // how strongly the body bends as it swims, -1 to 1
    body: { full: 0.36, root: 0.1 },  // full: where it is deepest; root: depth where the tail begins; deep, wide: one against the other; belly: 1 a paunch; hump: 1 a high back; spikes: 0.06; rings: 34 bony rings; taper: 1 a thin hind part
    head: { length: 0.25, snout: 0.4 },              // snout: 0 pointed, 1 blunt; beak: 0.1 drawn out in front of it (a dolphin 0.06, a swordfish 0.35), beakDeep
    mouth: { at: 'front', size: 0.3, open: 0 },      // front up under (a shark, a ray); size: against the head; open: 0 to 1; teeth: 0 to 1
    whiskers: 4,                                     // only a carp's, a catfish's; or { count: 6, length: 0.2 }
    eyes: { size: 1, color: '#c8a850' },             // high: 0 at the middle of the side, 1 on top
    gills: 'cover',                                  // cover slits (sharks) none (whales)
    scales: { size: 0.03, shine: 0.55 },             // or 'none' for smooth skin
    fins: {                                          // at: where its root begins; length: of the root; height: how far it stands out; any of them 'none'
      dorsal: { at: 0.34, length: 0.34, height: 0.12, shape: 'rounded' },   // rounded pointed spiny sail ribbon (low and long, an eel's) veil (flowing) blade (thick, a shark's or a dolphin's)
      anal: { at: 0.66, length: 0.17, height: 0.1 }, pectoral: { height: 0.17 }, pelvic: { height: 0.12 },   // pectoral with shape 'wing', length 0.8, height 0.8 is a ray's wing; dorsal2: a second one behind
    },
    tail: { shape: 'forked', length: 0.22, height: 0.34 },   // forked crescent rounded square pointed veil fluke (level, a whale's) whip none; upper: 1.3 a longer upper half
    color: '#8c9aa0',                 // all over, and then by place, one running into the next:
    paint: { back: '#4a5a66', belly: '#eceae2' },    // back sides belly head face forehead snout cheek gill-cover throat chin lips eye-band back-line side-line belly-line tail-root front-half hind-half fins fin-tips dorsal anal pectoral pelvic tail tail-tips
    pattern: { kind: 'spots', color: '#2a2018', size: 0.05, amount: 0.4, on: ['back', 'sides'] },   // bars (across) stripes (along) spots patches net maze speckles eyespot; or a list; at: [0.27, 0.56, 0.9] puts bars just there, edge: a colour round them; on: 'fins' too
  });
f.places.head, .nose, .mouth, .back, .belly, ['tail-tip'] are [x, y, z]. school: { count: 40, spread: 1.5 } in the spec makes many small ones round at.
Under water, in place of look.outdoor: look.underwater({ water: 'pond' }): pond lake river reef 'open sea'. It lays its own bed at y = 0 with stones, plants or corals, the surface over it and the light: no land(), rocks() or plants() of yours. To change it: color, clear (how many metres one sees), light: 0.7, beams, surface (its height: 1.6 over a pond's bed, 7 over a reef), floor: 'none'. Put the fish between bed and surface, and the camera level with it or a little below, two or three of its lengths away.
What makes which: carp, koi: snout 0.4, dorsal at 0.36 length 0.38, whiskers 4, scales 0.04; koi are white with patches size 0.22. Clownfish: deep 0.44 wide 0.22, snout 0.75, dorsal spiny at 0.27 length 0.56, tail rounded, white bars edged black. Shark: snout 0.12, mouth under, scales none, dorsal blade at 0.38 length 0.14 height 0.14, pectoral height 0.26, tail crescent height 0.36 upper 1.3. Dolphin: beak 0.06, scales none, dorsal blade, tail fluke, no pelvic or anal. Whale: mouth 0.75, eyes 0.25, fluke. Eel: scales none, ribbon fins, tail pointed. Ray: pectoral wing, tail whip. Pike: full 0.5, dorsal at 0.74.` },

  insects: { about: 'insects, butterflies and spiders', calls: ['insect'], text: `INSECTS, and spiders: insect(id, spec), not body(). It knows no species: your numbers and colours make it one. Every measure but the facts is a share of its length; for a small one put the camera close. Leave out what this one does not have.
  const i = insect('insect', {
    real: { length: 0.03, span: 0.09 },   // FIRST, the facts a book gives: the front of the head to the end of the hind body, and from wing tip to wing tip (a spider: across its legs), in metres
    on: 'daisy',                      // what it stands on: the id of a part, or of one plants('daisy', { form: 'flower', at: [[0, 0]], height: 0.3, headSize: 0.06 }): it settles on the highest flower; at: [x, y, z] another place on it, or its place in the air
    facing: 50,                       // 0 faces the viewer, 90 a plain side view with the head to the right, -90 to the left
    pose: 'standing',                 // standing walking resting (wings spread flat) feeding flying; pitch: degrees nose up
    head: { length: 0.17, wide: 0.26 },                          // deep; nod: degrees it looks down
    thorax: { length: 0.3, wide: 0.3, deep: 0.26 },              // the middle, that carries legs and wings; shape: 'shield' a beetle's plate
    abdomen: { length: 0.53, wide: 0.32, deep: 0.27, shape: 'oval', rings: 6 },   // oval round long pointed waisted (on a thin stalk, a wasp's or an ant's); droop: degrees; sting: 0.08
    legs: { length: 0.85, thick: 0.036, pairs: 3 },              // pairs: 4 for a spider (length 1.9); hind: 2 long jumping ones; spines: 0 to 1; fur: 0 to 1
    eyes: { size: 1, color: '#1c100c' },                         // size: 2.2 for a dragonfly; count: 8
    antennae: { length: 0.5, shape: 'thread' },                  // thread club (a butterfly's) feather (a moth's) elbow (an ant's, a bee's) horns
    wings: { kind: 'clear', length: 0.95, breadth: 0.42, hold: 'folded', shape: 'narrow' },   // kind: clear (skin with veins) scaled (coloured, a butterfly's or moth's: length 1.4, breadth 1) shell (hard cases over folded wings, a beetle's); hold: spread raised (together over the back) folded roof (a moth at rest) open (cases lifted); shape: rounded pointed tailed narrow broad; pairs: 1 for a fly
    color: '#3a2c22',                 // all over, and then by place:
    paint: { thorax: '#2a2018', wings: '#e8a030' },   // head face collar thorax abdomen abdomen-tip belly shell legs knees feet antennae antenna-tips jaws fur wings hindwings wing-edges wing-tips wing-roots veins
    pattern: [{ kind: 'bars', color: '#f0b81c', amount: 0.4, on: ['abdomen'] }],   // on bodies and cases: bars (one to a ring) stripes spots speckles patches; on: ['wings']: veins (dark along them) edge (a border) edge-spots (a row in the border) eyes spots bars patches; at: [0.6, 0.7] puts an eye: from the front edge to the hind edge, and from the root to the rim; size, amount
    shine: 0.6,                       // of its shell; gloss: '#2a8a5a' a metal colour that slides over it
  });
Only where it has them: fur: { length: 0.08, on: ['thorax', 'abdomen'] } (in the colours under it, or color); jaws: { shape: 'pincers', length: 0.12, color } (pincers, antlers a stag beetle's 0.42, fangs a spider's); horn: 0.4; tongue: 0.5.
i is one assembly; i.places.head, .back, ['wing-tip-left'] ... are [x, y, z].
Real ones, to start from: honey bee length 0.014, thorax wide 0.36, abdomen wide 0.36, fur 0.05 on thorax, elbow antennae 0.3. Bumblebee 0.022, thorax wide 0.44, abdomen round wide 0.5, fur 0.1, collar and bars yellow. Butterfly 0.03, thorax wide 0.17, abdomen long wide 0.12, scaled wings length 1.4, club antennae, legs 0.6 thick 0.018, pattern veins, edge and edge-spots. Dragonfly 0.07, head 0.1 wide 0.17, thorax 0.2 wide 0.14, abdomen 0.7 wide 0.06 long rings 9, wings length 0.72 breadth 0.2 spread. Stag beetle 0.05, head 0.16 wide 0.3, thorax 0.24 wide 0.4 deep 0.24, abdomen 0.5 wide 0.42 deep 0.26, wings shell, antlers 0.42, elbow antennae, legs 0.95 thick 0.05. Ladybird 0.007, thorax 0.16 wide 0.5, abdomen 0.74 round wide 0.8 deep 0.74, shell with spots size 0.22 amount 0.2, legs 0.5. Ant 0.01, head 0.24 wide 0.24, thorax wide 0.15, waisted wide 0.3, elbow antennae 0.5. Spider 0.015, head 0.16, thorax wide 0.4, abdomen round wide 0.5 rings 0, fangs 0.16, fur 0.05.` },

  flowers: { about: 'flowers seen from close by: one, a bunch in a vase, a bed of them, with what comes to them', calls: ['flower'], text: `FLOWERS seen from close by: flower(id, spec) makes one, a bunch in a vase or a bed of them, fine enough to fill the picture: petals with veins and light through them. It knows no species: say how this one is built. (Flowers strewn over a meadow are land's and plants'.) Every member has a default for its form; leave out what this one has not.
  const f = flower('flower', {
    at: [0, 0],                       // [x, z] where it stands, each its own; on a pond it floats, its leaves round it
    form: 'rays',                     // rays (round a disc) rings (petals within petals) cup star (spread or bent back) trumpet bell (it hangs) spike (many small ones up the stem) umbel (many on stalks from one point) ball
    height: 0.35, size: 0.065,        // metres: to its top, and across the head (a spike: how long it is)
    open: 0.9, tilt: 38, facing: 0,   // 0 a bud, 1 wide open, 1.3 bent back; tilt: 0 looks up, 90 level, 150 hangs; facing 0 the viewer
    petals: { count: 22, rings: 1, width: 0.24, tip: 'round', curl: 0.1, cup: 0.35, ruffle: 0.05, color: ['#e8d9a0', '#f6f4ee'] },   // count: in each ring; width: a share of the length, 1.2 broader than long; tip: round pointed notched square fringed; curl: the ends bend back; cup: hollow across; color: one, or from root to tip
    disc: { size: 0.3, high: 0.35, color: ['#b98a1c', '#e0aa22'] },   // the middle, a share of the head; in a cup or star its seed pod
    stamens: { count: 6, length: 0.36, color: '#d9dcae', tips: '#8a4a1c' },
    crown: { length: 0.4, width: 0.4, color: '#ef9a12', ruffle: 0.5 },   // a trumpet in the middle of a star
    florets: { count: 60, form: 'lips', size: 0.014, nod: 60, color: '#7a68c0' },   // the small ones of a spike, umbel or ball, enough to cover it: star cup bell lips; size in metres; nod: 120 hang down; side: true all to one side
    stem: { thick: 0.004, bend: 0.25, hairs: true, thorns: true, color: '#5c7a34' },
    leaves: { shape: 'oval', length: 0.08, width: 0.5, count: 6, where: 'along', parts: 1, edge: 'toothed', color: '#4c6e2c' },   // oval long lobed round heart hand strap (blades from the ground); where: along pairs base; parts: leaflets to one leaf; false for none
    heads: 1, buds: 0,                // more of them on side shoots
    count: 1, spread: 0.2,            // a bed: so many within so many metres
  });
In a vase, jar or pot: make that first, then flower('roses', { in: 'vase', count: 5, height: 0.3, ... }), height above its rim; more kinds with the same in join them.
insect('bee', { on: f }) sits on it; f.places.head, .petal, .leaf (head-2 ...) are [x, y, z].
Real ones, to start from: daisy rays 0.2 high, size 0.04, petals 30 width 0.18, disc 0.36. Sunflower rays 1.7, size 0.3, petals 32 rings 2 pointed, disc 0.5 brown, leaves heart 0.2. Rose rings 0.6, size 0.1, petals 5 rings 8, open 0.55, leaves parts 5, thorns. Peony rings, size 0.15, petals 8 rings 9 ruffle 0.45. Tulip cup 0.45, open 0.3, leaves strap 3. Poppy cup, open 0.85, tilt 35, petals 4 width 1.25 ruffle 0.5, disc 0.17, stamens 70 length 0.17 black, hairs. Lily star 0.9, size 0.18, curl 0.9, heads 2 buds 2. Daffodil star, open 1, petals width 0.6, crown, leaves strap. Foxglove spike 1.3, size 0.5, florets 40 bell 0.045 nod 118 side true. Cow parsley umbel 1.0, florets 250 size 0.006, leaves lobed parts 9. Allium ball 0.8, florets 150 star 0.015.` },

  nature: { about: 'the land, near and far: ground and what grows on it, water, trees, plants, flowers, rocks, mountains', calls: ['land', 'trees', 'plants', 'rocks', 'branch'], text: `NATURE: land, trees, plants and rocks make a place out to the horizon, round a subject or as the subject. They stand on the land, clear of the subject and of the view to it. No species by name: your numbers and colours make it. Every member has a default: a few words make a place. Add look.outdoor.
  const ground = land({
    relief: 'rolling',               // round what stands in the middle: level rolling hills dunes; valley (slopes on both sides) gorge (rock walls on both sides) cliff (a wall of rock behind it) terraces, slope (rising behind it); headland (it stands ON the rock, whose face falls to a sea or a valley before it); edge (you look down from a brink). Or { kind, height, size, side, from }: metres high, metres from rise to rise, on which side, where it begins
    cover: ['grass', 'stones'],      // one, or two in patches: grass meadow (flowers in it) lawn heath moss leaves (fallen) needles earth mud sand snow gravel stones rock; or { kind: 'meadow', color: ['#667b38', '#8f944c'], height: 0.36, amount: 0.5, flowers: ['#fff', '#f2c832'], dry: 0 }
    rock: '#8b857b', bands: 0.25,    // steep places: a colour or two, how banded
    path: { wide: 1.5, kind: 'earth' },   // or along: [[x, z], ...]
    water: { kind: 'river', side: 'left', from: 5, wide: 9, waves: 0.2, clear: 0.5, color: '#1d4147' },   // lake pond river stream sea fall (with its cliff, pool and stream; height: 13) flood (terraces under water) puddles; waves: 0.6 breaks as surf; ice: true; from: metres from the middle to its edge; side: 'middle' for a pool to look at
    far: { kind: 'hills', height: 110, from: 380, snow: 0, forest: 0.6 },   // mountains hills mesas cliffs islands; left out, trees and hills in the haze come by themselves; 'none' for an empty horizon
  });
  trees('wood', {                    // a tree if at is given, else a wood
    leaf: 'broad',                   // broad needle palm bare
    crown: 'round',                  // round oval spreading flat (umbrella) column cone weeping open
    height: [9, 13], width: 8, bare: 0.2, density: 0.6, droop: 0.1,   // bare: share of the height without branches
    trunk: 0.4, stems: 1, bark: 'furrowed', barkColor: '#7a6754',     // metres thick; furrowed smooth papery (white) plates ringed
    season: 'summer',                // spring summer autumn winter; or color: '#5f8430' or a list
    leafShape: 'oval', leafSize: 0.1, blossom: '#f6cfdc', snow: 0, moss: 0,   // oval round long lobed hand heart
    where: 'behind', from: 12, to: 90, amount: 0.6,
  });
  plants('reeds', {
    form: 'reed',                    // flower tuft (grass, corn, rice) reed fern bush mushroom (flower: the colour of its spots) cactus rosette (agave) pads (on water) vine (on: part, climbs it)
    height: [1.5, 2.3], width: 0.7, stems: 13, density: 0.6, droop: 0.2, color: ['#76863f', '#98914f'],
    head: 'club', flower: '#5c3b22', headSize: 0.18, petals: 14,   // daisy cup bell spike ball umbel plume ear (wheat) club none; flower is its colour; cactus: arms: 2, ribs: 13
    rows: 1.6,                       // metres between rows, for a field
    where: 'shore', each: 0.5,
  });
  rocks('boulders', { shape: 'boulder', size: [0.3, 2], sharp: 0.5, tall: 0.7, color: '#8b857b', moss: 0.3, snow: 0, stack: 1, where: 'around', from: 3, to: 60 });   // boulder slab spire columns (basalt); sharp: 0 worn round, 1 broken
  branch('bough', { from: [-1.6, 1.1, 0], to: [1.5, 1.25, 0], thick: 0.12, bend: 0.2, moss: 0.4, twigs: 0.5, leaf: 'broad' });   // what somebody sits on (on: bough): it needs nothing under it; lying: true a fallen log, stump: true a stump
WHERE, for the three: at: [x, z] (or a list) sets single ones, built finely; else where, in the picture: left right sides near behind front, or around shore water path; from and to metres from the middle; count, or amount 0 to 1 of the space; each: metres apart; along: [[x, z], ...].
ground.at(x, z) is the height of the land. The .perches of a tree or rock are [{ at: [x, y, z] }]. The subject stands at the middle.
A picture of the place itself: photo({ of: 'land', lens: 30 }).
What makes a place: two covers in patches, something near, something farther, and light from the side (sun azimuth -60 or 60, elevation 20 to 40).
Real sizes: broad trees 8 to 20 high, birch-like oval 15 with bare 0.35 trunk 0.22, needle trees 12 to 30, palms 6 to 14, bushes 1 to 2.5, reeds 2, ferns 0.6, mushrooms 0.1, wheat 0.9 with each 0.2.` },

  flowers: { about: 'flowers seen from close by, a bunch in a vase, a flower bed', calls: ['flower'], text: `FLOWERS seen from close by: flower(id, spec) makes one, a bunch in a vase or a bed of them, fine enough to fill the picture: petals with veins and light through them. It knows no species: say how this one is built. (Flowers strewn over a meadow are land's and plants'.) Every member has a default for its form; leave out what this one has not.
  const f = flower('flower', {
    form: 'rays',                     // rays (round a disc) rings (petals within petals) cup star (spread or bent back) trumpet bell (it hangs) spike (many small ones up the stem) umbel (many on stalks from one point) ball
    height: 0.35, size: 0.065,        // metres: to its top, and across the head (a spike: how long it is)
    open: 0.9, tilt: 38, facing: 0,   // 0 a bud, 1 wide open, 1.3 bent back; tilt: 0 looks up, 90 level, 140 hangs, towards the side it faces (0 the viewer)
    petals: { count: 22, rings: 1, width: 0.24, tip: 'round', curl: 0.1, cup: 0.35, ruffle: 0.05, color: ['#e8d9a0', '#f6f4ee'] },   // count: in each ring; width: a share of the length, 1.2 broader than long; tip: round pointed notched square fringed; curl: the ends bend back; cup: hollow across; color: one, or from root to tip
    disc: { size: 0.3, high: 0.35, color: ['#b98a1c', '#e0aa22'] },   // the middle, a share of the head; in a cup or star its seed pod
    stamens: { count: 6, length: 0.36, color: '#d9dcae', tips: '#8a4a1c' },   // length: a share of the head
    crown: { length: 0.4, width: 0.4, color: '#ef9a12', ruffle: 0.5 },   // a trumpet in the middle of a star
    florets: { count: 60, form: 'lips', size: 0.014, nod: 60, color: '#7a68c0' },   // the small ones of a spike, umbel or ball: star cup bell lips (a hood and a lip); size in metres; nod: 120 hang down; side: true all to one side
    stem: { thick: 0.004, bend: 0.25, hairs: true, thorns: true, color: '#5c7a34' },
    leaves: { shape: 'oval', length: 0.08, width: 0.5, count: 6, where: 'along', parts: 1, edge: 'toothed', color: '#4c6e2c' },   // oval long lobed round heart hand strap (blades from the ground); where: along pairs base; parts: leaflets to one leaf; false for none
    heads: 1, buds: 0,                // more of them on side shoots
    count: 1, spread: 0.2,            // a bed of so many within so many metres; in: vase puts them in that part, and a second flower() with the same in joins them
  });
insect('bee', { on: f }) sits on it; f.places.head, .petal, .leaf, .stem (head-2 ...) are [x, y, z].
Real ones, to start from: daisy rays 0.2 high, size 0.04, petals 30 width 0.18, disc 0.36. Sunflower rays 1.7, size 0.3, petals 32 rings 2 pointed yellow, disc 0.5 dark brown, leaves heart 0.2 toothed. Rose rings 0.6, size 0.1, petals 5 rings 8, open 0.55, leaves parts 5 toothed, thorns. Peony rings, size 0.15, petals 8 rings 9 ruffle 0.45, open 0.8. Dahlia rings, petals 13 rings 9 width 0.4 cup 1.2, open 0.95. Tulip cup 0.45, open 0.3, leaves strap 3. Poppy cup, open 0.85, tilt 35, petals 4 width 1.25 ruffle 0.5, disc 0.17 green, stamens 70 length 0.17 black, hairs. Lily star 0.9, size 0.18, curl 0.9, heads 2 buds 2. Daffodil star, open 1, petals width 0.6, crown, leaves strap. Foxglove spike 1.3, size 0.5, florets 40 bell 0.045 nod 118 side true. Cow parsley umbel 1.0, florets 250 size 0.006, leaves lobed parts 9. Allium ball 0.8, florets 150 star 0.015.` },

  places: { about: 'buildings, streets, fences, steps and bridges; rooms and furniture', calls: ['building', 'street', 'fence', 'way', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted'], text: `PLACES. Whatever has walls or a roof is one building() call, domes and chimneys too; never boxes. c: a colour. Leave out what is not there. After //: other words.

INDOORS: room() first; it brings light, view and camera: no look, photo or camera.
  room({ size: [4.8, 4, 2.75], time: 'day', weather: 'clear', view: 'garden',   // wide, deep, high; viewer at +z; morning golden dusk night; rain snow; hills sea forest street city
    floor: { made: 'boards', color: c },   // parquet tiles stone carpet mats; colors: [c, c] chequers
    walls: { made: 'plaster', color: c, lower: { made, color } },   // paper panels boards brick stone tiles framed logs metal shoji; paper: pattern: stripes flowers leaves; lower: to the waist
    ceiling: 'plaster', trim: c,   // beams boards coffers sloped
    windows: [{ wall: 'left', along: 0, width, height, sill, kind, curtains: c }],   // along -1 to 1; curtains 'drawn' 'none'
    door: { wall, along }, fireplace: { wall, made: 'stone' }, alcove: { wall, along, width, shelves } })   // fireplace brick marble wood, iron: a stove
Each piece takes width, depth, height, made, color. With no place said it goes where people put it, chairs round the table. Or against: a wall, with along; at: [x, z], facing: degrees or an id; on: an id, 'sill', 'alcove'.
  table(id, { shape: 'rect', made: 'wood', legs: 'turned', chairs: 6, cloth: c, holds: [...] })   // holds plates: laid for a meal; round; planks painted marble glass; tapered trestle
  seat(id, { made: 'leather', back: { shape: 'square', height: 0.5 }, arms: 'rolled', tufted: true, cushions: [c] })   // velvet linen: round wing tub; wood: spindles ladder cross; back: 0 a stool, width: 2 a sofa
  shelf(id, { doors: 0.3, drawers, holds: [...], top: [...] })   // doors: share closed. Kitchen: counter: 'marble', sink, hob; range, stove, cooker: oven: true, made: 'iron'
  basin(id, { width: 1.7, made: 'enamel', stand: 'feet' })   // bath; china copper stone; pedestal; seat: 'wood', a toilet
  bed(id, { cover: c, pattern: 'quilted', throw: c })
  lamp(id, { kind: 'table', shade: c, lit: true })   // off by day; floor desk hanging chandelier wall candles string street
  rug(id, { shape, pattern: 'medallion', colors: [c] })   // stripes diamonds check
  hanging(id, { kind: 'picture', shows: 'sea', y })   // mirror clock scroll tools coats herbs; pans on the wall: 'pans'
  potted(id, { leaves: 'broad', pot: c })   // palm cactus
  stairs(id, { made: 'wood', spiral: true })
  holds: books plates bowls cups teapot jars bottles pans baskets papers fruit bread flowers clock tools toys

OUTDOORS, with look.outdoor and photo:
  building(id, { at: [x, z], facing: 0,   // at [x, y, z]: on a rise y high
    width: 8.5, depth: 6.5, storeys: 2, height: 2.8,
    walls: { made: 'brick', color: c },   // stone blocks plaster boards battens logs shingles framed adobe concrete glass metal open
    windows: { across: 3, sides: 2, size: [1, 1.5], shape: 'flat', kind: 'sash', panes: [2, 4], shutters: c, lit: 0.3 },   // round pointed; casement plain steel leaded paper stained slit
    door: { at: 0, made: 'panels', color: c, porch: 'hood', open: 0.5 },   // at -1 to 1; boards glass paper barn portcullis; gable columns veranda
    roof: { kind: 'gable', made: 'slate', color: c, pitch: 42, gables: 'sides' },   // hip gambrel mansard shed flat battlements spire cone dome onion pagoda; tiles shingles straw metal copper; ends: stepped bell coping
    trim: c, age: 0.35, green: 0.35, ground: 'grass',   // green above 0.6: ivy; earth gravel paving snow
    plan: 'round', corners: 'quoins', dormers, chimneys, smoke, balcony, clock, bridge, snow: 0.7, ruin: 0.6, shop: { sign, awning: [c, c] }, arcade, buttresses, towers: [{ at: 'front-left', plan, width, storeys, roof }], wings: [{ side: 'left', width, depth }] })
  street(id, { houses: 10, sides: 2, house: {...}, colors: [c], road: 'cobbles', width: 5,
    rails: true, washing: 3, bunting: 4, trees: 4, parked: 2, end: {...} })   // no two alike; brings its camera. sides: 2 runs along z; width: 22 and end: a square; sides: 1, a row along x
What stands in it takes in: its id, along and side, -1 to 1 (near to far, left to right): vehicle('tram', { in: 'lane' })
  fence(id, { points: [[x, z], ...], made: 'stone', height, gate: 0.5 })   // brick pickets boards rails iron hedge
  way(id, { points, made: 'cobbles', width: 2 })   // flags rails; arches: 2 a bridge
moves: true on any of these (door, gate, shutters too): what can move does.` },

  buildings: { about: 'whole buildings worked out, to start from: mill, church, barn, keep, ruin, tower block, glass house, temple, cabin, whatever stands on legs or columns', calls: ['building'], text: `MORE PATTERNS for building()
Whatever has walls or a roof is ONE building() call, silo, bandstand or palace: its towers, domes, crosses, clocks, chimneys, legs and snow are members of it, never shapes or thing()s set on it. Take the pattern nearest in SHAPE and change its numbers, colours and parts; leave out the rest. Metres; height is one storey's, or a list from the ground up. A tower stands on the ground with its own storeys; what it or a wing does not say, it takes from the house. facing: 25 shows two sides.
round, leaning in, sails: windmill { plan: 'round', width: 7, taper: 0.4, storeys: 4, walls: { made: 'plaster', color: 'white' }, windows: { across: 2, size: [0.8, 1.1] }, door: 'boards', roof: { kind: 'dome', made: 'shingles' }, sails: true }; a water mill: wheel: { side: 'right' }
long, a tower before it: church { width: 8, depth: 15, storeys: 1, height: 5.6, walls: 'stone', windows: { across: 0, sides: 4, size: [1.1, 2.9], shape: 'pointed', kind: 'leaded' }, door: 'none', roof: { kind: 'gable', pitch: 50, gables: 'front' }, buttresses: true, towers: [{ at: 'front', width: 4.6, storeys: 4, height: 3.8, clock: true, door: { made: 'boards', shape: 'pointed' }, roof: { kind: 'spire', made: 'shingles', finial: 'cross' } }] }
wide roof, big doors, a silo: barn { width: 11, depth: 17, storeys: 1, height: 4.2, walls: { made: 'battens', color: '#8f3a2c' }, trim: 'white', windows: { across: 2, sides: 4, gable: 'loft' }, door: { made: 'barn', width: 3.4, height: 3.4 }, roof: { kind: 'gambrel', made: 'shingles', gables: 'front' }, towers: [{ at: 'back-left', plan: 'round', width: 4.4, storeys: 3, height: 3.6, walls: 'concrete', windows: 'none', roof: { kind: 'dome', made: 'metal' } }] }
corner towers: keep { width: 13, depth: 12, storeys: 4, height: 3.8, walls: 'stone', windows: { across: 3, sides: 3, size: [0.7, 1.5], shape: 'round' }, door: { made: 'boards', shape: 'round', width: 2, height: 3 }, roof: 'battlements', towers: ['front-left', 'front-right', 'back-left', 'back-right'].map(at => ({ at, plan: 'round', width: 5, storeys: 5, windows: 'slit' })) }
fallen in: abbey { width: 10, depth: 24, storeys: 1, height: 10, walls: 'blocks', windows: { across: 1, sides: 6, size: [1.7, 5.6], shape: 'pointed' }, roof: { kind: 'gable', pitch: 50, gables: 'front' }, buttresses: true, ruin: 0.55, green: 0.6 }
tall and plain: office { width: 24, depth: 18, storeys: 14, height: [5, 3.7], walls: { made: 'glass', color: '#8d979c' }, roof: 'flat', door: 'glass', ground: 'paving' }
all of glass: greenhouse { width: 6, depth: 14, storeys: 1, height: 2.6, walls: { made: 'glass', color: 'white' }, trim: 'white', roof: { kind: 'gable', made: 'glass', pitch: 35, gables: 'front' }, door: 'glass', foot: { height: 0.6, made: 'brick' } }
a dome in the middle: mosque { width: 18, depth: 18, storeys: 1, height: 8, walls: { made: 'blocks', color: '#d8c8a4' }, windows: { across: 4, sides: 4, size: [1.2, 3.2], shape: 'pointed' }, door: { made: 'boards', shape: 'pointed', width: 2.6, height: 4.6 }, roof: 'flat', towers: [{ at: 'middle', plan: 'round', width: 12, storeys: 1, height: 11.5, windows: { across: 8, size: [0.9, 1.6], sill: 8.8 }, roof: { kind: 'dome', finial: 'spike' } }, { at: 'front-left', plan: 'round', width: 2.4, storeys: 5, height: 4.4, windows: 'slit', roof: 'cone' }] }
a roof to each storey: pagoda { width: 9, depth: 9, storeys: 5, height: 3, walls: 'framed', trim: '#8f2f22', windows: { across: 3, sides: 3, kind: 'paper' }, door: 'paper', roof: { kind: 'pagoda', made: 'tiles', color: '#5a6a64' } }
of logs, a veranda: cabin { width: 8, depth: 6, storeys: 1, walls: 'logs', windows: { across: 2 }, door: { made: 'boards', porch: 'veranda' }, roof: { made: 'shingles', pitch: 38 } }
up on legs: tank { plan: 'round', width: 6, storeys: 1, height: 4.6, walls: 'boards', windows: 'none', door: 'none', roof: { kind: 'cone', made: 'metal', pitch: 28 }, legs: { height: 9, made: 'steel' } }; a hut: legs: 2
open sides: pavilion { plan: 'eight', width: 8, storeys: 1, height: 3, walls: { made: 'open', rail: true }, foot: { height: 0.8 }, roof: { kind: 'cone', made: 'metal' } }; a canopy: wings: [{ side: 'front', height: 4.6, walls: 'open', roof: 'flat' }]
on columns: temple { width: 14, depth: 26, storeys: 1, height: 8.5, walls: { made: 'open', posts: 'stone' }, foot: { height: 1.2 }, roof: { kind: 'gable', made: 'tiles', pitch: 15, gables: 'front' } }; before a house: wings: [{ side: 'front', height: 7, walls: 'open', roof: 'gable' }]` },

  vehicles: { about: 'whatever goes on wheels: cars, lorries, trams, trains, carts, bicycles', calls: ['vehicle'], text: `VEHICLES: vehicle(id, {...}) makes whatever goes on wheels, finished to its lamps and seats, as one assembly (body() makes animals). Metres; but places ALONG it are shares, 0 its front and 1 its back, and the heights in its side line are shares of the whole height.
  const v = vehicle('saloon', {
    length: 4.3, width: 1.7, height: 1.45, clearance: 0.2, facing: 0,    // photo({ of: it, side: 40, height: 12, fill: 0.9 })
    paint: 'cream', second: 'dark green', roof: 'white', trim: 'chrome',  // second: below the waist
    wheels: { diameter: 0.62, width: 0.17, rim: 'steel', tyre: 'road' }, // rim steel alloy wire wood solid rail; tyre road lugs smooth whitewall; spokes
    axles: [0.18, 0.78],                                                 // or [{ at: 0.13, diameter: 0.7, width: 0.16, track: 1.2, twin: true }, ...] when they differ
    body: { nose: 0.55, bonnet: 0.66, screen: [0.29, 0.4], roof: 1, rear: [0.7, 0.86], boot: 0.66, waist: 0.65, round: 0.5, soft: 0.5, wings: 0 },
    doors: 4, windows: { panes: 2, to: 1 }, lamps: { style: 'round', size: 0.17 }, grille: { shape: 'rect', style: 'bars' }, bumper: 'blade', interior: 'red leather', dirt: 0, wear: 0 });
SIDE LINE (member body), from front to back: heights of nose and bonnet; screen: where the windscreen starts and where it reaches the roof; rear: where the roof ends and where the rear window meets the boot; height of the boot. screen: [0.01, 0.04] is flat-fronted, rear: [0.98, 1] square-backed. round and soft 0 to 1, wings 0 to 1 swell over the wheels; open: true has no roof; from, to: the part of the length it covers; cabin: false is only an engine cover. doors: 4 or [{ at: 0.1, width: 1, style: 'folding', glass: true }]; lamps round square slit; grille rect oval arch shield with bars slats mesh; bumper blade bar moulded tube.
PATTERNS to change (other members as above):
  van { length: 4.7, width: 1.85, height: 2.15, body: { screen: [0.02, 0.12], rear: [0.98, 1], waist: 0.52, soft: 0.6 }, windows: { to: 0.36 } }
  lorry { length: 7, width: 2.4, height: 3.2, wheels: { diameter: 1 }, axles: [0.13, { at: 0.76, twin: true }], body: { to: 0.27, screen: [0.01, 0.05], roof: 0.8 }, box: { from: 0.3, style: 'planks' } }; instead of box (panels planks ribs slats canvas): bed: { from: 0.3, sides: 0.4 }, tank, or a bed with canopy: { from: 0.28, posts: 4 } and what lies on it, parts: [{ part: 'case', on: 'bed top', at: [0, 0], size: [0.42, 0.3, 0.6], row: 3, rows: 4, material: 'red plastic' }]
  bus { length: 10, width: 2.5, height: 3, body: { screen: [0, 0.02], rear: [0.98, 1], waist: 0.5 }, windows: { panes: 7 } }; a double-decker height: 4.4, waist: 0.3, windows: { panes: 6, rows: 2 }; a tram also has wheels: { rim: 'rail' }, rails: true
  tractor { length: 3.1, width: 1.8, height: 1.5, axles: [{ at: 0.13, diameter: 0.7, width: 0.16, track: 1.2 }, { at: 0.75, diameter: 1.35, width: 0.34, track: 1.4, tyre: 'lugs' }], body: { cabin: false, to: 0.58, width: 0.52, low: 0.92, nose: 0.86, bonnet: 0.93 }, engine: { at: [0.3, 0.72] }, exhaust: { height: 1.9 }, mudguards: { style: 'flat', axles: [2] }, seat: { at: [0.76, 1.28], style: 'pan' }, steering: { at: [0.63, 1.32] } }
  steam engine { length: 8.6, width: 2.5, height: 3.7, trim: 'brass', wheels: { rim: 'rail', diameter: 1.2 }, axles: [0.24, 0.42, 0.6], boiler: { from: 0.03, to: 0.66, diameter: 1.45, up: 2.05 }, body: { from: 0.66, to: 0.86, low: 1.3, doors: 0 }, deck: { height: 1.3, material: 'matt black' }, rods: true, rails: true }
  cart { wheels: { rim: 'wood', diameter: 1.1 }, axles: [0.7], bed: { from: 0.4, low: 1, sides: 0.4 } }
  bicycle { length: 1.7, height: 1, frame: 'diamond', fork: true, bars: 'drop', saddle: 'racing', cranks: true }; or frame step, bars flat or swept, saddle sprung; basket: 'front', mudguards: true
  motorcycle { length: 2.1, height: 1.1, wheels: { diameter: 0.64, width: 0.1, rim: 'wire' }, frame: 'cradle', engine: 'single', petrol: true, fork: true, bars: 'swept', saddle: 'long', mudguards: true, exhaust: true }
  scooter { length: 1.75, height: 1.05, wheels: { diameter: 0.43, width: 0.09 }, shield: true, fork: 'link', bars: 'swept', saddle: { style: 'long', material: 'brown leather' }, mudguards: { axles: [1] }, body: { from: 0.47, cabin: false, width: 0.44, low: 0.2, nose: 0.6, bonnet: 0.55, round: 1, soft: 1 } }
parts: [...] fits any part of thing(), on: 'body top' or 'box left'. v.moves['wheel-1-left'].rotateX(a) rolls a wheel.` },

  craft: { about: 'whatever floats or flies on wings: boats, ships, aeroplanes', calls: ['boat', 'aircraft'], text: `BOATS: boat(id, {...}) makes whatever floats, as one assembly. Metres; places along it are shares, 0 its bow and 1 its stern.
  const b = boat('yawl', {
    length: 7.5, beam: 2.4, draft: 0.8, sheer: [1.1, 0.7, 0.85],   // draft: how deep it lies; sheer: its rail above the water at bow, middle and stern
    bow: 'raked', stern: 'transom', section: 'round',              // bow raked plumb spoon clipper flat; stern transom double counter round; section round vee flat
    hull: 'white paint', below: 'dark red', stripe: 'white', rail: 'varnished teak', planks: true, wear: 0.2,   // below: under water; planks: false for steel
    deck: 'teak', cabin: { from: 0.42, to: 0.62, height: 0.6, width: 1.5, material: 'white paint', windows: 'portholes' },   // or windows: 3
    mast: { at: 0.36, height: 8 }, sails: { style: 'gaff', material: 'tan canvas' }, jib: true, name: 'ANNA' });
OPEN boats: open: true instead of deck, with seats: 3 and oars: true. WORKING boats: cabin may be a list, and one inside another stands on top of it: [{ from: 0.3, to: 0.64, height: 2.2, material: 'varnished teak' }, { from: 0.31, to: 0.45, height: 2.2 }]; funnel: { at: 0.55, height: 3, band: 'red paint' }; fenders: 'tyres'; mast: [{ at: 0.4, height: 7 }, { at: 0.82, height: 4 }] without sails. sails gaff bermuda lug lateen square furled. parts: [...] fits the parts of thing() to it, on: 'deck top' or 'cabin top'.
It floats at its depth where there is water: look.outdoor({ time: 'morning', ground: { kind: 'water' } }) first; without water it stands on chocks. facing 0 has the bow towards the viewer; photo({ of: it, side: 50, height: 8, fill: 0.85. })
Real sizes: rowing boat 3.9 x 1.45, sheer [0.7, 0.45, 0.6]; dinghy 4.5 x 1.7, mast 6; fishing boat 12 x 4, draft 1.5, sheer [2.4, 1, 1.4], house 2.3 high; tug 18 x 5.4, draft 1.9, sheer [2.9, 1.3, 1.7], bow plumb, stern counter; longship 18 x 3.8, double, section vee; barge 20 x 4.5, bow flat, section flat.
AIRCRAFT: aircraft(id, {...}) makes whatever flies on wings, as one assembly. Metres; 0 is its nose and 1 its tail.
  const a = aircraft('trainer', {
    length: 7, span: 9, thick: 0.95, wings: { count: 2, chord: 1.4 },     // thick: of the fuselage; count 2 has struts and wires; one pair: { place: 'low' | 'mid' | 'high' | 'parasol', chord, taper: 0.55, sweep: 0, dihedral: 5 }
    paint: 'dark blue paint', second: 'yellow paint', stripe: true,         // second: fin, engine cowl, spinner, stripe; 'cream canvas' shows its ribs
    nose: 'radial', propeller: { blades: 2 }, cockpit: { style: 'open', seats: 2 }, gear: 'wheels' });   // nose radial inline pointed round jet; cockpit open bubble glazed flush; gear wheels nosewheel floats skids up
In the air: flying: 40 (metres up), bank: 15, pitch: 5, with look.outdoor(). a.moves.propeller turns with rotateZ.
Real sizes: biplane 7 x 9; single-seat monoplane 8.8 x 11.3; bush plane 8 x 12, place high; glider 7 x 17, nose pointed, propeller false; airliner 33 x 34, thick 3.9, nose jet, engines 2, windows 26.` },

  things: { about: 'made objects: tools, machines, instruments, lamps, pots, toys', calls: ['thing'], text: `THINGS: thing(id, { parts: [...] }) makes any made object, from teapot to typewriter, as one assembly. You say its parts and where each goes; each comes finished. Sizes are metres.
  look.studio({ background: '#d8d7d3' });   // the light and ground for one thing by itself; light: 'soft' | 'hard' | 'low'
  const t = thing('kettle', { facing: 20, metal: 'brass', material: 'copper', wear: 0.3, parts: [       // metal: its small metal parts; wear 0 new to 1 old
    { part: 'vessel', id: 'pot', width: 0.21, height: 0.14, profile: [[0.88, 0], [1, 0.05], [1, 0.3], [0.9, 0.62], [0.6, 0.9], [0.5, 1]] },   // [radius, up], shares
    { part: 'spout', on: 'pot right', at: [0, -0.2] }, { part: 'lid', on: 'pot top', knob: 'brass' }, { part: 'handle', style: 'bail', on: 'pot top', size: 0.17 } ] });
  photo({ of: t, side: 30, height: 14, fill: 0.85 });
PLACE: on: '<id> <face>', faces front back left right top bottom, and end or start of a tube or cast. at: [across, up] from -1 to 1 as you look at that face: [0, 0] its middle, [1, 1] its upper right corner. size: its width, or [w, h]. Copies: row: 5, rows: 3; around: 8; mirror: true; at: 'corners'. roll, tilt, turn: degrees. What a post holds out goes on its front or side at a height: on: 'post front'.
MAIN PARTS come first; without on they stand on the ground, at: [x, y, z]. vessel (anything round and turned) { width, height, profile, solid: true for a post or knob, lie: true to lay it down, sides: 6, fill: { color, level } }; case { size: [w, h, d], edge, corner 0 to 0.5, shape: box slope (its front leans back) arch oval taper soft (a bag, a cushion), layers: [{ to: 0.2, material }, ...], plinth, cornice, feet, screws, open }; cast (a curved arm, neck or stand) { path: [[x, y, z], ...], thick: [[w, h] at each point], square 0 to 1 }; tube (pipe, rail, wire frame) { path, thick, bend, section: round flat square }; ball { width }.
FITTINGS, with the styles they have: knob (fluted knurled plain pointer ball pull crown), button, switch (toggle rocker lever), keys { letters: ['QWERTYUIOP', 'ASDFGHJKL'] } (round square piano), dial (gauge clock compass finger scale) { from, to, value, time, text, paper }, screen, lens, lamp, bulb { lit }, window, grille (bars slats mesh holes cloth louvres), drawer, handle (bail bar strap ear ring stick), hinge, latch, wheel { spokes }, crank, gear, spring, screw, foot, leg (taper turned hairpin cabriole tube; reaches the ground; around: 3, splay: 20 for a tripod), plate, label { text, sub }, text, ornament, ring round a vessel (bead band groove knurled), pad, cord { from: 'box back', to: [x, y, z], coil }, chain, strap { wide, buckle }, stitch, guard, spout, lid (dome flat screw cork stopper), tap, antenna, horn { long, petals }, roller { paper }, spool, disc, needle, blades (fan propeller), bell, strings { to, frets }.
PATTERNS to change:
  telephone: case shape 'slope' size [0.2, 0.12, 0.2]; dial style 'finger' on its front, size 0.12; cast on its top with path [[-0.11, 0.01, 0], [-0.1, 0.045, 0], [0, 0.06, 0], [0.1, 0.045, 0], [0.11, 0.01, 0]], thick [[0.055, 0.055], [0.036, 0.034], [0.026, 0.028], [0.036, 0.034], [0.055, 0.055]]; cord
  radio: case size [0.3, 0.19, 0.12] corner 0.3; grille 'cloth' on its front at [-0.42, 0] size [0.14, 0.14]; dial at [0.5, 0.26] size 0.09; knob at [0.5, -0.6] size 0.025 row 2
  desk lamp: vessel solid width 0.16 height 0.03; tube path [[0, 0.03, 0], [0, 0.3, -0.1], [0, 0.42, 0.05], [0, 0.36, 0.14]] thick 0.012; horn and bulb on 'tube end', size 0.14 long 0.12 and size 0.05
  machine with an arm: case 'bed' size [0.4, 0.05, 0.17]; cast 'arm' on 'bed top' at [0.72, 0], path [[0, 0, 0], [0, 0.1, 0], [-0.03, 0.18, 0], [-0.13, 0.2, 0], [-0.24, 0.19, 0], [-0.28, 0.16, 0], [-0.28, 0.09, 0]], thick [[0.1, 0.11], [0.07, 0.08], [0.07, 0.07], [0.055, 0.055], [0.05, 0.05], [0.055, 0.06], [0.045, 0.05]]; wheel on 'arm right' at [0, 0.5] size 0.12; needle on 'arm end' long 0.07
  table: case size [1.2, 0.04, 0.7] at [0, 0.7, 0]; leg on its bottom at 'corners'
MATERIALS are words, colour and age before the kind: 'worn brass', 'dark green enamel', 'red leather', 'frosted glass'. steel chrome nickel gold brass copper bronze aluminium iron rust, enamel paint lacquer matt hammered, bakelite plastic ivory rubber, porcelain stoneware terracotta marble, oak walnut mahogany pine ebony teak, leather suede cloth canvas velvet braid rope, cork paper glass. Any part takes material and color. t.moves.<id> turns about its own axle.
MORE PATTERNS for thing(): take the one built most like yours and change it.
Read \`bell 'left' on 'top' size .04 mirror\` as { part: 'bell', id: 'left', on: 'top', size: .04, mirror: true }; what is in brackets stands beside parts; turned is a vessel with solid: true. mirror: the same on the other side, with all that is on it. lie: true lays a vessel on its side, lie: 'front' points it at the viewer, upright: true stands it against an arm. outline: the right half of a case's front.
  typewriter (metal 'nickel', material 'black lacquer'): case shape 'slope' size [.3,.12,.3] feet 'rubber'; keys on 'front' at [0,-.05] size [.25,.1] letters ['QWERTYUIOP','ASDFGHJKL','ZXCVBNM']; roller on 'top' at [0,.35] size [.3,.05] paper; switch style 'lever' on 'top' at [-.95,.4] size .05
  alarm clock (metal 'nickel'): turned lie 'front' width .12 height .06 material 'green enamel'; dial style 'clock' on 'front' size .112 time '10:09'; bell on 'top' at [.45,0] size .045 mirror; handle style 'bail' on 'top' size .05; leg style 'tube' on 'bottom' at 'corners' inset .4 size .012 splay 14
  microscope (metal 'brass', material 'black lacquer'): case size [.13,.025,.17]; cast 'arm' on 'top' at [0,.6] path [[0,0,0],[0,.1,-.03],[0,.2,-.02],[0,.24,.02]] thick [.04,.034]; turned 'tube' on 'arm end' upright width .036 height .2 material 'brass' profile [[.3,0],[.75,.14],[1,.2],[1,.72],[.8,.74],[.8,1]]; case 'stage' on 'arm front' size [.1,.008,.09]; knob style 'knurled' on 'arm right' at [0,.3] size .036 mirror
  floor fan (metal 'chrome', material 'mint enamel'): turned width .08 height .07; leg style 'tube' on 'bottom' around 3 size .05 long .45 splay 28; turned 'post' on 'top' width .025 height .35; turned 'motor' on 'post top' lie 'front' tilt 10 width .1 height .14 profile [[.4,0],[1,.4],[1,.8],[.7,1]]; blades on 'motor front' size .38 count 4 tall .03; guard on 'motor front' size .44 tall .12 wires 36
  swivel chair (metal 'chrome', material 'green leather'): case shape 'soft' size [.5,.12,.5]; case shape 'soft' on 'back' at [0,1] size [.46,.55,.1]; turned 'post' on 'bottom' width .07 height .3 material 'chrome'; cast 'spoke' on 'post bottom' around 5 path [[0,0,0],[0,-.03,.28]] thick [.045,.03] material 'chrome'; ball on 'spoke end' width .05 material 'rubber'; tube 'arm' on 'right' path [[0,0,0],[.06,0,0],[.06,.2,0]] thick .025 mirror; case on 'arm end' size [.06,.03,.25]
  concertina (metal 'nickel', material 'rosewood'): case size [.12,.17,.17] pleats 10 material 'black leather'; case 'end' on 'right' size [.17,.17,.06] corner .3 mirror; button on 'end right' row 3 rows 4 size .01 material 'ivory'
  guitar (metal 'nickel', material 'ebony'): case size [.38,.5,.1] material 'spruce' outline [[0,0],[.55,.01],[.95,.16],[.95,.36],[.66,.6],[.7,.8],[.42,.97],[0,.99]]; disc on 'front' at [0,.18] size .1; cast 'neck' on 'front' at [0,.42] path [[0,0,0],[0,.5,0]] thick [.055,.024] square 1; case 'head' on 'neck end' size [.075,.17,.016]; knob style 'wing' on 'head right' rows 3 size .04 mirror; case 'bridge' on 'front' at [0,-.5] size [.16,.022,.01]; strings on 'neck front' at [0,.97] to 'bridge front' frets 18
  axe in a log (material 'ash'): turned width .34 height .28 material 'oak'; cast on 'top' at [-.2,0] path [[0,-.03,0],[0,.06,0],[0,.16,0]] thick [[.15,.002],[.08,.02],[.06,.036]] material 'dark steel'; cast on 'top' at [-.2,0] path [[-.05,.12,0],[.05,.12,0],[.3,.2,0],[.55,.22,0]] thick [.034,.026]
  tin robot (metal 'chrome', material 'blue enamel'): case size [.12,.13,.08]; dial on 'front' at [0,.2] size .05; case 'head' on 'top' size [.075,.06,.06]; lamp on 'head front' at [.4,.2] size .02 mirror; turned 'leg' on 'bottom' at [.5,0] width .035 height .09 mirror; case 'shoe' on 'leg bottom' size [.045,.022,.075] material 'red enamel'; tube 'arm' on 'right' at [0,.7] path [[0,0,0],[.03,0,0],[.035,-.08,.02]] thick .018 mirror; ball 'hand' on 'arm end' width .03
  suitcase (metal 'brass', material 'brown leather'): case size [.6,.4,.18] corner .2 edge .2 seam .6; strap on 'front' at [.6,0] size [.05,1.2] wide .035 buckle .4 mirror; handle style 'strap' on 'top' size .16; latch on 'front' at [.3,.2] size [.03,.045] mirror
  scales (metal 'brass', material 'brass'): turned width .17 height .03; turned 'post' on 'top' width .05 height .3 profile [[1,0],[.3,.1],[.24,.5],[.5,.97],[.3,1]]; cast 'beam' on 'post top' path [[-.18,0,0],[0,.012,0],[.18,0,0]] thick [.008,.022,.008]; vessel 'pan' on 'beam end' hang .18 width .13 height .02 mirror` },

  shapes: { about: 'bare boxes, cylinders, melted masses and strands, for the rare thing that no call and no thing() can make', calls: ['part', 'geo', 'mat'], text: `SHAPES of your own, when no call above describes the thing: part(id, shape, material, { at: [x, y, z], yaw: degrees }) puts one in the scene; assembly(id, [parts]) makes several one object. Shapes, centred on themselves, h upright: geo.box(w, h, d, { radius }), geo.cylinder(r, h) (rotateZ(Math.PI / 2) lays it along x), geo.frustum(rTop, rBottom, h), geo.cone(r, h), geo.sphere(r), geo.capsule(r, h), geo.torus(R, r), geo.lathe([[radius, y], ...]) turned about its axis, geo.extrude([[x, y], ...], depth), geo.tube([[x, y, z], ...], r), geo.subtract(a, b), geo.union(a, b), geo.merge(a, b, ...). They have three.js's rotateX, rotateY, rotateZ, translate, scale (radians); part() itself turns only about the vertical.
Soft things: geo.form([{ path: [[x, y, z], ...], r: [radius at each] }, { at: [x, y, z], size: [half x, half y, half z], turn: [degrees] }, ...], { color, cell }) melts masses into one skin; mirror: true repeats one at -x, cut: true carves it out. geo.strands([{ path, r: [...], color }]) is wire, rope, hair, grass.
MATERIALS: mat.surface(kind, { color, scale, relief }) with kinds roof-tiles shingles thatch plaster brick blocks stone-wall concrete planks bark paving cobbles gravel sand earth grass rock foliage water metal skin leather cloth hair; mat.pbr({ color, roughness, metalness, clearcoat, emissive, emissiveIntensity, opacity, transmission }); mat.preset('oak' | 'walnut' | 'brass' | 'steel' | 'glass' | 'ceramic' | 'rubber' | 'fabric' ...).` },

};

export const LIGHT = `LIGHT, one of these: look.outdoor({ time: 'day' | 'morning' | 'golden' | 'overcast' | 'dusk' | 'night', sun: { azimuth: -40, elevation: 35 }, clouds: 0.3, haze: 0.3, ground: { kind: 'grass' } }) for a scene outside (sun azimuth: 0 behind the viewer, -40 from the left, 180 facing the viewer); look.studio({ background: '#d8d7d3', light: 'soft' }) for one thing or one person before a plain background (light: soft hard low); a room() has the light of its windows and lamps. Say it once.
CAMERA: photo({ of: thing, fill: 0.65, lens: 60, side: 0, height: 'eye' }): the viewer stands at +z and looks towards -z. of: what a call returned, its id, or a list (what the picture is of first); fill: how much of the picture it spans, 0.3 to 0.9, more for one thing by itself; side: degrees the viewer walks round to the right (30 sees it more from the right); height: 'eye' (level with it), 'low', 'high', 'above', or degrees. Turn the thing itself with facing to show the side you want. It is the only camera: place none yourself. A wide view is photo({ of: 'land' }), or a thing in it at a smaller fill.
AIR, when there is some to be seen: smoke('steam', { kind: 'steam', from: kettle, width: 0.3, height: 0.5, drift: 0.15, thick: 0.6 }); kinds: steam smoke breath rise from their place (at: [x, y, z]) or from what they come out of, to width across at height above it, drift metres to the right with the wind; mist dust lie along the ground round at. thick: 0 a veil to 1 a wall; color; moves: true in a scene that moves.`;
/** The page that is not offered with the others: bare shapes. */
export const LAST = 'shapes';

/** Read as well when the scene is to move. */
export const MOVES_TOO = `MOVEMENT: the scene is to move. Everything that moves is a function of time, so any moment can be looked at.
  body(id, { ..., move: 'idle' }) breathes, looks about and swishes its tail, in any pose; 'walk', 'trot', 'gallop' go on the spot (for a view that goes along); { kind: 'trot', circle: 4 } goes round a circle of that radius about where it stands; { kind: 'walk', along: [[x, z], [x, z], ...], speed: 1.4 } goes over the ground through those points, and round for ever if it ends where it began. photo() goes along with what travels far and keeps a short way whole in the picture.
  building(), street(), room(), lamp(), hanging(): moves: true sets going what can: sails, a wheel, the hands of a clock, a flag, a vane, smoke: true from the chimneys; washing and bunting; curtains and a fire; candles. moves: 2 is twice as fast.
  What opens says so itself: door: { open: 0.6, moves: true } goes from 0.6 open to shut and back; so do windows: { shutters: { moves: true } }, a portcullis, fence(..., { gate: { at: 0.5, moves: true } }) and bridge: { moves: true }, a drawbridge let down before the door.
  When the time is 0 everything is as it was said; all of it comes round in 12 seconds.
  smoke(id, { ..., moves: true }) rises and drifts.
  bird(id, { ..., move: 'fly' }) beats its wings; 'glide', 'soar' (round and round, leaning into it), 'hover', and on the ground 'walk', 'hop', 'peck', 'idle' (looks about, on a branch too), 'swim' on water. { kind: 'fly', along: [[x, y, z], [x, y, z], ...], speed: 9 } flies through those points and banks in the turns; one that walks goes along [x, z].
  fish(id, { ..., move: 'swim' }) or 'hover', along: [[x, y, z], ...] in the water; a school goes together. insect(id, { ..., move: 'crawl' }) along: [[x, z], ...]; 'fly', 'flutter' (a butterfly), 'hover', 'idle'.
  For all of them: leave the pose out, it goes with the move; a way that ends where it began, or circle: 3 (metres), goes on for ever; without either it moves on the spot. How fast wings, legs and tails go follows from the size.
  Anything else: arm.sdk.animate('name', t => { thing.rotation.y = t * 0.8; thing.position.y = 1 + 0.1 * Math.sin(t * 2); }, { duration: 8, loop: 'repeat', objects: [thing] }) with t in seconds; let a loop end as it began (whole turns, whole waves). part() and assembly() return three.js objects with position and rotation.`;
/** The frame, the pages of these names (all of them but the last when none are given) and the light. */
export const book = (names: string[] = Object.keys(PAGES).filter(n => n !== LAST)): string => [FRAME.replace('CALLS', [...Object.keys(PAGES).filter(n => names.includes(n)).flatMap(n => PAGES[n].calls), 'look', 'smoke', 'photo', 'solve'].join(', ')), ...Object.keys(PAGES).filter(n => names.includes(n)).map(n => PAGES[n].text), LIGHT].join('\n\n');
/** The pages whose calls a program makes. */
export const pagesOf = (program: string): string[] => Object.keys(PAGES).filter(n => PAGES[n].calls.some(c => new RegExp(`\\b${c}\\s*\\(`).test(program)));
