// The tools: one registry behind every facade. The MCP server, the
// HTTP facade and the built-in driver all call these handlers, so a model sees the same tools
// whichever way it arrives.
import type { ReadResult } from './movement.ts';
import { asking, toldOf } from '../shared/clip/told.ts';
import type { Measure } from '../shared/quality.ts';
import { FREE_GUIDE } from './free.ts';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as z from 'zod';
import { DOCS, DOC_TOPICS, searchDocs } from '../shared/docs.ts';
import { lookUp, SHELF, shown } from '../shared/book.ts';
import { emptyBrief, setFields, answer, questions, assumeDefaults, type Brief } from '../shared/brief.ts';
import { compileDescription } from '../shared/description.ts';
import { research, summary } from './research.ts';
import { configuredExtractor } from './extractor.ts';
import { Harness, type Session } from './harness.ts';
import type { GateResult } from '../page/gates.ts';
import { exportRevision, type ExportFormat } from './export.ts';
import { setQuestions, packet, submit, runCritic, criticLine, acceptance, VIEWS, type Kind, type Mode } from './critic.ts';
import { makeClient, parseModel, type ModelClient } from './models.ts';
import { bridge, type Asked } from './bridge.ts';
import { ASSET_GUIDE, assetLine } from '../shared/asset.ts';
import type { DriveResult } from './driver.ts';
import { MOST_PNG, wholePng } from './png.ts';
import { COST, tooSmall } from '../shared/deep.ts';

export const PROGRAM_GUIDE = `How to write a program for Armature (three.js r187):
- Write one ES module: export default async function (arm) { ... }
- Import three as: import * as THREE from 'three'; addons from 'three/addons/...'. Nothing else loads; the network is blocked.
- Add objects to arm.scene. Give each mesh a short, unique lowercase name: it becomes the object's id.
- A group is one object: its parts may overlap, but they must touch (the connected gate). Do not use a group for unrelated things; a group holding the floor, or one group wrapping the whole scene, is treated as a container and its children are judged separately.
- A group that is one object but stands on its own base or is alone in the scene (a house on its slab, a lone chair) would be checked part by part: declare arm.assembly(group, reason). Never use it to excuse an object sunk into another. A sky dome or a shell around the scene is a backdrop and is left out of the physical checks; arm.backdrop(mesh) declares one the harness does not recognise.
- Register cameras: arm.camera('hero', camera, { orbit: { target, minDistance, maxDistance, minPolarAngle, maxPolarAngle, minAzimuthAngle, maxAzimuthAngle } }). Angles in degrees. Without a camera the harness adds one.
- Units are metres, +Y is up, the ground is y = 0. arm.stage({ bounds: [w, h, d], ground: true, budget: { triangles, drawCalls, textureMB } }) is optional.
- Declare intended exceptions with a reason: arm.allow.overlap(a, b, reason), arm.allow.floating(a, reason), arm.allow.outside(a, reason), arm.allow.mirror(a, reason). arm.allow.detached(part, reason). Declare decals with arm.decal(mesh, surface). A thin object (under 10 cm) may hang on a wall by touching it; anything thicker needs support from below or a declaration.
- The harness owns the renderer (arm.renderer), the clock and frames: do not create a renderer or start an animation loop.
- Motion must be a pure function of time (timeline, animate, clip; physics is baked with bake.physics). State what the result must show and do with claim.* (visible, animates, responds to a click, feature toggles); arm_docs topics motion and claims.
- Describe before you model. arm.sdk has calls that turn a few numbers and words into finished detail: body (animals and creatures), human, bird, fish, insect, land, trees, plants and rocks, building, street, room and its furniture, vehicle, boat, aircraft, thing (any made object), and photo() for the camera. arm_docs topic describe says how, and which page is for what; look in topic describe-book for what is nearest to your subject, read the page of each kind of thing in your scene, and model by hand only what none of them describes.
- Prefer the SDK for layout: const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk. Build parts, attach them by named anchors (exact), state relations such as rel.on(lamp, deskTop) and rel.leftOf(a, b, { frame: 'camera:hero' }), then await solve(). Read arm_docs for the reference.
- Pick a shot and a mood, not a camera position: shot('hero', { subject, framing: 'three-quarter', fill: 0.6, lens: 35 }) and light.rig('key-fill-rim', { mood: 'warm', contrast: 'medium' }); await solve() places the camera, balances the lights and sets exposure. Free parameters: param(name, { min, max, init }, value => { ... }) with objective.minimize, maximize or target. arm_docs topics shots, light and params; arm_solve shows the solver's report.
- What cannot be measured (does it read as a lamp?) goes to the critic: yes-or-no acceptance questions set with arm_judge before building, asked on a passing revision (arm_docs topic critic). arm_state export writes scene.html, scene.mjs and scene.glb (topic export).
- Before building a real or underspecified subject: arm_brief with the subjects and their kinds, ask the user the questions it returns in one batch, then arm_research for its sizes and counts from sources you found (sites that agree become checks). Name parts <object>-<part>. arm_docs topics brief, research and craft-*.
- To change a program that has already run, send arm_run with edits: [{ find, replace }] (find is exact text from the current program), not the whole program again: a long program resent whole can be cut off at the reply's length limit, and costs far more. arm_state action program shows the current program.
Every arm_run returns a digest: failing gates first, then changes, objects, relations, and what each camera sees.`

const text = (t: string): { content: Content[] } => ({ content: [{ type: 'text', text: t }] });
const failure = (t: string) => ({ content: [{ type: 'text' as const, text: t }], isError: true });
const gateReport = (gates: GateResult[]) => gates.map(g => `${g.ok ? 'PASS' : 'FAIL'} ${g.gate}${g.message ? `: ${g.message}` : ''}`).join('\n');

export type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
export interface ToolResult { content: Content[]; isError?: boolean }
export interface Tool { name: string; title: string; description: string; schema: z.ZodObject; run(args: Record<string, unknown>): Promise<ToolResult> }
/** What the tools run on: one harness, started on first use, and the owner's critic model if any. */
export interface Host { harness(): Promise<Harness>; stop(): Promise<void>; critic(): ModelClient | null;
  /** Whether a caller may name a file on this machine (an agent over stdio runs as its user; the HTTP facade does not take paths). */
  files?: boolean }

export function createHost(opts: { software?: boolean; workDir?: string; critic?: ModelClient | null; files?: boolean } = {}): Host {
  let harness: Promise<Harness> | null = null, critic: ModelClient | null | undefined = opts.critic;
  return {
    files: !!opts.files,
    harness: () => (harness ??= Harness.start({ software: opts.software ?? process.env.ARMATURE_SOFTWARE === '1', workDir: opts.workDir ?? process.env.ARMATURE_WORKDIR })),
    async stop() { if (harness) await (await harness).stop(); harness = null; },
    // The critic model is the owner's choice and may be a paid call: ARMATURE_CRITIC names it
    // (anthropic:<model> or openai:<model>@<base-url>); a hosted one also needs ARMATURE_ALLOW_HOSTED=1.
    critic() { if (critic === undefined) critic = process.env.ARMATURE_CRITIC ? makeClient(parseModel(process.env.ARMATURE_CRITIC, process.env.ARMATURE_CRITIC_KEY_ENV)) : null; return critic; },
  };
}

