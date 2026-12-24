// The form of each object in a described scene, modelled in a request of its own. Asked for a whole scene, a model writes a pump or a cup in passing; asked for that one thing
// alone, as a modeller and in three.js, the same model makes it clearly better (twelve single things, marked by themselves: Sonnet 4.6 had 3.8 of 10 in a language of parts, and 3.4 to 4.1
// in three.js as long as the instructions of the scene stood before it; without them 4.7). So the program only says what a thing is to look like, and its form comes from here. It
// stands in the program as the thing's build(), so that what is handed over is still one plain program, and it is made once: again only when what is said of its looks changes.
import { callsIn, pieces, type Call, type Span } from './changes.ts';
import { syntaxAt } from './syntax.ts';

/** What stands in a program that is shown to its writer where a form is: they need not read it, and cannot spoil it by copying it. */
export const MADE = "build: 'made'";
interface Thing { call: Call; /** What it is called, without the number of a copy. */ key: string; name: string; looks: string; real: string; parts: boolean; build: Span | null; /** Said to be there already. */ mark: Span | null }
export interface Form { looks: string; build: string }
/** Answers a request of one form, or of several small ones; null when nothing came. */
export type Ask = (words: string) => Promise<string | null>;

const cut = (code: string, s: Span): string => code.slice(s.from, s.to), plain = (s: string): string => s.toLowerCase().replace(/\$\{[^}]*\}/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), same = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
function thingsIn(code: string): Thing[] {
  return callsIn(code).filter(c => c.name === 'thing' && c.spec && c.args[0]).map(c => {
    const own = pieces(code, c.spec!.from + 1, c.spec!.to - 1), of = (k: string): string => { const p = own.find(s => new RegExp(`^(?:${k}|'${k}'|"${k}")\\s*:`).test(cut(code, s))); return p ? cut(code, p).replace(/^[^:]*:\s*/, '') : ''; }, first = cut(code, c.args[0]).replace(/^(['"`])([\s\S]*)\1$/, '$2');
    const b = own.find(s => /^(?:async\s+)?build\s*(?:\(|:)/.test(cut(code, s))) ?? null, mark = b && /^build\s*:\s*['"`]/.test(cut(code, b)) ? b : null;
    return { call: c, key: plain(first), name: plain(first).replace(/-?\d+$/, '').replace(/-/g, ' '), looks: of('looks').replace(/^(['"`])([\s\S]*)\1$/, '$2'), real: of('real'), parts: !!of('parts'), build: mark ? null : b, mark };
  });
}
/** A program as it is shown to whoever wrote it: a form that was modelled by itself is only said to be there. */
export function folded(code: string, made: Map<string, Form>): string {
  for (const t of thingsIn(code).reverse()) if (t.build && made.has(t.key)) code = code.slice(0, t.build.from) + MADE + code.slice(t.build.to); return code;
}
/** The build of a thing as a reply gives it, with what stands before the calls (helpers of its own) taken into it. */
function buildsIn(said: string): Map<string, string> {
  const out = new Map<string, string>(); for (const m of said.matchAll(/```[a-z]*[ \t]*\r?\n([\s\S]*?)(?:\r?\n```|$)/g)) {
    const js = m[1], list = thingsIn(js); if (!list.length) continue; const before = js.slice(0, list[0].call.from).replace(/^[\s\S]*?=\s*arm\.sdk\s*;?/, '').replace(/^\s*(?:import|export)[^\n]*\n/gm, '').trim(), helps = /^(?:\s*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*(?:const|let|var|function)\b/.test(before) ? before : '';
    for (const t of list) if (t.build) { let b = cut(js, t.build); if (helps) { const at = b.indexOf('{', b.indexOf(')')); if (at > 0) b = `${b.slice(0, at + 1)}\n    ${helps}${b.slice(at + 1)}`; } out.set(t.key, b); }
  }
  return out;
}
const withBuild = (code: string, t: Thing, build: string): string => {
  const had = t.build ?? t.mark; if (had) return code.slice(0, had.from) + build + code.slice(had.to);
  const end = t.call.spec!.to - 1, head = code.slice(0, end).trimEnd(); return `${head}${/[{,]$/.test(head) ? '' : ','}\n    ${build}\n  ${code.slice(end)}`;
};
/** The places of a thing that the program says something touches: its form has to know them by these names. */
function touched(code: string, key: string): string[] {
  const out = new Set<string>(); for (const m of code.matchAll(/(['"`])((?:(?!\1).){3,120}>(?:(?!\1).){2,120})\1/g)) for (const side of m[2].split('>')) { const w = side.trim().toLowerCase(), k = key.replace(/-/g, ' '), s = w.replace(/-/g, ' '); if (s.startsWith(`${k} `) && s.length > k.length + 1) { const p = s.slice(k.length + 1).trim(); if (!/^(?:top|inside|under|front|back|left|right|side|edge|middle|end|bottom)$/.test(p)) out.add(p); } } return [...out].slice(0, 6);
}
const HOW = `1. KNOWN BY: 5 to 8 features everybody knows this thing by, a line each: its shape, where it sits, its size in centimetres.
2. The call: its form in build(g, mat), the outline first, then every feature of your list where it belongs. At most 110 lines, no remarks in them; what is repeated comes from a loop.`, FENCE = '```';
const alone = (t: Thing, brief: string, parts: string[], was: string | null, hurt: string | null): string => `One single object is modelled here, as well as you can: the ${t.name.toUpperCase()}, as it would be in a picture of "${brief}".
${t.looks ? `So it is to look: ${t.looks}\n` : ''}${t.real ? `Its size in life, wide, high and deep in metres: ${t.real}\n` : ''}${parts.length ? `Give these parts of it their names, m.name = '...': ${parts.join(', ')}\n` : ''}Anybody who sees it alone, without its name, is to know at once what it is.
${was ? `\nSo it stands now${hurt ? `, and ${hurt}` : ', made for other words than these; keep what fits them'}:\n${FENCE}js\n${was}\n${FENCE}\n\n` : ''}${HOW}
End with one ${FENCE}js block that holds nothing but thing('${t.key}', { real: ${t.real || '[wide, high, deep]'}, build(g, mat) { ... } });`;
const several = (l: Thing[], brief: string): string => `These objects stand in the background of a picture of "${brief}". Each is seen small: 4 to 12 meshes and at most 25 lines, the right outline and proportions, its colours.
${l.map(t => `- thing('${t.key}', { real: ${t.real || '[wide, high, deep]'} })${t.looks ? `: ${t.looks}` : ''}`).join('\n')}
Answer with one ${FENCE}js block that holds nothing but these calls, each with its build(g, mat) { ... }.`;

/** The program with the form of every thing in it that says how it looks and not how it is made. `made` keeps what was modelled; `loose` takes a form for the same thing however it is worded (another version of the scene). */
export async function formed(code: string, o: { brief: string; ask: Ask; made: Map<string, Form>; /** How many more requests this build may make for forms; counted down here. */ left?: { n: number }; loose?: boolean; /** What went wrong as they were made, by their names. */ hurt?: Map<string, string>; most?: number }): Promise<{ code: string; asked: string[] }> {
  const all = thingsIn(code).filter(t => !t.parts), told = /\bphoto\(([\s\S]*)$/.exec(code)?.[1] ?? '', seen = told.replace(/\bshows\s*:\s*\[[\s\S]*?\]/, ''), subject = /\bof\s*:\s*(\[[^\]]*\]|[^,}]*)/.exec(told)?.[1] ?? '', /* how much the picture is about it */ front = (t: Thing): number => { const w = new RegExp(`(?<![\\w-])${t.key}(?![a-z])`, 'gi'); return 3 * (subject.match(w)?.length ?? 0) + (seen.match(w)?.length ?? 0); }, due = new Map<string, Thing>();
  for (const t of all) { const had = o.made.get(t.key); if (o.hurt?.has(t.key)) { due.set(t.key, t); continue; } if (t.build && !had) continue; /* its writer made it */ if (had && (o.loose || !t.looks || same(had.looks, t.looks))) continue; if (t.build && had && !same(cut(code, t.build), had.build)) continue; if (!due.has(t.key)) due.set(t.key, t); }
  const may = (): boolean => !o.left || o.left.n-- > 0, list = [...due.values()].sort((a, b) => front(b) - front(a)), near = list.filter(t => front(t) > 0).slice(0, o.most ?? 2), far = list.filter(t => !near.includes(t)).slice(0, 8), asked: string[] = [];
  const keep = async (t: Thing, build: string | undefined): Promise<string | null> => { if (!build) return 'nothing came'; const wrong = await syntaxAt(`export default async function (arm) {\n  thing('x', { ${build} });\n}`); if (wrong) return wrong; o.made.set(t.key, { looks: t.looks, build }); asked.push(t.key); return null; };
  await Promise.all([...near.map(async t => {
    const had = o.made.get(t.key), words = alone(t, o.brief, touched(code, t.key), had?.build ?? null, o.hurt?.get(t.key) ?? null), said = may() ? await o.ask(words) : null; if (said === null) return; const l = buildsIn(said), bad = await keep(t, l.get(t.key) ?? [...l.values()][0]);
    if (bad && may()) { const again = await o.ask(`${words}\n\nYour last answer could not be used: ${bad.slice(0, 200)}. Give the whole call again, complete and shorter.`); if (again) { const n = buildsIn(again); await keep(t, n.get(t.key) ?? [...n.values()][0]); } }
  }), ...(far.length ? [(async () => { const said = may() ? await o.ask(several(far, o.brief)) : null; if (said === null) return; const l = buildsIn(said); for (const t of far) await keep(t, l.get(t.key)); })()] : [])]);
  for (const t of thingsIn(code).reverse()) { if (t.parts) continue; const had = o.made.get(t.key); if (had) code = withBuild(code, t, had.build); else if (t.mark) code = code.slice(0, t.mark.from) + code.slice(t.mark.to).replace(/^\s*,/, ''); }
  return { code, asked };
}
/** What is known of the forms of a program that stands already. */
export function known(code: string, made: Map<string, Form>): void { for (const t of thingsIn(code)) if (t.build && t.looks && !made.has(t.key)) made.set(t.key, { looks: t.looks, build: cut(code, t.build) }); }
/** The things whose own program stopped as they were made, from what the kit said. */
export function hurtOf(notes: string[]): Map<string, string> { const out = new Map<string, string>(); for (const n of notes) { const m = /thing "([^"]+)": build stops at "([\s\S]*?)"(?:;|$)/.exec(n); if (m) out.set(plain(m[1]), `its program stops with this error: ${m[2]}`); } return out; }
