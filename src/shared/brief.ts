// The production brief. The surface or the model fills
// what it knows; the harness, by rule, decides what is still missing and asks at most five
// questions in one batch, each with options and a default. Pure: no environment imports.

export const KINDS = ['human', 'vehicle', 'animal', 'building', 'product', 'plant', 'scene', 'object'] as const;
export type SubjectKind = (typeof KINDS)[number];
import { TIERS, type Tier } from './tiers.ts';
export const PROFILES = ['mobile-web', 'desktop-web', 'showcase'] as const;
export const SCOPES = ['still', 'loop', 'sequence', 'interactive'] as const;
export type Source = 'form' | 'answer' | 'default';

export interface Subject {
  id: string; kind: SubjectKind;
  /** What the request or the user said about it (who, identity, attire, species, markings ...). */
  given: Record<string, string>;
  /** The scene id the subject is built as; facts about it are checked on that object. */
  object?: string;
}
export interface Brief {
  request: string;
  subjects: Subject[];
  style: string;
  fidelity: string;
  /** `tier` is the budget of one item; the profile is the budget of the scene. */
  target: { profile: (typeof PROFILES)[number]; tier?: Tier };
  /** The cameras that screen-space quality measures are taken from; none named means every solved shot. */
  delivery?: string[];
  motion: { scope: (typeof SCOPES)[number]; seconds: number; moments: string[] };
  interactive: boolean;
  references: { url?: string; file?: string; note?: string; licence?: string }[];
  mustHave: string[];
  exclude: string[];
  budget: { minutes: number };
  /** Where each top-level field and subject detail came from. */
  source: Record<string, Source>;
  /** Defaults taken without asking, in words the user can overturn. */
  assumptions: string[];
  /** Answers to questions, by question id. */
  answers: Record<string, string>;
  /** Changes to the device profile made after building began, in order. */
  profileChanges?: string[];
}
/** One thing, not a scene: the only case in which the budget of a single item is worth asking about. */
const singleItem = (b: Brief) => b.subjects.length === 1 && b.subjects[0].kind !== 'scene' && !b.target.tier;
export interface Question { id: string; fills: string; text: string; options: string[]; default: string; why: string; impact: number }

export const DEFAULTS = {
  style: 'realistic', fidelity: 'detailed', profile: 'desktop-web' as const,
  motion: { scope: 'still' as const, seconds: 0, moments: [] as string[] }, interactive: false, minutes: 30,
};
export const MAX_QUESTIONS = 5;
/** The most subjects a brief holds. Questions are capped at five whatever their number. */
export const MAX_SUBJECTS = 12;
const KIND_WORDS: [SubjectKind, string][] = [
  ['human', 'person people character human man woman child figure avatar npc player'], ['vehicle', 'car truck vehicle plane aircraft ship boat train bike rocket spacecraft'],
  ['animal', 'animal creature bird fish dog cat horse dragon monster'],
  ['building', 'building house tower temple architecture structure gate wall bridge castle shop hut monument landmark shrine fort cathedral church'],
  ['plant', 'plant tree vegetation foliage flower grass bush forest nature'],
  ['scene', 'scene terrain landscape environment ground world village city town room street setting background sky mountain cliff hill path road water'],
  ['product', 'product gadget device appliance furniture tool toy'],
];
const KIND_OF = new Map(KIND_WORDS.flatMap(([kind, words]) => words.split(' ').map(w => [w, kind] as [string, SubjectKind])));
/** One of the kinds, from whatever word was given: the nearest, or "object". */
export function kindOf(v: unknown): SubjectKind {
  const k = String(v ?? '').toLowerCase().trim();
  if (KINDS.includes(k as SubjectKind)) return k as SubjectKind;
  if (!k || k === 'undefined') return 'undefined' as SubjectKind;
  // Whole words only ("cathedral" is not a cat), the last word first: in "village gate" the gate is the thing.
  for (const w of k.split(/[^a-z]+/).filter(Boolean).reverse()) { const kind = KIND_OF.get(w) ?? KIND_OF.get(w.replace(/s$/, '')); if (kind) return kind; }
  return 'object';
}

