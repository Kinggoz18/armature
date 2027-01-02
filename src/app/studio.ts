// The app's scenes and runs. A scene is a harness session plus what the app
// keeps beside it: its title, the brief, and the conversation as the user saw it. Sessions made
// from the command line or an MCP client show up too: both front ends work on the same folders.
import { deepCost, tooSmall } from '../shared/deep.ts';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { drive, type Budget, type Tier } from '../host/driver.ts';
import { exportRevision, type ExportFormat } from '../host/export.ts';
import type { GateResult } from '../page/gates.ts';
import type { Question } from '../shared/brief.ts';
import type { Session } from '../host/harness.ts';
import type { ReadResult } from '../host/movement.ts';
import type { Movement } from '../shared/clip/movement.ts';
import { createLibrary, type Film } from './library.ts';
import { sizesOf } from './sizes.ts';
import { MODELS, MOST_BYTES, PICTURES, copyAsset, readAssets, takeIn } from '../host/assets.ts';
import { plainName, type AssetInfo } from '../shared/asset.ts';
import { toldOf } from '../shared/clip/told.ts';
import type { Host } from '../host/tools.ts';
import { costOf } from '../eval/matrix.ts';
import type { Connections } from './connections.ts';
import { cut, importScene, judgedOf, noteOf, packScene, standOf, sweep, untar, type TakenIn } from './pack.ts';

export type Item = { n: number; at: string } & (
  | { kind: 'user'; text: string; images?: string[]; /** The name of the film that came with it. */ clip?: string; /** A movement that was kept, which something in the scene is to have. */ moves?: string; /** Models and pictures that were brought in with it. */ assets?: string[] }
  | { kind: 'movement'; name: string; what: string; told: string[]; by: string; moments: number; off: number }
  | { kind: 'model'; text: string }
  | { kind: 'run'; revision: number; pass: number; fail: number; failing: { gate: string; message: string }[]; ran?: boolean; measured?: boolean }
  | { kind: 'note'; text: string }
  /** What an eye that has not seen the program says of the picture: marks from 0 to 10, and what is wrong with it. */
  | { kind: 'seen'; marks: Record<string, number>; faults: string[] }
  | { kind: 'tool'; name: string; note: string; isError: boolean }
  | { kind: 'question'; id: string; questions: { id: string; text: string; options: string[]; default: string; why: string }[]; answers: Record<string, string> | null }
  | { kind: 'end'; stop: string; passes: boolean; measured?: boolean; empty?: boolean; error: string | null; turns: number; tokens: number; dollars: number | null; minutes: number }
);
export interface Meta { title: string; brief: string; model: string | null; tier: string | null; created: string; updated: string; items: Item[]; seq: number;
  /** Put away: listed apart, and never deleted by it. */
  archived?: boolean;
  /** The revision the scene stands at: the newest, unless a run kept an earlier, better one or the user went back to one. */
  current?: number }
interface Active { session: Session; stop: boolean; startedAt: number; turn: number; input: number; output: number; cacheRead: number; cacheWrite: number; doing: string; lastRev?: number; pending: { id: string; resolve: (a: Record<string, string>) => void } | null; done: Promise<void> }
export interface Settings { budget: Budget; lastModel: string | null; lastTier: string }
const DEFAULTS: Settings = { budget: { maxTurns: 100, maxMinutes: 60, maxTokens: 2_000_000 }, lastModel: null, lastTier: 'auto' };
/** Who does the modelling: as the model is measured; the model itself, with the tools; or the kit, out of the model's description. */
export type Way = 'auto' | 'free' | 'kit';
/** What may come with a message: pictures, a deep build, a film to read a movement from, a movement that was read before, and who does the modelling. */
export interface With { images?: unknown; deep?: boolean; clip?: unknown; movement?: unknown; way?: unknown; /** Names of models and pictures that were brought in and are to be used. */ assets?: unknown }
const ID = /^[a-z0-9-]{1,40}$/, MAX_ITEMS = 600, MAX_REFS = 4, MAX_SCENE_REFS = 40;

/** A short title from a brief: its first clause, without the verb that asks for it. */
export function titleOf(brief: string): string {
  const first = brief.trim().split(/[.\n;:]/)[0].replace(/^(please\s+)?(model|build|make|create|animate|design|render)\s+/i, '').replace(/^(a|an|the)\s+/i, '').trim();
  const cut = first.length > 44 ? first.slice(0, 44).replace(/\s+\S*$/, '') : first;
  return cut ? cut[0].toUpperCase() + cut.slice(1) : 'Untitled scene';
}

