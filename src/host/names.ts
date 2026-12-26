// Names in a program: those it uses and never makes, and those it makes twice. Both stop a program before anything is built,
// and both can be put right without asking a model: of 860 programs that did not run, a quarter failed on nothing else.
import { build } from 'esbuild';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as THREE from 'three';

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
const KIT = new Set('body human bird fish insect land trees plants rocks branch flower smoke building street fence way stairs basin monument room seat table shelf bed lamp rug hanging potted vehicle boat aircraft thing photo part shapes geo sdf mat assembly attach socket rel solve shot light look scatter picture param objective pose timeline animate clip bake mover plan blockout state onClick claim feature duration'.split(' '));
/** What three.js keeps beside its core, by the file it is in. */
const ADDONS: Record<string, string> = { mergeGeometries: 'utils/BufferGeometryUtils.js', mergeVertices: 'utils/BufferGeometryUtils.js', toCreasedNormals: 'utils/BufferGeometryUtils.js', BufferGeometryUtils: 'utils/BufferGeometryUtils.js', RoundedBoxGeometry: 'geometries/RoundedBoxGeometry.js', ParametricGeometry: 'geometries/ParametricGeometry.js', ConvexGeometry: 'geometries/ConvexGeometry.js', DecalGeometry: 'geometries/DecalGeometry.js', ImprovedNoise: 'math/ImprovedNoise.js', SimplexNoise: 'math/SimplexNoise.js', MeshSurfaceSampler: 'math/MeshSurfaceSampler.js' };
/** "arm.solve()" and "arm.photo({...})": calls of the kit asked of arm itself. */
const OWN = new Set(['assembly', 'claim', 'backdrop', 'decal', 'scene', 'camera', 'cameras', 'renderer', 'rng', 'allow', 'notes', 'sdk', 'stage', 'frame', 'seed', 'hands', 'random']);
export function sdkOf(code: string): { code: string; moved: string[] } {
  const m = /export\s+default\s+(?:async\s+)?(?:function\s*[\w$]*\s*)?\(\s*([\w$]+)\s*\)/.exec(code), arm = m?.[1]; if (!arm) return { code, moved: [] }; const tk = tokens(code), at: { at: number; name: string }[] = [];
  for (let i = 0; i + 2 < tk.length; i++) if (tk[i].t === 'id' && tk[i].s === arm && tk[i - 1]?.s !== '.' && tk[i + 1].s === '.' && KIT.has(tk[i + 2].s) && !OWN.has(tk[i + 2].s) && tk[i + 3]?.s === '(') at.push({ at: tk[i].end, name: tk[i + 2].s });
  for (const q of at.reverse()) code = `${code.slice(0, q.at)}.sdk${code.slice(q.at)}`; return { code, moved: [...new Set(at.map(q => q.name))] };
}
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
    const tk = tokens(code), taken = new Set(tk.map(t => t.s)); let k = 2; while (taken.has(`${twice.name}${k}`)) k++; const to = `${twice.name}${k}`, drawn = /^(?:const|let|var) \{/.test(twice.text); let out = '', last = 0; const stack: string[] = [];   // drawn: taken out of an object, { look } = arm.sdk, where the new name goes behind the old one
    tk.forEach((t, i) => {
      if (OPEN[t.s]) stack.push(t.s); else if (/^[)\]}]$/.test(t.s)) stack.pop();
      if (t.t !== 'id' || t.s !== twice.name || t.at < twice.word) return; const before = tk[i - 1]?.s, after = tk[i + 1]?.s; if (before === '.' || before === '?.') return;
      const inObject = stack.at(-1) === '{' && (before === '{' || before === ','); if (inObject && after === ':') return;
      out += code.slice(last, t.at) + (inObject && (after === ',' || after === '}') && (t.at !== twice.word || drawn) ? `${t.s}: ${to}` : to); last = t.end;
    });
    code = out + code.slice(last); renamed.push(`${twice.name} -> ${to}`);
  }
  return { code, renamed };
}

/** What a program names before it makes it: "hold: { left: violin }", with const violin = thing('violin', ...) further down. A describing call waits for what it knows by name, so the
 * earlier uses are given the name it is made under. Only uses that would stop the program: a function that is called later finds what was made by then, and a d of its own is not the d further down. */
