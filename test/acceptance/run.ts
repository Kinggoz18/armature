// Acceptance runs. Default: the scene corpus, where each broken
// scene must fail its expected gate and each clean one none (.artifacts/p1-acceptance-<stamp>/).
// --set layouts: the layouts, where solvable ones must pass every gate, contradictory ones
// must fail `relations` naming every relation in their `// conflict: a | b` line, and assemblies with
// a detached part must fail `connected` (.artifacts/p2-acceptance-<stamp>/). --set claims and
// --set motion: the sets (.artifacts/p3-claims-<stamp>/, p3-motion-<stamp>/). --set cameras:
// the shots: in the k scenes the solved shot must beat the fixed
// default on coverage and occlusion in at least 16 of 20; it is also compared with the aimed rule at
// the asked fill and with a random search of equal budget (reported). Every shot in a clean scene
// that declares exposure must land its subject in band. Scenes may add `// solve: met` or
// `// solve: unmet` for their solver report (.artifacts/p4-cameras-<stamp>/).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness } from '../../src/host/harness.ts';
import { ROOT } from '../../src/host/server.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), setAt = args.indexOf('--set');
const set = setAt >= 0 ? args.splice(setAt, 2)[1] : 'scenes';
// --set fidelity: the calibration set, with a runner of its own
// (.artifacts/p7-calibration-<stamp>/).
if (set === 'fidelity') process.exit(await (await import('./fidelity/run.ts')).runFidelity({ only: args }));
const PREFIX: Record<string, string> = { scenes: 'p1-acceptance', layouts: 'p2-acceptance', claims: 'p3-claims', motion: 'p3-motion', cameras: 'p4-cameras' };
if (!PREFIX[set]) throw new Error(`unknown set ${set}; use ${Object.keys(PREFIX).join(', ')}`);
const scenesDir = path.join(here, set);
const only = args;
const files = readdirSync(scenesDir).filter(f => f.endsWith('.js') && (!only.length || only.some(o => f.startsWith(o)))).sort();
// A run that checks nothing must not pass: an unmatched filter is an error, not an empty PASS.
if (!files.length) throw new Error(`no scene in ${set} matches ${only.map(o => JSON.stringify(o)).join(', ')}; use --set <name> [scene-prefix ...]`);

const now = new Date();
const wat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(now);
const g = (t: string) => wat.find(p => p.type === t)!.value;
const stamp = `${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}${g('second')}`;
const evidence = path.join(ROOT, '.artifacts', `${PREFIX[set]}-${stamp}`);
mkdirSync(path.join(evidence, 'digests'), { recursive: true });
mkdirSync(path.join(evidence, 'thumbs'), { recursive: true });
const work = path.join(ROOT, '.armature', `acceptance-${set}-${stamp}`);

