// Research with quarantined extraction.
// Sources are links the host agent found, page text it fetched, or the user's files. The harness
// fetches links itself (fetch.ts), reduces pages to visible text and drops sentences addressed to a
// model (pagetext.ts), extracts numbers with a deterministic extractor, validates every record
// against the page, and works out agreement. The builder gets slot, value, unit, agreement and
// link: never page text, never quotes.
import { readFileSync, realpathSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { getPage, siteOf } from './fetch.ts';
import { htmlToText, sanitize, addressed } from './pagetext.ts';
import { unitOf, convert, NUMBER_WORDS, NUM, parseNumber, UNIT_NAMES, SHORT_UNITS, type Kind } from './units.ts';

export { htmlToText, sanitize } from './pagetext.ts';
export { privateAddress } from './fetch.ts';
export { convert, unitOf } from './units.ts';
export type { Kind } from './units.ts';

export interface Slot { slot: string; unit: string; kind: Kind; terms: string[]; part: string | null; range: [number, number]; tolerance: number; names: string[] }
export interface SourceIn { url?: string; text?: string; file?: string }
/** `site` is what counts as one source (all files of the user's count as one); `supplied` marks text the builder handed over, which the
 * harness cannot tie to its link. */
export interface Page { id: string; url: string; host: string; site: string; supplied: boolean; ok: boolean; error?: string; text: string; dropped: number; bytes: number }
/** `strength` says how the value is tied to the slot: a table row labelled with its term, a
 * sentence that names the subject or part, or neither (weak). `others` lists other values the
 * same page gives for the slot. */
export interface FactRecord { slot: string; value: number | string; unit: string; raw: string; quote: string; url: string; strength?: 'row' | 'named' | 'weak'; others?: number[] }
export type Agreement = 'two-sources' | 'single-source' | 'conflict' | 'ambiguous' | 'user-confirmed';
export interface Fact { slot: string; value: number | string; unit: string; agreement: Agreement; sources: string[]; values: (number | string)[] }
export interface Pack { plan: Slot[]; pages: Omit<Page, 'text'>[]; records: FactRecord[]; rejected: { record: Partial<FactRecord>; why: string }[]; facts: Fact[]; gaps: string[]; retrieved: string; extractor: string; notes: string[]; usage?: Usage }
export interface Usage { model: string; calls: number; inputTokens: number; outputTokens: number; cached?: number }
/** An extractor reads one sanitised page and returns candidate records for the host to validate.
 * `notes` and `usage` report what it could not do and what it cost. */
export interface Extractor { name: string; run(slots: Slot[], page: Page): Promise<unknown[]> | unknown[]; notes: string[]; usage?: Usage }

/** The total is under eight pages' worth, so it can bind. */
export const LIMITS = { pages: 8, totalMs: 60_000, pageMs: 15_000, bytes: 2 * 2 ** 20, quote: 200, lines: 20_000 };
/** Measures the facts gate compares on the scene; other kinds are notes. */
export const SCENE_MEASURES = ['height', 'length', 'width', 'depth', 'diameter', 'span'];
const fail = (msg: string): never => { throw new Error(msg); };

// ---------- the plan ----------
const TERMS: Record<string, string[]> = {
  height: ['height', 'tall', 'high'], length: ['length', 'long'], width: ['width', 'wide'], depth: ['depth', 'deep'],
  diameter: ['diameter', 'across'], span: ['span', 'wingspan'], mass: ['mass', 'weight', 'weighs'], count: ['number of'],
};
const ALL_TERMS = [...new Set(Object.values(TERMS).flat().filter(t => t !== 'number of'))];
/** Plausible values when the plan gives no range, in base units (metres, kilograms): they drop
 * misreadings such as a year taken for a count. */
const DEFAULT_RANGE: Record<Kind, [number, number]> = { length: [0.0005, 20_000], mass: [0.000001, 1e9], count: [0, 1000], time: [0, 1e7], angle: [0, 360], text: [0, 1] };

/** A plan names fact slots per subject: { subject, names?, slots: [{ slot, unit, terms?, range?, tolerance? }] }.
 * A slot is `<subject>.<part>.<measure>`; `overall` is the whole subject. `names` are the words a
 * page uses for the subject ("747", "jumbo jet"); its id is always one of them. */
export function plan(input: unknown): Slot[] {
  if (!Array.isArray(input) || !input.length) fail('research plan: give [{ subject, slots: [{ slot, unit }] }]');
  const out: Slot[] = [];
  for (const p of input as Record<string, unknown>[]) {
    const subject = String(p?.subject ?? '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9-]*$/.test(subject)) fail(`research plan: subject "${String(p?.subject)}" must be a subject id from the brief`);
    if (!Array.isArray(p.slots) || !p.slots.length) fail(`research plan for ${subject}: give at least one slot`);
    const names = [...new Set([...subject.split('-').filter(w => w.length > 2), ...(Array.isArray(p.names) ? (p.names as unknown[]).slice(0, 8).map(n => String(n).toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().slice(0, 40)).filter(n => n.length > 1) : [])])];
    for (const s of p.slots as Record<string, unknown>[]) {
      const slot = String(s?.slot ?? '').trim().toLowerCase();
      const m = /^([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)$/.exec(slot);
      if (!m || m[1] !== subject) fail(`research slot "${slot}": write it as ${subject}.<part>.<measure>, such as ${subject}.overall.height`);
      const measure = m![3], count = measure === 'count', text = String(s.unit ?? '').trim() === 'text';
      const u = count ? { kind: 'count' as Kind, to: 1, canon: '' } : text ? { kind: 'text' as Kind, to: 1, canon: 'text' } : unitOf(String(s.unit ?? ''));
      if (!u) fail(`research slot ${slot}: unit "${String(s.unit)}" is not one of ${SHORT_UNITS.join(', ')}, or text for a fact in words (a material, a colour)`);
      const terms = Array.isArray(s.terms) && s.terms.length ? (s.terms as unknown[]).slice(0, 8).map(t => String(t).toLowerCase().slice(0, 40)) : TERMS[measure] ?? [measure.replace(/-/g, ' ')];
      const base = DEFAULT_RANGE[u!.kind];
      const range = Array.isArray(s.range) && s.range.length === 2 ? [Number(s.range[0]), Number(s.range[1])] as [number, number] : [base[0] / u!.to, base[1] / u!.to] as [number, number];
      const tolerance = s.tolerance === undefined ? (count ? 0 : 0.05) : Number(s.tolerance);
      // A tolerance wide enough to pass any scene would make the check mean nothing.
      if (!(range[0] < range[1]) || !(tolerance >= 0 && tolerance <= 0.25)) fail(`research slot ${slot}: range must be [low, high] and tolerance a fraction from 0 to 0.25`);
      // The unit is stored in its short form, so every reader of the plan sees the same spelling.
      out.push({ slot, unit: u!.canon, kind: u!.kind, terms, part: m![2] === 'overall' ? null : m![2].replace(/-/g, ' '), range, tolerance, names });
    }
  }
  return out;
}

/** Fetch or read every source, within the limits. A file must lie inside `filesRoot`. */
export async function load(sources: SourceIn[], filesRoot: string, opts: { allowPrivate?: boolean } = {}): Promise<Page[]> {
  if (!Array.isArray(sources) || !sources.length) fail('research: give sources: [{ url }, { url, text }, or { file }]');
  if (sources.length > LIMITS.pages) fail(`research: at most ${LIMITS.pages} sources per call`);
  const started = Date.now(), out: Page[] = [];
  for (const [i, s] of sources.entries()) {
    const id = `source-${i + 1}`;
    try {
      if (Date.now() - started > LIMITS.totalMs) throw new Error('skipped: the research time budget is spent');
      if (s.file) {
        const name = String(s.file).slice(0, 200), shown = `file:${path.basename(name)}`;
        // Refused from the path alone, before the disk is touched: an answer must not reveal
        // whether a file elsewhere on the machine exists.
        const root = realpathSync(filesRoot), wanted = path.resolve(root, name);
        if (!wanted.startsWith(root + path.sep)) throw new Error('a file must be inside the session\'s references folder');
        let f: string; try { f = realpathSync(wanted); } catch { throw new Error('no such file in the references folder'); }
        if (!f.startsWith(root + path.sep)) throw new Error('a file must be inside the session\'s references folder');
        let raw: string; try { raw = readFileSync(f, 'utf8').slice(0, LIMITS.bytes); } catch { throw new Error('the file could not be read'); }
        out.push({ id, url: shown, host: shown, site: shown, supplied: false, ok: true, bytes: raw.length, ...sanitize(/\.html?$/i.test(f) ? htmlToText(raw) : raw) });
        continue;
      }
      const url = new URL(String(s.url ?? ''));
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('only http and https links');
      const host = url.hostname.replace(/^www\./, ''), site = siteOf(host);
      if (typeof s.text === 'string') { const t = s.text.slice(0, LIMITS.bytes); out.push({ id, url: url.href, host, site, supplied: true, ok: true, bytes: t.length, ...sanitize(/<[a-z!\/]/i.test(t) ? htmlToText(t) : t) }); continue; }
      const got = await getPage(url.href, { timeoutMs: LIMITS.pageMs, maxBytes: LIMITS.bytes, allowPrivate: opts.allowPrivate });
      out.push({ id, url: url.href, host, site, supplied: false, ok: true, bytes: got.bytes, ...sanitize(got.type === 'text/plain' ? got.body : htmlToText(got.body)) });
    } catch (e) {
      const url = s.file ? `file:${path.basename(String(s.file))}` : String(s.url ?? '').slice(0, 300);
      // Only the harness's own messages reach the builder; anything else is a plain "could not be read".
      const msg = String((e as Error).message ?? e), known = /^(only http|links |redirected \(HTTP \d{3}\)|HTTP \d{3}$|not a text page|timed out|could not be fetched|the page |a file must|no such file|the file could|skipped:)/.test(msg);
      out.push({ id, url, host: url, site: url, supplied: false, ok: false, error: known ? msg.slice(0, 160) : (e as Error).name === 'TypeError' ? 'not a link' : 'could not be read', text: '', dropped: 0, bytes: 0 });
    }
  }
  return out;
}

// ---------- the deterministic extractor ----------
const UNIT_ALT = UNIT_NAMES.filter(u => u !== '°').map(u => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
/** A number and a unit; the unit must end there (not m², m/s, mph). */
const QTY = new RegExp(`${NUM}[ \\u00a0\\u2009]?(${UNIT_ALT}|°)(?![a-z0-9²³/^])`, 'gi');
/** Feet and inches written as one length: 5 ft 11 in, 5' 11", 5′ 11″. */
const FT_IN = /(\d{1,4})[ \u00a0]?(?:ft|feet|foot|′|')[ \u00a0]?(\d{1,2}(?:\.\d+)?)[ \u00a0]?(?:inches|inch|in\b|″|"|'')/gi;
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plural = (w: string) => [...new Set([w, `${w}s`, `${w}es`, w.replace(/y$/, 'ies')])];
const wordRe = (words: string[]) => new RegExp(`(?<![a-z0-9])(?:${words.map(esc).join('|')})(?![a-z0-9])`, 'gi');
const has = (seg: string, words: string[]) => words.length > 0 && wordRe(words).test(seg);
/** Sentences that compare with something else ("taller than the 300 m tower") state another thing's size. */
const COMPARES = /\b(than|twice|thrice|half|double|triple|times (?:as|the)|as (?:tall|long|wide|high|deep|heavy|big|large|small) as|compared (?:with|to)|versus|vs\.?)\b/i;

interface Quantity { value: number; raw: string; index: number; end: number }
/** Every quantity of the slot's kind in a segment, in the slot's unit. A measurement followed by
 * its own conversion ("100 feet (30 m)") is one quantity; a range ("20 to 30 m") is none, and
 * `ranges` counts those. */
function quantities(seg: string, sl: Slot): { list: Quantity[]; ranges: number } {
  const found: Quantity[] = [], taken: [number, number][] = [];
  let ranges = 0;
  if (sl.kind === 'length') for (const m of seg.matchAll(FT_IN)) {
    const v = convert(Number(m[1]) * 0.3048 + Number(m[2]) * 0.0254, 'm', sl.unit); if (v === null) continue;
    found.push({ value: v, raw: m[0], index: m.index!, end: m.index! + m[0].length }); taken.push([m.index!, m.index! + m[0].length]);
  }
  for (const m of seg.matchAll(QTY)) {
    const at = m.index!, end = at + m[0].length;
    if (taken.some(([a, b]) => at < b && end > a)) continue;
    const v = convert(parseNumber(m[1]), m[2], sl.unit); if (v === null) continue;
    const before = seg.slice(Math.max(0, at - 24), at);
    if (/\b(?:sq\.?|square|cubic|cu\.?)\s*$/i.test(before) || /^\s*(?:per\b|\/)/i.test(seg.slice(end, end + 6))) continue;
    // "20 to 30 m", "20-30 m", "between 20 and 30 m": the first number has no unit of its own.
    if (/\d[ \u00a0]?(?:-|–|—|to|and|or)[ \u00a0]?$/i.test(before) && !/[a-z°′″'"][ \u00a0]?(?:-|–|—|to|and|or)[ \u00a0]?$/i.test(before)) { ranges++; continue; }
    found.push({ value: v, raw: m[0], index: at, end });
  }
  found.sort((a, b) => a.index - b.index);
  // Fold a conversion into the measurement before it: adjacent, within 3%.
  const list: Quantity[] = [];
  for (const q of found) {
    const prev = list.at(-1);
    if (prev && q.index - prev.end <= 6 && /^[\s(,;\/]*(?:or\s)?$/i.test(seg.slice(prev.end, q.index)) && Math.abs(q.value - prev.value) <= 0.03 * Math.max(Math.abs(q.value), Math.abs(prev.value))) { prev.end = q.end; continue; }
    list.push({ ...q });
  }
  return { list, ranges };
}

/** Lines that are table rows, labelled lines, or sentences. A specification list writes
 * "Length: 68.6 m" where a table writes "Length | 68.6 m": both are a label and its value. A short
 * line with no number above a run of rows ("Height", then "Tip | 330 m", "Top floor | 276 m") is
 * their heading, and labels them too. */
/** `seg` is the line as the page has it (a record quotes it); `cells` are its label and values. */
interface Segment { seg: string; row: boolean; lower: string; heading: string; cells: string[]; colon?: boolean }
function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let heading = '';
  for (const line of text.split('\n', LIMITS.lines)) {
    const labelled = /^([^:|.!?]{2,48}):\s+(\S.*)$/.exec(line);
    if (line.includes(' | ')) { out.push({ seg: line, row: true, lower: line.toLowerCase(), heading, cells: line.split(' | ') }); continue; }
    if (labelled && labelled[1].split(/\s+/).length <= 6) { out.push({ seg: line, row: true, lower: line.toLowerCase(), heading: '', cells: [labelled[1], labelled[2]], colon: true }); continue; }
    heading = line.length <= 40 && !/[\d.!?]/.test(line) ? line.toLowerCase() : '';
    for (const s of line.split(/(?<=[.!?])\s+(?=[A-Z0-9])/)) if (s.trim()) out.push({ seg: s.trim(), row: false, lower: s.toLowerCase(), heading: '', cells: [] });
  }
  return out;
}

interface Candidate { value: number; raw: string; seg: string }
const COUNT_WORDS = Object.keys(NUMBER_WORDS).join('|');

/** Values for one slot from a table row: the cell that names the slot's term is the label, and the
 * values are in it or in the cells after it, up to the next label. */
function fromRow(seg: string, cells: string[], sl: Slot, partWords: string[], heading = ''): Candidate[] {
  const out: Candidate[] = [];
  if (sl.kind === 'count') {
    const label = cells.findIndex(c => has(c, partWords) && c.length <= 60);
    if (label < 0) return out;
    for (let k = label; k < cells.length && k <= label + 4; k++) {
      const m = new RegExp(`^\\s*(?:[a-z ]{0,20}[:=]\\s*)?(\\d{1,4}|${COUNT_WORDS})(?![\\d.,-])(?:\\s*[×x]\\s|\\s|$)`, 'i').exec(k === label ? cells[k].replace(wordRe([...partWords, 'number of', 'no. of', 'count']), ' ').trim() : cells[k]);
      if (m) { out.push({ value: /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()], raw: m[1], seg }); if (k > label) break; }
      else if (k > label && /[a-z]/i.test(cells[k]) && !/\d/.test(cells[k])) break;
    }
    return out;
  }
  let label = cells.findIndex(c => has(c, sl.terms) && c.length <= 80);
  // Under a heading that names the term, each row's first cell is a label of its own.
  if (label < 0 && heading && has(heading, sl.terms)) label = 0;
  if (label < 0 || (partWords.length && !has(seg, partWords))) return out;
  for (let k = label; k < cells.length; k++) {
    const q = quantities(cells[k], sl).list;
    // The next cell with words and no quantity of any kind is another label: stop there.
    if (k > label && !q.length && /[a-z]{3,}/i.test(cells[k]) && !/\d/.test(cells[k])) break;
    for (const c of q) out.push({ value: c.value, raw: c.raw, seg });
  }
  return out;
}

/** Values for one slot from a sentence. Each quantity belongs to the measure word nearest it, so
 * "a diameter of 6 m, and the cottage is 12 m long" gives the diameter 6 only. */
function fromSentence(seg: string, sl: Slot, partWords: string[]): { cands: Candidate[]; unsure: boolean } {
  if (sl.kind === 'count') {
    if (!has(seg, partWords)) return { cands: [], unsure: false };
    const cands: Candidate[] = [], parts = partWords.map(esc).join('|');
    // "four engines", "4 Pratt & Whitney engines", "number of lamps: 3". A figure after a name
    // ("Boeing 747 engines", "Model 3 wheels") is a designation, not a count.
    const before = new RegExp(`(?<![\\w.,-])(\\d{1,4}|${COUNT_WORDS})(?![\\d.,-]|\\s*(?:${UNIT_ALT})\\b)((?:\\s+(?!\\d)(?!(?:and|or|of|in|the|${COUNT_WORDS})\\b)[\\w&'’-]+){0,4})\\s+(?:${parts})(?![a-z0-9])`, 'gi');
    for (const m of seg.matchAll(before)) {
      const digits = /^\d+$/.test(m[1]), prev = /([A-Za-z][\w-]*)\s+$/.exec(seg.slice(0, m.index!))?.[1];
      // A capitalised word before a figure makes it a name ("Boeing 747", "Model 3"), unless that word only opens the sentence.
      if (digits && prev && /^[A-Z]/.test(prev) && !/^(The|Its|It|A|An|This|That|These|Those|Their|Each|All|Both|With|Has|Have|Had|Uses|Using|By|On|Of|For|And)$/.test(prev)) continue;
      cands.push({ value: digits ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()], raw: m[1], seg });
    }
    const after = new RegExp(`(?:number of|count of|no\\. of)\\s+(?:[\\w-]+\\s+){0,2}(?:${parts})(?![a-z0-9])[^.\\d]{0,24}?(?<![\\w.,-])(\\d{1,4}|${COUNT_WORDS})(?![\\d.,-])`, 'gi');
    for (const m of seg.matchAll(after)) cands.push({ value: /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()], raw: m[1], seg });
    return { cands, unsure: false };
  }
  if (!has(seg, sl.terms) || (partWords.length > 0 && !has(seg, partWords))) return { cands: [], unsure: false };
  if (COMPARES.test(seg)) return { cands: [], unsure: true };
  const { list, ranges } = quantities(seg, sl);
  const lower = seg.toLowerCase(), marks: { at: number; mine: boolean }[] = [];
  for (const m of lower.matchAll(wordRe([...new Set([...ALL_TERMS, ...sl.terms])]))) marks.push({ at: m.index!, mine: sl.terms.includes(m[0]) });
  const cands: Candidate[] = [];
  for (const q of list) {
    let best: { d: number; mine: boolean } | null = null;
    for (const k of marks) { const d = k.at >= q.end ? k.at - q.end : q.index >= k.at ? q.index - k.at : 0; if (!best || d < best.d || (d === best.d && k.mine)) best = { d, mine: k.mine }; }
    if (best?.mine) cands.push({ value: q.value, raw: q.raw, seg });
  }
  return { cands, unsure: ranges > 0 };
}

/** One record per slot per page, if the page states it. A table row labelled with the slot's term
 * is preferred to a sentence that names the subject, and that to any other sentence. When the
 * chosen kind of evidence gives several different values, the record says so (`others`) and can
 * never become a check. */
export function extract(slots: Slot[], page: Page): FactRecord[] {
  const segs = segments(page.text), out: FactRecord[] = [];
  for (const sl of slots) {
    if (sl.kind === 'text') continue; // text facts need a reader (the model extractor)
    const partWords = sl.part ? plural(sl.part) : [];
    const tiers: Record<'row' | 'named' | 'weak', Candidate[]> = { row: [], named: [], weak: [] };
    // A cheap test first: most lines name neither the slot's term nor its part.
    const needTerm = sl.kind === 'count' ? [] : sl.terms, needPart = partWords.length ? [sl.part!] : [];
    for (const { seg, row, lower, heading, cells, colon } of segs) {
      if (seg.length > 2000 || (needTerm.length && !needTerm.some(t => lower.includes(t) || heading.includes(t))) || (needPart.length && !needPart.some(t => lower.includes(t)))) continue;
      const inRange = (c: Candidate) => c.value >= sl.range[0] && c.value <= sl.range[1];
      // "Height: 42 m" is a label and its value; "The keeper said: it is 99 m tall" is a sentence with a colon.
      const isLabel = !colon || (sl.kind === 'count' ? has(cells[0], partWords) : has(cells[0], sl.terms));
      if (row && isLabel) { tiers.row.push(...fromRow(seg, cells, sl, partWords, heading).filter(inRange)); continue; }
      const { cands } = fromSentence(seg, sl, partWords), ok = cands.filter(inRange);
      if (!ok.length) continue;
      // A part's own word in the sentence ties the value to the part; the whole subject needs its name.
      tiers[sl.part || sl.kind === 'count' || has(seg, sl.names) ? 'named' : 'weak'].push(...ok);
    }
    const strength = tiers.row.length ? 'row' : tiers.named.length ? 'named' : tiers.weak.length ? 'weak' : null;
    if (!strength) continue;
    const cands = tiers[strength], first = cands[0];
    const same = (a: number, b: number) => (sl.kind === 'count' ? a === b : Math.abs(a - b) <= Math.max(sl.tolerance, 0.02) * Math.max(Math.abs(a), Math.abs(b)) + 1e-12);
    const others: number[] = [];
    for (const c of cands) if (!same(c.value, first.value) && !others.some(o => same(o, c.value))) others.push(+c.value.toPrecision(6));
    out.push({ slot: sl.slot, value: first.value, unit: sl.unit, raw: first.raw, quote: quoteAround(first.seg, first.raw), url: page.url, strength, ...(others.length ? { others: others.slice(0, 5) } : {}) });
  }
  return out;
}
function quoteAround(seg: string, raw: string): string {
  if (seg.length <= LIMITS.quote) return seg;
  const i = Math.max(0, seg.indexOf(raw) - 80);
  return seg.slice(i, i + LIMITS.quote);
}

// ---------- validation and agreement ----------
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** A quote this long, word for word the same on two sites, is taken as one text copied (a rule of thumb: short label lines such as "Height: 324 m" do coincide). */
const COPY_LENGTH = 40;
/** The value a quantity as written stands for, in the slot's unit (null if it is not one). Used
 * for every extractor's records, so a model never supplies a number the host cannot check. */
export function valueOfRaw(sl: Slot, raw: string): number | null {
  const t = raw.trim();
  if (sl.kind === 'count') return /^\d{1,6}$/.test(t) ? Number(t) : NUMBER_WORDS[t.toLowerCase()] ?? null;
  const pair = new RegExp(`^${FT_IN.source}$`, 'i').exec(t);
  if (pair && sl.kind === 'length') return convert(Number(pair[1]) * 0.3048 + Number(pair[2]) * 0.0254, 'm', sl.unit);
  const m = new RegExp(`^${NUM}[ \\u00a0\\u2009]?(${UNIT_ALT}|°)\\.?$`, 'i').exec(t);
  return m ? convert(parseNumber(m[1]), m[2], sl.unit) : null;
}
/** Whether `raw` stands in the quote as written, not inside a longer number or word ("42" in "42.5"). */
const stands = (quote: string, raw: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?<!\\d[.,])${esc(norm(raw))}(?![\\p{L}\\p{N}])(?![.,]\\d)`, 'u').test(norm(quote));

/** Every record, from any extractor, must name a planned slot, convert to its unit, sit inside its
 * range, quote the page verbatim (at most 200 characters), and contain its raw quantity in the quote,
 * which must convert to the value. Anything else is rejected with the reason. */
export function validate(records: unknown[], slots: Slot[], pages: Page[]): { ok: FactRecord[]; rejected: Pack['rejected'] } {
  const ok: FactRecord[] = [], rejected: Pack['rejected'] = [];
  const bySlot = new Map(slots.map(s => [s.slot, s])), byUrl = new Map(pages.filter(p => p.ok).map(p => [p.url, norm(p.text)]));
  for (const r0 of records) {
    const r = r0 as Partial<FactRecord>, no = (why: string) => rejected.push({ record: { slot: String(r?.slot ?? '').slice(0, 80), value: Number(r?.value), url: String(r?.url ?? '').slice(0, 200) }, why });
    const sl = bySlot.get(String(r?.slot ?? ''));
    if (!sl) { no('slot not in the plan'); continue; }
    const page = byUrl.get(String(r.url ?? '')), quote = String(r.quote ?? '');
    if (sl.kind === 'text') {
      // A text value is one to three plain words from the quote: letters, spaces and hyphens only,
      // so it cannot carry a link, a sentence or an instruction.
      const v = String(r.value ?? '').trim();
      if (!v || v.length > 30 || v.split(/\s+/).length > 3) { no('text value must be 1 to 3 words, at most 30 characters'); continue; }
      if (!/^[\p{L}][\p{L} -]*$/u.test(v) || addressed(v)) { no('text value has characters or wording a plain fact does not'); continue; }
      if (page === undefined) { no('url is not one of the sources read'); continue; }
      if (!quote || quote.length > LIMITS.quote) { no(`quote missing or over ${LIMITS.quote} characters`); continue; }
      if (!page.includes(norm(quote))) { no('quote does not appear in the page'); continue; }
      if (!stands(quote, v)) { no('the value is not in the quote'); continue; }
      ok.push({ slot: sl.slot, value: v, unit: 'text', raw: v, quote, url: String(r.url) });
      continue;
    }
    if (typeof r.value !== 'number' || !Number.isFinite(r.value)) { no('value is not a number'); continue; }
    if (r.value < sl.range[0] || r.value > sl.range[1]) { no(`value outside the slot's range ${+sl.range[0].toPrecision(4)} to ${+sl.range[1].toPrecision(4)}`); continue; }
    if (page === undefined) { no('url is not one of the sources read'); continue; }
    if (!quote || quote.length > LIMITS.quote) { no(`quote missing or over ${LIMITS.quote} characters`); continue; }
    if (!page.includes(norm(quote))) { no('quote does not appear in the page'); continue; }
    const raw = String(r.raw ?? '');
    if (!raw || !stands(quote, raw)) { no('the quantity is not in the quote'); continue; }
    const back = valueOfRaw(sl, raw);
    if (back === null || !Number.isFinite(back) || Math.abs(back - r.value) > 1e-6 * Math.max(1, Math.abs(r.value))) { no('the quantity in the quote does not give the value'); continue; }
    const strength = r.strength === 'row' || r.strength === 'named' || r.strength === 'weak' ? r.strength : undefined;
    const others = Array.isArray(r.others) ? r.others.filter(x => typeof x === 'number' && Number.isFinite(x)).slice(0, 5) : [];
    ok.push({ slot: sl.slot, value: r.value, unit: sl.unit, raw, quote, url: String(r.url), ...(strength ? { strength } : {}), ...(others.length ? { others } : {}) });
  }
  return { ok, rejected };
}

/** Agreement per slot. `two-sources` needs agreeing records from two
 * independent sources, each tied to the slot (not weak) and unambiguous on its page. Independent
 * means: two pages the harness fetched itself on two sites, or one such page and a file of the
 * user's. Text the builder hands over never adds to agreement, whatever link it names (the harness
 * cannot tell a pasted copy of a page from another site); all the user's files are one source; and
 * the same long sentence on two sites is one source (a copy). A page that gives several values is
 * `ambiguous`; sites that disagree are a `conflict`; anything else is `single-source`. */
export function agree(slots: Slot[], records: FactRecord[], pages: Page[], confirmed: Record<string, number | string> = {}): { facts: Fact[]; gaps: string[] } {
  const pageOf = new Map(pages.map(p => [p.url, p])), facts: Fact[] = [], gaps: string[] = [];
  const isSupplied = (r: FactRecord) => !!pageOf.get(r.url)?.supplied;
  const siteKey = (r: FactRecord) => { const p = pageOf.get(r.url); return !p ? r.url : p.supplied ? 'supplied by the builder' : p.url.startsWith('file:') ? 'files of the user' : p.site; };
  // How many independent sources a group of agreeing records stands on.
  const independent = (g: FactRecord[]): FactRecord[] => { const quotes = new Set<string>(), out: FactRecord[] = []; for (const r of g) { if (isSupplied(r)) continue; const q = norm(r.quote); if (q.length >= COPY_LENGTH && quotes.has(q)) continue; quotes.add(q); out.push(r); } return out; };
  for (const sl of slots) {
    if (confirmed[sl.slot] !== undefined) { facts.push({ slot: sl.slot, value: confirmed[sl.slot], unit: sl.unit, agreement: 'user-confirmed', sources: ['user'], values: [confirmed[sl.slot]] }); continue; }
    // One value per site: the first record from it.
    const perSite = new Map<string, FactRecord>();
    for (const r of records) if (r.slot === sl.slot && !perSite.has(siteKey(r))) perSite.set(siteKey(r), r);
    const rs = [...perSite.values()];
    if (!rs.length) { gaps.push(sl.slot); continue; }
    const close = (a: number | string, b: number | string) => (sl.kind === 'text' ? norm(String(a)) === norm(String(b)) : sl.kind === 'count' ? a === b : Math.abs(Number(a) - Number(b)) <= sl.tolerance * Math.max(Math.abs(Number(a)), Math.abs(Number(b))) + 1e-9);
    const firm = rs.filter(r => r.strength !== 'weak' && !r.others?.length);
    // The largest group of mutually agreeing firm values decides.
    let group: FactRecord[] = [];
    for (const r of firm) { const g = firm.filter(q => close(q.value, r.value)); if (g.length > group.length) group = g; }
    const standing = independent(group);
    const unsure = rs.find(r => r.others?.length), differ = (list: FactRecord[]) => list.length >= 2 && !list.every(r => close(r.value, list[0].value));
    let agreement: Agreement, shown: FactRecord[];
    if (standing.length >= 2) { agreement = 'two-sources'; shown = standing; }
    else if (differ(firm)) { agreement = 'conflict'; shown = firm; }
    // A single source is shown from a page the harness read itself, if there is one.
    else if (firm.length) { agreement = 'single-source'; shown = [firm.find(r => !isSupplied(r)) ?? firm[0]]; }
    else if (unsure) { agreement = 'ambiguous'; shown = [unsure]; }
    else if (differ(rs)) { agreement = 'conflict'; shown = rs; }
    else { agreement = 'single-source'; shown = [rs[0]]; }
    const mean = sl.kind === 'text' ? 0 : shown.reduce((s, r) => s + Number(r.value), 0) / shown.length;
    const value = sl.kind === 'text' || agreement !== 'two-sources' ? shown[0].value : sl.kind === 'count' ? Math.round(mean) : +mean.toPrecision(6);
    const values = agreement === 'ambiguous' ? [unsure!.value, ...unsure!.others!] : shown.map(r => r.value);
    facts.push({ slot: sl.slot, value: typeof value === 'number' ? +value.toPrecision(6) : value, unit: sl.unit, agreement, sources: shown.map(r => r.url), values });
  }
  return { facts, gaps };
}

/** Plan, load, extract, validate, agree: the whole call. `extractor` lets an approved model-based
 * extractor be plugged in; it receives sanitised page text and nothing else. */
export const rulesExtractor = (): Extractor => ({ name: 'deterministic', run: extract, notes: [] });

export async function research(input: { plan: unknown; sources: SourceIn[]; confirm?: Record<string, number | string> }, filesRoot: string, opts: { extractor?: Extractor; allowPrivate?: boolean } = {}): Promise<Pack> {
  const slots = plan(input.plan);
  // File sources are confined to the session's references folder, created if missing; never the
  // working directory (which holds the repository and could hold secrets).
  mkdirSync(filesRoot, { recursive: true });
  const pages = await load(input.sources, filesRoot, { allowPrivate: opts.allowPrivate });
  const ex = opts.extractor ?? rulesExtractor(), raw: unknown[] = [];
  for (const p of pages) if (p.ok) {
    try { raw.push(...await ex.run(slots, p)); }
    catch (e) { ex.notes.push(`${p.url.slice(0, 100)}: the extractor failed (${String((e as Error).message ?? e).split('\n')[0].replace(/[^\x20-\x7e]/g, ' ').slice(0, 160)})`); }
  }
  const { ok, rejected } = validate(raw, slots, pages);
  const confirm: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(input.confirm ?? {})) {
    const sl = slots.find(s => s.slot === k); if (!sl) fail(`confirm: "${k}" is not a planned slot`);
    if (sl!.kind === 'text' ? typeof v !== 'string' || !v.trim() : typeof v !== 'number' || !Number.isFinite(v)) fail(`confirm ${k}: give ${sl!.kind === 'text' ? 'the words' : `a number in ${sl!.unit || 'units'}`}`);
    confirm[k] = typeof v === 'string' ? v.trim().slice(0, 60) : v;
  }
  const { facts, gaps } = agree(slots, ok, pages, confirm);
  return { plan: slots, pages: pages.map(({ text: _t, ...p }) => p), records: ok, rejected, facts, gaps, retrieved: new Date().toISOString().slice(0, 10), extractor: ex.name, notes: [...ex.notes], usage: ex.usage ? { ...ex.usage } : undefined };
}

/** Whether the facts gate compares this fact on the scene and blocks on it. */
export function checked(pack: Pack, f: Fact): boolean {
  const sl = pack.plan.find(s => s.slot === f.slot);
  return !!sl && (f.agreement === 'two-sources' || f.agreement === 'user-confirmed') && (sl.kind === 'count' || (sl.kind === 'length' && SCENE_MEASURES.includes(f.slot.split('.')[2])));
}

/** What the builder sees: slot, value, unit, agreement and links, with what was missing. */
export function summary(pack: Pack): string {
  const read = pack.pages.filter(p => p.ok).length, failed = pack.notes.filter(n => n.includes('the extractor failed')).length;
  const lines = [`RESEARCH ${pack.facts.length} facts · ${pack.gaps.length} gaps · ${read} of ${pack.pages.length} sources read${failed ? ` (${failed} not extracted)` : ''} · ${pack.extractor} extractor${pack.pages.some(p => p.dropped) ? ` · ${pack.pages.reduce((s, p) => s + p.dropped, 0)} sentences addressed to a model dropped` : ''}`];
  if (pack.usage) {
    const priceIn = Number(process.env.ARMATURE_EXTRACTOR_PRICE_IN), priceOut = Number(process.env.ARMATURE_EXTRACTOR_PRICE_OUT);
    const money = priceIn > 0 && priceOut > 0 ? `, about $${((pack.usage.inputTokens * priceIn + pack.usage.outputTokens * priceOut) / 1e6).toFixed(3)} at the owner's prices` : '';
    lines.push(` ${pack.usage.model}: ${pack.usage.calls} paid call${pack.usage.calls === 1 ? '' : 's'}${pack.usage.cached ? ` (${pack.usage.cached} more from the cache)` : ''}, ${pack.usage.inputTokens} input and ${pack.usage.outputTokens} output tokens${money}`);
  }
  const label: Record<Agreement, string> = { 'two-sources': 'two-sources', 'single-source': 'single-source', conflict: 'conflict', ambiguous: 'ambiguous', 'user-confirmed': 'confirmed by the caller' };
  for (const f of pack.facts) {
    const text = typeof f.value === 'string', detail = f.agreement === 'conflict' ? ` (${f.values.join(' vs ')})` : f.agreement === 'ambiguous' ? ` (the page also gives ${f.values.slice(1).join(', ')}: confirm the one you mean)` : '';
    lines.push(` ${checked(pack, f) ? 'CHECK' : 'WARN '} ${f.slot.padEnd(32)} ${text ? `"${f.value}" (words the extractor read from a page)` : f.value}${f.unit && f.unit !== 'text' ? ` ${f.unit}` : ''} · ${label[f.agreement]}${detail} · ${f.sources.map(u => u.slice(0, 80)).join(', ')}`);
  }
  for (const g of pack.gaps) lines.push(` GAP   ${g}: ${failed ? 'not found (the extractor failed on a source; see the notes)' : 'no source stated it in a form the extractor reads'}`);
  for (const p of pack.pages.filter(x => !x.ok)) lines.push(` NOTE  ${p.url.replace(/[^\x20-\x7e]/g, '?').slice(0, 100)}: ${p.error}`);
  for (const n of pack.notes) lines.push(` NOTE  ${n.slice(0, 200)}`);
  return lines.join('\n');
}