/** The brief as the model reads it: fields with where they came from, then questions, then assumptions. */
export function briefText(b: Brief, started: boolean): string {
  const qs = questions(b), src = (k: string) => (b.source[k] && b.source[k] !== 'form' ? ` (${b.source[k]})` : '');
  const lines = [
    `BRIEF${b.request ? ` "${b.request.slice(0, 160)}"` : ''} · style ${b.style}${src('style')} · ${b.fidelity}${src('fidelity')} · ${b.target.profile}${src('profile')}${b.target.tier ? ` · each subject within ${b.target.tier}${src('tier')}` : ''} · motion ${b.motion.scope}${b.motion.seconds ? ` ${b.motion.seconds} s` : ''}${b.interactive ? ' · interactive' : ''}`,
    ...b.subjects.map(s => ` subject ${s.id} (${s.kind})${s.object ? ` built as ${s.object}` : ''}${Object.keys(s.given).length ? ': ' + Object.entries(s.given).map(([k, v]) => `${k} ${v.slice(0, 80)}`).join('; ') : ''}`),
    ...(b.motion.moments.length ? [` moments: ${b.motion.moments.join('; ').slice(0, 200)}`] : []),
    ...(b.mustHave.length ? [` must have: ${b.mustHave.join('; ').slice(0, 200)}`] : []),
    ...(b.exclude.length ? [` exclude: ${b.exclude.join('; ').slice(0, 200)}`] : []),
  ];
  if (!b.subjects.length) lines.push(' no subjects yet: set subjects [{ id, kind }] from the request so the harness can tell what is missing');
  if (qs.length) {
    lines.push(`QUESTIONS ${qs.length}: ask the user all of them at once, then call arm_brief with answers: { id: option }`);
    qs.forEach((q, i) => lines.push(` ${i + 1}. [${q.id}] ${q.text} Options: ${q.options.join(' / ')}. Default: ${q.default}. (${q.why})`));
  } else lines.push(started ? 'QUESTIONS none: building has started, so open points were taken as assumptions' : 'QUESTIONS none');
  if (b.assumptions.length) { lines.push('ASSUMPTIONS (the user can overturn these)'); for (const a of b.assumptions.slice(-10)) lines.push(` ${a.slice(0, 200)}`); }
  return lines.join('\n');
}


const sessionArg = z.string().regex(/^[a-z0-9-]{1,40}$/).describe('Session id from arm_state open');
const probe = z.discriminatedUnion('probe', [
  z.object({ probe: z.literal('objects') }),
  z.object({ probe: z.literal('distance'), a: z.string(), b: z.string() }),
  z.object({ probe: z.literal('clearance'), a: z.string(), dir: z.enum(['+X', '-X', '+Y', '-Y', '+Z', '-Z']) }),
  z.object({ probe: z.literal('support'), a: z.string() }),
  z.object({ probe: z.literal('visibility'), a: z.string(), camera: z.string().optional() }),
  z.object({ probe: z.literal('ray'), origin: z.tuple([z.number(), z.number(), z.number()]), dir: z.union([z.enum(['+X', '-X', '+Y', '-Y', '+Z', '-Z']), z.tuple([z.number(), z.number(), z.number()])]) }),
  z.object({ probe: z.literal('sweep'), param: z.string(), values: z.array(z.number()).min(1).max(50), metrics: z.array(z.object({ metric: z.enum(['occlusion', 'frameShare', 'distance', 'height']), of: z.string().optional(), from: z.string().optional(), a: z.string().optional(), b: z.string().optional() })).min(1).max(8) }),
]);

// ---------- a build whose model is the caller (arm_build) ----------
interface Led { line: ReturnType<typeof bridge>; reader: ((a: Asked | DriveResult) => void) | null; box: (Asked | DriveResult) | null; stop: boolean; asking: boolean; /** The step at hand is answered with a program or changes written out. */ writes?: boolean; over: boolean; log: string[]; /** What was handed out last, for a caller whose connection dropped before it came. */ last?: ToolResult; /** The program that was sent last. */ sent?: string; idle?: NodeJS.Timeout }
/** A caller that says nothing for this long has gone: the build ends, so that its scene and pictures are not held for ever. */
const GONE_MS = 2 * 3_600_000;
const led = new WeakMap<Host, Map<string, Led>>();
const nextOf = (b: Led) => new Promise<Asked | DriveResult>(r => { if (b.box) { const m = b.box; b.box = null; r(m); } else b.reader = r; });
const putTo = (b: Led, m: Asked | DriveResult) => { if (b.reader) { const r = b.reader; b.reader = null; r(m); } else b.box = m; };
const handed = async (b: Led, id: string, s: Session): Promise<ToolResult> => {
  clearTimeout(b.idle); b.last = undefined; const out = await step(b, id, s); b.last = out; if (!b.over) { b.idle = setTimeout(() => { b.stop = true; if (b.line.waiting()) b.line.answer({ text: '' }); }, GONE_MS); b.idle.unref(); } return out;
};
const step = async (b: Led, id: string, s: Session): Promise<ToolResult> => {
  const m = await nextOf(b), news = b.log.splice(0).join('\n');
  if ('stop' in m) {
    b.over = true; const u = m.usage, shot = m.revision && s.facts(m.revision) ? (await (await s.ensurePage()).call('report', 640)).png.replace(/^data:image\/png;base64,/, '') : null;
    return { content: [{ type: 'text', text: `${news ? `${news}\n` : ''}The build is over (${m.stop}${m.error ? `: ${m.error.slice(0, 200)}` : ''}). Session ${id} stands at ${m.revision ? `revision ${m.revision}, ${m.passes ? 'and every check passes' : `which fails ${m.failing.join(', ')}`}` : 'no revision'}. About ${Math.round((u.input + u.output) / 1000)},000 tokens over ${u.turns} turns, ${u.minutes.toFixed(1)} minutes. Go on with arm_run, or export with arm_state.` }, ...(shot ? [{ type: 'image' as const, data: shot, mimeType: 'image/png' }] : [])] };
  }
  b.asking = m.question; b.writes = m.writes; const parts = m.parts.map(p => (p.type === 'text' ? { type: 'text' as const, text: p.text } : { type: 'image' as const, data: p.png, mimeType: 'image/png' }));
  const how = m.question ? `A QUESTION BY ITSELF. Answer it from its own pictures, in the form it asks for, with arm_build { session: "${id}", text }. If you can hand it to a fresh agent that has not seen the build, do: it judges better.` : m.writes ? `${m.begins ? 'A NEW STEP, complete in itself' : 'THE SAME STEP'}. Answer with arm_build { session: "${id}", code } for a whole program, { edits: [{ find, replace }] } for small changes, or { text } with the reply in the form it asks for; { docs: "topic" } reads a page of the reference first.` : `${m.begins ? 'A NEW STEP, complete in itself' : 'THE SAME STEP'}. Answer with arm_build { session: "${id}", code } for a whole program, { section, code } for one section, { edits } for small changes, or { docs: "topic" } to read a page of the reference.`;
  return { content: [{ type: 'text', text: `${news ? `${news}\n` : ''}${how}` }, ...(m.system ? [{ type: 'text' as const, text: m.question ? m.system : `YOUR INSTRUCTIONS (they hold until others are given):\n\n${m.system}` }] : []), ...parts] };
};