export function createStudio(opts: { host: Host; connections: Connections; workDir: string; stamp?: () => string }) {
  const { host, connections } = opts, sessionsDir = path.join(opts.workDir, 'sessions'), appDir = path.join(opts.workDir, 'app');
  const active = new Map<string, Active>(), locks = new Map<string, Promise<unknown>>(), live = new Map<string, { file: string; scene: string; revision: number }>();
  mkdirSync(sessionsDir, { recursive: true }); mkdirSync(appDir, { recursive: true }); sweep(opts.workDir);
  const dirOf = (id: string) => { if (!ID.test(id)) throw new Error('no such scene'); return path.join(sessionsDir, id); };
  /** Written beside the file and renamed over it, so a crash or a full disk mid-write never leaves half a record. */
  const writeWhole = (file: string, text: string) => { const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, text); renameSync(tmp, file); };
  const metaFile = (id: string) => path.join(dirOf(id), 'app.json');
  const readMeta = (id: string): Meta | null => { try { return JSON.parse(readFileSync(metaFile(id), 'utf8')) as Meta; } catch { return null; } };
  const writeMeta = (id: string, m: Meta) => { m.updated = new Date().toISOString(); if (m.items.length > MAX_ITEMS) m.items = m.items.slice(-MAX_ITEMS); writeWhole(metaFile(id), JSON.stringify(m)); };
  const push = (id: string, item: Record<string, unknown>) => { const m = readMeta(id); if (!m) return; m.items.push({ n: ++m.seq, at: new Date().toISOString(), ...item } as Item); writeMeta(id, m); };
  /** One thing at a time on a scene's session: a tool call of a run, or a read by the app. */
  const lock = <T>(id: string, work: () => Promise<T>): Promise<T> => { const next = (locks.get(id) ?? Promise.resolve()).then(work, work); locks.set(id, next.catch(() => undefined)); return next; };
  /** Revisions that are whole: run.json is the last file a run writes. */
  const revisionsOf = (id: string): number[] => { const d = path.join(dirOf(id), 'revisions'); return existsSync(d) ? readdirSync(d).filter(n => /^\d{4}$/.test(n) && existsSync(path.join(d, n, 'run.json'))).map(Number).sort((a, b) => a - b) : []; };
  /** The revision a scene stands at. The harness keeps this in memory only, so the app records it beside the scene. */
  const currentOf = (id: string): number | null => { const revs = revisionsOf(id), live = active.get(id)?.session.current?.revision, kept = readMeta(id)?.current, c = live ?? kept; return c && revs.includes(c) ? c : revs.at(-1) ?? null; };
  const keepCurrent = (id: string, rev: number | null | undefined) => { const m = readMeta(id); if (m && rev && m.current !== rev) { m.current = rev; writeMeta(id, m); } };
  /** The scene's session, standing at the revision the app recorded (after a restart the harness would take the newest). */
  const settle = async (id: string): Promise<Session> => { const s = (await host.harness()).session(id), want = currentOf(id); if (want && s.current?.revision !== want) await s.revert(want); return s; };
  /** What a finished file says, read once: the window asks for every revision of the open scene every few seconds, and the records of a town's fifty held it up for a second each time. */
  const once = new Map<string, { stamp: string; value: unknown }>();
  const readOnce = <T>(file: string, make: (text: string, mtime: Date) => T): T => { const s = statSync(file), stamp = `${s.mtimeMs}:${s.size}`, had = once.get(file); if (had?.stamp === stamp) return had.value as T; const value = make(readFileSync(file, 'utf8'), s.mtime); if (once.size > 4000) once.clear(); once.set(file, { stamp, value }); return value; };
  /** What the window tells of each check: a message of megabytes would be kept for as long as the app runs. */
  const gatesOf = (id: string, rev: number): Pick<GateResult, 'gate' | 'ok' | 'message'>[] => { try { return readOnce(path.join(dirOf(id), 'revisions', String(rev).padStart(4, '0'), 'gates.json'), t => (JSON.parse(t) as GateResult[]).map(g => ({ gate: g.gate, ok: g.ok, ...(g.message ? { message: cut(g.message, 1200) } : {}) }))); } catch { return []; } };
  /** Whether a revision's program ran at all: the measured facts exist only if it did. */
  const stand = (id: string, rev: number): { ran: boolean; measured: boolean } => standOf(path.join(dirOf(id), 'revisions', String(rev).padStart(4, '0')), gatesOf(id, rev));
  /** Where a revision came from and when: its parent (the one before it, for revisions made before parents were recorded) and its time. */
  const lineage = (id: string, rev: number): { parent: number | null; at: string } => {
    const f = path.join(dirOf(id), 'revisions', String(rev).padStart(4, '0'), 'run.json'); const before = rev > 1 ? rev - 1 : null;
    try { return readOnce(f, (t, mtime) => { let p: unknown; try { p = (JSON.parse(t) as { parent?: unknown }).parent; } catch { /* an unreadable record keeps the default */ } return { parent: p === null || (typeof p === 'number' && Number.isInteger(p) && p >= 1 && p < rev) ? p : before, at: mtime.toISOString() }; }); } catch { return { parent: before, at: '' }; }
  };
  const settingsFile = path.join(appDir, 'settings.json');
  const settings = (): Settings => { try { const s = JSON.parse(readFileSync(settingsFile, 'utf8')) as Partial<Settings>; return { ...DEFAULTS, ...s, budget: { ...DEFAULTS.budget, ...s.budget } }; } catch { return DEFAULTS; } };
  const saveSettings = (s: Partial<Settings>) => writeWhole(settingsFile, JSON.stringify({ ...settings(), ...s }, null, 2));

  // ---------- reference images ----------
  // Pictures the user attaches to a message. The window sends each as a PNG (it converts and
  // shrinks whatever was pasted); they are kept beside the scene and shown to a model that can see.
  const refsDir = (id: string) => path.join(dirOf(id), 'references');
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  /** Check the pictures before anything is written: at most four, each a PNG of at most 4 MB. */
  function checkRefs(images: unknown): Buffer[] {
    if (images === undefined || images === null) return [];
    if (!Array.isArray(images)) throw new Error('images must be a list');
    if (images.length > MAX_REFS) throw new Error(`attach at most ${MAX_REFS} pictures to one message`);
    return images.map(x => {
      const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(typeof x === 'string' ? x : ''); if (!m) throw new Error('a picture must be a PNG image');
      const b = Buffer.from(m[1], 'base64');
      // A whole PNG: the header chunk first, with a sane size, and the end chunk last. A cut-off file would be refused by every model it is later sent to.
      const whole = b.length >= 67 && b.subarray(0, 8).equals(PNG) && b.toString('latin1', 12, 16) === 'IHDR' && b.readUInt32BE(8) === 13 && b.toString('latin1', b.length - 8, b.length - 4) === 'IEND';
      if (!whole) throw new Error('a picture must be a PNG image');
      const w = b.readUInt32BE(16), hgt = b.readUInt32BE(20);
      if (!(w >= 1 && w <= 4096 && hgt >= 1 && hgt <= 4096)) throw new Error('a picture must be at most 4096 pixels on a side');
      if (b.length > 4 * 2 ** 20) throw new Error('a picture is larger than 4 MB; attach a smaller one');
      return b;
    });
  }
  const refNames = (id: string): string[] => { const d = refsDir(id); return existsSync(d) ? readdirSync(d).filter(n => /^\d{1,4}\.png$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b)) : []; };
  function saveRefs(id: string, pics: Buffer[]): string[] {
    if (!pics.length) return [];
    if (refNames(id).length + pics.length > MAX_SCENE_REFS) throw new Error(`this scene already holds ${refNames(id).length} pictures; ${MAX_SCENE_REFS} is the most`);
    const d = refsDir(id); mkdirSync(d, { recursive: true });
    let n = refNames(id).reduce((mx, f) => Math.max(mx, parseInt(f)), 0);
    return pics.map(b => { const name = `${++n}.png`; writeFileSync(path.join(d, name), b); return name; });
  }
  // ---------- a movement that something in the scene is to have: out of a film, or kept from one ----------
  const library = createLibrary({ host, connections, workDir: opts.workDir, alone: work => lock('try', work) });
  /** Whoever asked would rather have nothing than the scene without its movement. */
  class Halted extends Error {}
  /** Reads the movement with the model that was chosen, and where that cannot point at joints closely enough with another that is connected, if whoever asked says so: it is their account. Where none can
   * be read, they are told why, and asked whether the scene is to be built without it. */
  async function readClip(film: Film, spec: string, a: Active, ask: (q: Question[]) => Promise<Record<string, string>>): Promise<{ read: ReadResult; dollars: number | null } | null> {
    const once = (by: string): Promise<{ read: ReadResult; dollars: number | null }> => library.readWith(film, by, { stopped: () => a.stop, log: e => { if (e.event === 'turn') { const u = (e.usage ?? {}) as Record<string, number>; a.input += u.input ?? 0; a.output += u.output ?? 0; a.cacheRead += u.cacheRead ?? 0; a.cacheWrite += u.cacheWrite ?? 0; } if (e.event === 'retry') a.doing = `the connection to the model dropped; trying again (${e.attempt} of ${e.of})`; if (e.event === 'part') a.doing = ({ eye: 'seeing how closely the model can point', clip: 'looking at your clip', round: 'choosing the moments to read', joints: `marking the joints: ${e.round ?? 0} of ${e.of ?? 0} moments`, movement: 'putting the movement together' } as Record<string, string>)[String(e.name)] ?? a.doing; } });
    const no = 'Build it without the movement', words = (e: unknown): string => String((e as Error).message ?? e).slice(0, 500).replace(/\.$/, ''); let why = ''; a.doing = 'looking at your clip'; try { return await once(spec); } catch (e) {
      if (a.stop) throw new Halted(); why = words(e); const id = (s: string): string => connections.info(s)?.id ?? s, others = !/cannot point at joints/.test(why) ? [] : library.readers(spec).slice(0, 3);
      if (/cannot point at joints/.test(why) && !others.length) why = `${id(spec)} cannot point at joints closely enough, and no model that is connected can. Connect one that sees better, such as Sonnet 5.6 or Opus 5.6; once a movement is read, any model can use it`;
      if (others.length) { const said = await ask([{ id: 'reader', fills: 'reader', text: `${id(spec)} cannot point at joints closely enough to read the movement in your clip. Another model can read it, once; ${id(spec)} still builds the scene. Which one?`, options: [...others.map(m => m.id), no], default: others[0].id, why: 'Reading takes about 40,000 tokens on that model', impact: 1 }]), by = others.find(m => m.id === said.reader); if (a.stop) throw new Halted(); if (!by) return null; try { return await once(by.spec); } catch (e2) { if (a.stop) throw new Halted(); why = words(e2); } }
    }
    const stop = 'Stop here', on = await ask([{ id: 'without', fills: 'without', text: `The movement in your clip could not be read: ${why}. Build the scene without it?`, options: [stop, no], default: stop, why: 'After stopping you can send another clip, or a part of this one', impact: 1 }]); if (a.stop || on.without !== no) throw new Halted(); return null;
  }
  const assetsDir = path.join(opts.workDir, 'assets');
  /** Takes in a model or a picture that is sent, for every scene, under a name that is free. */
  async function takeAsset(source: AsyncIterable<Uint8Array>, name: string): Promise<{ name: string; what: string; licence: null }> {
    const ext = path.extname(name).toLowerCase(); if (![...MODELS, ...PICTURES].includes(ext.slice(1)) || ext === '.gltf') throw new Error(ext === '.gltf' ? 'a .gltf has its parts in other files beside it: send the .glb, or use armature asset <file>' : `a model is ${MODELS.filter(x => x !== 'gltf').join(', ')}`);
    const room = mkdtempSync(path.join(os.tmpdir(), 'armature-sent-')), file = path.join(room, `sent${ext}`), parts: Uint8Array[] = []; let size = 0; try {
      for await (const c of source) { size += c.length; if (size > MOST_BYTES) throw new Error(`it is larger than ${MOST_BYTES / 2 ** 20} MB`); parts.push(c); } writeFileSync(file, Buffer.concat(parts)); const { info } = await takeIn(await host.harness(), file, assetsDir, { wish: plainName(path.basename(name, path.extname(name)), 'asset') }); return { name: info.name, what: info.kind === 'picture' ? 'a picture' : `${info.parts.length} part${info.parts.length === 1 ? '' : 's'}, ${info.triangles} triangles, ${info.bones.length ? `${info.bones.length} bones` : 'no bones'}${info.clips.length ? `, ${info.clips.length} movement${info.clips.length === 1 ? '' : 's'}` : ''}`, licence: null };
    } finally { rmSync(room, { recursive: true, force: true }); }
  }
  /** What came with a message, looked at before anything is begun: a message that cannot be done is refused whole. */
  function withIt(w: With): { pics: Buffer[]; deep: boolean; film: Film | null; moves: Movement | null; way: Way; assets: AssetInfo[] } {
    const film = library.checkClip(w.clip), moves = w.movement === undefined || w.movement === null ? null : library.get(w.movement); if (film && moves) throw new Error('a message takes one movement along: a film, or one that was read before');
    const kept = readAssets(assetsDir), assets = (Array.isArray(w.assets) ? w.assets : []).slice(0, 12).map(n => kept[String(n)] ?? (() => { throw new Error(`"${String(n).slice(0, 40)}" is no longer there: attach it again`); })());
    return { assets, pics: checkRefs(w.images), deep: w.deep === true, film, moves, way: w.way === 'free' || w.way === 'kit' ? w.way : 'auto' };
  }
  /** The pictures a run is shown: those attached to this message, or else the scene's newest from earlier ones. */
  const refsFor = (id: string, attached: string[]): string[] => (attached.length ? attached : refNames(id).slice(-MAX_REFS)).map(n => readFileSync(path.join(refsDir(id), n)).toString('base64'));

  function summary(id: string) {
    const m = readMeta(id), revs = revisionsOf(id), last = currentOf(id), failing = last ? gatesOf(id, last).filter(g => !g.ok).length : 0;
    let updated = m?.updated; if (!updated) { try { updated = statSync(dirOf(id)).mtime.toISOString(); } catch { updated = ''; } }
    return { id, title: m?.title ?? id, brief: m?.brief ?? '', outside: !m, archived: !!m?.archived, updated, revisions: revs.length, state: active.has(id) ? 'running' : !last ? 'empty' : failing ? 'failing' : stand(id, last).measured ? 'passing' : 'unmeasured', failing };
  }

  /** How much one reply may hold: what the model's provider says it can write, up to 64,000 tokens (a program of about
   * 200,000 characters); 32,000 where the provider does not say; 8,000 for a model on this machine, whose whole context
   * is often smaller than that. A run once failed at a fixed 8,000 (2026-12-20). */
  const outputRoom = (info: { local: boolean; maxOutput?: number }): number => (info.local ? 8000 : Math.min(64_000, info.maxOutput ?? 32_000));
  async function startRun(id: string, text: string, change: boolean, spec: string, tierChoice: string, pics: Buffer[], more: { deep: boolean; film: Film | null; moves: Movement | null; way: Way; assets: AssetInfo[] }): Promise<void> {
    const { deep, film, moves } = more;
    if (active.has(id)) throw new Error('this scene is already being worked on; stop it or wait');
    const session = (await host.harness()).session(id);
    if (active.has(id)) throw new Error('this scene is already being worked on; stop it or wait');
    const info = connections.info(spec); if (!info) throw new Error('choose a model first: none is selected, or its connection is not ready');
    const client = connections.client(spec);
    const tier = (['T0', 'T1', 'T2'].includes(tierChoice) ? tierChoice : ['T0', 'T1', 'T2'].includes(info.tier) ? info.tier : 'T2') as Tier;
    const m = readMeta(id)!; m.model = spec; m.tier = tierChoice; writeMeta(id, m); saveSettings({ lastModel: spec, lastTier: tierChoice });
    // A message to a scene that has been worked on before carries on from it, whether or not anything was built:
    // how the last run ended goes with it, so "continue" continues.
    const ends = m.items.filter(i => i.kind === 'end') as { stop: string; passes: boolean; error: string | null }[], lastEnd = ends.at(-1);
    const resume = lastEnd && !lastEnd.passes && lastEnd.stop !== 'complete' ? { stop: lastEnd.stop, error: lastEnd.error } : undefined;
    if (ends.length) change = true;
    const attached = saveRefs(id, pics); const lent = more.assets.map(x => copyAsset(assetsDir, session.assetsDir(), x));
    push(id, { kind: 'user', text, ...(attached.length ? { images: attached } : {}), ...(film ? { clip: film.name } : {}), ...(moves ? { moves: moves.name } : {}), ...(more.assets.length ? { assets: lent } : {}) });
    if (deep) push(id, { kind: 'note', text: `Deep build: ${deepCost()} of an ordinary one.${tier === 'T2' ? ` ${tooSmall(settings().budget.maxTokens, settings().budget.maxTurns)}` : ' This mode cannot see pictures, so it is an ordinary build.'}`.trim() });
    const a: Active = { session, stop: false, startedAt: Date.now(), turn: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, doing: 'starting', pending: null, done: Promise.resolve() };
    active.set(id, a);
    const price = info.price ? { priceIn: info.price.in, priceOut: info.price.out, priceCacheRead: info.price.cacheRead, priceCacheWrite: info.price.cacheWrite } : undefined;
    const onLog = (e: Record<string, unknown>) => {
      if (e.event === 'turn') {
        const u = (e.usage ?? {}) as { input?: number; output?: number; cacheRead?: number; cacheWrite?: number };
        a.turn = Number(e.n) || a.turn + 1; a.input += u.input ?? 0; a.output += u.output ?? 0; a.cacheRead += u.cacheRead ?? 0; a.cacheWrite += u.cacheWrite ?? 0;
        const calls = (e.calls as { name: string }[] | undefined) ?? []; a.doing = calls.length ? `calling ${calls.map(c => c.name.replace(/^arm_/, '')).join(', ')}` : 'thinking';
        const said = String(e.text ?? '').trim();
        // A description-only model replies with JSON, which is not conversation.
        // What was studied and judged is told in its own words below, not as the model's talk.
        // A described build answers with programs and edits, which the window shows as the scene they make: of those only what is said beside them is talk.
        const step = String(e.about ?? ''), plain = said.replace(/```[\s\S]*?(```|$)/g, '').replace(/^\s*(import \* as THREE|export default)[\s\S]*$/m, '').replace(/^\W*DONE\W*$/i, 'Nothing more to better.').trim(), talk = step && !calls.length ? plain : said;
        // Forms that were modelled one by one are named, and their programs stay with the scene.
        const formed = step === 'form' ? [...new Set([...said.matchAll(/^\s*(?:(?:const|let) [\w$]+ = )?thing\(\s*['"]([\w -]{1,40})['"]/gm)].map(m => m[1]))] : []; if (formed.length) push(id, { kind: 'note', text: `Modelled ${formed.length > 1 ? `${formed.slice(0, -1).join(', ')} and ${formed.at(-1)}` : formed[0]}.`.slice(0, 400) });
        const judged = step === 'critic' ? judgedOf(said) : null; if (judged) push(id, { kind: 'seen', ...judged });
        if (talk && tier !== 'T0' && (!step || calls.length || ['first', 'mend', 'look', 'change', 'part'].includes(step))) push(id, { kind: 'model', text: talk.slice(0, 6000) });
      } else if (e.event === 'retry') { a.doing = `the connection to the model dropped; trying again (${e.attempt} of ${e.of})`;
      } else if (noteOf(e) !== null) { push(id, { kind: 'note', text: noteOf(e) });
      } else if (e.event === 'tool') {
        const name = String(e.name), body = String(e.text ?? '');
        if (name === 'arm_run' && !e.isError && revisionsOf(id).at(-1) !== a.lastRev) {
          a.lastRev = revisionsOf(id).at(-1) ?? 0;
          const rev = revisionsOf(id).at(-1); if (rev) { const gates = gatesOf(id, rev), bad = gates.filter(g => !g.ok); push(id, { kind: 'run', revision: rev, ...stand(id, rev), pass: gates.length - bad.length, fail: bad.length, failing: bad.slice(0, 6).map(g => ({ gate: g.gate, message: (g.message ?? '').slice(0, 400) })) }); }
        } else if (name !== 'arm_brief' || e.isError) push(id, { kind: 'tool', name, note: body.split('\n')[0].slice(0, 200), isError: !!e.isError });
        a.doing = 'thinking';
      }
    };
    const ask = (qs: Question[]): Promise<Record<string, string>> => new Promise(resolve => {
      const qid = randomBytes(6).toString('hex');
      push(id, { kind: 'question', id: qid, questions: qs.map(q => ({ id: q.id, text: q.text, options: q.options, default: q.default, why: q.why })), answers: null });
      a.doing = 'waiting for your answer';
      a.pending = { id: qid, resolve: answers => { a.pending = null; const mm = readMeta(id); const it = mm?.items.find(x => x.kind === 'question' && x.id === qid); if (mm && it && it.kind === 'question') { it.answers = answers; writeMeta(id, mm); } a.doing = 'thinking'; resolve(answers); } };
    });
    // How much of the conversation is kept before the oldest results and programs are dropped: half of what the model
    // can read where its provider says (up to 150,000), 48,000 where it does not, 11,000 for a model on this machine.
    // A model that reads 200,000 was held to 48,000, and the cutting defeated the provider's cache (see the driver).
    const contextTokens = info.local ? 11_000 : info.context ? Math.min(150_000, Math.floor(info.context * 0.5)) : client.spec.api === 'openai' ? 48_000 : undefined;
    a.done = (async () => {
      try {
        let got: { read: ReadResult; dollars: number | null } | null = null; if (film) {
          try { got = await readClip(film, spec, a, ask); } finally { rmSync(film.file, { force: true }); }
          if (got) { const m2 = got.read.movement; session.saveMovement(m2, got.read.strip); push(id, { kind: 'movement', name: m2.name, what: toldOf(m2).replace(/^'[^']*': /, ''), told: got.read.told, by: m2.read.by ?? '', moments: m2.read.moments, off: m2.read.off }); } a.doing = 'starting';
        }
        const mover = got?.read.movement ?? moves, r = await drive({ host, client, ...(mover ? { movement: mover } : {}), ...(more.way === 'auto' ? {} : { flow: more.way === 'free' ? 'free' as const : 'described' as const }), brief: m.brief, change: change ? text : undefined, images: refsFor(id, attached), imagesEarlier: !attached.length, stepDown: true, seedRequest: true, finishLook: true, deep, resume, maxOutput: outputRoom(info), tier, session: id, budget: settings().budget, contextTokens, onLog, ask, shouldStop: () => a.stop, around: work => lock(id, work), artifacts: path.join(dirOf(id), 'runs', (opts.stamp ?? (() => Date.now().toString(36)))()) });
        const left = currentOf(id); push(id, { kind: 'end', stop: r.stop, passes: r.passes, ...(left && stand(id, left).ran && !stand(id, left).measured ? { measured: false } : {}), ...(r.empty ? { empty: true } : {}), error: r.error ? r.error.slice(0, 400) : null, turns: r.usage.turns, tokens: r.usage.input + r.usage.output + (got ? got.read.usage.input + got.read.usage.output : 0), dollars: ((d: number | null) => (d === null ? null : d + (got?.dollars ?? 0)))(costOf(r.usage, price)), minutes: r.usage.minutes });
      } catch (e) {
        const halted = e instanceof Halted; push(id, { kind: 'end', stop: halted ? 'stopped' : 'error', passes: false, error: halted ? null : String((e as Error).message ?? e).slice(0, 400), turns: a.turn, tokens: a.input + a.output, dollars: null, minutes: (Date.now() - a.startedAt) / 60000 });
      } finally { a.pending?.resolve({}); const stands = session.current?.revision; active.delete(id); keepCurrent(id, stands); }
    })();
  }

  return {
    settings, saveSettings, library, takeAsset,
    /** The picture of how a movement was read, kept with the scene. */
    movementFile(id: string, name: string): string | null { if (!/^[a-z0-9-]{1,40}$/.test(name)) return null; const f = path.join(dirOf(id), 'movements', `${name}.png`); return existsSync(f) ? f : null; },
    list() {
      const ids = existsSync(sessionsDir) ? readdirSync(sessionsDir).filter(n => ID.test(n) && !/^tryon-[0-9a-f]{12}$/.test(n) && existsSync(path.join(sessionsDir, n, 'revisions'))) : [];
      return ids.map(summary).filter(s => !s.outside || s.revisions > 0).sort((x, y) => (x.updated < y.updated ? 1 : -1));
    },
    /** A new scene from a brief, built by the chosen model. */
    async create(brief: string, spec: string, tier: string, given: With = {}): Promise<string> {
      const text = String(brief ?? '').trim(); if (text.length < 3) throw new Error('describe what to build');
      const { pics, ...more } = withIt(given);
      if (!connections.info(spec)) throw new Error('choose a model first: none is selected, or its connection is not ready');
      const h = await host.harness(), s = h.session(), now = new Date().toISOString();
      writeFileSync(metaFile(s.id), JSON.stringify({ title: titleOf(text), brief: text.slice(0, 8000), model: spec, tier, created: now, updated: now, items: [], seq: 0 } satisfies Meta));
      await startRun(s.id, text.slice(0, 8000), false, spec, tier, pics, more); return s.id;
    },
    /** A change to a scene, in the user's words. */
    async message(id: string, text: string, spec: string, tier: string, given: With = {}): Promise<void> {
      const t = String(text ?? '').trim(); if (!t) throw new Error('say what to change');
      const { pics, ...more } = withIt(given);
      let m = readMeta(id);
      // A scene made outside the app is adopted the first time it is spoken to.
      if (!m) { if (!revisionsOf(id).length) throw new Error('no such scene'); const now = new Date().toISOString(); let brief = ''; try { brief = (JSON.parse(readFileSync(path.join(dirOf(id), 'brief.json'), 'utf8')) as { request?: string }).request ?? ''; } catch { /* no brief was set */ } m = { title: id, brief: brief || 'A scene made outside the app.', model: spec, tier, created: now, updated: now, items: [], seq: 0 }; writeWhole(metaFile(id), JSON.stringify(m)); }
      if (active.has(id)) throw new Error('this scene is already being worked on; stop it or wait');
      if (!connections.info(spec)) throw new Error('choose a model first: none is selected, or its connection is not ready');
      if (revisionsOf(id).length) await lock(id, () => settle(id));
      await startRun(id, t.slice(0, 4000), revisionsOf(id).length > 0, spec, tier, pics, more);
    },
    answer(id: string, question: string, answers: Record<string, unknown>): void {
      const a = active.get(id); if (!a?.pending || a.pending.id !== question) throw new Error('that question is no longer open');
      const clean: Record<string, string> = {}; for (const [k, v] of Object.entries(answers ?? {})) if (typeof v === 'string' && v.trim()) clean[k.slice(0, 80)] = v.trim().slice(0, 300);
      a.pending.resolve(clean);
    },
    stop(id: string): void { const a = active.get(id); if (a) { a.stop = true; a.doing = 'stopping after this step'; a.pending?.resolve({}); } },
    rename(id: string, title: string): void { const m = readMeta(id); if (!m) throw new Error('no such scene'); m.title = String(title ?? '').trim().slice(0, 60) || m.title; writeMeta(id, m); },
    /** Put a scene away, or bring it back. Nothing is removed. */
    archive(id: string, on: boolean): void { const m = readMeta(id); if (!m) throw new Error('no such scene'); const was = m.updated; m.archived = !!on; writeMeta(id, m); m.updated = was; writeWhole(metaFile(id), JSON.stringify(m)); },
    /** One of the scene's reference pictures, by its file name. */
    reference(id: string, name: string): string | null { if (!/^\d{1,4}\.png$/.test(name)) return null; const f = path.join(refsDir(id), name); return existsSync(f) ? f : null; },
    /** Deleted for good, with everything in it: its revisions, pictures, exports and the record of its runs. */
    remove(id: string): void { if (active.has(id)) throw new Error('stop the scene before deleting it'); for (const [t, v] of live) if (v.scene === id) live.delete(t); rmSync(dirOf(id), { recursive: true, force: true }); },
    /** What the trash of earlier versions still holds, and emptying it. */
    trashInfo(): { scenes: number } { const to = path.join(opts.workDir, 'trash'); return { scenes: existsSync(to) ? readdirSync(to).length : 0 }; },
    emptyTrash(): void { rmSync(path.join(opts.workDir, 'trash'), { recursive: true, force: true }); },
    /** Moved aside, not destroyed: the folder goes to the app's trash. */
    trash(id: string): void { if (active.has(id)) throw new Error('stop the scene before removing it'); const to = path.join(opts.workDir, 'trash'); mkdirSync(to, { recursive: true }); renameSync(dirOf(id), path.join(to, `${id}-${Date.now().toString(36)}`)); },
    scene(id: string, since = 0) {
      const m = readMeta(id), revs = revisionsOf(id); if (!m && !revs.length) throw new Error('no such scene');
      const a = active.get(id), current = currentOf(id), info = m?.model ? connections.info(m.model) : null;
      const price = info?.price ? { priceIn: info.price.in, priceOut: info.price.out, priceCacheRead: info.price.cacheRead, priceCacheWrite: info.price.cacheWrite } : undefined;
      return {
        ...summary(id), model: m?.model ?? null, tier: m?.tier ?? null, seq: m?.seq ?? 0, items: (m?.items ?? []).filter(i => i.n > since),
        running: a ? { turn: a.turn, doing: a.doing, seconds: Math.round((Date.now() - a.startedAt) / 1000), tokens: a.input + a.output, dollars: costOf(a, price), stopping: a.stop, waiting: a.pending?.id ?? null } : null,
        current, revisionList: revs.map(r => { const bad = gatesOf(id, r).filter(g => !g.ok), { ran, measured } = stand(id, r); return { n: r, failing: bad.length, ran, measured, ...lineage(id, r), ...(ran ? {} : { error: (bad.find(g => g.gate === 'runs')?.message ?? 'the program did not run').slice(0, 600) }) }; }),
      };
    },
    revision(id: string, rev: number) {
      if (!revisionsOf(id).includes(rev)) throw new Error('no such revision');
      const d = path.join(dirOf(id), 'revisions', String(rev).padStart(4, '0')), read = (f: string) => { try { return readFileSync(path.join(d, f), 'utf8'); } catch { return ''; } };
      return { revision: rev, gates: gatesOf(id, rev).map(g => ({ gate: g.gate, ok: g.ok, message: (g.message ?? ((g as { noted?: string }).noted ? `${g.gate === 'runs' ? 'Told to the model that built it' : 'Measured, and left to the model that built it'}: ${(g as { noted?: string }).noted}` : '')).slice(0, 1200) })), digest: read('digest.txt').slice(0, 60_000), program: read('program.js').slice(0, 400_000), sizes: ((): ReturnType<typeof sizesOf> => { try { const r = JSON.parse(read('run.json')) as { claims?: unknown; notes?: unknown }; return sizesOf(r.claims, r.notes); } catch { return null; } })() };
    },
    /** A sheet of views of a revision, as PNG bytes; kept beside the revision once made. */
    async view(id: string, rev: number, kind: 'overview' | 'form' | 'marks' | 'ortho' | 'wire'): Promise<Buffer> {
      if (!revisionsOf(id).includes(rev)) throw new Error('no such revision');
      const d = path.join(dirOf(id), 'revisions', String(rev).padStart(4, '0'), 'views'), f = path.join(d, `${kind}.png`);
      if (existsSync(f)) return readFileSync(f);
      return lock(id, async () => { const s = (await host.harness()).session(id), sheet = await s.sheetOf(rev, kind, 512), png = Buffer.from(sheet.png.replace(/^data:image\/png;base64,/, ''), 'base64'); mkdirSync(d, { recursive: true }); writeFileSync(f, png); return png; });
    },
    /** The current revision as a page that runs it: the same file an export gives. Returns a one-time address for it. */
    async live(id: string): Promise<{ token: string; revision: number }> {
      const rev = currentOf(id); if (!rev) throw new Error('nothing has been built yet');
      const file = path.join(dirOf(id), 'exports', String(rev).padStart(4, '0'), 'scene.html');
      if (!existsSync(file)) await lock(id, async () => { const s = await settle(id); await s.ensurePage(); await exportRevision(s, { formats: ['html'], allowFailing: true }); });
      if (!existsSync(file)) throw new Error('the scene could not be prepared for viewing');
      for (const [t, v] of live) if (v.scene === id && v.revision !== rev) live.delete(t);
      const had = [...live.entries()].find(([, v]) => v.scene === id && v.revision === rev); if (had) return { token: had[0], revision: rev };
      const token = randomBytes(16).toString('hex'); live.set(token, { file, scene: id, revision: rev }); return { token, revision: rev };
    },
    liveFile(token: string): string | null { return live.get(token)?.file ?? null; },
    /** A page that shows a kept movement on one of the bodies, and a one-time address for it. */
    async tryOn(name: string, body: string): Promise<{ token: string }> { const file = await library.tryOn(name, body), had = [...live.entries()].find(([, v]) => v.file === file); if (had) return { token: had[0] }; const token = randomBytes(16).toString('hex'); live.set(token, { file, scene: '', revision: 0 }); return { token }; },
    async revert(id: string, rev: number): Promise<void> { if (active.has(id)) throw new Error('stop the scene before going back to an earlier revision'); await lock(id, async () => { await (await host.harness()).session(id).revert(rev); keepCurrent(id, rev); }); },
    async export(id: string, formats: ExportFormat[], longest?: number): Promise<{ dir: string; files: { name: string; bytes: number }[]; notes: string[] }> {
      return lock(id, async () => { const s = await settle(id); await s.ensurePage(); const r = await exportRevision(s, { formats, allowFailing: true, ...(longest ? { longest } : {}) }); return { dir: r.dir, files: r.files, notes: r.notes }; });
    },
    /** The whole scene as one Armature file, history and conversation included. */
    async pack(id: string): Promise<{ dir: string; files: { name: string; bytes: number }[]; notes: string[] }> {
      if (active.has(id)) throw new Error('the scene is being worked on; stop it or wait'); if (!revisionsOf(id).length) throw new Error('nothing has been built yet');
      return lock(id, async () => { const dir = path.join(dirOf(id), 'exports'), name = 'scene.armature', r = await packScene({ dir: dirOf(id), meta: readMeta(id), file: path.join(dir, name), titleOf }); return { dir, files: [{ name, bytes: r.bytes }], notes: [] }; });
    },
    /** A scene from an Armature file or a scene's folder, under a new id: nothing that is here already is touched. */
    takeIn: (source: AsyncIterable<Uint8Array>, name: string): Promise<TakenIn> => importScene({ workDir: opts.workDir, entries: untar(source), name, titleOf }),
    exportFile(id: string, name: string): string | null { if (name === 'scene.armature') { const f = path.join(dirOf(id), 'exports', name); return existsSync(f) ? f : null; } const rev = currentOf(id); if (!rev || !/^scene\.(html|mjs|glb|stl|3mf)$/.test(name)) return null; const f = path.join(dirOf(id), 'exports', String(rev).padStart(4, '0'), name); return existsSync(f) ? f : null; },
    /** Wait for whatever is running to end (tests, and closing the app). */
    async idle(): Promise<void> { for (const a of active.values()) { a.stop = true; a.pending?.resolve({}); } await Promise.all([...active.values()].map(a => a.done)); await library.idle(); },
    busy(): boolean { return active.size > 0 || !!library.reading(); },
  };
}
export type Studio = ReturnType<typeof createStudio>;
