// The pilot's matrix (docs/evaluation.md): which brief runs on which model under which
// condition, running the cells, judging every final output with the oracle, and projecting cost
// from the cells already run. A cell that has a run.json is never run again, so a stopped pilot
// picks up where it left off.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Budget } from '../host/driver.ts';
import { isLocal, makeClient, modelLabel, parseModel, type ModelClient } from '../host/models.ts';
import type { Host } from '../host/tools.ts';
import { judge, parseHidden, type HiddenClaim, type Verdict } from './oracle.ts';
import { runOne, type Condition, type EvalBrief, type RunRecord, type UserSheet } from './run.ts';
import type { Entry, Roles } from './votes.ts';

export type Role = 'top' | 'mid' | 'local' | 'text';
/** Prices are dollars per million tokens. Without the two cache prices, cached tokens are priced as plain input. */
export interface ModelEntry { role: Role; model: string; keyEnv?: string; sees: boolean; contextTokens?: number; priceIn?: number; priceOut?: number; priceCacheRead?: number; priceCacheWrite?: number }
/** What a run cost in dollars, or null if the model has no price in the config. */
export function costOf(u: { input: number; output: number; cacheRead?: number; cacheWrite?: number }, m: Pick<ModelEntry, 'priceIn' | 'priceOut' | 'priceCacheRead' | 'priceCacheWrite'> | undefined): number | null {
  if (!m || m.priceIn === undefined || m.priceOut === undefined) return null;
  const read = u.cacheRead ?? 0, write = u.cacheWrite ?? 0;
  return ((u.input - read - write) * m.priceIn + read * (m.priceCacheRead ?? m.priceIn) + write * (m.priceCacheWrite ?? m.priceIn) + u.output * m.priceOut) / 1e6;
}
/** The owner's file: which models play which role, the critic, the caps, and where the hidden sheet is. */
export interface EvalConfig { models: ModelEntry[]; critic?: string; criticKeyEnv?: string; caps?: Partial<Budget>; hidden?: string;
  /** What the control page ticks when it opens: brief ids, roles and conditions (each optional). */
  select?: { briefs?: string[]; roles?: string[]; conditions?: string[] };
  /** Printed at the top of the report: what this run is, if it is not the pilot itself (a dry run, a cost measurement). */
  note?: string }
/** The hidden sheet, kept outside the repository: per brief, the hidden claims, the hidden facts
 * and what the stand-in user knows. */
export interface HiddenSheet { [brief: string]: { claims?: unknown[]; facts?: { slot: string; value: number; unit?: string; tolerance?: number }[]; user?: UserSheet; seconds?: number } }
export interface Cell { brief: EvalBrief; model: ModelEntry; condition: Condition; pre: boolean }
export const cellDir = (root: string, c: { brief: { id: string } | string; model: { model: string } | string; condition: string; pre: boolean }) =>
  path.join(root, 'runs', typeof c.brief === 'string' ? c.brief : c.brief.id, (typeof c.model === 'string' ? c.model : c.model.model).replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60), `${c.condition}${c.pre ? '-pre' : ''}`);

/** The pilot: B, D, E and F for the top, mid and local models on every brief; A for the same
 * three; C for the mid-tier only (to tell the SDK from the sense); E for the text-only model; and
 * the real-subject briefs at E with and without pre-production. */
export function plan(briefs: EvalBrief[], real: EvalBrief[], models: ModelEntry[]): Cell[] {
  const cells: Cell[] = [], by = (role: Role) => models.filter(m => m.role === role);
  for (const brief of briefs) {
    for (const model of [...by('top'), ...by('mid'), ...by('local')]) for (const condition of ['A', 'B', 'D', 'E', 'F'] as Condition[]) cells.push({ brief, model, condition, pre: false });
    for (const model of by('mid')) cells.push({ brief, model, condition: 'C', pre: false });
    for (const model of by('text')) cells.push({ brief, model, condition: 'E', pre: false });
  }
  for (const brief of real) for (const model of [...by('top'), ...by('mid'), ...by('local')]) for (const pre of [false, true]) cells.push({ brief, model, condition: 'E', pre });
  return cells;
}

