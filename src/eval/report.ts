// The results report (docs/evaluation.md): which hypotheses held, with the
// numbers, the sample sizes and what is still unproven. A hypothesis with too few runs or votes is
// marked "not enough data", never guessed. With twelve briefs and one seed a pilot shows large
// effects only, and the report says so.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { factsGate } from '../host/factcheck.ts';
import { plan as researchPlan, type Pack } from '../host/research.ts';
import type { Facts } from '../page/sense.ts';
import { costOf, type HiddenSheet, type ModelEntry, type Role, type Row } from './matrix.ts';
import { decodePng, similarity } from './png.ts';
import { agreement, outcomes, ratings, share, votable, type Pair, type Vote } from './votes.ts';

export type Mark = 'held' | 'failed' | 'between' | 'not enough data';
export interface Finding { id: string; name: string; mark: Mark; numbers: string; n: string; unproven: string }
/** Fewer outputs or votes than this and a hypothesis is not marked. A guess at a sensible floor. */
export const MIN_N = 6;
const pct = (x: number | null) => (x === null || !Number.isFinite(x) ? 'n/a' : `${(100 * x).toFixed(0)}%`);
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
const judged = (rows: Row[]) => rows.filter(r => r.verdict);

/** M7: how many hidden facts the final scene satisfies, by the facts gate's own comparison. */
export function factAccuracy(facts: Facts, hidden: NonNullable<HiddenSheet[string]['facts']>): { ok: number; total: number } {
  let ok = 0;
  for (const f of hidden) {
    const subject = f.slot.split('.')[0], count = f.slot.endsWith('.count');
    const p = researchPlan([{ subject, slots: [{ slot: f.slot, ...(count ? {} : { unit: f.unit ?? 'm' }), ...(f.tolerance !== undefined ? { tolerance: f.tolerance } : {}) }] }]);
    const pack: Pack = { plan: p, pages: [], records: [], rejected: [], facts: [{ slot: p[0].slot, value: f.value, unit: p[0].unit, agreement: 'user-confirmed', sources: [], values: [f.value] }], gaps: [], retrieved: '', extractor: 'hidden', notes: [] };
    if (factsGate(facts, pack, null).gate.ok) ok++;
  }
  return { ok, total: hidden.length };
}

/** Fact accuracy for every judged output whose brief has hidden facts, keyed by the run's folder. */
export function factScores(rows: Row[], hidden: HiddenSheet | undefined): Map<string, { ok: number; total: number }> {
  const out = new Map<string, { ok: number; total: number }>();
  for (const r of rows) {
    const facts = hidden?.[r.brief]?.facts, file = path.join(r.dir, 'views', 'facts.json');
    if (!facts?.length || !r.verdict) continue;
    // An output that did not run satisfies none of them.
    out.set(r.dir, existsSync(file) ? factAccuracy(JSON.parse(readFileSync(file, 'utf8')) as Facts, facts) : { ok: 0, total: facts.length });
  }
  return out;
}

