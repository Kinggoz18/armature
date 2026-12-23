// The fidelity calibration runner: node test/acceptance/run.ts --set fidelity
// Runs three groups and records every quality measure of every item:
//   reference   professional CC0 models (manifest.json; fetched by the owner into .armature/calibration/)
//   primitive   scenes built from plain three.js shapes (primitive/*.js)
//   ported      the same scenes on the geometry vocabulary (ported/*.js, written by scripts/port-primitive.ts):
//               each must pass every gate its primitive scene passes (7.1's acceptance)
//   defective   seeded defects (defects.ts), five seeds each, with the gate or measure that must catch each
// It writes .artifacts/p7-calibration-<stamp>/: measures.json (every item), separation.json and
// separation.txt (per measure and group: count, min, median, max), and result.json. A threshold is
// chosen from this table, never from a guess; the runner itself gates nothing.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness } from '../../../src/host/harness.ts';
import { ROOT } from '../../../src/host/server.ts';
import type { Measure } from '../../../src/shared/quality.ts';
import { DEFECTS, SEEDS } from './defects.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export type Group = 'reference' | 'primitive' | 'ported' | 'defective';
export interface Item { group: Group; id: string; ran: boolean; ms: number; failing: string[]; measures: Measure[]; kind?: string; catches?: string; caught?: boolean; error?: string }
export interface Options { only?: string[]; out?: string; calibration?: string; work?: string; log?: (line: string) => void }

const wrapper = (id: string) => `import * as THREE from 'three';
export default async function (arm) {
  const g = await arm.loadReference(${JSON.stringify(id)});
  arm.scene.add(g);
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
}`;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
/** One number per item and measure: where a measure is reported per part, the largest is taken. */
export function perItem(measures: Measure[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of measures) if (typeof m.value === 'number' && Number.isFinite(m.value)) out.set(m.id, Math.max(out.get(m.id) ?? -Infinity, m.value));
  return out;
}
export function separation(items: Item[]): Record<string, Partial<Record<Group, { n: number; min: number; median: number; max: number }>>> {
  const table: Record<string, Partial<Record<Group, number[]>>> = {};
  for (const it of items) if (it.ran) for (const [id, v] of perItem(it.measures)) ((table[id] ??= {})[it.group] ??= []).push(v);
  return Object.fromEntries(Object.keys(table).sort().map(id => [id, Object.fromEntries(Object.entries(table[id]).map(([g, xs]) => [g, { n: xs!.length, min: Math.min(...xs!), median: median(xs!), max: Math.max(...xs!) }]))]));
}