export interface MatrixOptions {
  host: Host; root: string; cells: Cell[]; config: EvalConfig; hidden?: HiddenSheet; allowHosted?: boolean;
  /** For tests: a client for each model, instead of one made from its name. */
  clientFor?: (m: ModelEntry) => ModelClient;
  onCell?: (line: string) => void; limit?: number;
  /** Called as a cell starts (the control page shows which one is running). */
  onStart?: (cell: Cell, dir: string) => void;
  /** Asked before each cell: true ends the pass after the cell that is running. */
  shouldStop?: () => boolean;
}

/** Run every cell that has not run, then judge every output that has not been judged. */
export async function runMatrix(o: MatrixOptions): Promise<{ ran: number; judged: number; skipped: number }> {
  const budget: Budget = { maxTurns: o.config.caps?.maxTurns ?? 40, maxMinutes: o.config.caps?.maxMinutes ?? 30, maxTokens: o.config.caps?.maxTokens ?? 1_500_000 };
  const clients = new Map<string, ModelClient>();
  const clientOf = (m: ModelEntry) => { let c = clients.get(m.model); if (!c) { c = o.clientFor ? o.clientFor(m) : makeClient(parseModel(m.model, m.keyEnv), { allowHosted: o.allowHosted }); clients.set(m.model, c); } return c; };
  // The critic is the host's (createHost({ critic })): the same model arm_judge calls in condition F.
  const critic = o.host.critic();
  const harness = await o.host.harness();
  let ran = 0, judged = 0, skipped = 0;
  for (const cell of o.cells) {
    const dir = cellDir(o.root, cell), label = `${cell.brief.id} · ${cell.model.model} · ${cell.condition}${cell.pre ? ' +pre' : ''}`;
    let record: RunRecord;
    if (o.shouldStop?.()) break;
    const earlier = existsSync(path.join(dir, 'run.json')) ? JSON.parse(readFileSync(path.join(dir, 'run.json'), 'utf8')) as RunRecord : null;
    // A run that failed before the model answered once (no sign-in, a rate limit, no network) cost
    // nothing and measured nothing: it is run again, not kept as a result.
    if (earlier && !(earlier.stop === 'error' && earlier.usage.turns === 0)) { record = earlier; skipped++; }
    else {
      if (o.limit !== undefined && ran >= o.limit) continue;
      // The driver gives a model that reads no images neither views nor the critic's tool, so its F
      // would be its E under another name: it is skipped, not run and miscounted.
      if (cell.condition === 'F' && !cell.model.sees) { o.onCell?.(`${label}: skipped (condition F needs a model that reads images)`); continue; }
      const sheet = o.hidden?.[cell.brief.id];
      o.onStart?.(cell, dir);
      record = await runOne({ host: o.host, client: clientOf(cell.model), brief: cell.brief, condition: cell.condition, out: dir, budget, sees: cell.model.sees, critic, contextTokens: cell.model.contextTokens, pre: cell.pre ? sheet?.user ?? {} : undefined, label: modelLabel(parseModel(cell.model.model)) });
      ran++;
      o.onCell?.(`${label}: ${record.ended} (${record.stop}) · ${record.usage.turns} turns · ${record.usage.input + record.usage.output} tokens · ${record.usage.minutes.toFixed(1)} min`);
    }
    if (record.output && !existsSync(path.join(dir, 'verdict.json'))) {
      const sheet = o.hidden?.[cell.brief.id];
      let claims: HiddenClaim[] = []; try { claims = sheet?.claims ? parseHidden(sheet.claims) : []; } catch (e) { o.onCell?.(`${label}: ${String((e as Error).message)}`); }
      let verdict: Verdict;
      try { verdict = await judge(harness, record.output, { seed: cell.brief.seed, hidden: claims, out: path.join(dir, 'views'), seconds: sheet?.seconds, frames: cell.brief.kind === 'animation' }); }
      catch (e) { verdict = { kind: record.output.kind, runs: false, error: `the oracle failed: ${String((e as Error).message ?? e).slice(0, 200)}`, objects: 0, gates: {}, failing: ['runs'], messages: {}, physical: { interpenetration: false, floating: false, disconnected: false, offscreen: false, any: false }, zfighting: false, views: [], notes: [] }; }
      writeFileSync(path.join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2)); judged++;
    }
  }
  return { ran, judged, skipped };
}

