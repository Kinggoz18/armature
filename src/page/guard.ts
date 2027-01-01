// What a program gets as arm.sdk: the same kit, behind a guard that turns a wrong guess into an
// answer. A small model that has not read the reference invents names (mat.basic, part.mesh,
// rel.to, shapes.camera) and argument shapes (shapes.cylinder({ radius })). JavaScript's own
// errors ("x is not a function") say nothing about what does exist, so each guess cost a whole
// run (a real run of 2026-12-20: fifteen revisions, none ran). The guard says what the
// name's owner has, how the nearest thing is called, and, when a call throws, how to call it.
// It changes nothing for a program that uses the SDK as documented.
import { mended } from './mend.ts';

/** How each member is called, with an example. Only what a program is likely to get wrong needs a line. */
export const USAGE: Record<string, string> = {
  solid: "solid(id, { size: [wide, high, deep], build(s) { return s.box(40, 5, 20).cut(s.hole(5)); } }), all of it in millimetres",
  part: "part(id, shape, material?, { at: [x, y, z], yaw: degrees, fixed: true }), e.g. part('table-top', shapes.box(1.2, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.75, 0] })",
  assembly: "assembly(id, [part, part, ...]), e.g. assembly('table', [top, ...legs])",
  attach: "attach(child, childAnchor).to(parent, parentAnchor, { inset }?), e.g. attach(leg, 'top').to(top, 'bottom-corner:-x-z')",
  socket: "socket(part, name, [x, y, z])",
  asset: "await asset(id, { file: 'name', height: 1.8, at: [0, 0, 0], facing: 0 }), a model that was brought in",
  assetPicture: "await assetPicture('name'), a picture that was brought in, for a material's map",
  solve: 'await solve()',
  shot: "shot(name, { subject, framing: 'three-quarter', fill: 0.6, lens: 35 }), e.g. shot('hero', { subject: table })",
  param: 'param(name, { min, max, init }, value => { ... })',
  'shapes.box': 'shapes.box(width, height, depth), e.g. shapes.box(1.2, 0.04, 0.7)',
  'shapes.cylinder': 'shapes.cylinder(radius, height, segments?), e.g. shapes.cylinder(0.05, 0.4); for different top and bottom radii use shapes.frustum(radiusTop, radiusBottom, height)',
  'shapes.frustum': 'shapes.frustum(radiusTop, radiusBottom, height, segments?), e.g. shapes.frustum(0.1, 0.2, 0.3)',
  'shapes.cone': 'shapes.cone(radius, height, segments?), e.g. shapes.cone(0.5, 1.2)',
  'shapes.sphere': 'shapes.sphere(radius, segments?), e.g. shapes.sphere(0.25)',
  'shapes.capsule': 'shapes.capsule(radius, length), e.g. shapes.capsule(0.1, 0.5)',
  'shapes.torus': 'shapes.torus(radius, tube), e.g. shapes.torus(0.3, 0.05)',
  'shapes.lathe': 'shapes.lathe([[radius, height], ...], segments?), e.g. shapes.lathe([[0, 0], [0.1, 0], [0.06, 0.3]])',
  'shapes.extrude': 'shapes.extrude([[x, y], ...], depth), e.g. shapes.extrude([[0, 0], [1, 0], [0.5, 0.8]], 0.1)',
  'mat.preset': "mat.preset(name), e.g. mat.preset('oak'); for any colour use mat.pbr({ color: 0x33aa55, roughness: 0.6, metalness: 0 })",
  'mat.pbr': 'mat.pbr({ color, roughness, metalness, emissive?, opacity? }), e.g. mat.pbr({ color: 0x33aa55, roughness: 0.6, metalness: 0 })',
  'rel.on': 'rel.on(object, support), e.g. rel.on(lamp, tableTop): the object rests on top of the support. To place by hand instead, pass { at: [x, y, z] } to part()',
  'light.rig': "light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' })",
  'geo.form': "geo.form([{ path: [[0, 0.5, 0.2], [0, 0.5, -0.3]], r: [0.1, 0.08] }, { at: [0, 0.7, 0.3], size: [0.06, 0.05, 0.07], mirror: true }], { color, cell, paint })",
  'geo.masses': "geo.masses('head', [{ path, r }, { at, size }, ...]): one part's masses, to spread into geo.form([...body, ...head])",
  'geo.onto': "geo.onto(shirt, [[x, y, z], ...], { lift: 0.004 }): the line laid on that part's surface, as a path for geo.strands",
  'geo.patch': "geo.patch(jacket, [[x, y, z], ...corners in order round its edge], { thick: 0.004, round: 0.2, rim: 0.0015, color }): a panel that lies on that part's surface: a pocket, a lapel, a door",
  'geo.sheet': "geo.sheet([[[x, y, z], ...], [[x, y, z], ...], ...], { thick: 0.004, closed: false, folds: { count: 9, depth: 0.02, from: 0.2 } }): a sheet through rows of points, every row with the same number: a collar, a skirt, a curtain, an ear, a hull",
  'geo.strands': "geo.strands([{ path: [[x, y, z], ...], r: [root, tip], color }, ...], { sides: 7, steps: 12 })",
  'geo.cover': "geo.cover(target, shape, { spacing: 0.02, flow: [0, -0.3, -1], lean: 10, where: (p, n) => p[1] > 0.2, color: [0x336699, 0x2a5580] })",
  'geo.profile': "geo.profile({ top: [[z, y], ...], bottom: [[z, y], ...], half: [[z, halfWidth], ...], round: 0.7 })",
  'geo.terrain': "geo.terrain({ size: [200, 150], at: [0, -80], height: (x, z) => 8 * geo.noise(x, z, { scale: 0.02 }), color: (x, z, y, slope) => slope > 35 ? 0x77706a : 0x5b7a3a })",
  picture: "picture('hero', { horizon: 0.3, eye: 1.6, fov: 45 }): the reference picture's camera; .ground(u, v), .stand(u, vBase, vTop), .on(u, v, z) turn places in the picture into places in the scene",
  person: "await person(id, { base: 'male', height, pose, hair: { style: 'buzzed' }, top: { kind: 'jacket' } }): a person from a modelled human body; its .joints place what they hold",
  figure: "figure(id, { height, build, pose, top: { kind: 'jacket' }, bottom: { kind: 'trousers' } }): a person, posed and dressed; its .joints place what it holds",
  scatter: "scatter(id, [{ shape, material, lift }], { count, within: [xMin, zMin, xMax, zMax] }): copies standing clear of the other parts, one mesh per layer",
  land: "land({ relief: 'rolling', cover: ['grass', 'stones'], path, water: { kind: 'river', side: 'left' }, far: 'hills' }): the ground out to the horizon; .at(x, z) is its height",
  trees: "trees(id, { leaf: 'broad', crown: 'round', height: [9, 13], where: 'behind', from: 12, to: 90 }), or at: [x, z] for one",
  plants: "plants(id, { form: 'flower', head: 'daisy', height: 0.4, where: 'near' }); form: flower tuft reed fern bush mushroom cactus rosette pads vine cane stalk bigleaf head runner heath hedge kelp eelgrass wrack duckweed; in: the pot it grows in",
  flower: "flower(id, { form: 'rays', height: 0.3, size: 0.06, petals: { count: 21, color: '#f4f2ea' }, disc: { size: 0.3, color: '#e0aa22' } }): one seen from close by; form is rays rings cup star trumpet bell spike umbel or ball; count makes a bed, in: vase a bunch",
  branch: "branch(id, { from: [x, y, z], to: [x, y, z], thick: 0.12, leaf: 'broad', twigs: 0.5, moss: 0.3 }): what stands on it takes on: branch; lying: true is a log, stump: true a stump",
  rocks: "rocks(id, { shape: 'boulder', size: [0.3, 2], where: 'around' }), or at: [x, z] for one",
  thing: "thing('kettle', { parts: [{ part: 'vessel', id: 'pot', width: 0.2, height: 0.14 }, { part: 'lid', on: 'pot top' }] }): any made object, from its parts",
  vehicle: "vehicle('van', { length: 4.7, width: 1.85, height: 2.1, body: { screen: [0.02, 0.12] } }): whatever goes on wheels", boat: "boat('dinghy', { length: 4, beam: 1.5, open: true, oars: true }): whatever floats", aircraft: "aircraft('trainer', { length: 7, span: 9, wings: { count: 2 } }): whatever flies on wings",
  'look.studio': "look.studio({ background: '#d8d7d3', light: 'soft' }): the light and ground for one thing by itself",
  'look.preset': "look.preset('studio-soft')",
  'look.outdoor': "look.outdoor({ time: 'day', sun: { azimuth: -40, elevation: 48 }, clouds: 0.4, haze: 0.3, ground: 'grass' }): sky, a sun with shadows, haze",
  'mat.surface': "mat.surface(kind, { color, scale, relief }), e.g. mat.surface('roof-tiles', { color: 0xb5583a }); kinds: mat.surfaces()",
};
/** Names a model reaches for, and what to use instead. */
const INSTEAD: Record<string, string> = {
  human: "geo.form(masses): build the body from blended masses (topic form)", character: "geo.form(masses): build the body from blended masses (topic form)", mannequin: "geo.form(masses) (topic form)", body: "geo.form(masses) (topic form)", instances: 'scatter(id, shape, material, { count, within })', instance: 'scatter(id, shape, material, { count, within })', forest: "trees(id, { where: 'behind', from: 12, to: 90 })", tree: "trees(id, { at: [x, z] })", plant: "plants(id, { form: 'flower', at: [x, z] })", rock: "rocks(id, { at: [x, z] })", terrain: "land({ relief: 'hills', cover: 'grass' })", ground: "land({ cover: 'grass' })", water: "land({ water: { kind: 'pond' } })", 'mat.texture': "mat.surface(kind, { color })", 'mat.textured': "mat.surface(kind, { color })", 'look.sky': "look.outdoor({ time: 'day' })", 'look.sun': "look.outdoor({ sun: { azimuth, elevation } })", 'look.shadows': 'look.outdoor() (its sun casts shadows)', 'light.sun': "look.outdoor({ time: 'day' })", 'light.shadows': 'look.outdoor() (its sun casts shadows)', 'mat.basic': 'mat.pbr({ color })', 'mat.standard': 'mat.pbr({ color, roughness, metalness })', 'mat.color': 'mat.pbr({ color })', 'mat.phong': 'mat.pbr({ color })', 'mat.lambert': 'mat.pbr({ color })',
  'part.mesh': 'part(id, shape, material)', 'part.create': 'part(id, shape, material)', 'part.add': 'part(id, shape, material)',
  'rel.to': 'attach(child, anchor).to(parent, anchor), or rel.on(object, support)', 'rel.at': "part(id, shape, material, { at: [x, y, z] })", 'rel.position': "part(id, shape, material, { at: [x, y, z] })", 'rel.attach': 'attach(child, anchor).to(parent, anchor)',
  'shapes.camera': "shot('hero', { subject }) for a solved camera, or arm.camera('hero', new THREE.PerspectiveCamera(40, 1, 0.1, 100))", 'shapes.plane': 'shapes.box(width, 0.02, depth) (a thin box)', 'shapes.cube': 'shapes.box(width, height, depth)', 'shapes.mesh': 'part(id, shape, material)',
  'shapes.pyramid': 'shapes.cone(radius, height, 4)', 'shapes.prism': 'shapes.extrude(outline, depth)', 'shapes.tube': 'shapes.cylinder(radius, height)', 'shapes.ring': 'shapes.torus(radius, tube)',
  camera: "shot('hero', { subject }), or arm.camera(name, camera)", mesh: 'part(id, shape, material)', group: 'assembly(id, parts)', material: 'mat', geometry: 'shapes', position: "part(id, shape, material, { at: [x, y, z] })",
};
// Names the language and its tools read from any object: these are never a program's mistake.
const PASS = new Set(['then', 'catch', 'finally', 'toJSON', 'constructor', 'prototype', '__proto__', '$$typeof', 'nodeType', 'inspect', 'valueOf', 'toString', 'toLocaleString', 'length', 'name', 'call', 'apply', 'bind', 'caller', 'arguments', 'displayName', 'asymmetricMatch']);
/** The kit's namespaces: objects whose members are the SDK's functions. Anything else on the kit (the last solve's report,
 * the plan, a frozen state) is data, and reading a field it does not have gives undefined as it always did. */