export function findings(rows: Row[], pairs: Pair[], votes: Vote[], factScores: Map<string, { ok: number; total: number }> = new Map()): Finding[] {
  const out: Finding[] = [], results = outcomes(pairs, votes);
  const of = (condition: string, role?: Role, pre = false) => judged(rows).filter(r => r.condition === condition && r.pre === pre && (!role || r.role === role) && r.run.brief.length > 0);
  const real = new Set(rows.filter(r => r.pre).map(r => r.brief));
  const pilot = (rs: Row[]) => rs.filter(r => !real.has(r.brief));
  const voteMark = (s: ReturnType<typeof share>, hold: number, kill: number): Mark => (s.n < MIN_N ? 'not enough data' : s.share! >= hold ? 'held' : s.share! < kill ? 'failed' : 'between');
  const votesN = (s: ReturnType<typeof share>) => `${s.n} pairs${s.walkovers ? ` (${s.walkovers} decided without a vote because one side did not run)` : ''}${s.n ? `, 95% interval ${pct(s.interval[0])} to ${pct(s.interval[1])}` : ''}`;

  // H1: interpenetration plus floating falls at least 70% from B to D.
  { const rate = (rs: Row[]) => (rs.length ? rs.filter(r => r.verdict!.physical.interpenetration || r.verdict!.physical.floating || !r.verdict!.runs).length / rs.length : NaN);
    const b = pilot(of('B')), d = pilot(of('D')), rb = rate(b), rd = rate(d), fall = rb > 0 ? 1 - rd / rb : NaN;
    out.push({ id: 'H1', name: 'Validity: the SDK, sense and checks cut physical errors', mark: b.length < MIN_N || d.length < MIN_N || !(rb > 0) ? 'not enough data' : fall >= 0.7 ? 'held' : fall < 0.3 ? 'failed' : 'between',
      numbers: `outputs with interpenetration, floating or a failure to run: ${pct(rb)} at B, ${pct(rd)} at D${Number.isFinite(fall) ? `, a fall of ${pct(fall)}` : ''} (holds at 70%, fails under 30%)`, n: `${b.length} outputs at B, ${d.length} at D`,
      unproven: 'D optimises against the same gates the oracle uses, so this measure flatters it by construction; the blind votes are the check on that' }); }
  // H2: the mid-tier model at F wins at least 45% of blind votes against the top model at B.
  { const s = share(pairs, results, 'H2');
    out.push({ id: 'H2', name: 'Gap: a mid-tier model with the full harness competes with the top model on a generic one', mark: voteMark(s, 0.45, 0.3), numbers: `mid-tier at F preferred in ${pct(s.share)} of votes against the top model at B (holds at 45%, fails under 30%)`, n: votesN(s), unproven: 'one seed for each brief; one voter' }); }
  // H3: the spread between top and mid is smaller at F than at B.
  { const b = share(pairs, results, 'H3-B'), f = share(pairs, results, 'H3-F'), enough = b.n >= MIN_N && f.n >= MIN_N;
    out.push({ id: 'H3', name: 'Slope: the harness flattens quality against model strength', mark: !enough ? 'not enough data' : f.share! - 0.5 < b.share! - 0.5 ? 'held' : 'failed', numbers: `top preferred over mid in ${pct(b.share)} of votes at B and ${pct(f.share)} at F (holds if the lead is smaller at F)`, n: `${b.n} pairs at B, ${f.n} at F`, unproven: 'a difference of a few votes is not a finding at this size' }); }
  // H4: E beats D on composition and lighting, with fewer turns to pass the gates.
  { const s = share(pairs, results, 'H4'), turns = (c: string) => mean(pilot(of(c)).map(r => r.run.firstPassingTurn).filter((x): x is number => x !== null)), td = turns('D'), te = turns('E');
    out.push({ id: 'H4', name: 'Hands: solved placement, camera and exposure beat model-chosen numbers', mark: s.n < MIN_N || !Number.isFinite(td) || !Number.isFinite(te) ? 'not enough data' : s.share! > 0.5 && te < td ? 'held' : s.share! <= 0.5 ? 'failed' : 'between',
      numbers: `E preferred for composition and lighting in ${pct(s.share)} of votes; turns to first passing gates: ${Number.isFinite(td) ? td.toFixed(1) : 'n/a'} at D, ${Number.isFinite(te) ? te.toFixed(1) : 'n/a'} at E`, n: votesN(s), unproven: 'turns are counted only for runs that reached passing gates' }); }
  // H5: F beats E in at least 55% of votes at no more than twice the cost.
  { const s = share(pairs, results, 'H5'), cost = (c: string) => mean(pilot(of(c)).map(r => r.run.usage.input + r.run.usage.output)), ratio = cost('F') / cost('E');
    out.push({ id: 'H5', name: 'Critic: the critic protocol earns its cost', mark: s.n < MIN_N || !Number.isFinite(ratio) ? 'not enough data' : s.share! >= 0.55 && ratio <= 2 ? 'held' : 'failed',
      numbers: `F preferred in ${pct(s.share)} of votes against E (needs 55%), at ${Number.isFinite(ratio) ? ratio.toFixed(2) : 'n/a'} times the tokens (needs 2 or less)`, n: votesN(s), unproven: 'tokens stand in for money across models with different prices' }); }
  // H6: a text-only local model at E passes 80% of gates and is within 15 points of the local vision model on hidden checks.
  { const text = pilot(of('E', 'text')), vis = pilot(of('E', 'local'));
    const gateShare = (rs: Row[]) => mean(rs.map(r => { const g = Object.values(r.verdict!.gates); return g.length ? g.filter(Boolean).length / g.length : 0; }));
    const hiddenShare = (rs: Row[]) => { const h = rs.map(r => r.verdict!.hidden).filter((x): x is NonNullable<typeof x> => !!x && x.total > 0); return h.length ? h.reduce((s, x) => s + x.verified, 0) / h.reduce((s, x) => s + x.total, 0) : NaN; };
    const g = gateShare(text), ht = hiddenShare(text), hv = hiddenShare(vis), enough = text.length >= MIN_N && vis.length >= MIN_N && Number.isFinite(ht) && Number.isFinite(hv);
    out.push({ id: 'H6', name: 'Text-only: the text sense carries a model with no vision', mark: !enough ? 'not enough data' : g >= 0.8 && hv - ht <= 0.15 ? 'held' : 'failed',
      numbers: `the text-only model passes ${pct(g)} of gates at E (needs 80%); hidden checks ${pct(ht)} against ${pct(hv)} for the local vision model (needs a gap of 15 points or less)`, n: `${text.length} outputs text-only, ${vis.length} with vision`, unproven: 'needs the hidden checks; two local models stand for their kinds' }); }
  // H7: pre-production raises fact accuracy by 20 points, and votes for realism favour it at 55%.
  { const acc = (pre: boolean) => { const xs = judged(rows).filter(r => r.pre === pre && r.condition === 'E' && real.has(r.brief)).map(r => factScores.get(r.dir)).filter((x): x is { ok: number; total: number } => !!x && x.total > 0); return xs.length ? { share: xs.reduce((s, x) => s + x.ok, 0) / xs.reduce((s, x) => s + x.total, 0), n: xs.length } : { share: NaN, n: 0 }; };
    const off = acc(false), on = acc(true), s = share(pairs, results, 'H7'), rise = on.share - off.share;
    out.push({ id: 'H7', name: 'Brief: clarifying and researching first makes real subjects more accurate', mark: on.n < 3 || off.n < 3 || s.n < MIN_N ? 'not enough data' : rise >= 0.2 && s.share! >= 0.55 ? 'held' : rise <= 0 ? 'failed' : 'between',
      numbers: `hidden facts satisfied: ${pct(off.share)} without pre-production, ${pct(on.share)} with it (needs a rise of 20 points); with it preferred for realism in ${pct(s.share)} of votes (needs 55%)`, n: `${off.n} and ${on.n} outputs with hidden facts; ${s.n} pairs`, unproven: 'three briefs; the stand-in user answers from a sheet' }); }
  // H8: at D and above, at most 10% of finished works from mid-tier and local models show z-fighting.
  { const rs = pilot(judged(rows)).filter(r => ['D', 'E', 'F'].includes(r.condition) && (r.role === 'mid' || r.role === 'local' || r.role === 'text') && r.verdict!.runs), b = pilot(of('B')).filter(r => r.verdict!.runs);
    const rate = (x: Row[]) => (x.length ? x.filter(r => r.verdict!.zfighting).length / x.length : NaN), rd = rate(rs);
    out.push({ id: 'H8', name: 'Z-fighting: the harness brings it to 10% of works or fewer', mark: rs.length < MIN_N ? 'not enough data' : rd <= 0.1 ? 'held' : 'failed',
      numbers: `${pct(rd)} of finished works at D and above show a depth conflict (needs 10% or less); ${pct(rate(b))} at B`, n: `${rs.length} works at D and above, ${b.length} at B`, unproven: 'the oracle\'s own detector; a person scrubbing a sample of works is still needed to estimate what it misses' }); }
  return out;
}

