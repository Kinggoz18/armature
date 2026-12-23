// `armature eval <step>`: the pilot from the command line (docs/evaluation.md). Every step works on
// one run folder under .artifacts/, so a pilot can be stopped and picked up, and nothing is run twice.
//   plan     the cells of the pilot for the configured models
//   run      run cells that have not run, and judge every output with the oracle
//   project  what the rest would cost, from the cells already measured
//   vote     the blind voting page on this machine
//   machine  the same pairs judged by a model (M4)
//   report   report.md: which hypotheses held
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isLocal, makeClient, modelLabel, parseModel } from '../host/models.ts';
import { ROOT } from '../host/server.ts';
import { createHost } from '../host/tools.ts';
import { collect, entriesFrom, loadBriefs, loadConfig, loadHidden, plan, project, rolesOf, runMatrix, select, type Cell, type EvalConfig } from './matrix.ts';
import { factScores, reportText } from './report.ts';
import { machineVotes, planPairs, readVotes, serveVotes, votable } from './votes.ts';

export const EVAL_HELP = `armature eval <step> --config <file> [--out <run folder>]
  plan                       list the pilot's cells for the configured models
  run [--limit N] [--briefs a,b] [--roles top,mid,local,text] [--conditions A,B,C,D,E,F]
                             run cells that have not run, then judge each output with the oracle
  project                    cost and time of the cells still to run, from those already measured
  vote [--port N]            serve the blind voting page on this machine (the builder never votes)
  machine --model <model>    the same pairs judged by a model from another family, in both orders
  report                     write report.md: which hypotheses held, failed or lack data

The config file names the models by role, the critic, the caps and the hidden sheet (see
eval/config.example.json). A hosted model is a paid call: add --allow-hosted. Before a paid pilot,
run two briefs on one model in every condition, then "project", and take the total to the owner.`;

type Flags = Record<string, string | boolean | undefined>;
const list = (v: unknown) => (typeof v === 'string' && v ? v.split(',').map(s => s.trim()).filter(Boolean) : null);

