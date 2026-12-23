// The ablation ladder (docs/evaluation.md): one brief, one model, one condition. Each
// condition adds a layer to what the model is given:
//   A  the brief only; it writes one HTML file in one reply
//   B  a generic loop: run the page, read its console errors, take a screenshot
//   C  B plus the SDK, look presets and the docs (programs, not pages; still errors and a screenshot only)
//   D  C plus the sense and checks: digest, probes, views, gates and claims
//   E  D plus the hands: the relations solver, solved cameras and exposure, parameters
//   F  E plus the critic
// Pre-production (brief, questions, research) is a switch on top of E for the real-subject briefs.
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { agentLoop, count, drive, HANDS_TOPICS, NO_HANDS, NO_HANDS_SDK, noUsage, type Budget, type Stop, type Tier, type Usage } from '../host/driver.ts';
import { modelLabel, type ModelClient, type ToolDef } from '../host/models.ts';
import { PROGRAM_GUIDE, type Host } from '../host/tools.ts';
import { DOCS, searchDocs } from '../shared/docs.ts';
import { firstHtml, openHtml, PAGE_RULES, type PageRun } from './generic.ts';

export type Condition = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const CONDITIONS: Condition[] = ['A', 'B', 'C', 'D', 'E', 'F'];
export interface EvalBrief { id: string; kind: string; seed: number; text: string }
/** What a stand-in for the user knows for one real-subject brief (kept outside the repository). */
export interface UserSheet { answers?: Record<string, string>; subjects?: unknown[]; sources?: string[] }
export interface RunSpec {
  host: Host; client: ModelClient; brief: EvalBrief; condition: Condition; out: string; budget: Budget;
  /** Whether the model reads images (from its doctor profile); a model that does not gets no screenshot tool. */
  sees: boolean; critic?: ModelClient | null; contextTokens?: number;
  /** Pre-production on top of E: the scripted user's answers and the sources the owner chose. */
  pre?: UserSheet;
  /** The name the run is recorded under (the configured model's); the client's own by default. */
  label?: string;
}
export interface RunRecord {
  brief: string; model: string; condition: Condition; pre: boolean; stop: Stop; error?: string;
  output: { kind: 'page' | 'program'; file: string } | null;
  /** What the run's own loop believed at the end (the oracle decides the measures). */
  ended: 'passing' | 'failing' | 'nothing'; firstPassingTurn: number | null; usage: Usage;
}
/** Topics condition C may not read: the solver's, and those of layers it does not have. */
const C_HIDDEN = new Set([...HANDS_TOPICS, 'gates', 'claims', 'brief', 'research', 'critic', 'export', 'description']);

