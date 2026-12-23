// A guided build: how a new scene is built by a model that sees, in the app, the command line and through MCP.
//
// One long conversation was the dear part of a build: every turn sent all that had been said again, and the model, asked whether its
// own picture was right, said yes. Here the harness holds the state, and the model is asked one thing at a time, each in a short
// conversation of its own: 1. what is there to see (the parts, where each is in the reference); 2. the first program, one section for
// each part, written more than once, each time from nothing, and the best of them kept; 3. rounds: somebody who does not know who made it
// says what is most wrong, that one section is rebuilt, and the two pictures are put side by side without a word on which is new. What is new
// stays only if it wins twice, so a build does not end on a worse picture than one it had. A deep build is the same with more first
// programs and more rounds, each judged with the part seen large as well.
import { readFileSync } from 'node:fs';
import type { ChatRequest, ModelClient, Part, ToolCall, ToolDef, Turn } from './models.ts';
import type { Session } from './harness.ts';
import { ALIVE, BEAST, VEHICLE, agentLoop, chatWithRetry, count, leftOut, noUsage, type Budget, type Stop, type Usage } from './driver.ts';
import { DOCS } from '../shared/docs.ts';
import { pieceFor } from '../shared/pieces.ts';
import { lookAdvice } from '../shared/quality.ts';
import { textTokens } from './bridge.ts';
import { hipsBelow, measuredSetup, readView, type Limb, type View } from '../shared/limbs.ts';
import { planOf, sectionNames, type Plan, type PlanPart } from '../shared/plan.ts';

/** What a build may spend by itself, inside the limits the user set: rounds, and tokens as a provider counts them. */
/** drafts: first programs written independently, the best of them built on. The same model's first try is now excellent, now poor, and no
 * number of rounds made a poor one as good as a good one was at the start: another try is the best-spent part of a build. redrafts: the best
 * one written once more against what was said of it. Rounds come last, few: they add what is missing, and past the first handful they were
 * as likely to spoil a part as to better it (measured over twelve builds). */
export const ORDINARY = { drafts: 3, redrafts: 1, rounds: 7, stopAfter: 3, tokens: 700_000 };
export const DEEP = { drafts: 5, redrafts: 2, rounds: 16, stopAfter: 5, tokens: 1_300_000 };
/** What each further first version puts first, so that they differ where it matters and not only by chance. */
const LEAN = [
  'Yours puts the outline first: go round the edge of every large part against the picture or the real thing, and give each as many points and masses as it takes to follow it.',
  'Yours puts richness first: twice as many pieces, masses and details as would do, every one that can be seen, in its place and at its size.',
  'Yours puts light, colour and material first: surfaces with a grain, colours off the picture, wear and variation, a light with a direction, and a setting that is finished to the edges.',
  'Yours puts space first: what is in front, what behind, how far apart; the view and the sizes are right before anything is detailed.',
];
/** Turns for a first program that passes, and for one section. */
const FIRST_TURNS = 10, FIRST_TRIES = 3, STEP_TURNS = 3;

const STUDY = `You take things apart for people who build them as 3D models. You are given a request, and often a reference picture. List the parts to build, the ones that carry the likeness first, 6 to 12 lines, each exactly:
name | left top right bottom | what it is: outline, size in metres, material, colour as #hex | detail; detail; detail; detail
name: one or two lowercase words joined by a dash (left-tower, fore-legs, collar). The four numbers say where it is in the reference picture, 0 to 1 (the ruler on its edges counts in tenths); a dash when there is no picture. Details: four to eight things that can be seen on it, each with a place and a size ("three rows of small square windows", "piping 8 mm thick along the front edge"), true of THIS picture and not of such things in general. Shadows and light on it are not details of it.
What has no seam on the real thing is ONE part, however large: the whole body of an animal with its head, neck and legs; a car's body with its wings; a jacket or a coat with both its sleeves, its collar and pockets. What sits on it (a mane, a tail, wheels, lamps) is a part each. A person: the head with its hair, each garment whole, the hands, the shoes, what is held.
The setting counts as parts too: the ground, what is behind, what lies about. Things there are many of (trees, houses, books) are one part. Leave out the sky, the light, and a flat background with whatever lettering or faint shapes are printed on it (a poster, a studio wall): they are not built. For a person or an animal add its joints after the parts, one line for each limb, every point as it is in the picture (the numbers here are another animal's):
joints | near fore leg | shoulder .68 .45 .080, elbow .67 .58 .050, wrist .68 .70 .034, foot .70 .84 .036
(name, across, down, and how thick the limb looks there, all shares of the picture as the ruler gives them; near is the side towards you, far the other.)
The trunk, neck and head of an animal are thick, so give both their edges at each place, six to nine places from the rump to the muzzle: the point on its top line, then the point straight across from it on its under line:
joints | trunk and head | rump .22 .40 .24 .58, loin .34 .39 .36 .57, ribs .50 .38 .52 .62, chest .64 .37 .66 .60, neck .72 .27 .78 .44, poll .78 .17 .80 .32, brow .84 .18 .84 .31, muzzle .92 .25 .91 .31
and its tail, down its middle, with how broad the whole of its hair is at each place:
joints | tail | root .20 .42 .03, bend .14 .50 .05, middle .12 .62 .07, tip .15 .78 .03
For a person use these names, L being the person's own left (on the right of the picture when they face you), in three lines, with places below or beside the edge guessed:
joints | trunk | crown .47 .08 .10, chin .48 .20 .06, shR .37 .36 .09, shL .62 .37 .09, hipR .45 .76 .09, hipL .55 .76 .09
joints | arms | elR .26 .53 .07, wrR .25 .35 .05, elL .73 .54 .07, wrL .62 .69 .05
joints | legs | knR .44 1.05 .08, anR .43 1.35 .05, knL .56 1.05 .08, anL .57 1.35 .05
and where clothes hide the trunk, how broad it is as worn, without the arms: the left and the right edge at each height:
joints | worn | shoulders .36 .37 .63 .37, chest .37 .50 .62 .50, waist .39 .64 .61 .64, hem .38 .77 .62 .77
and which way the face looks, in degrees, left and right as the picture has them:
face | turned 30 right | down 10 | tilted 0
For a person or an animal also the view: how far down the picture the eye's level lies (what is lower than the eye is seen from above; it can be over the top, -.2), how many metres high the whole picture is at the subject, and where down the picture the subject meets the ground:
view | horizon .30 | high 1.9 | foot .93
Last, whether or not there is a picture, which of the parts ARE the thing asked for and not its setting (a car with its wheels and lamps, not the road; an animal, not its branch), or the word all when a place, a room or a landscape was asked for, or when the thing is meant to be small in its surroundings:
subject | body, wheels, lamps
Reply with the lines and nothing else.`;
const CHECK = `You read places off a picture. On it are drawn the boxes and points somebody read off it before: a box for each part with its name, a dot for each joint, joined into limbs. Many are a little off. Compare each with what it should mark, and give the corrected lines, all of them, in exactly the form they had. A box touches the edges of its part on all four sides. A joint sits in the middle of the limb, at the bend. The ruler along the edges counts in tenths. Reply with the lines and nothing else.`;

