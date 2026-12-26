// What the words of a program and its sentences name, and what is known of each thing that was described.
//
// This is the first of the rules for described scenes. Each file here is a class that adds to the one before it and calls on nothing that comes after:
// names, moving, again, photo, light, land, calls, stance, contacts, setting, told; the last, kit.ts, is the kit a program gets.
import { overBones } from '../skin.ts';
import * as THREE from 'three';
import type { View } from '../shot.ts';
import type { Geo } from '../geo/index.ts';
import { asPoint } from '../mend.ts';
import type { Nature } from '../nature/index.ts';
import type { Places } from '../places/index.ts';
import type { Hulk } from '../things/afloat.ts';
import { single, upOn, whoIsMeant, type Meant, type Named } from '../meant.ts';
import { COUNTRY, KIN, HORIZON, LIVES, GROWN, WHOLE } from '../marks.ts';
import { normalId } from '../sdk.ts';
import { Searching } from '../search.ts';

/** Words for how much there is of a thing, which do not name it: a bunch of fish is fish. */
const SOME = /^(bunch|pile|stack|heap|group|set|pair|bundle|cluster|school|flock|herd|row|handful)$/;
/** What is smaller than a tenth of a millimetre on a mouse is made that thick, and nobody is told. */
export const finest = <T extends { r?: unknown }>(m: T): T => { if (m.r === undefined) return m; const up = (x: unknown): unknown => (Array.isArray(x) ? x.map(up) : typeof x === 'number' ? Math.max(0.000101, x) : x); return { ...m, r: up(m.r) }; };
/** What photo() takes. */
export interface PhotoOptions { of?: unknown; /** The same, for a program that says it as shot() does. */ subject?: unknown; /** The share of the picture it fills. */ fill?: number; lens?: number; /** Degrees the viewer walks round it, to the right; or the side of it that is to be seen, whichever way it faces: 'front', 'left', 'right', 'side', 'behind'. */ side?: number | string; height?: View; /** Where in the picture its middle is: across and down, 0 to 1. */ at?: [number, number]; /** Go along with what travels (true when it goes far), or stay and see it come and go. */ follow?: boolean; /** A head and shoulders, or a half figure, of somebody: the picture's lower edge cuts them. */ crop?: 'bust' | 'half'; /** What touches what, "cook right hand > ladle", "ladle > pot inside": made so (touch.ts). */ touches?: unknown; /** What is to be so in it, one short sentence each: "cup on table", "girl holds kite" (meant.ts). */ shows?: unknown ; /** What goes on, in the sentences of whoever asked and of the plan: made so where it can be, like what is said under shows, and not taken amiss where it cannot. */ story?: string | string[] }

