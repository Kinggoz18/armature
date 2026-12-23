// The evaluation inside the app: choose the models to compare from the app's connections, choose what to run, start it, watch it and
// read what it cost. It drives the same code as `armature eval` and writes the same run folders,
// so a run started here can be continued from the command line and the other way round.
//
// What it must never do: start a paid run without the owner saying it is paid; show a picture of
// an output (the person at this window is the one who votes blind); write the hidden sheet.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { modelLabel, parseModel, type ModelClient } from '../host/models.ts';
import { ROOT } from '../host/server.ts';
import { createHost } from '../host/tools.ts';
import { ceiling, checkConfig, collect, costOf, entriesFrom, isLocalModel, loadBriefs, loadHidden, plan, project, rolesOf, runMatrix, select, type Cell, type EvalConfig, type ModelEntry, type Role, type Row } from '../eval/matrix.ts';
import { factScores, reportText } from '../eval/report.ts';
import { planPairs, readVotes, serveVotes, votable } from '../eval/votes.ts';
import type { Connections } from './connections.ts';

export interface BenchOptions { connections: Connections; configPath: string; artifacts: string; stamp?: () => string }
type Want = { briefs: string[] | null; roles: string[] | null; conditions: string[] | null };
type RunState = { status: 'idle' | 'running' | 'stopping' | 'done' | 'failed'; root: string | null; total: number; lines: string[]; current: { cell: Cell; dir: string; startedAt: number } | null; error: string | null; stop: boolean; selection: Want; work: Promise<void> | null };

const FOLDER = /^[a-z0-9][a-z0-9.-]{0,80}$/i, ROLES: Role[] = ['top', 'mid', 'local', 'text'];
const keyOf = (c: { brief: string; model: string; condition: string; pre: boolean }) => `${c.brief}|${c.model}|${c.condition}|${c.pre}`;

/** The last event of a run's transcript, in a few words: what the model is doing now. */
function lastEvent(dir: string): string {
  const file = path.join(dir, 'transcript.jsonl');
  try {
    const size = statSync(file).size, take = Math.min(size, 16_384), buf = Buffer.alloc(take), fd = openSync(file, 'r');
    try { readSync(fd, buf, 0, take, size - take); } finally { closeSync(fd); }
    const lines = buf.toString('utf8').split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      let e: { event?: string; n?: number; calls?: { name: string }[]; name?: string; isError?: boolean };
      try { e = JSON.parse(lines[i]); } catch { continue; }
      if (e.event === 'turn') return `turn ${e.n}: ${(e.calls ?? []).map(c => String(c.name).slice(0, 24)).join(', ') || 'a reply with no tool call'}`;
      if (e.event === 'tool') return `${String(e.name).slice(0, 24)} ${e.isError ? 'returned an error' : 'returned'}`;
    }
  } catch { /* not written yet */ }
  return 'starting';
}