const MEND_RUN = `The program below does not run. Mend the cause the error names, with one arm_run call and edits: [{ find, replace }] (find is text copied exactly from the program). Leave the rest as it is. If the same kind of mistake is made elsewhere in it, mend that in the same call.`;
const MEND = `The program below runs, but the scene fails checks. Mend exactly these, each where its cause is, with one arm_run call and edits: [{ find, replace }] (find is text copied exactly from the program). Change nothing else: not the look, not the sizes of things that are right. Where a failure is meant to be so (a post set into the ground), declare it as the message says.`;

const REVIEW = `You judge pictures of 3D models for a studio. You are given a request, sometimes the reference picture it was to match, and one or two attempts at it by people you do not know. Be exact and hard to please.
Reply in exactly this form:
BETTER: 1 or 2   (only when there are two attempts: the one the person who asked would rather have. What counts, in this order: nothing broken, buried, floating or missing; the outline and proportions of the reference or the real thing; how much of it is there and how well it is made; light and colour)
WRONG:
part | what is wrong with it in the better attempt, and where | what to build instead: its shape, size beside its neighbours, how many, its colour
(three to five such lines about what you see in the better attempt NOW, first the one whose repair would improve the whole picture most. part is one of the part names you are given, or NEW and a name for something that is missing, or light, or camera. A large part that is plain, empty or of the wrong shape comes before a small one that lacks a detail.)`;

const FIRST = `You build three.js scenes with Armature, a harness that runs your program, measures the live scene and says what is wrong. Here you write the first program: the whole thing at once, every part at its true size, place, outline and colour, as detailed as the worked examples in the reference below. Somebody then judges the picture, and the parts are bettered one at a time.
- One arm_run with the whole program in code. If something fails, the reply says what, where and by how much: mend that with edits: [{ find, replace }].
- Start from the worked example nearest to each part: copy its code whole into that part's section, then change its points, sizes, colours and extras into what is asked for. Never a simpler version of your own.
- What stands by the dozen (trees, houses, rocks) is the worked example's own function called many times with other numbers, dense enough to fill its box, never cones and boxes.
- Every section keeps its header line as given. Every object is named "<section name>-...".
- With a reference picture, everything is where it is in the picture: const pic = picture('hero', { horizon, eye, fov, distance }) in setup, and every place read off the picture's ruler as (u, v) and turned into metres by pic.trace, pic.ground, pic.stand, pic.on or pic.lay. The harness then measures each part against its box.
- Things that join or are set into each other (a gate in its wall, a lamp on its post) are one assembly, or say so with arm.allow.overlap(a, b, reason); two faces never lie in the same plane.
- Fill the picture: no bare ground, no empty distance, no flat box where the real thing has a shape.`;

const STEP = `You build three.js scenes with Armature, a harness that runs your program, measures the live scene and says what is wrong. The scene stands; here you rebuild ONE section of its program so that the picture gets visibly better. Your picture is then put beside the present one before somebody who does not know which is which, and the better is kept: a few numbers nudged change nothing; a section written anew, with the right shape and everything that can be seen on the real thing, does.
- Reply with one arm_run call: section: its name, code: all the lines that go under its header line. The other sections stay as they are; use the names they define. If another place must change too (a constant in setup, a thing in the way), add edits: [{ find, replace }] to the same call.
- Look at the pictures first: where is it off in outline, proportion, place, number, colour? Mend the largest of these, then add what is missing.
- Keep the objects' names beginning "<section>-". If the run fails, the reply says why: mend it with a second call.`;

/** Lines of the guide to programs that a guided build has no use for. */
const NOT_HERE = /arm_brief|arm_judge|arm_state|arm_research|arm_solve|Free parameters|Every arm_run returns|To change a program/;
/** Asked to move, not only drawn in a movement or made to be opened: "an animal", "an open car", "turned to the left" do not count. */
export const MOVING = /\b(animat\w*|animation|moves?|moving|spins?|spinning|rotates?|rotating|walks|walking (cycle|loop)|flies|swings|swinging|clicks?|clicked|hover(s|ed|ing)?|opens|opening and closing|closes|drives (off|away|along|around|past)|loops?|over \d+ seconds|turns (on|round|around|slowly)|turning (round|around|slowly)|swims|swimming (about|around|past|along|in circles)|waves (its|his|her|their|a) \w+|waving (its|his|her|their|a) \w+|wagging|flapping (its|his|her|their|slowly)|bounc(es|ing)|sway(s|ing)|blinking|drift(s|ing) (past|by|across|down)|rolling (along|past|down))\b/i;

const KIND: Record<string, string> = { anatomy: 'human', posed: 'human', traced: 'animal', dog: 'animal', bird: 'animal', animal: 'animal', vehicle: 'vehicle', building: 'building', product: 'product', nature: 'scene' };
/** The kinds of subject the topics of a brief stand for, as a production brief names them. */
export const kindsAbout = (topics: string[]): string[] => [...new Set(topics.map(t => KIND[t]).filter(Boolean))];

export interface GuidedContext {
  client: ModelClient; session: Session; brief: string; deep: boolean; budget: Budget;
  /** The guide to programs, as the driver has it for this run, and the reference pages the brief is about. */
  guide: string; about: string[]; tools: ToolDef[];
  /** Runs a tool call (the driver's own: seeds, coaching on failures, the user's answers). */
  execute(call: ToolCall, picture: boolean): Promise<{ parts: Part[]; isError?: boolean }>;
  /** Set by the driver when programs keep failing to run, and the build moves to describing the scene. */
  gaveUp(): boolean;
  /** Puts the open questions of the brief to the user, where there is one, and gives back what was said. */
  askUser?(kinds: string[]): Promise<string>;
  /** What the driver counts as no progress starts afresh with each question. */
  fresh(): void;
  log(event: Record<string, unknown>): void; shouldStop(): boolean; retryWaits?: number[]; maxOutput?: number;
  /** Better what already stands and skip the first program (a deep build of a change). */
  standing?: boolean;
}
export interface Wrong { part: string; what: string; fix: string; isNew: boolean }
interface Shot { rev: number; png: string; failing: number }

