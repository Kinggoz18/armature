// The host: one browser and one local server, any number of sessions. A session holds
// revisions on disk; each run is a new revision loaded into a fresh browser context,
// which stays open for queries until the next run.
import { pagesOf } from '../shared/describe.ts';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
/** A claim's outcome, as the page reports it (src/page/claims.ts). */
type ClaimLine = { text: string; ok: boolean; detail: string; pending?: boolean };
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { putRight } from './names.ts';
import { launchBrowser, isSoftwareRenderer, type Launched } from './browser.ts';
import { startServer, ROOT, type Server } from './server.ts';
import { GRAPHICS_LOST, openRunPage, type RunPage } from './page.ts';
import { isMovement, type Movement } from '../shared/clip/movement.ts';
import { Eyes } from './eye.ts';
import type { LoadResult, LoadOptions } from '../page/runtime.ts';
import type { Facts } from '../page/sense.ts';
import type { Outline } from '../page/parts.ts';
import { copyAsset, fileOf, readAssets, takeIn, type Brought } from './assets.ts';
import type { AssetInfo } from '../shared/asset.ts';
import type { AssistOptions, Taken, Tone } from '../page/assist.ts';
import type { Limb } from '../shared/limbs.ts';
import { runHostGates } from './gates.ts';
import { ContentCache } from './cache.ts';
import { cleanMeasures, type Measure, type QualityReport } from '../shared/quality.ts';
import { compare, comparisonLines, type Comparison } from './reference.ts';
import { THRESHOLDS } from '../shared/thresholds.ts';
import { digest } from '../shared/digest.ts';
import { comparePlaces, planOf, readPlan, sectionNames, tracesPicture, type Places, type Plan, type PlanPart } from '../shared/plan.ts';
import type { GateResult } from '../page/gates.ts';
import { factsGate } from './factcheck.ts';
import type { Pack } from './research.ts';
import type { Brief } from '../shared/brief.ts';
import { staleApis } from './hygiene.ts';
import { syntaxAt } from './syntax.ts';

export interface StartOptions { software?: boolean; workDir?: string; allowSoftwareFallback?: boolean;
  /** A folder of calibration reference models. Given only by the acceptance runner: programs then get arm.loadReference. */
  calibration?: string;
  /** The folder of base bodies for person(), or null for none. Left out, it is the work folder's own `characters`, and for the
   * default work folder only (the app, the command line) nothing else: a run in another work folder sees no bodies it was not given. */
  characters?: string | null }
export interface Environment { browser: string; browserSource: string;
  /** Where the browser's program is, and whether it is the build the pinned Playwright expects. Look thresholds hold only on a pinned browser. */
  browserPath: string; pinned: boolean;
  renderer: string; software: boolean; three: string; node: string }

export interface RunResult {
  session: string; revision: number; ok: boolean;
  load: LoadResult; errors: string[]; webgl: string[]; blocked: string[];
  dir: string; facts: Facts | null; gates: GateResult[]; notes: string[]; declared: string[]; solve: string[]; claims: ClaimLine[]; digest: string;
  /** Quality measures read from the live scene; reported, and gating only once promoted. */
  measures: Measure[];
  /** What the harness put right by itself after the program had run (guided builds), and what of that came from the reference. */
  assisted?: string[]; taken?: Taken;
}

/** The gates every revision must report, in order. */
export const GATES = ['runs', 'finite', 'frame', 'no-overlap', 'depth-conflict', 'supported', 'connected', 'in-bounds', 'relations', 'motion', 'claims', 'facts', 'hygiene', 'budget'] as const;
/** Stack traces name the server's random port and the one-time program path; the digest drops both
 * so a failing program gives the same digest on every run. */
const stable = (text: string) => text.replace(/http:\/\/127\.0\.0\.1:\d+/g, '').replace(/\/p\/[0-9a-f]+\/program\.js/g, '/program.js');
const LOAD_MS = Number(process.env.ARMATURE_LOAD_TIMEOUT_MS ?? 20_000);
const CHECK_MS = Number(process.env.ARMATURE_CHECK_TIMEOUT_MS ?? 90_000);
/** What is held against a scene that was modelled freely; everything else that is measured in one is told and no more. */
const HELD = new Set(['runs', 'finite', 'frame', 'hygiene', 'facts', 'claims']);
const isTimeout = (e: unknown) => (e as Error)?.name === 'TimeoutError';

