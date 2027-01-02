// The built-in driver: `armature run --model ...
// --brief ...` takes one brief to a finished scene with a hosted or local model, no agent host
// needed. Its behaviour follows the model's tier: T0 emits a scene description as
// JSON and never calls a tool; T1 writes code with the text sense; T2 adds views and self-asked
// binary questions; T3 sends those questions to a critic in a fresh context.
import { ASSET_GUIDE, assetLine, type AssetInfo } from '../shared/asset.ts';
import type { Movement } from '../shared/clip/movement.ts';
import { asking } from '../shared/clip/told.ts';
import { mkdirSync, appendFileSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as z from 'zod';
import { DESCRIPTION_GUIDE, descriptionJsonSchema } from '../shared/description.ts';
import { firstJson, keenEyes, modelLabel, type Message, type ModelClient, type Part, type ToolCall, type ToolDef, type Turn } from './models.ts';
import { emptyBrief, isToMove, questions, setFields, type Question } from '../shared/brief.ts';
import { lookAdvice } from '../shared/quality.ts';
import { criticLine } from './critic.ts';
import { DOCS, DOC_TOPICS, searchDocs } from '../shared/docs.ts';
import { withSection } from '../shared/plan.ts';
import { guided, kindsAbout, MOVING } from './guided.ts';
import { described, effort, showsNothing } from './described.ts';
import { freely, modelsFreely } from './free.ts';
import { parted, toBeMade } from './part.ts';
import { callTool, createTools, PROGRAM_GUIDE, type Host, type Tool, type ToolResult } from './tools.ts';

export type Tier = 'T0' | 'T1' | 'T2' | 'T3';
export interface Budget { maxTurns: number; maxMinutes: number; maxTokens: number }
/** `input` counts every prompt token sent; `cacheRead` and `cacheWrite` are the parts of it that the
 * prompt cache served or stored (zero for a client without caching). The token cap counts `input`. */
export interface Usage { turns: number; input: number; output: number; cacheRead: number; cacheWrite: number; toolCalls: number; malformedCalls: number; looks: number; minutes: number }
export const noUsage = (): Usage => ({ turns: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, toolCalls: 0, malformedCalls: 0, looks: 0, minutes: 0 });
/** Add one model turn's tokens to a run's count. */
export function count(usage: Usage, turn: { usage: { input: number; output: number; cacheRead?: number; cacheWrite?: number } }): void {
  usage.turns++; usage.input += turn.usage.input; usage.output += turn.usage.output; usage.cacheRead += turn.usage.cacheRead ?? 0; usage.cacheWrite += turn.usage.cacheWrite ?? 0;
}
export type Stop = 'complete' | 'turns' | 'time' | 'tokens' | 'gave-up' | 'stuck' | 'refused' | 'error' | 'stopped';
/** A tool that fails this many times running with the same message ends the run: the model is not going to change the call. */
export const STUCK_AFTER = 4;
/** The reference topics a code run is given with its instructions (about 1,200 tokens). The rest is looked up when a run fails. */
export const UP_FRONT = ['method', 'sdk', 'form', 'shapes', 'materials'];
/** A request about somebody or some animal is given the page of joints and proportions with its instructions. */
/** What is told of the models and pictures that came with the request, and of those kept for every scene that it speaks of. */
export function lent(s: { assets(): Record<string, AssetInfo>; ownAssets(): Record<string, AssetInfo> }, brief: string, change = ''): string {
  const own = s.ownAssets(), said = `${brief} ${change}`.toLowerCase(), l = Object.values({ ...s.assets(), ...own }).filter(a => own[a.name] || said.includes(a.name) || a.name.split('-').some(w => w.length > 3 && new RegExp(`\\b${w}\\b`).test(said))).slice(0, 8);
  return l.length ? `\n\nBROUGHT IN for this scene by whoever asks, to be used in it and not built again:\n${l.map(a => assetLine(a)).join('\n')}\n\n${ASSET_GUIDE}` : '';
}
/** What a brief is about, for the reference page that goes with it: sizes, and one thing of the kind built whole. */
export const BUILT = /\b(house|home|cottage|cabin|villa|building|village|town|city|street|castle|tower|temple|church|shrine|palace|barn|farmhouse|shop|cafe|gate|bridge|room|corner|interior|kitchen|bedroom|bathroom|office|library|studio|hall|apartment|living room|scene of|place)s?\b/i;
export const VEHICLE = /\b(car|van|truck|lorry|bus|taxi|jeep|tractor|vehicle|roadster|saloon|sedan|coupe|hatchback|convertible|pickup|ambulance|motorbike|motorcycle|scooter|limousine|racing car|sports car)s?\b/i;
export const PRODUCT = /\b(camera|radio|phone|telephone|watch|clock|lamp|kettle|teapot|bottle|cup|mug|jar|toy|tool|drill|headphones|speaker|console|keyboard|laptop|computer|typewriter|guitar|instrument|product|gadget|device|machine|appliance|knife|bag|suitcase|shoe|sneaker|helmet|chair|table|stool|toaster|mixer|microscope|binoculars|torch|lantern|pen|glasses|robot)s?\b/i;
export const ALIVE = /\b(man|men|woman|women|person|people|human|boy|girl|child|character|portrait|bust|face|figure|warrior|knight|astronaut|dancer|\w+(?:man|woman))s?\b/i;
export const BEAST = /\b(animal|creature|monster|beast|dragon|horse|pony|foal|dog|puppy|cat|kitten|wolf|fox|lion|tiger|bear|cow|ox|bull|calf|deer|stag|sheep|goat|pig|elephant|rhino|giraffe|camel|rabbit|mouse|lizard|frog|turtle|crocodile|bird|eagle|owl|duck|hawk|\w*fisher|robin|sparrow|crow|parrot|penguin|chicken|hen|dinosaur|mammal|reptile|grazer)s?\b/i;
/** Animals built like the bird example, and like the one on paws. */
const BIRD = /\b(bird|eagle|owl|duck|hawk|\w*fisher(?!man|men)|robin|sparrow|crow|parrot|penguin|chicken|hen|swan|goose|heron)s?\b/i, PAWS = /\b(dog|puppy|hound|cat|kitten|wolf|fox|lion|tiger|leopard|panther|bear|badger|otter)s?\b/i;
export const NATURE = /\b(landscape|lake|mountain|river|forest|woods?|garden|park|meadow|hill|valley|beach|sea|coast|cliff|island|waterfall|desert|village|pond|marsh|swamp|mud|countryside|tree|field|jungle|canyon|snow)s?\b/i;
/** What each page's worked example is made with, and what that gives: named back to a model whose program left it out. */
const MADE_WITH: Record<string, [RegExp, string][]> = {
  anatomy: [[/geo\.cover/, 'hair (and a beard) laid over the skull with geo.cover'], [/cut:\s*true/, 'eye sockets, nostrils and the line of the mouth cut into the head'], [/curl/, 'hands with four jointed fingers and a thumb'], [/detail:/, 'folds and wrinkles from detail'], [/paint:/, 'colour painted on the skin']],
  traced: [[/pic\.trace/, 'every limb traced off the picture through its joints (pic.trace)'], [/geo\.strands/, 'a mane, a tail or tufts as many geo.strands locks'], [/cut:\s*true/, 'eye sockets, nostrils and a mouth cut into the head']],
  dog: [[/cut:\s*true/, 'eye sockets and a mouth cut into the head'], [/paint:/, 'colour patches painted on']], bird: [[/geo\.cover/, 'feathers laid over the skin with geo.cover'], [/geo\.strands/, 'quills and a tail as geo.strands']],
  posed: [[/geo\.cover/, 'hair (and a beard) laid over the skull with geo.cover'], [/geo\.patch/, 'pockets, lapels and flaps laid on the garment with geo.patch'], [/curl/, 'hands with four jointed fingers and a thumb']],
  animal: [[/cut:\s*true/, 'eye sockets, nostrils and a mouth cut into the head'], [/geo\.strands/, 'a mane, a tail, quills or bristles as geo.strands'], [/geo\.cover/, 'feathers, scales or plates laid over the skin with geo.cover (where the animal has them)'], [/paint:/, 'colour patches and dark feet painted on'], [/hoof|hooves|toe|claw/i, 'feet: hooves, toes or claws']],
  vehicle: [[/cut:\s*true/, 'wheel arches, door gaps and lamp bowls cut into the body'], [/geo\.lathe/, 'tyres, wheels and lamps turned with geo.lathe'], [/geo\.strands/, 'bumpers, grille bars, frames and spokes as geo.strands'], [/clearcoat/, 'paint with a clear coat']],
  building: [[/geo\.wall/, 'walls with real openings (geo.wall)'], [/geo\.frames/, 'window frames and bars (geo.frames)']],
  nature: [[/geo\.terrain/, 'ground that rises and falls (geo.terrain)'], [/scatter/, 'trees, grass or stones by the hundred (scatter)'], [/geo\.(form|strands)/, 'trees and rocks with a real shape (geo.form, geo.strands)']],
  product: [[/geo\.strands/, 'thin trim lines, ribs and marks as geo.strands'], [/geo\.lathe/, 'knobs and rings turned with geo.lathe'], [/ExtrudeGeometry|geo\.extrude|radius/, 'a body with rounded corners']],
};
export function leftOut(topics: string[], program: string): string[] { return [...new Set(topics.flatMap(t => (MADE_WITH[t] ?? []).filter(([re]) => !re.test(program)).map(([, what]) => what)))].slice(0, 5); }
/** The reference pages a brief is given with the SDK's own: a small model copies a whole thing that works and changes it; from
 * numbers in prose it made hands that were balls (cycle 3). The page for made objects only when nothing else is named. */
export function topicsAbout(brief: string, kinds: string[] = [], picture = false): string[] {
  const at = (re: RegExp) => { const i = brief.search(re); return i < 0 ? Infinity : i }, beast = BIRD.test(brief) ? 'bird' : picture ? 'traced' : PAWS.test(brief) ? 'dog' : 'animal';
  const said: [string, number][] = [[picture ? 'posed' : 'anatomy', Math.min(at(ALIVE), kinds.includes('human') ? 1e6 : Infinity)], [beast, Math.min(at(BEAST), kinds.includes('animal') ? 1e6 : Infinity)], ['vehicle', at(VEHICLE)], ['building', at(BUILT)], ['nature', at(NATURE)]];
  const out = said.filter(x => x[1] < Infinity).sort((a, b) => a[1] - b[1]).map(x => x[0]).slice(0, 2);
  if (!out.length && PRODUCT.test(brief)) out.push('product');
  return [...(picture ? ['picture'] : []), ...out];
}
/** Which reference topics answer a failure: by the check that failed, and, for a program that did not run, by the
 * part of the SDK its error names. A fixed table finds the page every time; a keyword search over a long error found nothing or the wrong page. */
const GATE_TOPICS: Record<string, string[]> = {
  supported: ['anchors', 'relations', 'gates'], connected: ['anchors', 'gates'], 'no-overlap': ['relations', 'gates'], 'depth-conflict': ['gates'], 'in-bounds': ['gates'], finite: ['gates'],
  frame: ['shots'], relations: ['relations'], motion: ['motion'], claims: ['claims'], budget: ['craft-performance'], facts: ['research'], hygiene: ['gates'],
};
const AREA_TOPICS: Record<string, string[]> = { figure: ['figure'], person: ['person'], form: ['form'], strands: ['form'], cover: ['form'], terrain: ['form'], wall: ['building'], roof: ['building'], frames: ['building'], panes: ['building'], profile: ['form'], picture: ['picture'], rel: ['relations'], attach: ['anchors'], socket: ['anchors'], shot: ['shots'], light: ['light'], look: ['look'], param: ['params'], objective: ['params'], claim: ['claims'], timeline: ['motion'], animate: ['motion'], clip: ['motion'], pose: ['motion'], bake: ['motion'], camera: ['shots'] };
export function topicsFor(failing: string[], error: string): string[] {
  const out: string[] = [];
  for (const m of String(error).slice(0, 3000).matchAll(/\b([a-z]+)(?:\.[A-Za-z_]\w*)? does not exist|\b(rel|attach|shot|light|look|param|claim|timeline|animate)\b[.:(]/g)) for (const t of Object.hasOwn(AREA_TOPICS, m[1] ?? m[2]) ? AREA_TOPICS[m[1] ?? m[2]] : []) if (!out.includes(t)) out.push(t);
  for (const g of failing) for (const t of Object.hasOwn(GATE_TOPICS, g) ? GATE_TOPICS[g] : []) if (!out.includes(t)) out.push(t);
  return out;
}
/** The same failures this many revisions in a row, and the model is told its edits change nothing; twice as many, and the run changes mode or ends. */
export const NO_PROGRESS_AFTER = 3;
/** A code run whose programs fail to run this many times in a row is moved to the description mode. */
export const STEP_DOWN_AFTER = 8;

// ---------- a generic tool loop ----------
export interface LoopOptions {
  client: ModelClient; system: string; user: Part[]; tools: ToolDef[];
  execute(call: ToolCall): Promise<{ parts: Part[]; isError?: boolean }>;
  /** Called when the model stops calling tools: null ends the loop as complete; text is sent back as the next user turn. */
  /** What to say to a model that stops calling tools: null to accept that it is done, or the next message (with pictures, for one that sees). */
  onIdle(text: string, declined?: boolean): Promise<string | { text: string; images?: string[]; optional?: boolean } | null>;
  budget: Budget; log?: (event: Record<string, unknown>) => void;
  /** Keep the context under this many tokens (estimated) by shortening old tool results. */
  contextTokens?: number;
  /** What was spent outside the loop and counts against its budget. */
  extra?: Usage;
  /** Asked after each turn's calls have run, with the loop's turns so far: true ends it as complete. */
  done?: (turns: number) => boolean;
  /** Asked before each model turn: true ends the loop as stopped (the turn in flight is not cut off). */
  shouldStop?: () => boolean;
  /** The most tokens one reply may hold. */
  maxOutput?: number;
  /** The waits before each new try when the connection to the model fails, in milliseconds (three tries by default). */
  retryWaits?: number[];
}
/** A failure of the connection, not of the request: worth trying again. */
const TRANSIENT = /^(TypeError: )?terminated$|^could not reach |^fetch failed|^rate limited by |did not answer within \d|^the endpoint answered HTTP (5\d\d|408)\b|^Connection error|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EPIPE|socket hang up|other side closed|premature close|overloaded_error|^the API is overloaded/i;
/** Ask the model, trying again when the connection drops (a run once ended on a single "terminated"). */
export async function chatWithRetry(client: ModelClient, req: Parameters<ModelClient['chat']>[0], o: { waits?: number[]; log?: (e: Record<string, unknown>) => void; shouldStop?: () => boolean }): Promise<Turn> {
  const waits = o.waits ?? [2000, 8000, 20000];
  for (let attempt = 0; ; attempt++) {
    try { return await client.chat(req); }
    catch (e) {
      const message = String((e as Error).message ?? e);
      if (attempt >= waits.length || !TRANSIENT.test(message) || o.shouldStop?.()) throw e;
      o.log?.({ event: 'retry', attempt: attempt + 1, of: waits.length, error: message.slice(0, 200), waitMs: waits[attempt] });
      await new Promise(r => setTimeout(r, waits[attempt]));
      // Stopped while waiting: no new request goes out.
      if (o.shouldStop?.()) throw e;
    }
  }
}
const estimate = (parts: Part[]) => parts.reduce((n, p) => n + (p.type === 'text' ? Math.ceil(p.text.length / 3.5) : 1200), 0);
const sizeOf = (m: Message) => (m.role === 'assistant' ? Math.ceil((m.text.length + JSON.stringify(m.calls).length) / 3.5) : estimate(m.parts));

/** Shorten the oldest tool results and programs until the conversation fits. The first user turn
 * (the brief) and the last six messages are never touched: `arm_state status` returns the current
 * digest, so nothing a model needs is lost (memory stays bounded). */
export function fitContext(messages: Message[], limit: number): Message[] {
  const out = messages.map(m => ({ ...m })) as Message[];
  let total = out.reduce((n, m) => n + sizeOf(m), 0);
  for (let i = 1; i < out.length - 6 && total > limit; i++) {
    const m = out[i], before = sizeOf(m);
    if (m.role === 'tool' || m.role === 'user') { if (before > 60) m.parts = [{ type: 'text', text: m.role === 'tool' ? '[an earlier result, dropped to save space; arm_state status gives the current digest]' : '[an earlier message, dropped to save space]' }]; }
    else if (m.calls.some(c => typeof c.args?.code === 'string' || c.args?.description)) { m.calls = m.calls.map(c => ({ ...c, args: c.args ? { ...c.args, ...(typeof c.args.code === 'string' ? { code: '/* an earlier program, dropped to save space */' } : {}), ...(c.args.description ? { description: {} } : {}) } : c.args })); m.raw = undefined; }
    total -= before - sizeOf(m);
  }
  return out;
}

export async function agentLoop(o: LoopOptions): Promise<{ stop: Stop; usage: Usage; error?: string; lastText: string }> {
  const started = Date.now(), usage = noUsage();
  const messages: Message[] = [{ role: 'user', parts: o.user }];
  const finish = (stop: Stop, lastText = '', error?: string) => { usage.minutes = (Date.now() - started) / 60000; return { stop, usage, error, lastText }; };
  let idle = 0, lastText = '', stuck = '', cuts = 0, suggested = false, afterCut = 0;
  const failures = new Map<string, { text: string; n: number }>();
  for (;;) {
    if (o.shouldStop?.()) return finish('stopped', lastText);
    const more = o.extra ?? noUsage(); if (usage.turns + more.turns >= o.budget.maxTurns) return finish('turns', lastText);
    if (Date.now() - started > o.budget.maxMinutes * 60000) return finish('time', lastText);
    if (usage.input + usage.output + more.input + more.output > o.budget.maxTokens) return finish('tokens', lastText);
    let turn: Turn;
    // Shortened in steps, and for good. Shortened afresh on every turn (as it was), a different message became
    // "[dropped]" each time, so the provider's cache of the conversation never matched past that point: a real run
    // paid to write 58,000 tokens of cache on 16 of its last 22 turns (2026-12-20). Now nothing changes until the
    // conversation passes the limit; then it is cut to 60% of it in one go, and stays as cut.
    // Not again until it has grown by a fifth since the last cut: what is never cut (the brief, the last six messages) can be over the limit by itself.
    const size = o.contextTokens ? messages.reduce((n, m) => n + sizeOf(m), 0) : 0;
    if (o.contextTokens && size > Math.max(o.contextTokens, afterCut * 1.2)) { const cut = fitContext(messages, Math.round(o.contextTokens * 0.6)); messages.splice(0, messages.length, ...cut); afterCut = messages.reduce((n, m) => n + sizeOf(m), 0); o.log?.({ event: 'compacted', tokens: afterCut, limit: o.contextTokens }); }
    try { turn = await chatWithRetry(o.client, { system: o.system, messages, tools: o.tools, ...(o.maxOutput ? { maxTokens: o.maxOutput } : {}) }, { waits: o.retryWaits, log: o.log, shouldStop: o.shouldStop }); }
    catch (e) { return finish('error', lastText, String((e as Error).message ?? e)); }
    count(usage, turn); lastText = turn.text || lastText;
    o.log?.({ event: 'turn', n: usage.turns, text: turn.text, calls: turn.calls.map(c => ({ name: c.name, args: c.args, malformed: c.malformed })), stop: turn.stop, usage: turn.usage });
    if (turn.stop === 'refusal') return finish('refused', lastText);
    messages.push({ role: 'assistant', text: turn.text, calls: turn.calls, raw: turn.raw });
    if (!turn.calls.length) {
      // A suggestion (the look, the reference) that the model answered in words alone is declined: the run is complete.
      const next = await o.onIdle(turn.text, suggested);
      if (next === null) return finish('complete', lastText);
      const optional = typeof next !== 'string' && !!next.optional;
      if (optional) { suggested = true; messages.push({ role: 'user', parts: [{ type: 'text', text: next.text }, ...(next.images ?? []).map(png => ({ type: 'image' as const, png }))] }); continue; }
      // A model that keeps stopping while work remains is not going to finish it.
      if (++idle >= 3) return finish('gave-up', lastText, 'the model replied three times without calling a tool that worked');
      messages.push({ role: 'user', parts: typeof next === 'string' ? [{ type: 'text', text: next }] : [{ type: 'text', text: next.text }, ...(next.images ?? []).map(png => ({ type: 'image' as const, png }))] });
      continue;
    }
    suggested = false;
    const images: Part[] = [];
    let worked = false, cut = false;
    // Several calls in one turn that fail alike count once: the model has not yet seen any of the answers.
    const counted = new Set<string>();
    for (const call of turn.calls) {
      usage.toolCalls++;
      let r: { parts: Part[]; isError?: boolean };
      // The reply ran out of room: whatever call it was writing is incomplete, and running it would only produce a
      // misleading error ("needs the program"). The model is told what happened and what to do instead.
      const empty = call.args === null || !Object.values(call.args).some(v => v !== undefined && v !== null && v !== '');
      if (turn.stop === 'length' && empty) { cut = true; r = { parts: [{ type: 'text', text: `${call.name}: your reply reached its length limit (${turn.usage.output} tokens) before this call was complete, so nothing was run. Do not send the whole program again. ${call.name === 'arm_run' ? 'Change the current program with arm_run edits: [{ find, replace }] (a few small edits per call), or send a much shorter program; keep any explanation to one line.' : 'Send a shorter call.'}` }], isError: true }; }
      else if (call.args === null) { usage.malformedCalls++; r = { parts: [{ type: 'text', text: `${call.name}: the arguments were not valid JSON (${(call.malformed ?? '').slice(0, 120)}). Send one JSON object.` }], isError: true }; }
      else r = await o.execute(call);
      // The same failure again and again: say so on the second, and stop the run on the fourth.
      // A real run spent 300,000 tokens resending one refused call (2026-12-20).
      const said = r.parts.filter(p => p.type === 'text').map(p => (p as { text: string }).text).join('\n');
      if (r.isError) {
        const before = failures.get(call.name), again = before?.text === said, n = again ? before!.n + (counted.has(call.name) ? 0 : 1) : 1;
        failures.set(call.name, { text: said, n }); const first = !counted.has(call.name) || !again; counted.add(call.name);
        if (n >= 2 && first) r = { ...r, parts: [...r.parts, { type: 'text', text: `This is the same error as your last ${call.name} call (${n} times now). Sending the same call again will fail again: change what the error names${n + 1 >= STUCK_AFTER ? '. One more and the run is stopped' : ''}.` }] };
        if (n >= STUCK_AFTER) stuck = `${call.name} failed ${n} times in a row with the same error: ${said.split('\n')[0].slice(0, 240)}`;
      } else { failures.delete(call.name); worked = true; if (call.name === 'arm_run') failures.clear(); }
      o.log?.({ event: 'tool', name: call.name, isError: !!r.isError, text: r.parts.filter(p => p.type === 'text').map(p => (p as { text: string }).text).join('\n').slice(0, 6000), images: r.parts.filter(p => p.type === 'image').length });
      const pics = r.parts.filter(p => p.type === 'image');
      if (pics.length) usage.looks++;
      // Where a tool result cannot carry an image, it goes in a user turn after the results.
      if (pics.length && !o.client.toolImages) { images.push({ type: 'text', text: `Images from ${call.name}:` }, ...pics); messages.push({ role: 'tool', id: call.id, name: call.name, parts: r.parts.filter(p => p.type === 'text'), isError: r.isError }); }
      else messages.push({ role: 'tool', id: call.id, name: call.name, parts: r.parts, isError: r.isError });
    }
    if (images.length) messages.push({ role: 'user', parts: images });
    if (o.done?.(usage.turns)) return finish('complete', lastText);
    // Replies with no tool call count as idle until a call works, not merely until one is made.
    if (worked) idle = 0;
    // Replies that keep running out of room are their own dead end, with their own name.
    cuts = cut ? cuts + 1 : 0; if (cut) stuck = '';
    if (cuts >= 3) return finish('stuck', lastText, `the model's replies reached the length limit three times in a row (${turn.usage.output} tokens each) before a call was complete`);
    if (stuck && !cut) return finish('stuck', lastText, stuck);
  }
}

// ---------- the Armature driver ----------
export interface DriveOptions {
  host: Host; client: ModelClient; brief: string; tier: Tier; session?: string; seed?: number;
  budget?: Partial<Budget>; artifacts?: string; contextTokens?: number;
  /** Leave tools out (the evaluation's conditions switch layers off this way). */
  without?: string[];
  /** Export the result when the run ends. */
  export?: boolean;
  /** False takes the solver away (the evaluation's condition D): relations, solved shots, rigs,
   * exposure and parameters are errors, and the docs for them are withheld. */
  hands?: boolean;
  /** Let the model call arm_research (only with sources the owner chose, named in the brief). */
  research?: boolean;
  /** A scripted stand-in for the user: when arm_brief returns questions, they are answered from
   * this sheet at once (keys: the question id, "<subject kind>.<detail>", or the detail alone, such
   * as identity, who, attire, style, fidelity, motion, moments). Unknown questions take the default. */
  user?: { answers: Record<string, string> };
  /** The real user: the brief's open questions are put to them, and the answers come back by
   * question id. A question left unanswered takes its default. */
  ask?: (questions: Question[]) => Promise<Record<string, string>>;
  /** Every event of the run as data: turns, tool results, the user's answers, the end (the app shows them live). */
  onLog?: (event: Record<string, unknown>) => void;
  /** Asked before each model turn: true ends the run as stopped. */
  shouldStop?: () => boolean;
  /** Wraps each tool call (the app reads the session between them, never during one). */
  around?: <T>(work: () => Promise<T>) => Promise<T>;
  /** Help for a model that is struggling: the SDK reference with the instructions, the reference's page on a check that
   * fails, and an end to a run that makes no progress. On by default; the evaluation turns it off, so that its
   * conditions stay what they were when its plan was written. */
  coach?: boolean;
  /** Move a code run to the description mode (T0) when this many programs in a row fail to run. The app turns it
   * on; the evaluation never does, since a condition must stay the condition it is. */
  stepDown?: boolean;
  /** The most tokens one reply may hold (the app gives a hosted model room for a long program). */
  maxOutput?: number;
  /** The waits before each new try when the connection to the model fails, in milliseconds. */
  retryWaits?: number[];
  /** Send a model that says it is done on a passing scene back with what would most improve the picture (shadows,
   * a background, surfaces), twice at most. The app asks for this; an evaluation's condition is left as it is. */
  finishLook?: boolean;
  /** A movement that was read from a clip they sent (movement.ts): the scene keeps it, and whoever builds it is told how to use it. */
  movement?: Movement;
  /** Deep build: every part rebuilt by itself and looked at large, and many more rounds, each kept only if the picture is
   * judged the better. Costs about twice an ordinary build; off unless asked for. Needs a model that sees. */
  deep?: boolean;
  /** How a scene is built in the app's way of working; by itself it goes by the model (free.ts). 'free': a model that models well writes its own three.js, and is given its picture and what was measured. 'described': the model says what the scene is in the kit's describing calls and
   * betters it a few lines at a time (described.ts). 'rounds': it models every part by itself, section by section (guided.ts), which costs ten times as much. */
  flow?: 'free' | 'described' | 'rounds';
  /** Write the user's words into the production brief's request before the run (the app does; an evaluation's
   * condition is left as it is). */
  seedRequest?: boolean;
  /** How the last run on this scene ended, when it did not finish: the new run carries on from it. */
  resume?: { stop: string; error?: string | null };
  /** Reference pictures from the user (PNG, base64; at most four are used). A run that can see is shown them with the brief. */
  images?: string[];
  /** True when the pictures came with an earlier message, not this one. */
  imagesEarlier?: boolean;
  /** A change to a scene that already exists, in the user's words. The model is given the
   * current program (or description) with it, not the earlier conversation: memory stays bounded. */
  change?: string;
  onEvent?: (line: string) => void;
}
export interface DriveResult {
  session: string; tier: Tier; model: string; stop: Stop; error?: string;
  revision: number | null; passes: boolean; /** Nothing but ground and sky is in the picture of what it left. */ empty?: boolean; failing: string[]; revisions: number; firstPassingTurn: number | null;
  usage: Usage; exportDir?: string; transcript?: string;
  /** Set when a code run was moved to the description mode because its programs kept failing to run. */
  steppedDownFrom?: Tier;
}

const WORKFLOW = `You build three.js scenes with Armature, a harness that measures the live scene and blocks completion while a check fails.
Work in this order, one stage at a time:
1. Plan briefly: the objects, their real sizes in metres, how they relate, what must be visible, what moves.
2. The main masses at their real size and place. Run it. Look at the picture and read the digest.
3. Fix what the gates say, one failure at a time. Each failing gate says what, where, how much and which way to fix it. Use arm_sense to measure instead of guessing.
4. Then form, surface, camera, light and motion. Keep running; keep the gates passing.
5. Stop only when every gate passes. Then reply with one short paragraph on what you built, and call no tool.
Rules: never guess a camera position (declare a shot, or picture() when there is a reference picture); never type a position a relation can solve; state claims for what the result must show and do; declare intended exceptions with a reason instead of working around a gate. The user is not available for questions: take sensible defaults and say which.`;
/** What replaces the solver's rules and docs when a run has no hands. */
export const HANDS_TOPICS = ['relations', 'shots', 'light', 'params'];
export const NO_HANDS = 'In this run the solver is not available: rel.*, solve(), shot(), light.rig(), look.exposure(), param() and objective.* are errors. Place parts yourself (attach and positions), register your own camera with arm.camera(name, camera), and add your own lights or a look.preset.';
export const NO_HANDS_SDK = '- The SDK without the solver: const { part, shapes, mat, assembly, attach, look } = arm.sdk. Build parts from shapes and material presets, join them with attach(child, anchor).to(parent, anchor) (exact), and light with look.preset(name). Read arm_docs topic sdk first.';
const WITH_USER = 'A user is available: start with arm_brief (set the request and the subjects with their kinds). The questions it returns are put to the user at once and the answers come back in the same result.';

/** The scripted user's answers to the questions a brief still has: by question id, then by the
 * subject's kind and the detail asked, then by the detail alone. */
export function scriptedAnswers(open: { id: string }[], kinds: Record<string, string>, sheet: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of open) {
    const [sid, key] = q.id.split('.');
    const v = sheet[q.id] ?? (key ? sheet[`${kinds[sid]}.${key}`] ?? sheet[key] : undefined);
    if (typeof v === 'string' && v.trim()) out[q.id] = v.trim();
  }
  return out;
}

const TIER_NOTE: Record<Tier, string> = {
  T0: '',
  T1: 'You cannot see images. The digest and arm_sense are your eyes: read sizes, contacts and what each camera sees from them.',
  T2: 'You can see. Every run returns the picture: look at it each time before you decide what to change, as critically as the person who asked will. arm_look sheet closer shows one part large. Before building, set three to six yes-or-no acceptance questions with arm_judge (mixed yes and no). When the gates pass, ask them once with arm_judge kind examine, mode self, answer from the images, and fix what fails. At most three such rounds.',
  T3: 'You can see. Every run returns the picture: look at it each time before you decide what to change. arm_look sheet closer shows one part large. Before building, set three to six yes-or-no acceptance questions with arm_judge (mixed yes and no). When the gates pass, call arm_judge kind examine, mode run: a critic in a fresh context answers them. Fix what fails; at most three rounds.',
};

const SEES_NO_CRITIC = 'You can see. Every run returns the picture: look at it each time before you decide what to change, as critically as the person who asked will. arm_look sheet closer shows one part large.';

/** The tools a tier gets, with `session` removed from what the model sees (the driver supplies it). */
function toolsFor(tools: Tool[], tier: Tier, without: string[], research = false): { defs: ToolDef[]; allowed: Set<string> } {
  const drop = new Set(['arm_build', 'arm_asset' /* it cannot name a file; what came with the request is told with it */, ...without, ...(tier === 'T1' ? ['arm_look', 'arm_judge'] : []), ...(research ? [] : ['arm_research'])]);
  const defs: ToolDef[] = [];
  for (const t of tools) {
    if (drop.has(t.name)) continue;
    const schema = z.toJSONSchema(t.schema, { unrepresentable: 'any' }) as { properties?: Record<string, unknown>; required?: string[]; $schema?: string };
    delete schema.$schema; if (schema.properties) delete schema.properties.session; if (schema.required) schema.required = schema.required.filter(k => k !== 'session');
    let description = t.description;
    if (t.name === 'arm_state') { description = 'status: the current revision, failing gates and digest. program: the current program\'s text, to copy from when sending arm_run edits. revert: make an earlier revision current (revision). best: the revision with the fewest failing gates. commit: keep the current revision as the incumbent.'; (schema.properties!.action as { enum: string[] }).enum = ['status', 'program', 'revert', 'best', 'commit']; delete schema.properties!.formats; delete schema.properties!.allowFailing; }
    if (t.name === 'arm_judge' && tier === 'T2') description += ' In this run use mode self.';
    if (t.name === 'arm_brief') delete schema.properties!.confirm;
    defs.push({ name: t.name, description, schema: schema as Record<string, unknown> });
  }
  return { defs, allowed: new Set(defs.map(d => d.name)) };
}

const partsOf = (r: ToolResult): Part[] => r.content.map(c => (c.type === 'text' ? { type: 'text', text: c.text } : { type: 'image', png: c.data }));

export async function drive(o: DriveOptions): Promise<DriveResult> {
  const harness = await o.host.harness(), s = harness.session(o.session), tools = createTools(o.host);
  const hands = o.hands !== false; s.hands = hands;
  const budget: Budget = { maxTurns: o.budget?.maxTurns ?? (o.tier === 'T0' ? 12 : 40), maxMinutes: o.budget?.maxMinutes ?? 30, maxTokens: o.budget?.maxTokens ?? 2_000_000 };
  let transcript: string | undefined;
  if (o.artifacts) { mkdirSync(o.artifacts, { recursive: true }); transcript = path.join(o.artifacts, 'transcript.jsonl'); writeFileSync(transcript, ''); }
  const log = (event: Record<string, unknown>) => {
    if (transcript) appendFileSync(transcript, JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n');
    o.onLog?.(event);
    if (o.onEvent) o.onEvent(event.event === 'turn' ? `turn ${event.n}: ${(event.calls as { name: string }[]).map(c => c.name).join(', ') || 'no tool call'}` : event.event === 'tool' ? ` ${event.name}${event.isError ? ' (error)' : ''}: ${String(event.text).split('\n')[0].slice(0, 110)}` : String(event.event));
  };
  const state = () => {
    const revs = s.revisions(), cur = s.standing() ?? null;
    const failing = cur ? s.record(cur).gates.filter(g => !g.ok) : [];
    return { revs, cur, failing, passes: !!cur && !failing.length };
  };
  // What stood before this run is not one of its rounds.
  const before = new Set(state().revs);
  let firstPassingTurn: number | null = null, turnNow = 0, lookPushes = 0, comparePushes = 0, reminded = false, viewPushes = 0, viewedRev: number | null = null, asked: 'look' | 'reference' | 'view' | '' = '', comparedRev: number | null = null, lastMatch = 0;
  const notePass = () => { if (firstPassingTurn === null && state().passes) firstPassingTurn = turnNow; };
  // The user's own words are the brief's request from the start: a model that sets subjects and style without
  // repeating the request left the critic with "no production brief" (2026-12-20).
  if (o.seedRequest) { const b = s.brief() ?? emptyBrief(); if (!b.request.trim() && o.brief.trim()) { b.request = o.brief.trim().slice(0, 2000); s.saveBrief(b); } }
  // Whoever gives a movement has said that something moves, and how: they are not asked again.
  if (o.movement) { const b = s.brief() ?? emptyBrief(); if (b.source.motion === 'default') s.saveBrief(setFields(b, { motion: { scope: 'loop', moments: ['all of the movement they gave'] } })); }
  // An evaluation's reports stay as they were: no advice on the look in them.
  s.advice = o.coach !== false;
  log({ event: 'start', model: modelLabel(o.client.spec), tier: o.tier, brief: o.brief, budget });

  let stop: Stop = 'turns', usage: Usage = noUsage(), error: string | undefined;
  let kept = false, turnBase = 0, notRun = 0, stepDown = false, steppedDown = false, why = '', same = 0, lastSig = '', noProgress = '';
  const shownTopics = new Set<string>();
  /** The description loop (T0): the model replies with the whole scene as JSON each round and reads the gates' report.
   * It is a mode of its own, and also where a code run lands when its programs keep failing to run. */
  const describe = async (b: Budget, sees: boolean): Promise<void> => {
    // No tool calls: the model emits the whole description each round, and reads the gates' report.
    const started = Date.now(); usage = noUsage();
    const system = `You describe 3D scenes as JSON for Armature, which builds the scene, solves the layout and cameras, measures the result and reports what is wrong.\nReply with one JSON object and nothing else: the complete scene description.\n${DESCRIPTION_GUIDE}\nGive every object its real size. Use relations ("on", "leftOf" ...) and attach instead of exact positions where you can; give each part a rough starting "at". Always include one shot and a light.`;
    const json = { name: 'scene_description', schema: descriptionJsonSchema() };
    // The opening message stays the same every round; a change is named in it and starts from the
    // description that made the current revision.
    const shown0 = sees ? Math.min(4, (o.images ?? []).length) : 0;
    const opening0 = o.change ? `Brief: ${o.brief}\nThe user asks for a change to the scene: ${o.change}` : `Brief: ${o.brief}`;
    const opening = shown0 ? `${opening0}\n\nThe user attached ${shown0 === 1 ? 'a reference picture' : `${shown0} reference pictures`}, shown with this message. Where the brief says "this", it means what ${shown0 === 1 ? 'it shows' : 'they show'}: describe that subject, its parts, proportions and colours.` : opening0;
    // A run that stepped down from a mode with pictures still shows them: the model can see, it just could not write the code.
    const shown: Part[] = sees ? (o.images ?? []).slice(-4).map(png => ({ type: 'image' as const, png })) : [];
    let last: Message[] = [], feedback = opening;
    const before = o.change && state().cur ? path.join(s.revisionDir(state().cur!), 'description.json') : null;
    if (before && existsSync(before)) { last = [{ role: 'assistant', text: readFileSync(before, 'utf8').slice(0, 24000), calls: [] }]; feedback = 'Apply the change the user asked for. Keep everything else, and reply with the complete corrected JSON description.'; }
    stop = 'turns';
    for (;;) {
      if (o.shouldStop?.()) { stop = 'stopped'; break; }
      if (usage.turns >= b.maxTurns) { stop = 'turns'; break; }
      if (Date.now() - started > b.maxMinutes * 60000) { stop = 'time'; break; }
      if (usage.input + usage.output > b.maxTokens) { stop = 'tokens'; break; }
      let turn: Turn;
      // Bounded memory: the brief, the model's last description and the report on it.
      try { const messages: Message[] = [{ role: 'user', parts: [{ type: 'text', text: opening }, ...shown] }, ...last, ...(last.length ? [{ role: 'user', parts: [{ type: 'text', text: feedback }] } as Message] : [])]; turn = await chatWithRetry(o.client, { system, messages, json, ...(o.maxOutput ? { maxTokens: o.maxOutput } : {}) }, { waits: o.retryWaits, log, shouldStop: o.shouldStop }); }
      catch (e) { stop = 'error'; error = String((e as Error).message ?? e); break; }
      count(usage, turn); turnNow = turnBase + usage.turns;
      if (turn.stop === 'refusal') { stop = 'refused'; break; }
      const description = firstJson(turn.text);
      log({ event: 'turn', n: turnBase + usage.turns, text: turn.text.slice(0, 20000), calls: [], stop: turn.stop, usage: turn.usage });
      let report: string;
      if (description === undefined) { usage.malformedCalls++; report = turn.stop === 'length' ? 'Your reply was cut off before the JSON ended. Describe fewer parts, and reply with the complete JSON object.' : 'Your reply held no JSON object. Reply with one JSON object: the complete scene description.'; }
      else {
        usage.toolCalls++;
        const r = await callTool(tools, 'arm_run', { session: s.id, description, seed: o.seed ?? 1 });
        report = r.content.filter(c => c.type === 'text').map(c => (c as { text: string }).text).join('\n');
        log({ event: 'tool', name: 'arm_run', isError: !!r.isError, text: report.slice(0, 6000), images: 0 });
        notePass();
        if (!r.isError && state().passes) { stop = 'complete'; break; }
      }
      last = [{ role: 'assistant', text: turn.text.slice(0, 24000), calls: [] }];
      feedback = `${report.split('\n').slice(0, 60).join('\n').slice(0, 6000)}\n\nFix every FAIL line (each says what is wrong and which way to change it), keep what passes, and reply with the complete corrected JSON description.`;
    }
    usage.minutes = (Date.now() - started) / 60000;
  };
  if (o.tier === 'T0') await describe(budget, false);
  else {
    // A new scene for a model that sees, in the app's way of working, is built in rounds (guided.ts); so is the second half of a deep change.
    const canSee = o.tier === 'T2' || o.tier === 'T3', ours = o.coach !== false && hands && !!o.finishLook, /* what stands and was described is changed in the words it is written in */ said = !!state().cur && s.isDescribed(), /* a part that is to be made: its sizes are measured, and nothing is put round it */ isPart = ours && !o.flow && (state().cur ? /\bsolid\s*\(/.test(s.program(state().cur!)) : toBeMade(`${o.brief} ${o.change ?? ''}`)), isFree = ours && canSee && !said && !isPart && (o.flow ?? (modelsFreely(o.client.spec.model) ? 'free' : 'described')) === 'free', isDescribed = ours && !isFree && (o.flow === 'free' || (o.flow ?? 'described') === 'described'), isGuided = ours && !isDescribed && !isFree && canSee && !o.change && !s.revisions().length;
    if (o.deep && !canSee) log({ event: 'note', text: 'A deep build needs a model that can see pictures; this is an ordinary build.' });
    const { defs, allowed } = toolsFor(tools, o.tier, [...(o.without ?? []), ...(hands ? [] : ['arm_solve'])], !!o.research);
    // Without the hands, the rules that send a model to the solver are replaced by what it must do itself.
    const workflow = (hands ? WORKFLOW : WORKFLOW.replace('never guess a camera position (declare a shot, or picture() when there is a reference picture); never type a position a relation can solve; ', '') + `\n${NO_HANDS}`).replace('The user is not available for questions: take sensible defaults and say which.', o.user || o.ask ? WITH_USER : 'The user is not available for questions: take sensible defaults and say which.');
    // The guide names only what this run has: no solver lines without the hands, no line for a tool that was left out.
    const guide = PROGRAM_GUIDE.split('\n').filter(l => (hands || !/Pick a shot|Prefer the SDK for layout/.test(l)) && (allowed.has('arm_brief') || !/arm_brief/.test(l)) && (allowed.has('arm_judge') || !/arm_judge/.test(l))).join('\n') + (hands ? '' : `\n${NO_HANDS_SDK}`);
    // The SDK's reference goes in with the instructions, not behind a tool call a model may skip: a small model that
    // had not read it invented the API and spent fifteen runs finding out (2026-12-20). Without the docs tool, no reference.
    // A run without the solver keeps its own short SDK note (NO_HANDS_SDK): the full reference teaches the solver.
    const coach = o.coach !== false;
    const about = topicsAbout(o.brief, (s.brief()?.subjects ?? []).map(x => x.kind), (o.images?.length ?? 0) > 0 && (o.tier === 'T2' || o.tier === 'T3'));
    const reference = coach && allowed.has('arm_docs') && hands ? [...UP_FRONT, ...about].filter(t => DOCS[t]).map(t => DOCS[t]).join('\n\n') : '';
    // Said again beside the brief, where it is read last: a model that had a whole bird in its instructions still made a smooth one of its own.
    const pages = reference ? about.filter(t => t !== 'picture') : [];
    const worked = pages.length ? `\n\nYour instructions hold whole worked examples for this (topic${pages.length > 1 ? 's' : ''} ${pages.join(', ')}). Start from them: copy the code of the nearest one into your first program with every part it has, then change its points, thicknesses, colours and parts into what is asked for, and add what is missing. Do not write a simpler one of your own.` : '';
    const missing = () => { let left: string[] = []; try { left = leftOut(pages, s.program(state().cur!)); } catch { /* no program */ } return left.length ? `\nThe worked example in your instructions has these and your program does not; add what applies: ${left.join('; ')}.` : ''; };
    const system = `${workflow}\n${allowed.has('arm_judge') || o.tier === 'T1' ? TIER_NOTE[o.tier] : SEES_NO_CRITIC}\n\n${guide}\n\nThe session is already open; tools take no session argument.${reference ? ` The SDK reference follows: use only what it lists, called exactly as shown. arm_docs has the other topics.\n\n${reference}` : ' Read arm_docs (topic sdk first) before writing code.'}`;
    // A change is given with the program that made the current revision, not with the earlier conversation.
    const cur0 = o.change ? state().cur : null;
    // What already stands, so a run that follows another does not set the brief and the questions again, and a
    // "continue" carries on instead of starting over (two real runs did both, 2026-12-20).
    const b0 = s.brief(), carryOn = !!o.change && /^\s*(continue|go on|carry on|keep going|resume|proceed|finish( it)?|try again|retry)\b[\s.!]*$/i.test(o.change);
    const standing = [
      o.resume ? `The earlier run on this scene was cut short (${o.resume.stop === 'error' ? `the connection to the model failed${o.resume.error ? `: ${String(o.resume.error).slice(0, 120)}` : ''}` : o.resume.stop === 'stuck' ? `it stopped making progress${o.resume.error ? `: ${String(o.resume.error).slice(0, 200)}` : ''}` : o.resume.stop === 'stopped' ? 'the user stopped it' : `it ran out of ${o.resume.stop}`}).` : '',
      b0?.subjects.length ? `The production brief is already set (subjects: ${b0.subjects.map(x => x.id).join(', ')}). Do not set it again unless the user asks for something new.` : '',
      criticLine(s) ? 'Acceptance questions are already set. Do not set them again.' : '',
    ].filter(Boolean).join(' ');
    const ask = carryOn ? 'The user asks you to continue the unfinished work.' : `The user asks for a change: ${o.change}`;
    const firstMessage = o.change && cur0
      ? `Brief: ${o.brief}\n\nThe scene already exists: revision ${cur0} is current${state().failing.length ? ` and fails ${state().failing.map(g => g.gate).join(', ')}` : ' and passes every gate'}. Its program is below; arm_state status gives its digest.${standing ? `\n${standing}` : ''}\n${ask}\nChange the program with arm_run edits: [{ find, replace }] (not the whole program again), keep what works, and leave every gate passing.\n\n${s.program(cur0).slice(0, 60000)}`
      : o.change ? `Brief: ${o.brief}${standing ? `\n${standing}` : ''}\n${carryOn ? 'Nothing has been built yet. The user asks you to continue: go on to building.' : `Nothing has been built yet. The user now says: ${o.change}`}` : `Brief: ${o.brief}${worked}`;
    // Reference pictures go with the first message when the run can see; a run that cannot is told they exist.
    const pics = (o.images ?? []).slice(-4), sees = o.tier === 'T2' || o.tier === 'T3', many = pics.length === 1 ? 'a reference picture' : `${pics.length} reference pictures`;
    const when = o.imagesEarlier ? 'With an earlier message the user attached' : 'The user attached';
    const refNote = !pics.length ? '' : sees ? `\n\n${when} ${many}, shown below. Where the brief says "this" or "like this", it means what ${pics.length === 1 ? 'it shows' : 'they show'}: match the subject, its parts, proportions and colours.`
      : `\n\n${when} ${many}, but this run cannot see pictures. Build from the words; the harness compares every run with the picture, and its REFERENCE lines say where and how the two differ: work from those.`;
    // Only the rounds are put right by the harness and answered with the short report: they are looked at, and are told what was done.
    const rounds = async (standing: boolean, left: Budget, picks = about) => { s.assist = standing ? 'keep' : true; try { return await led(standing, left, picks); } finally { s.assist = false; } };
    const led = (standing: boolean, left: Budget, picks: typeof about) => {
      // Few tools, and short: each is sent again on every turn.
      const run1 = defs.find(d => d.name === 'arm_run')!, props = (run1.schema as { properties: Record<string, unknown> }).properties, docs = defs.find(d => d.name === 'arm_docs'), asks = !standing && (o.user || o.ask);
      const few: ToolDef[] = [{ name: 'arm_run', description: 'Run the program: the whole of it in code; or one section of the current one (section: its name, code: the lines under its header line), with edits elsewhere if needed; or edits alone. Returns what fails and what was measured.', schema: { type: 'object', properties: { code: props.code, section: { type: 'string', description: 'The section that code replaces, or a new one' }, edits: props.edits } } }, ...(docs ? [docs] : [])];
      return guided({ client: o.client, session: s, brief: o.change ? `${o.brief}\nSince then the user asked: ${o.change}` : o.brief, deep: !!o.deep, standing, budget: left, guide, about: picks, tools: few,
        ...(asks ? { askUser: async (kinds: string[]) => { const had = s.brief()?.subjects.length, r = await run({ id: 'ask', name: 'arm_brief', args: had || !kinds.length ? {} : { set: { subjects: kinds.slice(0, 2).map(kind => ({ id: kind, kind })) } } }); return /^The user was asked/.test((r.parts[0] as { text?: string })?.text ?? '') ? (r.parts[0] as { text: string }).text.split('\n\n')[0].slice(0, 1800) : ''; } } : {}),
        execute: async (call, picture) => (!few.some(t => t.name === call.name) ? { parts: [{ type: 'text', text: `there is no tool "${call.name.slice(0, 40)}" in this step; answer with ${few.map(t => t.name).join(' or ')}` }], isError: true } : o.around ? o.around(() => run(call, picture)) : run(call, picture)), gaveUp: () => stepDown, fresh: () => { same = 0; lastSig = ''; noProgress = ''; }, log, shouldStop: () => !!o.shouldStop?.(), retryWaits: o.retryWaits, maxOutput: o.maxOutput });
    };
    if (o.movement) { s.saveMovement(o.movement); s.mover = o.movement.name; }
    let r: { stop: Stop; usage: Usage; error?: string };
    if (isDescribed || isFree) {
      const deep = !!o.deep && canSee, keen = canSee && keenEyes(o.client.spec.model), stands = !!cur0 || (!o.change && !!state().cur), asks = !stands && (o.user || o.ask) && allowed.has('arm_brief');
      // What only the user can say is asked before anything is made, as a build in rounds does it.
      const told = asks ? await (async () => { const kinds = kindsAbout(about), had = s.brief()?.subjects.length, q = await run({ id: 'ask', name: 'arm_brief', args: had || !kinds.length ? {} : { set: { subjects: kinds.slice(0, 2).map(kind => ({ id: kind, kind })) } } }); return /^The user was asked/.test((q.parts[0] as { text?: string }).text ?? '') ? (q.parts[0] as { text: string }).text.split('\n\n')[0] : ''; })().catch(() => '') : '';
      const words = `${o.brief}${o.change && !cur0 && !carryOn ? `\nThey have added since: ${o.change}` : ''}${told ? `\n${told}` : ''}`;
      s.assist = !isFree;
      try {
        r = await (isPart ? parted : isFree ? freely : described)({ client: o.client, session: s, brief: words, budget, drafts: stands ? 1 : effort(!!o.deep, keen, canSee).drafts, looks: isFree ? (deep ? 3 : 1) : cur0 && !carryOn ? (deep ? 3 : 1) : effort(!!o.deep, keen, canSee).looks, keen, moving: !!o.movement || isToMove(s.brief(), o.brief, o.change, MOVING.test(`${o.brief} ${o.change ?? ''}`)), ...(o.movement || lent(s, o.brief, o.change) ? { movement: `${o.movement ? asking(o.movement, isFree) : ''}${lent(s, o.brief, o.change)}` } : {}), sees: canSee,
          pictures: (o.images ?? []).slice(-4), ...(stands ? { stands: true } : {}), ...(o.change && cur0 && !carryOn ? { change: o.change } : {}), around: o.around, log, shouldStop: () => !!o.shouldStop?.(), retryWaits: o.retryWaits, maxOutput: o.maxOutput, seed: o.seed, passed: () => { turnNow++; notePass(); } });
      } finally { s.assist = false; s.described = false; s.free = false; s.goes = null; s.checkMs = 90_000; }
      kept = true; if (r.stop === 'gave-up' && o.stepDown && !s.revisions().some(x => s.facts(x))) { stepDown = true; why = 'no program of it ran'; }
    } else if (isGuided) { r = await rounds(false, budget); kept = true; }
    else r = await agentLoop({
      client: o.client, system, user: [{ type: 'text', text: firstMessage + refNote }, ...(sees ? pics.map(png => ({ type: 'image' as const, png })) : [])], tools: defs, budget, log, contextTokens: o.contextTokens, maxOutput: o.maxOutput, retryWaits: o.retryWaits, shouldStop: () => stepDown || !!noProgress || !!o.shouldStop?.(),
      async execute(call) { return o.around ? o.around(() => run(call)) : run(call); },
      async onIdle(_text, declined) {
        const st = state();
        // Words alone in answer to a suggestion decline that kind of suggestion; what else there is to say is still said once.
        // One reminder first, while the picture is still far from the reference: a weak model often reports what is wrong and stops there.
        if (declined && asked === 'reference' && lastMatch < 75 && !reminded && comparePushes < 3 && st.passes) {
          reminded = true; return { optional: true, text: `You changed nothing, and the picture still matches the reference only ${lastMatch} out of 100. You have the turns left to fix what you just said is wrong. Take the largest difference in outline or proportion and change it now with arm_run edits. If you have looked again and nothing more is worth changing, say so.` };
        }
        if (declined) { if (asked === 'look') lookPushes = 2; else if (asked === 'reference') comparePushes = 3; else if (asked === 'view') viewPushes = 3; }
        // Passing every check is not the same as looking finished: a scene of flat colours with no shadows and nothing
        // behind it passes (a real run, 2026-12-20). The model is sent back with what would most improve the picture,
        // twice at most; after that its word is taken. Not in an evaluation (coach off), whose conditions stay as they are.
        if (st.passes && o.finishLook && coach && hands && lookPushes < 2) {
          const advice = lookAdvice(s.measures(st.cur!));
          if (advice.length) { lookPushes++; asked = 'look'; log({ event: 'look-advice', revision: st.cur, advice: advice.length }); return { optional: true, text: `Every check passes on revision ${st.cur}, but the picture is not finished:\n${advice.map(a => ` - ${a}`).join('\n')}\nMake these changes with arm_run edits, keep every check passing, then look at the result (arm_look) and compare it with what was asked for.` }; }
        }
        // With a reference picture: the scene is put beside it, and the model names and fixes the largest differences.
        // Up to three rounds, each on a new revision, and no further once a round did not bring the two nearer.
        if (st.passes && o.finishLook && coach && hands && comparePushes < 3 && st.cur !== comparedRev && s.references().length) {
          try {
            const c = await s.compareReference(await s.ensurePage());
            // No round on a picture already very near, or once a round brought the two no nearer.
            if (c && c.comparison.match < 90 && !(comparedRev !== null && c.comparison.match < lastMatch)) {
              asked = 'reference'; comparePushes++; comparedRev = st.cur; lastMatch = c.comparison.match;
              log({ event: 'reference-compare', revision: st.cur, match: c.comparison.match, round: comparePushes });
              const sees = o.tier === 'T2' || o.tier === 'T3';
              const text = `Every check passes on revision ${st.cur}. Now compare it with the user's reference picture (round ${comparePushes} of 3).\n${c.lines.join('\n')}\n${sees ? `Three pictures follow, each with a ruler of tenths along its edges: the reference, then revision ${st.cur} from camera ${c.camera} at the reference's shape, then the reference's lines in red over yours. ` : ''}Name the three largest differences (outline and proportion of the main things, where they stand, colour, how full the scene is) and fix them with arm_run edits, keeping every check passing. If everything is off the same way, the camera is wrong: fix it first (picture(), topic picture). Rebuild a part whole where its form is wrong instead of adding to it.${missing()}`;
              return { optional: true, text, images: sees ? c.ruled : [] };
            }
          } catch (e) { log({ event: 'reference-compare', error: String((e as Error)?.message ?? e).slice(0, 200) }); }
        }
        // Without a reference there is still what was asked for: the picture, large, with the form from other sides, and the
        // question a passing scene never answers. (A run stopped at its first passing revision with an animal made of posts.)
        if (st.passes && o.finishLook && coach && hands && viewPushes < 3 && st.cur !== viewedRev && !s.references().length && (o.tier === 'T2' || o.tier === 'T3')) {
          try {
            const view = await (await s.ensurePage()).call('report', 768); viewPushes++; viewedRev = st.cur; asked = 'view'; log({ event: 'look-again', revision: st.cur, round: viewPushes });
            return { optional: true, images: [view.png.replace(/^data:image\/png;base64,/, '')], text: `Every check passes on revision ${st.cur}, and the checks do not know what this is meant to be. Look at the picture (round ${viewPushes} of 3): the view the user will see, and under it the form from three other sides.\nThe user asked: ${o.change ?? o.brief}\nAnswer for yourself, honestly: 1. What would a stranger who has not read the request say this is, and what gives it away as a model? 2. Go through the request word by word: what is missing or cannot be made out? 3. Beside a photograph of the real thing, what are the three largest differences: outline and proportion, joints and thicknesses, the parts it is known by (a face, hands, wheels, lamps), materials, or an empty setting?\nFix those three with arm_run edits, rebuilding a part whole where its form is wrong instead of adding to it${missing()}, and keep every check passing. arm_look sheet closer, target: a part's id, shows it large.` };
          } catch (e) { log({ event: 'look-again', error: String((e as Error)?.message ?? e).slice(0, 200) }); }
        }
        if (st.passes) return null;
        // Completion is blocked while a gate fails: the model is told so, not taken at its word.
        return st.cur ? `Not finished: revision ${st.cur} fails ${st.failing.map(g => g.gate).join(', ')}.\n${st.failing.slice(0, 4).map(g => ` ${g.gate}: ${(g.message ?? '').slice(0, 300)}`).join('\n')}\nFix these and run again. If a failure is intended, declare the exception with its reason.` : 'Nothing has been run yet. Write the program and call arm_run.';
      },
    });
    if (o.deep && ours && canSee && !isGuided && !isDescribed && !isFree && r.stop === 'complete' && state().passes) {
      const u = r.usage, more = await rounds(true, { maxTurns: budget.maxTurns - u.turns, maxMinutes: budget.maxMinutes - u.minutes, maxTokens: budget.maxTokens - u.input - u.output }); kept = true;
      for (const k of Object.keys(u) as (keyof Usage)[]) more.usage[k] += u[k]; r = more;
    }
    ({ stop, usage, error } = r);
    if (noProgress && !o.shouldStop?.()) { stop = 'stuck'; error = noProgress; }
    // The programs kept failing to run: writing code against the SDK is past this model. It is moved to
    // describing the scene as data, which the harness compiles itself, with what is left of the budget.
    if (stepDown && !o.shouldStop?.()) {
      // What is left of the user's budget, and not a turn more.
      const spent = usage, left: Budget = { maxTurns: budget.maxTurns - spent.turns, maxMinutes: budget.maxMinutes - spent.minutes, maxTokens: budget.maxTokens - spent.input - spent.output };
      if (left.maxTurns >= 1 && left.maxMinutes > 0 && left.maxTokens > 0) {
        turnBase = spent.turns; steppedDown = true;
        log({ event: 'mode', from: o.tier, to: 'T0', reason: why, text: `${why[0].toUpperCase()}${why.slice(1)}, so Armature switched to having the model describe the scene as data, which Armature builds itself.` });
        await describe(left, sees);
        const d = usage; usage = { turns: spent.turns + d.turns, input: spent.input + d.input, output: spent.output + d.output, cacheRead: spent.cacheRead + d.cacheRead, cacheWrite: spent.cacheWrite + d.cacheWrite, toolCalls: spent.toolCalls + d.toolCalls, malformedCalls: spent.malformedCalls + d.malformedCalls, looks: spent.looks + d.looks, minutes: spent.minutes + d.minutes };
      } else stop = left.maxTurns < 1 ? 'turns' : left.maxMinutes <= 0 ? 'time' : 'tokens';
    }
    async function run(call: ToolCall, picture = true): Promise<{ parts: Part[]; isError?: boolean }> {
      {
        turnNow++;
        if (!allowed.has(call.name)) return { parts: [{ type: 'text', text: `unknown tool "${call.name.slice(0, 40)}"; tools: ${[...allowed].join(', ')}` }], isError: true };
        const args: Record<string, unknown> = { ...call.args, session: s.id };
        if (call.name === 'arm_state' && !['status', 'program', 'revert', 'best', 'commit'].includes(String(args.action))) return { parts: [{ type: 'text', text: 'arm_state: action is status, program, revert, best or commit' }], isError: true };
        if (call.name === 'arm_run' && isGuided || call.name === 'arm_run' && o.deep) {
          // One section of the program, and small changes elsewhere, in one call.
          const name = typeof args.section === 'string' ? args.section.trim() : ''; delete args.section;
          if (name && state().cur) {
            if (typeof args.code !== 'string' || !args.code.trim()) return { parts: [{ type: 'text', text: 'arm_run: section needs code: the lines that go under its "// == name ==" line. Nothing was run.' }], isError: true };
            const whole = /export\s+default/.test(args.code) ? args.code : withSection(s.program(state().cur!), name, args.code); if (typeof whole !== 'string') return { parts: [{ type: 'text', text: `arm_run: ${whole.error}. Nothing was run.` }], isError: true };
            let text = whole; const edits = Array.isArray(args.edits) ? args.edits as { find?: unknown; replace?: unknown }[] : [];
            for (const [i, e] of edits.entries()) { const find = String(e?.find ?? ''); if (!find || !text.includes(find)) return { parts: [{ type: 'text', text: `arm_run: the text of edit ${i + 1} is not in the program outside this section ("${find.slice(0, 80)}"). Copy it exactly, or leave the edit out. Nothing was run.` }], isError: true }; text = text.replace(find, () => String(e?.replace ?? '')); }
            args.code = text; delete args.edits;
          }
        }
        if (call.name === 'arm_run' && args.seed === undefined && o.seed !== undefined) args.seed = o.seed;
        // A model that has to ask for a picture does not ask: one built a bird in eight runs and never looked.
        if (call.name === 'arm_run' && coach && (o.tier === 'T2' || o.tier === 'T3') && allowed.has('arm_look')) args.thumb = picture;
        if (call.name === 'arm_judge' && o.tier === 'T2' && args.mode === 'run') args.mode = 'self';
        // The docs of a run without the hands leave the solver out.
        if (call.name === 'arm_docs' && !hands) {
          const topic = args.topic === undefined ? '' : String(args.topic), query = args.query === undefined ? '' : String(args.query);
          if (query) { const hits = searchDocs(query, 8).filter(h => !HANDS_TOPICS.includes(h.topic)).slice(0, Number(args.k) || 3); return { parts: [{ type: 'text', text: hits.length ? hits.map(h => `[${h.topic}]\n${h.text}`).join('\n\n') : `nothing matched; ${NO_HANDS}` }] }; }
          if (HANDS_TOPICS.includes(topic)) return { parts: [{ type: 'text', text: `no such topic in this run. ${NO_HANDS}` }], isError: true };
          return { parts: [{ type: 'text', text: `${topic && DOCS[topic] ? DOCS[topic] : DOC_TOPICS.filter(t => !HANDS_TOPICS.includes(t)).map(t => DOCS[t]).join('\n\n')}\n\n${NO_HANDS}` }] };
        }
        // Only the user can confirm a change of device profile; a model driving itself cannot.
        if (call.name === 'arm_brief') delete args.confirm;
        let res = await callTool(tools, call.name, args);
        if (call.name === 'arm_run') {
          notePass();
          // Count programs that did not run at all, one after another; any that runs starts the count again.
          const said = res.content.map(c => (c.type === 'text' ? c.text : '')).join('\n');
          const dead = /· the program did not finish running\n/.test(said);
          if (dead) notRun++; else if (!res.isError) notRun = 0;
          // Only a run that has never had a scene, and is not changing one: the description mode builds from plain shapes, and
          // moving a run there with a good scene behind it threw that scene away.
          const nothingYet = !o.change && !s.revisions().some(r => s.facts(r));
          if (o.stepDown && nothingYet && notRun >= STEP_DOWN_AFTER) { stepDown = true; why = `${notRun} programs in a row did not run`; }
          if (!res.isError && coach) {
            // No progress: the same checks failing with the same messages, revision after revision. A run in 2026-12-20
            // sent 25 programs that all failed identically, a million tokens in all.
            const st = state(), sig = st.failing.map(g => `${g.gate}:${(g.message ?? '').slice(0, 200)}`).join('|');
            same = sig && sig === lastSig ? same + 1 : 1; lastSig = sig;
            const extra: string[] = [];
            if (sig && same >= NO_PROGRESS_AFTER) extra.push(`NO PROGRESS: this is revision ${same} in a row with exactly the same failures, so the last edits changed nothing the checks measure. Do not send a similar program again. Take the first FAIL line, find the one call in the program that causes it, and change that call.`);
            // Retrieval the harness does itself: the reference's passages on what just failed, so the model need not think to ask.
            if (st.failing.length && allowed.has('arm_docs')) {
              const topics = topicsFor(st.failing.map(g => g.gate), dead ? said : '').filter(t => DOCS[t] && !UP_FRONT.includes(t) && !shownTopics.has(t) && (hands || !HANDS_TOPICS.includes(t))).slice(0, same >= NO_PROGRESS_AFTER ? 2 : 1);
              for (const t of topics) { shownTopics.add(t); extra.push(`FROM THE REFERENCE (${t}):\n${DOCS[t].length > 3200 ? `${DOCS[t].slice(0, DOCS[t].lastIndexOf('\n', 3200))}\n(arm_docs topic ${t} has the rest)` : DOCS[t]}`); }
            }
            if (extra.length) res = { ...res, content: [...res.content, { type: 'text', text: extra.join('\n\n') }] };
            if (sig && same >= NO_PROGRESS_AFTER * 2 && !(o.stepDown && nothingYet && dead)) {   // a run that has yet to have a scene still has its other way to go
              noProgress = `${same} revisions in a row failed in exactly the same way: ${st.failing.map(g => g.gate).join(', ')}`;
            }
          }
        }
        if (call.name === 'arm_brief' && (o.user || o.ask) && !res.isError) {
          // The user answers in one batch (a real one through `ask`, or the scripted one); what is left open takes the default.
          const b = s.brief(), open = b ? questions(b) : [];
          if (b && open.length) {
            const raw = o.ask ? await o.ask(open) : scriptedAnswers(open, Object.fromEntries(b.subjects.map(x => [x.id, x.kind])), o.user!.answers);
            const given: Record<string, string> = {}; for (const q of open) { const v = raw?.[q.id]; if (typeof v === 'string' && v.trim()) given[q.id] = v.trim().slice(0, 300); }
            let second = await callTool(tools, 'arm_brief', { session: s.id, ...(Object.keys(given).length ? { answers: given } : {}), interactive: false });
            // An answer the brief cannot take ("a named real one" with no name) is dropped, and the default stands.
            if (second.isError && Object.keys(given).length) { for (const k of Object.keys(given)) delete given[k]; second = await callTool(tools, 'arm_brief', { session: s.id, interactive: false }); }
            const said = open.map(q => ` ${q.id}: ${given[q.id] ?? `no view; take the default (${q.default})`}`).join('\n');
            log({ event: 'user', answers: given, asked: open.map(q => q.id) });
            res = { content: [{ type: 'text', text: `The user was asked and answered:\n${said}\n\n${second.content.filter(c => c.type === 'text').map(c => (c as { text: string }).text).join('\n')}` }], isError: second.isError };
          }
        }
        return { parts: partsOf(res), isError: res.isError };
      }
    }
  }

  // A run that ends failing keeps its best revision, never its last attempt.
  let st = state();
  // With a reference, a round that took the scene further from it is not what the run leaves: of the revisions that pass,
  // the nearest is kept when the last is clearly further off.
  if (st.passes && o.finishLook && !o.change && s.references().length && !kept) {
    const pass = st.revs.filter(r => !before.has(r)).map(r => ({ r, m: s.comparison(r)?.match ?? -1 })).filter(x => x.m >= 0 && s.facts(x.r) && s.record(x.r).gates.every(g => g.ok)), top = pass.reduce((a, x) => (x.m >= a.m ? x : a), { r: 0, m: -1 }), now = s.comparison(st.cur!)?.match ?? -1;
    if (top.r && top.r !== st.cur && now >= 0 && top.m >= now + 4) { log({ event: 'kept-nearest', revision: top.r, match: top.m, last: now }); await s.revert(top.r); st = state(); }
  }
  if (!st.passes && st.revs.length && !kept) { const best = s.best(); if (best && best.revision !== st.cur) { await s.revert(best.revision); st = state(); } }
  let exportDir: string | undefined;
  if (o.export && st.cur) {
    const r = await callTool(tools, 'arm_state', { action: 'export', session: s.id, allowFailing: true });
    const m = /exported revision \d+ to (.+)/.exec(r.content.find(c => c.type === 'text')?.text ?? ''); exportDir = m?.[1];
    log({ event: 'export', dir: exportDir, isError: !!r.isError });
  }
  const result: DriveResult = { session: s.id, tier: steppedDown ? 'T0' : o.tier, ...(steppedDown ? { steppedDownFrom: o.tier } : {}), model: modelLabel(o.client.spec), stop, error, revision: st.cur, passes: st.passes, ...(showsNothing(st.failing) ? { empty: true } : {}), failing: st.failing.map(g => g.gate), revisions: st.revs.length, firstPassingTurn, usage, exportDir, transcript };
  log({ event: 'end', ...result });
  if (o.artifacts) writeFileSync(path.join(o.artifacts, 'result.json'), JSON.stringify(result, null, 2));
  return result;
}