/** A clip that is read by whoever calls (arm_movement). */
interface Reading { line: ReturnType<typeof bridge>; reader: ((m: Asked | ReadResult | Error) => void) | null; box: Asked | ReadResult | Error | null; stop: boolean; over: boolean; asking: boolean; last?: ToolResult; idle?: NodeJS.Timeout }
const readers = new WeakMap<Host, Map<string, Reading>>();

/** The thirteen tools, bound to a host. */
/** The one place in a program that reads the same as a text but for its spaces; null when there is none, or more than one. */
export function sameButSpaces(program: string, find: string): string | null {
  const words = find.trim().split(/\s+/); if (words.join('').length < 12) return null;
  const hits = [...program.matchAll(new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'g'))]; return hits.length === 1 ? hits[0][0] : null;
}
/** The line of a program most like a text that is not in it, told with its number. */
export function nearestLine(program: string, find: string): string {
  const bits = (t: string) => { const c = t.replace(/\s+/g, ''), s = new Set<string>(); for (let i = 0; i + 3 <= c.length; i++) s.add(c.slice(i, i + 3)); return s; }, first = find.split('\n').map(l => l.trim()).sort((a, b) => b.length - a.length)[0] ?? '', want = bits(first); let best = 0, at = -1; const lines = program.split('\n');
  if (want.size < 6) return ''; lines.forEach((l, i) => { const have = bits(l); let n = 0; for (const b of want) if (have.has(b)) n++; const score = n / want.size; if (score > best) { best = score; at = i; } });
  if (best < 0.45) return ''; const t = lines[at].trim(), k = t.length > 400 ? Math.max(0, Math.min(t.length - 400, t.indexOf(first.slice(0, 12)) - 60)) : 0; return ` The nearest is line ${at + 1}: ${k ? '...' : ''}${t.slice(k, k + 400)}${k + 400 < t.length ? '...' : ''}`;
}
export function createTools(host: Host): Tool[] {
  const session = async (id: string): Promise<Session> => (await host.harness()).session(id);
  const tool = <S extends z.ZodObject>(name: string, title: string, description: string, schema: S, run: (args: z.infer<S>) => Promise<ToolResult>): Tool =>
    ({ name, title, description, schema, run: async args => { try { return await run(args as z.infer<S>); } catch (e) { return failure(String((e as Error).message ?? e)); } } });
  const png = (data: string): Content => ({ type: 'image', data: data.replace(/^data:image\/png;base64,/, ''), mimeType: 'image/png' });

  return [
    tool('arm_docs', 'SDK reference',
      `The SDK reference and craft packs, by topic: ${DOC_TOPICS.join(', ')}. Or query: words to search for (returns the best k passages). Without either, all of it.`,
      z.object({ topic: z.enum(DOC_TOPICS as [string, ...string[]]).optional(), query: z.string().max(200).optional(), k: z.number().int().min(1).max(10).optional() }),
      async ({ topic, query, k }) => {
        if (query && topic === 'describe-book') { const l = lookUp(query, 8); return text(l.length ? l.map(shown).join('\n') : `"${query.slice(0, 60)}" is no name in the book. The names in it:\n${SHELF}`); }
        if (query) { const hits = searchDocs(query, k ?? 3); return text(hits.length ? hits.map(h => `[${h.topic}]\n${h.text}`).join('\n\n') : `nothing matched "${query.slice(0, 60)}"; topics: ${DOC_TOPICS.join(', ')}`); }
        return text(topic ? DOCS[topic] : DOC_TOPICS.map(t => DOCS[t]).join('\n\n'));
      }),

    tool('arm_brief', 'Production brief',
      'Set or show the production brief before building: subjects and their kinds, style, detail, device, motion. Returns what is still missing as at most five questions (options and a default each) to ask the user in one batch; answers fills them. interactive false, or any call after the first arm_run, takes the defaults as assumptions. Changing the device profile after building has begun needs confirm: true (the user asked for it) and is recorded.',
      z.object({ session: sessionArg, set: z.record(z.string(), z.unknown()).optional(), answers: z.record(z.string(), z.string()).optional(), interactive: z.boolean().optional(), confirm: z.boolean().optional() }),
      async ({ session: sid, set, answers, interactive, confirm }) => {
        const s = await session(sid);
        let b: Brief = s.brief() ?? emptyBrief();
        const started = s.revisions().length > 0, was = b.target.profile;
        if (set) b = setFields(b, set);
        if (answers) b = answer(b, answers);
        // The profile sets the budget gate: switching it mid-build to pass a failing run must be the user's wish, and leaves a trace.
        if (started && b.target.profile !== was) {
          if (!confirm) return failure(`the device profile is ${was} and building has begun; changing it to ${b.target.profile} changes the budget every run is checked against. If the user asked for this, call again with confirm: true.`);
          b.profileChanges = [...(b.profileChanges ?? []), `profile changed from ${was} to ${b.target.profile} after revision ${s.revisions().at(-1)}`];
        }
        if (interactive === false || started) b = assumeDefaults(b);
        s.saveBrief(b);
        return text(briefText(b, started));
      }),

    tool('arm_research', 'Research facts',
      'Facts for a real subject from sources: links you found with your own web tools, page text you fetched, or the user\'s files. Returns slot, value, unit, agreement and links only (page text stays quarantined). Facts that two sites agree on are checked on every run by the facts gate. See arm_docs topic research.',
      z.object({ session: sessionArg, plan: z.array(z.object({ subject: z.string(), slots: z.array(z.object({ slot: z.string(), unit: z.string().optional(), terms: z.array(z.string()).optional(), range: z.tuple([z.number(), z.number()]).optional(), tolerance: z.number().optional() })).min(1).max(40) })).min(1).max(8), sources: z.array(z.object({ url: z.string().max(2000).optional(), text: z.string().max(2_000_000).optional(), file: z.string().max(200).optional() })).min(1).max(8), confirm: z.record(z.string(), z.union([z.number(), z.string()])).optional() }),
      async ({ session: sid, plan, sources, confirm }) => {
        const s = await session(sid);
        // The model extractor is a paid call: used only when the server's environment asks for it.
        const pack = await research({ plan, sources, confirm }, s.referencesDir(), { extractor: configuredExtractor() });
        s.savePack(pack);
        return text(`${summary(pack)}\nCHECK facts block completion when the scene differs (the facts gate); WARN facts are notes. Bind each subject to its scene id with arm_brief subjects[].object.`);
      }),

    tool('arm_state', 'Session state',
      'open: start a session and get the program guide; way: \'free\' if you are a strong model that models well in three.js by itself (a short format, no rules, the checks inform you), else the guided way, in which scenes are described with the kit\'s calls. status: the current revision, failing gates, the critic\'s standing and the digest. revert: make an earlier revision current. best: the revision with the fewest failing gates. commit: keep the current revision as the incumbent (all gates must pass). quality: every quality measure of a revision with its threshold (FAIL blocks; note does not yet). export: write the current revision as a single HTML file, an ES module and a GLB file that run without the harness; formats: [\'stl\', \'3mf\'] instead for files to print or mill it from, in millimetres (of: which part; longest: its longest side in millimetres, where the scene does not say).',
      z.object({ action: z.enum(['open', 'status', 'revert', 'best', 'commit', 'export', 'quality', 'program']), session: sessionArg.optional(), revision: z.number().int().positive().optional(), formats: z.array(z.enum(['html', 'module', 'glb', 'stl', '3mf'])).optional(), of: z.string().max(80).optional(), longest: z.number().positive().max(5000).optional(), way: z.enum(['guided', 'free']).optional(), allowFailing: z.boolean().optional() }),
      async ({ action, session: sid, revision, formats, of, longest, way, allowFailing }) => {
        const h = await host.harness();
        if (action === 'open') { const s = h.session(sid); if (way) s.free = way === 'free'; return text(`session: ${s.id}\nrenderer: ${h.environment.renderer}\n\n${s.free ? FREE_GUIDE : PROGRAM_GUIDE}`); }
        if (!sid) return failure('session is required');
        const s = h.session(sid);
        if (action === 'best') { const b = s.best(); return text(b ? `best revision: ${b.revision} (${b.failing} failing gates)` : 'no revisions yet'); }
        if (action === 'revert') {
          if (!revision) return failure('revision is required');
          const r = await s.revert(revision);
          return text(`current revision is now ${revision}\n${r.digest}`);
        }
        const revs = s.revisions();
        if (!revs.length) return action === 'status' ? text(`session ${s.id}: no revisions yet`) : failure('no revision yet; call arm_run first');
        const cur = s.standing()!;
        if (action === 'program') { const rev = revision && revs.includes(revision) ? revision : cur; const all = s.program(rev); return text(`PROGRAM of revision ${rev} (${all.length} characters${all.length > 120_000 ? '; the first 120,000 are shown' : ''})\n${all.slice(0, 120_000)}`); }
        if (action === 'commit') {
          const failing = s.record(cur).gates.filter(g => !g.ok).map(g => g.gate);
          if (failing.length) return failure(`revision ${cur} fails ${failing.join(', ')}; only a revision that passes every gate can be committed`);
          s.commit(cur);
          return text(`revision ${cur} is committed: it is the incumbent a referee compares later revisions with, and the critic's round count starts again`);
        }
        if (action === 'quality') {
          // Every quality measure of a revision, with its threshold where it has one.
          if (revision && !revs.includes(revision)) return failure(`session ${s.id} has no revision ${revision}; revisions are 1 to ${revs.at(-1)}`);
          const rec = s.record(revision ?? cur);
          const line = (m: Measure) => ` ${m.ok === false ? (m.gating ? 'FAIL' : 'note') : m.ok ? 'ok  ' : '    '} ${m.id}${m.object ? ` ${String(m.object).replace(/[^\x20-\x7e]/g, '?').slice(0, 40)}` : ''}: ${typeof m.value === 'number' ? +m.value.toPrecision(6) : m.value}${m.unit ? ` ${m.unit}` : ''}${m.threshold ? ` (${m.threshold.op} ${Array.isArray(m.threshold.value) ? m.threshold.value.join(' to ') : m.threshold.value}, ${m.threshold.evidence})` : ''}`;
          return text(`QUALITY revision ${rec.revision} · ${rec.measures.length} measures · FAIL blocks, note does not yet\n${rec.measures.slice(0, 200).map(line).join('\n') || ' none'}`);
        }
        if (action === 'export') {
          const r = await exportRevision(s, { formats: formats as ExportFormat[] | undefined, of, longest, allowFailing });
          return text(`exported revision ${r.revision} to ${r.dir}\n${r.files.map(f => ` ${f.name}  ${(f.bytes / 1024).toFixed(0)} kB`).join('\n')}${r.notes.length ? `\nNOTES\n${r.notes.map(n => ` ${n}`).join('\n')}` : ''}\nscene.html opens by itself; scene.mjs: import { mount } from './scene.mjs'; const scene = await mount(element); scene.renderAt(t).`);
        }
        const committed = s.committed(), critic = criticLine(s);
        return text(`session ${s.id} · revisions 1 to ${revs.at(-1)} · current ${cur}${committed ? ` · committed ${committed}` : ''}${critic ? `\n${critic}` : ''}\n${s.record(cur).digest}`);
      }),

    tool('arm_build', 'Build a new scene, led',
      `Be led through a whole new build, step by step, by the harness: what there is to see, a first program, then rounds that rebuild what is most wrong and keep the new picture only where it is the better. Start with { session, request } (and reference: the user's picture), then answer each reply with another arm_build. If a reply is lost, call it with the session alone: it is given again. ${COST}`,
      z.object({
        session: sessionArg, request: z.string().min(1).max(8000).optional().describe('Starts a build: what to make, in the user\'s words'),
        deep: z.boolean().optional().describe('With request: a deep build. Only when the user wants the stronger, dearer one'),
        reference: z.string().max(6_000_000).optional().describe('With request: the picture to match, a PNG as base64 (or, over stdio, the path of a PNG file)'),
        limits: z.object({ turns: z.number().int().min(3).max(400).optional(), minutes: z.number().min(1).max(600).optional(), tokens: z.number().int().min(20_000).optional() }).optional().describe('With request: where to stop. The tokens are the user\'s to set'),
        code: z.string().max(400_000).optional(), section: z.string().max(60).optional(), edits: z.array(z.object({ find: z.string().min(1).max(20_000), replace: z.string().max(60_000), all: z.boolean().optional() })).min(1).max(40).optional(),
        text: z.string().max(20_000).optional().describe('The answer to a question'), docs: z.string().max(40).optional(), stop: z.boolean().optional().describe('End the build; the best picture so far stays'),
      }),
      async (a): Promise<ToolResult> => {
        const s = await session(a.session), all = led.get(host) ?? led.set(host, new Map()).get(host)!, had = all.get(a.session);
        if (a.request !== undefined) {
          if (had && !had.over) return failure(`a build of session ${a.session} is under way: answer it, or end it with stop: true`);
          if (s.revisions().length) return failure(`session ${a.session} already has a scene: arm_build begins a new one. Open another session (arm_state open), or change this one with arm_run`);
          if (a.reference) {
            let file = Buffer.alloc(0); const data = a.reference.replace(/^data:image\/png;base64,/, '');
            if (host.files && a.reference.length < 2000 && existsSync(a.reference)) { const st = statSync(a.reference); if (!st.isFile()) return failure('reference: this is not a file'); if (st.size > MOST_PNG) return failure('reference: the picture is over 4 MB; make it smaller'); file = readFileSync(a.reference); } else if (/^[A-Za-z0-9+/=\s]+$/.test(data)) file = Buffer.from(data, 'base64');
            if (!wholePng(file)) return failure('reference: this is not a whole PNG picture of at most 4 MB. Turn another kind of picture into a PNG first');
            mkdirSync(s.referencesDir(), { recursive: true }); writeFileSync(path.join(s.referencesDir(), `${s.references().length + 1}.png`), file);
          }
          // Taken before anything is waited for, so that two calls at once do not both begin.
          const pic = s.references().at(-1), b: Led = { line: null!, reader: null, box: null, stop: false, asking: false, over: false, log: [] };
          // What had been asked already when the build was ended is not handed out any more.
          b.line = bridge('the caller', m => { if (b.stop) queueMicrotask(() => b.line.answer({ text: '' })); else putTo(b, m); }); all.set(a.session, b); const { drive } = await import('./driver.ts');
          const budget = { maxTurns: a.limits?.turns ?? 120, maxMinutes: a.limits?.minutes ?? 180, ...(a.limits?.tokens ? { maxTokens: a.limits.tokens } : {}) }, short = a.deep ? tooSmall(budget.maxTokens ?? 2_000_000, budget.maxTurns) : ''; if (short) b.log.push(short);
          void drive({ host, client: b.line.client, brief: a.request, tier: 'T2', session: a.session, ...(Object.values(s.ownMovements()).at(-1) ? { movement: Object.values(s.ownMovements()).at(-1) } : {}), deep: a.deep, finishLook: true, seedRequest: true, budget, images: pic ? [readFileSync(pic).toString('base64')] : [], shouldStop: () => b.stop })
            .then(r => putTo(b, r), e => putTo(b, { session: a.session, tier: 'T2', model: 'the caller', stop: 'error', error: String((e as Error)?.message ?? e), revision: null, passes: false, failing: [], revisions: 0, firstPassingTurn: null, usage: { turns: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, toolCalls: 0, malformedCalls: 0, looks: 0, minutes: 0 } }));
          return handed(b, a.session, s);
        }
        // The session alone: what was handed out last, once more. A caller whose connection dropped has not seen it, and an answer to it would be an answer to nothing.
        const nothing = a.code === undefined && !a.edits && a.text === undefined && !a.docs && !a.stop;
        const ended = had && !had.over && had.box && 'stop' in had.box ? had : null; if (ended && (nothing || ended.stop || !ended.line.waiting())) return handed(ended, a.session, s);   // it ended while nobody was waiting for it
        if (had && nothing) return had.last ?? text('The last answer is still being worked on: ask again in a minute, with the session alone.');
        if (!had || had.over) return failure(`no build of session ${a.session} is under way: start one with request`);
        if (a.stop) had.stop = true;
        if (!had.line.waiting()) return a.stop ? text('The build ends after the step it is at.') : failure('the last answer is still being worked on: wait a minute, then call arm_build with the session alone to be given what comes next');
        // The same program sent again answers a step its sender never saw, whatever is asked by now.
        const program = a.code !== undefined || a.edits ? JSON.stringify({ code: a.code, section: a.section, edits: a.edits }) : undefined; if (!a.stop && program && program === had.sent && had.last) return { ...had.last, content: [{ type: 'text', text: 'The same program was sent again; this is the answer it had. Change it, or answer what is asked here.' }, ...had.last.content] };
        if (!a.stop && had.asking && a.text === undefined) return failure('this is a question: answer it in words, with text');
        // A step that is answered in writing: the program or the changes are put into the form the build reads, whichever way they were sent.
        if (!a.stop && had.writes) {
          if (a.docs) return DOCS[a.docs] ? text(DOCS[a.docs]) : failure(`there is no page "${a.docs.slice(0, 40)}"; topics: ${DOC_TOPICS.join(', ')}`);
          const written = a.text ?? (a.code !== undefined ? `\`\`\`js\n${a.code}\n\`\`\`` : a.edits ? a.edits.map(e => `\`\`\`edit\n${e.find}\n=====\n${e.replace}\n\`\`\``).join('\n') : undefined); if (written === undefined) return failure('answer the step with code, edits or text');
          had.sent = program; had.line.answer({ text: written }); return handed(had, a.session, s);
        }
        const call = a.stop || had.asking ? undefined : a.docs ? { name: 'arm_docs', args: { topic: a.docs } } : a.code !== undefined || a.edits ? { name: 'arm_run', args: { ...(a.code !== undefined ? { code: a.code } : {}), ...(a.section ? { section: a.section } : {}), ...(a.edits ? { edits: a.edits } : {}) } } : undefined;
        if (!a.stop && !had.asking && !call && a.text === undefined) return failure('answer the step with code, section and code, edits, or docs');
        had.sent = program;
        had.line.answer({ text: a.text ?? '', ...(call ? { call } : {}) }); return handed(had, a.session, s);
      }),

    tool('arm_movement', 'Read a movement from a clip',
      `Take the movement of a person, or of an animal on four legs that goes and is seen from the side, out of a film on this machine and keep it for this session, so that a body in the scene moves so. You do the looking: start with { session, clip } and answer what comes back with { session, text } until it says that the movement is kept: first a sheet of its moments and who moves in it, then the joints in some pictures at a time (about seven answers). Point exactly: how well it moves depends on nothing else. Then use it in a program: move: { like: '<name>' } on body() or human(), or arm.sdk.movement('<name>').drive({ ... }) for a figure of your own parts. With the session alone: the movements it has. Only the user's own clips, or ones they may use.`,
      z.object({
        session: sessionArg, clip: z.string().min(1).max(2000).optional().describe('Starts a reading: the path of a film (mp4, mov, webm, gif) or of a folder of pictures'),
        from: z.number().min(0).optional().describe('With clip: where the movement begins, in seconds'), to: z.number().min(0).optional(), who: z.string().max(200).optional().describe('With clip: which body is meant, where there are several'), name: z.string().max(40).optional().describe('With clip: what the movement is to be called'), moments: z.number().int().min(9).max(60).optional(), fps: z.number().min(1).max(240).optional().describe('With a folder of pictures: how many make a second'),
        text: z.string().max(60_000).optional().describe('The answer to what was asked, in the form it asks for'), stop: z.boolean().optional(),
      }),
      async (a): Promise<ToolResult> => {
        const s = await session(a.session), all = readers.get(host) ?? readers.set(host, new Map()).get(host)!, had = all.get(a.session), next = async (r: Reading): Promise<ToolResult> => {
          clearTimeout(r.idle); r.last = undefined; const m = await new Promise<Asked | ReadResult | Error>(done => { if (r.box) { const x = r.box; r.box = null; done(x); } else r.reader = done; }); let out: ToolResult;
          if (m instanceof Error) { r.over = true; out = failure(`No movement was read: ${m.message}`); } else if ('movement' in m) { r.over = true; s.saveMovement(m.movement, m.strip); out = { content: [{ type: 'text', text: `The movement is kept: ${toldOf(m.movement)}.${m.told.length ? ` ${m.told.join('. ')}.` : ''}\nMarks lie ${m.movement.read.off} hundredths of the height from it in the middle; ${m.movement.read.dropped} were left out. Below: the bones that were read, over moments of the clip. If they are not where they belong, read it again with more moments, or only the part that is well seen (from, to).${asking(m.movement).replace(/^\s*THEIR CLIP:[^.]*\./, '')}` }, png(m.strip)] }; }
          else { r.asking = true; out = { content: [{ type: 'text', text: `Answer with arm_movement { session: "${a.session}", text }, in the form it asks for.${m.system ? `\n\n${m.system}` : ''}` }, ...m.parts.map(p => (p.type === 'text' ? { type: 'text' as const, text: p.text } : png(p.png)))] }; r.idle = setTimeout(() => { r.stop = true; if (r.line.waiting()) r.line.answer({ text: '' }); }, GONE_MS); r.idle.unref(); }
          r.last = out; return out;
        };
        if (a.clip !== undefined) {
          if (!host.files) return failure('a clip is named by its path on this machine, which only an agent that runs here may do'); if (had && !had.over) return failure(`a clip is being read for session ${a.session}: answer what was asked, or end it with stop: true`); if (!existsSync(a.clip)) return failure(`there is no file ${a.clip.slice(0, 200)}`);
          const r: Reading = { line: null!, reader: null, box: null, stop: false, over: false, asking: false }, give = (m: Asked | ReadResult | Error): void => { if (r.reader) { const f = r.reader; r.reader = null; f(m); } else r.box = m; }; r.line = bridge('the caller', m => { if (r.stop) queueMicrotask(() => r.line.answer({ text: '' })); else give(m); }); all.set(a.session, r);
          const { readMovement } = await import('./movement.ts'), browser = await (await host.harness()).plainBrowser(); void readMovement({ client: r.line.client, browser, file: a.clip, from: a.from, to: a.to, who: a.who, name: a.name, moments: a.moments, fps: a.fps, eyes: null, at: 1, each: 4, shouldStop: () => r.stop }).then(give, e => give(e instanceof Error ? e : new Error(String(e)))); return next(r);
        }
        if (!had || had.over) { const kept = Object.values(s.movements()); return a.text !== undefined || a.stop ? failure('no clip is being read: start with clip') : text(kept.length ? `Movements for session ${a.session}:\n${kept.map(m => `- ${toldOf(m)}`).join('\n')}\nUse one with move: { like: '<name>' } on body() or human(), or arm.sdk.movement('<name>').drive({ ... })` : 'No movement was read for this session yet: start with { session, clip }'); }
        if (a.stop) { had.stop = true; if (had.line.waiting()) had.line.answer({ text: '' }); return next(had); } if (a.text === undefined) return had.last ?? text('The last answer is still being worked on: ask again in a moment, with the session alone.'); if (!had.line.waiting()) return failure('the last answer is still being worked on: call it again with the session alone'); had.line.answer({ text: a.text }); return next(had);
      }),

    tool('arm_asset', 'Bring in a model or a picture',
      'Use a 3D model somebody else made (glb, gltf, fbx, obj, stl, ply; with its bones and clips) or a picture (png, jpg) in this scene: place it, paint it, change its shape, cut it, give it bones and move it. bring: the path of the file; you get its size, its parts, its bones and its clips, and the model seen from the front and from its left over a grid with numbers, from which joints can be read. Then take it into a program with await arm.sdk.asset(id, { file, height, at }). The session alone: what is there. Only files the user gave or may use; say their licence.',
      z.object({ session: sessionArg, bring: z.string().min(1).max(2000).optional().describe('The path of the file on this machine'), name: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/).optional().describe('What it is to be called; else by its file'), licence: z.string().max(120).optional(), author: z.string().max(120).optional(), source: z.string().max(300).optional().describe('Where it is from') }),
      async (a): Promise<ToolResult> => {
        const s = await session(a.session);
        if (a.bring !== undefined) {
          if (!host.files) return failure('a file is named by its path on this machine, which only an agent that runs here may do');
          try { const { info, views } = await s.bringIn(a.bring, a); return { content: [{ type: 'text', text: `${assetLine(info)}${info.notes.length ? `\n  ${info.notes.join('. ')}` : ''}${info.licence ? '' : '\n  No licence was given: ask the user what it may be used for.'}\n\n${ASSET_GUIDE}${info.kind === 'model' ? '\n\nBelow: from the front (x, y), from its left (z, y), and half from above. The grid counts in the units of the file; with height or longest everything is scaled by the same number, and its lowest point comes to y = 0, its middle to x = 0, z = 0.' : ''}` }, ...views.map(png)] }; } catch (e) { return failure(String((e as Error).message ?? e)); }
        }
        const l = Object.values(s.assets()); return text(l.length ? `${l.map(x => assetLine(x)).join('\n')}\n\n${ASSET_GUIDE}` : 'Nothing was brought in yet: { session, bring: path }');
      }),

    tool('arm_run', 'Run a program',
      'Run a program (see arm_state open for the format) as a new revision, or a scene description (JSON; arm_docs topic description) for models that do not write code. Returns the digest; failing gates are listed first. thumb adds a picture: the first camera\'s view with three clay views round the subject.',
      z.object({
        session: sessionArg,
        code: z.string().max(400_000).optional().describe('The whole program as text: export default async function (arm) { ... }. Use this OR description, never both.'),
        description: z.unknown().optional().describe('Only for models that do not write code: the scene as a JSON object (arm_docs topic description). Not a summary of this call. Leave it out when you send code.'),
        edits: z.array(z.object({ find: z.string().min(1).max(20_000), replace: z.string().max(60_000), all: z.boolean().optional() })).min(1).max(40).optional().describe('Change the current program instead of sending it whole: each find is exact text from the current program (it must occur once, or set all: true) and replace is what takes its place. Use this for every change after the first run: it is shorter, cheaper and cannot be cut off. Not with code.'),
        seed: z.number().int().optional(), thumb: z.boolean().optional(),
      }),
      async ({ session: sid, code: codeArg, description: descriptionArg, edits, seed, thumb }) => {
        // Small models fill every field: an empty one counts as absent, and prose in `description`
        // beside a program is a caption, not a scene (it cost a real run 24 identical failures).
        const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
        let code = blank(codeArg) ? undefined : codeArg;
        if (edits?.length) {
          if (code !== undefined) return failure('arm_run got both code and edits, and takes one. Nothing was run. Send edits alone to change the current program, or code alone to replace it.');
          const es = await session(sid), cur = es.standing();
          if (!cur) return failure('arm_run edits change the current program, and nothing has been run yet. Send the whole program in code first.');
          let text0 = es.program(cur);
          for (const [i, e] of edits.entries()) {
            // Copied with other spaces or line breaks it is still the same text, where there is only one such place.
            if (!text0.includes(e.find)) { const spot = sameButSpaces(text0, e.find); if (spot) e.find = spot; }
            const n = text0.split(e.find).length - 1, show = e.find.replace(/\s+/g, ' ').slice(0, 70);
            if (n === 0) return failure(`arm_run edit ${i + 1}: the text to find is not in revision ${cur}'s program ("${show}"). Nothing was run. Copy it exactly.${nearestLine(text0, e.find) || ' arm_state action program shows the current program.'}`);
            if (n > 1 && !e.all) return failure(`arm_run edit ${i + 1}: the text to find occurs ${n} times in revision ${cur}'s program ("${show}"). Nothing was run. Include more of the surrounding text so it occurs once, or set all: true to change every one.`);
            text0 = e.all ? text0.split(e.find).join(e.replace) : text0.replace(e.find, () => e.replace);
          }
          if (text0.length > 400_000) return failure('arm_run edits: the program would be longer than 400,000 characters. Nothing was run.');
          code = text0;
        }
        let description = blank(descriptionArg) ? undefined : descriptionArg, ignored = '';
        if (code !== undefined && description !== undefined) {
          const scene = typeof description === 'object' || /^\s*\{/.test(String(description));
          if (scene) return failure('arm_run got both code and description, and runs only one. Nothing was run. Send the call again with code alone (leave description out), or with description alone.');
          description = undefined; ignored = 'note: the description argument is for a JSON scene, not a summary of the call; it was ignored and the code was run. Leave it out next time.';
        }
        if (code === undefined && description === undefined) return failure('arm_run needs the program: put the whole program text in the code argument (export default async function (arm) { ... }). Nothing was run.');
        const s = await session(sid);
        // A description is compiled to an ordinary program: the solver and every gate apply as for code.
        const program = code ?? compileDescription(typeof description === 'string' ? JSON.parse(description) : description);
        const r = await s.run(program, { seed: seed ?? 1 });
        // The description is kept with the revision it made: a later change starts from it.
        if (description !== undefined) writeFileSync(path.join(s.revisionDir(r.revision), 'description.json'), typeof description === 'string' ? description : JSON.stringify(description));
        const content: Content[] = [{ type: 'text', text: ignored ? `${r.digest}\n${ignored}` : r.digest }];
        if (thumb && r.facts) { const b = await (await s.ensurePage()).call('report', 576); content.push({ type: 'text', text: b.caption }, png(b.png)); }
        return { content };
      }),

    tool('arm_check', 'Check gates',
      'Every gate for the current revision, with full messages. Completion is blocked while any gate fails.',
      z.object({ session: sessionArg }),
      async ({ session: sid }) => {
        const s = await session(sid);
        const rev = s.standing(); if (!rev) return failure('no revision yet; call arm_run first');
        const r = s.record(rev);
        const failing = r.gates.filter(g => !g.ok).length;
        // Objects no camera sees are not a gate failure, but a model that reads only this tool should see them.
        const unseen = r.digest.split('\n').find(l => l.startsWith(' out of every camera\'s view:')), critic = criticLine(s);
        return text(`revision ${rev}: ${failing ? `${failing} gate(s) fail; completion is blocked` : 'all gates pass'}\n${gateReport(r.gates)}${unseen ? `\nnot a gate:${unseen}` : ''}${critic ? `\nnot a gate: ${critic}` : ''}`);
      }),

    tool('arm_sense', 'Probe the scene',
      'Measured answers about the current revision, in a batch: objects (full table), distance, clearance along an axis, support, visibility from a camera, ray, and sweep (metric values across a declared parameter\'s values; the parameter is restored). Metres; directions are axis words.',
      z.object({ session: sessionArg, queries: z.array(probe).min(1).max(32) }),
      async ({ session: sid, queries }) => {
        const s = await session(sid);
        const answers = await (await s.ensurePage()).call('sense', queries);
        return text(JSON.stringify(answers, null, 1).slice(0, 60_000));
      }),

    tool('arm_solve', 'Solver report',
      'What solve() did in the current revision: layout (relations), params (each term before and after), camera (each shot), light (the rig and its measured key-to-fill ratio), exposure, or all. Solving runs in the program; to search longer, call solve({ budget }) and run again.',
      z.object({ session: sessionArg, what: z.enum(['layout', 'params', 'camera', 'light', 'exposure', 'all']).optional() }),
      async ({ session: sid, what }) => {
        const s = await session(sid);
        const rev = s.standing(); if (!rev) return failure('no revision yet; call arm_run first');
        const lines = s.record(rev).solve;
        const heads: Record<string, string> = { layout: 'SOLVE layout', params: 'SOLVE params', camera: 'SOLVE shot', light: 'SOLVE light', exposure: 'SOLVE exposure' };
        const pick: string[] = []; let on = false;
        for (const l of lines) { if (l.startsWith('SOLVE ')) on = !what || what === 'all' || l.startsWith(heads[what]); if (on) pick.push(l); }
        return text(pick.length ? `revision ${rev}\n${pick.join('\n')}` : `revision ${rev}: nothing ${what && what !== 'all' ? `of kind ${what} ` : ''}was solved; declare it and call await solve()`);
      }),

    tool('arm_look', 'Look at the scene',
      'Pictures of the scene and a caption. shot: one camera\'s picture, large, as the user will see it (camera: its name; the first by default). closer: one object or part, large, from two sides, as rendered and in clay (target: its id): use it on a head, a hand, a wheel, whatever carries the likeness. overview: the camera plus three orbit views. form: clay renders from six views. marks: views unmarked and with numbered marks (numbers are listed in the caption). ortho: top, front and side with a scale bar. wire: every triangle edge over clay, to judge topology. reference: the user\'s reference picture and the scene from the first camera at the same shape, both with a ruler of tenths along the edges, then the reference\'s lines in red over the scene; with a match score and where the two differ.',
      z.object({ session: sessionArg, sheet: z.enum(['shot', 'closer', ...VIEWS, 'reference']), camera: z.string().max(60).optional(), target: z.string().max(60).optional(), size: z.number().int().min(128).max(1024).optional() }),
      async ({ session: sid, sheet, camera, target, size }) => {
        const s = await session(sid);
        if (sheet === 'reference') {
          if (!s.references().length) return failure('there is no reference picture for this scene; the user attaches one with their message');
          if (!s.revisions().length) return failure('nothing has been built yet; call arm_run first');
          const c = await s.compareReference(await s.ensurePage());
          return { content: [{ type: 'text', text: `${c!.lines.join('\n')}\nThree pictures follow: first the reference, then the scene from camera ${c!.camera} at the reference's shape, both with a ruler of tenths, then the reference's lines in red over the scene. Name the three largest differences in outline, proportion, colour and how full it is, and fix those.` }, ...c!.ruled.map(png)] };
        }
        if (sheet === 'closer') {
          if (!target) return failure('closer needs target: the id of the object or part to look at, such as "horse-head"');
          const r = await (await s.ensurePage()).call('closer', target.trim().toLowerCase().replace(/\s+/g, '-'), Math.min(512, size ?? 448));
          return { content: [{ type: 'text', text: r.caption }, png(r.png)] };
        }
        if (sheet === 'shot') { const r = await (await s.ensurePage()).call('shotView', camera, size ?? 768); return { content: [{ type: 'text', text: r.caption }, png(r.png)] }; }
        const r = await (await s.ensurePage()).call('look', sheet, Math.min(512, size ?? 384));
        return { content: [{ type: 'text', text: r.caption }, png(r.png)] };
      }),

    tool('arm_judge', 'Critic',
      'Judgement of what cannot be measured (form, style, whether a thing reads as what it is). First, before building: questions, a list of yes-or-no acceptance questions with the answer a correct result gives ({ id, text, expect, view, about? }; mix yes and no). Then, on a revision: kind examine (the questions, answered from views and measured facts), referee (the current revision against an earlier one, asked in both orders) or describe (what a viewer recognises without the brief). mode packet returns a packet to hand to a fresh sub-agent, then call again with answers; run asks the critic model the owner configured; self lets you answer yourself (the weakest). Advisory: gates and claims decide completion. At most three examine rounds a stage. arm_docs topic critic.',
      z.object({
        session: sessionArg, questions: z.array(z.object({ id: z.string(), text: z.string(), expect: z.enum(['yes', 'no']), view: z.enum(VIEWS).optional(), about: z.string().optional() })).optional(),
        entities: z.array(z.object({ id: z.string(), names: z.array(z.string()) })).optional(), brief: z.string().max(2000).optional(),
        kind: z.enum(['examine', 'referee', 'describe']).optional(), mode: z.enum(['packet', 'run', 'self']).optional(), against: z.number().int().positive().optional(),
        answers: z.array(z.object({ id: z.string(), answer: z.string(), evidence: z.string().optional() })).optional(), description: z.string().max(4000).optional(),
      }),
      async ({ session: sid, questions: qs, entities, brief, kind, mode, against, answers, description }) => {
        const s = await session(sid);
        if (qs) {
          const a = setQuestions(s, { questions: qs, entities, brief });
          return text(`${a.questions.length} acceptance question${a.questions.length > 1 ? 's' : ''} set${a.changedAfterBuilding ? ' (after building began: the reports will say so)' : ''}; their expected answers stay with the harness.\n${a.questions.map(q => ` [${q.id}] ${q.text} (view ${q.view}${q.about ? `, about ${q.about}` : ''})`).join('\n')}${a.entities.length ? `\n a describer should recognise: ${a.entities.map(e => e.id).join(', ')}` : ''}\nBuild, then call arm_judge { kind: "examine", mode }.`);
        }
        if (!kind) { const a = acceptance(s); return text(a ? `${a.questions.length} acceptance questions are set. ${criticLine(s) ?? ''}\nCall arm_judge with kind: examine, referee or describe.` : 'No acceptance questions yet. Call arm_judge with questions before building.'); }
        if (answers || description !== undefined) return text(submit(s, kind as Kind, { answers, description }));
        const m = (mode ?? 'packet') as Mode;
        if (m === 'run') {
          const critic = host.critic();
          if (!critic) return failure('no critic model is configured (the owner sets ARMATURE_CRITIC). Use mode "packet" and hand the packet to a fresh sub-agent, or mode "self".');
          return text(await runCritic(s, kind as Kind, critic, { against }));
        }
        const p = await packet(s, kind as Kind, m, { against });
        return { content: [{ type: 'text', text: p.text }, ...p.images.flatMap(i => [{ type: 'text' as const, text: `image "${i.name}": ${i.caption}` }, png(i.png)])] };
      }),
  ];
}

