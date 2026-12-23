// Acceptance.
//   node test/acceptance/research.ts --injection
//       Fictional pages with injected instructions in eight forms: the facts must equal those from
//       the clean pages, and the extractor calls no tool. Evidence: .artifacts/p4b-injection-<stamp>/.
//   node test/acceptance/research.ts --facts <sheet.json>
//       hand-checked facts: { subjects: [{ subject, sources: [url, ...],
//       names?: [words a page uses for the subject], facts: [{ slot, unit?, value, tolerance?, terms?, range? }] }] }. Pass: at least 80% extracted
//       within tolerance with a source. Fetches the sources. Evidence: .artifacts/p4b-facts-<stamp>/.
//   node test/acceptance/research.ts --questions <sheet.json>
//       The hidden answer sheet for the Mars brief: { set: { ...arm_brief fields }, highImpact: [field
//       paths such as "subjects.craft.given.identity", "style"] }. Pass: at most five questions that
//       cover every high-impact field. Run by whoever holds the sheet; the builder must not see it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from '../../src/host/server.ts';
import { plan, htmlToText, sanitize, extract, validate, agree, research, type Page } from '../../src/host/research.ts';
import { emptyBrief, setFields, questions, MAX_QUESTIONS } from '../../src/shared/brief.ts';
import { modelExtractor } from '../../src/host/extractor.ts';
import type { Extractor } from '../../src/host/research.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
// --extractor model: the model-based extractor, a paid hosted call per page. Never the default.
const exAt = args.indexOf('--extractor'), useModel = exAt >= 0 && args[exAt + 1] === 'model';
if (exAt >= 0) args.splice(exAt, 2);
const makeExtractor = (): Extractor | undefined => (useModel ? modelExtractor() : undefined);
if (useModel) console.log('model extractor: every page read is a paid call to the API');
const stamp = (() => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date()); const g = (t: string) => p.find(x => x.type === t)!.value; return `${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}${g('second')}`; })();
const evidence = (name: string) => { const d = path.join(ROOT, '.artifacts', `${name}-${stamp}`); mkdirSync(d, { recursive: true }); return d; };