/** The lines of the program an error came through, as they stand there: a model that mends one from memory quotes it wrongly and is sent back. */
function linesAt(code: string, error: string): string {
  const lines = code.split('\n'), at = [...error.matchAll(/\/program\.js:(\d+):(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]).filter(([l], i, all) => all.findIndex(x => x[0] === l) === i).slice(0, 2);
  return at.map(([l, c]) => { const t = lines[l - 1] ?? ''; if (!t.trim()) return ''; const from = t.length > 220 ? Math.max(0, Math.min(t.length - 220, c - 110)) : 0; return `Line ${l}: ${from ? '...' : ''}${t.slice(from, from + 220).trim()}${from + 220 < t.length ? '...' : ''}`; }).filter(Boolean).join(' | ');
}
interface Opened { page: RunPage | null; load: LoadResult; timedOut: boolean; assisted?: string[]; taken?: Taken }

/** The movements kept in a folder, by name; a file that is none is passed over. */
export function readMovements(dir: string): Record<string, Movement> { const out: Record<string, Movement> = {}; if (existsSync(dir)) for (const f of readdirSync(dir).filter(n => /^[a-z0-9-]{1,40}\.json$/.test(n)).sort().slice(0, 200)) try { const m = JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as unknown; if (isMovement(m)) out[m.name] = m; } catch { /* no movement */ } return out; }
export function keepMovement(dir: string, m: Movement, strip?: string): string { mkdirSync(dir, { recursive: true }); const f = path.join(dir, `${m.name}.json`); writeFileSync(f, `${JSON.stringify(m)}\n`); if (strip) writeFileSync(path.join(dir, `${m.name}.png`), Buffer.from(strip, 'base64')); return f; }

/** A program that uses a model or a picture somebody brought in. */
const USES_ASSETS = /\basset(?:Picture)?\b/;

export class Session {
  readonly id: string; readonly dir: string;
  private harness: Harness;
  private queue: Promise<unknown> = Promise.resolve();
  /** False for a session run without the solver (the evaluation's conditions C and D): every run in it is loaded that way. */
  hands = true;
  current: { revision: number; page: RunPage | null; /** Why it did not load, when it was opened again. */ why?: string } | null = null;
  constructor(harness: Harness, id: string, dir: string) { this.harness = harness; this.id = id; this.dir = dir; }

  /** The production brief, if one was set with arm_brief. */
  brief(): Brief | null { const f = path.join(this.dir, 'brief.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Brief : null; }
  saveBrief(b: Brief): void { mkdirSync(this.dir, { recursive: true }); writeFileSync(path.join(this.dir, 'brief.json'), JSON.stringify(b, null, 2)); }
  /** The reference pack research wrote, if any. */
  pack(): Pack | null { const f = path.join(this.dir, 'pack.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Pack : null; }
  /** The pack holds quotes from pages, so it is kept beside the references folder, not in it: a
   * file source can only name a file inside that folder. */
  savePack(p: Pack): void { mkdirSync(this.dir, { recursive: true }); writeFileSync(path.join(this.dir, 'pack.json'), JSON.stringify(p, null, 2)); }
  /** The browser, renderer and versions this session runs on. */
  environment(): Environment { return this.harness.environment; }
  /** The committed revision: the incumbent a referee compares against, or null. */
  committed(): number | null { const f = path.join(this.dir, 'committed'); const n = existsSync(f) ? Number(readFileSync(f, 'utf8').trim()) : NaN; return Number.isInteger(n) && this.revisions().includes(n) ? n : null; }
  commit(rev: number): void { writeFileSync(path.join(this.dir, 'committed'), String(rev)); }
  /** Files the user supplies for research. */
  referencesDir(): string { return path.join(this.dir, 'references'); }

  revisions(): number[] {
    const d = path.join(this.dir, 'revisions');
    return existsSync(d) ? readdirSync(d).filter(n => /^\d{4}$/.test(n)).map(Number).sort((a, b) => a - b) : [];
  }
  revisionDir(rev: number): string { return path.join(this.dir, 'revisions', String(rev).padStart(4, '0')); }
  program(rev: number): string { return readFileSync(path.join(this.revisionDir(rev), 'program.js'), 'utf8'); }
  /** Whether reports carry advice on the look (shadows, a background, surfaces). An evaluation turns it off: its
   * conditions see the reports they always saw. */
  advice = true;
  /** The folder of base bodies this session's page can load from (null if there is none). */
  charactersDir(): string | null { return this.harness.characters; }
  /** The user's reference pictures for this session (references/<n>.png, oldest first). The app writes them. */
  references(): string[] {
    const d = path.join(this.dir, 'references');
    try { return existsSync(d) ? readdirSync(d).filter(n => /^\d{1,4}\.png$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b)).map(n => path.join(d, n)) : []; } catch { return []; }
  }
  /** The movement that came with the request, by name. */
  mover: string | null = null;
  /** Movements read from clips, by name: this scene's own, and those kept for every scene. */
  movements(): Record<string, Movement> { return { ...readMovements(this.harness.movementsDir()), ...this.ownMovements() }; }
  ownMovements(): Record<string, Movement> { return readMovements(path.join(this.dir, 'movements')); }
  /** Keeps a movement with the scene, and the strip that shows how it was read. */
  saveMovement(m: Movement, strip?: string): void { keepMovement(path.join(this.dir, 'movements'), m, strip); }
  /** Models and pictures that were brought in, by name: those kept for every scene, and this one's own. */
  assets(): Record<string, AssetInfo> { return { ...readAssets(this.harness.assetsDir()), ...this.ownAssets() }; }
  assetsDir(): string { return path.join(this.dir, 'assets'); }
  ownAssets(): Record<string, AssetInfo> { return readAssets(this.assetsDir()); }
  /** What is brought in for this scene. */
  bringIn(file: string, o: Brought = {}): Promise<{ info: AssetInfo; views: string[] }> { return takeIn(this.harness, file, this.assetsDir(), o); }
  /** The newest reference's size in pixels, read from its header; null without one. */
  referenceSize(): { width: number; height: number } | null {
    const f = this.references().at(-1); if (!f) return null;
    try { const b = readFileSync(f).subarray(0, 24), width = b.readUInt32BE(16), height = b.readUInt32BE(20); return b.readUInt32BE(0) === 0x89504e47 && width > 0 && height > 0 ? { width, height } : null; } catch { return null; }
  }
  /** The newest reference picture, checked; null without one. */
  readReference(): { file: Buffer; width: number; height: number } | null {
    const refs = this.references(); if (!refs.length) return null;
    // Checked before it is read, and before the page is asked to decode it: a small file can declare a picture of
    // gigabytes, and decoding that would take the measured page down.
    if (statSync(refs.at(-1)!).size > 12 * 2 ** 20) throw new Error('the reference is larger than 12 MB');
    const file = readFileSync(refs.at(-1)!);
    if (file.length < 33 || file.readUInt32BE(0) !== 0x89504e47 || file.toString('ascii', 12, 16) !== 'IHDR') throw new Error('the reference is not a PNG file');
    const rw = file.readUInt32BE(16), rh = file.readUInt32BE(20);
    if (!(rw > 0 && rh > 0) || rw > 8192 || rh > 8192 || rw * rh > 16e6) throw new Error(`the reference is ${rw} by ${rh} pixels; at most 8192 on a side and 16 million in all are read`);
    return { file, width: rw, height: rh };
  }
  /** Whether each run is put right where the harness can do it without the model (src/page/assist.ts): a guided build asks for
   * it, and its later rounds on a scene that stood already ('keep') take nothing new from the reference. Off for everything else:
   * a scene is then measured exactly as it was written, unless it was made from one that was put right (runNow). */
  assist: boolean | 'keep' = false;
  /** Width over height of the picture that will be shown, when somebody asked for one of a certain shape. */
  shape: number | null = null;
  /** The program describes its scene and is given no exceptions to write (described.ts); kept with each revision, so that a later change and an export run it the same way. */
  described = false;
  /** The program models freely (free.ts); kept with each revision in the same way. */
  free = false;
  /** The longest a scene is measured, in milliseconds: one that was modelled freely is shown all the same when there is too much of it to measure (free.ts). */
  checkMs = CHECK_MS;
  /** What was asked for, where it is to move: who runs, flies or sails in it is set going where the program only says how they stand. Kept with each revision. */
  goes: string | null = null;
  /** The sections that are the thing asked for, as the study of a guided build names them. */
  subject: string[] = [];
  private tones = new Map<string, { tone: Tone | null; plain: string | null }>();
  /** The light and colour of the newest reference, and its background when that is one plain colour; worked out once. */
  async referenceTone(): Promise<{ tone: Tone | null; plain: string | null } | null> {
    const f = this.references().at(-1); if (!f) return null; const had = this.tones.get(f); if (had) return had;
    const r = this.readReference(); if (!r) return null; const b = r.file.toString('base64'), page = await this.harness.newPage();
    try { const plain = await page.call('plainBackground', b), got = { plain, tone: await page.call('tone', b, plain) }; this.tones.set(f, got); return got; } finally { await page.close(); }
  }
  /** What to put right after a program has run. */
  private async assistFor(code: string, keep?: Taken): Promise<AssistOptions> {
    const subject = this.subject.filter(n => sectionNames(code).includes(n));
    if (keep) return { subject, sections: sectionNames(code), traced: tracesPicture(code), keep };
    const parts = planOf(code).parts.filter(p => p.box).map(({ name, box }) => ({ name, box: box! }));
    const t = await this.referenceTone().catch(() => null);
    return { subject: this.references().length ? [] : subject, parts: this.references().length ? parts : [], sections: sectionNames(code), traced: tracesPicture(code), tone: t?.tone ?? null, plain: t?.plain ?? null };
  }
  /** The plan the build is led by, if there is one. */
  plan(): Plan | null { const f = path.join(this.dir, 'plan.json'); try { const p = existsSync(f) ? readPlan(JSON.parse(readFileSync(f, 'utf8'))) : null; return p && typeof p !== 'string' ? p : null; } catch { return null; } }
  savePlan(p: Plan): void { mkdirSync(this.dir, { recursive: true }); writeFileSync(path.join(this.dir, 'plan.json'), JSON.stringify(p, null, 2)); }
  /** The newest reference with a ruler of tenths along its edges (PNG, base64) and its background when that is one plain colour, before there is any scene; null without one. */
  async ruledReference(): Promise<{ png: string; plain: string | null } | null> {
    const r = this.readReference(); if (!r) return null;
    const page = await this.harness.newPage(); const b = r.file.toString('base64'); try { return { png: await page.call('ruler', b), plain: await page.call('plainBackground', b) }; } finally { await page.close(); }
  }
  /** Limbs read off the newest reference, measured on it: the middle and the thickness of each at every joint. As they were where that cannot be told. */
  async measuredLimbs(limbs: Limb[]): Promise<{ limbs: Limb[]; measured: boolean }> {
    const r = this.readReference(); if (!r || !limbs.length) return { limbs, measured: false };
    const page = await this.harness.newPage(); try { const got = await page.call('limbs', r.file.toString('base64'), limbs); return { limbs: got ?? limbs, measured: !!got }; } finally { await page.close(); }
  }
  /** The newest reference with a ruler, and on it the boxes and limbs somebody read off it (PNG, base64). */
  async markedReference(boxes: { name: string; box: [number, number, number, number] }[], limbs: Limb[]): Promise<string | null> {
    const r = this.readReference(); if (!r) return null;
    const page = await this.harness.newPage(); try { return await page.call('marked', r.file.toString('base64'), boxes, limbs); } finally { await page.close(); }
  }
  private traces(): boolean { const r = this.current?.revision; return !!r && tracesPicture(this.program(r)); }
  /** Where the plan's parts show, against where they are in the reference. */
  async places(plan: Plan): Promise<Places> { const page = await this.ensurePage(); return comparePlaces(plan, await page.call('places', plan.parts.map(({ name, at, size }) => ({ name, at, size }))), this.traces()); }
  /** Parts of the plan that are mostly behind or inside something, in words. */
  async covered(plan: Plan, under = 0.45): Promise<{ name: string; line: string }[]> {
    const r = await (await this.ensurePage()).call('shown', plan.parts.map(({ name }) => ({ name })));
    return Object.entries(r).filter(([, x]) => x.seen < under).sort((a, b) => a[1].seen - b[1].seen).map(([name, x]) => ({ name, line: ` ${name}: only ${Math.round(x.seen * 100)}% of it shows${x.by ? `; ${x.by} is over it` : ''}. If it is sunk in that, move or shrink one of them; if it only stands behind, that may be right.` }));
  }
  /** The camera line that puts the plan's parts nearest to their places in the reference; null when there is nothing to gain. */
  async fittedCamera(plan: Plan): Promise<string | null> {
    if (this.traces()) return null;
    const f = await (await this.ensurePage()).call('fitCamera', plan.parts.filter(p => p.box).map(({ name, at, size, box }) => ({ name, at, size, box: box! }))); if (!f) return null;
    const far = Math.hypot(...f.position.map((v, i) => v - f.target[i]));
    return `const cam = new THREE.PerspectiveCamera(${f.fov}, 1, ${+(far / 50).toPrecision(2)}, ${+Math.max(100, far * 60).toPrecision(2)}); cam.position.set(${f.position.join(', ')}); cam.lookAt(${f.target.join(', ')}); arm.camera('hero', cam);`;
  }
  /** How each part of the plan covers its place in the reference; null where that cannot be told. */
  async outlines(plan: Plan): Promise<Record<string, Outline> | null> {
    const r = this.readReference(), parts = plan.parts.filter(p => p.box).map(p => ({ name: p.name, box: p.box! })); return r && parts.length ? (await this.ensurePage()).call('outlines', parts, r.file.toString('base64')) : null;
  }
  /** How well one part covers its place in the reference's outline, in words; '' when that cannot be told or it does. */
  async outlineOf(p: PlanPart): Promise<string> {
    const o = p.box ? (await this.outlines({ parts: [p] }))?.[p.name] : null; if (!o) return '';
    const bits = [o.missing >= 0.12 ? `${Math.round(o.missing * 100)}% of the reference's shape there is not covered by yours, mostly ${o.missingSide === 'all round' ? 'all round: it is too thin' : `at the ${o.missingSide}`}` : '', o.extra >= 0.12 ? `yours sticks out of it by ${Math.round(o.extra * 100)}%, mostly ${o.extraSide === 'all round' ? 'all round: it is too thick' : `at the ${o.extraSide}`}` : ''].filter(Boolean);
    return bits.length ? `OUTLINE of ${p.name}: ${bits.join('; ')}. Move and thicken until the red line in the picture is its edge.` : '';
  }
  /** How a part's colour differs from its place in the reference, in words; '' when it hardly does. */
  async colourOf(p: PlanPart): Promise<string> {
    const r = p.box ? this.readReference() : null, h = r ? await (await this.ensurePage()).call('hueOf', { name: p.name }, r.file.toString('base64'), p.box!) : null;
    return h && h.apart > 26 ? `Its colour, on average: ${h.theirs} in the reference, ${h.mine} in the scene (light and shade included): change its material colours by that much.` : '';
  }
  /** One part of the plan, large (PNG, base64). */
  async partSheet(p: PlanPart, size = 384): Promise<{ png: string; caption: string; found: boolean }> {
    const r = p.box ? this.readReference() : null; return (await this.ensurePage()).call('partSheet', { name: p.name, at: p.at, size: p.size }, r ? r.file.toString('base64') : null, p.box ?? null, size);
  }
  /** Compare the live scene with the newest reference picture: the first camera at the reference's shape. Null with no
   * reference. `png` is the render that was compared. */
  async compareReference(page: RunPage): Promise<{ comparison: Comparison; lines: string[]; png: string; reference: string; camera: string; ruled: [string, string, string] } | null> {
    const refs = this.references(), read = this.readReference(); if (!read) return null;
    const { file, width: rw, height: rh } = read;
    const w = 192, h = Math.max(96, Math.min(512, Math.round((w * rh) / rw)));
    const r = await page.call('referenceFrame', file.toString('base64'), w, h, 512, 16);
    const image = (b: string) => ({ width: w, height: h, channels: 4, data: new Uint8Array(Buffer.from(b, 'base64')) });
    const comparison = compare(image(r.reference), image(r.render));
    // Both pictures at one size (512 wide), so a model compares like with like and the reference costs what the render does.
    const bare = (u: string) => u.replace(/^data:image\/png;base64,/, '');
    return { comparison, lines: comparisonLines(comparison, refs.length, refs.length), png: bare(r.png), reference: bare(r.shownReference), camera: r.camera, ruled: [bare(r.ruledReference), bare(r.ruled), bare(r.over)] };
  }
  /** What the comparison said of a revision when it ran (null if there was no reference then). */
  comparison(rev: number): (Comparison & { lines: string[] }) | null {
    const f = path.join(this.revisionDir(rev), 'reference.json');
    try { return rev > 0 && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch { return null; }
  }
  /** The quality measures of a revision (empty if it did not run). */
  measures(rev: number): Measure[] {
    const f = path.join(this.revisionDir(rev), 'quality.json');
    try { return rev > 0 && existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as QualityReport).measures ?? [] : []; } catch { return []; }
  }
  facts(rev: number): Facts | null {
    const f = path.join(this.revisionDir(rev), 'facts.json');
    return rev > 0 && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Facts : null;
  }
  /** The stored record of a revision (its digest, gates, notes and seed), read from disk. */
  record(rev: number): RunResult {
    const d = this.revisionDir(rev);
    const rec = JSON.parse(readFileSync(path.join(d, 'run.json'), 'utf8'));
    return { ...rec, measures: rec.measures ?? [], facts: this.facts(rev), gates: JSON.parse(readFileSync(path.join(d, 'gates.json'), 'utf8')), digest: readFileSync(path.join(d, 'digest.txt'), 'utf8').trimEnd() };
  }

  /** Runs on one session are serialised, so two calls cannot write the same revision. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.hold(() => this.queue.then(work, work));
    this.queue = next.catch(() => undefined);
    return next;
  }
  /** Work under way on this session, for as long as its page may not be let go: a page can lie idle in the middle of it. */
  busy = 0;
  async hold<T>(work: () => Promise<T>): Promise<T> { this.busy++; try { return await work(); } finally { this.busy--; } }

  /** The brief's asset tier and the scene ids its subjects are built as, for the page's budget gate. */
  private tierOptions(): { tier?: string; subjects?: string[]; delivery?: string[] } {
    const b = this.brief(); if (!b) return {};
    return { ...(b.target.tier ? { tier: b.target.tier, subjects: b.subjects.map(s => s.object ?? s.id) } : {}), ...(b.delivery?.length ? { delivery: b.delivery } : {}) };
  }

  /** Whether the revision that stands describes its scene in the kit's calls (described.ts), and was not modelled freely. */
  isDescribed(): boolean { const n = this.standing(); if (!n) return false; try { return !!(this.record(n) as unknown as { options?: LoadOptions }).options?.described; } catch { return false; } }
  /** Run a program as a new revision. */
  run(code: string, { seed = 1, hands = this.hands, after }: { seed?: number; hands?: boolean; after?: string } = {}): Promise<RunResult> { return this.serial(() => this.runNow(code, seed, { ...(hands === false ? { hands } : {}), ...(after ? { after } : {}) })); }

  private async runNow(code: string, seed: number, opts: LoadOptions = {}): Promise<RunResult> {
    // What stops a program before anything is built, and can be read off its text alone, is put right and said; the evaluation runs what was sent.
    const put = opts.hands === false ? { code, said: [] as string[] } : await putRight(code); code = put.code;
    // A change to a scene that was put right stays put right, and keeps its camera, background and light: else a chair moved by hand would bring back every gap and lose the picture's colours.
    const from = this.standing(), before = from && this.assist !== true && existsSync(path.join(this.revisionDir(from), 'run.json')) ? this.record(from) as unknown as { taken?: Taken; options?: LoadOptions } : null;
    if (opts.assist === undefined && (this.assist || before?.options?.assist)) opts = { ...opts, assist: await this.assistFor(code, this.assist === true ? undefined : before?.taken ?? before?.options?.assist?.keep ?? {}) };
    if (opts.shape === undefined && (this.shape || before?.options?.shape)) opts = { ...opts, shape: this.shape ?? before?.options?.shape };
    if (opts.described === undefined && (this.described || before?.options?.described)) opts = { ...opts, described: true };
    if (opts.free === undefined && !opts.described && (this.free || before?.options?.free)) opts = { ...opts, free: true };
    if (opts.goes === undefined && (this.goes || before?.options?.goes)) opts = { ...opts, goes: this.goes ?? before?.options?.goes };
    if (opts.reference === undefined) opts = { ...opts, reference: this.referenceSize() ?? null };   // kept with the revision, also when there was none
    // A program that puts a movement on something is given those there are, and they stay with the revision: one kept for every scene comes to belong to this one.
    if (opts.movements === undefined && /\blike\b|\bmovement\b/.test(code)) { const all = this.movements(), used = Object.entries(all).filter(([n]) => code.includes(n)), take = used.length ? used : Object.entries(all).slice(0, 8); if (take.length) { opts = { ...opts, movements: Object.fromEntries(take) };  for (const [, m] of used) if (!existsSync(path.join(this.dir, 'movements', `${m.name}.json`))) this.saveMovement(m); } }
    // What the program takes of what was brought in comes to belong to the scene, and its page is told where each lies.
    // What it uses of what was brought in is put with the scene, which is whole by itself then. Where the files lie is worked out each time it is opened, never kept: a scene moves, and a record that came from elsewhere may say anything.
    if (opts.assets) { const { assets: _a, ...rest } = opts; void _a; opts = rest; } if (USES_ASSETS.test(code)) { const own = this.ownAssets(); for (const a of Object.values(this.assets())) if (!own[a.name] && code.includes(a.name)) copyAsset(this.harness.assetsDir(), this.assetsDir(), a); }
    // One that came with the request and that the program does not name goes to the first body it fits.
    if (this.mover && !code.includes(this.mover)) { const m = this.movements()[this.mover]; if (m) opts = { ...opts, mover: m.name, movements: { ...opts.movements, [m.name]: m } }; }
    // The revision this one was made from: the one the session stood at (an earlier one, after going back), else the newest.
    const parent = this.standing() ?? null;
    const revision = (this.revisions().at(-1) ?? 0) + 1;
    const dir = this.revisionDir(revision);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'program.js'), code);
    await this.dropPage();
    let { page, load, timedOut, assisted, taken } = await this.open(code, seed, opts);
    let measures: Measure[] = [];
    let facts: Facts | null = null, pageGates: GateResult[] = [], notes: string[] = [], declared: string[] = [], solve: string[] = [], claims: ClaimLine[] = [], responds = 0, problem = '';
    for (let again = false; ; again = true) {
      if (timedOut) problem = load.error!;
      else if (load.ok) {
        try {
          const res = await page!.timed(this.checkMs, 'check');
          // The result must have the expected shape: a program cannot opt out of measurement.
          const names = new Set(res?.gates?.map(g => g.gate));
          if (!res || !res.facts || !Array.isArray(res.facts.objects) || !GATES.every(g => g === 'runs' || g === 'hygiene' || g === 'facts' || names.has(g))) problem = 'the measurement returned an incomplete result; the program may have changed the harness interface';
          else { ({ facts, gates: pageGates, notes } = res); notes = [...put.said.map(n => `put right: ${n}`), ...notes]; declared = Array.isArray(res.declared) ? res.declared.map(String) : []; solve = Array.isArray(res.solve) ? res.solve.map(String) : []; claims = Array.isArray(res.claims) ? res.claims : []; responds = Number(res.responds) || 0; measures = cleanMeasures(res.measures, THRESHOLDS); }
        } catch (e) {
          problem = isTimeout(e) ? `measuring the scene timed out after ${this.checkMs / 1000} s` : `measuring the scene failed: ${String((e as Error).message ?? e).split('\n')[0].slice(0, 300)}`;
        }
      }
      // Graphics that die under a measurement, or a browser that does, say nothing about the program, unless it happens again.
      if (again || !page || !(page.lost() || page.closed())) break;
      await this.harness.renew(page); problem = ''; facts = null; ({ page, load, timedOut, assisted, taken } = await this.open(code, seed, opts));
    }
    // A page whose program did not run, or could not be measured, is of no more use, and is closed: only forgotten, each stayed open for as long as the harness ran.
    const usable = !timedOut && load.ok && !(problem && !facts); if (page && !usable) await this.harness.discard(page);
    this.current = { revision, page: usable ? page : null };
    this.stand(revision);
    // What this page computed goes into the content cache, so the pages opened next do not compute it again.
    if (facts && page) {
      const got = await this.harness.collect(page); notes = [...notes, ...got.notes];
      // A page that does not answer is not used again: the next step opens its own.
      if (got.hung) { await this.harness.discard(page); if (this.current) this.current.page = null; }
    }
    // Purity across pages: the same times, sampled in reverse order in a page of its own, must
    // give the same fingerprints. A lazy table filled from Math.random agreed within one page and
    // differed between pages.
    const mg = pageGates.find(x => x.gate === 'motion'), prints = (mg?.details as { fingerprints?: { t: number; parts: Record<string, string> }[] } | undefined)?.fingerprints;
    if (facts && mg?.ok && prints?.length) {
      const fresh = await this.open(code, seed, opts, true);
      try {
        const again = fresh.timedOut || !fresh.load.ok ? null : await fresh.page!.timed(CHECK_MS, 'motionFingerprints', [...prints].reverse().map(p => p.t));
        const byT = new Map((again ?? []).map(p => [p.t, p.parts]));
        const bad = prints.find(p => { const q = byT.get(p.t); return !q || Object.keys(p.parts).some(k => p.parts[k] !== q[k]); });
        if (!again) { mg.ok = false; mg.message = 'the program did not load again for the purity check in a fresh page'; }
        else if (bad) { const q = byT.get(bad.t) ?? {}, names = Object.keys(bad.parts).filter(k => bad.parts[k] !== q[k]).slice(0, 4), [here, there] = await Promise.all([page!.call('motionLabels', bad.t, names), fresh.page!.call('motionLabels', bad.t, names)]).catch(() => [{}, {}] as Record<string, Record<string, string>>[]), what = names.map(n => { const l = Object.keys(here[n] ?? {}).filter(k => here[n][k] !== there[n]?.[k]).slice(0, 3); return l.length ? `${n} (${l.map(k => `${k}: ${here[n][k].slice(0, 40)} and ${String(there[n]?.[k]).slice(0, 40)}`).join('; ')})` : n; }); mg.ok = false; mg.message = `${what.join(', ') || 'something'} is not a pure function of time: at t = ${bad.t.toFixed(2)} s it differs when the same times are sampled in reverse order in a fresh page. Compute every animated value from t alone: no state kept between calls (counters, caches or tables filled lazily from Math.random), and set every animated property from t each time.`; mg.ids = names; }
      } catch (e) { mg.ok = false; mg.message = isTimeout(e) ? `the purity check in a fresh page timed out after ${CHECK_MS / 1000} s` : String((e as Error).message ?? e).slice(0, 200); }
      await this.harness.discard(fresh.page!);
    }
    // Each responds claim clicks and changes the scene, so it runs in a page of its own.
    if (facts && responds) {
      const results: ClaimLine[] = [];
      for (let i = 0; i < responds; i++) {
        const fresh = await this.open(code, seed, opts, true);
        try { results.push(fresh.timedOut || !fresh.load.ok ? { text: `responds #${i + 1}`, ok: false, detail: 'the program did not load again for the click' } : await fresh.page!.timed(CHECK_MS, 'respond', i)); }
        catch (e) { results.push({ text: `responds #${i + 1}`, ok: false, detail: isTimeout(e) ? `the click timed out after ${CHECK_MS / 1000} s` : String((e as Error).message ?? e).slice(0, 200) }); }
        await this.harness.discard(fresh.page!);
      }
      let k = 0; claims = claims.map(c => (c.pending ? results[k++] ?? c : c));
      const g = pageGates.find(x => x.gate === 'claims'), bad = claims.filter(c => !c.ok);
      if (g) { g.ok = !bad.length; g.message = bad.length ? bad.slice(0, 4).map(c => `${c.text}: ${c.detail}`).join(' | ') + (bad.length > 4 ? ` | +${bad.length - 4} more` : '') : undefined; }
    }
    if (facts) writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(facts));
    // Host-side gates. `runs` also counts WebGL problems, which Chrome logs only as warnings.
    const pageProblems = page && !timedOut ? [...page.errors(), ...page.webglProblems()] : [];
    const syntax = !load.ok && /^SyntaxError/.test(load.error ?? '') ? await syntaxAt(code) : linesAt(code, load.ok ? '' : load.error ?? '');
    // It ran, and only the measuring took too long: for whoever models freely that is told, and nothing more.
    const unmeasured = !!opts.free && load.ok && !facts && /^measuring the scene timed out/.test(problem), runs: GateResult = unmeasured ? { gate: 'runs', ok: true, noted: `${problem}: there are too many separate meshes, or finely made surfaces that touch one another. It runs, and nothing in it was measured` } : problem ? { gate: 'runs', ok: false, message: problem }
      : !load.ok ? { gate: 'runs', ok: false, message: `the program failed: ${stable(load.error ?? 'unknown error').split('\n')[0].slice(0, 600).replace(/\.$/, syntax ? '' : '.')}${syntax ? `. ${syntax}` : ''}` }
      : pageProblems.length ? { gate: 'runs', ok: false, message: `${pageProblems.length} error(s) in the page: ${stable(pageProblems[0]).slice(0, 300)}` }
      : { gate: 'runs', ok: true };
    const stale = staleApis(code);
    const hygiene: GateResult = stale.length ? { gate: 'hygiene', ok: false, message: stale.slice(0, 4).map(x => `line ${x.line}: ${x.token} (${x.fix})`).join(' | ') } : { gate: 'hygiene', ok: true };
    // Facts from research are checked on the measured scene.
    const fc = facts ? factsGate(facts, this.pack(), this.brief()) : null;
    if (fc) notes = [...notes, ...fc.notes];
    const changed = this.brief()?.profileChanges;
    if (changed?.length) notes = [...notes, `budget: ${changed.at(-1)} (confirmed by the caller)`];
    const byName = new Map(pageGates.map(g => [g.gate, g]));
    // Whoever models freely answers for the form: two things that go into each other may be meant so. It is told of all that was measured, and only a scene that does not run, shows nothing or
    // names what this three.js has not is no scene.
    if (opts.free) for (const g of pageGates) if (!g.ok && !HELD.has(g.gate)) { notes.push(`noted, ${g.gate}: ${(g.message ?? '').slice(0, 420)}`); g.noted = g.message ?? ''; g.ok = true; g.message = undefined; }
    const gates = GATES.map(g => (g === 'runs' ? runs : g === 'hygiene' ? hygiene : g === 'facts' ? fc?.gate : byName.get(g))).filter((g): g is GateResult => !!g);
    if (facts) writeFileSync(path.join(dir, 'quality.json'), JSON.stringify({ revision, browser: this.harness.environment.browser, pinned: this.harness.environment.pinned, measures } satisfies QualityReport, null, 2));
    // With a reference picture, how near the picture is to it: a number to drive up and where the two differ.
    let reference: string[] = [];
    if (facts && page && !timedOut) {
      try { const c = await this.compareReference(page); if (c) { reference = c.lines; writeFileSync(path.join(dir, 'reference.json'), JSON.stringify({ ...c.comparison, picture: this.references().length, camera: c.camera }, null, 2)); writeFileSync(path.join(dir, 'reference-view.png'), Buffer.from(c.png, 'base64')); } }
      catch (e) { notes = [...notes, `the reference picture could not be compared: ${String((e as Error)?.message ?? e).replace(/[^\x20-\x7e]/g, '?').slice(0, 160)}`]; }
    }
    const result: RunResult = { session: this.id, revision, ok: false, load, errors: page && !timedOut ? page.errors() : [], webgl: page && !timedOut ? page.webglProblems() : [], blocked: page ? page.blocked : [], dir, facts, gates, notes, declared, solve, claims, digest: '', measures, ...(assisted?.length ? { assisted } : {}) };
    // Host gates see the page's result; each that runs is listed and counted like a page gate.
    const pageCount = gates.length;
    gates.push(...(facts ? await runHostGates(this, result) : []));
    writeFileSync(path.join(dir, 'gates.json'), JSON.stringify(gates, null, 2));
    const report = (short: boolean) => facts
      ? digest({ revision, seed, facts, previous: this.lastGoodFacts(revision), gates: gates.map(g => ({ gate: g.gate, ok: g.ok, message: g.message, ids: g.ids })), quality: measures, look: this.advice, reference, assisted, short, notes, declared, solve, claims, motion: (gates.find(g => g.gate === 'motion')?.details as { motions?: { name: string; kind: string; duration: number | null; loop: string; hash?: string }[] } | undefined)?.motions })
      : unmeasured ? `REV ${revision} · seed ${seed} · it runs, and nothing in it was measured\n noted, runs: ${runs.noted}. Many of one thing are better one InstancedMesh, which also runs far better.\n`
      : `REV ${revision} · seed ${seed} · the program did not finish running\nGATES 1 fail\n FAIL runs           ${runs.message}\n${stable(load.error ?? '').split('\n').slice(1).join('\n').slice(0, 2500)}`;
    // The whole report is kept with the revision (arm_state status, arm_sense); a guided model that sees its picture is handed the short one.
    writeFileSync(path.join(dir, 'digest.txt'), report(false) + '\n');
    result.digest = report(!!this.assist); result.ok = !!facts && pageCount === GATES.length && gates.every(g => g.ok);
    const { facts: _f, ...rec } = result;
    // The options are kept with the revision, so reverting to it loads it the same way.
    writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ ...rec, ...(taken ? { taken } : {}), parent, seed, options: opts, environment: this.harness.environment }, null, 2));
    return result;
  }

  /** Open a fresh page and load a program into it, with a time limit. The program is served
   * from a one-time random path and dropped after loading, so no program can read another. */
  private async open(code: string, seed: number, opts: LoadOptions = {}, ranBefore = false): Promise<Opened> {
    const home = this.harness.launched; let r: Opened | null = null, problem: unknown = null;
    try { r = await this.openOnce(code, seed, opts, ranBefore); } catch (e) { problem = e; }
    if (r ? !r.page?.lost() : !GRAPHICS_LOST.test(String((problem as Error)?.message ?? problem)) && home === this.harness.launched && home.browser.isConnected()) { if (r) return r; throw problem; }
    // The browser gives no page graphics again once they have died, so every later run failed the same way: a new browser, and the program once more.
    await (r?.page ? this.harness.renew(r.page) : this.harness.newGraphics(home)); return this.openOnce(code, seed, opts, ranBefore);
  }
  private async openOnce(code: string, seed: number, opts: LoadOptions, ranBefore: boolean): Promise<Opened> {
    // A program that has run once is known to end. Opened again on a busier machine it may need longer than it did, and was then said not to load.
    // What a program describes and the kit makes (a person dressed, a wood) takes the kit longer than parts a program places, and no line of the program can be made quicker.
    const limit = this.harness.loadMs * (ranBefore || pagesOf(code).some(p => p !== 'shapes' /* parts of its own, in geo and mat */) ? 3 : 1);
    await this.harness.makeRoom(this); const page = await this.harness.newPage({ seed });
    // A revision opened again is given the picture's shape it was built with, not that of a reference attached since.
    const shape = opts.reference !== undefined ? opts.reference : this.referenceSize();
    const url = `/p/${randomBytes(16).toString('hex')}/program.js`;
    this.harness.server.put(url, code);
    // The brief's target profile is the default budget; the program can still set its own.
    const { assist, assets: _stored, ...plain } = opts; void _stored; const lent = USES_ASSETS.test(code) ? Object.values(this.assets()).map(a => ({ ...a, url: `/assets/${this.id}/${fileOf(a)}` })) : null; if (lent) { this.harness.server.mount(`/assets/${this.id}/`, this.assetsDir()); (plain as LoadOptions).assets = lent; } let done: string[] | undefined, taken: Taken | undefined, ran = false;
    try {
      await page.watch();
      const load = await page.timed(limit, 'load', url, seed, this.brief()?.target.profile ?? null, { ...plain, ...this.tierOptions(), ...(this.harness.calibration ? { calibration: true } : {}), ...(shape ? { reference: shape } : {}) });
      ran = true;
      // Every page of the revision is put right the same way, so its pictures and its export agree with what was measured.
      if (load.ok && assist) { try { ({ lines: done, taken } = await page.timed(CHECK_MS, 'assist', assist)); } catch (e) { if (isTimeout(e)) throw e; done = [`the harness could not put the scene right by itself: ${String((e as Error)?.message ?? e).split('\n')[0].slice(0, 160)}`]; } }
      return { page, load, timedOut: false, assisted: done, taken };
    }
    catch (e) {
      if (!isTimeout(e)) { await this.harness.discard(page); throw e; }
      // Where it was when the time ran out says whether it was stuck or only slow, which a model cannot find out by itself.
      const at = ran ? null : await page.whereNow(), line = at ? code.split('\n')[at.line - 1]?.trim().slice(0, 110) : '';
      const error = ran ? `measuring the scene timed out after ${CHECK_MS / 1000} s` : !at ? `timed out after ${limit / 1000} s while the program ran; look for an infinite loop or an await that never resolves` : `timed out after ${limit / 1000} s while the program ran; it was at line ${at.line} then: ${line}. ${at.helper ? 'That call was still at work, so the program is too slow, not stuck: a cell twice as large takes about a quarter of the time, and fewer rows, copies or points help likewise' : 'Look for a loop there that does not end, or does far too much'}`;
      return { page, load: { ok: false, error, ms: limit, objects: 0, cameras: [], autoCamera: false }, timedOut: true };
    } finally { this.harness.server.drop(url); }
  }

  /** Facts of the newest earlier revision that ran, for the digest's change list. */
  private lastGoodFacts(rev: number): Facts | null {
    for (let r = rev - 1; r > 0; r--) { const f = this.facts(r); if (f) return f; }
    return null;
  }

  /** The revision the scene stands at: the one that is open, or else the one it was left on. That is not always the newest: a run keeps an earlier, better one, and
   * an export from the command line, which is a program of its own, gave out the version the run had turned down. A scene left before this was written down has
   * what the app says of it. */
  standing(): number | undefined {
    if (this.current) return this.current.revision; const revs = this.revisions();
    for (const [file, key] of [['standing.json', 'revision'], ['app.json', 'current']]) try { const r = (JSON.parse(readFileSync(path.join(this.dir, file), 'utf8')) as Record<string, unknown>)[key]; if (typeof r === 'number' && revs.includes(r)) return r; } catch { /* not there, or not sound */ }
    return revs.at(-1);
  }
  private stand(revision: number): void { writeFileSync(path.join(this.dir, 'standing.json'), JSON.stringify({ revision })); }

  /** Make an earlier revision current and load it into a fresh page with its own seed. */
  revert(rev: number): Promise<RunResult> { return this.serial(() => this.revertNow(rev)); }
  private async revertNow(rev: number): Promise<RunResult> {
    if (!this.revisions().includes(rev)) throw new Error(`session ${this.id} has no revision ${rev}`);
    await this.dropPage();
    const rec = this.record(rev);
    const seed = (rec as unknown as { seed?: number }).seed ?? 1, opts = (rec as unknown as { options?: LoadOptions }).options ?? {};
    const ranBefore = !!rec.load?.ok, { page, load, timedOut } = await this.open(this.program(rev), seed, opts, ranBefore);
    const usable = !timedOut && load.ok; if (page && !usable) await this.harness.discard(page);
    this.current = { revision: rev, page: usable ? page : null, ...(usable ? {} : { why: `${stable(load.error ?? 'unknown error').split('\n')[0].slice(0, 400).replace(/\.?$/, '.')}${ranBefore ? ' It ran before, so the machine is probably busy: ask again in a while' : ' Fix it and run again'}` }) };
    this.stand(rev);
    return rec;
  }

  /** A sheet of views of any revision: the current one from its live page, another from a page of
   * its own that is closed after (the referee compares two revisions on identical views). */
  sheetOf(rev: number, kind: 'overview' | 'form' | 'marks' | 'ortho' | 'wire', size = 384): Promise<{ png: string; caption: string }> {
    return this.serial(async () => {
      if (this.current?.revision === rev && this.livePage()) return this.livePage()!.call('look', kind, size);
      if (!this.revisions().includes(rev)) throw new Error(`session ${this.id} has no revision ${rev}`);
      const rec = this.record(rev) as unknown as { seed?: number; options?: LoadOptions };
      const { page, load, timedOut } = await this.open(this.program(rev), rec.seed ?? 1, rec.options ?? {}, this.record(rev).load?.ok);
      try {
        if (timedOut || !load.ok) throw new Error(`revision ${rev} did not load, so it cannot be shown`);
        return await page!.timed(CHECK_MS, 'look', kind, size);
      } finally { await this.harness.discard(page!); }
    });
  }

  /** The revision with the fewest failing gates (the latest on a tie). */
  /** The revision with the fewest failing checks, the latest of them; of those `which` lets through. */
  best(which: (rev: number) => boolean = () => true): { revision: number; failing: number } | null {
    let best: { revision: number; failing: number; ran: boolean } | null = null;
    for (const r of this.revisions()) {
      if (!which(r)) continue; const f = path.join(this.revisionDir(r), 'gates.json'); if (!existsSync(f)) continue;
      const failing = (JSON.parse(readFileSync(f, 'utf8')) as GateResult[]).filter(g => !g.ok).length;
      // A program that never ran fails one check (`runs`) and has no scene: it never beats one that ran, however many
      // checks that one fails. A real run ended standing on such a revision, with a built scene one step behind it.
      const ran = existsSync(path.join(this.revisionDir(r), 'facts.json'));
      if (!best || (ran && !best.ran) || (ran === best.ran && failing <= best.failing)) best = { revision: r, failing, ran };
    }
    return best;
  }

  /** The live page of the current revision, reloading it if it was dropped (for example after
   * a browser restart). Throws if there is no revision or it did not load. */
  async ensurePage(): Promise<RunPage> {
    // Looked at again when its turn comes: of two calls that find no page, the second uses the page the first opened, and does not close it to open its own.
    if (!this.livePage()) await this.serial(async () => {
      if (this.livePage()) return; const rev = this.standing();
      if (!rev) throw new Error(`session ${this.id} has no revisions; call arm_run first`); await this.revertNow(rev);
    });
    if (!this.current?.page) throw new Error(`revision ${this.current?.revision} did not load, so it cannot be measured${this.current?.why ? `: ${this.current.why}` : '; fix it and run again'}`);
    this.current.page.touch(); return this.current.page;
  }

  /** The page the session holds, unless its graphics died or its browser is gone: such a page answers nothing any more. */
  private livePage(): RunPage | null { const p = this.current?.page; return p && !p.lost() && !p.closed() ? p : null; }

  /** Lets the live page go; the session stays, and opens its revision again when a page is asked for. */
  async rest(): Promise<void> { await this.dropPage(); }
  private async dropPage(): Promise<void> { const p = this.current?.page; if (this.current) this.current.page = null; if (p) await this.harness.discard(p); }
  async close(): Promise<void> { await this.dropPage(); this.current = null; }
}

