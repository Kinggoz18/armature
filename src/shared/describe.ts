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