/** The parts a study lists; a line that does not hold to the form is passed over. */
export function readStudy(text: string, boxes: boolean): Plan {
  const parts: PlanPart[] = [];
  for (const line of text.split('\n')) {
    const f = line.replace(/^[\s>*-]*\d*[.)]?\s*|^\||\|\s*$/g, '').split('|').map(x => x.trim()); if (f.length < 3) continue;
    const name = f[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); if (!name || ['name', 'setup', 'finish', 'joints', 'joint', 'view', 'face', 'subject'].includes(name) || parts.some(p => p.name === name) || parts.length >= 14) continue;
    const n = (f[1].match(/-?\d*\.?\d+/g) ?? []).map(Number), box = boxes && n.length === 4 && n.every(x => x >= 0 && x <= 1.01) && n[2] > n[0] && n[3] > n[1] ? n as PlanPart['box'] : undefined;
    parts.push({ name, what: f[2].slice(0, 260), details: f.slice(3).join('; ').split(';').map(x => x.trim().slice(0, 160)).filter(x => x.length > 2).slice(0, 9), ...(box ? { box } : {}) });
  }
  return { parts };
}
/** The parts that are the thing asked for; none when all are, or when it was not said. */
export function readSubject(text: string, parts: string[]): string[] {
  const line = text.split('\n').map(l => l.replace(/^[\s>*|-]+/, '')).find(l => /^subject\s*\|/i.test(l)); if (!line) return [];
  const said = line.split('|').slice(1).join(',').split(/[,;]/).map(x => x.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')), own = parts.filter(p => said.includes(p)); return said.includes('all') || own.length === parts.length ? [] : own;
}
/** What has no seam on the real thing and is modelled apart comes apart: tubes for wings beside a car, sleeves beside a coat. A model told so still lists them; here they go back into the part they belong to, details and all. */
const seamless = (): [RegExp, RegExp, RegExp][] => [   // asked for when needed: the driver's words are not there yet while the two files load each other
  [VEHICLE, /^(car-|main-)?(body|bodywork|shell|hull)$|-body$/, /\b(wings?|fenders?|bonnet|hood|boot|trunk|doors?|nose|tail|sills?|arches|flanks?|cabin|roof|cowl|scuttle)$/],
  [BEAST, /\b(body|torso|trunk)$/, /\b(heads?|necks?|legs?|forelegs?|hindlegs?|fore|hind|chest|rump|belly|hooves|paws|muzzle|snout)$/],
  [ALIVE, /\b(jacket|coat|shirt|dress|robe|tunic|sweater|jumper|hoodie|cloak)$/, /\b(sleeves?|collar|pockets?|zip|zipper|lapels?|cuffs?|hem|flaps?|buttons?)$/],
];
export function joinSeamless(plan: Plan, brief: string): Plan {
  const parts = plan.parts.map(p => ({ ...p }));
  for (const [about, whole, piece] of seamless()) {
    if (!about.test(brief)) continue; const home = parts.find(p => whole.test(p.name)); if (!home) continue;
    for (const p of [...parts]) {
      if (p === home || !piece.test(p.name)) continue; parts.splice(parts.indexOf(p), 1);
      home.details = [...home.details, `its ${p.name.replace(/-/g, ' ')}, of one piece with it: ${[p.what, ...p.details.slice(0, 3)].join('; ').replace(/^what it is:\s*/i, '').slice(0, 260)}`].slice(0, 14);
      if (home.box && p.box) home.box = [Math.min(home.box[0], p.box[0]), Math.min(home.box[1], p.box[1]), Math.max(home.box[2], p.box[2]), Math.max(home.box[3], p.box[3])];
    }
  }
  return { ...plan, parts };
}
/** The joints a study read off the picture, limb by limb. */
export function readJoints(text: string): Limb[] {
  const out: Limb[] = [];
  for (const line of text.split('\n')) {
    const f = line.replace(/^[\s>*-]+/, '').split('|').map(x => x.trim()); if (!/^joints?$/i.test(f[0] ?? '') || f.length < 3) continue;
    const points = f.slice(2).join(', ').split(/[,;]/).map(p => /^\s*([a-z][a-z -]*?)[\s:(]*((?:[\d.]+[\s/]*){2,4})/i.exec(p)).filter(m => !!m).map(m => { const n = m[2].trim().split(/[\s/]+/).map(Number), ends = n.length === 4 ? [[n[0], n[1]], [n[2], n[3]]] as Limb['points'][0]['ends'] : undefined; return { name: m[1].trim().slice(0, 24), at: (ends ? [(n[0] + n[2]) / 2, (n[1] + n[3]) / 2] : [n[0], n[1]]) as [number, number], thick: ends ? Math.hypot(n[0] - n[2], n[1] - n[3]) : Math.min(0.5, n[2] ?? 0.03), ...(ends ? { ends } : {}) }; }).filter(p => p.at.every(x => x >= 0 && x <= 2.5));
    if (points.length >= 2 && out.length < 12) out.push({ name: f[1].slice(0, 40), points: points.slice(0, 10) });
  }
  return out;
}
export const jointLines = (l: Limb[], ends = false): string => l.map(x => `joints | ${x.name} | ${x.points.map(p => `${p.name} ${ends && p.ends ? p.ends.flat().map(n => n.toFixed(3)).join(' ') : `${p.at.map(n => n.toFixed(3)).join(' ')} ${p.thick.toFixed(3)}`}`).join(', ')}`).join('\n');
/** What a review says: which is the better (null if it does not say), and what is wrong with it. */
export function readReview(text: string, names: string[]): { better: 1 | 2 | null; wrong: Wrong[] } {
  const b = /BETTER\W*(?:attempt\s*)?([12])/i.exec(text), wrong: Wrong[] = [], slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  for (const line of text.split('\n')) {
    const f = line.replace(/^[\s>*-]*(\d+[.)])?\s*/, '').split('|').map(x => x.replace(/\*\*/g, '').trim()); if (f.length < 2 || !f[0] || f[0].length > 60 || /^part$/i.test(f[0])) continue;
    const isNew = /^new\b/i.test(f[0]), said = slug(f[0].replace(/^new\b[:\s]*/i, '')); if (!said) continue;
    const known = names.find(n => n === said) ?? names.find(n => said.startsWith(n) || n.startsWith(said) || said.split('-').some(w => w.length > 3 && n.split('-').includes(w)));
    const part = /^(light|lights|lighting|colou?rs?|exposure|shadows?)$/.test(said) ? 'light' : /^(camera|framing|view|composition|crop)$/.test(said) ? 'camera' : isNew && !names.includes(said) ? said.slice(0, 30) : known ?? said.slice(0, 30);
    wrong.push({ part, what: f[1].slice(0, 400), fix: (f[2] ?? '').slice(0, 400), isNew: isNew && !names.includes(part) || (!known && !['light', 'camera'].includes(part)) });
  }
  return { better: b ? Number(b[1]) as 1 | 2 : null, wrong: wrong.slice(0, 6) };
}
/** The lines a first program starts from: a section for each part, its header saying what is to be seen on it. */
export function outlineOf(plan: Plan, traced: boolean, setup: string[] = []): string {
  const head = (p: PlanPart) => `  // == ${p.name} == ${p.box ? `${p.box.map(x => x.toFixed(2)).join(' ')} : ` : ''}${p.what}${p.details.length ? `; ${p.details.join('; ')}` : ''}`;
  const body = plan.parts.flatMap(p => [head(p), '  ...']);
  return ["import * as THREE from 'three';", 'export default async function (arm) {', '  // == setup ==', `  const { part, geo, mat, assembly, look, light, shot, scatter, solve${traced ? ', picture' : ''} } = arm.sdk;`, ...setup, '  ...', ...body, '  // == finish ==', `  ... (assembly, arm.allow, look and light${traced ? '' : ', shot()'}, await solve())`, '}'].join('\n');
}
/** The program a step is shown: whole when short; else the section and what it may use of the others. */
export function shownProgram(program: string, name: string, whole = 15_000): string {
  if (program.length <= whole) return program;
  const lines = program.split('\n'), out: string[] = []; let at = 'setup', hidden = 0;
  const flush = () => { if (hidden) out.push(`  /* ${hidden} lines of ${at} not shown */`); hidden = 0; };
  for (const l of lines) {
    const m = /^[ \t]*\/\/[ \t]*==+[ \t]*([\w -]+?)[ \t]*==+/.exec(l); if (m) { flush(); at = m[1].trim(); out.push(l); continue; }
    if (['setup', 'finish', name].includes(at) || /^(import|export|\})/.test(l)) out.push(l);
    else if (/^\s{0,4}(const|let|function)\s/.test(l)) { flush(); out.push(l.length > 150 ? `${l.slice(0, 150)} ...` : l); } else hidden++;
  }
  flush(); return out.join('\n');
}