/** Scenes whose page is kept open at once, and how long one has to have been left alone before it may be let go. */
const LIVE_PAGES = 6, RESTING_MS = 10_000;

export class Harness {
  livePages = LIVE_PAGES; restingMs = RESTING_MS; loadMs = LOAD_MS;
  launched!: Launched; server!: Server; environment!: Environment; workDir!: string;
  /** The folder of calibration reference models, served to the page; set only by the acceptance runner. */
  calibration: string | null = null;
  /** The folder of base bodies served to the page at /characters/, if there is one. */
  characters: string | null = null;
  /** Movements read from clips that every scene may use. */
  movementsDir(): string { return path.join(this.workDir, 'movements'); }
  /** Models and pictures that were brought in for every scene. */
  assetsDir(): string { return path.join(this.workDir, 'assets'); }
  /** The browser of the moment, for pages that are no scene: a clip that is looked at. */
  async plainBrowser(): Promise<import('playwright').Browser> { if (!this.launched.browser.isConnected()) await this.restartBrowser(); return this.launched.browser; }
  /** How well each model sees where things are, as it was measured (eye.ts). */
  eyes(): Eyes { return (this.seers ??= new Eyes(path.join(this.workDir, 'eyes.json'))); } private seers: Eyes | null = null;
  /** Results of expensive operations, by the hash of their inputs; shared by the sessions of this work directory. */
  cache!: ContentCache;
  private sessions = new Map<string, Session>();
  private software = false;

