// Scenes in and out. An Armature file (.armature) is one scene with all of its history: its programs,
// checks, measurements, pictures and conversation, as a gzipped tar, which any system can look into. A scene's own folder
// comes in the same way. What comes in may be anybody's: only the files a scene is made of are taken, each of them checked,
// into a folder of their own that takes its place among the scenes once it is whole. Its programs run where every model's
// program runs, in the closed page of the harness and the sandboxed one of the window.
import { randomBytes } from 'node:crypto';
import { constants, copyFileSync, createReadStream, createWriteStream, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, statfsSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { wholePng } from '../host/png.ts';
import { ROOT } from '../host/server.ts';
import { emptyBrief, type Brief } from '../shared/brief.ts';
import type { Item, Meta } from './studio.ts';
import { TAR_END, tarHeader, tarPad } from './web/tar.js';

const FORMAT = 'armature-scene', VERSION = 1, MB = 2 ** 20;
/** The most that is taken in: far more than any scene so far (the largest, 51 revisions of a town, holds 450 MB). */
const MOST = { sent: 2048 * MB, all: 6144 * MB, one: 96 * MB, files: 20_000, items: 600, told: 64 * MB, small: 2 * MB, checks: 200 };
/** What a scene is made of and keeps. Exports and sheets of views are made again when asked for, and never taken from outside. */
const KEPT = /^(?:brief\.json|plan\.json|pack\.json|acceptance\.json|environment\.json|references\/[1-9]\d{0,3}\.png|movements\/[a-z0-9-]{1,40}\.(?:json|png)|assets\/[a-z0-9-]{1,40}\.(?:json|png|jpg|glb)|revisions\/(?!0000)\d{4}\/(?:program\.js|run\.json|gates\.json|facts\.json|digest\.txt|quality\.json|reference\.json|reference-view\.png))$/;
/** What says how it was made: read, and written anew as the app keeps it. */
const TOLD = /^(?:armature\.json|app\.json|runs\/[a-z0-9-]{1,60}\/transcript\.jsonl)$/;

export interface Entry { name: string; mtime: Date; size: number; /** Its bytes, or the file on this machine that holds them. */ body?: Buffer; from?: string }
export interface TakenIn { id: string; title: string; revisions: number; left: number }

/** Where a file belongs in a scene, whether or not the scene came in a folder of its own; null for all that is no part of one. */
export function placeOf(name: string): { top: string; name: string } | null {
  const n = name.replace(/^\.\//, ''); if (/[\\\0]/.test(n) || n.startsWith('/') || n.split('/').some(x => x === '..' || x === '.' || x === '')) return null;
  const ours = (x: string) => KEPT.test(x) || TOLD.test(x); if (ours(n)) return { top: '', name: n };
  const at = n.indexOf('/'), rest = n.slice(at + 1); return at > 0 && ours(rest) ? { top: n.slice(0, at), name: rest } : null;
}

// ---------- reading ----------
const bad = (why: string): Error => new Error(why), NOT_ONE = 'this is not an Armature file';
/** What was sent, unpacked if it is gzipped. */
async function* opened(source: AsyncIterable<Uint8Array>): AsyncGenerator<Buffer> {
  const it = source[Symbol.asyncIterator](), first: Buffer[] = []; let n = 0, sent = 0;
  const next = async (): Promise<Buffer | null> => { const x = await it.next(); if (x.done) return null; sent += x.value.byteLength; if (sent > MOST.sent) throw bad('the file is larger than 2 GB'); return Buffer.from(x.value.buffer, x.value.byteOffset, x.value.byteLength); };
  while (n < 4) { const b = await next(); if (!b) break; first.push(b); n += b.length; }
  const head = Buffer.concat(first), all = async function* () { yield head; for (let b = await next(); b; b = await next()) yield b; };
  if (head.length >= 4 && head.readUInt32BE(0) === 0x504b0304) throw bad('this is a zip file. Unpack it, and bring in the folder');
  if (head.length < 2 || head.readUInt16BE(0) !== 0x1f8b) { yield* all(); return; }
  const gunzip = createGunzip(), fed = pipeline(Readable.from(all()), gunzip); fed.catch(() => undefined);   // what goes wrong reaches the loop below through gunzip
  try { for await (const b of gunzip) yield b as Buffer; }
  catch (e) { throw /^Z_|ERR_STREAM/.test(String((e as { code?: string }).code)) ? bad('the file is damaged or cut off') : e; }
}
/** The files in a tar that a scene is made of, one at a time. Links and everything else in it are passed over. */
export async function* untar(source: AsyncIterable<Uint8Array>): AsyncGenerator<Entry> {
  const it = opened(source); let parts: Buffer[] = [], held = 0, seen = 0;
  const take = async (n: number): Promise<Buffer | null> => { while (held < n) { const x = await it.next(); if (x.done) return null; parts.push(x.value); held += x.value.length; } const all = parts.length === 1 ? parts[0] : Buffer.concat(parts); parts = [all.subarray(n)]; held -= n; return all.subarray(0, n); };
  for (;;) {
    const h = await take(512); if (!h) { if (held || !seen) throw bad(seen ? 'the file is damaged or cut off' : NOT_ONE); return; }
    if (h.every(b => b === 0)) { if (!seen) throw bad(NOT_ONE); return; }
    const field = (at: number, n: number) => h.toString('utf8', at, at + n).replace(/\0[\s\S]*$/, ''), octal = (at: number, n: number) => { const t = field(at, n).trim(); return /^[0-7]*$/.test(t) ? parseInt(t || '0', 8) : NaN; };
    let sum = 256; for (let i = 0; i < 512; i++) if (i < 148 || i >= 156) sum += h[i];
    const size = octal(124, 12); if (octal(148, 8) !== sum || !Number.isSafeInteger(size)) throw bad(seen ? 'the file is damaged or cut off' : NOT_ONE);
    if (++seen > MOST.files) throw bad(`it holds more than ${MOST.files} files`);
    const before = /^ustar/.test(field(257, 6)) ? field(345, 155) : '', name = before ? `${before}/${field(0, 100)}` : field(0, 100), file = h[156] === 0x30 || h[156] === 0;
    const wanted = file && placeOf(name) !== null; if (wanted && size > MOST.one) throw bad(`${name.slice(0, 80)} is larger than ${MOST.one / MB} MB`);
    const body: Buffer[] = []; for (let left = size + ((512 - (size % 512)) % 512); left > 0;) { const n = wanted ? left : Math.min(left, MB), b = await take(n); if (!b) throw bad('the file is damaged or cut off'); left -= n; if (wanted) body.push(b); }
    if (wanted) yield { name, size, mtime: new Date(octal(136, 12) * 1000 || Date.now()), body: Buffer.from(Buffer.concat(body).subarray(0, size)) };
  }
}
/** The same files of a scene's folder on this machine. Links are passed over. */
export function* folderEntries(dir: string): Generator<Entry> {
  const walk = function* (at: string): Generator<Entry> {
    for (const n of readdirSync(path.join(dir, at)).sort()) {
      const name = at ? `${at}/${n}` : n, full = path.join(dir, name), s = lstatSync(full);
      if (s.isDirectory()) { if (/^(?:references|movements|assets|revisions|runs)(?:\/[a-z0-9-]+)?$/.test(name)) yield* walk(name); }
      else if (s.isFile() && placeOf(name)?.top === '') { if (s.size > MOST.one) throw bad(`${name} is larger than ${MOST.one / MB} MB`); yield { name, size: s.size, mtime: s.mtime, from: full }; }
    }
  };
  yield* walk('');
}

// ---------- the conversation ----------
const words = (v: unknown, most: number): string => (typeof v === 'string' ? v.slice(0, most) : ''), figure = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []) as Record<string, unknown>[], when = (v: unknown): string | null => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : null; };
/** What happened in a build, in the words the user is told it: the plan, a round, a judgement. Null for what is told another way. */
export function noteOf(e: Record<string, unknown>): string | null {
  if (e.event === 'plan') return `The plan: ${(e.parts as string[]).join(', ')} (${e.details} details).`.slice(0, 400);
  if (e.event === 'pages') return `Reading how to describe ${(e.about as string[]).join('; ')}.`.slice(0, 400);
  if (e.event === 'part' && e.name === 'look' && e.round) return `Looking at the picture (${e.round} of ${e.of}) and bettering what matters most.`;
  if (e.event === 'part' && e.name === 'checks' && e.of !== undefined) return 'Putting right what the checks found.';
  if (e.event === 'part') return `${e.round ? `Round ${e.round}, ${e.name}` : e.name === 'checks' ? 'Putting right what the checks found' : e.draft ? `First version ${e.draft}, by itself; the better one is kept` : 'The whole once more'}${e.said ? `: ${e.said}` : ''}`.slice(0, 400);
  if (e.event === 'review' && e.against) return e.kept === e.against ? 'Side by side, the new picture was judged the better. It stays.' : 'Side by side, the earlier picture was judged the better. It stays.';
  return e.event === 'mode' ? String(e.text ?? '').slice(0, 400) : null;
}
/** What the eye that judges a picture said (host/described.ts): its marks by name, and the faults it lists. */
export function judgedOf(said: string): { marks: Record<string, number>; faults: string[] } | null {
  const marks: Record<string, number> = {}; for (const [word, name] of [['LIKENESS', 'likeness'], ['THERE', 'what was asked for'], ['SOUND', 'soundness'], ['PICTURE', 'picture'], ['MOVES', 'movement']]) { const m = new RegExp(`${word}[^0-9\\n]{0,40}(\\d+(?:\\.\\d)?)`).exec(said); if (m && Number(m[1]) <= 10) marks[name] = Number(m[1]); }
  const faults = said.split('\n').map(l => /^\W*\d+[.)]\W+(.+)$/.exec(l)?.[1].replace(/\*\*/g, '').trim() ?? '').filter(Boolean).slice(0, 8).map(l => l.slice(0, 400)); return Object.keys(marks).length || faults.length ? { marks, faults } : null;
}
/** One thing said or done, kept only as far as the window knows how to show it. */
function soundItem(i: Record<string, unknown>, pictures: Set<string>, revisions: Set<number>): Record<string, unknown> | null {
  if (i.kind === 'user') { const images = (Array.isArray(i.images) ? i.images : []).filter(x => pictures.has(x as string)); return { kind: 'user', text: words(i.text, 8000), ...(images.length ? { images } : {}), ...(typeof i.clip === 'string' ? { clip: words(i.clip, 120) } : {}), ...(typeof i.moves === 'string' ? { moves: words(i.moves, 40) } : {}) }; }
  if (i.kind === 'model' || i.kind === 'note') return { kind: i.kind, text: words(i.text, 6000) };
  if (i.kind === 'seen') return { kind: 'seen', marks: Object.fromEntries(Object.entries(i.marks && typeof i.marks === 'object' ? i.marks : {}).slice(0, 8).map(([k, v]) => [k.slice(0, 40), figure(v)])), faults: (Array.isArray(i.faults) ? i.faults : []).slice(0, 8).map(f => words(f, 400)) };
  if (i.kind === 'movement') return { kind: 'movement', name: words(i.name, 40), what: words(i.what, 160), told: (Array.isArray(i.told) ? i.told : []).slice(0, 4).map(t => words(t, 300)), by: words(i.by, 80), moments: figure(i.moments), off: figure(i.off) };
  if (i.kind === 'tool') return { kind: 'tool', name: words(i.name, 40), note: words(i.note, 200), isError: i.isError === true };
  if (i.kind === 'run') return !revisions.has(figure(i.revision)) ? null : { kind: 'run', revision: i.revision, ...(i.ran === false ? { ran: false } : {}), ...(i.measured === false ? { measured: false } : {}), pass: figure(i.pass), fail: figure(i.fail), failing: list(i.failing).slice(0, 6).map(f => ({ gate: words(f.gate, 40), message: words(f.message, 400) })) };
  if (i.kind === 'question') { const given = i.answers && typeof i.answers === 'object' ? Object.fromEntries(Object.entries(i.answers).slice(0, 20).map(([k, v]) => [k.slice(0, 80), words(v, 300)])) : {}; return { kind: 'question', id: words(i.id, 40), questions: list(i.questions).slice(0, 12).map(q => ({ id: words(q.id, 80), text: words(q.text, 400), options: (Array.isArray(q.options) ? q.options : []).slice(0, 12).map(o => words(o, 200)), default: words(q.default, 200), why: words(q.why, 400) })), answers: given }; }
  if (i.kind === 'end') return { kind: 'end', stop: words(i.stop, 20), passes: i.passes === true, ...(i.measured === false ? { measured: false } : {}), ...(i.empty === true ? { empty: true } : {}), error: typeof i.error === 'string' ? words(i.error, 400) : null, turns: figure(i.turns), tokens: figure(i.tokens), dollars: typeof i.dollars === 'number' && Number.isFinite(i.dollars) ? i.dollars : null, minutes: figure(i.minutes) };
  return null;
}
/** The beginning of a text as a text of its own: a slice keeps the whole it was cut from in memory. */
export const cut = (v: unknown, most: number): string => Buffer.from(words(v, most)).toString('utf8');
/** Whether a revision has a scene to show, and whether that was measured: with a strong model's scene of thousands of parts, the measuring alone can take longer than there is time for. */
export const standOf = (dir: string, gates: readonly { gate: string; ok: boolean }[]): { ran: boolean; measured: boolean } => { const measured = existsSync(path.join(dir, 'facts.json')); return { ran: measured || gates.some(g => g.gate === 'runs' && g.ok), measured }; };
/** How a revision is shown in the conversation. */
function cardOf(revDir: string, rev: number): Record<string, unknown> {
  const d = path.join(revDir, String(rev).padStart(4, '0')), gates = JSON.parse(readFileSync(path.join(d, 'gates.json'), 'utf8')) as { gate: string; ok: boolean; message?: string }[], off = gates.filter(g => !g.ok);
  return { kind: 'run', revision: rev, ...standOf(d, gates), pass: gates.length - off.length, fail: off.length, failing: off.slice(0, 6).map(g => ({ gate: cut(g.gate, 40), message: cut(g.message, 400) })) };
}
/** The conversation of a scene that was made outside the app, from the record of its runs. */
function fromRuns(runs: string[], card: (revision: number) => Record<string, unknown> | null, pictures: string[]): { items: Record<string, unknown>[]; current: number | null } {
  const items: Record<string, unknown>[] = [], shown = new Set<number>(); let current: number | null = null;
  // Each line begins with its time, so the runs fall in order by how they begin.
  for (const text of [...runs].sort((a, b) => (a.slice(0, 40) < b.slice(0, 40) ? -1 : 1))) for (const line of text.split('\n')) {
    let e: Record<string, unknown>; try { e = JSON.parse(line) as Record<string, unknown>; } catch { continue; } if (!e || typeof e !== 'object') continue;
    const add = (item: Record<string, unknown> | null) => { if (item) items.push({ at: e.at, ...item }); };
    if (e.event === 'start') add({ kind: 'user', text: e.brief, ...(items.length ? {} : { images: pictures }) });
    else if (e.event === 'turn') { const said = words(e.text, 6000).trim(); if (said && !['study', 'review'].includes(String(e.about))) add({ kind: 'model', text: said }); }
    else if (e.event === 'tool') { const rev = Number(/^REV (\d+)/.exec(String(e.text))?.[1] ?? 0); if (e.name === 'arm_run' && !e.isError && rev) { if (!shown.has(rev)) { shown.add(rev); add(card(rev)); } } else if (e.name !== 'arm_brief' || e.isError) add({ kind: 'tool', name: e.name, note: words(e.text, 4000).split('\n')[0], isError: e.isError }); }
    else if (e.event === 'end') { const u = (e.usage ?? {}) as Record<string, unknown>; add({ kind: 'end', stop: e.stop, passes: e.passes, ...(e.empty === true ? { empty: true } : {}), error: e.error, turns: u.turns, tokens: figure(u.input) + figure(u.output), minutes: u.minutes }); current = figure(e.revision) || current; }
    else { let note: string | null = null; try { note = noteOf(e); } catch { /* an event of another shape */ } if (note) add({ kind: 'note', text: note }); }
  }
  return { items, current };
}