export function emptyBrief(request = ''): Brief {
  return {
    request, subjects: [], style: DEFAULTS.style, fidelity: DEFAULTS.fidelity, target: { profile: DEFAULTS.profile },
    motion: { ...DEFAULTS.motion, moments: [] }, interactive: DEFAULTS.interactive, references: [], mustHave: [], exclude: [],
    budget: { minutes: DEFAULTS.minutes }, source: { style: 'default', fidelity: 'default', profile: 'default', motion: 'default', moments: 'default' }, assumptions: [], answers: {},
  };
}

const fail = (msg: string): never => { throw new Error(msg); };
const str = (v: unknown, what: string, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fail(`${what} must be a non-empty string`));
const strs = (v: unknown, what: string) => (Array.isArray(v) ? v.slice(0, 20).map((x, i) => str(x, `${what}[${i}]`, 200)) : fail(`${what} must be a list of strings`));

/** Fields the surface or the model sets; each one set counts as given (source "form"). Unknown
 * keys and wrong values are errors, so a misspelled field is never silently a default. */
export function setFields(b: Brief, set: Record<string, unknown>): Brief {
  const out: Brief = JSON.parse(JSON.stringify(b));
  const allowed = ['request', 'subjects', 'style', 'fidelity', 'profile', 'tier', 'delivery', 'motion', 'interactive', 'references', 'mustHave', 'exclude', 'minutes'];
  // Other words models use for the same fields. A field that is none of these is still an error, so a misspelling is
  // never silently a default; these were each refused in real runs, one refusal a turn (2026-12-20).
  const given0 = { ...(set ?? {}) } as Record<string, unknown>, has = (k: string) => given0[k] !== undefined;
  const rename = (from: string, to: string) => { if (has(from)) { if (!has(to)) given0[to] = given0[from]; delete given0[from]; } };
  rename('detail', 'fidelity'); rename('device', 'profile'); rename('target', 'profile'); rename('description', 'request'); rename('must_have', 'mustHave'); rename('mustInclude', 'mustHave'); rename('avoid', 'exclude');
  if (typeof given0.profile === 'string') { const p = given0.profile.toLowerCase().trim(), w = new Set(p.split(/[^a-z]+/)), any = (...xs: string[]) => xs.some(x => w.has(x)); given0.profile = PROFILES.includes(p as never) ? p : any('phone', 'mobile', 'tablet') ? 'mobile-web' : any('showcase', 'hero', 'cinematic') ? 'showcase' : any('desktop', 'web', 'browser', 'laptop', 'pc') ? 'desktop-web' : given0.profile; }
  // "medium - blocky shapes": a level with a remark after it is the level. Anything else is kept as it was written.
  if (typeof given0.fidelity === 'string') { const m = /^\s*(low|medium|high|blockout)\s*(?:\s[-\u2013]\s|[:,;(]|$)/i.exec(given0.fidelity); if (m) given0.fidelity = m[1].toLowerCase(); }
  // Motion given as a word: "none" and "still" are a still scene; a scope's own name is that scope.
  if (typeof given0.motion === 'string') { const m = given0.motion.toLowerCase().trim(); given0.motion = { scope: /^(none|no|still|static|off)$/.test(m) ? 'still' : m }; }
  for (const [k, given] of Object.entries(given0)) {
    let v = given;
    if (!allowed.includes(k)) fail(`brief: unknown field "${k}"; use ${allowed.join(', ')}`);
    switch (k) {
      case 'request': out.request = str(v, 'request', 2000); break;
      case 'subjects': {
        // A map { id: { kind } } is what small models send; it means the same as the list.
        if (v && typeof v === 'object' && !Array.isArray(v)) v = Object.entries(v as Record<string, unknown>).map(([id, x]) => ({ id, ...(x && typeof x === 'object' ? x as object : { kind: x }) }));
        // One sentence for the whole thing is one subject: the scene.
        if (typeof v === 'string' && v.trim()) v = [{ id: 'scene', kind: 'scene', given: v }];
        if (!Array.isArray(v) || !v.length || v.length > MAX_SUBJECTS) fail(`brief.subjects: give 1 to ${MAX_SUBJECTS} subjects as a list, each { id, kind, given?, object? }${Array.isArray(v) && v.length > MAX_SUBJECTS ? `; ${v.length} were given: keep the main things and fold the rest into one "scene" subject` : ''}`);
        out.subjects = (v as Record<string, unknown>[]).map((s, i) => {
          const id = str(s?.id, `subjects[${i}].id`, 40).toLowerCase().replace(/\s+/g, '-');
          if (!/^[a-z][a-z0-9-]*$/.test(id)) fail(`subjects[${i}].id "${id}": use a short lowercase name`);
          // A kind in other words is taken as the nearest of ours; one that matches nothing is an "object", and the brief says so.
          const kind = kindOf(s?.kind);
          if (!KINDS.includes(kind)) fail(`subjects[${i}].kind "${String(s?.kind)}": use one of ${KINDS.join(', ')}`);
          const given: Record<string, string> = {};
          // What is known about the subject: { detail: text }. A sentence on its own is taken as its description
          // (it was once read letter by letter, and refused with "given.3 must be a non-empty string").
          const g = typeof s?.given === 'string' ? (s.given.trim() ? { description: s.given } : {}) : s?.given ?? {};
          if (typeof g !== 'object' || Array.isArray(g)) fail(`subjects[${i}].given: an object of details such as { identity: 'a Boeing 747', colour: 'red' }, or one sentence`);
          for (const [gk, gv] of Object.entries(g as Record<string, unknown>)) given[str(gk, 'given key', 40)] = str(gv, `subjects[${i}].given.${gk}`);
          const prev = b.subjects.find(p => p.id === id);
          const object = s?.object === undefined ? prev?.object : str(s.object, `subjects[${i}].object`, 48).toLowerCase();
          return { id, kind, given: { ...(prev?.given ?? {}), ...given }, object };
        });
        break;
      }
      case 'style': out.style = str(v, 'style', 60); out.source.style = 'form'; break;
      case 'fidelity': out.fidelity = str(v, 'fidelity', 60); out.source.fidelity = 'form'; break;
      case 'profile': if (!PROFILES.includes(v as never)) fail(`profile must be one of ${PROFILES.join(', ')}`); out.target.profile = v as Brief['target']['profile']; out.source.profile = 'form'; break;
      case 'tier': if (!TIERS.includes(v as never)) fail(`tier must be one of ${TIERS.join(', ')}`); out.target.tier = v as Tier; out.source.tier = 'form'; break;
      case 'delivery': out.delivery = strs(v, 'delivery').map(n => (/^[A-Za-z0-9 _.-]{1,40}$/.test(n) ? n : fail(`delivery: "${n.slice(0, 40)}" is not a camera name (letters, digits, spaces, _ . -)`))).slice(0, 8); break;
      case 'motion': {
        const m = v as Record<string, unknown>;
        if (typeof m.scope === 'string' && /^(none|no|static|off)$/i.test(m.scope.trim())) m.scope = 'still';
        if (m.scope !== undefined) { if (!SCOPES.includes(m.scope as never)) fail(`motion.scope must be one of ${SCOPES.join(', ')}`); out.motion.scope = m.scope as Brief['motion']['scope']; out.source.motion = 'form'; }
        if (m.seconds !== undefined) { const s = Number(m.seconds); if (!(s >= 0 && s <= 600)) fail('motion.seconds must be 0 to 600'); out.motion.seconds = s; }
        if (m.moments !== undefined) { out.motion.moments = strs(m.moments, 'motion.moments'); out.source.moments = 'form'; }
        break;
      }
      case 'interactive': out.interactive = !!v; break;
      case 'references': out.references = (Array.isArray(v) ? v : fail('references must be a list')).slice(0, 20).map((r: Record<string, unknown>) => ({ url: r?.url === undefined ? undefined : str(r.url, 'reference url', 500), file: r?.file === undefined ? undefined : str(r.file, 'reference file', 200), note: r?.note === undefined ? undefined : str(r.note, 'reference note'), licence: r?.licence === undefined ? undefined : str(r.licence, 'reference licence', 120) })); break;
      case 'mustHave': out.mustHave = strs(v, 'mustHave'); break;
      case 'exclude': out.exclude = strs(v, 'exclude'); break;
      case 'minutes': { const m = Number(v); if (!(m > 0 && m <= 600)) fail('minutes must be 1 to 600'); out.budget.minutes = m; break; }
    }
  }
  return out;
}

/** Subject details that matter by kind, asked only when absent. */
const SUBJECT_RULES: Record<SubjectKind, { key: string; impact: number; text: (id: string) => string; options: string[]; why: string; when?: (s: Subject) => boolean }[]> = {
  human: [
    { key: 'who', impact: 5, text: id => `Who is the ${id}?`, options: ['An adult, build and sex unspecified', 'An adult woman', 'An adult man', 'A child'], why: 'Sets proportions, build and the body the rest is fitted to.' },
    { key: 'attire', impact: 3, text: id => `What does the ${id} wear?`, options: ['Clothing that fits the scene', 'Everyday clothes', 'A uniform or protective suit fitting the scene'], why: 'Decides the silhouette and what is researched.' },
  ],
  vehicle: [
    { key: 'identity', impact: 5, text: id => `Which ${id}?`, options: ['An invented but plausible one', 'A named real one (say which)'], why: 'Decides whether real dimensions and parts are researched.' },
    { key: 'markings', impact: 3.5, text: id => `Should the ${id} carry real markings or insignia?`, options: ['No markings', 'Generic markings', 'Real markings (insignia are protected; used only with permission)'], why: 'Real insignia carry legal limits; generic ones do not.', when: s => !/invented/i.test(s.given.identity ?? '') },
  ],
  animal: [{ key: 'species', impact: 5, text: id => `Which species is the ${id}?`, options: ['A common species fitting the scene', 'A named species (say which)'], why: 'Sets anatomy and proportions.' }],
  building: [{ key: 'identity', impact: 5, text: id => `Which ${id}?`, options: ['An invented but plausible one', 'A named real one (say which)'], why: 'Decides whether real dimensions are researched.' }],
  product: [{ key: 'identity', impact: 5, text: id => `Which ${id}?`, options: ['An invented but plausible one', 'A named real one (say which)'], why: 'Decides whether real dimensions are researched.' }],
  plant: [{ key: 'species', impact: 3, text: id => `Which kind of ${id}?`, options: ['A common one fitting the scene', 'A named species (say which)'], why: 'Sets the shape and leaf form.' }],
  // A scene has no single subject to identify: what changes the build is when it is set and what the camera shows.
  scene: [
    { key: 'setting', impact: 3.5, text: id => `When is the ${id} set, and in what weather?`, options: ['Daytime, clear', 'Night', 'Overcast or rain', 'Sunset or dawn'], why: 'Decides the lighting, the sky and every wet or dry surface.' },
    { key: 'focus', impact: 3, text: id => `What should the camera show of the ${id}?`, options: ['The whole scene', 'One part of it (say which)'], why: 'Decides where the detail goes and how the shot is framed.' },
  ],
  object: [{ key: 'identity', impact: 4, text: id => `Which ${id}?`, options: ['An invented but plausible one', 'A named real one (say which)'], why: 'Decides whether real dimensions are researched.' }],
};
/** Whether a request says that something moves. What it says so with are verbs, and most of them are nouns too: a man running, and running shoes; a ball that rolls, and bread rolls; a plane landing, and the landing of a stair. */
const THINGS = 'shoes?|boots?|sticks?|gear|gloves?|kit|suits?|trunks|costumes?|caps?|hats?|helmets?|goggles|jackets?|pools?|boards?|boats?|cars?|bikes?|tracks?|machines?|wheels?|pins?|hills?|stock|buttress(?:es)?|saucers?|stages?|strips?|craft|nets?|lights?|chairs?|castles?|schools?|lessons?|rinks?|ranges?|poles?|circles?|hours|vans?|boxes|frames?|crops?';
/** What lies or stands where it is, though a road runs to the sea, a bridge crosses a river and light falls on a floor. */
const LIES = 'roads?|streets?|paths?|tracks?|trails?|lanes?|walls?|fences?|hedges?|bridges?|rails?|railways?|lines?|pipes?|cables?|cracks?|seams?|stripes?|ridges?|corridors?|stairs?|staircases?|steps|borders?|beams?|lights?|sunlight|moonlight|shadows?|hair';
const VERB = 'walk|run|jog|sprint|race|gallop|trot|canter|leap|jump|hop|crawl|march|stroll|chase|swim|surf|sail|row|fly|soar|glide|hover|flap|ride|cycle|drive|speed|ski|skate|slide|roll|tumble|spin|rotate|whirl|twirl|dance|sway|swing|rock|wave|bounce|juggle|fall|move|travel|drift|launch|land|turn|open|close|blow'.split('|');
const doing = (v: string): string => (v === 'ski' ? 'skiing' : /^[^aeiou]*[aeiou][bdgmnpt]$/.test(v) ? `${v}${v.at(-1)}ing` : v === 'travel' ? 'travell?ing' : `${v.replace(/e$/, '')}ing`), does = (v: string): string => (/(?:ch|sh)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`);
const SMALL = 'of|with|in|on|at|by|from|for|to|into|onto|over|under|near|and|or|through|across|along|beside|behind|down|up';
const SAYS = [
  // "running along", "dancing", "riding a wave"; not "the running shoes", "an opening in the rock", "a road running to the sea".
  new RegExp(`(?<!\\b(?:${LIES})\\s+)(?<!\\b(?:an?|the|this|stairs?|upper|lower|small|narrow|wide)\\s+(?=(?:open|clos|land|turn)ing))\\b(?:${VERB.map(doing).join('|')})\\b(?!\\s+(?:${THINGS})\\b)(?!(?<=turning)\\s+(?:on|off)\\s*(?:[.,;]|$))(?!(?<=opening)\\s+(?:in|on)?to\\b)`, 'i'),
  // "a boy in a yellow raincoat rides", "she walks", "a set where the knight moves"; not "the waves", "a plate of bread rolls".
  new RegExp(`\\b(?:he|she|it|who|which|that|(?:an?|the|his|her|its|their|my|your|our|one|each|every|another)(?:\\s+(?!(?:${SMALL})\\b)[\\w'-]+){1,4})\\s+(?<!\\b(?:${LIES})\\s+)(?:${VERB.map(does).join('|')})\\b(?!\\s+of\\b)(?!(?<=turns)\\s+(?:on|off)\\b)`, 'i'),
  // "two men walk", "birds fly"; not "a garden walk", "a fly on a wall".
  new RegExp(`\\b(?:they|men|women|people|children|mice|geese|sheep|fish|deer|(?!(?:${LIES})\\b)[\\w-]*[^\\Ws]s)\\s+(?:${VERB.join('|')})\\b(?!\\s+(?:on|off|of)\\b)`, 'i'),
  // Told to, not only the thing of that name: "make the fish swim", "let it fall".
  new RegExp(`\\b(?:make|let|have|should|must|will|to|can|and)\\b(?:(?![.;]).){0,40}?(?<!\\b(?:an?|the|its|his|her|each|one|every|of) )\\b(?:${VERB.join('|')}|grow)\\b(?! (?:of|on|off|over the shoulder|front|shutter|to look))`, 'i'),
  /\b(?:animat\w*|in motion|sequence|time-?lapse|loop(?:s|ing|ed)?|(?:walk|run|gallop|trot) cycle|(?:film|video|movie|clip) of (?:an?|the|his|her|my|our|two|three|some|people|somebody|someone)|taking off|takes off|crossing (?:an?|the|his|her|its|their|over)|grow(?:s|ing)? (?:from (?:an? |its |the )?(?:seed|bud|shoot)|taller|bigger|larger|higher))\b(?<!\b(?:bridges?|roads?|paths?|tracks?|lines?|beams?|cables?|pipes?|wires?) crossing \w+)/i,
];
export const saysItMoves = (request: string): boolean => SAYS.some(r => r.test(request));
const RESPONDS = /\b(turns? (?:on|off)|switch|click|toggle|press|interactive|button|tap)\b/i;
/** Asked to stand still after all: "make it a still picture", "stop him running". */
const STILLED = /\b(?:still (?:picture|image|scene|photo|frame)|(?:stands?|standing|holds?|holding|keep(?:s|ing)?|be|is) still|stop(?:s|ped)? (?:\w+ ){0,3}(?:mov|runn|walk|spinn|turn|danc|animat)\w*|(?:no|without|remove the|take out the) (?:movement|motion|animation)|freeze|frozen in)\b/i;
/** Whether something is to move in what is built. What the user answered counts before what a word of the request suggests, and where they were not asked it is what they are told was assumed: "a man running along a beach" was put down
 * as a sequence of moments, and he stood there in the middle of a step. A change that asks for movement, or for none, counts before both. */
export function isToMove(b: Brief | null, request: string, change = '', /** Whether a word of the request says so that is not known here. */ also = false): boolean {
  if (change && STILLED.test(change)) return false; if (change && saysItMoves(change)) return true;
  return b && b.source.motion !== 'default' ? b.motion.scope !== 'still' : also || saysItMoves(request);
}
const MOTION_OPTIONS = ['A still scene', 'A short loop', 'A sequence of moments', 'Interactive: it responds to clicks'];

/** What a request leaves open about something of which only the kind is known. "A boy in a yellow raincoat rides an elephant" says who, what they wear and what they ride: to be asked for it again was to be asked by somebody who
 * had not listened. Only "somebody", "an animal", "a real one" leave it open. */
const OPEN: Record<string, (request: string) => boolean> = {
  who: r => /\b(?:persons?|people|humans?|somebody|someone|figures?|characters?)\b/i.test(r) && !/\b(?:boys?|girls?|child|children|kids?|toddlers?|bab(?:y|ies)|teen\w*|wom[ae]n|m[ae]n|lad(?:y|ies)|old|young|elderly|male|female|grand\w+|mothers?|fathers?)\b/i.test(r),
  attire: r => OPEN.who(r) && !/\b(?:in (?:an?|his|her|their) [\w -]{2,40}|wear\w*|dressed|coat|raincoat|jacket|dress|shirt|suit|uniform|robe|armou?r|cloak|apron|hat)\b/i.test(r),
  setting: r => !/\b(?:sun(?:set|down|rise|ny|lit|shine|light)|dawn|dusk|twilight|golden hour|evening|morning|noon|midday|afternoon|daylight|by day|night(?:time|fall)?|midnight|moon(?:lit|light)|star(?:lit|ry)|(?:candle|lamp|torch|fire)(?:lit|light)|in the dark|darkness|overcast|cloudy|rain(?:y|ing|storm)?|drizzle|downpour|storm\w*|thunder\w*|wind(?:y|swept)|gale|snow(?:y|ing|storm|fall)|blizzard|fog(?:gy)?|mist(?:y)?|haz[ey])\b/i.test(r),
  species: r => /\b(?:animals?|creatures?|beasts?|pets?|monsters?|plants?|flowers?|trees?)\b/i.test(r), identity: r => /\b(?:real|actual|famous|exact|replica|existing|historic\w*)\b/i.test(r), markings: () => false,
};
/** What is still missing, as at most five questions, most expensive to change later first. */
export function questions(b: Brief): Question[] {
  const qs: Question[] = [];
  for (const s of b.subjects) for (const r of SUBJECT_RULES[s.kind]) {
    if (s.given[r.key] || b.answers[`${s.id}.${r.key}`] || (r.when && !r.when(s)) || ((s.id === s.kind || r.key === 'setting') && b.request.trim() && OPEN[r.key]?.(b.request) === false)) continue;
    qs.push({ id: `${s.id}.${r.key}`, fills: `subjects.${s.id}.given.${r.key}`, text: r.text(s.id), options: r.options, default: r.options[0], why: r.why, impact: r.impact });
  }
  if (b.source.style === 'default' && !b.answers.style) qs.push({ id: 'style', fills: 'style', text: 'How realistic should it look?', options: ['Realistic', 'Stylised', 'Low-poly'], default: 'Realistic', why: 'Changes every material and the level of detail.', impact: 4 });
  // Detail and device: asked together when neither is given, else only the missing one.
  const fd = b.source.fidelity === 'default', pd = b.source.profile === 'default';
  if ((fd || pd) && !b.answers.fidelity) qs.push(fd && pd
    ? { id: 'fidelity', fills: 'fidelity, target.profile', text: 'How detailed, and for which device?', options: ['Detailed, for a desktop browser', 'A quick blockout, for a desktop browser', 'Light enough for a phone', ...(singleItem(b) ? ['Detailed, one item for a web catalogue or AR on a phone'] : [])], default: 'Detailed, for a desktop browser', why: 'Sets the polygon and texture budget.', impact: 3 }
    : fd ? { id: 'fidelity', fills: 'fidelity', text: 'How detailed?', options: ['Detailed', 'A quick blockout'], default: 'Detailed', why: 'Sets how far modelling goes before motion and lighting.', impact: 2 }
    : { id: 'fidelity', fills: 'target.profile', text: 'Which device must it run on?', options: ['A desktop browser', 'A phone', 'A showcase machine'], default: 'A desktop browser', why: 'Sets the polygon and texture budget.', impact: 3 });
  // Whether anything moves is asked unless the caller said (it was never asked, and a request for
  // "a lamp that turns on" ended as a still with nothing recorded). It ranks high only
  // when the request's own words say something moves or responds.
  if (b.source.motion === 'default' && !b.answers.motion) {
    const responds = RESPONDS.test(b.request), moves = saysItMoves(b.request);
    qs.push({ id: 'motion', fills: 'motion.scope', text: 'Should anything move or respond?', options: MOTION_OPTIONS, default: responds ? MOTION_OPTIONS[3] : moves ? MOTION_OPTIONS[2] : MOTION_OPTIONS[0], why: 'A still, a loop, a sequence and an interactive scene are built differently from the first part on.', impact: responds || moves ? 4.2 : 1.5 });
  }
  // For anything that moves, which moments it shows decides the key poses: it outranks style (the
  // worked Mars example asks it; attire and detail are the ones the five-question cap cuts).
  if (b.motion.scope !== 'still' && b.source.moments === 'default' && !b.answers.moments) qs.push({ id: 'moments', fills: 'motion.moments', text: 'Which moments should it show?', options: ['Beginning, middle and end of what happens', 'The single most telling moment', 'These moments (list them)'], default: 'Beginning, middle and end of what happens', why: 'Decides the key poses the motion is built between.', impact: 4.5 });
  // Stable order: impact, then the order of declaration.
  return qs.map((q, i) => ({ q, i })).sort((x, y) => y.q.impact - x.q.impact || x.i - y.i).map(x => x.q).slice(0, MAX_QUESTIONS);
}

/** Apply answers by question id. An answer is one of the options or free text for "(say which)". */
export function answer(b: Brief, answers: Record<string, unknown>): Brief {
  const out: Brief = JSON.parse(JSON.stringify(b));
  for (const [id, raw] of Object.entries(answers ?? {})) {
    const v = str(raw, `answer ${id}`, 300);
    // An option that asks for a name is not itself an answer: it left nothing to research.
    if (/\((?:say which|list them)\)\s*$/i.test(v)) fail(`answer ${id}: "${v}" asks for more; give the name or the list itself`);
    if (id === 'style') { out.style = v.toLowerCase(); out.source.style = 'answer'; out.answers[id] = v; continue; }
    if (id === 'fidelity') {
      if (!/blockout|detail|phone|mobile|desktop|showcase/i.test(v)) fail(`answer fidelity: "${v.slice(0, 60)}" names neither a level of detail (detailed, a quick blockout) nor a device (desktop, phone, showcase)`);
      if (out.source.fidelity !== 'form') { out.fidelity = /blockout/i.test(v) ? 'blockout' : 'detailed'; out.source.fidelity = 'answer'; }
      if (out.source.profile !== 'form') { out.target.profile = /phone|mobile/i.test(v) ? 'mobile-web' : /showcase/i.test(v) ? 'showcase' : 'desktop-web'; out.source.profile = 'answer'; }
      // An answer that names a single item for a catalogue or a game also sets the item's own budget.
      if (out.source.tier !== 'form') { const t: Tier | null = /\bcatalogue\b|\bproduct page\b/i.test(v) || /\bAR\b/.test(v) ? (/desktop/i.test(v) ? 'web-desktop-item' : 'web-item') : /\bgame prop\b/i.test(v) ? 'game-prop' : null; if (t) { out.target.tier = t; out.source.tier = 'answer'; } }
      out.answers[id] = v; continue;
    }
    if (id === 'motion') {
      const scope = /interactive|click|respond/i.test(v) ? 'interactive' : /sequence|moments/i.test(v) ? 'sequence' : /loop/i.test(v) ? 'loop' : /still|nothing|no\b/i.test(v) ? 'still' : fail(`answer motion: "${v.slice(0, 60)}" is none of: ${MOTION_OPTIONS.join('; ')}`);
      out.motion.scope = scope; out.source.motion = 'answer'; if (scope === 'interactive') out.interactive = true;
      if (!out.motion.seconds) out.motion.seconds = scope === 'loop' ? 4 : scope === 'sequence' ? 12 : 0;
      out.answers[id] = v; continue;
    }
    if (id === 'moments') { out.motion.moments = [v]; out.source.moments = 'answer'; out.answers[id] = v; continue; }
    const [sid, key] = id.split('.');
    const s = out.subjects.find(x => x.id === sid);
    // Only a question the rules ask can be answered: a made-up key would sit in the brief as if the user had said it.
    if (!s || !key || !SUBJECT_RULES[s.kind].some(r => r.key === key)) fail(`answer "${id}": no such question; ids are those arm_brief listed`);
    out.answers[id] = v; s!.given[key] = v; out.source[`${sid}.${key}`] = 'answer';
  }
  return out;
}

/** Take the default for every open question and record it as an assumption (non-interactive runs,
 * and any doubt that comes up after the first revision). */
export function assumeDefaults(b: Brief): Brief {
  let out = b;
  for (const q of questions(b)) {
    out = answer(out, { [q.id]: q.default });
    out.assumptions = [...out.assumptions, `${q.text} Assumed: ${q.default}.`];
    out.source[q.id] = 'default';
  }
  // Anything past the five-question cap is assumed too.
  return questions(out).length ? assumeDefaults(out) : out;
}
