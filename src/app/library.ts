// The movements that were read from clips, as the window knows them: read once with a model that sees well, kept by name, shown as a figure, tried on a body, and used by every scene after that. The clip itself is kept
// until it has been read and no longer.
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { exportRevision } from '../host/export.ts';
import { figureOf, type Figure } from '../host/figure.ts';
import { keepMovement, readMovements } from '../host/harness.ts';
import { Eyes, KEEN } from '../host/eye.ts';
import { isClip } from '../host/clip.ts';
import { modelsFreely } from '../host/free.ts';
import { readMovement, slug, type ReadResult } from '../host/movement.ts';
import type { Host } from '../host/tools.ts';
import type { Movement } from '../shared/clip/movement.ts';
import { costOf } from '../eval/matrix.ts';
import type { Connections } from './connections.ts';
import { BODIES, tryOn } from './tryon.ts';

export interface Film { file: string; name: string; from?: number; to?: number; who?: string }
export interface Kept { name: string; what: string; body: 'two' | 'four'; seconds: number; loops: boolean; by: string; moments: number; off: number; at: string; strip: boolean }
export interface Reader { spec: string; id: string; /** It was measured, and points closely enough. */ ready: boolean; /** About what one clip costs, in dollars, where the price is known. */ dollars: number | null }
export interface Job { id: string; clip: string; state: 'reading' | 'done' | 'failed'; /** 0 looks how well the model points, 1 at the clip, 2 for the moments, 3 marks the joints, 4 puts it together. */ step: number; done: number; of: number; seconds: number; tokens: number; dollars: number | null; name: string | null; told: string[]; error: string | null }
type Log = (e: Record<string, unknown>) => void;
type Running = Job & { stop: boolean; began: number; end: Promise<void> };
/** Who moves and how, as a sentence begins: "A white dog gallops". */
const saidOf = (m: Movement): string => { const t = (m.what || (m.body === 'four' ? 'an animal on four legs' : 'somebody')).replace(', ', ' ').replace(/[.\s]+$/, ''); return t[0].toUpperCase() + t.slice(1); };
const CLIP = /^[0-9a-f]{24}\.(?:mp4|m4v|mov|webm|mkv|ogv|avi|gif)$/, NAME = /^[a-z0-9-]{1,40}$/, STEPS: Record<string, number> = { eye: 0, clip: 1, round: 2, joints: 3, movement: 4 };