/** With that, a kit that knows what is meant by a name. */
export class Naming extends Searching {
  /** What the ground of look.outdoor was asked to be. */
  protected groundKind: string | null = null;
  /** A street or a room makes its own place. */
  protected lined = false;
  /** A street stands on ground that is paved and level; what is beyond it is still to be told. */
  protected built = false;
  /** Calls that name something which is not there yet: "hold: 'violin'", with the violin made three lines further down. They wait until it is, and what was handed
   * back for them stands for what they make then. */
  protected readonly waits: { shell: THREE.Group; need: string[]; call: string; spec: unknown; make: () => unknown }[] = [];
  protected readonly standsFor = new Map<THREE.Object3D, THREE.Object3D>();
  /** Two who do something with one another, each by the other. */
  protected readonly partner = new WeakMap<THREE.Object3D, THREE.Object3D>();
  protected there(k: unknown): THREE.Object3D | null { return typeof k === 'string' ? this.whose(k)?.o ?? null : null; }
  /** What a name means that nothing has quite: "bottle" is the milk-bottle, where there is one. */
  protected close(k: unknown, me?: string): THREE.Object3D | null {
    if (typeof k !== 'string') return null; const o = this.there(k); if (o) return o; if (Naming.WORDS.test(k.trim())) return null; const last = (t: string): string => single(t.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1).at(-1) ?? ''), l = this.named(k).filter(x => !x.at && !LIVES.has(x.o) && x.o.name !== (me ? normalId(me) : '')); if (!l.length || l.length > 6) return null; return (l.find(x => last(x.o.name) === last(k)) ?? l[0]).o;
  }
  /** A thing by its name, or by that of a part of it: "slab top" is the counter whose slab that is, "counter slab" as well. With the part comes where it is. */
  protected whose(k: string): { o: THREE.Object3D; at: THREE.Vector3 | null } | null {
    const bare = k.trim().replace(/^(the|a|an)\s+/i, ''), short = bare.replace(/[\s._:/-]+(top|surface|front|back|left|right|side|bottom|edge|middle|cent(?:er|re)|face|end)$/i, ''), names = [...new Set([bare, short])].filter(Boolean), by = (n: string) => this.arm.scene.getObjectByName(normalId(n)) ?? null;
    for (const n of names) { const o = by(n); if (o) return { o, at: null }; }
    { const run = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), r = run(bare), o = r.length > 4 ? this.arm.scene.children.find(q => WHOLE.has(q) && run(q.name) === r) : undefined; if (o) return { o, at: null }; }
    const placed = (o: THREE.Object3D, n: string): THREE.Vector3 | null => { const p = (o as { places?: Record<string, number[]> }).places, key = p ? [n, normalId(n), n.replace(/[\s-]+/g, '_')].find(q => Array.isArray(p[q])) : undefined; return key ? new THREE.Vector3(...(p![`${key}-top`] ?? p![key]) as [number, number, number]) : null; };
    for (const n of names) for (const o of this.arm.scene.children) if (WHOLE.has(o)) { const at = placed(o, n); if (at) return { o, at }; }
    const w = short.split(/[\s._:/]+/); for (let i = w.length - 1; i > 0; i--) { const o = by(w.slice(0, i).join(' ')); if (o) return { o, at: placed(o, w.slice(i).join(' ')) }; } return null;
  }
  /** What a phrase of a sentence about the scene names: one thing, several of a kind, or a part of one. */
  protected named(k: string): Named[] {
    const one = this.whose(k); if (one) return [one]; { /* "a glass jar on a child's bedside table" is the jar: what comes after it says where that is */ const short = k.replace(/(\S)\s+(?:on|in|at|from|with|beside|near|under|over|by|behind|before|inside|into|through|across|against|around|round|to|that|which|who|while|as|for)\s.*$/i, '$1'); if (short !== k && short.length > 2) { const l = this.named(short); if (l.length) return l; } } /* goldfish-left and goldfish-right are both of them goldfish */ const SIDE = /^(?:left|right|front|back|first|second|third|near|far|middle|upper|lower|main)$/, own = (N: string[]): number => N.filter(w => !SIDE.test(w)).length || N.length; const words = (t: string) => t.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1 && !/^(the|an|her|his|its|two|three|four|both|all|some|old|big|small|large|little|of|with|and)$/.test(w)).map(single).filter((w, _i, l) => !SOME.test(w) || l.every(q => SOME.test(q))), W = words(k), wholes = this.arm.scene.children.filter(o => WHOLE.has(o) && !(KIN.has(o) && KIN.get(o) !== o)); if (!W.length) return [];
    const kin = (a: string, b: string): boolean => (a.length > 2 && b.length > a.length + 2 && b.endsWith(a)) || (a.length > 3 && b.length > a.length + 2 && b.startsWith(a)) /* a heli is a helicopter */, best = (list: { x: Named; name: string }[], loosely = false): Named[] => { let most = 0; const out: Named[] = []; for (const { x, name } of list) { const N = words(name), n = W.filter(w => N.includes(w) || (loosely && N.some(q => kin(w, q) || kin(q, w)))).length; if (!n || (n < W.length && n < own(N)) || n < most) continue; if (n > most) { most = n; out.length = 0; } out.push(x); } return out.slice(0, 8); };
    const whole = best(wholes.map(o => ({ x: { o, at: null }, name: o.name }))); if (whole.length) return whole; const somebody = wholes.filter(o => o.userData.armatureHands), alive = wholes.filter(o => LIVES.has(o)); if (somebody.length === 1 && W.some(w => /^(man|woman|girl|boy|person|child|lady|figure|he|she|her|him)$/.test(w))) return [{ o: somebody[0], at: null }]; if (alive.length === 1 && W.some(w => /^(animal|creature|bird|it)$/.test(w))) return [{ o: alive[0], at: null }];
    const part = best(wholes.flatMap(o => Object.entries((o as { places?: Record<string, number[]> }).places ?? {}).filter(([q, p]) => Array.isArray(p) && !/-top$/.test(q)).map(([q, p]) => ({ x: { o, at: new THREE.Vector3(...(p as [number, number, number])) }, name: q })))).slice(0, 4); if (part.length) return part; const near = best(wholes.map(o => ({ x: { o, at: null }, name: o.name })), true); if (near.length) return near;   // a hazelnut is the nut that somebody speaks of
    // By what it was said to be, where its name says something else; and a roof is that of the one building there is.
    const kinds = best(wholes.filter(o => typeof o.userData.armatureSays === 'string').map(o => ({ x: { o, at: null }, name: o.userData.armatureSays as string }))); if (kinds.length) return kinds; if (W.some(w => /^(roof|rooftop|housetop)$/.test(w))) { const l = wholes.filter(o => o.userData.armatureKind === 'building'); if (l.length === 1) return [{ o: l[0], at: null }]; }
    // "The brass helmet" is the diving helmet, where there is no other helmet: what a phrase is about is its last word.
    const head = W[W.length - 1], heads = wholes.filter(o => { const N = words(o.name); return N[N.length - 1] === head; }); return heads.length && heads.length < 4 ? heads.map(o => ({ o, at: null })) : [];
  }
  /** What the picture is to show, in sentences, and how each of them stands (meant.ts). */
  protected toBeSo: Meant[] = [];
  /** The same in the program's own words, whatever they say. */
  protected readonly said: string[] = [];
  protected coverSaid: unknown = [];
  /** "Potter shapes clay bowl on wheel": it is the bowl that is on the wheel. Before the word that says how two things stand to each other there may be somebody, what they do and what
   * they do it to; the last thing named is meant, unless the other is something one sits, lies or rides on: then "woman reads book in armchair" says where the woman is. */
  protected meantBy(k: string, of: string): string {
    const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), K = ` ${plain(k)} `, wholes = this.arm.scene.children.filter(o => WHOLE.has(o) && o.name && !(KIN.has(o) && KIN.get(o) !== o)), hits = wholes.map(o => { const n = plain(o.name).replace(/ \d+$/, ''), w = n.split(' '), i = K.indexOf(` ${n} `), j = i >= 0 ? i : K.indexOf(` ${w[w.length - 1]} `); return { o, i: j < 0 || w[w.length - 1].length < 3 ? -1 : j + (i >= 0 ? n.length : w[w.length - 1].length) }; }).filter(h => h.i >= 0).sort((a, b) => a.i - b.i); if (new Set(hits.map(h => h.i)).size < 2) return k;
    const b = this.named(of)[0]?.o, P = Object.keys((b as { places?: object } | undefined)?.places ?? {}), bears = b && !(P.includes('top') && !P.some(k => /seat|mattress/.test(k))) && (/seat|saddle|deck|mattress|withers|back$/.test(Object.keys((b as { places?: object }).places ?? {}).join(' ')) || /bed|rug|sofa|chair|bench|stool|couch|boat|raft|cart|stairs|step/i.test(`${b.userData.armatureKind ?? ''} ${b.name}`)), doer = hits.find(h => LIVES.has(h.o)); return bears && doer ? doer.o.name : hits[hits.length - 1].o.name;
  }
  /** Those who live and are meant by one word of a sentence. */
  protected alive(word: string): THREE.Object3D[] { return whoIsMeant(word, this.arm.scene.children.filter(o => LIVES.has(o) && WHOLE.has(o) && this.askedAs.has(o)).map(o => ({ o, name: o.name, call: this.askedAs.get(o)!.call, spec: this.askedAs.get(o)!.spec })), w => this.isThing(w)); }
  /** Whether a word of a sentence names something in the scene that does not live: "the bag" for what is called heavy-bag. */
  protected isThing(word: string): boolean { const w = word.toLowerCase().replace(/[^a-z-]/g, ''), one = w.replace(/([^s])s$/, '$1'); return w.length > 2 && this.arm.scene.children.some(o => WHOLE.has(o) && !LIVES.has(o) && o.name.toLowerCase().split(/[-_ ]/).some(q => q === w || q === one)); }
  /** Whether a sentence says of a deed whom or what it is done to by name, and the call only at what point: braiding hair at [0, 1.4, 0]. */
  protected nearer(told: unknown, had: unknown): boolean { const at = (v: unknown): unknown => (v as { at?: unknown } | null)?.at, one = at(told), does = (v: unknown): string => String((v as { what?: unknown } | null)?.what ?? ''); if (/^(carr|bring|serv)/i.test(does(told)) && /^(lift|hold|tak|pick|grab|grip)/i.test(does(had))) return true; if (/\b(teeth|hair|beard|moustache|mustache|whiskers|chin|cheeks?|face|lips|nails|brow)$/i.test(typeof told === 'string' ? told : does(told)) && !/\b(teeth|hair|beard|moustache|mustache|whiskers|chin|cheeks?|face|lips|nails|brow)\b/i.test(does(had)) && typeof at(had) !== 'string' && !(at(had) as THREE.Object3D | undefined)?.isObject3D) return true; /* done to oneself, and the call has a number for it */ return typeof one === 'string' && !/kick|\bhead|throw|toss|run|jump|leap|walk|shoot|\baim/i.test(String((had as { what?: unknown } | null)?.what ?? '')) /* there a point is where it is to go */ && (Array.isArray(at(had)) || (at(had) === undefined && (had as { with?: unknown } | null)?.with === undefined)) && !!(this.whose(one) ?? this.named(one)[0]); }
  protected readonly placedOn = new Set<THREE.Object3D>();
  /** Whether it stands on it, or on something that stands on it. */
  protected isUpOn(a: THREE.Object3D, b: THREE.Object3D): boolean { return upOn(a, b, this.arm.scene.children.filter(q => q !== a && WHOLE.has(q) && !LIVES.has(q) && !GROWN.has(q) && !COUNTRY.has(q) && !HORIZON.has(q))); }
  protected real(x: unknown, deep = 0): unknown { if (x instanceof THREE.Object3D) return this.standsFor.get(x) ?? x; if (!this.standsFor.size || deep > 5 || !x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(y => this.real(y, deep + 1)); return Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x as object).map(([k, v]) => [k, this.real(v, deep + 1)])) : x; }
  /** Where a description names another thing: what it holds, works with, sits on, stands on. */
  protected static readonly WORDS = /^(ground|floor|land|road|street|grass|water|air|wall|ceiling|closed|open|wide|none|both|left|right|chin|sill|alcove|behind|front|back|side|sides|near|around|viewer|camera|audience|up|down|upwards?|downwards?|ahead|forwards?|straight|away|aside|sky|horizon|distance|off|out|((both|her|his|their|the|bare|right|left) )*(feet|foot|boots?|shoes?|legs?|knees?|toes?|heels?|head|body|hands?|fingers?|fingertips|palms?|fists?|arms?|elbows?|teeth|mouth)|([\w-]+[ -])?(wings?|horns?|antlers?|antennae|feelers|halo|fangs|tail)|lap|work|(the )?others?|each other|one another|partner|him|her|them)$/i;
  private mentions(call: string, spec: unknown): { of: Record<string, unknown>; key: string }[] {
    const g = spec && typeof spec === 'object' && !(spec instanceof THREE.Object3D) ? spec as Record<string, unknown> : null; if (!g) return []; const out: { of: Record<string, unknown>; key: string }[] = [], see = (of: unknown, ...keys: string[]) => { if (of && typeof of === 'object' && !Array.isArray(of) && !(of instanceof THREE.Object3D)) for (const key of keys) out.push({ of: of as Record<string, unknown>, key }); };
    if (call === 'human' || call === 'body') { see(g, 'hold', 'mouth', 'seat'); if (call === 'human') see(g, 'look'); see(g.hold, 'left', 'right', 'both', 'part', 'thing'); for (const k of ['left', 'right', 'both']) see((g.hold as Record<string, unknown> | undefined)?.[k], 'part', 'thing'); see(g.doing, 'with', 'at', 'to'); if (call === 'human' && typeof g.at === 'string') see(g, 'at'); } if (call === 'bird') { see(g, 'hold'); see(g.bill, 'hold', 'holds'); } if (['human', 'body', 'thing', 'vehicle', 'bird', 'insect'].includes(call)) see(g, 'on'); if (call === 'smoke') see(g, 'from'); if (call === 'flower') see(g, 'in'); return out.filter(m => typeof m.of[m.key] === 'string' || (Array.isArray(m.of[m.key]) && m.key === 'on'));
  }
  protected missing(call: string, spec: unknown): string[] { return [...new Set(this.mentions(call, spec).map(m => m.of[m.key]).filter((v): v is string => typeof v === 'string' && !Naming.WORDS.test(v.trim()) && !this.there(v)))]; }
  protected heldCount = 1;
  /** Those whose things have come are made; with `all` the rest as well, without what they named. */
  protected wake(all = false): void {
    for (let again = true; again;) { again = false; for (const w of [...this.waits]) { if (!all && w.need.some(k => !this.there(k))) continue; this.waits.splice(this.waits.indexOf(w), 1); const made = w.make(); if (made instanceof THREE.Object3D) this.standsFor.set(w.shell, made); again = true; break; } }
    this.nowMeant();
  }
  /** Whatever was said of something that another now stands for is said of that one. */
  protected nowMeant(): void { if (this.standsFor.size) { const now = (o: THREE.Object3D) => this.standsFor.get(o) ?? o; for (const s of this.shots) if (s.subject) s.subject = s.subject.map(o => (o instanceof THREE.Object3D ? now(o) : o)); this.photoOf = this.photoOf.map(now); } }

  /** What stands on each thing already, as the ground it takes: the next one is put beside it when nobody says where. */
  protected readonly taken = new Map<THREE.Object3D, THREE.Box2[]>();
  /** What the makers of what lives are lent. */
  protected get lent() { return { form: (m: Parameters<Geo['form']>[0], o?: Record<string, unknown>) => { const d = o?.detail as { amplitude: number; scale: number; octaves?: number } | undefined; return this.geo.form(m.map(q => finest(q)), { ...o, wish: true, ...(d && d.scale > 9999 ? { detail: { ...d, scale: 9999 } } : {}) } as Parameters<Geo['form']>[1]); }, strands: (l: Parameters<Geo['strands']>[0], o: Parameters<Geo['strands']>[1]) => this.geo.strands(l, o), seed: this.arm.seed }; }
  /** Who goes over the ground, and feels how high it is all along the way. The land takes its shape last, when it is known where the eye is: it is felt again then, or a foot hangs by what the shape has changed. */
  protected readonly feels: (() => void)[] = [];
  protected feltOn: THREE.BufferGeometry | null = null;
  /** Whether anything in the scene was described, not modelled by hand. */
  describes(): boolean { let any = false; this.arm.scene.traverse(o => { any ||= o.userData.armatureDescribed !== undefined; }); return any || !!this.natureInstance; }
  /** Everything stands high over a town, and there is no ground at its height. */ protected high = false;
  protected carried = false;
  /** The photograph as it was last asked for. */ protected lastPhoto: [string, PhotoOptions] | null = null;
  /** What was described, by the calls that did it. */
  protected readonly kinds = new Set<string>();
  /** What stands on nothing, as it was made. */
  protected readonly loose: THREE.Object3D[] = [];
  /** A place in nature (nature/site.ts): the ground out to the horizon, and what grows, lies and flows there. What is said is kept, and made when the camera is known. */
  protected natureInstance: Nature | null = null;
  protected open: THREE.Mesh | null = null;
  /** What of a place the program has made itself: a water lays its own bed only where there is none. */
  protected readonly grown = new Set<string>();
  /** Buildings, streets, rooms and what stands in them, from their descriptions (places/): each comes back as one assembly, with the places on it that other things can be put. */
  protected placed: Places | null = null;
  /** Boats, and where each lies: one made before there was any water stands on chocks until there is. */
  protected readonly craft: { of: THREE.Group; name: string; hulk: Hulk; y: number; ashore: boolean; chocks: THREE.Group | undefined; said: boolean }[] = [];
  /** The camera a street or a room was looked at with when it was made: along the street, or from inside the room. */
  protected brought: { by: 'street' | 'room'; camera: THREE.PerspectiveCamera } | null = null;
  /** A piece of something that moves: one skin over bones, which stays the part it was. */
  protected boned(mesh: THREE.Mesh): THREE.SkinnedMesh { const s = overBones(mesh); mesh.removeFromParent(); this.fixed.delete(mesh); this.arm.scene.add(s); this.fixed.add(s); return s; }
  /** What sits on somebody who goes about has its place counted from them, and looks their way: the way they go begins where there is room for it, and not where the program put them. */
  protected aboard<T extends object>(spec: T): T {
    const g = (spec && typeof spec === 'object' ? spec : {}) as { on?: unknown; at?: unknown; facing?: unknown }, o = typeof g.on === 'string' ? this.arm.scene.getObjectByName(normalId(g.on)) : (g.on as THREE.Object3D | undefined)?.isObject3D ? g.on as THREE.Object3D : null, p0 = asPoint(g.at), p = p0 && (p0.length > 2 ? p0 : [p0[0], 0, p0[1]]); if (!o || !p) return spec;
    let top = o; while (top.parent && top.parent !== this.arm.scene) top = top.parent; if (!Array.isArray(top.userData.armatureWay)) return spec; top.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(top), s = b.getSize(new THREE.Vector3()), had = this.askedAs.get(top)?.spec, f0 = asPoint(had?.at) ?? [0, 0, 0], from = f0.length > 2 ? f0 : [f0[0], 0, f0[1]], dx = p[0] - from[0], dz = p[2] - from[2]; if (p[0] >= b.min.x && p[0] <= b.max.x && p[2] >= b.min.z && p[2] <= b.max.z && Math.hypot(top.position.x - from[0], top.position.z - from[2]) < 0.5) return spec; if (Math.hypot(dx, dz) > 0.62 * Math.max(s.x, s.z)) return spec;
    const heads = top.userData.armatureHeads, said = had?.facing, turn = typeof heads === 'number' && typeof said === 'number' ? heads - said : 0, a = THREE.MathUtils.degToRad(turn), c = Math.cos(a), q = Math.sin(a); return { ...spec, at: [top.position.x + dx * c + dz * q, p[1], top.position.z - dx * q + dz * c], ...(typeof g.facing === 'number' ? { facing: g.facing + turn } : {}) };
  }
  /** The place that was said. A thing is no place, though it has one: read as one, the foot of a flower was where the bee sat. */
  protected spotOf(g: { at?: unknown; on?: unknown }): number[] | null { return asPoint(g.at) ?? ((g.on as THREE.Object3D | null | undefined)?.isObject3D ? null : asPoint(g.on)); }
  /** Whoever is only rough so far, and how each is made whole. A person takes seconds, and the kit makes one again whenever it finds a better place, a reach or a look for them: so until everybody stands, only the bones, the places and a rough body are made, and the head, the hands, the clothes and the hair once, at the end. A program that looks at what they are made of has them whole at once. */
  protected readonly rough = new Map<THREE.Object3D, () => void>();
  protected settled = false;
  /** Off where only the places are wanted, as when many programs are counted through. */ static flesh = true;
  protected allWhole(): void { this.settled = true; if ((this.constructor as typeof Naming).flesh) for (const whole of [...this.rough.values()]) whole(); }
  /** Of what is named, the thing that somebody can look out of: the board with the hole in it, the box, the boot. */
  protected holed(k: string, who: THREE.Object3D): THREE.Object3D | null { const fit = (t: string): THREE.Object3D | undefined => this.named(t).find(x => x.o !== who && !LIVES.has(x.o) && !COUNTRY.has(x.o) && !HORIZON.has(x.o) && !x.o.userData.armatureShell)?.o, m = /\b(?:in|of|through|under|between)\s+(.+)$/i.exec(k); return (m && fit(m[1])) ?? fit(k) ?? null; }
  /** What everybody was asked for with, for when more is heard of them afterwards. */
  protected readonly askedAs = new Map<THREE.Object3D, { call: string; id: string; spec: Record<string, unknown> }>();
  /** A thing by the words its own description used: "flowers" is the bouquet one of whose parts is flowers. */
  protected spoken(k: string): { o: THREE.Object3D; at: THREE.Vector3 | null } | null { const W = k.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2).map(w => w.replace(/s$/, '')), last = W[W.length - 1]; if (!last) return null; for (const [o, t] of this.toldOf) if (t.has(last) && o.parent) return { o, at: null }; return null; }
  protected readonly toldOf = new Map<THREE.Object3D, Set<string>>();
  /** Views from inside a room, worked out again when what they are of has been put elsewhere. */
  protected readonly aims = new Map<string, () => void>();
}