// ---------- in ----------
/** A brief with every field of the kind the harness expects, or the default in its place. */
function soundBrief(raw: Record<string, unknown>): Brief {
  const b = emptyBrief() as unknown as Record<string, unknown>, same = (a: unknown, v: unknown) => v !== null && typeof a === typeof v && Array.isArray(a) === Array.isArray(v);
  for (const k of Object.keys(b)) if (same(b[k], raw[k])) b[k] = !Array.isArray(b[k]) && typeof b[k] === 'object' ? { ...(b[k] as object), ...(raw[k] as object) } : raw[k];
  b.subjects = list(b.subjects).filter(s => typeof s.id === 'string'); if (Array.isArray(raw.delivery)) b.delivery = raw.delivery.filter(x => typeof x === 'string'); return b as unknown as Brief;
}
/** Only revisions are measured in megabytes; every other record is small, and some are read again and again. */
const small = (file: string): string => { if (statSync(file).size > MOST.small) throw bad(`${path.basename(file)} is far larger than it should be`); return readFileSync(file, 'utf8'); };
const json = (file: string): Record<string, unknown> => { const j = JSON.parse(readFileSync(file, 'utf8')) as unknown; if (!j || typeof j !== 'object' || Array.isArray(j)) throw bad(`${path.basename(file)} is not what it should be`); return j as Record<string, unknown>; };
/** A revision the app and the harness can read: its program, its record and its checks. What came with it and is damaged is left out; without those three it is no revision. */
function soundRevision(d: string): boolean {
  const here = (f: string) => path.join(d, f), part = (f: string, ok: () => boolean) => { if (!existsSync(here(f))) return; let fine = false; try { fine = ok(); } catch { /* not readable */ } if (!fine) rmSync(here(f)); };
  try {
    const run = json(here('run.json')), gates = JSON.parse(small(here('gates.json'))) as unknown, options = run.options as Record<string, unknown> | undefined;
    if (!existsSync(here('program.js')) || !Array.isArray(gates) || gates.length > MOST.checks || !gates.every(g => g && typeof g.gate === 'string' && /^[\w.-]{1,40}$/.test(g.gate) && typeof g.ok === 'boolean' && ['undefined', 'string'].includes(typeof g.message))) return false;
    if (options && 'calibration' in options) { delete options.calibration; writeFileSync(here('run.json'), JSON.stringify(run)); }
  } catch { return false; }
  part('facts.json', () => Array.isArray(json(here('facts.json')).objects)); for (const f of ['quality.json', 'reference.json']) part(f, () => !!JSON.parse(small(here(f)))); part('program.js', () => statSync(here('program.js')).size <= MOST.small); part('digest.txt', () => statSync(here('digest.txt')).size <= 8 * MOST.small); part('reference-view.png', () => wholePng(readFileSync(here('reference-view.png'))));
  if (!existsSync(here('digest.txt'))) writeFileSync(here('digest.txt'), ''); return existsSync(here('program.js'));
}
/** Take a scene in. `name` is what it came in as, told to the user; `titleOf` names a scene that has no name of its own. */
export async function importScene(o: { workDir: string; entries: AsyncIterable<Entry> | Iterable<Entry>; name: string; title?: string; titleOf: (brief: string) => string }): Promise<TakenIn> {
  const sessions = path.join(o.workDir, 'sessions'), hold = path.join(o.workDir, 'app', `incoming-${randomBytes(6).toString('hex')}`), breathe = () => new Promise<void>(r => setImmediate(r));
  mkdirSync(sessions, { recursive: true }); mkdirSync(hold, { recursive: true });
  try {
    const told = new Map<string, string>(); let top: string | null = null, all = 0, unasked = Infinity, talked = 0;
    for await (const e of o.entries) {
      const at = placeOf(e.name); if (!at) continue;
      if (top !== null && at.top !== top) throw bad('it holds more than one scene. Bring them in one at a time'); top = at.top;
      if ((all += e.size) > MOST.all) throw bad('it holds more than 6 GB');
      // This is held in memory until the end, all of it at once; a scene is told in a megabyte or two.
      if (TOLD.test(at.name)) { if ((talked += e.size) > MOST.told) throw bad('the record of how it was made is too large'); told.set(at.name, (e.body ?? readFileSync(e.from!)).toString('utf8')); continue; }
      // Room is asked for again after every 64 MB, and some of it is always left to the rest of the machine.
      if (!e.from && (unasked += e.size) > 64 * MB) { unasked = 0; const s = statfsSync(hold); if (s.bavail * s.bsize < 1024 * MB) throw bad('there is not enough room on the disk'); }
      const to = path.join(hold, at.name); mkdirSync(path.dirname(to), { recursive: true });
      // A file of this machine shares its contents with the copy where the disk can do that, so a large scene takes no room twice.
      if (e.from) copyFileSync(e.from, to, constants.COPYFILE_FICLONE); else writeFileSync(to, e.body!);
      utimesSync(to, e.mtime, e.mtime);
    }
    const said = (f: string): Record<string, unknown> => { try { const j = JSON.parse(told.get(f) ?? '{}') as unknown; return j && typeof j === 'object' ? j as Record<string, unknown> : {}; } catch { return {}; } };
    const packed = said('armature.json'); if (packed.format === FORMAT && figure(packed.version) > VERSION) throw bad('this file was made by a newer Armature');
    const about = packed.format === FORMAT ? packed : said('app.json');

    const revisions = new Set<number>(), revDir = path.join(hold, 'revisions'); let left = 0;
    for (const n of existsSync(revDir) ? readdirSync(revDir).sort() : []) { if (soundRevision(path.join(revDir, n))) revisions.add(Number(n)); else { left++; rmSync(path.join(revDir, n), { recursive: true }); } await breathe(); }
    if (!revisions.size) throw bad(top === null ? 'no Armature scene was found in it' : 'none of its revisions can be read');
    const refs = path.join(hold, 'references'), pictures = existsSync(refs) ? readdirSync(refs).filter(n => { const fine = wholePng(readFileSync(path.join(refs, n))); if (!fine) rmSync(path.join(refs, n)); return fine; }).sort((a, b) => parseInt(a) - parseInt(b)) : [];
    for (const f of ['plan.json', 'pack.json', 'acceptance.json', 'environment.json']) if (existsSync(path.join(hold, f))) try { small(path.join(hold, f)); json(path.join(hold, f)); } catch { rmSync(path.join(hold, f)); }
    const briefFile = path.join(hold, 'brief.json'); let request = ''; if (existsSync(briefFile)) try { small(briefFile); const b = soundBrief(json(briefFile)); request = b.request; writeFileSync(briefFile, JSON.stringify(b, null, 2)); } catch { rmSync(briefFile); }

    const runs = [...told].filter(([f]) => f.startsWith('runs/')).map(([, text]) => text);
    const talk = Array.isArray(about.items) ? { items: list(about.items), current: figure(about.current) || null } : fromRuns(runs, rev => (revisions.has(rev) ? cardOf(revDir, rev) : null), pictures);
    const now = new Date().toISOString(), items = talk.items.slice(-MOST.items + 1).map(i => ({ at: when(i.at) ?? now, item: soundItem(i, new Set(pictures), revisions) })).filter(i => i.item).map((i, n) => ({ n: n + 1, at: i.at, ...i.item }) as Item);
    const three = (JSON.parse(readFileSync(path.join(ROOT, 'node_modules/three/package.json'), 'utf8')) as { version: string }).version.split('.')[1]; let made = ''; try { made = words(json(path.join(hold, 'environment.json')).three, 10); } catch { /* not recorded */ }
    items.push({ n: items.length + 1, at: now, kind: 'note', text: `Brought in from ${o.name.replace(/[^\x20-\x7e]/g, '?').slice(0, 80)}: ${revisions.size} revision${revisions.size === 1 ? '' : 's'}${left ? `, and ${left} that could not be read ${left === 1 ? 'was' : 'were'} left out` : ''}.${made && made !== three ? ` It was made with three.js r${made}. This is r${three}, so it may look or behave a little differently.` : ''}` });
    const brief = (words(about.brief, 8000) || request).trim() || 'A scene made elsewhere.', title = (o.title || words(about.title, 60)).trim().slice(0, 60) || o.titleOf(brief), current = talk.current && revisions.has(talk.current) ? talk.current : null;
    writeFileSync(path.join(hold, 'app.json'), JSON.stringify({ title, brief, model: null, tier: null, created: when(about.created) ?? items[0].at, updated: now, items, seq: items.length, ...(current ? { current } : {}) } satisfies Meta));
    let id = ''; do id = randomBytes(4).toString('hex'); while (existsSync(path.join(sessions, id)));
    renameSync(hold, path.join(sessions, id)); return { id, title, revisions: revisions.size, left };
  } finally { rmSync(hold, { recursive: true, force: true }); }
}

