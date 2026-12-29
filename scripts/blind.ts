// Marks by people, given blind, beside the marks of an AI judge.
//   node scripts/blind.ts make <list.json> <out folder> [--seed n]   writes sheet.html (to send) and key.json (to keep)
//   node scripts/blind.ts score <out folder> <marks.json...>         sets the marks that came back against the AI's
// list.json: {"title", "scenes": [{"id", "sentence", "pictures": [{"file", "from", "ai"?}]}]}. A file is read from the
// folder of list.json; one that is not there counts as a scene that did not run. Nothing on the sheet says which
// picture is which: that is in key.json only.
import { execFileSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface Picture { file: string; from: string; ai?: number }
export interface Scene { id: string; sentence: string; pictures: Picture[] }
export interface List { title: string; scenes: Scene[] }
export interface Keyed extends Picture { letter: string; ran: boolean }
export interface Key { title: string; seed: number; scenes: { id: string; sentence: string; pictures: Keyed[] }[] }
export interface Mark { scene: string; letter: string; mark: number | null; comment?: string }
export interface Marks { judge: string; sheet: string; marks: Mark[] }
export interface Label { from: string; judge: number | null; judged: number; ai: number | null; aiJudged: number }
export interface Result { judge: string; labels: Label[]; pairs: number; same: number; apart: number | null; compared: number }

/** A small seeded generator (mulberry32): the same seed gives the same order on any computer. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items], next = random(seed);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const letter = (i: number): string => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

const halfStep = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 10 && Number.isInteger(n * 2);

function checkList(list: List): void {
  if (typeof list?.title !== 'string' || !Array.isArray(list.scenes) || !list.scenes.length) throw new Error('the list needs a title and at least one scene');
  const ids = new Set<string>();
  for (const s of list.scenes) {
    if (typeof s.id !== 'string' || typeof s.sentence !== 'string' || !Array.isArray(s.pictures) || !s.pictures.length) throw new Error('every scene needs an id, a sentence and pictures');
    if (ids.has(s.id)) throw new Error(`two scenes are called ${s.id}`);
    ids.add(s.id);
    for (const p of s.pictures) {
      if (typeof p.file !== 'string' || typeof p.from !== 'string') throw new Error(`scene ${s.id}: every picture needs a file and a from`);
      if (p.ai !== undefined && !(typeof p.ai === 'number' && p.ai >= 0 && p.ai <= 10)) throw new Error(`scene ${s.id}: an ai mark is a number from 0 to 10`);
    }
  }
}

/** Which letter is which picture. Each scene is shuffled by the seed and its own id, so adding a scene leaves the others as they were. */
export function makeKey(list: List, seed: number, ran: (file: string) => boolean): Key {
  checkList(list);
  return {
    title: list.title, seed,
    scenes: list.scenes.map(s => ({
      id: s.id, sentence: s.sentence,
      pictures: shuffle(s.pictures, createHash('sha256').update(`${seed}\n${s.id}`).digest().readUInt32LE(0))
        .map((p, i) => ({ letter: letter(i), ran: ran(p.file), file: p.file, from: p.from, ...(p.ai === undefined ? {} : { ai: p.ai }) })),
    })),
  };
}

/** A picture without the notes a program may have left inside it (text, EXIF, XMP), which could name its maker. */
export function bare(bytes: Buffer): { mime: string; data: Buffer } {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    const keep: Buffer[] = [bytes.subarray(0, 8)];
    for (let at = 8; at + 12 <= bytes.length;) {
      const end = at + 12 + bytes.readUInt32BE(at);
      if (!['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'].includes(bytes.toString('latin1', at + 4, at + 8))) keep.push(bytes.subarray(at, end));
      at = end;
    }
    return { mime: 'image/png', data: Buffer.concat(keep) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const keep: Buffer[] = [bytes.subarray(0, 2)];
    let at = 2;
    while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
      const marker = bytes[at + 1], end = at + 2 + bytes.readUInt16BE(at + 2);
      if (!((marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee) || marker === 0xfe)) keep.push(bytes.subarray(at, end));
      at = end;
    }
    return { mime: 'image/jpeg', data: Buffer.concat([...keep, bytes.subarray(at)]) };
  }
  const head = bytes.toString('latin1', 0, 12);
  if (head.startsWith('GIF8')) return { mime: 'image/gif', data: bytes };
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return { mime: 'image/webp', data: bytes };
  throw new Error('a picture is a PNG, JPEG, GIF or WebP file');
}