export async function runOne(spec: RunSpec): Promise<RunRecord> {
  const { host, client, brief, condition, out, budget } = spec;
  mkdirSync(out, { recursive: true });
  const log = (event: Record<string, unknown>) => appendFileSync(path.join(out, 'transcript.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n');
  writeFileSync(path.join(out, 'transcript.jsonl'), '');
  const base = { brief: brief.id, model: spec.label ?? modelLabel(client.spec), condition, pre: !!spec.pre };
  const finish = (r: Omit<RunRecord, 'brief' | 'model' | 'condition' | 'pre'>): RunRecord => { const rec = { ...base, ...r }; writeFileSync(path.join(out, 'run.json'), JSON.stringify(rec, null, 2)); return rec; };
  const save = (name: string, body: string) => { const file = path.join(out, name); writeFileSync(file, body); return file; };
  const harness = await host.harness();

  if (condition === 'A') {
    const started = Date.now(), usage = noUsage();
    try {
      const turn = await client.chat({ system: `${PAGE_RULES}\nReply with the HTML file and nothing else.`, messages: [{ role: 'user', parts: [{ type: 'text', text: `Brief: ${brief.text}` }] }], maxTokens: 16000 });
      count(usage, turn); usage.minutes = (Date.now() - started) / 60000;
      log({ event: 'turn', n: 1, text: turn.text.slice(0, 40000), stop: turn.stop, usage: turn.usage });
      const html = firstHtml(turn.text);
      return finish({ stop: turn.stop === 'refusal' ? 'refused' : 'complete', output: html ? { kind: 'page', file: save('page.html', html) } : null, ended: html ? 'passing' : 'nothing', firstPassingTurn: html ? 1 : null, usage });
    } catch (e) { usage.minutes = (Date.now() - started) / 60000; return finish({ stop: 'error', error: String((e as Error).message ?? e), output: null, ended: 'nothing', firstPassingTurn: null, usage }); }
  }

  if (condition === 'B' || condition === 'C') {
    // A generic loop: the model learns only whether it ran, and what a screenshot shows.
    const session = condition === 'C' ? harness.session() : null;
    // Held in one object: the tool callbacks below assign these, which TypeScript cannot follow through plain locals.
    const st: { last: { source: string; ok: boolean } | null; good: string | null; open: PageRun | null; turn: number; firstPassingTurn: number | null } = { last: null, good: null, open: null, turn: 0, firstPassingTurn: null };
    const closeOpen = async () => { if (st.open?.page) await harness.discard(st.open.page); st.open = null; };
    const shot: ToolDef = { name: 'screenshot', description: 'A picture of what the last run drew.', schema: { type: 'object', properties: {}, additionalProperties: false } };
    const tools: ToolDef[] = condition === 'B'
      ? [{ name: 'run_page', description: 'Run the HTML page in a browser. Returns its console errors, or that it ran.', schema: { type: 'object', properties: { html: { type: 'string' } }, required: ['html'], additionalProperties: false } }, ...(spec.sees ? [shot] : [])]
      : [{ name: 'run', description: 'Run the program. Returns its errors, or that it ran.', schema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'], additionalProperties: false } }, ...(spec.sees ? [shot] : []),
        { name: 'docs', description: `The SDK reference by topic (${Object.keys(DOCS).filter(t => !C_HIDDEN.has(t)).join(', ')}), or words to search for.`, schema: { type: 'object', properties: { topic: { type: 'string' }, query: { type: 'string' } }, additionalProperties: false } }];
    const system = condition === 'B'
      ? `You build three.js scenes. ${PAGE_RULES}\nUse run_page to run your page and read its errors${spec.sees ? ', and screenshot to see it' : ''}. When it runs and shows what the brief asks, reply with one short paragraph and call no tool.`
      : `You build three.js scenes as programs for a harness that runs them.\n${PROGRAM_GUIDE.split('\n').filter(l => !/claim\.|arm_brief|arm_judge|Pick a shot|Every arm_run|Prefer the SDK for layout/.test(l)).join('\n')}\n${NO_HANDS_SDK.replace('arm_docs topic sdk', 'docs topic sdk')}\n${NO_HANDS}\nUse run to run your program and read its errors${spec.sees ? ', and screenshot to see it' : ''}. When it runs and shows what the brief asks, reply with one short paragraph and call no tool.`;
    const r = await agentLoop({
      client, system, user: [{ type: 'text', text: `Brief: ${brief.text}` }], tools, budget, log, contextTokens: spec.contextTokens,
      async execute(call) {
        st.turn++;
        if (call.name === 'run_page' && condition === 'B') {
          const html = String(call.args?.html ?? ''); await closeOpen();
          const open = (st.open = await openHtml(harness, html, brief.seed));
          const errors = [...(open.load.ok ? [] : [open.load.error ?? 'the page failed']), ...open.errors.map(e => e.split('\n')[0].slice(0, 300)), ...open.blocked.slice(0, 3).map(u => `blocked (no network): ${u.slice(0, 120)}`)];
          const ok = open.load.ok && !open.errors.length; st.last = { source: html, ok };
          if (ok) { st.good = html; st.firstPassingTurn ??= st.turn; }
          return { parts: [{ type: 'text', text: ok ? `The page ran with no errors and drew ${open.load.objects} object${open.load.objects === 1 ? '' : 's'}.` : `Errors:\n${[...new Set(errors)].slice(0, 6).join('\n')}` }], isError: !ok };
        }
        if (call.name === 'run' && session) {
          const code = String(call.args?.code ?? ''), res = await session.run(code, { seed: brief.seed, hands: false });
          // Only what a console would show: the runs and hygiene gates. No digest, no other gate.
          const faults = res.gates.filter(g => (g.gate === 'runs' || g.gate === 'hygiene') && !g.ok).map(g => (g.message ?? g.gate).slice(0, 400));
          const ok = !faults.length && !!res.facts; st.last = { source: code, ok };
          if (ok) { st.good = code; st.firstPassingTurn ??= st.turn; }
          return { parts: [{ type: 'text', text: ok ? `The program ran with no errors and built ${res.facts!.objects.length} object${res.facts!.objects.length === 1 ? '' : 's'}.` : `Errors:\n${faults.join('\n') || 'the program did not finish running'}` }], isError: !ok };
        }
        if (call.name === 'screenshot' && spec.sees) {
          const page = condition === 'B' ? (st.open?.load.ok ? st.open.page : null) : session!.current?.page ?? null;
          if (!page) return { parts: [{ type: 'text', text: 'Nothing has run without errors yet, so there is nothing to show.' }], isError: true };
          const b = await page.call('beauty', undefined, 384, true);
          return { parts: [{ type: 'text', text: 'The scene from its first camera.' }, { type: 'image', png: b.png!.replace(/^data:image\/png;base64,/, '') }] };
        }
        if (call.name === 'docs' && condition === 'C') {
          const topic = String(call.args?.topic ?? ''), query = String(call.args?.query ?? '');
          if (query) { const hits = searchDocs(query, 8).filter(h => !C_HIDDEN.has(h.topic)).slice(0, 3); return { parts: [{ type: 'text', text: hits.length ? hits.map(h => `[${h.topic}]\n${h.text}`).join('\n\n') : 'nothing matched' }] }; }
          if (C_HIDDEN.has(topic) || !DOCS[topic]) return { parts: [{ type: 'text', text: `no such topic in this run; ${NO_HANDS}` }], isError: true };
          return { parts: [{ type: 'text', text: topic === 'sdk' ? `${DOCS.sdk}\n${NO_HANDS}` : DOCS[topic] }] };
        }
        return { parts: [{ type: 'text', text: `unknown tool "${call.name.slice(0, 40)}"; tools: ${tools.map(t => t.name).join(', ')}` }], isError: true };
      },
      async onIdle() { return st.last?.ok ? null : st.last ? 'The last run still had errors. Fix them and run again.' : `Nothing has run yet. Call ${condition === 'B' ? 'run_page with the HTML' : 'run with the program'}.`; },
    });
    await closeOpen(); if (session) await session.close();
    const source = st.good ?? st.last?.source ?? null, name = condition === 'B' ? 'page.html' : 'program.js';
    return finish({ stop: r.stop, error: r.error, output: source ? { kind: condition === 'B' ? 'page' : 'program', file: save(name, source) } : null, ended: st.good ? 'passing' : source ? 'failing' : 'nothing', firstPassingTurn: st.firstPassingTurn, usage: r.usage });
  }

  // D, E and F run on the harness's own driver; D takes the hands away, F adds the critic.
  const tier: Tier = !spec.sees ? 'T1' : condition === 'F' ? (spec.critic ? 'T3' : 'T2') : 'T2';
  const pre = condition === 'E' ? spec.pre : undefined;
  const without = [...(condition === 'F' ? [] : ['arm_judge']), ...(pre ? [] : ['arm_brief'])];
  const d = await drive({
    // The conditions are those of the evaluation's plan: no reference pushed with the instructions, no lookup on a
    // failing check, no stop for lack of progress. The model has the docs tool, as before.
    coach: false,
    host, client, tier, seed: brief.seed, budget, artifacts: out, contextTokens: spec.contextTokens, without, hands: condition !== 'D',
    brief: pre?.sources?.length ? `${brief.text}\nSources you may use with arm_research (as { url }): ${pre.sources.join(' ')}` : brief.text,
    research: !!pre?.sources?.length, user: pre ? { answers: pre.answers ?? {} } : undefined,
  });
  const s = harness.session(d.session);
  const output = d.revision ? { kind: 'program' as const, file: save('program.js', s.program(d.revision)) } : null;
  return finish({ stop: d.stop, error: d.error, output, ended: d.passes ? 'passing' : d.revision ? 'failing' : 'nothing', firstPassingTurn: d.firstPassingTurn, usage: d.usage });
}