export async function evalCommand(step: string | undefined, v: Flags, stamp: () => string): Promise<number> {
  if (!step || step === 'help') { console.log(EVAL_HELP); return 0; }
  if (!['plan', 'run', 'project', 'vote', 'machine', 'report'].includes(step)) throw new Error(`eval: unknown step "${step}"; steps are plan, run, project, vote, machine, report`);
  if (typeof v.config !== 'string') throw new Error('eval: --config <file> is required (see eval/config.example.json)');
  const config: EvalConfig = loadConfig(v.config), allowHosted = !!v['allow-hosted'];
  const { briefs, real, caps } = loadBriefs(path.join(ROOT, 'eval', 'briefs.json'));
  config.caps = { ...caps, ...config.caps };
  const texts = Object.fromEntries([...briefs, ...real].map(b => [b.id, b.text]));
  const wantBriefs = list(v.briefs), wantRoles = list(v.roles), wantConditions = list(v.conditions);
  const cells: Cell[] = select(plan(briefs, real, config.models), { briefs: wantBriefs, roles: wantRoles, conditions: wantConditions });
  const hosted = [...new Set(cells.map(c => c.model.model))].filter(m => !isLocal(parseModel(m)));
  if (step === 'plan') {
    const by = new Map<string, number>(); for (const c of cells) { const k = `${c.model.role} ${c.model.model} · ${c.condition}${c.pre ? ' +pre' : ''}`; by.set(k, (by.get(k) ?? 0) + 1); }
    console.log(`${cells.length} cells\n${[...by.entries()].map(([k, n]) => ` ${String(n).padStart(3)}  ${k}`).join('\n')}\n${hosted.length ? `hosted (paid) models: ${hosted.join(', ')}` : 'every model is on this machine: time only'}`);
    return 0;
  }
  const root = path.resolve(typeof v.out === 'string' ? v.out : path.join(ROOT, '.artifacts', `pilot-${stamp()}`));
  if (step !== 'run' && !existsSync(path.join(root, 'runs'))) throw new Error(`eval ${step}: ${root} has no runs; pass --out <the run folder "eval run" printed>`);
  const rows = () => collect(root, config.models);
  const pairsNow = () => planPairs(entriesFrom(rows()), rolesOf(config.models), 1);

  if (step === 'run') {
    if (hosted.length && !allowHosted && process.env.ARMATURE_ALLOW_HOSTED !== '1') throw new Error(`eval run: ${hosted.join(', ')} ${hosted.length === 1 ? 'is a hosted model' : 'are hosted models'}; every call is billed. The owner allows it with --allow-hosted. Use --roles to run only the local ones.`);
    const hidden = loadHidden(config.hidden, ROOT);
    mkdirSync(path.join(root, 'runs'), { recursive: true });
    writeFileSync(path.join(root, 'config.json'), JSON.stringify({ ...config, hidden: config.hidden ? '(outside the repository)' : undefined }, null, 2));
    const critic = config.critic ? makeClient(parseModel(config.critic, config.criticKeyEnv), { allowHosted }) : null;
    const host = createHost({ critic, workDir: path.join(root, 'harness') });
    const limit = v.limit === undefined ? undefined : Number(v.limit);
    console.log(`run folder: ${root}\n${cells.length} cells${limit !== undefined ? `, at most ${limit} new` : ''}${hidden ? '' : ' · no hidden sheet: hidden checks and fact accuracy will be empty'}${critic ? ` · critic ${modelLabel(critic.spec)}` : ' · no critic model: condition F uses self-asked questions'}`);
    try {
      const environment = (await host.harness()).environment; writeFileSync(path.join(root, 'environment.json'), JSON.stringify(environment, null, 2));
      const r = await runMatrix({ host, root, cells, config, hidden, allowHosted, limit, onCell: line => console.log(` ${line}`) });
      console.log(`ran ${r.ran}, judged ${r.judged}, already done ${r.skipped}\nnext: armature eval project|vote|report --config ${v.config} --out ${root}`);
    } finally { await host.stop(); }
    return 0;
  }
  if (step === 'project') {
    const p = project(cells, rows(), config.models);
    console.log(`${p.measured} cells measured, ${p.remaining} to run\n${p.lines.map(l => ` ${l}`).join('\n')}\n${p.remaining === 0 ? 'nothing left to run' : p.dollars === null ? 'total: not known yet (a model has no measured cell in some condition, or no price in the config)' : `total for what is left: about $${p.dollars.toFixed(2)}`}\nCaps for one run: ${config.caps?.maxTurns} turns, ${config.caps?.maxMinutes} minutes, ${config.caps?.maxTokens} tokens.`);
    return 0;
  }
  if (step === 'vote') {
    const pairs = pairsNow(); if (!votable(pairs).length) throw new Error('eval vote: no pair to vote on yet (a pair needs both of its runs judged, and both to have drawn something)');
    const votesFile = path.join(root, 'votes.jsonl'), server = await serveVotes({ pairs, briefs: texts, votesFile, port: v.port === undefined ? undefined : Number(v.port) });
    console.log(`${votable(pairs).length} pairs to vote on (${pairs.length - votable(pairs).length} more are decided without a vote: one side did not run), ${new Set(readVotes(votesFile).map(x => x.pair)).size} already voted\nopen ${server.url}\nvotes: ${votesFile}\nCtrl-C to stop; voting can be picked up later.`);
    await new Promise<void>(resolve => { const stop = () => resolve(); process.on('SIGINT', stop); process.on('SIGTERM', stop); });
    await server.close();
    return 0;
  }
  if (step === 'machine') {
    if (typeof v.model !== 'string') throw new Error('eval machine: --model <model> is required (a vision model from a different family than the builders)');
    const client = makeClient(parseModel(v.model, typeof v['key-env'] === 'string' ? v['key-env'] : undefined), { allowHosted });
    const pairs = pairsNow(), file = path.join(root, 'machine-votes.jsonl');
    const r = await machineVotes({ client, pairs, briefs: texts, votesFile: file, limit: v.limit === undefined ? undefined : Number(v.limit), onPair: line => console.log(` ${line}`) });
    console.log(`judged ${r.judged}, already done ${r.skipped}, failed ${r.failed} · ${r.tokens} tokens\nvotes: ${file}`);
    return 0;
  }
  // report
  const all = rows(), pairs = pairsNow(), hidden = loadHidden(config.hidden, ROOT);
  const text = reportText({ rows: all, pairs, votes: readVotes(path.join(root, 'votes.jsonl')), machine: readVotes(path.join(root, 'machine-votes.jsonl')), models: config.models, factScores: factScores(all, hidden), note: config.note });
  writeFileSync(path.join(root, 'report.md'), text);
  console.log(`${text.split('\n').slice(0, 16).join('\n')}\n...\nreport: ${path.join(root, 'report.md')}`);
  return 0;
}