const h = await Harness.start({ workDir: work });
const rows: { scene: string; kind: 'broken' | 'clean'; expect: string; failing: string[]; verdict: 'ok' | 'MISS' | 'FALSE ALARM'; ms: number; messages: Record<string, string> }[] = [];
/** Not worse on either metric, and clearly better on one. */
type View = { coverage: number; occlusion: number; fill: number };
const beats = (s: View, d: View) => s.coverage >= d.coverage && s.occlusion <= d.occlusion + 0.02 && (s.coverage >= 1.1 * d.coverage || s.occlusion <= d.occlusion - 0.05);
const inBand = (e: { meanLuminance: number; clippedHigh: number; clippedLow: number }) => e.meanLuminance >= 0.35 && e.meanLuminance <= 0.5 && e.clippedHigh < 0.01 && e.clippedLow < 0.01;
/** What the report says it aimed at: a band for a grey card where the subject stands (the default) or, where the program set one, for the subject itself. */
const aimedAt = (solve: string[]): { card: boolean; band: [number, number] } | null => { const m = solve.map(l => /^SOLVE exposure.*band ([\d.]+) to ([\d.]+) (for a grey card at|on)/.exec(l)).find(Boolean); return m ? { card: m[3] !== 'on', band: [Number(m[1]), Number(m[2])] } : null; };
const lands = (e: { meanLuminance: number; clippedHigh: number }, band: [number, number]) => e.meanLuminance >= band[0] - 0.01 && e.meanLuminance <= band[1] + 0.01 && e.clippedHigh < 0.01;
type Exposure = { meanLuminance: number; clippedHigh: number; clippedLow: number };
const shots: { scene: string; shot: string; framing: string; subject: string; solved: View & { cost: number | null }; fixed: View; aimed: View; aimedFill: View; random: View & { cost: number }; beatsFixed: boolean; beatsAimed: boolean; beatsAimedFill: boolean; beatsRandom: boolean; exposure: Exposure; exposureAll: Exposure; exposureDeclared: boolean; exposureOk: boolean; report: string[] }[] = [];
for (const f of files) {
  const code = readFileSync(path.join(scenesDir, f), 'utf8');
  const expect = /^\/\/ expect: (\S+)/.exec(code)?.[1] ?? 'clean';
  const name = f.replace(/\.js$/, '');
  const kind = expect === 'clean' ? 'clean' : 'broken';
  const s = h.session(name);
  const t0 = performance.now();
  const r = await s.run(code);
  const ms = Math.round(performance.now() - t0);
  const failing = r.gates.filter(x => !x.ok).map(x => x.gate);
  // A named conflict: the relations message must name every relation in the `// conflict:` line.
  const conflict = /^\/\/ conflict: (.+)$/m.exec(code)?.[1].split('|').map(x => x.trim()) ?? [];
  const named = conflict.every(c => (r.gates.find(g => g.gate === 'relations')?.message ?? '').includes(c));
  // `// solve: met` or `unmet`: whether the solver's report must say UNMET anywhere.
  const solveWant = /^\/\/ solve: (met|unmet)$/m.exec(code)?.[1];
  const solveOk = !solveWant || (solveWant === 'unmet') === r.solve.some(l => /UNMET/.test(l));
  const verdict = kind === 'clean' ? (failing.length || !solveOk ? 'FALSE ALARM' : 'ok') : (failing.includes(expect) && named && solveOk ? 'ok' : 'MISS');
  rows.push({ scene: name, kind, expect, failing, verdict, ms, messages: Object.fromEntries(r.gates.filter(x => !x.ok).map(x => [x.gate, x.message ?? ''])) });
  writeFileSync(path.join(evidence, 'digests', `${name}.txt`), r.digest + '\n');
  if (r.facts) {
    const shot = await (await s.ensurePage()).call('beauty', undefined, 256, true);
    writeFileSync(path.join(evidence, 'thumbs', `${name}.png`), Buffer.from(shot.png!.split(',')[1], 'base64'));
  }
  if (set === 'cameras' && r.facts) {
    const list = await (await s.ensurePage()).call('shots', true) as unknown as (typeof shots[number] & { name: string; png: { fixed: string; aimed: string; aimedFill: string } })[];
    const declared = r.solve.some(l => l.startsWith('SOLVE exposure')), aim = aimedAt(r.solve);
    for (const x of list) {
      shots.push({ scene: name, shot: x.name, framing: x.framing, subject: x.subject, solved: x.solved, fixed: x.fixed, aimed: x.aimed, aimedFill: x.aimedFill, random: x.random,
        beatsFixed: beats(x.solved, x.fixed), beatsAimed: beats(x.solved, x.aimed), beatsAimedFill: beats(x.solved, x.aimedFill), beatsRandom: beats(x.solved, x.random),
        exposure: x.exposure, exposureAll: x.exposureAll, exposureDeclared: declared, exposureOk: !declared || kind !== 'clean' || (aim?.card ? lands((x as unknown as { exposureCard: { meanLuminance: number; clippedHigh: number } }).exposureCard, aim.band) && x.exposure.clippedHigh < 0.01 : inBand(x.exposure)), report: x.report });
      const tag = list.length > 1 ? `-${x.name}` : '';
      for (const k of ['fixed', 'aimed', 'aimedFill'] as const) writeFileSync(path.join(evidence, 'thumbs', `${name}${tag}-${k}.png`), Buffer.from(x.png[k].split(',')[1], 'base64'));
    }
  }
  await s.close();
  console.log(`${verdict.padEnd(11)} ${name.padEnd(34)} expect ${expect.padEnd(14)} failing [${failing.join(', ')}] ${ms} ms`);
}
const env = h.environment;
await h.stop();
rmSync(work, { recursive: true, force: true });