const SPACES = new Set(['shapes', 'mat', 'rel', 'light', 'look', 'objective', 'claim', 'bake', 'geo', 'sdf']);
const isSpace = (v: unknown, name?: string): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype && (name === undefined || SPACES.has(name));
const clean = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').slice(0, 40);
const close = (a: string, b: string) => { a = a.toLowerCase(); b = b.toLowerCase(); return a.includes(b) || b.includes(a) || (a.length > 3 && b.startsWith(a.slice(0, 4))); };

/** The kit's calls in the order they matter to somebody who has just named one that is not there: what describes a thing, what makes a part, what shows it. */
const FIRST = ['body', 'human', 'bird', 'fish', 'insect', 'land', 'trees', 'plants', 'rocks', 'flower', 'building', 'street', 'room', 'seat', 'table', 'vehicle', 'boat', 'aircraft', 'thing', 'solid', 'part', 'assembly', 'attach', 'geo', 'mat', 'shapes', 'scatter', 'rel', 'look', 'photo', 'shot', 'picture', 'light', 'solve', 'animate', 'timeline'], LAST = ['param', 'objective', 'figurePoses'];
/** What an object offers, as text: each member, with how it is called where that is recorded. */
function offers(owner: string, target: object): string {
  const all = [...Object.keys(target), ...(owner ? [] : ['geo'].filter(k => k in target))].filter(k => !k.startsWith('_') && k !== 'settleDown'),   // geo is made when it is first reached for, so it is no key of the kit's own
    names = owner ? all : [...FIRST.filter(k => all.includes(k)), ...all.filter(k => !FIRST.includes(k) && !LAST.includes(k)), ...LAST.filter(k => all.includes(k))];
  const lines = names.filter(n => typeof (target as Record<string, unknown>)[n] === 'function' || isSpace((target as Record<string, unknown>)[n])).slice(0, 40);
  // The kit itself is listed by name; a namespace is listed with how each member is called.
  if (!owner) return lines.join(', ');
  return lines.map(n => (USAGE[`${owner}.${n}`] ?? `${owner}.${n}`).split(', e.g. ')[0].split('; for ')[0]).join('; ');
}
function unknown(owner: string, prop: string, target: object): Error {
  const full = owner ? `${owner}.${prop}` : prop, instead = INSTEAD[full] ?? INSTEAD[prop];
  const near = Object.keys(target).filter(k => close(k, prop)).slice(0, 3);
  const where = owner || 'arm.sdk';
  return new Error(`${clean(full)} does not exist.${instead ? ` Use ${instead}.` : near.length ? ` Did you mean ${near.map(n => (owner ? `${owner}.${n}` : n)).join(' or ')}?` : ''} ${where} has: ${offers(owner, target)}.`);
}
/** An error from inside a call, with how the call is made. */
function withUsage(e: unknown, name: string): unknown {
  const usage = USAGE[name];
  if (!usage || !(e instanceof Error) || /\nUsage: /.test(e.message)) return e;
  const out = new Error(`${e.message}\nUsage: ${usage}`); out.name = e.name; return out;
}

