// Turns the reference book as it is written (docs-cookbook.txt for made things, docs-book-<family>.txt for the rest) into the one a build picks from, src/shared/cookbook.ts.
//   node scripts/cookbook.ts            writes it
//   node scripts/cookbook.ts --check    says whether it is up to date, and fails if it is not
// The page is written short, so that it can be read and changed by hand: a heading for each group, then a line for each way to build:
//   easel (three legs, a ledge, a board) (material 'beech'): frame bars [[...]] thick .04; case 'ledge' at [0,.6,.1] size [.5,.03,.06]
// First its name and how it is built, then what stands beside its parts, then the parts: `kind 'id' option value ...`, an option without a value
// being true. What a model is shown is the call that this stands for, in plain JavaScript and with nothing in it that is not needed.
// The other parts of the book have the calls themselves: `  highland cow (shaggy fringe, wide level horns): body('cow',{...})`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Recipe { name: string; about: string; group: string; /** Which part of the book it is in: things, animals, people, nature, places, vehicles. */ family: string; code: string }
export const ROOT = new URL('../', import.meta.url);
export const PAGE = new URL('../docs-cookbook.txt', import.meta.url), DATA = new URL('../src/shared/cookbook.ts', import.meta.url);

/** The words of a line: 'text', [a list], { members }, and what stands by itself. */
function words(line: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < line.length; ) {
    if (/[\s,]/.test(line[i])) { i++; continue; }
    let j = i; if (line[i] === "'") j = line.indexOf("'", i + 1) + 1; else if ('[{'.includes(line[i])) { let deep = 0, said = false; do { if (line[j] === "'") said = !said; else if (!said) deep += '[{'.includes(line[j]) ? 1 : ']}'.includes(line[j]) ? -1 : 0; j++; } while (deep && j < line.length); } else while (j < line.length && !/[\s,]/.test(line[j])) j++;
    if (j <= i) throw new Error(`not closed: ${line.slice(i, i + 60)}`); out.push(line.slice(i, j)); i = j;
  }
  return out;
}
/** No spaces but those inside quotes. */
const tight = (value: string): string => value.split("'").map((s, i) => (i % 2 ? s : s.replace(/\s+/g, ''))).join("'");
function members(w: string[]): string[] {
  const out: string[] = []; for (let i = 0; i < w.length; i++) { const k = /^[A-Za-z_$][\w$]*$/.test(w[i]) ? w[i] : /^[A-Za-z][\w-]*$/.test(w[i]) ? `'${w[i]}'` : ''; if (!k) throw new Error(`a name was expected and not ${w[i]}`); const next = w[i + 1]; if (next !== undefined && (!/^[A-Za-z]/.test(next) || next === 'true' || next === 'false')) { out.push(`${k}:${tight(next)}`); i++; } else out.push(`${k}:true`); }
  return out;
}
/** Every line of a page as the call it stands for. */
export function recipes(page: string): Recipe[] {
  const out: Recipe[] = []; let group = '';
  for (const line of page.split('\n')) {
    if (/^[A-Z][A-Z ,]+$/.test(line)) { group = line[0] + line.slice(1).toLowerCase(); continue; }
    const m = /^ {2}([a-z][^\n:(]*?) \(([^)]*)\)(?: \(([^\n]*?)\))?: (.+)$/.exec(line); if (!m) { if (line.startsWith('  ')) throw new Error(`cannot be read: ${line.slice(0, 80)}`); continue; }
    try {
      const parts = m[4].split(/;\s*/).filter(Boolean).map(p => { const w = words(p), id = w[1]?.startsWith("'") ? w[1] : ''; return `{${[`part:'${w[0]}'`, ...(id ? [`id:${id}`] : []), ...members(w.slice(id ? 2 : 1))].join(',')}}`; });
      out.push({ name: m[1], about: m[2], group, family: 'things', code: `thing('${m[1].replace(/ (with|on|in) .*$/, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-')}',{${[...members(words(m[3] ?? '')), `parts:[${parts.join(',')}]`].join(',')}})` });
    } catch (e) { throw new Error(`${m[1]}: ${e instanceof Error ? e.message : e}`); }
  }
  return out;
}
/** The lines of a part of the book that has the calls themselves. */
export function calls(page: string, family: string): Recipe[] {
  const out: Recipe[] = []; let group = '';
  for (const line of page.split('\n')) {
    if (/^[A-Z][A-Z ,'-]+$/.test(line)) { group = line[0] + line.slice(1).toLowerCase(); continue; } if (!line.startsWith('  ')) continue;
    // What it is known by may be left out where the name says it.
    const m = /^ {2}([^\n:(]+?)(?: \(([^)]*)\))?: (.+)$/.exec(line); if (!m || !/^(?:const |let )?[A-Za-z_$][\w$.]*\s*[(=]/.test(m[3]) && !/^[a-z]+\(/.test(m[3])) throw new Error(`${family}: cannot be read: ${line.slice(0, 80)}`); if (!group) throw new Error(`${family}: a line before the first heading`);
    out.push({ name: m[1].trim().replace(/,/g, '') /* the names are listed with commas between them */, about: m[2] ?? '', group, family, code: m[3].trim().replace(/;$/, '') });
  }
  const twice = out.find((r, i) => out.findIndex(q => q.name === r.name) !== i); if (twice) throw new Error(`${family}: ${twice.name} is there twice`); return out;
}
/** The whole book. */
export function everything(): Recipe[] { return [...recipes(readFileSync(PAGE, 'utf8')), ...readdirSync(ROOT).filter(f => /^docs-book-[a-z]+\.txt$/.test(f)).sort().flatMap(f => calls(readFileSync(new URL(f, ROOT), 'utf8'), f.slice(10, -4)))]; }
/** The file those lines make. */
export const written = (all: Recipe[]): string => `// The reference book: what people most often ask for, each worked out once in the kit's words, run and looked at. A build shows a model their names
// and hands it the few that are nearest to what it needs, to change them into that.
// Written by scripts/cookbook.ts from docs-cookbook.txt and docs-book-*.txt: change them there.
/** name: words somebody would look for; about: how it is known, or built; family: the part of the book; code: the call that makes it. */
export const COOKBOOK: { name: string; about: string; group: string; family: string; code: string }[] = [
${all.map(r => `  { name: ${JSON.stringify(r.name)}, about: ${JSON.stringify(r.about)}, group: ${JSON.stringify(r.group)}, family: ${JSON.stringify(r.family)}, code: ${JSON.stringify(r.code)} },`).join('\n')}
];
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = everything(), text = written(all); let had = ''; try { had = readFileSync(DATA, 'utf8'); } catch { /* not written yet */ }
  if (!process.argv.includes('--check')) { writeFileSync(DATA, text); console.log(`cookbook: ${all.length} lines in ${new Set(all.map(r => r.group)).size} groups: ${[...new Set(all.map(r => r.family))].map(f => `${f} ${all.filter(r => r.family === f).length}`).join(', ')}`); } else if (had === text) console.log(`cookbook: up to date, ${all.length} lines`); else { console.error('cookbook: src/shared/cookbook.ts is not what the pages of the book say; run node scripts/cookbook.ts'); process.exitCode = 1; }
}