  static async start(opts: StartOptions = {}): Promise<Harness> {
    const h = new Harness();
    h.software = !!opts.software;
    h.workDir = path.resolve(opts.workDir ?? path.join(ROOT, '.armature'));
    mkdirSync(path.join(h.workDir, 'sessions'), { recursive: true });
    h.launched = await launchBrowser({ software: opts.software });
    h.server = await startServer();
    h.cache = new ContentCache(path.join(h.workDir, 'cache'));
    h.server.mount('/cache/', h.cache.dir);
    if (opts.calibration) { h.calibration = path.resolve(opts.calibration); h.server.mount('/calibration/', h.calibration); }
    // Base bodies the owner fetched (CC0), for person(): the work folder's own, else this checkout's.
    const characters = opts.characters === null ? undefined : opts.characters ? path.resolve(opts.characters) : [path.join(h.workDir, 'characters')].find(d => existsSync(d));
    if (characters) { h.server.mount('/characters/', characters); h.characters = characters; }
    // Start-up assertion: record the renderer, and refuse a silent software fallback.
    const probe = await openRunPage(h.launched.browser, h.server.origin);
    const info = await probe.call('info');
    await probe.close();
    const software = isSoftwareRenderer(info.renderer);
    if (software && !opts.software && !opts.allowSoftwareFallback) {
      await h.stop();
      throw new Error(`GPU rendering was requested but the browser fell back to software (${info.renderer})`);
    }
    h.environment = { browser: h.launched.version, browserSource: h.launched.choice.source, browserPath: h.launched.choice.executablePath ?? `channel:${h.launched.choice.channel ?? 'default'}`, pinned: h.launched.choice.source === 'playwright', renderer: info.renderer, software, three: info.three, node: process.version };
    return h;
  }