const textPart = (text: string): Part => ({ type: 'text', text }), picturePart = (png: string): Part => ({ type: 'image', png });

export async function guided(c: GuidedContext): Promise<{ stop: Stop; usage: Usage; error?: string }> {
  const s = c.session, mode = c.deep ? DEEP : ORDINARY, total = noUsage(), started = Date.now(), minutes = () => (Date.now() - started) / 60000;
  const spent = () => total.input + total.output, refs = s.references().length > 0;
  const add = (u: Usage) => { for (const k of ['turns', 'input', 'output', 'cacheRead', 'cacheWrite', 'toolCalls', 'malformedCalls', 'looks'] as const) total[k] += u[k]; };
  let stop: Stop = 'complete', error: string | undefined; const failed = () => (stop as Stop) === 'error';
  /** Whether what is left of the user's limits and of the build's own allowance is enough for one more round. */
  const over = (): Stop | null => (c.shouldStop() ? 'stopped' : total.turns >= c.budget.maxTurns ? 'turns' : minutes() >= c.budget.maxMinutes ? 'time' : spent() >= c.budget.maxTokens ? 'tokens' : null);
  // The allowances are for programs as long as a small model writes them; one that writes three times as much needs more for the same steps.
  const long = () => { const cur = s.standing(); return cur ? Math.max(1, Math.min(2.2, textTokens(s.program(cur)) / 9000)) : 1; };
  const roomFor = (tokens: number, turns: number, allowed = mode.tokens * long(), times = long()) => spent() + tokens * times <= Math.min(allowed, c.budget.maxTokens) && total.turns + turns <= c.budget.maxTurns && minutes() < c.budget.maxMinutes * 0.95;
  const say = (kind: string) => (e: Record<string, unknown>) => c.log(e.event === 'turn' ? { ...e, n: total.turns + Number(e.n), about: kind } : e);

  /** One question in a conversation of its own, with no tools: null when it could not be asked. */
  const ask = async (kind: string, system: string, parts: Part[]): Promise<string | null> => {
    if (over()) return null;
    const req: ChatRequest = { system, messages: [{ role: 'user', parts }] }; let t: Turn;
    try { t = await chatWithRetry(c.client, req, { waits: c.retryWaits, log: c.log, shouldStop: c.shouldStop }); }
    catch (e) { error = String((e as Error)?.message ?? e); stop = 'error'; c.log({ event: kind, error: error.slice(0, 200) }); return null; }
    count(total, t); c.log({ event: 'turn', n: total.turns, about: kind, text: t.text, calls: [], stop: t.stop, usage: t.usage });
    return t.stop === 'refusal' ? null : t.text;
  };
  const state = () => { const cur = s.standing() ?? 0; const failing = cur ? s.record(cur).gates.filter(g => !g.ok) : []; return { cur, ran: cur > 0 && !!s.facts(cur), failing, passes: cur > 0 && !failing.length }; };

  // ---------- 1. what there is to see
  // The newest picture is the one to match; the others the user sent show the same thing or say how something on it is.
  const others: Part[] = refs ? s.references().slice(0, -1).slice(-3).flatMap((f, i, all) => [textPart(`${all.length > 1 ? `Picture ${i + 1} of the ${all.length} others` : 'Another picture'} the user sent with the request (look at it for what the reference does not show):`), picturePart(readFileSync(f).toString('base64'))]) : [];
  const ruled = refs ? await s.ruledReference().catch(() => null) : null; let plan: Plan = { parts: [] }, limbs: Limb[] = [], measuredJoints = false, view: View = {};
  if (!c.standing) {
    const said = await ask('study', STUDY, [textPart(`The request: ${c.brief}`), ...(ruled ? [textPart('The reference picture, with a ruler of tenths along its edges:'), picturePart(ruled.png)] : []), ...others]);
    if (said) { plan = readStudy(said, !!ruled); limbs = ruled ? readJoints(said) : []; view = readView(said); }
    // What was read off the picture is drawn onto it and read again: a place seen marked is corrected far better than one only remembered.
    for (let n = 0; n < (c.deep ? 2 : 1) && ruled && !failed() && (plan.parts.some(p => p.box) || limbs.length); n++) {
      const drawn = await s.markedReference(plan.parts.filter(p => p.box).map(p => ({ name: p.name, box: p.box! })), limbs).catch(() => null); if (!drawn) break;
      const again = await ask('study', CHECK, [textPart(`The request: ${c.brief}\n\nThe lines as they are:\n${plan.parts.map(p => `${p.name} | ${p.box ? p.box.map(x => x.toFixed(2)).join(' ') : '-'} | ${p.what} | ${p.details.join('; ')}`).join('\n')}${limbs.length ? `\n${[jointLines(limbs, true), ...said!.split('\n').filter(l => /^[\s>*-]*(view|face)\s*\|/i.test(l))].join('\n')}` : ''}`), textPart('The picture with those places drawn on it:'), picturePart(drawn), textPart('The picture by itself, with the ruler:'), picturePart(ruled.png)]); if (!again) break;
      const p2 = readStudy(again, true), l2 = readJoints(again); for (const p of plan.parts) { const q = p2.parts.find(x => x.name === p.name); if (q?.box) p.box = q.box; if (q && q.details.length > p.details.length) p.details = q.details; }
      if (l2.length >= limbs.length) limbs = l2; view = { ...view, ...Object.fromEntries(Object.entries(readView(again)).filter(([, v]) => v !== undefined)) };
    }
    const exact = limbs.length ? await s.measuredLimbs(limbs).catch(() => null) : null; if (exact) { limbs = exact.limbs; measuredJoints = exact.measured; } const shape = s.referenceSize(); if (limbs.length && shape) limbs = hipsBelow(limbs, shape.width / shape.height);
    if (failed()) return { stop, usage: { ...total, minutes: minutes() }, error };
    if (plan.parts.length) { plan = joinSeamless(plan, c.brief); s.savePlan(plan); s.subject = readSubject(said ?? '', plan.parts.map(p => p.name)); c.log({ event: 'plan', parts: plan.parts.map(p => p.name), details: plan.parts.reduce((n, p) => n + p.details.length, 0) }); }
  }

  // ---------- 2. the first program
  const moving = MOVING.test(c.brief), base = ['sdk', 'form', 'shapes', 'materials', 'surfaces', 'outdoor', ...(refs ? ['picture'] : ['shots', 'light'])], runs = c.tools.filter(t => t.name === 'arm_run' || moving), more = moving ? ' arm_docs has the other topics (motion, claims).' : '';
  const guide = c.guide.split('\n').filter(l => !NOT_HERE.test(l) && (moving || !/Motion must be|arm_docs/.test(l))).join('\n');
  const pages = (topics: string[]) => [...new Set(topics)].filter(t => DOCS[t]).map(t => DOCS[t]).join('\n\n');
  let opening: { system: string; user: string } | null = null, again: (() => ReturnType<typeof agentLoop>) | null = null;
  if (!c.standing) {
    const system = `${FIRST}\n\n${guide}\n\nThe SDK reference: use only what it lists, called exactly as shown.${more}\n\n${pages([...base, ...c.about])}`;
    const examples = c.about.filter(t => t !== 'picture'), traced = refs;
    const told = c.askUser ? await c.askUser(kindsAbout(examples)).catch(() => '') : '';
    const plainly = ruled?.plain ? `\n\nThe picture's background is one plain colour, ${ruled.plain}. The harness sets it: build no wall, sheet or floor for it.` : '', size = s.referenceSize(), given = measuredSetup(limbs, view, size ? size.width / size.height : 1), joints = given.length ? `\n\nThe setup above was read off the picture and ${measuredJoints ? 'measured on it' : 'checked'}: with it the body falls on the picture by itself. Take the rest of the worked example, its head, hands or feet and what is sewn on, over as code and hang it on these points; do not write a simpler one.` : '';
    const user = `The request: ${c.brief}${told ? `\n\n${told}` : ''}\n\n${plan.parts.length ? `These are its parts, as somebody who studied ${refs ? 'the picture' : 'it'} listed them; each header line says ${refs ? 'where the part is in the picture (left top right bottom), ' : ''}what it is and what can be seen on it. Correct what is not true. The program:\n\n${outlineOf(plan, traced, given)}` : `Give each part a section of its own under a line // == name ==${refs ? ' left top right bottom : what it is' : ''}, with // == setup == first and // == finish == last.`}${joints}${plainly}${examples.length ? `\n\nWorked examples to start from are in your instructions (${examples.join(', ')}).` : ''}`;
    opening = { system, user };
    const lacks = () => { const have = s.program(state().cur), names = sectionNames(have), l = plan.parts.filter(p => !names.includes(p.name) && !have.includes(`${p.name}-`)).map(p => p.name); return l.length > plan.parts.length * 0.3 ? l : []; };
    // Told once what it left out of the worked example it was to start from: a small model writes a simpler one of its own from memory.
    let told2 = false; const simpler = () => (told2 ? [] : leftOut(c.about, s.program(state().cur)));
    const first = () => { c.fresh(); return agentLoop({ client: c.client, system, tools: runs, extra: total, log: say('first'), maxOutput: c.maxOutput, retryWaits: c.retryWaits, shouldStop: () => c.shouldStop() || c.gaveUp(),
      budget: { ...c.budget, maxMinutes: c.budget.maxMinutes - minutes(), maxTurns: Math.min(c.budget.maxTurns, total.turns + 16) },
      user: [textPart(user), ...(ruled ? [textPart('The reference picture, with a ruler of tenths along its edges:'), picturePart(ruled.png)] : []), ...others],
      // A whole program that will not run after three tries is mended in a conversation of its own, which has the error and the program in it and not the rest: each more try here costs all that went before.
      done: turns => (state().ran && !lacks().length && simpler().length < 2) || turns >= FIRST_TURNS || (turns >= FIRST_TRIES && state().cur > 0 && !state().ran && !lacks().length),
      async execute(call) { const r = await c.execute(call, true), ok = state().ran && call.name === 'arm_run' && !r.isError, l = ok ? lacks() : [], m = ok && !l.length ? simpler() : [];
        if (m.length > 1) { told2 = true; return { ...r, parts: [...r.parts, textPart(`It runs, but it is a simpler thing than the worked example. Left out: ${m.join('; ')}. Take the example's own code for these over into your sections, with your numbers, and send the whole program again.`)] }; }
        if (call.name === 'arm_run' && state().cur && !l.length && state().failing.length && s.program(state().cur).length > 6000) return { ...r, parts: [...r.parts, textPart('Send edits: [{ find, replace }] for this and not the whole program: only what is wrong changes.')] };
        return l.length ? { ...r, parts: [textPart(`That ran, but it is not the whole program: it has nothing for ${l.join(', ')}. Send the whole program, every part in its section.`)] } : r; },
      async onIdle() { const st = state(); return st.passes ? null : st.cur ? `Revision ${st.cur} still fails ${st.failing.map(g => g.gate).join(', ')}: mend it with arm_run edits.` : 'Nothing has been run yet: send the whole program with arm_run.'; } }); };
    again = first; const r = await first();
    add(r.usage); if (['error', 'refused'].includes(r.stop) || c.gaveUp()) { const best = state().passes ? null : s.best(); if (best && best.revision !== state().cur) await s.revert(best.revision); }   // what the session is left on runs, if anything did
    if (['error', 'refused'].includes(r.stop) || c.gaveUp()) return { stop: r.stop, usage: { ...total, minutes: minutes() }, error: r.error };
    if (!state().ran) { const best = s.revisions().filter(n => s.facts(n)).at(-1); if (best) await s.revert(best); else if (!state().cur) return { stop: over() ?? (r.stop === 'complete' ? 'gave-up' : r.stop), usage: { ...total, minutes: minutes() }, error: r.error }; }
  }

  // ---------- 3. rounds
  const program = () => s.program(state().cur), parts = (): PlanPart[] => { const own = planOf(program()).parts; return own.map(p => { const q = plan.parts.find(x => x.name === p.name); return q ? { ...q, ...(p.box ? { box: p.box } : {}) } : p; }); };
  const shoot = async (): Promise<Shot> => { const st = state(), page = await s.ensurePage(), png = refs ? (await s.compareReference(page))!.png : (await page.call('report', 640)).png.replace(/^data:image\/png;base64,/, ''); return { rev: st.cur, png, failing: st.failing.length }; };
  const large = async (p: PlanPart | undefined): Promise<string | null> => { if (!p) return null; try { const r = await s.partSheet(p); return r.found ? r.png : null; } catch { return null; } };
  let refPicture: string | null = null; const reference = async () => (refPicture ??= refs ? (await s.compareReference(await s.ensurePage()).catch(() => null))?.reference ?? null : null);

  /** Which of two is the better, asked blind and in no fixed order, and what is most wrong with it. */
  const review = async (now: Shot, next: Shot | null, focus?: { name: string; now: string | null; next: string | null }, again = false): Promise<{ keep: 'now' | 'next' | null; wrong: Wrong[] }> => {
    const list = parts(), swap = !!next && ((now.rev * 7 + next.rev * 3) % 2 === 1) !== again, order = next ? (swap ? [next, now] : [now, next]) : [now], close = focus?.now && focus.next ? (swap ? [focus.next, focus.now] : [focus.now, focus.next]) : null;
    const beside = await reference(), said = await ask('review', REVIEW, [textPart(`The request: ${c.brief}`), ...(beside ? [textPart('THE REFERENCE:'), picturePart(beside)] : []),
      ...order.flatMap((x, i) => [textPart(`ATTEMPT${order.length > 1 ? ` ${i + 1}` : ''}${refs ? '' : ' (under it, its form from three other sides)'}:`), picturePart(x.png), ...(close ? [textPart(`Its ${focus!.name}, large${refs ? ', beside the same place in the reference' : ''}:`), picturePart(close[i])] : [])]),
      textPart(`Its parts: ${list.map(p => `${p.name} (${p.what.slice(0, 70)})`).join('; ')}.`)]);
    if (!said) return { keep: null, wrong: [] };
    const r = readReview(said, list.map(p => p.name)), keep = !next || !r.better ? null : (r.better === 1) !== swap ? 'now' : 'next';
    c.log({ event: 'review', revision: now.rev, ...(next ? { against: next.rev, kept: keep === 'next' ? next.rev : now.rev } : {}), wrong: r.wrong.map(w => `${w.part}: ${w.what}`) }); return { keep, wrong: r.wrong };
  };

  /** What is new has to win twice, the two pictures the other way round the second time. A small model tells two very different pictures apart
   * well and two alike hardly better than a coin, and leans to one side: what wins once only is left out, and what stands stays. */
  const verdict = async (now: Shot, next: Shot, focus?: { name: string; now: string | null; next: string | null }): Promise<{ keep: 'now' | 'next'; wrong: Wrong[] }> => {
    const a = await review(now, next, focus); if (a.keep !== 'next' || over()) return { keep: 'now', wrong: a.wrong };
    const b = await review(now, next, focus, true); return b.keep === 'next' ? { keep: 'next', wrong: b.wrong.length ? b.wrong : a.wrong } : { keep: 'now', wrong: b.wrong };
  };

  const stepSystem = `${STEP}\n\n${guide}\n\nThe SDK reference: use only what it lists, called exactly as shown.${more}\n\n${pages(base)}`;
  /** A long program that runs is not written anew for a small fault: one model did so for every fault, 30,000 tokens each time. It is told so once in a mending; a second one is run, since a model that cannot match an edit has no other way. */
  const LONG = 6000, edits = 'Send edits: [{ find, replace }] for this and not the whole program: only what is wrong changes.';
  const wholeAgain = (call: ToolCall, from: number) => { const a = call.args as { code?: unknown; section?: unknown }; return call.name === 'arm_run' && typeof a.code === 'string' && !!a.code.trim() && !(typeof a.section === 'string' && a.section.trim()) && s.program(from).length > LONG; };
  /** What the checks found, put right in a conversation of its own: the first one is the dearest to go on with. */
  const mend = async (): Promise<void> => {
    const from = state(), last = s.revisions().at(-1) ?? 0; let told = false; c.fresh();
    // What the checks say names the object, the way and the distance, so the reference pages stay out of it: they were most of what a mending cost.
    const r = await agentLoop({ client: c.client, system: `You put right three.js scenes built with Armature, a harness that runs a program, measures the live scene and says what is wrong and by how much. Change as little as you can.\n\n${guide}`, tools: runs, extra: total, log: say('mend'), maxOutput: c.maxOutput, retryWaits: c.retryWaits, shouldStop: () => c.shouldStop() || c.gaveUp(),
      budget: { ...c.budget, maxMinutes: c.budget.maxMinutes - minutes(), maxTurns: Math.min(c.budget.maxTurns, total.turns + STEP_TURNS + 1) },
      user: [textPart(`${from.ran ? MEND : MEND_RUN}\n\n${from.failing.map(g => `FAIL ${g.gate}: ${(g.message ?? '').slice(0, 1100)}`).join('\n')}\n\nThe program:\n${program()}`)], execute: async call => { if (from.ran && !told && wholeAgain(call, from.cur)) { told = true; return { parts: [textPart(`Nothing was run. ${edits}`)], isError: true }; } return c.execute(call, false); },
      done: () => state().passes, async onIdle() { return state().passes ? null : 'The checks still fail: mend them with arm_run edits.'; } });
    add(r.usage); if (r.stop === 'error') { stop = 'error'; error = r.error; }
    // Not mended: the best of what this mending made, or what it was given. Never something older that passes: a scrap sent back as no whole program does.
    if (!state().passes) { const best = s.best(n => n === from.cur || n > last); if (best && best.revision !== state().cur) await s.revert(best.revision); }
  };
  /** One section rebuilt; true when it left a scene that runs and fails no more checks than before. */
  const step = async (w: Wrong, now: Shot, others: Wrong[], failedBefore: string | null): Promise<boolean> => {
    const list = parts(), text = program(), names = sectionNames(text), whole = ['light', 'camera'].includes(w.part) || !names.length, p = list.find(x => x.name === w.part), name = whole ? (names.includes('finish') ? 'finish' : '') : w.part;
    const measured: string[] = [];
    if (p) { const spots = p.box ? await s.places({ parts: list }).catch(() => null) : null, l = spots?.lines.find(x => x.startsWith(` ${p.name}: `)); if (l) measured.push(`Its place:${l.slice(p.name.length + 2)}`); const edge = await s.outlineOf(p).catch(() => ''); if (edge) measured.push(edge); const under = (await s.covered({ parts: [p] }).catch(() => []))[0]?.line; if (under) measured.push(`Hardly seen:${under.slice(p.name.length + 2)}`); const hue = await s.colourOf(p).catch(() => ''); if (hue) measured.push(hue); }
    if (whole) measured.push(...lookAdvice(s.measures(now.rev)));
    const failing = state().failing.slice(0, 3).map(g => `${g.gate}: ${(g.message ?? '').slice(0, 260)}`), piece = p || w.isNew ? pieceFor({ name: w.part, what: p?.what ?? `${w.part} ${w.fix}` }, c.about) : null, sheet = await large(p), compared = refs ? await s.compareReference(await s.ensurePage()).catch(() => null) : null;
    const task = whole ? `Better the ${w.part} of the scene.` : w.isNew && !p ? `Build what is missing: ${w.part}, as a new section "${w.part}".` : `Rebuild ${w.part}.`;
    const user = [`The request: ${c.brief}`, `${task}${w.what ? `\nSomebody who judged the picture said: ${w.what}${w.fix ? `\nInstead: ${w.fix}` : ''}` : ''}`,
      limbs.length && p && !/\b(mane|tail|hair|base|plinth|floor|ground|tool|lamps?|wheels?)\b/.test(w.part.replace(/-/g, ' ')) ? `The joints in the reference picture (across, down, how thick it is there; + is a point between two): build through every one of them, that thick:\n${jointLines(limbs).replace(/^joints \| /gm, ' ')}` : '',
      p ? `${p.what}${p.details.length ? `\nWhat can be seen on the real one: ${p.details.join('; ')}.` : ''}` : '', measured.length ? `Measured:\n${measured.map(x => ` - ${x.trim()}`).join('\n')}` : '',
      failedBefore ? `The last try at this was not kept: ${failedBefore}. Go about it another way.` : '', failing.length ? `The scene also fails checks; put them right in the same call where they are this section's:\n${failing.map(x => ` - ${x}`).join('\n')}` : '',
      others.length ? `Also said, for later and not now: ${others.map(x => `${x.part} (${x.what.slice(0, 80)})`).join('; ')}.` : '', piece ? `How such a thing is made well (from the worked example for ${piece.topic}; take its method and its helpers, with this thing's own shape):\n${piece.text}` : '',
      `The program as it stands:\n${shownProgram(text, name)}`, whole ? `Reply with arm_run${name ? `, section: "${name}" with its new lines, or` : ' with'} edits.` : `Reply with arm_run, section: "${w.part}".`].filter(Boolean).join('\n\n');
    const pictures: Part[] = compared ? [textPart('The reference, then the scene as it is, each with a ruler of tenths:'), picturePart(compared.ruled[0]), picturePart(compared.ruled[1])] : [textPart('The scene as it is, and its form from three other sides:'), picturePart(now.png)];
    if (sheet) pictures.push(textPart(`${w.part}, large${refs && p?.box ? ': in the reference and in the scene' : ''}:`), picturePart(sheet));
    let good = false; c.fresh();
    const r = await agentLoop({ client: c.client, system: stepSystem, tools: runs, extra: total, log: say('step'), maxOutput: c.maxOutput, retryWaits: c.retryWaits, shouldStop: () => c.shouldStop() || c.gaveUp(),
      budget: { ...c.budget, maxMinutes: c.budget.maxMinutes - minutes(), maxTurns: Math.min(c.budget.maxTurns, total.turns + STEP_TURNS) }, user: [textPart(user), ...pictures], execute: call => c.execute(call, false),
      done: () => { const st = state(); good = st.cur !== now.rev && st.ran && st.failing.length <= now.failing; return good; },
      async onIdle() { return 'Nothing was changed. Send the section with arm_run now.'; } });
    add(r.usage); if (r.stop === 'error') { stop = 'error'; error = r.error; } return good;
  };

  if (!c.standing && !state().passes) await mend();
  // Still nothing that runs: somebody else begins afresh, once.
  if (again && !state().ran && !failed() && !over() && !c.gaveUp()) { c.log({ event: 'afresh' }); const r = await again(); add(r.usage); if (r.stop === 'error') { stop = 'error'; error = r.error; } if (!failed() && state().cur && !state().passes) await mend(); }
  if (!c.standing && !state().ran) { const best = s.revisions().filter(n => s.facts(n)).at(-1); if (!best) return { stop: failed() ? stop : over() ?? 'gave-up', usage: { ...total, minutes: minutes() }, error }; await s.revert(best); }
  if (failed()) return { stop, usage: { ...total, minutes: minutes() }, error };
  /** A whole program was sent and does not run. */
  const halted = (now: Shot) => { const st = state(); return st.cur !== now.rev && !st.ran && s.program(st.cur).length > 2000; };
  /** Another first program, by itself: not shown the one that stands, only told to decide differently. */
  const draft = async (now: Shot, n: number): Promise<boolean> => {
    const fits = () => { const st = state(); return st.cur !== now.rev && st.ran && st.failing.length <= 4 && s.program(st.cur).length > program0.length * 0.4; }; c.fresh();
    const r = await agentLoop({ client: c.client, system: opening!.system, tools: runs, extra: total, log: say('draft'), maxOutput: c.maxOutput, retryWaits: c.retryWaits, shouldStop: () => c.shouldStop() || c.gaveUp(),
      budget: { ...c.budget, maxMinutes: c.budget.maxMinutes - minutes(), maxTurns: Math.min(c.budget.maxTurns, total.turns + STEP_TURNS + 2) },
      user: [textPart(`${opening!.user}\n\nSomebody else has made a first version of this already, which you do not see. This is first version number ${n} of ${mode.drafts}, and the best of them is built on. Write yours from nothing, with decisions of your own. ${LEAN[(n - 2) % LEAN.length]}`), ...(ruled ? [textPart('The reference picture, with a ruler of tenths along its edges:'), picturePart(ruled.png)] : []), ...others],
      execute: async call => { const r = await c.execute(call, false), st = state(); return call.name === 'arm_run' && st.cur !== now.rev && st.failing.length && s.program(st.cur).length > LONG ? { ...r, parts: [...r.parts, textPart(edits)] } : r; }, done: turns => fits() || (turns >= 2 && halted(now)), async onIdle() { return 'Send the whole program with arm_run.'; } });
    add(r.usage); if (r.stop === 'error') { stop = 'error'; error = r.error; } if (!failed() && (halted(now) || (fits() && state().failing.length > now.failing))) await mend(); return fits();
  };
  const program0 = program();
  /** The whole program written once more against what was said of the first: a pose, a layout or a scale that is wrong is not mended part by part. */
  const redraft = async (now: Shot, said: Wrong[]): Promise<boolean> => {
    const fits = () => { const st = state(); return st.cur !== now.rev && st.ran && st.failing.length <= now.failing + 1; };
    const compared = refs ? await s.compareReference(await s.ensurePage()).catch(() => null) : null, spots = refs ? (await s.places({ parts: parts() }).catch(() => null))?.lines ?? [] : []; c.fresh();
    const r = await agentLoop({ client: c.client, system: opening!.system, tools: runs, extra: total, log: say('redraft'), maxOutput: c.maxOutput, retryWaits: c.retryWaits, shouldStop: () => c.shouldStop() || c.gaveUp(),
      budget: { ...c.budget, maxMinutes: c.budget.maxMinutes - minutes(), maxTurns: Math.min(c.budget.maxTurns, total.turns + STEP_TURNS + 1) },
      user: [textPart(`${opening!.user}\n\nA FIRST VERSION STANDS, and somebody who judged its picture said:\n${said.map(w => ` - ${w.part}: ${w.what}${w.fix ? ` Instead: ${w.fix}` : ''}`).join('\n')}\n${spots.length ? `Measured, each part's place in the picture beside where the reference has it (across, down, in shares of the picture):\n${spots.map(l => ` -${l}`).join('\n')}\n` : ''}Write the whole program anew, better in the large: the pose, the layout, the proportions, how thick and how big things are beside each other, how much there is of them. What is right in it, take over as it is; what was said to be wrong, build again from the worked example and the measured places. The first version's program:\n${program()}`),
        ...(ruled ? [textPart('The reference picture, with a ruler of tenths along its edges:'), picturePart(ruled.png)] : []), textPart('The first version:'), picturePart(compared ? compared.ruled[1] : now.png)],
      execute: async call => { const r = await c.execute(call, false), st = state(); return call.name === 'arm_run' && st.cur !== now.rev && st.failing.length && s.program(st.cur).length > LONG ? { ...r, parts: [...r.parts, textPart(edits)] } : r; }, done: turns => fits() || (turns >= 2 && halted(now)), async onIdle() { return 'Send the whole program with arm_run.'; } });
    add(r.usage); if (r.stop === 'error') { stop = 'error'; error = r.error; } if (!failed() && (halted(now) || (fits() && state().failing.length > now.failing))) await mend(); return fits();
  };
  let now = await shoot(), wrong: Wrong[] = [], lost = 0; const tries = new Map<string, number>(), why = new Map<string, string>(), stood: { shot: Shot; rounds: number }[] = [{ shot: now, rounds: 0 }];
  let last1 = '', last2 = '';   // the same part is not taken three times running while something else is wrong too
  const last = () => stood.at(-1)!;
  /** Put what was just made beside what stands, and keep the better. */
  const weigh = async (part: string, made: boolean, closeNow: string | null): Promise<void> => {
    const drop = async (reason: string) => { tries.set(part, (tries.get(part) ?? 0) + 1); why.set(part, reason); lost++; if (state().cur !== now.rev) await s.revert(now.rev); };
    if (!made) { wrong = wrong.filter(x => x.part !== part); return drop('its program did not run, or failed the checks'); }
    const next = await shoot();
    // A rebuild that changes nothing anybody can see is not put to anybody.
    if (next.png === now.png && next.failing >= now.failing) { c.log({ event: 'unchanged', name: part, revision: next.rev }); wrong = wrong.filter(x => x.part !== part); return drop('it changed nothing that shows from the camera'); }
    const closeNext = c.deep ? await large(parts().find(p => p.name === part)) : null, r = await verdict(now, next, { name: part, now: closeNow, next: closeNext });
    // A program that passes every check goes before one that does not, whatever they look like.
    if ((!next.failing && now.failing ? 'next' : r.keep) === 'next') { now = next; stood.push({ shot: next, rounds: 0 }); lost = 0; why.delete(part); tries.set(part, (tries.get(part) ?? 0) + 0.7); last2 = last1 === part ? part : ''; last1 = part; }
    else { last().rounds++; await drop('beside the present picture it was judged the worse'); }
    wrong = r.wrong;
  };
  for (let n = 1; n < mode.drafts && opening && !over() && !failed() && roomFor(200_000, 6); n++) { c.log({ event: 'part', name: 'whole', round: 0, draft: n + 1 }); await weigh('whole', await draft(now, n + 1), null); }
  for (let n = 0; n < mode.redrafts && opening && !over() && !failed() && roomFor(150_000, 5); n++) {
    if (!wrong.length) wrong = (await review(now, null)).wrong; if (!wrong.length) break;
    c.log({ event: 'part', name: 'whole', round: 0, said: wrong[0].what }); const said = wrong; await weigh('whole', await redraft(now, said), null); if (!wrong.length) wrong = said;
  }
  const spare: Shot[] = [];   // mended, and judged spoiled by it: better than ending on a program that fails
  /** What stands has to pass its checks: a picture kept for its looks may still fail some. Mended, it takes the place of what it was, unless that spoiled it. */
  const settle = async (): Promise<void> => {
    for (let n = 0; n < 2 && now.failing && !over() && !failed() && !c.gaveUp() && roomFor(40_000, 2, Infinity, 1); n++) {   // inside the user's limits only, and in edits, which are as short for a long program: what is left failing is no build
      c.log({ event: 'part', name: 'checks', round: 0, said: state().failing.map(g => g.gate).join(', ') }); await mend(); if (failed()) return; const st = state();
      if (st.cur === now.rev || !st.ran || st.failing.length >= now.failing) { if (st.cur !== now.rev && (!st.ran || st.failing.length > now.failing)) await s.revert(now.rev); continue; }
      const next = await shoot(), a = next.png === now.png ? null : await review(now, next), b = a?.keep === 'now' && !over() ? await review(now, next, undefined, true) : null;
      if (b?.keep === 'now') { if (!next.failing) spare.push(next); await s.revert(now.rev); return; } now = next; stood.push({ shot: next, rounds: 0 });
    }
  };
  await settle(); lost = 0;
  for (let round = 1; round <= mode.rounds && !over() && !failed() && !c.gaveUp(); round++) {
    if (!roomFor(45_000, 2)) { c.log({ event: 'allowance', round, tokens: spent() }); break; }
    if (!wrong.length) { wrong = (await review(now, null)).wrong; if (!wrong.length) break; }
    // What is measured to be in the wrong place comes before what is only said of the picture: a gate over half of it, where the reference has it along the foot.
    const lost2 = refs ? ((await s.places({ parts: parts() }).catch(() => null))?.worst ?? []).filter(w => !tries.has(w.name)).slice(0, 2).map((w): Wrong => { const said = wrong.find(x => x.part === w.name); return { part: w.name, what: `it is not where the reference has it, or not of that size: it ${w.line}${said ? `. Also: ${said.what}` : ''}`, fix: said?.fix ?? '', isNew: false }; }) : [];
    const list = [...lost2, ...wrong.filter(w => !lost2.some(x => x.part === w.part))], open = list.filter(w => (tries.get(w.part) ?? 0) < (c.deep ? 3 : 2)), w = (open.some(w => w.part !== last2) ? open.filter(w => w.part !== last2) : open)[0]; if (!w) break;
    const before = parts().find(p => p.name === w.part), closeNow = c.deep ? await large(before) : null;
    c.log({ event: 'part', name: w.part, round, of: mode.rounds, said: w.what });
    const made = await step(w, now, list.filter(x => x !== w && x.part !== w.part).slice(0, 3), why.get(w.part) ?? null); if (failed()) break;
    await weigh(w.part, made, closeNow); if (failed() || lost >= mode.stopAfter) break;
  }
  // Each step was judged against the one before it; what stood longest is put beside the last once more, so that small misjudgements do not add up.
  const old = stood.slice(0, -1).sort((a, b) => b.rounds - a.rounds || b.shot.rev - a.shot.rev)[0];
  if (old && old.rounds > 0 && old.shot.failing <= now.failing && !failed() && !over()) { const a = await review(old.shot, now), b = a.keep === 'now' && !over() ? await review(old.shot, now, undefined, true) : a; if (a.keep === 'now' && b.keep === 'now') { await s.revert(old.shot.rev); now = old.shot; } }
  if (state().cur !== now.rev) await s.revert(now.rev);
  // A run does not end on a picture that fails a check while one it made and judged passes: the last of those that stood, else the mended one.
  await settle(); if (now.failing) { const ok = [...spare, ...stood.map(x => x.shot)].filter(x => !x.failing).at(-1); if (ok) { c.log({ event: 'passing', revision: ok.rev, instead: now.rev }); now = ok; } }
  if (state().cur !== now.rev) await s.revert(now.rev);
  c.log({ event: 'kept', revision: now.rev, rounds: stood.length - 1, tokens: spent() });
  return { stop: failed() ? 'error' : over() ?? 'complete', usage: { ...total, minutes: minutes() }, error };
}