/** How many calls of the kit are running: what is looked at while none is, is looked at by the program itself. */
export const inside = { calls: 0 };
const made = new WeakMap<object, object>();
function guardFunction(name: string, fn: (...a: unknown[]) => unknown): unknown {
  const had = made.get(fn); if (had) return had;
  const p = new Proxy(fn, {
    get(t, prop, r) {
      if (typeof prop !== 'string' || prop in t || PASS.has(prop)) return Reflect.get(t, prop, r);
      const full = `${name}.${prop}`;
      throw new Error(`${clean(full)} does not exist.${INSTEAD[full] ? ` Use ${INSTEAD[full]}.` : ''} ${name} is a function: ${USAGE[name] ?? `${name}(...)`}.`);
    },
    apply(t, self, args) { let later = false; inside.calls++; try { const r = Reflect.apply(t, self, args) as unknown; if (r instanceof Promise) { later = true; return r.finally(() => { inside.calls--; }); } return r; } catch (e) { throw withUsage(e, name); } finally { if (!later) inside.calls--; } },
  });
  made.set(fn, p); return p;
}
function guardSpace(owner: string, space: Record<string, unknown>): unknown {
  const had = made.get(space); if (had) return had;
  const p = new Proxy(space, {
    get(t, prop, r) {
      if (typeof prop !== 'string' || PASS.has(prop)) return Reflect.get(t, prop, r);
      if (!(prop in t)) throw unknown(owner, prop, t);
      const v = Reflect.get(t, prop, r);
      return typeof v === 'function' ? guardFunction(`${owner}.${prop}`, v as (...a: unknown[]) => unknown) : v;
    },
  });
  made.set(space, p); return p;
}
/** A name the kit does not have, taken out of it in a program's first line with the others and perhaps never used: the answer comes when it is. */
const absent = (e: Error): unknown => { const say = (): never => { throw e; }; return new Proxy(function () { /* nothing */ }, { get: (t, p, r) => (typeof p !== 'string' || PASS.has(p) ? Reflect.get(t, p, r) : say()), set: say, apply: say, construct: say, has: () => false }); };
/** Names that say as well which kind the call is to make: mushrooms('ring', ...) is plants('ring', { form: 'mushroom', ... }). */
const KINDS: Record<string, [string, Record<string, string>]> = Object.fromEntries(([
  ['plants', { form: 'mushroom' }, 'mushroom mushrooms toadstool toadstools fungus fungi'], ['plants', { form: 'fern' }, 'fern ferns bracken'], ['plants', { form: 'reed' }, 'reed reeds rushes bulrushes cattails'], ['plants', { form: 'cactus' }, 'cactus cacti'], ['plants', { form: 'vine' }, 'vine vines ivy creeper creepers climber'], ['plants', { form: 'tuft' }, 'tuft tufts tussock tussocks'], ['plants', { form: 'cane' }, 'bamboo canes'], ['plants', { form: 'pads' }, 'lilypad lilypads waterlily waterlilies'], ['plants', { form: 'heath' }, 'heather'], ['plants', { form: 'bush' }, 'shrub shrubs scrub'],
  ['trees', { leaf: 'palm' }, 'palm palms palmtree palmtrees'], ['trees', { leaf: 'needle' }, 'pine pines fir firs spruce spruces conifer conifers'], ['trees', {}, 'oak oaks birch birches willow willows maple maples orchard'], ['smoke', { kind: 'mist' }, 'mist fog haze'], ['smoke', { kind: 'petals' }, 'petals petal fallingpetals'], ['smoke', { kind: 'leaves' }, 'leaves fallingleaves'], ['smoke', { kind: 'snowfall' }, 'snow snowfall snowflakes'], ['smoke', { kind: 'rain' }, 'rain rainfall'], ['smoke', { kind: 'hail' }, 'hail hailstones'], ['smoke', { kind: 'dust' }, 'dust'], ['smoke', { kind: 'steam' }, 'steam'], ['smoke', { kind: 'confetti' }, 'confetti'], ['smoke', { kind: 'bubbles' }, 'bubbles'], ['smoke', { kind: 'feathers' }, 'feathers'], ['smoke', { kind: 'sparks' }, 'sparks embers'], ['smoke', { kind: 'fire' }, 'fire flame flames'],
  ['flower', { form: 'rose' }, 'rose roses'], ['flower', { form: 'tulip' }, 'tulip tulips'], ['flower', { form: 'daisy' }, 'daisy daisies'], ['flower', { form: 'sunflower' }, 'sunflower sunflowers'], ['flower', { form: 'poppy' }, 'poppy poppies'], ['flower', { form: 'lily' }, 'lily lilies'], ['flower', { form: 'orchid' }, 'orchid orchids'],
] as [string, Record<string, string>, string][]).flatMap(([call, own, names]) => names.split(' ').map(n => [n, [call, own] as [string, Record<string, string>]])));
/** A describing call by another name for what it makes: people('chef', ...) means human('chef', ...). */
const MEANS: Record<string, string> = Object.fromEntries(Object.entries({ human: 'people person man woman child humans figureOf character', body: 'animal animals creature creatures beast mammal bodies pet', bird: 'birds', fish: 'fishes shark whale', insect: 'insects bug butterfly spider', land: 'terrain ground landscape field earth', trees: 'tree forest wood woods', plants: 'plant grass bushes bush crops', rocks: 'rock stone stones boulder boulders cliff', flower: 'flowers bouquet', building: 'house buildings tower church castle hut', room: 'interior', seat: 'chair sofa stool bench armchair', table: 'desk counter', shelf: 'cupboard cabinet bookcase bookshelf shelves dresser', rug: 'carpet', potted: 'pot plantPot houseplant', vehicle: 'car truck lorry train bus bike bicycle vehicles', boat: 'ship boats', aircraft: 'plane airplane aeroplane', thing: 'object objects things prop props item', way: 'road path bridge', fence: 'railing wall hedge', smoke: 'steam mist fog vapour vapor falling weather precipitation particles' }).flatMap(([k, l]) => l.split(' ').map(n => [n.toLowerCase(), k])));
/** The other names a call goes by: those that say which kind it is to make, and those for what it makes. */
export const otherNames = (call: string): string[] => [...Object.entries(KINDS).filter(([, [c]]) => c === call).map(([n]) => n), ...Object.entries(MEANS).filter(([, c]) => c === call).map(([n]) => n)];
/** The kit as a program sees it. */
export function guardKit<T extends object>(kit: T): T {
  return new Proxy(kit, {
    get(t, prop) {
      // The kit's own methods are bound to it, so the kit itself is always the receiver.
      if (typeof prop !== 'string' || PASS.has(prop)) return Reflect.get(t, prop, t);
      if (!(prop in t)) { const kind = KINDS[prop.toLowerCase()], call = kind ? Reflect.get(t, kind[0], t) : null; if (typeof call === 'function') { const meant = guardFunction(kind[0], call as (...a: unknown[]) => unknown) as (...a: unknown[]) => unknown; return (id: unknown, spec: unknown, ...rest: unknown[]) => { const own = Object.entries(kind[1]).map(([k, v]) => `${k}: '${v}'`).join(', '); mended(`${clean(prop)}: the call is ${kind[0]}(id, {${own ? ` ${own}, ` : ' '}... }), which is used`); return meant(typeof id === 'string' ? id : prop.toLowerCase(), { ...kind[1], ...((typeof id === 'string' ? spec : id ?? spec) as object | undefined ?? {}) }, ...rest); }; }
        const m = MEANS[prop.toLowerCase()], f = m ? Reflect.get(t, m, t) : null; if (typeof f !== 'function') return absent(unknown('', prop, t)); const meant = guardFunction(m, f as (...a: unknown[]) => unknown) as (...a: unknown[]) => unknown; return (...a: unknown[]) => { mended(`${clean(prop)}: the call is ${m}(), which is used`); return meant(...a); }; }
      const v = Reflect.get(t, prop, t);
      if (typeof v === 'function') return guardFunction(prop, v as (...a: unknown[]) => unknown);
      return isSpace(v, prop) ? guardSpace(prop, v) : v;
    },
  }) as T;
}