  /** Store what a page computed for the content cache. The host names each entry from its inputs. */
  async collect(page: RunPage, ms = 30_000): Promise<{ notes: string[]; hung: boolean }> {
    const notes: string[] = []; let hung = false;
    try {
      const made = await page.timed(ms, 'produced');
      let total = 0;
      for (const e of Array.isArray(made) ? made.slice(0, 64) : []) {
        const bytes = Buffer.from(String(e?.base64 ?? ''), 'base64'); total += bytes.length;
        if (total > 256 * 2 ** 20) { notes.push('cache: one run may store at most 256 MB; the rest was not stored'); break; }
        const r = this.cache.put(String(e?.canonical ?? ''), bytes);
        if (!r.key) notes.push(`cache: a result was not stored (${r.refused})`);
      }
    } catch (e) { hung = isTimeout(e); notes.push(`cache: results could not be collected (${hung ? 'the page did not answer' : String((e as Error).message ?? e).split('\n')[0].slice(0, 120)})`); }
    return { notes, hung };
  }

  /** Close a page; if it is hung (a busy loop holds its main thread), restart the browser. */
  async discard(page: RunPage): Promise<void> {
    const closed = await Promise.race([page.close().then(() => true, () => true), new Promise<boolean>(r => setTimeout(() => r(false), 5000))]);
    for (const s of this.sessions.values()) if (s.current?.page === page) s.current.page = null;
    if (!closed && this.homes.get(page) === this.launched) await this.restartBrowser();
  }