export async function forward(code: string): Promise<{ code: string; early: string[] }> {
  const early: string[] = [], base = /export\s+default/.test(code) ? '\n}' : '';
  for (const d of made(code)) {
    const id = new RegExp(`^(?:const|let|var) ${d.name.replace(/\$/g, '\\$')}\\s*=\\s*(?:await\\s+)?(?:[\\w$]+\\.)*[\\w$]+\\(\\s*(['"])([^'"\\n]{1,60})\\1`).exec(d.text)?.[2]; if (!id) continue; const tk = tokens(code); if (!tk.some((t, i) => t.at < d.at && t.t === 'id' && t.s === d.name && atOnce(tk, i, d.name)) || !(await unbound(code.slice(0, d.at) + base).catch(() => [d.name])).includes(d.name)) continue; let out = '', last = 0, n = 0;
    for (const [i, t] of tk.entries()) { if (t.at >= d.at) break; if (t.t !== 'id' || t.s !== d.name) continue; const before = tk[i - 1]?.s, after = tk[i + 1]?.s; if (before === '.' || before === '?.' || after === '.' || after === '(' || after === '=' || after === '=>' || (after === ':' && before !== '?') || /^(const|let|var|function|class)$/.test(before ?? '') || !atOnce(tk, i, d.name)) continue; const short = (before === '{' || before === ',') && (after === ',' || after === '}') && open(tk, i) === '{'; out += code.slice(last, t.at) + (short ? `${t.s}: '${id}'` : `'${id}'`); last = t.end; n++; }
    if (n) { code = out + code.slice(last); early.push(d.name); }
  }
  return { code, early };
}
/** Whether a word is read when the program gets there, and is the program's own: not in a function, which is called later, and not where a block or a loop has a word of its own by that name. */
function atOnce(tk: Token[], i: number, name: string): boolean {
  const shuts = (s: string): boolean => /^[)\]}]$/.test(s), opens = (k: number): number => { let d = 0; for (; k >= 0; k--) { if (shuts(tk[k].s)) d++; else if (OPEN[tk[k].s] && !--d) return k; } return 0; }, ends = (k: number): number => { let d = 0; for (; k < tk.length; k++) { if (OPEN[tk[k].s]) d++; else if (shuts(tk[k].s) && !--d) return k; } return tk.length; };
  /** Whether that level makes the word itself, between two places. */
  const own = (a: number, b: number): boolean => {
    for (let k = a; k < b; k++) {
      if (OPEN[tk[k].s]) { k = ends(k); continue; } if (/^(function|class)$/.test(tk[k].s) && tk[k + 1]?.s === name) return true; if (!/^(const|let|var)$/.test(tk[k].s)) continue;
      for (let d = 0, q = k + 1, value = false; q < b; q++) { const s = tk[q].s; if (OPEN[s]) d++; else if (shuts(s)) d--; if (d < 0 || (!d && (s === ';' || s === 'of' || s === 'in'))) break; if (!d && s === ',') value = false; else if (!d && s === '=') value = true; else if (!value && tk[q].t === 'id' && s === name && tk[q + 1]?.s !== ':') return true; }
    } return false;
  };
  const e = tk.findIndex((t, k) => t.s === 'export' && tk[k + 1]?.s === 'default'); let body = -1; if (e >= 0) for (let k = e; k < tk.length; k++) { if (tk[k].s === '(') k = ends(k); else if (tk[k].s === '{') { body = k; break; } }
  // Outwards from the word, bracket by bracket: `over` is what stands before this statement, `next` what stands before this value.
  for (let k = i - 1, over = false, next = false; k > body; k--) {
    const s = tk[k].s; if (s === ')' && !over) { const o = opens(k), at = tk[o - 1]?.s === 'await' ? o - 2 : o - 1; if (tk[at]?.s === 'for' && own(o + 1, k)) return false; k = o; continue; } if (shuts(s)) { k = opens(k); continue; }
    if (!OPEN[s]) { if (s === '=>' && !next) return false; if (s === ';' || /^(const|let|var)$/.test(s)) over = next = true; else if (s === ',') next = true; continue; }
    const before = tk[k - 1]?.s ?? '', close = ends(k), after = tk[close + 1]?.s, head = /^(if|for|while|switch|with|await)$/; over = next = false;
    if (s === '(' && (after === '=>' || (after === '{' && !head.test(before)))) return false; if (s === '(' && before === 'for' && own(k + 1, close)) return false;
    if (s === '{' && (before === '=>' || (before === ')' && !head.test(tk[opens(k - 1) - 1]?.s ?? '')) || own(k + 1, close))) return false;
  } return true;
}
/** The bracket a word stands in. */
const open = (tk: Token[], i: number): string | undefined => { let d = 0; for (let k = i - 1; k >= 0; k--) { if (/^[)\]}]$/.test(tk[k].s)) d++; else if (OPEN[tk[k].s]) { if (!d) return tk[k].s; d--; } } return undefined; };
/** A name nobody makes, given where a thing is asked for ("of: [mill, wheel]"): it is said as a word, by which the thing, or a part of one, is looked for. */
function worded(code: string, missing: string[]): { code: string; words: string[] } {
  const words: string[] = []; for (const n of missing) {
    const tk = tokens(code), uses = tk.map((t, i) => [t, i] as const).filter(([t, i]) => t.t === 'id' && t.s === n && tk[i - 1]?.s !== '.' && tk[i - 1]?.s !== '?.' && !(tk[i + 1]?.s === ':' && tk[i - 1]?.s !== '?')); if (!uses.length || uses.some(([, i]) => !/^[[,:(]$/.test(tk[i - 1]?.s ?? '') || !/^[\],})]$/.test(tk[i + 1]?.s ?? '') || (tk[i - 1]?.s === ',' && open(tk, i) === '{'))) continue;
    let out = '', last = 0; for (const [t] of uses) { out += `${code.slice(last, t.at)}'${n.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()}'`; last = t.end; } code = out + code.slice(last); words.push(n);
  } return { code, words };
}
/** Quotes left out: a key with a hyphen in it (wing-bar: '#fff'), and a word that is closed and was never opened (material: amber', parts: [...]). */
export function quoted(code: string): { code: string; quotes: number } {
  let quotes = 0; const lines = code.split('\n').map(l => { const plain = l.replace(/\\./g, '__'); if (/[`"]/.test(plain) || /^\s*(\/\/|\*)/.test(plain) || (plain.replace(/\/\/.*$/, '').match(/'/g) ?? []).length % 2 === 0) return l; const m = /([:[(,]\s*)([A-Za-z#][\w #-]{0,40})'(\s*[,})\]])/.exec(l); if (!m || (l.slice(0, m.index).match(/'/g) ?? []).length % 2) return l; quotes++; return `${l.slice(0, m.index)}${m[1]}'${m[2]}'${m[3]}${l.slice(m.index + m[0].length)}`; }); code = lines.join('\n');
  const tk = tokens(code), put: [number, number][] = []; for (let i = 1; i < tk.length; i++) { if (tk[i].t !== 'id' || !/^[{,]$/.test(tk[i - 1].s)) continue; let j = i; while (tk[j + 1]?.s === '-' && tk[j + 2] && tk[j + 2].t !== 'op' && tk[j + 2].t !== 'str' && tk[j + 1].at === tk[j].end && tk[j + 2].at === tk[j + 1].end) j += 2; if (j > i && tk[j + 1]?.s === ':' && open(tk, i) === '{') put.push([tk[i].at, tk[j].end]); }
  for (const [a, b] of put.reverse()) { code = `${code.slice(0, a)}'${code.slice(a, b)}'${code.slice(b)}`; quotes++; } return { code, quotes };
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
/** Names of three.js written bare, `new MeshStandardMaterial(...)`: they are taken from THREE. */
function bareThree(code: string, missing: string[]): { code: string; names: string[]; missing: string[] } {
  const names = missing.filter(n => n in THREE && /^[A-Z]/.test(n)); for (const n of names) code = code.replace(new RegExp(`(?<![\\w.$'"\`])${n}\\b(?!\\s*:)`, 'g'), `THREE.${n}`); return { code, names, missing: missing.filter(n => !names.includes(n)) };
}
/** Forms written in three.js need it, and few programs that describe say so: it is brought in where THREE is used and comes from nowhere. */
export const withThree = (code: string): string => (/\bTHREE\s*\./.test(code) && !/\bimport\s[^;\n]*\bTHREE\b/.test(code) && !/\b(?:const|let|var)\s+(?:\{[^}]*\bTHREE\b[^}]*\}|THREE)\s*=/.test(code) ? `import * as THREE from 'three';\n${code}` : code);
export async function putRight(code: string): Promise<{ code: string; said: string[] }> {
  const said: string[] = [], a = tidy(code), own = sdkOf(a.code), q = quoted(own.code), b = apart(q.code), f = await forward(b.code), c = await fetchMissing(f.code).catch(() => ({ code: f.code, fetched: [] as string[], missing: [] as string[] })), three = bareThree(c.code, c.missing), w = worded(three.code, three.missing);
  if (three.names.length) said.push(`${three.names.slice(0, 5).join(', ')}: ${three.names.length > 1 ? 'names' : 'a name'} of three.js, taken from THREE`);
  if (own.moved.length) said.push(`${own.moved.slice(0, 5).map(n => `arm.${n}`).join(', ')}: ${own.moved.length > 1 ? 'they are calls' : 'it is a call'} of arm.sdk, which is used`);
  if (q.quotes) said.push(`${q.quotes} quote${q.quotes > 1 ? 's' : ''} left out in the program ${q.quotes > 1 ? 'are' : 'is'} put in`);
  if (f.early.length) said.push(`${f.early.slice(0, 5).join(', ')}: used before ${f.early.length > 1 ? 'they are' : 'it is'} made; the call waits for ${f.early.length > 1 ? 'them' : 'it'}`);
  if (w.words.length) said.push(`${w.words.slice(0, 5).join(', ')}: never made in the program; looked for by ${w.words.length > 1 ? 'these names' : 'that name'}`);
  if (a.signs) said.push(`${a.signs} typographic sign${a.signs > 1 ? 's' : ''} (a long minus, curly quotes) in the program ${a.signs > 1 ? 'are' : 'is'} written plainly`);
  if (b.renamed.length) said.push(`${b.renamed.slice(0, 5).join(', ')}: declared twice; the later one has a name of its own`);
  if (c.fetched.length) said.push(`${[...new Set(c.fetched)].slice(0, 8).join(', ')}: used but not taken from arm.sdk or imported; now ${c.fetched.length > 1 ? 'they are' : 'it is'}`);
  return { code: withThree(w.code), said };
}
