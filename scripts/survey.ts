// What a described program says that the kit does not know. Every thing, vehicle, boat and aircraft in the programs given is made here in plain Node,
// without a browser and without a picture, and what the kit had to put right or leave out is counted: the words most often refused come first.
//
//   node scripts/survey.ts <program.js or folder>...           what was refused, and in how many programs
//   node scripts/survey.ts --find 'touched nothing' <...>      every place where a remark matches
//   node scripts/survey.ts --all <...>                         every call with all that was said of it
//   node scripts/survey.ts --notes out.json <...>              also written down; programs that are in there already are not made again
//
// A program is read as a run reads it (names left out, signs put right), then run with a stand-in for the kit that only writes down what is asked of it: in a
// context without files, network or processes, in a process that may neither write nor start anything. It is for programs from your own builds all the same.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { putRight } from '../src/host/names.ts';

type Calls = { call: string; id: string; spec: unknown }[];
interface Program { file: string; code: string }
interface Remark { file: string; call: string; notes: string[]; error?: string; ms: number }
const MAKERS = ['thing', 'vehicle', 'boat', 'aircraft'] as const, MARK = 'ARMATURE_SURVEY';

function programs(list: string[]): string[] {
  return list.flatMap(p => { const f = resolve(p); if (!existsSync(f)) { console.error(`not found: ${p}`); return []; } return statSync(f).isDirectory() ? programs(readdirSync(f).sort().filter(n => n !== 'node_modules' && !n.startsWith('.')).map(n => join(f, n))) : /\.m?js$/.test(f) ? [f] : []; });
}
/** What a program asks of the four that make objects. Everything else it reaches for gives back a stand-in that takes any call. */
async function asked({ file, code }: Program): Promise<Calls> {
  const out: Calls = [], any: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : any), apply: () => any, construct: () => any as object });
  const plain = (x: unknown): unknown => { try { return JSON.parse(JSON.stringify(x) ?? 'null'); } catch { return null; } }, sdk = new Proxy({}, { get: (_t, k) => ((MAKERS as readonly unknown[]).includes(k) ? (id: unknown, spec: unknown) => { out.push({ call: String(k), id: String(id), spec: plain(spec) }); return any; } : any) });
  const text = code.replace(/^\s*import\s.*$/gm, '').replace(/export\s+default\s+/, 'globalThis.build = '), quiet = { log() {}, warn() {}, error() {}, info() {}, debug() {} }, box = vm.createContext({ THREE: any, console: quiet, build: undefined }, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(text, box, { timeout: 5000, filename: file }); const build = (box as { build?: unknown }).build; if (typeof build === 'function') await Promise.race([build({ sdk, notes: [], allow: any, scene: any, seed: 1 }), new Promise((_, no) => setTimeout(() => no(new Error('it did not end')), 5000).unref())]); return out;
}
/** Letters and labels are drawn on a canvas, of which there is none here: one that takes everything and shows nothing does for shapes. */
function canvas(): void {
  const brush = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? (s: string) => ({ width: String(s).length * 10 }) : k === 'getImageData' || k === 'createImageData' ? (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : typeof k === 'string' && /^(fillStyle|strokeStyle|font|lineWidth|globalAlpha|text|lineCap|lineJoin|filter|shadow)/.test(k) ? '' : () => undefined), set: () => true });
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 1, height: 1, getContext: () => brush }), createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) };
}
async function survey(list: Program[]): Promise<Remark[]> {
  canvas(); const { onMend } = await import('../src/page/mend.ts'), kit = await import('../src/page/things/index.ts'), THREE = await import('three'), lent = { seed: 1, form: () => new THREE.BoxGeometry(0.1, 0.1, 0.1) } as never, make = kit as unknown as Record<string, (id: string, spec: unknown, lent: never, water?: boolean) => unknown>, all: Remark[] = [];
  for (const program of list) { const { file } = program; let list: Calls = [], broke = ''; try { list = await asked(program); } catch (e) { broke = String(e).slice(0, 160); }
    for (const c of list) { const notes: string[] = [], t0 = Date.now(); let error: string | undefined; onMend((t: string) => notes.push(t)); try { make[c.call](c.id, c.spec, lent, true); } catch (e) { error = String((e as Error).stack ?? e).split('\n').slice(0, 3).join(' | '); } all.push({ file, call: `${c.call} "${c.id}"`, notes, ...(error ? { error } : {}), ms: Date.now() - t0 }); }
    if (!list.length) all.push({ file, call: '', notes: [], ...(broke ? { error: broke } : {}), ms: 0 }); } return all;
}
function told(all: Remark[], find: string | null, every: boolean): void {
  const made = all.filter(c => c.call), short = (f: string): string => f.split('/').slice(-2).join('/'), files = new Set(all.map(c => c.file)), notes = made.reduce((n, c) => n + c.notes.length, 0); console.log(`${files.size} programs, ${made.length} objects, ${notes} remarks (${(notes / Math.max(1, made.length)).toFixed(2)} for each), ${made.filter(c => c.error).length} errors`);
  for (const c of all) if (c.error) console.log(`${c.call ? 'ERROR' : 'NOT RUN'} ${short(c.file)} ${c.call}: ${c.error}`);
  if (find || every) { const r = new RegExp(find ?? '.'); for (const c of made) { const l = c.notes.filter(n => r.test(n)); if (every && !l.length) continue; for (const n of l) console.log(`${short(c.file)}: ${n.replace(/ \((?:it has|there are) [^)]*\)/g, '')}`); } return; }
  const count = (m: Map<string, Set<string>>, k: string, f: string): void => { (m.get(k) ?? m.set(k, new Set()).get(k)!).add(f); }, no = new Map<string, Set<string>>(), other = new Map<string, Set<string>>();
  for (const c of made) for (const n of c.notes) { const m = /: it has no ((?:"[^"]*"(?:, )?)+)/.exec(n); if (m) { const what = /part "([^"]*)"/.exec(n)?.[1]?.replace(/-?\d+$/, '') ?? c.call.split(' ')[0]; for (const w of m[1].match(/"[^"]*"/g)!) count(no, `${w} of ${what}`, c.file); } else count(other, n.replace(/ \((?:it has|there are) [^)]*\)/g, '').replace(/"[^"]*"/g, '"…"').replace(/-?\d+(\.\d+)?/g, '#').slice(0, 150), c.file); }
  const top = (m: Map<string, Set<string>>, k: number): string[] => [...m].sort((a, b) => b[1].size - a[1].size).slice(0, k).map(([w, s]) => `${String(s.size).padStart(4)}  ${w}   ${[...s].slice(0, 2).map(short).join(', ')}`); console.log(`\nMembers nobody has (${no.size}), by the number of programs that use them:\n${top(no, 40).join('\n')}\n\nWhat was put right (${other.size} kinds):\n${top(other, 40).join('\n')}`);
}

const argv = process.argv.slice(2), take = (k: string): string | null => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1] ?? null; }, find = take('--find'), into = take('--notes'), every = argv.includes('--all'), files = programs(argv.filter(a => !a.startsWith('--')));
if (process.env[MARK] === '1') { const list = JSON.parse(readFileSync(0, 'utf8')) as Program[]; process.stdout.write(`\n${MARK}${JSON.stringify(await survey(list))}`); }
else if (!files.length) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exitCode = 1; }
else {
  const had = into && existsSync(into) ? JSON.parse(readFileSync(into, 'utf8')) as Remark[] : [], done = new Set(had.map(c => c.file)), left = files.filter(f => !done.has(f));
  // A dozen at a time, each lot in a process of its own: one program that never ends takes no other with it.
  for (let i = 0; i < left.length; i += 12) { const lot = await Promise.all(left.slice(i, i + 12).map(async file => ({ file, code: (await putRight(readFileSync(file, 'utf8'))).code }))), r = spawnSync(process.execPath, ['--max-old-space-size=1200', '--permission', '--allow-fs-read=*', '--no-warnings', fileURLToPath(import.meta.url)], { input: JSON.stringify(lot), env: { PATH: process.env.PATH, [MARK]: '1' }, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 300000 }), at = r.stdout?.lastIndexOf(MARK) ?? -1; if (at < 0) { console.error(`these did not come to an end: ${lot.map(p => p.file).join(', ')}\n${String(r.stderr).slice(0, 600)}`); continue; } had.push(...JSON.parse(r.stdout.slice(at + MARK.length)) as Remark[]); if (into) writeFileSync(into, JSON.stringify(had)); }
  told(had.filter(c => files.includes(c.file)), find, every);
}
