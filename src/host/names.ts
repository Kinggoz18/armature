// Names in a program: those it uses and never makes, and those it makes twice. Both stop a program before anything is built,
// and both can be put right without asking a model: of 860 programs that did not run, a quarter failed on nothing else.
import { build } from 'esbuild';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const KEYWORDS = new Set('await break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof var void while with yield async of get set from as undefined NaN Infinity arguments eval implements interface package private protected public THREE'.split(' '));
const BROWSER = new Set('window document self globalThis console performance navigator OffscreenCanvas OffscreenCanvasRenderingContext2D CanvasRenderingContext2D HTMLCanvasElement ImageData ImageBitmap createImageBitmap Path2D DOMMatrix requestAnimationFrame cancelAnimationFrame setTimeout clearTimeout setInterval clearInterval queueMicrotask structuredClone Image Blob URL TextEncoder TextDecoder atob btoa fetch crypto screen innerWidth innerHeight devicePixelRatio'.split(' '));

interface Token { t: 'id' | 'num' | 'str' | 'op'; s: string; at: number; end: number }
/** The program's words and signs, with strings, comments, templates and regular expressions passed over (what stands in ${} is read). */
export function tokens(code: string): Token[] {
  const out: Token[] = []; let i = 0; const n = code.length, curly: ('{' | '`')[] = [];
  const template = () => { while (i < n) { if (code[i] === '\\') { i += 2; continue; } if (code[i] === '`') { i++; return; } if (code[i] === '$' && code[i + 1] === '{') { i += 2; curly.push('`'); return; } i++; } };
  while (i < n) {
    const c = code[i], at = i;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
    if (c === '"' || c === "'") { i++; while (i < n && code[i] !== c) i += code[i] === '\\' ? 2 : 1; i++; out.push({ t: 'str', s: code.slice(at, i), at, end: i }); continue; }
    if (c === '`') { i++; out.push({ t: 'str', s: '`', at, end: i }); template(); continue; }
    if (/[A-Za-z_$]/.test(c)) { while (i < n && /[\w$]/.test(code[i])) i++; out.push({ t: 'id', s: code.slice(at, i), at, end: i }); continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(code[i + 1] ?? ''))) { while (i < n && /[\w.]/.test(code[i])) { if (/[eE]/.test(code[i]) && /[+-]/.test(code[i + 1] ?? '') && !/^0x/i.test(code.slice(at, i))) i++; i++; } out.push({ t: 'num', s: code.slice(at, i), at, end: i }); continue; }
    if (c === '/') { const p = out.at(-1); if (!p || (p.t === 'op' && !/^[)\]}]$/.test(p.s)) || (p.t === 'id' && /^(return|typeof|case|in|of)$/.test(p.s))) { i++; let set = false; while (i < n && (code[i] !== '/' || set)) { if (code[i] === '\\') i++; else if (code[i] === '[') set = true; else if (code[i] === ']') set = false; else if (code[i] === '\n') break; i++; } i++; while (/[a-z]/.test(code[i] ?? '')) i++; out.push({ t: 'str', s: '/re/', at, end: i }); continue; } }
    if (c === '{') curly.push('{'); if (c === '}' && curly.pop() === '`') { i++; template(); continue; }
    const three = code.slice(i, i + 3), two = code.slice(i, i + 2), op = three === '...' ? '...' : two === '=>' || two === '?.' ? two : c; i += op.length; out.push({ t: 'op', s: op, at, end: i });
  }
  return out;
}
/** Names used and never made, by the bundler's own reading of what belongs to which scope. */
export async function unbound(code: string): Promise<string[]> {
  const names = [...new Set(tokens(code).filter(t => t.t === 'id').map(t => t.s))].filter(n => !KEYWORDS.has(n) && !BROWSER.has(n) && !(n in globalThis)); if (!names.length) return [];
  const dir = mkdtempSync(path.join(tmpdir(), 'names-')), file = path.join(dir, 'made-up.js');
  try { writeFileSync(file, names.map(n => `export const ${n} = "~~unbound~~${n}~~";`).join('\n')); const r = await build({ stdin: { contents: code, loader: 'js' }, bundle: true, write: false, format: 'esm', inject: [file], external: ['three', 'three/*'], treeShaking: true, logLevel: 'silent' }), text = r.outputFiles[0].text as string; return names.filter(n => text.includes(`"~~unbound~~${n}~~"`)); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

interface Made { name: string; /** The declaration as a statement of its own. */ text: string; at: number; /** Where the name itself stands. */ word: number }
const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
/** What a program makes at the level of its own body (inside its one function, outside every block). */
export function made(code: string): Made[] {
  const tk = tokens(code), list: Made[] = []; let depth = 0; const base = tk.some((t, i) => t.s === 'export' && tk[i + 1]?.s === 'default') ? 1 : 0; let paren = 0;
  const past = (i: number): number => { let d = 0; for (; i < tk.length; i++) { if (OPEN[tk[i].s]) d++; else if (/^[)\]}]$/.test(tk[i].s)) { d--; if (d < 0) return i; } if (!d && (tk[i].s === ';' || tk[i].s === ',')) return i; if (!d && i + 1 < tk.length && tk[i + 1].t === 'id' && /^(const|let|var|function|class|for|if|while|return)$/.test(tk[i + 1].s) && /\n/.test(code.slice(tk[i].end, tk[i + 1].at)) && !/^(=>|=|\+|-|\*|\/|\?|:|&|\||<|>|\.)$/.test(tk[i].s)) return i + 1; } return i; };
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i]; if (t.s === '(' || t.s === '[') paren++; else if (t.s === ')' || t.s === ']') paren--; else if (t.s === '{') depth++; else if (t.s === '}') depth--;
    if (depth !== base || paren || t.t !== 'id') continue;
    if (t.s === 'function' || t.s === 'class') { const nm = tk[i + 1]?.s === '*' ? tk[i + 2] : tk[i + 1]; if (nm?.t !== 'id') continue; let j = i, d = 0; for (; j < tk.length; j++) { if (OPEN[tk[j].s]) d++; else if (/^[)\]}]$/.test(tk[j].s)) { d--; if (!d && tk[j].s === '}') break; } } const from = tk[i - 1]?.s === 'async' ? tk[i - 1].at : t.at; list.push({ name: nm.s, text: code.slice(from, tk[j]?.end ?? code.length), at: from, word: nm.at }); i = j; continue; }
    if (t.s !== 'const' && t.s !== 'let' && t.s !== 'var') continue;
    let j = i + 1; for (;;) {
      const first = tk[j]; if (!first) break;
      if (first.t === 'id') { const e = past(j); list.push({ name: first.s, text: `${t.s} ${code.slice(first.at, tk[e - 1]?.end ?? code.length)};`, at: t.at, word: first.at }); j = e; }
      else if (first.s === '{' || first.s === '[') { let k = j, d = 0; for (; k < tk.length; k++) { if (OPEN[tk[k].s]) d++; else if (/^[)\]}]$/.test(tk[k].s) && !--d) break; } const e = past(k + 1), init = code.slice(tk[k].end, tk[e - 1]?.end ?? code.length); if (first.s === '{') for (let q = j + 1; q < k; q++) { if (tk[q].t !== 'id' || (tk[q - 1].s !== '{' && tk[q - 1].s !== ',')) continue; const as = tk[q + 1].s === ':' ? tk[q + 2] : tk[q]; list.push({ name: as.s, text: `${t.s} { ${tk[q].s}${as !== tk[q] ? `: ${as.s}` : ''} }${init};`, at: t.at, word: as.at }); } else for (let q = j + 1; q < k; q++) if (tk[q].t === 'id') list.push({ name: tk[q].s, text: `${code.slice(t.at, tk[e - 1]?.end ?? code.length)};`, at: t.at, word: tk[q].at }); j = e; }
      else break;
      if (tk[j]?.s === ',') { j++; continue; } break;
    }
    i = Math.max(i, j - (tk[j]?.s === ';' ? 0 : 1));
  }
  return list;
}
/** Where the statement that holds a place begins, at the level of the program's body. */
function statementAt(code: string, place: number): number {
  const tk = tokens(code); let depth = 0, start = 0; const base = tk.some((t, i) => t.s === 'export' && tk[i + 1]?.s === 'default') ? 1 : 0; let fresh = true;
  for (const t of tk) { if (depth === base && fresh) { start = t.at; fresh = false; } if (t.at >= place) return start; if (OPEN[t.s]) { depth++; if (depth === base) fresh = true; } else if (/^[)\]}]$/.test(t.s)) { depth--; if (depth === base && t.s === '}') fresh = true; } else if (t.s === ';' && depth === base) fresh = true; }
  return start;
}
/** What the kit has (arm.sdk), so that a program that forgot to take one of them out of it still means it. */
const KIT = new Set('body human bird fish insect land mountains water trees plant rocks path building street room seat table shelf bed lamp rug wall fence gate stairs bridge vehicle boat aircraft vessel case knob dial strap cord photo part shapes geo sdf mat assembly attach socket rel solve shot light look scatter picture param objective pose timeline animate clip bake mover plan blockout state onClick claim feature duration'.split(' '));
/** What three.js keeps beside its core, by the file it is in. */
const ADDONS: Record<string, string> = { mergeGeometries: 'utils/BufferGeometryUtils.js', mergeVertices: 'utils/BufferGeometryUtils.js', toCreasedNormals: 'utils/BufferGeometryUtils.js', BufferGeometryUtils: 'utils/BufferGeometryUtils.js', RoundedBoxGeometry: 'geometries/RoundedBoxGeometry.js', ParametricGeometry: 'geometries/ParametricGeometry.js', ConvexGeometry: 'geometries/ConvexGeometry.js', DecalGeometry: 'geometries/DecalGeometry.js', ImprovedNoise: 'math/ImprovedNoise.js', SimplexNoise: 'math/SimplexNoise.js', MeshSurfaceSampler: 'math/MeshSurfaceSampler.js' };
/** The names a program uses and never makes: taken from the kit or from three.js where they are its, or else fetched from the
 * programs it was made from, each set before its first use. */