/** M6: mean similarity between different models' pictures of the same brief, by condition. */
export function sameness(rows: Row[]): { condition: string; similarity: number; pairs: number }[] {
  const out: { condition: string; similarity: number; pairs: number }[] = [];
  for (const condition of [...new Set(rows.map(r => r.condition))].sort()) {
    const sims: number[] = [];
    for (const brief of [...new Set(rows.map(r => r.brief))]) {
      const imgs = rows.filter(r => r.condition === condition && r.brief === brief && !r.pre && existsSync(path.join(r.dir, 'views', 'overview.png'))).map(r => { try { return decodePng(readFileSync(path.join(r.dir, 'views', 'overview.png'))); } catch { return null; } }).filter((x): x is NonNullable<typeof x> => !!x);
      for (let i = 0; i < imgs.length; i++) for (let j = i + 1; j < imgs.length; j++) sims.push(similarity(imgs[i], imgs[j]));
    }
    if (sims.length) out.push({ condition, similarity: mean(sims), pairs: sims.length });
  }
  return out;
}

export function reportText(o: { rows: Row[]; pairs: Pair[]; votes: Vote[]; models: ModelEntry[]; factScores?: Map<string, { ok: number; total: number }>; machine?: Vote[]; title?: string; note?: string }): string {
  const fs = findings(o.rows, o.pairs, o.votes, o.factScores), results = outcomes(o.pairs, o.votes), lines: string[] = [];
  const count = (m: Mark) => fs.filter(f => f.mark === m).length;
  lines.push(`# ${o.title ?? 'Armature pilot: results'}`, '', ...(o.note ? [`**${o.note}**`, ''] : []),
    `${count('held')} of ${fs.length} hypotheses held, ${count('failed')} failed, ${count('between')} fell between their lines and ${count('not enough data')} have too little data to mark.`,
    `${o.rows.length} runs, ${o.rows.filter(r => r.verdict).length} judged by the oracle. ${o.pairs.length} pairs: ${votable(o.pairs).filter(p => results.has(p.id)).length} of ${votable(o.pairs).length} voted, ${o.pairs.length - votable(o.pairs).length} decided without a vote because one side did not run.`, '',
    'This is a pilot: twelve briefs and one seed each can show large effects only. Small differences below are not findings.', '', '## Hypotheses', '',
    '| | Hypothesis | Result | Numbers | Sample | Still unproven |', '|---|---|---|---|---|---|');
  for (const f of fs) lines.push(`| ${f.id} | ${f.name} | ${f.mark} | ${f.numbers} | ${f.n} | ${f.unproven} |`);
  lines.push('', '## Physical validity and hidden checks (M1, M2, M8)', '', '| Model | Condition | Outputs | Ran | Interpenetration | Floating | Disconnected | Off screen | Z-fighting | Hidden checks |', '|---|---|---|---|---|---|---|---|---|---|');
  const groups = new Map<string, Row[]>(); for (const r of o.rows) { const k = `${r.model}|${r.condition}${r.pre ? '+pre' : ''}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const sorted = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [k, rs] of sorted) {
    const [model, condition] = k.split('|'), j = rs.filter(r => r.verdict), n = j.length, c = (f: (r: Row) => boolean) => (n ? `${j.filter(f).length}` : '-');
    const h = j.map(r => r.verdict!.hidden).filter((x): x is NonNullable<typeof x> => !!x && x.total > 0);
    lines.push(`| ${model} | ${condition} | ${rs.length} | ${c(r => r.verdict!.runs)} | ${c(r => r.verdict!.physical.interpenetration)} | ${c(r => r.verdict!.physical.floating)} | ${c(r => r.verdict!.physical.disconnected)} | ${c(r => r.verdict!.physical.offscreen)} | ${c(r => r.verdict!.zfighting)} | ${h.length ? `${h.reduce((s, x) => s + x.verified, 0)} of ${h.reduce((s, x) => s + x.total, 0)}` : 'no sheet'} |`);
  }
  lines.push('', '## Cost (M5)', '', 'Tokens in counts every prompt token sent; "from cache" is the part of it served from the prompt cache at the lower price. Dollars use the config\'s prices and are the total for the runs in the row.', '', '| Model | Condition | Runs | Ended passing | Turns | Turns to first pass | Tokens in | From cache | Tokens out | Looks | Minutes | Dollars |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, rs] of sorted) {
    const [model, condition] = k.split('|'), m = (f: (r: Row) => number) => mean(rs.map(f)), first = rs.map(r => r.run.firstPassingTurn).filter((x): x is number => x !== null);
    const price = o.models.find(x => rs[0].role === x.role && x.priceIn !== undefined && x.priceOut !== undefined);
    const dollars = price ? rs.reduce((s, r) => s + costOf(r.run.usage, price)!, 0) : null;
    lines.push(`| ${model} | ${condition} | ${rs.length} | ${rs.filter(r => r.run.ended === 'passing').length} | ${m(r => r.run.usage.turns).toFixed(1)} | ${first.length ? mean(first).toFixed(1) : '-'} | ${Math.round(m(r => r.run.usage.input))} | ${Math.round(m(r => r.run.usage.cacheRead ?? 0))} | ${Math.round(m(r => r.run.usage.output))} | ${m(r => r.run.usage.looks).toFixed(1)} | ${m(r => r.run.usage.minutes).toFixed(1)} | ${dollars === null ? '-' : dollars.toFixed(2)} |`);
  }
  const rt = ratings(o.pairs, results);
  if (rt.length) { lines.push('', '## Blind preference (M3)', '', 'Ratings fitted to every voted pair (a gap of 1 is odds of about 2.7 to 1). Only pairs the hypotheses need were voted, so the ratings are a summary, not a full ranking.', '', '| Entry | Rating | Votes |', '|---|---|---|'); for (const r of rt) lines.push(`| ${r.name} | ${r.rating.toFixed(2)} | ${r.games} |`); }
  if (o.machine?.length) {
    const ag = agreement(o.pairs, o.votes, o.machine), mr = outcomes(o.pairs, o.machine);
    lines.push('', '## Machine preference (M4)', '', `A model judged ${votable(o.pairs).filter(p => mr.has(p.id)).length} of the ${votable(o.pairs).length} pairs, each in both orders; a side counts only when chosen in both. ${ag.n ? `It agrees with the person on ${ag.agree} of the ${ag.n} pairs both voted (${pct(ag.share)}).` : 'No pair has both a person\'s vote and the machine\'s yet, so their agreement is not known.'} It is a secondary measure: vision models agree with people only moderately.`, '', '| Hypothesis | Expected side preferred | Pairs |', '|---|---|---|');
    for (const h of ['H2', 'H3-B', 'H3-F', 'H4', 'H5', 'H7']) { const s = share(o.pairs, mr, h); if (s.n) lines.push(`| ${h} | ${pct(s.share)} | ${s.n} |`); }
  }
  const sm = sameness(o.rows);
  if (sm.length) { lines.push('', '## Sameness (M6)', '', 'Mean similarity between different models\' pictures of the same brief (correlation of brightness on a 32 by 32 grid; a crude measure of layout and tone).', '', '| Condition | Similarity | Pairs |', '|---|---|---|'); for (const s of sm) lines.push(`| ${s.condition} | ${s.similarity.toFixed(2)} | ${s.pairs} |`); }
  const lost = o.rows.filter(r => r.verdict && (!r.verdict.runs || r.run.ended !== 'passing'));
  lines.push('', '## Runs that did not end passing', '', lost.length ? lost.slice(0, 60).map(r => `- ${r.brief} · ${r.model} · ${r.condition}${r.pre ? ' +pre' : ''}: ${r.run.stop}${r.verdict!.runs ? `, fails ${r.verdict!.failing.join(', ') || 'nothing the oracle measures'}` : `, did not run (${(r.verdict!.error ?? '').slice(0, 120)})`}`).join('\n') : 'None.',
    '', '## Not measured here', '', ...(o.machine?.length ? [] : ['- M4, a second judge from a different model family on the same pairs: not run.']), '- A person scrubbing a sample of works for z-fighting the detector misses (part of M8).', '- Outside benchmarks (eval plan, section 8).', '');
  return lines.join('\n');
}