const esc = (s: string): string => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const STYLE = `:root{color-scheme:light dark;--line:#8886;--card:#8881}
*{box-sizing:border-box}
body{font:16px/1.45 system-ui,sans-serif;max-width:1400px;margin:0 auto;padding:16px}
h1{font-size:1.5rem}h2{font-size:1.1rem;margin:2.5rem 0 .75rem}
.pictures{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px}
figure{margin:0;border:1px solid var(--line);border-radius:8px;padding:8px;background:var(--card)}
figure b{display:block;margin-bottom:4px}
.open{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in}
.open img{display:block;width:100%;height:auto}
.none{display:flex;align-items:center;justify-content:center;aspect-ratio:4/3;border:1px dashed var(--line)}
label{display:flex;gap:8px;align-items:center;margin-top:8px}
input,textarea,button{font:inherit}
input[type=number]{width:6em;padding:4px}
input.wrong{outline:2px solid #d33}
input.text{flex:1;min-width:0;padding:4px}
footer{position:sticky;bottom:0;background:Canvas;border-top:1px solid var(--line);padding:10px 0;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
footer button{padding:6px 14px}
textarea{width:100%;height:8em}
#big{position:fixed;inset:0;z-index:2;background:#000e;display:flex;align-items:center;justify-content:center;cursor:zoom-out}
#big[hidden]{display:none}
#big img{max-width:98vw;max-height:98vh}`;

// Runs in the reader's browser, from the sheet itself.
const SCRIPT = `(() => {
  const main = document.querySelector('main'), name = document.getElementById('name'), left = document.getElementById('left'),
    said = document.getElementById('said'), spare = document.getElementById('spare'), big = document.getElementById('big');
  const store = 'blind-' + main.dataset.id, cards = [...document.querySelectorAll('figure')];
  const mark = c => c.querySelector('input[type=number]'), note = c => c.querySelector('input.text');
  const value = c => { const i = mark(c), n = Number(i.value); return i.value !== '' && n >= 0 && n <= 10 && Number.isInteger(n * 2) ? n : null; };
  const count = () => {
    let n = 0;
    for (const c of cards) { const v = value(c); if (v === null) n++; mark(c).classList.toggle('wrong', v === null && (mark(c).value !== '' || mark(c).validity.badInput)); }
    left.textContent = n ? n + ' still unmarked' : 'all marked';
  };
  const save = () => { try { localStorage.setItem(store, JSON.stringify({ name: name.value, cards: cards.map(c => [mark(c).value, note(c).value]) })); } catch {} };
  try {
    const old = JSON.parse(localStorage.getItem(store));
    if (old) { name.value = old.name; old.cards.forEach((v, i) => { mark(cards[i]).value = v[0]; note(cards[i]).value = v[1]; }); }
  } catch {}
  document.addEventListener('input', () => { save(); count(); });
  count();
  const text = () => JSON.stringify({ judge: name.value.trim() || 'unnamed', sheet: main.dataset.title, marks: cards
    .map(c => ({ scene: c.dataset.scene, letter: c.dataset.letter, mark: value(c), comment: note(c).value.trim() }))
    .filter(m => m.mark !== null || m.comment) }, null, 2);
  document.getElementById('download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text()], { type: 'application/json' }));
    a.download = 'marks-' + (name.value.trim().replace(/[^\\p{L}\\p{N}_-]+/gu, '-') || 'unnamed') + '.json';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  document.getElementById('copy').onclick = async () => {
    const t = text();
    try { await navigator.clipboard.writeText(t); said.textContent = 'Copied.'; spare.hidden = true; }
    catch { spare.hidden = false; spare.value = t; spare.select(); said.textContent = document.execCommand('copy') ? 'Copied.' : 'Copy the text in the box.'; }
  };
  const shut = () => { big.hidden = true; };
  for (const b of document.querySelectorAll('.open')) b.onclick = () => { big.firstElementChild.src = b.firstElementChild.src; big.hidden = false; };
  big.onclick = shut;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
})();`;