/** Call a tool by name with unvalidated arguments (the HTTP facade and the driver). */
export async function callTool(tools: Tool[], name: string, args: unknown): Promise<ToolResult> {
  const t = tools.find(x => x.name === name);
  if (!t) return failure(`unknown tool "${String(name).slice(0, 60)}"; tools: ${tools.map(x => x.name).join(', ')}`);
  const parsed = t.schema.safeParse(args ?? {});
  if (!parsed.success) return failure(`${name}: ${parsed.error.issues.slice(0, 5).map(i => `${i.path.join('.') || 'arguments'}: ${i.message}`).join('; ')}`);
  return t.run(parsed.data as Record<string, unknown>);
}

/** Tool definitions in the shapes hosted APIs take: anthropic, openai or gemini. */
export function toolSchemas(tools: Tool[], shape: 'anthropic' | 'openai' | 'gemini' | 'json'): unknown {
  const schema = (t: Tool) => { const s = z.toJSONSchema(t.schema, { unrepresentable: 'any' }) as Record<string, unknown>; delete s.$schema; return s; };
  if (shape === 'anthropic') return tools.map(t => ({ name: t.name, description: t.description, input_schema: schema(t) }));
  if (shape === 'openai') return tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: schema(t) } }));
  if (shape === 'gemini') return [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: schema(t) })) }];
  return tools.map(t => ({ name: t.name, title: t.title, description: t.description, schema: schema(t) }));
}