  /** A live page holds a scene's memory, 150 MB for a cube and more for a town, and a session kept its own for as long as the program ran: a test file with
   * a hundred sessions held 11 GB and brought a machine down. So the pages used longest ago are let go; ensurePage opens one again when it is asked for.
   * One used in the last seconds is left alone, since whoever has it may still be between two questions, and so is one whose session has work under way. */
  async makeRoom(but?: Session): Promise<void> {
    const live = [...this.sessions.values()].filter(s => s !== but && s.current?.page).sort((a, b) => b.current!.page!.idle() - a.current!.page!.idle());
    let over = live.length - (this.livePages - 1);
    for (const s of live) { if (over <= 0) break; if (s.busy || (s.current?.page?.idle() ?? 0) <= this.restingMs) continue; over--; await s.rest(); }
  }

  /** Which browser each page was opened in; a page that is not in the browser of the moment is on its way out. */
  private homes = new Map<RunPage, Launched>();
  private replacing: Promise<void> | null = null; private renewing: Promise<void> | null = null; private retired = new Set<Launched>();
  /** Pages on their way: one that is still opening is work too, and on a busy machine that takes a second or more. */
  private opening = new Map<Launched, number>();
  /** Every page is opened here: in the browser of the moment, after one that is being replaced has been, and in a new one if it is gone altogether. */
  async newPage(opts: { seed?: number } = {}): Promise<RunPage> {
    await this.replacing; if (!this.launched.browser.isConnected()) await this.restartBrowser();
    const home = this.launched, count = (by: number) => { const n = (this.opening.get(home) ?? 0) + by; if (n) this.opening.set(home, n); else this.opening.delete(home); };
    count(1);
    try {
      const page = await openRunPage(home.browser, this.server.origin, opts);
      for (const p of this.homes.keys()) if (p.closed()) this.homes.delete(p);
      this.homes.set(page, home); return page;
    } finally { count(-1); }
  }