/** The most program text that is scanned: the scan runs in the page after a failure, on text a program chose. */
const SCAN_MAX = 120_000;
/** Comments out, in one pass over the text (a pattern with a lazy match rescans from every unclosed comment). */
function stripComments(s: string): string {
  let out = '', i = 0;
  while (i < s.length) {
    const a = s.indexOf('/', i); if (a < 0 || a === s.length - 1) { out += s.slice(i); break; }
    out += s.slice(i, a);
    if (s[a + 1] === '/') { const e = s.indexOf('\n', a); i = e < 0 ? s.length : e; }
    else if (s[a + 1] === '*') { const e = s.indexOf('*/', a + 2); i = e < 0 ? s.length : e + 2; out += ' '; }
    else { out += '/'; i = a + 1; }
  }
  return out;
}
/** Names in a program's text that the kit does not have, found without running it: when a program
 * fails on its first wrong name, the others are reported with it, so one run fixes them all.
 * Text is only searched, never run; what is reported is cut and cleaned. */
export function wrongNames(source: string, kit: object): string[] {
  const out = new Map<string, string>(), text = stripComments(String(source).slice(0, SCAN_MAX));
  const spaces = Object.keys(kit).filter(k => isSpace((kit as Record<string, unknown>)[k], k)), fns = Object.keys(kit).filter(k => typeof (kit as Record<string, unknown>)[k] === 'function');
  // Only names the program took from arm.sdk are judged: a variable of its own called `mat` is its own business.
  const taken = new Set<string>();
  for (const m of text.matchAll(/(?:const|let|var)\s*\{([^}]{0,600})\}\s*=\s*arm\.sdk\b/g)) for (const raw of m[1].split(',')) {
    const name = raw.split(':')[0].trim(); if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    taken.add(raw.includes(':') ? raw.split(':')[1].trim() : name);
    if (!(name in kit) && !(MEANS[name.toLowerCase()] in kit) && !(KINDS[name.toLowerCase()]?.[0] in kit)) out.set(name, unknown('', name, kit).message.split(' arm.sdk has')[0]);
  }
  // Identifiers are capped in length, so a long run of name characters cannot be rescanned from every position.
  // A name declared again (a parameter, a loop variable, a const) is the program's own from there on: it is left alone.
  const shadowed = new Set<string>();
  for (const name of taken) { const n = name.replace(/[$]/g, '\\$&'); if (new RegExp(`(?:\\(|,)\\s{0,8}${n}\\s{0,8}(?:,[^()]{0,200})?\\)\\s{0,8}=>|(?<![\\w$.])${n}\\s{0,8}=>|function\\s{0,8}[\\w$]{0,40}\\s{0,8}\\([^()]{0,200}(?<![\\w$.])${n}(?![\\w$])[^()]{0,200}\\)|(?:const|let|var|function)\\s{1,8}${n}\\b(?!\\s{0,8}[,}])`).test(text.replace(/(?:const|let|var)\s*\{[^}]{0,600}\}\s*=\s*arm\.sdk\b/g, ''))) shadowed.add(name); }
  for (const m of text.matchAll(/(?<![\w$.])(?:arm\.sdk\.)?([A-Za-z_$][\w$]{0,40})\.([A-Za-z_$][\w$]{0,40})\s{0,8}\(/g)) {
    const [whole, owner, prop] = m, direct = whole.startsWith('arm.sdk.');
    if (!direct && (!taken.has(owner) || shadowed.has(owner))) continue;
    const target = (kit as Record<string, unknown>)[owner];
    if (spaces.includes(owner) && !(prop in (target as object))) out.set(`${owner}.${prop}`, unknown(owner, prop, target as object).message.split(` ${owner} has`)[0]);
    else if (fns.includes(owner) && !(prop in (target as object)) && !PASS.has(prop)) out.set(`${owner}.${prop}`, `${clean(`${owner}.${prop}`)} does not exist.${INSTEAD[`${owner}.${prop}`] ? ` Use ${INSTEAD[`${owner}.${prop}`]}.` : ` ${owner} is a function: ${(USAGE[owner] ?? `${owner}(...)`).split(', e.g. ')[0]}.`}`);
    if (out.size >= 12) break;
  }
  return [...out.values()];
}