export async function fetchMissing(code: string, sources: string[] = []): Promise<{ code: string; fetched: string[]; missing: string[] }> {
  const fetched: string[] = [], pool = sources.map(made); let missing = await unbound(code).catch(() => [] as string[]);
  const kit = missing.filter(n => KIT.has(n)), addons = missing.filter(n => ADDONS[n]), body = /export\s+default\s+(?:async\s+)?(?:function\s*[\w$]*\s*)?\(\s*([\w$]+)\s*\)\s*(?:=>\s*)?\{/.exec(code);
  if (kit.length && body) { const at = body.index + body[0].length; code = `${code.slice(0, at)}\n  const { ${kit.join(', ')} } = ${body[1]}.sdk;${code.slice(at)}`; fetched.push(...kit); }
  if (addons.length) { code = `${addons.map(n => (n === 'BufferGeometryUtils' ? `import * as ${n} from 'three/addons/${ADDONS[n]}';` : `import { ${n} } from 'three/addons/${ADDONS[n]}';`)).join('\n')}\n${code}`; fetched.push(...addons); }
  for (let n = 0; n < 40; n++) {
    missing = await unbound(code).catch(() => []); const next = missing.map(m => pool.map(p => p.find(d => d.name === m)).find(Boolean)).find(Boolean); if (!next) break;
    const use = tokens(code).find((t, i, all) => t.t === 'id' && t.s === next.name && all[i - 1]?.s !== '.' && all[i + 1]?.s !== ':'); if (!use) break; const at = statementAt(code, use.at);
    code = code.slice(0, at) + next.text + '\n  ' + code.slice(at); fetched.push(next.name); if (fetched.filter(f => f === next.name).length > 1) break;
  }
  return { code, fetched, missing };
}
/** A name made twice in the body of a program: the later one and every use after it get a name of their own. */
export function apart(code: string): { code: string; renamed: string[] } {
  const renamed: string[] = [];
  for (let n = 0; n < 60; n++) {
    const seen = new Set<string>(), twice = made(code).find(d => (seen.has(d.name) ? true : (seen.add(d.name), false))); if (!twice) break;
    const tk = tokens(code), taken = new Set(tk.map(t => t.s)); let k = 2; while (taken.has(`${twice.name}${k}`)) k++; const to = `${twice.name}${k}`; let out = '', last = 0; const stack: string[] = [];
    tk.forEach((t, i) => {
      if (OPEN[t.s]) stack.push(t.s); else if (/^[)\]}]$/.test(t.s)) stack.pop();
      if (t.t !== 'id' || t.s !== twice.name || t.at < twice.word) return; const before = tk[i - 1]?.s, after = tk[i + 1]?.s; if (before === '.' || before === '?.') return;
      const inObject = stack.at(-1) === '{' && (before === '{' || before === ','); if (inObject && after === ':') return;
      out += code.slice(last, t.at) + (inObject && (after === ',' || after === '}') && t.at !== twice.word ? `${t.s}: ${to}` : to); last = t.end;
    });
    code = out + code.slice(last); renamed.push(`${twice.name} -> ${to}`);
  }
  return { code, renamed };
}