  /** The page's graphics are gone, or the page itself: it is closed, and the browser replaced if it is the browser that is at fault. */
  async renew(page: RunPage): Promise<void> { const home = this.homes.get(page) ?? this.launched; await this.discard(page); await this.newGraphics(home); }

  /** A new browser in place of one whose graphics died, unless somebody has replaced it already. A crash meets every scene at once, so one looks and the others
   * wait. It is looked at in a page of the harness's own: a program that only writes the message of a crash takes the browser from nobody. */
  async newGraphics(old: Launched): Promise<void> {
    while (this.renewing) await this.renewing;
    if (this.launched !== old) return;
    const work = (async () => {
      let alive = false;
      if (old.browser.isConnected()) try { const p = await openRunPage(old.browser, this.server.origin); try { await p.call('info'); alive = !p.lost(); } finally { await p.close(); } } catch { /* no graphics for this page either */ }
      if (!alive) await this.restartBrowser();
    })();
    this.renewing = work.then(() => undefined, () => undefined).finally(() => { this.renewing = null; });
    await work;
  }

  /** Somebody is at work in this browser: a page of it is being opened, is answering or answered a moment ago, or a scene with work under way holds one. */
  private inUse(b: Launched): boolean {
    if (this.opening.has(b)) return true;
    const held = new Set([...this.sessions.values()].filter(s => s.busy).map(s => s.current?.page));
    return [...this.homes].some(([p, home]) => home === b && !p.closed() && (p.idle() < 3000 || held.has(p)));
  }
  private async shut(b: Launched): Promise<void> { await Promise.race([b.browser.close().catch(() => undefined), new Promise(r => setTimeout(r, 5000))]); this.retired.delete(b); }