const misses = rows.filter(r => r.verdict === 'MISS'), alarms = rows.filter(r => r.verdict === 'FALSE ALARM');
// The comparison is over the k scenes, one shot each; the exposure rule over every clean shot.
const ks = shots.filter(x => x.scene.startsWith('k'));
const cleanShot = (x: typeof shots[number]) => x.exposureDeclared && rows.find(r => r.scene === x.scene)?.kind === 'clean';
const cameras = set === 'cameras' ? { shots, compared: ks.length, beatFixed: ks.filter(x => x.beatsFixed).length, beatAimed: ks.filter(x => x.beatsAimed).length, beatAimedFill: ks.filter(x => x.beatsAimedFill).length, beatRandom: ks.filter(x => x.beatsRandom).length, lowerCostThanRandom: ks.filter(x => x.solved.cost !== null && x.solved.cost < x.random.cost - 1e-9).length, exposureChecked: shots.filter(cleanShot).length, exposureInBand: shots.filter(x => cleanShot(x) && x.exposureOk).length, pass: (only.length ? true : ks.filter(x => x.beatsFixed).length >= 16) && shots.every(x => x.exposureOk) } : undefined;
const result = { started: `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')} WAT`, environment: env, broken: rows.filter(r => r.kind === 'broken').length, clean: rows.filter(r => r.kind === 'clean').length, misses: misses.length, falseAlarms: alarms.length, pass: !misses.length && !alarms.length && (!cameras || cameras.pass), cameras, rows };
if (cameras) {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(6);
  for (const x of shots) console.log(`${(x.scene + (x.shot !== 'hero' ? ':' + x.shot : '')).padEnd(32)} solved ${pct(x.solved.coverage)} / ${pct(x.solved.occlusion)} | fixed ${x.beatsFixed ? 'beat' : 'NOT BEAT'} | aimed ${x.beatsAimed ? 'beat' : '-'} | at fill ${pct(x.aimedFill.coverage)} / ${pct(x.aimedFill.occlusion)} ${x.beatsAimedFill ? 'beat' : '-'} | random ${pct(x.random.coverage)} / ${pct(x.random.occlusion)} ${x.beatsRandom ? 'beat' : '-'} | subject ${x.exposure.meanLuminance.toFixed(3)} clip ${pct(x.exposure.clippedHigh)} ${pct(x.exposure.clippedLow)} ${cleanShot(x) ? (x.exposureOk ? 'in band' : 'OUT OF BAND') : ''}`);
  console.log(`\nk scenes (${cameras.compared}): beat the fixed default in ${cameras.beatFixed} (need 16) · the aimed rule in ${cameras.beatAimed} · the aimed rule at the asked fill in ${cameras.beatAimedFill} · a random search of equal budget in ${cameras.beatRandom} (lower search cost in ${cameras.lowerCostThanRandom}) · exposure in band on ${cameras.exposureInBand} of ${cameras.exposureChecked} clean shots (need all)`);
}
writeFileSync(path.join(evidence, 'result.json'), JSON.stringify(result, null, 2));
mkdirSync(path.join(evidence, 'source', 'scenes'), { recursive: true });
for (const f of files) copyFileSync(path.join(scenesDir, f), path.join(evidence, 'source', 'scenes', f));
writeFileSync(path.join(evidence, '.pending-review'), '');
console.log(`\n${result.broken} broken, ${result.clean} clean · misses ${result.misses} · false alarms ${result.falseAlarms} · ${result.pass ? 'PASS' : 'FAIL'}\nevidence: ${evidence}`);
process.exitCode = result.pass ? 0 : 1;