export async function runFidelity(o: Options = {}): Promise<number> {
  const log = o.log ?? (l => console.log(l)), only = o.only ?? [], wanted = (id: string) => !only.length || only.some(p => id.startsWith(p));
  const now = new Date(), wat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(now);
  const g = (t: string) => wat.find(p => p.type === t)!.value, stamp = `${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}${g('second')}`;
  const out = o.out ?? path.join(ROOT, '.artifacts', `p7-calibration-${stamp}`), work = o.work ?? path.join(ROOT, '.armature', `calibration-run-${stamp}`);
  const calibration = path.resolve(o.calibration ?? process.env.ARMATURE_CALIBRATION_DIR ?? path.join(ROOT, '.armature', 'calibration'));
  const manifest = JSON.parse(readFileSync(path.join(here, 'manifest.json'), 'utf8')) as { items: { id: string }[] };

  const jobs: { group: Group; id: string; code: string; seed: number; kind?: string; catches?: string }[] = [];
  const present = manifest.items.filter(m => existsSync(path.join(calibration, m.id, 'model.gltf')));
  for (const m of present) jobs.push({ group: 'reference', id: m.id, code: wrapper(m.id), seed: 1 });
  for (const f of readdirSync(path.join(here, 'primitive')).filter(f => f.endsWith('.js')).sort()) jobs.push({ group: 'primitive', id: f.replace(/\.js$/, ''), code: readFileSync(path.join(here, 'primitive', f), 'utf8'), seed: 1 });
  // The ported scenes carry a p in front of their id, so a filter can pick either set.
  if (existsSync(path.join(here, 'ported'))) for (const f of readdirSync(path.join(here, 'ported')).filter(f => f.endsWith('.js')).sort()) jobs.push({ group: 'ported', id: `p${f.replace(/\.js$/, '')}`, code: readFileSync(path.join(here, 'ported', f), 'utf8'), seed: 1 });
  const built = DEFECTS.filter(d => d.generator), slug = (k: string) => k.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  for (const d of built) for (const seed of SEEDS) jobs.push({ group: 'defective', id: `${slug(d.kind)}-s${seed}`, code: d.generator!(seed), seed, kind: d.kind, catches: d.catches });
  const run = jobs.filter(j => wanted(j.id));
  // A run that checks nothing must not pass.
  if (!run.length) { log(`no item matches ${only.map(x => JSON.stringify(x)).join(', ')}`); return 2; }

  mkdirSync(out, { recursive: true });
  const h = await Harness.start({ workDir: work, calibration });
  const items: Item[] = [];
  try {
    for (const j of run) {
      const s = h.session(`${j.group.slice(0, 3)}-${j.id}`.slice(0, 40)), t0 = performance.now();
      const item: Item = { group: j.group, id: j.id, ran: false, ms: 0, failing: [], measures: [], ...(j.kind ? { kind: j.kind, catches: j.catches } : {}) };
      try {
        const r = await s.run(j.code, { seed: j.seed });
        item.ran = !!r.facts; item.failing = r.gates.filter(x => !x.ok).map(x => x.gate); item.measures = r.measures;
        if (!r.facts) item.error = (r.gates.find(x => x.gate === 'runs')?.message ?? 'it did not run').slice(0, 300);
        if (j.catches) { const [what, name] = j.catches.split(':'); item.caught = what === 'gate' ? item.failing.includes(name) : r.measures.some(m => m.id === name && m.ok === false); }
      } catch (e) { item.error = String((e as Error).message ?? e).slice(0, 300); }
      item.ms = Math.round(performance.now() - t0);
      await s.close(); items.push(item);
      log(`${item.ran ? (item.caught === false ? 'MISSED ' : 'ok     ') : 'FAILED '} ${j.group.padEnd(10)} ${j.id.padEnd(36)} ${item.measures.length} measures · ${item.ms} ms${item.error ? ` · ${item.error}` : ''}`);
    }
  } finally { await h.stop(); rmSync(work, { recursive: true, force: true }); }

  const table = separation(items), groups: Group[] = ['reference', 'primitive', 'ported', 'defective'];
  const num = (x: number) => (Number.isInteger(x) ? String(x) : x.toPrecision(4));
  const lines = ['measure                          group        n        min     median        max'];
  for (const [id, by] of Object.entries(table)) for (const grp of groups) { const v = by[grp]; if (v) lines.push(`${id.padEnd(32)} ${grp.padEnd(10)} ${String(v.n).padStart(3)} ${num(v.min).padStart(10)} ${num(v.median).padStart(10)} ${num(v.max).padStart(10)}`); }
  const kinds = built.map(d => { const mine = items.filter(i => i.kind === d.kind); return { kind: d.kind, catches: d.catches, instances: mine.length, caught: mine.filter(i => i.caught).length }; }).filter(k => k.instances);
  const notBuilt = DEFECTS.filter(d => !d.generator).map(d => ({ kind: d.kind, addedIn: d.addedIn }));
  const failed = items.filter(i => !i.ran), missed = kinds.filter(k => k.caught < Math.min(4, k.instances));
  // A ported scene may fail only what its primitive scene fails (when that one ran too; alone, it must fail nothing).
  const regressed = items.filter(i => i.group === 'ported' && i.ran).map(i => { const was = items.find(x => x.group === 'primitive' && `p${x.id}` === i.id); return { id: i.id, gates: i.failing.filter(g => !(was?.failing ?? []).includes(g)) }; }).filter(r => r.gates.length);
  const result = {
    started: `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')} WAT`, environment: h.environment,
    reference: { inManifest: manifest.items.length, fetched: present.length, ran: items.filter(i => i.group === 'reference' && i.ran).length, note: present.length ? undefined : 'not fetched: the owner runs node scripts/fetch-calibration.ts (about 38 MB of CC0 models)' },
    primitive: { ran: items.filter(i => i.group === 'primitive' && i.ran).length, of: items.filter(i => i.group === 'primitive').length },
    ported: { ran: items.filter(i => i.group === 'ported' && i.ran).length, of: items.filter(i => i.group === 'ported').length, regressed },
    defective: { kinds, notBuilt }, measures: Object.keys(table).length, failed: failed.map(i => ({ id: i.id, error: i.error })), pass: !failed.length && !missed.length && !regressed.length,
  };
  writeFileSync(path.join(out, 'measures.json'), JSON.stringify(items, null, 1));
  writeFileSync(path.join(out, 'separation.json'), JSON.stringify(table, null, 1));
  writeFileSync(path.join(out, 'separation.txt'), lines.join('\n') + '\n');
  writeFileSync(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
  log(`\n${lines.join('\n')}\n`);
  for (const k of kinds) log(`defect "${k.kind}": ${k.caught} of ${k.instances} caught by ${k.catches}`);
  for (const r of regressed) log(`ported ${r.id} fails ${r.gates.join(', ')}, which its primitive scene passes`);
  log(`reference ${result.reference.ran} of ${result.reference.inManifest}${result.reference.note ? ` (${result.reference.note})` : ''} · primitive ${result.primitive.ran} of ${result.primitive.of} · ported ${result.ported.ran} of ${result.ported.of} · ${notBuilt.length} defect kinds not built yet · ${result.pass ? 'PASS' : 'FAIL'}\nevidence: ${out}`);
  return result.pass ? 0 : 1;
}
