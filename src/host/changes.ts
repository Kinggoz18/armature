// Changes to a program, said by name: change('sofa', { color: '#5a3a2a' }) in place of the old lines and the new ones. A model that had to copy the lines it changes wrote
// every call twice, as many tokens as the program itself, and one letter copied wrong lost the change. Here it says which call and which members, and they are put into the
// program's own text, so that what is handed over stays one plain program. Nothing of it is run: the text is only taken apart at its brackets.

/** Where a string, a comment or a template that begins at `i` has ended; `i` itself where none begins. */
function past(code: string, i: number): number {
  const c = code[i]; if (c === '/' && code[i + 1] === '/') { const n = code.indexOf('\n', i); return n < 0 ? code.length : n; } if (c === '/' && code[i + 1] === '*') { const n = code.indexOf('*/', i + 2); return n < 0 ? code.length : n + 2; }
  if (c !== '"' && c !== "'" && c !== '`') return i; for (let k = i + 1; k < code.length; k++) { if (code[k] === '\\') k++; else if (code[k] === c) return k + 1; } return code.length;
}
/** The bracket that closes the one at `i`, or -1. */
function closing(code: string, i: number): number { let deep = 0; for (let k = i; k < code.length; k++) { const p = past(code, k); if (p > k) { k = p - 1; continue; } if ('([{'.includes(code[k])) deep++; else if (')]}'.includes(code[k]) && !--deep) return k; } return -1; }
export interface Span { from: number; to: number }
/** What stands between the commas from `from` to `to`, brackets kept whole, spaces and comments round it left out. */
export function pieces(code: string, from: number, to: number): Span[] {
  const out: Span[] = [], add = (a: number, b: number): void => { for (;;) { while (a < b && /\s/.test(code[a])) a++; const p = a < b && code[a] === '/' ? past(code, a) : a; if (p === a) break; a = p; } while (b > a && /\s/.test(code[b - 1])) b--; if (b > a) out.push({ from: a, to: b }); }; let begun = from;
  for (let k = from; k < to; k++) { const p = past(code, k); if (p > k) { k = p - 1; continue; } if ('([{'.includes(code[k])) { const e = closing(code, k); if (e < 0 || e > to) return out; k = e; } else if (code[k] === ',') { add(begun, k); begun = k + 1; } } add(begun, to); return out;
}
const text = (code: string, s: Span): string => code.slice(s.from, s.to), bare = (s: string): string => s.replace(/^(['"`])([\s\S]*)\1$/, '$2'), isObject = (s: string): boolean => /^\{[\s\S]*\}$/.test(s), isList = (s: string): boolean => /^\[[\s\S]*\]$/.test(s);

export interface Call extends Span { /** The function that is called: 'thing', 'look.outdoor'. */ name: string; /** Its first argument, where that is a text. */ id: string | null; /** What it is kept as: const sofa = ... */ kept: string | null; /** Everything between its brackets. */ args: Span[]; /** The members it is told with. */ spec: Span | null }
const CALL = /(?:\b(?:const|let|var)\s+([\w$]+)\s*=\s*)?(?:\bawait\s+)?\b([a-zA-Z][\w$]*(?:\.[a-zA-Z][\w$]*)?)\s*\(/g;
/** The calls that stand for themselves in a program, in their order: none that is inside another, no definition of a function. */
export function callsIn(code: string): Call[] {
  const hidden: Span[] = []; for (let k = 0; k < code.length; k++) { const p = past(code, k); if (p > k) { hidden.push({ from: k, to: p }); k = p - 1; } } const out: Call[] = []; let until = 0; CALL.lastIndex = 0;
  for (let m = CALL.exec(code); m; m = CALL.exec(code)) {
    const open = m.index + m[0].length - 1; if (m.index < until || hidden.some(h => m!.index >= h.from && m!.index < h.to) || /(?:^|[^\w$])(?:function|new)\s+$/.test(code.slice(Math.max(0, m.index - 12), m.index)) || /^(?:function|if|for|while|switch|catch|return|async|import|super)$/.test(m[2])) continue;
    const end = closing(code, open); if (end < 0) continue; const args = pieces(code, open + 1, end), first = args[0] ? text(code, args[0]) : '', id = /^(['"`])[^'"`\n$]*\1$/.test(first) ? bare(first) : null, spec = args.find(a => isObject(text(code, a))) ?? null; let to = end + 1; while (/[ \t]/.test(code[to] ?? '')) to++; if (code[to] === ';') to++; else to = end + 1;
    out.push({ name: m[2], id, kept: m[1] ?? null, args, spec, from: m.index, to }); until = to; CALL.lastIndex = to;
  }
  return out;
}

interface Member extends Span { key: string; value: Span | null }
function membersOf(code: string): Member[] { return pieces(code, 1, code.length - 1).map(p => { const m = /^(?:([\w$]+)|(['"`])([^'"`]*)\2)\s*:\s*/.exec(code.slice(p.from, p.to)); return m ? { ...p, key: m[1] ?? m[3], value: { from: p.from + m[0].length, to: p.to } } : { ...p, key: /^[\w$]+$/.test(text(code, p)) ? text(code, p) : '', value: null }; }); }
const nothing = (v: string): boolean => /^(?:null|undefined)$/.test(v);
/** One piece taken out of a list or an object, with its comma, and with its lines where they are its own. */
function without(code: string, p: Span): string {
  let { from, to } = p; const after = /^\s*,/.exec(code.slice(to)); if (after) to += after[0].length; else { const before = /,\s*$/.exec(code.slice(0, from)); if (before) from -= before[0].length; }
  const lead = /\n[ \t]*$/.exec(code.slice(0, from)), rest = /^[ \t]*(?=\n)/.exec(code.slice(to)); if (after && lead && rest) { from -= lead[0].length; to += rest[0].length; } return code.slice(0, from) + (after && !lead ? code.slice(to).replace(/^[ \t]+/, '') : code.slice(to));
}
/** One more put in at the end of a list or an object. */
function withOne(code: string, piece: string): string { const inside = code.slice(1, -1), empty = !inside.trim(), end = inside.replace(/\s+$/, ''), comma = empty || /,$/.test(end) ? '' : ',', tail = inside.slice(end.length); return `${code[0]}${end}${comma}${empty ? ' ' : /\n/.test(tail) ? `${/\n([ \t]*)\S[^\n]*$/.exec(`\n${end}`)?.[0].match(/^\n[ \t]*/)?.[0] ?? ' '}` : ' '}${piece}${tail || ' '}${code.at(-1)}`; }
/** Parts of a thing by their id, or else by their kind: { neck: { long: 0.35 }, back: null }. */
function intoParts(list: string, change: string, lost: string[]): string {
  for (const c of membersOf(change)) {
    if (!c.value) continue; const v = text(change, c.value), all = pieces(list, 1, list.length - 1), said = (p: Span, k: string): string | null => { const o = text(list, p); if (!isObject(o)) return null; const m = membersOf(o).find(q => q.key === k); return m?.value ? bare(text(o, m.value)) : null; }, n = /^\d+$/.test(c.key) ? all[Number(c.key)] : undefined, at = all.find(p => said(p, 'id') === c.key) ?? all.find(p => said(p, 'part') === c.key) ?? n;
    if (!at) { if (/^(?:\+|add|new|more)$/i.test(c.key)) { for (const p of isList(v) ? pieces(v, 1, v.length - 1).map(q => text(v, q)) : isObject(v) ? [v] : []) list = withOne(list, p); } else if (isObject(v) && membersOf(v).some(q => q.key === 'part')) list = withOne(list, membersOf(v).some(q => q.key === 'id') ? v : `{ id: '${c.key}', ${v.slice(1).trimStart()}`); else lost.push(`part "${c.key}"`); continue; }
    list = nothing(v) ? without(list, at) : list.slice(0, at.from) + (isObject(v) && isObject(text(list, at)) ? into(text(list, at), v, lost) : v) + list.slice(at.to);
  }
  return list;
}
/** The members of one object put into another: what is said takes the place of what was, inside braces member by member, null takes it away. */
export function into(was: string, change: string, lost: string[] = []): string {
  for (const c of membersOf(change)) {
    if (!c.key || !c.value) continue; const v = text(change, c.value), had = membersOf(was).find(m => m.key === c.key);
    if (nothing(v)) { if (had) was = without(was, had); continue; }
    if (!had) { was = withOne(was, `${/^[\w$]+$/.test(c.key) ? c.key : `'${c.key}'`}: ${v}`); continue; }
    if (!had.value) { was = `${was.slice(0, had.from)}${c.key}: ${v}${was.slice(had.to)}`; continue; }
    const old = text(was, had.value), next = isObject(old) && isObject(v) ? into(old, v, lost) : isList(old) && isObject(v) && pieces(old, 1, old.length - 1).some(p => isObject(text(old, p))) ? intoParts(old, v, lost) : v; was = was.slice(0, had.value.from) + next + was.slice(had.value.to);
  }
  return was;
}
const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The call somebody means by a name: its id, what it is kept as, or for land, look and photo the function itself. */
function meant(list: Call[], name: string): Call | null {
  const n = plain(name), of = list.filter(c => !/^(?:solve|console\.\w+)$/.test(c.name)), one = (l: Call[]): Call | null => (l.length === 1 ? l[0] : null);
  return of.find(c => c.id !== null && plain(c.id) === n) ?? of.find(c => c.kept !== null && plain(c.kept) === n) ?? of.find(c => plain(c.name) === n) ?? of.find(c => c.name.startsWith('look.') && /^(?:look|light)(?:-|$)/.test(n)) ?? of.find(c => /^(?:photo|shot)$/.test(c.name) && /^(?:camera|photo|picture|view|shot)$/.test(n)) ?? one(of.filter(c => c.id !== null && (plain(c.id).endsWith(`-${n}`) || plain(c.id).startsWith(`${n}-`) || n.endsWith(`-${plain(c.id)}`)))) ?? null;
}
/** Every change of a reply put into the program. `done`: how many were, `lost`: the names of nothing in it. */
export function changes(program: string, reply: string): { code: string; done: number; lost: string[] } {
  let code = program, done = 0; const lost: string[] = [], blocks = [...reply.matchAll(/```(?:js|javascript|ts|typescript|mjs|changes?)?[ \t]*\r?\n([\s\S]*?)(?:\r?\n```|$)/g)].map(m => m[1]).filter(b => !/export\s+default/.test(b)), said = blocks.length ? blocks.join('\n') : /^\s*(?:change|drop)\s*\(/m.test(reply) ? reply : ''; if (!said) return { code, done, lost };
  const asked = callsIn(said), TAKES = /^(?:drop|remove|delete|take)$/, TELLS = /^(?:change|update|set|edit|drop|remove|delete|take)$/, body = (c: Call): string => said.slice(c.from, c.to).replace(/;?$/, ';').replace(/^(?:const|let|var)\s+[\w$]+\s*=\s*/, ''), placed = new Set<Call>();
  // Made anew where the old one stood: under the name that the program knows it by, and under the one the reply gives it.
  const anew = (at: Call, c: Call): string => { const was = at.kept, now = c.kept ?? was; return `${now ? `const ${now} = ` : ''}${body(c)}${was && now !== was ? ` const ${was} = ${now};` : ''}`; };
  for (const [i, c] of asked.entries()) {
    if (placed.has(c)) continue; const list = callsIn(code), put = (s: Span, t: string): void => { code = code.slice(0, s.from) + t + code.slice(s.to); done++; };
    if (TELLS.test(c.name)) {
      const name = c.id ?? (c.args[0] ? bare(text(said, c.args[0])) : ''), at = meant(list, name); if (!at) { lost.push(name.slice(0, 40)); continue; }
      if (TAKES.test(c.name)) { /* taken out to be made otherwise: the new one takes its place, or whatever speaks of it would speak of nothing */ const next = asked.slice(i + 1).find(x => !TELLS.test(x.name) && !placed.has(x) && ((x.id !== null && at.id !== null && plain(x.id) === plain(at.id)) || (x.kept !== null && x.kept === at.kept))); if (next) { put(at, anew(at, next)); placed.add(next); continue; } const used = at.kept && new RegExp(`\\b${at.kept.replace(/\$/g, '\\$')}\\b`).test(code.slice(0, at.from) + code.slice(at.to)); if (used) put(at, `const ${at.kept} = null;`); else { const from = code.lastIndexOf('\n', at.from), own = from >= 0 && !code.slice(from, at.from).trim() && /^[ \t]*(?:\n|$)/.test(code.slice(at.to)); put(own ? { from, to: at.to } : at, ''); } continue; }
      if (!c.spec) { lost.push(name.slice(0, 40)); continue; } const v = text(said, c.spec); if (at.spec) put(at.spec, into(text(code, at.spec), v, lost)); else { const end = code.lastIndexOf(')', at.to); put({ from: end, to: end }, `${at.args.length ? ', ' : ''}${v}`); } continue;
    }
    // Any other call is new; or, where one of that name stands already, it is made this way from now on.
    if (/^(?:solve|photo|land|look\.\w+)$/.test(c.name) || c.id === null) { const had = c.id === null ? list.find(x => x.name === c.name || (c.name.startsWith('look.') && x.name.startsWith('look.'))) : null; if (had && c.args.length) { put({ from: had.from, to: had.to }, `${had.kept ? `const ${had.kept} = ` : ''}${said.slice(c.from, c.to).replace(/^(?:const|let|var)\s+[\w$]+\s*=\s*/, '')}`); continue; } if (c.name === 'solve') continue; }
    const own = (c.id !== null ? list.find(x => x.id !== null && plain(x.id) === plain(c.id!)) : null) ?? (c.kept !== null ? list.find(x => x.kept === c.kept) : null), fresh = said.slice(c.from, c.to).replace(/;?$/, ';'); if (own) { put({ from: own.from, to: own.to }, anew(own, c)); continue; }
    // A name that was left with nothing is given to what is made under it now.
    const empty = c.kept !== null ? new RegExp(`\\b(?:const|let|var)\\s+${c.kept.replace(/\$/g, '\\$')}\\s*=\\s*(?:null|undefined)\\s*;?`).exec(code) : null; if (empty) { put({ from: empty.index, to: empty.index + empty[0].length }, fresh); continue; }
    const before = list.find(x => /^(?:photo|shot)$/.test(x.name)) ?? list.find(x => x.name === 'solve'), at = before ? code.lastIndexOf('\n', before.from) + 1 : code.lastIndexOf('}'), pad = before ? /^[ \t]*/.exec(code.slice(at))![0] : '  '; put({ from: at, to: at }, `${pad}${fresh}\n`);
  }
  // A call that the program did not take from the kit yet is taken from it.
  const taken = /const\s*\{([^}]*)\}\s*=\s*arm\.sdk/.exec(code); if (done && taken) { const has = new Set(taken[1].split(',').map(s => s.trim().split(/[\s:]/)[0])), more = [...new Set(callsIn(said).map(c => c.name.split('.')[0]))].filter(n => !has.has(n) && !/^(?:change|update|set|edit|drop|remove|delete|take|solve|Math|console)$/.test(n) && !new RegExp(`\\b(?:const|let|var|function)\\s+${n}\\b`).test(code)); if (more.length) code = code.replace(taken[0], `const {${taken[1].replace(/[\s,]+$/, '')}, ${more.join(', ')} } = arm.sdk`); }
  return { code, done, lost };
}
/** How a model is told to say what it changes. */
export const CHANGES = `Reply with nothing but one \`\`\`js block of changes, as few as do it; never the program, no remarks, and nothing that stays as it is:
change('sofa', { color: '#5a3a2a', at: [0.4, -0.6] });   // a call of the program by its id, with only the members that change
change('hall', { walls: { color: '#e8e0d0' } });   // inside a member in braces, too, only what changes
change('clock', { parts: { hand: { long: 0.2 }, 'back-plate': null } });   // parts of a thing by their id or kind; null takes a member or a part away
change('land', { cover: 'snow' }); change('look', { time: 'dusk' }); change('photo', { side: -30 });   // the calls that have no id
drop('candle');   // takes it out
What is new, or is to be made quite otherwise, is its own call, written whole, in the words of the pages: lamp('lantern', { ... });`;