export function createLibrary(o: { host: Host; connections: Connections; workDir: string; /** One page at a time in the browser that measures. */ alone: <T>(work: () => Promise<T>) => Promise<T> }) {
  const clips = path.join(o.workDir, 'clips'), dir = path.join(o.workDir, 'movements'), tries = path.join(o.workDir, 'tries'), jobs = new Map<string, Running>(), figures = new Map<string, { of: string; figure: Figure }>();
  if (existsSync(clips)) for (const f of readdirSync(clips)) { try { if (Date.now() - statSync(path.join(clips, f)).mtimeMs > 864e5) rmSync(path.join(clips, f), { force: true }); } catch { /* gone already */ } }
  const all = (): Record<string, Movement> => readMovements(dir), get = (name: unknown): Movement => { const m = typeof name === 'string' && NAME.test(name) ? all()[name] : undefined; if (!m) throw new Error('that movement is no longer there'); return m; }, file = (name: string, ext: string): string => path.join(dir, `${name}.${ext}`);
  const tell = (j: Running): Job => ({ id: j.id, clip: j.clip, state: j.state, step: j.step, done: j.done, of: j.of, seconds: Math.round(j.state === 'reading' ? (Date.now() - j.began) / 1000 : j.seconds), tokens: j.tokens, dollars: j.dollars, name: j.name, told: j.told, error: j.error });
  const eyes = (): Eyes => new Eyes(path.join(o.workDir, 'eyes.json'));

  /** Takes a film in as it arrives. */
  async function takeClip(source: AsyncIterable<Uint8Array>, name: string): Promise<{ clip: string; name: string }> {
    const ext = path.extname(name).toLowerCase(); if (!isClip(name) || !CLIP.test(`${'0'.repeat(24)}${ext}`)) throw new Error('a movement is read from a film: mp4, mov, webm or gif'); mkdirSync(clips, { recursive: true });
    const id = `${randomBytes(12).toString('hex')}${ext}`, to = path.join(clips, id), out = createWriteStream(to); let size = 0; try { for await (const c of source) { size += c.length; if (size > 2 ** 30) throw new Error('the film is larger than 1 GB: cut out the part that is meant'); if (!out.write(c)) await new Promise<void>(r => { out.once('drain', () => r()); }); } await new Promise<void>((ok, no) => { out.on('error', no); out.end(() => ok()); }); if (!size) throw new Error('the film is empty'); } catch (e) { out.destroy(); rmSync(to, { force: true }); throw e; } return { clip: id, name: path.basename(name).slice(0, 120) };
  }
  function checkClip(x: unknown): Film | null {
    if (x === undefined || x === null) return null; const c = x as { clip?: unknown; name?: unknown; from?: unknown; to?: unknown; who?: unknown }, t = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined); if (typeof c.clip !== 'string' || !CLIP.test(c.clip) || !existsSync(path.join(clips, c.clip))) throw new Error('the film is no longer there: attach it again');
    return { file: path.join(clips, c.clip), name: String(c.name ?? 'clip').slice(0, 120), from: t(c.from), to: t(c.to), ...(typeof c.who === 'string' && c.who.trim() ? { who: c.who.trim().slice(0, 200) } : {}) };
  }
  const priced = (spec: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number | null => { const p = o.connections.info(spec)?.price; return p ? costOf(u, { priceIn: p.in, priceOut: p.out, priceCacheRead: p.cacheRead, priceCacheWrite: p.cacheWrite }) : null; };
  /** Reads a clip with one model. What it reads belongs to every scene from then on, under a name that nothing else has. */
  async function readWith(film: Film, spec: string, h: { stopped: () => boolean; log: Log; name?: string }): Promise<{ read: ReadResult; dollars: number | null }> {
    const harness = await o.host.harness(), read = await readMovement({ client: o.connections.client(spec), browser: await harness.plainBrowser(), file: film.file, name: h.name || film.name, from: film.from, to: film.to, who: film.who, eyes: harness.eyes(), shouldStop: h.stopped, log: h.log }); add(read.movement, read.strip); return { read, dollars: priced(spec, read.usage) };
  }
  /** The models that are connected and can point at joints, or may: whoever was measured first, and then the cheapest. */
  function readers(except?: string): Reader[] {
    const e = eyes(); return o.connections.view().filter(c => c.status === 'connected').flatMap(c => c.models).filter(m => m.spec !== except && ((e.get(m.id) ?? Infinity) <= KEEN || (e.get(m.id) === undefined && modelsFreely(m.id)))).map(m => ({ spec: m.spec, id: m.id, ready: e.get(m.id) !== undefined, dollars: m.price ? (35_000 * m.price.in + 10_000 * m.price.out) / 1e6 : null, by: m.price?.in ?? 99 })).sort((a, b) => a.by - b.by || Number(b.ready) - Number(a.ready)).map(({ by: _by, ...r }) => (void _by, r));
  }
  /** Keeps a movement under its name, or the next one that is free. */
  function add(m: Movement, strip?: string): string { const had = all(), base = m.name.slice(0, 34) || 'clip', same = JSON.stringify({ ...m, name: '' }); let name = base; for (let i = 2; had[name] && JSON.stringify({ ...had[name], name: '' }) !== same; i++) name = `${base}-${i}`; m.name = name; keepMovement(dir, m, strip); return name; }

  return {
    takeClip, checkClip, readWith, readers, get,
    names: (): string[] => Object.keys(all()),
    list(): Kept[] { return Object.entries(all()).map(([name, m]) => ({ name, what: saidOf(m), body: m.body, seconds: m.seconds, loops: m.loops, by: m.read.by ?? '', moments: m.read.moments, off: m.read.off, at: statSync(file(name, 'json')).mtime.toISOString(), strip: existsSync(file(name, 'png')) })).sort((a, b) => (a.at < b.at ? 1 : -1)); },
    figure(name: string): Figure { const m = get(name), of = JSON.stringify(m), had = figures.get(name); if (had?.of === of) return had.figure; const figure = figureOf(m); figures.set(name, { of, figure }); return figure; },
    strip(name: string): string | null { const f = NAME.test(name) ? file(name, 'png') : ''; return f && existsSync(f) ? f : null; },
    rename(name: string, to: string): string { const m = get(name), want = slug(String(to ?? '')); if (!String(to ?? '').trim()) throw new Error('give it a name'); if (want === name) return name; if (all()[want]) throw new Error(`there is a movement called ${want} already`); m.name = want; keepMovement(dir, m); if (existsSync(file(name, 'png'))) renameSync(file(name, 'png'), file(want, 'png')); rmSync(file(name, 'json'), { force: true }); return want; },
    /** Scenes that use it keep their own. */
    remove(name: string): void { get(name); for (const ext of ['json', 'png']) rmSync(file(name, ext), { force: true }); },
    bodies: BODIES,

    // ---------- reading one by itself, from the page of the movements ----------
    read(clip: unknown, spec: string, name?: string): string {
      const film = checkClip(clip); if (!film) throw new Error('attach a clip first'); if (!o.connections.info(spec)) throw new Error('choose a model first: none is selected, or its connection is not ready'); if ([...jobs.values()].some(j => j.state === 'reading')) throw new Error('a clip is being read already: wait for it, or stop it');
      const j: Running = { id: randomBytes(8).toString('hex'), clip: film.name, state: 'reading', step: 0, done: 0, of: 0, seconds: 0, tokens: 0, dollars: null, name: null, told: [], error: null, stop: false, began: Date.now(), end: Promise.resolve() }; for (const k of [...jobs.keys()].slice(0, -8)) jobs.delete(k); jobs.set(j.id, j);
      j.end = readWith(film, spec, { name, stopped: () => j.stop, log: e => { if (e.event === 'turn') { const u = (e.usage ?? {}) as { input?: number; output?: number }; j.tokens += (u.input ?? 0) + (u.output ?? 0); } if (e.event === 'part' && STEPS[String(e.name)] !== undefined) { j.step = Math.max(j.step, STEPS[String(e.name)]); if (e.name === 'joints') { j.done = Number(e.round) || 0; j.of = Number(e.of) || 0; } } } })
        .then(({ read, dollars }) => { Object.assign(j, { state: 'done', step: 4, name: read.movement.name, told: read.told, dollars }); }, e => { Object.assign(j, { state: 'failed', error: j.stop ? 'Stopped.' : String((e as Error).message ?? e).slice(0, 500) }); }).finally(() => { j.seconds = (Date.now() - j.began) / 1000; rmSync(film.file, { force: true }); }); j.end.catch(() => undefined); return j.id;
    },
    job(id: string): Job { const j = jobs.get(id); if (!j) throw new Error('that clip is no longer being read'); return tell(j); },
    /** The one that is being read now. */
    reading(): Job | null { const j = [...jobs.values()].find(q => q.state === 'reading'); return j ? tell(j) : null; },
    stopJob(id: string): void { const j = jobs.get(id); if (j) j.stop = true; },
    /** Stops what is being read, and waits until it has stopped. */
    async idle(): Promise<void> { for (const j of jobs.values()) j.stop = true; await Promise.all([...jobs.values()].map(j => j.end)); },

    /** A page with the movement on one of the bodies, drawn once and kept until the movement or the body is another. */
    async tryOn(name: string, body: string): Promise<string> {
      const m = get(name), code = tryOn(m, body), key = createHash('sha256').update(JSON.stringify(m) + code).digest('hex').slice(0, 20), to = path.join(tries, `${key}.html`); if (existsSync(to)) return to;
      return o.alone(async () => {
        if (existsSync(to)) return to; const id = `tryon-${randomBytes(6).toString('hex')}`, harness = await o.host.harness(), s = harness.session(id); try { s.described = true; s.assist = true; s.saveMovement(m); const r = await s.run(code); if (!r.facts) throw new Error(`it could not be shown: ${r.gates.find(g => !g.ok)?.message ?? 'the page did not run'}`.slice(0, 300)); await s.ensurePage(); const e = await exportRevision(s, { formats: ['html'], allowFailing: true }); mkdirSync(tries, { recursive: true }); copyFileSync(path.join(e.dir, 'scene.html'), to); for (const f of readdirSync(tries).map(n => path.join(tries, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(40)) rmSync(f, { force: true }); return to; } finally { await harness.forget(id); rmSync(s.dir, { recursive: true, force: true }); }
      });
    },
    /** What a kept movement is, word for word, for a scene that takes it along. */
    raw: (name: string): string => readFileSync(file(get(name).name, 'json'), 'utf8'),
  };
}
export type Library = ReturnType<typeof createLibrary>;