/** The page to send. It takes letters and pictures only, never a label, a file name or a mark. */
export function sheetHtml(title: string, scenes: { id: string; sentence: string; pictures: { letter: string; uri: string | null }[] }[]): string {
  const id = createHash('sha256').update(JSON.stringify([title, scenes])).digest('hex').slice(0, 16);
  const body = scenes.map((s, n) => `<section><h2>${n + 1}. ${esc(s.sentence)}</h2><div class="pictures">${s.pictures.map(p => `
<figure data-scene="${esc(s.id)}" data-letter="${p.letter}"><b>${p.letter}</b>${p.uri
    ? `<button type="button" class="open"><img src="${p.uri}" alt="Picture ${p.letter}"></button>`
    : '<div class="none">This one did not run.</div>'}
<label>Mark <input type="number" min="0" max="10" step="0.5" inputmode="decimal"></label>
<label>Comment <input type="text" class="text" placeholder="optional"></label></figure>`).join('')}
</div></section>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${esc(title)}</title>
<style>${STYLE}</style></head><body>
<h1>${esc(title)}</h1>
<p>Mark each picture from 0 to 10, in half steps, by how well it shows its sentence. Give 0 to one that did not run. Click a picture to see it larger. When you are done, write your name, then download or copy your marks and send them back.</p>
<main data-id="${id}" data-title="${esc(title)}">
${body}
</main>
<footer><label>Your name <input type="text" id="name" autocomplete="off"></label><span id="left"></span>
<button type="button" id="download">Download marks</button><button type="button" id="copy">Copy marks</button><span id="said" role="status"></span>
<textarea id="spare" hidden readonly></textarea></footer>
<div id="big" hidden><img alt=""></div>
<script>${SCRIPT}</script>
</body></html>
`;
}

/** The bytes to embed. With sips (macOS) a JPEG copy no longer than 1200 px; without it, the file as it is. */
function shrink(file: string, copy: string): Buffer {
  if (!existsSync('/usr/bin/sips')) return readFileSync(file);
  const sips = (...a: string[]) => execFileSync('/usr/bin/sips', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const long = Math.max(...[...sips('-g', 'pixelWidth', '-g', 'pixelHeight', file).matchAll(/pixel(?:Width|Height): (\d+)/g)].map(m => Number(m[1])));
  sips(...(long > 1200 ? ['-Z', '1200'] : []), '-s', 'format', 'jpeg', '-s', 'formatOptions', '85', file, '--out', copy);
  return readFileSync(copy);
}

export function make(listFile: string, out: string, seed: number): Key {
  const list = JSON.parse(readFileSync(listFile, 'utf8')) as List, base = path.dirname(path.resolve(listFile));
  if (existsSync(path.join(out, 'key.json'))) throw new Error(`${out} has a key.json already, and marks may be waiting for it: choose another folder`);
  const key = makeKey(list, seed, f => existsSync(path.resolve(base, f)));
  mkdirSync(out, { recursive: true });
  const temp = mkdtempSync(path.join(out, 'copies-'));
  try {
    const scenes = key.scenes.map(s => ({
      id: s.id, sentence: s.sentence,
      pictures: s.pictures.map(p => {
        if (!p.ran) return { letter: p.letter, uri: null };
        const { mime, data } = bare(shrink(path.resolve(base, p.file), path.join(temp, 'copy.jpg')));
        return { letter: p.letter, uri: `data:${mime};base64,${data.toString('base64')}` };
      }),
    }));
    writeFileSync(path.join(out, 'sheet.html'), sheetHtml(key.title, scenes));
    writeFileSync(path.join(out, 'key.json'), `${JSON.stringify(key, null, 2)}\n`);
  } finally { rmSync(temp, { recursive: true, force: true }); }
  return key;
}

const mean = (a: number[]): number | null => a.length ? a.reduce((s, n) => s + n, 0) / a.length : null;

export function score(key: Key, all: Marks[]): Result[] {
  return all.map(({ judge, sheet, marks }) => {
    if (sheet !== key.title) throw new Error(`${judge} marked the sheet "${sheet}", and this key is for "${key.title}"`);
    const given = new Map<Keyed, number>();
    for (const m of marks) {
      const p = key.scenes.find(s => s.id === m.scene)?.pictures.find(q => q.letter === m.letter);
      if (!p) throw new Error(`${judge}: there is no picture ${m.scene} ${m.letter} on this sheet`);
      if (m.mark === null) continue;
      if (!halfStep(m.mark)) throw new Error(`${judge}: ${m.scene} ${m.letter}: a mark is 0 to 10 in half steps`);
      given.set(p, m.mark);
    }
    const froms = [...new Set(key.scenes.flatMap(s => s.pictures.map(p => p.from)))].sort();
    const labels = froms.map(from => {
      const marked = [...given].filter(([p]) => p.from === from), ai = marked.flatMap(([p]) => p.ai ?? []);
      return { from, judge: mean(marked.map(([, n]) => n)), judged: marked.length, ai: mean(ai), aiJudged: ai.length };
    });
    let pairs = 0, same = 0;
    const apart: number[] = [];
    for (const s of key.scenes) {
      const both = s.pictures.flatMap(p => p.ai !== undefined && given.has(p) ? [{ mine: given.get(p)!, ai: p.ai }] : []);
      both.forEach((a, i) => {
        apart.push(Math.abs(a.mine - a.ai));
        for (const b of both.slice(i + 1)) {
          const order = Math.sign(a.mine - b.mine) * Math.sign(a.ai - b.ai);
          if (order) { pairs++; if (order > 0) same++; }
        }
      });
    }
    return { judge, labels, pairs, same, apart: mean(apart), compared: apart.length };
  });
}

export function report(results: Result[]): string {
  const n = (v: number | null) => v === null ? '-' : v.toFixed(2);
  return results.map(r => {
    const wide = Math.max(4, ...r.labels.map(l => l.from.length));
    return [
      `Judge: ${r.judge}`,
      `  ${'from'.padEnd(wide)}  judge  (of)  AI     (of)`,
      ...r.labels.map(l => `  ${l.from.padEnd(wide)}  ${n(l.judge).padEnd(5)}  ${String(l.judged).padEnd(4)}  ${n(l.ai).padEnd(5)}  ${l.aiJudged}`),
      `  Pairs of one scene in the same order as the AI: ${r.pairs ? `${r.same} of ${r.pairs} (${Math.round(100 * r.same / r.pairs)} %)` : 'no pairs to compare'}`,
      `  Mean distance from the AI's mark: ${n(r.apart)}${r.compared ? ` over ${r.compared} pictures` : ''}`,
    ].join('\n');
  }).join('\n\n');
}

const USE = 'node scripts/blind.ts make <list.json> <out folder> [--seed n]\nnode scripts/blind.ts score <out folder> <marks.json...>';

function main(args: string[]): void {
  const at = args.indexOf('--seed'), seed = at < 0 ? randomInt(2 ** 31) : Number(args.splice(at, 2)[1]);
  const [step, first, ...rest] = args;
  if (step === 'make' && first && rest.length === 1 && Number.isInteger(seed)) {
    const key = make(first, rest[0], seed), all = key.scenes.flatMap(s => s.pictures);
    console.log(`${path.join(rest[0], 'sheet.html')}: ${all.length} pictures, ${all.filter(p => !p.ran).length} did not run (seed ${seed})`);
    for (const p of all.filter(q => !q.ran)) console.log(`  not found: ${p.file}`);
    console.log(`${path.join(rest[0], 'key.json')}: keep this one to yourself`);
  } else if (step === 'score' && first && rest.length) {
    const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
    console.log(report(score(read(path.join(first, 'key.json')) as Key, rest.map(f => read(f) as Marks))));
  } else { console.error(USE); process.exitCode = 1; }
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  try { main(process.argv.slice(2)); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
}