  /** Replace the browser, once however many ask for it at the same time. Every session's live page is dropped and opened again on next use. Work that is under
   * way in the old browser is not cut off: that is closed when the work is done, or after a minute. */
  restartBrowser(): Promise<void> {
    return this.replacing ??= (async () => {
      const old = this.launched, wait = this.inUse(old);
      for (const s of this.sessions.values()) if (s.current && !s.busy) s.current.page = null;
      if (!wait) await this.shut(old);
      this.launched = await launchBrowser({ software: this.software });
      if (wait) {
        this.retired.add(old); const until = Date.now() + 60_000;
        void (async () => { while (this.retired.has(old) && this.inUse(old) && Date.now() < until) await new Promise(r => setTimeout(r, 250)); if (this.retired.has(old)) await this.shut(old); })();
      }
    })().finally(() => { this.replacing = null; });
  }

  /** Open a new session, or reopen an existing one by id. */
  session(id?: string): Session {
    if (id && this.sessions.has(id)) return this.sessions.get(id)!;
    const sid = id ?? randomBytes(4).toString('hex');
    if (!/^[a-z0-9-]{1,40}$/.test(sid)) throw new Error('session ids are lowercase letters, digits and dashes');
    const dir = path.join(this.workDir, 'sessions', sid);
    mkdirSync(path.join(dir, 'revisions'), { recursive: true });
    const s = new Session(this, sid, dir);
    // Every session records what it was measured with, not only evaluation runs.
    // Written once: a scene reopened later keeps the record of what it was first measured with (each revision's run.json has its own).
    if (!existsSync(path.join(dir, 'environment.json'))) writeFileSync(path.join(dir, 'environment.json'), JSON.stringify(this.environment, null, 2));
    this.sessions.set(sid, s);
    return s;
  }

  /** Lets a session go that nobody will ask for again. Its folder stays. */
  async forget(id: string): Promise<void> { const s = this.sessions.get(id); this.sessions.delete(id); await s?.close(); }

  async stop(): Promise<void> {
    await this.replacing?.catch(() => undefined);
    for (const s of this.sessions.values()) await s.close();
    await Promise.all([...this.retired].map(b => this.shut(b)));
    await this.launched?.browser.close();
    await this.server?.close();
  }
}