export interface Row { brief: string; model: string; role: Role | null; condition: Condition; pre: boolean; dir: string; run: RunRecord; verdict: Verdict | null }
/** Every cell found on disk under a run's root. */
export function collect(root: string, models: ModelEntry[] = []): Row[] {
  const rows: Row[] = [], base = path.join(root, 'runs');
  if (!existsSync(base)) return rows;
  for (const brief of readdirSync(base)) for (const model of readdirSync(path.join(base, brief))) for (const cond of readdirSync(path.join(base, brief, model))) {
    const dir = path.join(base, brief, model, cond), file = path.join(dir, 'run.json'); if (!existsSync(file)) continue;
    const run = JSON.parse(readFileSync(file, 'utf8')) as RunRecord, v = path.join(dir, 'verdict.json');
    rows.push({ brief: run.brief, model: run.model, role: models.find(m => modelLabel(parseModel(m.model)) === run.model)?.role ?? null, condition: run.condition, pre: run.pre, dir, run, verdict: existsSync(v) ? JSON.parse(readFileSync(v, 'utf8')) as Verdict : null });
  }
  return rows;
}

/** What the rest of the plan would cost, from the cells already run: mean tokens per model and
 * condition times the cells still to run (the plan asks for this before any paid run goes on). */
export function project(cells: Cell[], rows: Row[], models: ModelEntry[]): { lines: string[]; dollars: number | null; measured: number; remaining: number } {
  const lines: string[] = []; let dollars = 0, priced = true, remaining = 0;
  const done = new Set(rows.map(r => `${r.brief}|${r.model}|${r.condition}|${r.pre}`));
  for (const m of models) {
    const label = modelLabel(parseModel(m.model));
    for (const condition of ['A', 'B', 'C', 'D', 'E', 'F'] as Condition[]) {
      const todo = cells.filter(c => c.model.model === m.model && c.condition === condition && !done.has(`${c.brief.id}|${label}|${condition}|${c.pre}`)).length;
      const seen = rows.filter(r => r.model === label && r.condition === condition);
      if (!todo) continue;
      remaining += todo;
      if (!seen.length) { lines.push(`${m.model} ${condition}: ${todo} cells to run, none measured yet`); priced = false; continue; }
      const mean = (f: (r: Row) => number) => seen.reduce((s, r) => s + f(r), 0) / seen.length;
      const tin = mean(r => r.run.usage.input), tout = mean(r => r.run.usage.output), minutes = mean(r => r.run.usage.minutes), cached = mean(r => r.run.usage.cacheRead ?? 0);
      const each = costOf({ input: tin, output: tout, cacheRead: cached, cacheWrite: mean(r => r.run.usage.cacheWrite ?? 0) }, m), cost = each === null ? null : todo * each;
      if (cost === null && !/127\.0\.0\.1|localhost/.test(m.model)) priced = false; else dollars += cost ?? 0;
      lines.push(`${m.model} ${condition}: ${todo} cells to run · measured on ${seen.length}: ${Math.round(tin)} tokens in${cached ? ` (${Math.round(cached)} from the cache)` : ''}, ${Math.round(tout)} out, ${minutes.toFixed(1)} min each${cost !== null ? ` · about $${cost.toFixed(2)}` : /127\.0\.0\.1|localhost/.test(m.model) ? ' · local, time only' : ' · no price given'} · about ${(todo * minutes / 60).toFixed(1)} h`);
    }
  }
  return { lines, dollars: priced ? dollars : null, measured: rows.length, remaining };
}

export function loadBriefs(file: string): { briefs: EvalBrief[]; real: EvalBrief[]; caps: Partial<Budget> } {
  const d = JSON.parse(readFileSync(file, 'utf8')) as { briefs: EvalBrief[]; real: EvalBrief[]; caps?: Partial<Budget> };
  return { briefs: d.briefs, real: d.real, caps: d.caps ?? {} };
}
export const ensureRoot = (root: string) => { mkdirSync(path.join(root, 'runs'), { recursive: true }); return root; };

/** What the pairs are made from: every run, with the pictures the oracle saved. A run that left
 * no output, or whose output did not run, has no picture: paired with one that has, it loses
 * without a vote. A run not yet judged is left out. */