// ---------- out ----------
/** Text without what only this machine has: the user's home folder, which carries their name, and what lies below it. */
const homeless = (text: string): string => { const home = homedir(); return home.length < 3 ? text : text.replaceAll(home, '~').replaceAll(JSON.stringify(home).slice(1, -1), '~'); };
/** A record as it goes out, or null for one that cannot be read: its revision is then left out when the file comes in, and counted. */
const freed = (name: string, body: Buffer): Buffer | null => {
  if (/\.(?:png|jpg|glb|js)$/.test(name)) return body;
  if (/(?:^|\/)(?:run|environment)\.json$/.test(name)) {
    let j: Record<string, unknown>; try { j = JSON.parse(body.toString('utf8')) as Record<string, unknown>; } catch { return null; }
    for (const k of ['dir', 'session', 'browserPath']) delete j[k]; if (j.environment && typeof j.environment === 'object') delete (j.environment as Record<string, unknown>).browserPath; return Buffer.from(homeless(JSON.stringify(j)));
  }
  return body.includes(homedir()) ? Buffer.from(homeless(body.toString('utf8'))) : body;
};
/** What the file says of the scene: as the app keeps it or, for one made outside the app, from its brief and the record of its runs. */
function aboutOf(dir: string, meta: Meta | null, titleOf: (brief: string) => string): Record<string, unknown> {
  let said: { title: string; brief: string; created: string; current?: number | null; items: unknown[] } | null = meta;
  if (!said) {
    const read = (f: string) => { try { return readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } }, below = (f: string) => { try { return readdirSync(path.join(dir, f)).sort(); } catch { return []; } };
    let brief = ''; try { brief = words((JSON.parse(read('brief.json')) as { request?: unknown }).request, 8000); } catch { /* none was set */ }
    const card = (rev: number) => { try { return cardOf(path.join(dir, 'revisions'), rev); } catch { return null; } }, talk = fromRuns(below('runs').map(r => read(`runs/${r}/transcript.jsonl`)).filter(Boolean), card, below('references'));
    said = { title: brief ? titleOf(brief) : path.basename(dir), brief, created: (when(talk.items[0]?.at) ?? statSync(dir).birthtime.toISOString()), current: talk.current, items: talk.items.slice(-MOST.items) };
  }
  // A failed call may name the address of the model it went to, and that may be a private one.
  const items = said.items.map(i => { const x = i as Record<string, unknown>; return typeof x.error === 'string' ? { ...x, error: x.error.replace(/\bhttps?:\/\/[^\s)"'<>]+/gi, 'the model\'s address') } : x; });
  return { format: FORMAT, version: VERSION, title: said.title, brief: said.brief, created: said.created, ...(said.current ? { current: said.current } : {}), items };
}
/** Write a scene as one Armature file. The model it was built with is not named. `meta` is what the app keeps of the scene, null if it was made elsewhere. */
export async function packScene(o: { dir: string; meta: Meta | null; file: string; titleOf: (brief: string) => string }): Promise<{ bytes: number }> {
  const tmp = `${o.file}.${randomBytes(4).toString('hex')}.tmp`, about = homeless(JSON.stringify(aboutOf(o.dir, o.meta, o.titleOf)));
  const one = (name: string, body: Buffer, at: Date) => [tarHeader(name, body.length, at.getTime() / 1000), body, tarPad(body.length)];
  const parts = async function* () { yield* one('armature.json', Buffer.from(about), new Date()); for (const e of folderEntries(o.dir)) if (KEPT.test(e.name)) { const body = freed(e.name, readFileSync(e.from!)); if (body) yield* one(e.name, body, e.mtime); await new Promise(r => setImmediate(r)); } yield TAR_END; };
  mkdirSync(path.dirname(o.file), { recursive: true });
  try { await pipeline(Readable.from(parts()), createGzip(), createWriteStream(tmp)); renameSync(tmp, o.file); } finally { rmSync(tmp, { force: true }); }
  return { bytes: statSync(o.file).size };
}
/** A scene on this machine: an Armature file, or a scene's folder. */
export const entriesAt = (at: string): AsyncIterable<Entry> | Iterable<Entry> => (statSync(at).isDirectory() ? folderEntries(at) : untar(createReadStream(at)));
/** What an import left behind that was cut short, by a crash or by the power: nothing of it was ever a scene. */
export function sweep(workDir: string): void {
  const app = path.join(workDir, 'app'); if (!existsSync(app)) return;
  for (const n of readdirSync(app)) if (/^incoming-[0-9a-f]{12}$/.test(n) && Date.now() - statSync(path.join(app, n)).mtimeMs > 6 * 3600_000) rmSync(path.join(app, n), { recursive: true, force: true });
}