export function createBench(opts: BenchOptions) {
  const { connections } = opts, artifacts = path.resolve(opts.artifacts);
  const stamp = opts.stamp ?? (() => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14));
  const { briefs, real, caps: defaultCaps } = loadBriefs(path.join(ROOT, 'eval', 'briefs.json'));
  const run: RunState = { status: 'idle', root: null, total: 0, lines: [], current: null, error: null, stop: false, selection: { briefs: null, roles: null, conditions: null }, work: null };
  let votes: { root: string; url: string; close(): Promise<void> } | null = null;
  const active = () => run.status === 'running' || run.status === 'stopping';

  /** The owner's config. A missing file is an empty one; a seat with no model is simply not run. */
  const readConfig = (): { config: EvalConfig | null; error: string | null } => {
    let text = '{"models":[]}'; try { text = readFileSync(opts.configPath, 'utf8'); } catch { /* not made yet */ }
    try {
      const raw = JSON.parse(text) as EvalConfig, config = raw && Array.isArray(raw.models) && !raw.models.length ? { ...raw, models: [] } : checkConfig(raw);
      config.caps = { ...defaultCaps, ...config.caps }; return { config, error: null };
    } catch (e) { return { config: null, error: String((e as Error).message ?? e).slice(0, 300) }; }
  };
  const editConfig = (change: (c: EvalConfig) => EvalConfig): void => {
    if (active()) throw new Error('this cannot change while a run is going');
    const { config, error } = readConfig(); if (!config) throw new Error(`the evaluation's config file has a mistake (${error}); correct or remove ${opts.configPath}`);
    mkdirSync(path.dirname(opts.configPath), { recursive: true }); writeFileSync(opts.configPath, JSON.stringify(change(config), null, 2) + '\n');
  };
  const cellsFor = (config: EvalConfig, want: Want) => select(plan(briefs, real, config.models), want);
  const hostedOf = (cells: Cell[]) => [...new Set(cells.map(c => c.model.model))].filter(m => !isLocalModel(m));
  const folderOf = (name: unknown): string | null => (typeof name === 'string' && FOLDER.test(name) && existsSync(path.join(artifacts, name, 'runs')) ? path.join(artifacts, name) : null);
  const nameOf = (spec: string) => { try { return modelLabel(parseModel(spec)); } catch { return spec; } };

  return {
    busy: active,
    /** Put a connected model in a seat (the reference, the mid-tier, the local one that sees, the local text-only one), or empty the seat. */
    setSeat(role: string, spec: string | null): void {
      if (!ROLES.includes(role as Role)) throw new Error('no such seat');
      const info = spec ? connections.info(spec) : null; if (spec && !info) throw new Error('that model is not connected: open Models');
      editConfig(c => {
        const models = c.models.filter(m => m.role !== role);
        if (spec && info) models.push({ role: role as Role, model: spec, sees: role !== 'text', ...(info.local ? { contextTokens: 12_000 } : {}), ...(info.price ? { priceIn: info.price.in, priceOut: info.price.out, ...(info.price.cacheRead !== undefined ? { priceCacheRead: info.price.cacheRead } : {}), ...(info.price.cacheWrite !== undefined ? { priceCacheWrite: info.price.cacheWrite } : {}) } : {}) });
        return { ...c, models: models.sort((x, y) => ROLES.indexOf(x.role) - ROLES.indexOf(y.role)) };
      });
    },
    /** The limits of one run, the critic, and where the hidden sheet is (its path only: the app never writes it). */
    setOptions(o: { caps?: unknown; critic?: unknown; hidden?: unknown }): void {
      editConfig(c => {
        const next: EvalConfig = { ...c };
        if (o.caps && typeof o.caps === 'object') { const b = o.caps as Record<string, unknown>, num = (v: unknown, lo: number, hi: number, d: number | undefined) => (typeof v === 'number' && v >= lo && v <= hi ? Math.round(v) : d); next.caps = { maxTurns: num(b.maxTurns, 1, 200, c.caps?.maxTurns), maxMinutes: num(b.maxMinutes, 1, 240, c.caps?.maxMinutes), maxTokens: num(b.maxTokens, 10_000, 50_000_000, c.caps?.maxTokens) }; }
        if (typeof o.critic === 'string') { if (o.critic && !connections.info(o.critic)) throw new Error('that model is not connected: open Models'); if (o.critic) next.critic = o.critic; else delete next.critic; }
        if (typeof o.hidden === 'string') {
          const h = o.hidden.trim();
          if (!h) delete next.hidden;
          else { const full = path.resolve(h); if (!path.isAbsolute(h)) throw new Error('give the whole path of the hidden sheet'); if (full === ROOT || full.startsWith(ROOT + path.sep)) throw new Error('the hidden sheet must be kept outside the repository'); if (!existsSync(full)) throw new Error('there is no file at that path'); next.hidden = full; }
        }
        return next;
      });
    },
    state(want: Want, rootName: unknown) {
      // While a run is going the window shows that run; otherwise the folder it asked for (none: a new run, nothing to show yet).
      const { config, error } = readConfig(), root = active() ? run.root : folderOf(rootName);
      const chosen = active() ? run.selection : want, cells = config ? cellsFor(config, chosen) : [];
      const rows = root && config ? collect(root, config.models) : [], byKey = new Map(rows.map(r => [keyOf(r), r]));
      const price = (r: Row) => costOf(r.run.usage, config?.models.find(m => nameOf(m.model) === r.model));
      const now = run.current ? keyOf({ brief: run.current.cell.brief.id, model: nameOf(run.current.cell.model.model), condition: run.current.cell.condition, pre: run.current.cell.pre }) : null;
      const grid = cells.map(c => {
        const k = keyOf({ brief: c.brief.id, model: nameOf(c.model.model), condition: c.condition, pre: c.pre }), r = byKey.get(k);
        const base = { brief: c.brief.id, role: c.model.role, model: nameOf(c.model.model), condition: c.condition, pre: c.pre };
        if (k === now) return { ...base, state: 'running', elapsed: Math.round((Date.now() - run.current!.startedAt) / 1000), last: lastEvent(run.current!.dir) };
        if (!r || (r.run.stop === 'error' && r.run.usage.turns === 0)) return { ...base, state: active() ? 'queued' : r ? 'error' : 'idle', detail: r?.run.error?.slice(0, 160) };
        const v = r.verdict, st = r.run.stop === 'error' ? 'error' : !r.run.output ? 'nothing' : !v ? 'unjudged' : !v.runs ? 'broken' : v.failing.length ? 'failing' : 'passing';
        return { ...base, state: st, fails: v?.failing.slice(0, 3) ?? [], stop: r.run.stop, detail: (r.run.error ?? v?.error ?? '').slice(0, 160), turns: r.run.usage.turns, tokens: r.run.usage.input + r.run.usage.output, cached: r.run.usage.cacheRead ?? 0, minutes: r.run.usage.minutes, dollars: price(r) };
      });
      const hosted = hostedOf(cells), spent = rows.reduce((s, r) => s + (price(r) ?? 0), 0);
      const proj = config && rows.length ? project(plan(briefs, real, config.models), rows, config.models) : null;
      const pairs = root && config ? planPairs(entriesFrom(rows), rolesOf(config.models), 1) : [];
      return {
        config: { path: opts.configPath, error, note: config?.note ?? null, caps: config?.caps ?? null, critic: config?.critic ?? null, hidden: config?.hidden ?? null, select: config?.select ?? null,
          seats: ROLES.map(role => { const m = config?.models.find(x => x.role === role); return { role, model: m?.model ?? null, name: m ? nameOf(m.model) : null, hosted: m ? !isLocalModel(m.model) : false, connected: m ? !!connections.info(m.model) : false, priced: m ? m.priceIn !== undefined && m.priceOut !== undefined : false }; }) },
        briefs: [...briefs.map(b => ({ id: b.id, kind: b.kind, real: false })), ...real.map(b => ({ id: b.id, kind: b.kind, real: true }))],
        plan: { total: cells.length, hosted: hosted.map(nameOf), ceiling: config ? ceiling(cells, config.caps) : null },
        run: { status: run.status, folder: root ? path.basename(root) : null, path: root, total: run.total, done: active() || run.status === 'done' ? grid.filter(g => !['queued', 'running', 'idle'].includes(g.state)).length : 0, lines: run.lines.slice(-40), error: run.error, selection: active() ? run.selection : null },
        grid, spent, runs: rows.length,
        projection: proj ? { lines: proj.lines, dollars: proj.dollars, remaining: proj.remaining } : null,
        pairs: { total: votable(pairs).length, voted: root ? new Set(readVotes(path.join(root, 'votes.jsonl')).map(v => v.pair)).size : 0 },
        folders: existsSync(artifacts) ? readdirSync(artifacts).filter(n => FOLDER.test(n) && existsSync(path.join(artifacts, n, 'runs'))).sort().reverse().slice(0, 20) : [],
      };
    },
    start(body: { briefs?: unknown; roles?: unknown; conditions?: unknown; paid?: unknown; folder?: unknown }): { folder: string; total: number } {
      if (active()) throw new Error('a run is already going; stop it or wait for it to end');
      const { config, error } = readConfig(); if (!config) throw new Error(`the evaluation's config file has a mistake: ${error}`);
      const list = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 40) : null), want: Want = { briefs: list(body.briefs), roles: list(body.roles), conditions: list(body.conditions) };
      const cells = cellsFor(config, want), hosted = hostedOf(cells);
      if (!cells.length) throw new Error('nothing is selected: put a model in a seat, and tick at least one brief and one condition');
      const away = [...new Set(cells.map(c => c.model.model))].filter(m => !connections.info(m));
      if (away.length) throw new Error(`${away.map(nameOf).join(', ')} ${away.length === 1 ? 'is' : 'are'} not connected: open Models, then start again`);
      if (config.critic && !connections.info(config.critic)) throw new Error(`the critic, ${nameOf(config.critic)}, is not connected: open Models, or clear the critic`);
      // Spending is the owner's decision, made in this window each time.
      if (hosted.length && body.paid !== true) throw new Error(`${hosted.map(nameOf).join(', ')} ${hosted.length === 1 ? 'is a hosted model' : 'are hosted models'}: every call is billed. Tick the box that says so, then start.`);
      const root = body.folder === undefined || body.folder === null || body.folder === '' ? path.join(artifacts, `bench-${stamp()}`) : folderOf(body.folder);
      if (!root) throw new Error('no such run folder');
      const hidden = loadHidden(config.hidden, ROOT);
      mkdirSync(path.join(root, 'runs'), { recursive: true });
      writeFileSync(path.join(root, 'config.json'), JSON.stringify({ ...config, hidden: config.hidden ? '(outside the repository)' : undefined }, null, 2));
      Object.assign(run, { status: 'running', root, total: cells.length, lines: [], current: null, error: null, stop: false, selection: want });
      const host = createHost({ critic: config.critic ? connections.client(config.critic) : null, workDir: path.join(root, 'harness') });
      const clientFor = (m: ModelEntry): ModelClient => connections.client(m.model);
      run.work = (async () => {
        try {
          writeFileSync(path.join(root, 'environment.json'), JSON.stringify((await host.harness()).environment, null, 2));
          const r = await runMatrix({ host, root, cells, config, hidden, allowHosted: true, clientFor, onCell: line => { run.lines.push(line); run.current = null; }, onStart: (cell, dir) => { run.current = { cell, dir, startedAt: Date.now() }; }, shouldStop: () => run.stop });
          run.lines.push(`${run.stop ? 'Stopped' : 'Finished'}: ran ${r.ran}, judged ${r.judged}, already done ${r.skipped}.`); run.status = 'done';
        } catch (e) { run.error = String((e as Error).message ?? e).slice(0, 400); run.status = 'failed'; }
        finally { run.current = null; await host.stop().catch(() => undefined); }
      })();
      return { folder: path.basename(root), total: cells.length };
    },
    stop(): void { if (run.status === 'running') { run.stop = true; run.status = 'stopping'; } },
    /** Write the report for a run folder and return its text. */
    report(folder: unknown): { text: string; path: string } {
      const root = folderOf(folder) ?? run.root, { config } = readConfig(); if (!root || !config) throw new Error('there is no run to report on yet');
      const rows = collect(root, config.models), pairs = planPairs(entriesFrom(rows), rolesOf(config.models), 1);
      let hidden; try { hidden = loadHidden(config.hidden, ROOT); } catch { hidden = undefined; }
      const text = reportText({ rows, pairs, votes: readVotes(path.join(root, 'votes.jsonl')), machine: readVotes(path.join(root, 'machine-votes.jsonl')), models: config.models, factScores: factScores(rows, hidden), note: config.note });
      writeFileSync(path.join(root, 'report.md'), text); return { text, path: path.join(root, 'report.md') };
    },
    /** The blind voting page for a run folder, on an address of its own. */
    async vote(folder: unknown): Promise<{ url: string; pairs: number }> {
      const root = folderOf(folder) ?? run.root, { config } = readConfig(); if (!root || !config) throw new Error('there is no run to vote on yet');
      const pairs = planPairs(entriesFrom(collect(root, config.models)), rolesOf(config.models), 1);
      if (!votable(pairs).length) throw new Error('no pair to vote on yet: a pair needs both of its runs judged, and both to have drawn something');
      if (votes && votes.root !== root) { await votes.close(); votes = null; }
      if (!votes) { const s = await serveVotes({ pairs, briefs: Object.fromEntries([...briefs, ...real].map(b => [b.id, b.text])), votesFile: path.join(root, 'votes.jsonl') }); votes = { root, ...s }; }
      return { url: votes.url, pairs: votable(pairs).length };
    },
    async close(): Promise<void> { run.stop = true; if (run.work) await run.work; if (votes) await votes.close(); },
  };
}
export type Bench = ReturnType<typeof createBench>;