export function entriesFrom(rows: Row[]): Entry[] {
  return rows.filter(r => r.verdict || !r.run.output).map(r => ({ brief: r.brief, model: r.model, condition: r.condition, pre: r.pre, images: (r.verdict?.views ?? []).map(v => path.join(r.dir, 'views', v)).filter(f => existsSync(f)) }));
}
/** Which model plays the top and the mid-tier role, by the labels the runs carry. */
export function rolesOf(models: ModelEntry[]): Roles {
  const label = (role: Role) => { const m = models.find(x => x.role === role); return m ? modelLabel(parseModel(m.model)) : ''; };
  return { top: label('top'), mid: label('mid'), local: label('local') || undefined };
}
/** The owner's files: the configuration (models, critic, caps, where the hidden sheet is) and the
 * hidden sheet itself, which stays outside the repository. */
export function loadConfig(file: string): EvalConfig { return checkConfig(JSON.parse(readFileSync(file, 'utf8')), file); }
/** A config as parsed JSON, checked: a slip is an error that names the entry. */
export function checkConfig(raw: unknown, where = 'config'): EvalConfig {
  const c = raw as EvalConfig;
  if (!c || typeof c !== 'object' || !Array.isArray(c.models) || !c.models.length) throw new Error(`${where}: models must list at least one { role, model, sees }`);
  for (const m of c.models) {
    if (!['top', 'mid', 'local', 'text'].includes(m.role)) throw new Error(`${where}: role "${m.role}" is not top, mid, local or text`);
    parseModel(m.model); if (typeof m.sees !== 'boolean') throw new Error(`${where}: ${m.model} needs sees: true or false (does it read images?)`);
    for (const k of ['priceIn', 'priceOut', 'priceCacheRead', 'priceCacheWrite', 'contextTokens'] as const) if (m[k] !== undefined && !(typeof m[k] === 'number' && m[k]! >= 0)) throw new Error(`${where}: ${m.model} ${k} must be a number`);
  }
  for (const k of ['maxTurns', 'maxMinutes', 'maxTokens'] as const) if (c.caps?.[k] !== undefined && !(typeof c.caps[k] === 'number' && c.caps[k]! > 0)) throw new Error(`${where}: caps.${k} must be a positive number`);
  if (c.critic !== undefined) parseModel(c.critic);
  return c;
}
export function loadHidden(file: string | undefined, repoRoot: string): HiddenSheet | undefined {
  if (!file) return undefined;
  const full = path.resolve(file);
  // Hidden checks the builder could read are not hidden (docs/evaluation.md).
  if (full === repoRoot || full.startsWith(repoRoot + path.sep)) throw new Error(`the hidden sheet ${full} is inside the repository; keep it outside every path a builder can read`);
  return JSON.parse(readFileSync(full, 'utf8')) as HiddenSheet;
}

/** The cells a caller asked for: by brief id, by role and by condition (each list optional). */
export function select(cells: Cell[], want: { briefs?: string[] | null; roles?: string[] | null; conditions?: string[] | null }): Cell[] {
  return cells.filter(c => (!want.briefs || want.briefs.includes(c.brief.id)) && (!want.roles || want.roles.includes(c.model.role)) && (!want.conditions || want.conditions.includes(c.condition)));
}

/** The most a set of cells can cost if every run hits every cap, or null if a hosted model has no
 * price. Tokens are capped in sum, and output costs more than input, so the dearest split is as
 * much output as the turns allow and input for the rest. A typical run uses a small part of this. */
export function ceiling(cells: Cell[], caps: Partial<Budget> | undefined, replyTokens = 16_000): number | null {
  const maxTurns = caps?.maxTurns ?? 40, maxTokens = caps?.maxTokens ?? 1_500_000;
  let total = 0;
  for (const c of cells) {
    if (isLocalModel(c.model.model)) continue;
    if (c.model.priceIn === undefined || c.model.priceOut === undefined) return null;
    const dear = Math.max(c.model.priceIn, c.model.priceOut), cheap = Math.min(c.model.priceIn, c.model.priceOut);
    const turns = c.condition === 'A' ? 1 : maxTurns, out = Math.min(maxTokens, turns * replyTokens), rest = c.condition === 'A' ? 4_000 : maxTokens - out;
    total += (out * dear + rest * cheap) / 1e6;
  }
  return total;
}
export const isLocalModel = (model: string): boolean => isLocal(parseModel(model));