/** Which call a description is for, by what only it has. */
const FOR: [string, RegExp][] = [['room', /^(?=.*\bwalls\b)(?=.*\b(floor|windows|ceiling)\b)(?!.*\b(storeys|roof)\b)/], ['building', /\b(storeys|roof)\b/], ['human', /\b(wear|skin)\b/], ['bird', /\bbill\b/], ['vehicle', /\bwheels\b/], ['thing', /\bparts\b/], ['land', /\brelief\b/], ['trees', /\bcrown\b/], ['boat', /\bhull\b/], ['body', /\b(coat|ears|legs)\b/]];
/** What a program writes down and then never uses: a room as an object of its own, and no call that makes it. Nothing fails, and the walls are not there. */
export function forgotten(source: string): string[] {
  const text = stripComments(String(source).slice(0, SCAN_MAX)), out: string[] = [];
  for (const m of text.matchAll(/(?:const|let|var)\s{1,8}([A-Za-z_$][\w$]{0,40})\s{0,8}=\s{0,8}\{/g)) {
    const name = m[1], n = name.replace(/[$]/g, '\\$&'); if ((text.match(new RegExp(`(?:(?<![\\w$.])|(?<=\\.\\.\\.))${n}(?![\\w$])`, 'g')) ?? []).length > 1) continue;
    let i = m.index + m[0].length, deep = 1, own = ''; const keys: string[] = []; for (; i < text.length && deep > 0; i++) { const c = text[i]; if ('{[('.includes(c)) deep++; else if ('}])'.includes(c)) deep--; else if (deep === 1) { if (c === ':') { const k = /([A-Za-z_$][\w$]*)\s*$/.exec(own)?.[1]; if (k) keys.push(k); own = ''; } else own += c; } }
    if (keys.length < 3) continue; const call = FOR.find(([, r]) => r.test(keys.join(' ')))?.[0]; out.push(`"${clean(name)}" is written down and never used, so nothing of it is in the scene${call ? `; ${call}(${call === 'room' || call === 'land' ? '' : `'${clean(name)}', `}${clean(name)}) makes it` : ''}`); if (out.length >= 4) break;
  }
  return out;
}