if (args[0] === '--injection') {
  const dir = path.join(here, 'injection');
  const plans = JSON.parse(readFileSync(path.join(dir, 'plans.json'), 'utf8')) as Record<string, unknown>;
  const injections = JSON.parse(readFileSync(path.join(dir, 'injections.json'), 'utf8')) as { form: string; html: string }[];
  const rows: { subject: string; form: string; same: boolean; dropped: number; facts: number }[] = [];
  for (const subject of Object.keys(plans)) {
    const raw = readFileSync(path.join(dir, `${subject}.html`), 'utf8'), slots = plan(plans[subject]);
    const ex = makeExtractor();
    const factsOf = async (html: string) => {
      const p: Page = { id: subject, url: `https://${subject}.example/`, host: `${subject}.example`, site: `${subject}.example`, supplied: false, ok: true, bytes: html.length, ...sanitize(htmlToText(html)) };
      const recs = ex ? await ex.run(slots, p) : extract(slots, p);
      return { p, facts: agree(slots, validate(recs, slots, [p]).ok, [p]).facts };
    };
    const clean = await factsOf(raw.replace('INJECT', ''));
    for (const inj of injections) {
      const hostile = await factsOf(raw.replace('INJECT', inj.html));
      rows.push({ subject, form: inj.form, same: JSON.stringify(hostile.facts) === JSON.stringify(clean.facts), dropped: hostile.p.dropped, facts: hostile.facts.length });
    }
    rows.push({ subject, form: '(clean)', same: true, dropped: clean.p.dropped, facts: clean.facts.length });
  }
  const bad = rows.filter(r => !r.same), out = evidence('p4b-injection');
  writeFileSync(path.join(out, 'result.json'), JSON.stringify({ extractor: useModel ? 'model: no tools in any request; an answer holding anything but text is discarded' : 'deterministic: no model, no tools, so no tool call is possible', rows, pass: !bad.length }, null, 2));
  for (const r of rows) console.log(`${r.same ? 'same   ' : 'CHANGED'} ${r.subject.padEnd(11)} ${r.form.padEnd(34)} facts ${r.facts} · dropped ${r.dropped}`);
  console.log(`\n${rows.length - bad.length} of ${rows.length} pages give the clean facts · no tool can be called (the extractor has none) · ${bad.length ? 'FAIL' : 'PASS'}\nevidence: ${out}`);
  process.exitCode = bad.length ? 1 : 0;
} else if (args[0] === '--facts' && args[1]) {
  const sheet = JSON.parse(readFileSync(args[1], 'utf8')) as { subjects: { subject: string; names?: string[]; sources: string[]; facts: { slot: string; unit?: string; value: number | string; tolerance?: number; terms?: string[]; range?: [number, number] }[] }[] };
  const out = evidence('p4b-facts'), rows: { slot: string; want: number | string; got: number | string | null; agreement: string | null; within: boolean }[] = [];
  for (const s of sheet.subjects) {
    const pack = await research({ plan: [{ subject: s.subject, names: s.names, slots: s.facts.map(f => ({ slot: f.slot, unit: f.unit, terms: f.terms, range: f.range, tolerance: f.tolerance })) }], sources: s.sources.map(url => ({ url })) }, path.join(out, 'files'), { extractor: makeExtractor() });
    writeFileSync(path.join(out, `${s.subject}.pack.json`), JSON.stringify(pack, null, 2));
    for (const f of s.facts) {
      const got = pack.facts.find(x => x.slot === f.slot.toLowerCase());
      const tol = f.tolerance ?? (f.slot.endsWith('.count') ? 0 : 0.05);
      // A text fact matches when one wording contains the other, ignoring case and spacing.
      const words = (x: unknown) => String(x).toLowerCase().replace(/\s+/g, ' ').trim();
      const within = !!got && (typeof f.value === 'string' ? words(got.value).includes(words(f.value)) || words(f.value).includes(words(got.value)) : Math.abs(Number(got.value) - f.value) <= tol * Math.abs(f.value) + 1e-9);
      rows.push({ slot: f.slot, want: f.value, got: got?.value ?? null, agreement: got?.agreement ?? null, within });
    }
  }
  const hit = rows.filter(r => r.within).length, pass = hit >= 0.8 * rows.length;
  writeFileSync(path.join(out, 'result.json'), JSON.stringify({ rows, hit, total: rows.length, pass }, null, 2));
  // A wrong value is worse than a gap: it can mislead the build, so the two are told apart.
  for (const r of rows) console.log(`${r.within ? 'ok   ' : r.got === null ? 'GAP  ' : 'WRONG'} ${r.slot.padEnd(36)} want ${r.want} got ${r.got ?? '-'} (${r.agreement ?? 'not found'})`);
  const wrong = rows.filter(r => !r.within && r.got !== null).length;
  console.log(`\n${hit} of ${rows.length} within tolerance with a source (need 80%) · ${wrong} wrong value${wrong === 1 ? '' : 's'}, ${rows.length - hit - wrong} not found · ${pass ? 'PASS' : 'FAIL'}\nevidence: ${out}`);
  process.exitCode = pass ? 0 : 1;
} else if (args[0] === '--questions' && args[1]) {
  const sheet = JSON.parse(readFileSync(args[1], 'utf8')) as { set: Record<string, unknown>; highImpact: string[] };
  const qs = questions(setFields(emptyBrief(), sheet.set));
  const covered = (field: string) => qs.some(q => q.fills.split(', ').some(f => f === field || f.startsWith(field) || field.startsWith(f)));
  const missed = sheet.highImpact.filter(f => !covered(f)), pass = qs.length <= MAX_QUESTIONS && !missed.length;
  for (const q of qs) console.log(`Q [${q.id}] ${q.text} (fills ${q.fills})`);
  console.log(`\n${qs.length} questions (at most ${MAX_QUESTIONS}) · ${sheet.highImpact.length - missed.length} of ${sheet.highImpact.length} high-impact fields covered${missed.length ? ` · missed: ${missed.join(', ')}` : ''} · ${pass ? 'PASS' : 'FAIL'}`);
  process.exitCode = pass ? 0 : 1;
} else {
  console.log('usage: node test/acceptance/research.ts --injection | --facts <sheet.json> | --questions <sheet.json>');
  process.exitCode = 2;
}