/** Signs a typesetter would use and a program cannot: a long minus, curly quotes, a space that does not break. Outside strings and comments
 * they stop a program at its first line; inside them they are left as they are. */
export function tidy(code: string): { code: string; signs: number } {
  let signs = 0; const say = (s: string) => { signs++; return s; };
  // Curly quotes used as quotes: a pair of them round something short, where no straight quote stands.
  let out = code.replace(/[\u200b\u200c\u200d\ufeff]/g, () => say('')).replace(/[\u201c\u201d]([^\u201c\u201d"\n]{0,80})[\u201c\u201d]/g, (m, s: string, at: number) => (/[=(,:[{+?]\s*$/.test(code.slice(Math.max(0, at - 12), at)) ? say(`"${s}"`) : m)).replace(/[\u2018\u2019]([^\u2018\u2019'\n]{0,80})[\u2018\u2019]/g, (m, s: string, at: number, all: string) => (/[=(,:[{+?]\s*$/.test(all.slice(Math.max(0, at - 12), at)) ? say(`'${s}'`) : m));
  if (!/[\u2212\u2013\u2014\u00d7\u00a0\u2009\u202f\u2026]/.test(out)) return { code: out, signs };
  const plain: Record<string, string> = { '\u2212': '-', '\u2013': '-', '\u2014': '-', '\u00d7': '*', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', '\u2026': '...' };
  // The reader of words passes over strings and comments: what it calls a sign, and is none a program knows, is changed.
  for (const k of tokens(out).filter(k => k.t === 'op' && plain[k.s] !== undefined).reverse()) { out = out.slice(0, k.at) + plain[k.s] + out.slice(k.end); signs++; }
  return { code: out, signs };
}
/** A program as it was meant, as far as its text alone can tell, and what was changed in it, in words. */
export async function putRight(code: string): Promise<{ code: string; said: string[] }> {
  const said: string[] = [], a = tidy(code), b = apart(a.code), c = await fetchMissing(b.code).catch(() => ({ code: b.code, fetched: [] as string[], missing: [] as string[] }));
  if (a.signs) said.push(`${a.signs} typographic sign${a.signs > 1 ? 's' : ''} (a long minus, curly quotes) in the program ${a.signs > 1 ? 'are' : 'is'} written plainly`);
  if (b.renamed.length) said.push(`${b.renamed.slice(0, 5).join(', ')}: declared twice; the later one has a name of its own`);
  if (c.fetched.length) said.push(`${[...new Set(c.fetched)].slice(0, 8).join(', ')}: used but not taken from arm.sdk or imported; now ${c.fetched.length > 1 ? 'they are' : 'it is'}`);
  return { code: c.code, said };
}
