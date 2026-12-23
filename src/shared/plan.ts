// Building by parts: the plan of a build, the sections of its program, and where each part should
// be in the user's picture. Pure: no environment imports.

export interface PlanPart {
  /** The section's name, and the first word of its objects' names. */
  name: string;
  /** What it is and its outline. */
  what: string;
  /** What can be seen on the real one. */
  details: string[];
  /** Where it is in the reference picture: left, top, right, bottom, 0 to 1. */
  box?: [number, number, number, number];
  /** Where it is in the scene, for a part modelled into a larger skin: centre and size in metres. */
  at?: [number, number, number]; size?: [number, number, number];
}
export interface Plan { parts: PlanPart[] }
export const MAX_PARTS = 16;

const slug = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const triple = (v: unknown, positive = false) => (Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(Number(n)) && Math.abs(Number(n)) < 1e5 && (!positive || Number(n) > 0)) ? v.map(Number) as [number, number, number] : undefined);
/** A plan as a model sends it, cleaned; a string says what is wrong with it. */
export function readPlan(raw: unknown): Plan | string {
  let list = (raw as { parts?: unknown } | null)?.parts;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { return 'parts is a string that is not JSON; send a list of objects'; } }
  if (!Array.isArray(list) || !list.length) return 'parts must be a list of { name, what, details }';
  const parts: PlanPart[] = [], seen = new Set<string>();
  for (const [i, p] of list.slice(0, MAX_PARTS).entries()) {
    const name = slug(p?.name); if (!name) return `part ${i + 1} has no name`;
    if (name === 'setup' || name === 'finish') return `"${name}" is a section every program has already; name part ${i + 1} after the thing it is`;
    if (seen.has(name)) return `two parts are called "${name}"`; seen.add(name);
    const details = (Array.isArray(p.details) ? p.details : typeof p.details === 'string' ? p.details.split(/[;\n]/) : []).map((d: unknown) => (d && typeof d === 'object' ? Object.values(d).filter(v => typeof v !== 'object').join(', ') : String(d ?? '')).replace(/\s+/g, ' ').trim().slice(0, 240)).filter(Boolean).slice(0, 14);
    if (!details.length) return `part "${name}" has no details: list what can be seen on the real one`;
    const b = Array.isArray(p.box) && p.box.length === 4 ? p.box.map(Number) : null, at = triple(p.at), size = triple(p.size, true);
    if (b && !(b.every((x: number) => x >= -0.01 && x <= 1.01) && b[2] > b[0] && b[3] > b[1])) return `part "${name}": box is [left, top, right, bottom], each from 0 to 1, with right greater than left and bottom greater than top`;
    parts.push({ name, what: String(p.what ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), details, ...(b ? { box: b as PlanPart['box'] } : {}), ...(at && size ? { at, size } : {}) });
  }
  return { parts };
}

// ---------- sections of a program ----------
// A section starts at a line `// == name ==` and runs to the next such line. The text is the program's own; nothing is added to it.
// After the name the line may say what the part is: where it shows in the reference picture (left top right bottom, 0 to 1), then
// what can be seen on the real one, each thing after a semicolon; comment lines right under it go on with the list.
const MARK = /^[ \t]*\/\/[ \t]*==+[ \t]*([\w -]+?)[ \t]*==+[ \t]*(.*)$/;
interface Span { name: string; from: number; to: number }
function spans(program: string): { lines: string[]; list: Span[] } {
  const lines = program.split('\n'), list: Span[] = [];
  lines.forEach((l, i) => { const m = MARK.exec(l); if (m) { if (list.length) list.at(-1)!.to = i; list.push({ name: slug(m[1]), from: i, to: lines.length }); } });
  return { lines, list };
}
/** The plan a program's own section lines give. */
export function planOf(program: string): Plan {
  const { lines, list } = spans(program), parts: PlanPart[] = [];
  for (const s of list) {
    if (s.name === 'setup' || s.name === 'finish' || !s.name || parts.some(p => p.name === s.name) || parts.length >= MAX_PARTS) continue;
    let said = MARK.exec(lines[s.from])![2]; for (let i = s.from + 1; i < Math.min(s.to, s.from + 6); i++) { const m = /^[ \t]*\/\/(?![ \t]*#?\d{1,2}\b)[ \t]*(.+)$/.exec(lines[i]); if (!m) break; said += `; ${m[1]}`; }
    const n = /^[\s:[(]*((?:-?\d*\.?\d+[\s,]+){3}-?\d*\.?\d+)[\])]*[\s:,;-]*/.exec(said), b = n ? n[1].split(/[\s,]+/).map(Number) : null, box = b && b.every(x => x >= -0.02 && x <= 1.02) && b[2] > b[0] && b[3] > b[1] ? b as Box : null;
    const all = said.slice(n?.[0].length ?? 0).split(/[;\u2022]|\.\s/).map(t => t.replace(/\s+/g, ' ').trim().slice(0, 200)).filter(t => t.length > 2);
    parts.push({ name: s.name, what: all[0] ?? s.name, details: all.slice(1, 13), ...(box ? { box } : {}) });
  }
  return { parts };
}
export const sectionNames = (program: string) => spans(program).list.map(s => s.name);
export function section(program: string, name: string): string | null {
  const { lines, list } = spans(program), s = list.find(x => x.name === slug(name));
  return s ? lines.slice(s.from + 1, s.to).join('\n') : null;
}
/** The program with one section's text replaced; a section it does not have yet goes in before `finish`. */
export function withSection(program: string, name: string, code: string): string | { error: string } {
  const { lines, list } = spans(program), want = slug(name);
  if (!list.length) return { error: 'the current program has no section lines (// == name ==), so a section cannot be replaced. Send the whole program once with a line // == name == before each part' };
  // The marker itself is often sent back with the text.
  const body = code.split('\n').filter(l => { const m = MARK.exec(l); return !m || slug(m[1]) !== want; });
  const other = body.map(l => MARK.exec(l)).find(Boolean); if (other) return { error: `the code for section "${want}" holds the line for another section (${other[1]}). Send one section at a time` };
  if (/^\s*(import\s|export\s+default)/m.test(body.join('\n'))) return { error: `the code for section "${want}" holds an import or "export default". Send only the lines that go between // == ${want} == and the next section line` };
  const at = list.find(x => x.name === want);
  // The last section runs to the end of the file, closing brace of the program included.
  if (at && at.to === lines.length) return { error: `"${want}" is the last section and holds the program's closing brace; change it with edits instead` };
  if (at) return [...lines.slice(0, at.from + 1), ...body, ...lines.slice(at.to)].join('\n');
  const end = list.find(x => x.name === 'finish') ?? null;
  if (!end) return { error: `the program has no section "${want}" and no "finish" section to put it before. Sections: ${list.map(x => x.name).join(', ')}` };
  return [...lines.slice(0, end.from), `  // == ${want} ==`, ...body, ...lines.slice(end.from)].join('\n');
}
/** Lines that say something: neither blank nor only a comment. */
export const codeLines = (s: string | null) => (s ?? '').split('\n').filter(l => l.trim() && !/^\s*\/\//.test(l)).length;

/** Whether a program takes its places off the picture through picture()'s own camera: that camera is then right by definition, and another would pull every place off. */
export const tracesPicture = (program: string) => { const pic = /\b(\w+)\s*=\s*(?:await\s+)?(?:\w+\.)*picture\(/.exec(program)?.[1]; return !!pic && new RegExp(`\\b${pic}\\.(on|trace|stand|ground|line)\\(`).test(program); };

// ---------- where things are in the picture ----------
export type Box = [number, number, number, number];
export interface Places { lines: string[]; /** The mean distance between where parts are and should be, in picture widths; null when nothing can be compared. */ off: number | null; /** Parts plainly in the wrong place or of the wrong size, the worst first, each with its line. */ worst: { name: string; line: string }[] }
const pct = (n: number) => `.${String(Math.round(Math.max(0, Math.min(0.99, n)) * 100)).padStart(2, '0')}`;
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
/** Each part's place in the user's picture beside its place in the scene's, worst first, with what would put it right. */
export function comparePlaces(plan: Plan, now: Record<string, Box | null>, traced = false): Places {
  const rows = plan.parts.filter(p => p.box).map(p => {
    const w = p.box!, h = now[p.name]; if (!h) return { p, w, h: null, dx: 0, dy: 0, k: 1, err: 1 };
    const dx = (w[0] + w[2]) / 2 - (h[0] + h[2]) / 2, dy = (w[1] + w[3]) / 2 - (h[1] + h[3]) / 2, k = Math.sqrt(((w[2] - w[0]) * (w[3] - w[1])) / Math.max(1e-6, (h[2] - h[0]) * (h[3] - h[1])));
    return { p, w, h, dx, dy, k, err: Math.hypot(dx, dy) + 0.25 * Math.min(1, Math.abs(Math.log(k))) };
  });
  const seen = rows.filter(r => r.h); if (!seen.length) return { lines: [], off: null, worst: [] };
  const lines: string[] = [], worst: Places['worst'] = [], mx = median(seen.map(r => r.dx)), my = median(seen.map(r => r.dy)), mk = median(seen.map(r => r.k));
  const way = (dx: number, dy: number) => [Math.abs(dx) >= 0.03 ? `${dx > 0 ? 'right' : 'left'} ${pct(Math.abs(dx))}` : '', Math.abs(dy) >= 0.03 ? `${dy > 0 ? 'down' : 'up'} ${pct(Math.abs(dy))}` : ''].filter(Boolean).join(' and ');
  const sized = (k: number) => (k > 1.2 ? `${k.toFixed(1)} times larger` : k < 0.83 ? `${(1 / k).toFixed(1)} times smaller` : '');
  if (seen.length >= 3 && (Math.hypot(mx, my) >= 0.05 || mk > 1.2 || mk < 0.83)) lines.push(` most parts together: ${[way(mx, my), sized(mk)].filter(Boolean).join(', ')}. ${traced ? 'The points were read off the picture that much out, or picture() was given other numbers after they were: read them again with the ruler, and leave the camera.' : 'That is the camera (its distance, aim or height), not the parts: change it first.'}`);
  for (const r of [...rows].sort((a, b) => b.err - a.err).filter(r => r.err >= 0.06).slice(0, 7)) {
    const should = `should be ${pct(r.w[0])} to ${pct(r.w[2])} across, ${pct(r.w[1])} to ${pct(r.w[3])} down`;
    if (!r.h) { lines.push(` ${r.p.name}: ${should}; no object is named "${r.p.name}-...", or it is out of the picture`); continue; }
    const fix = [way(r.dx, r.dy), sized(r.k)].filter(Boolean).join(', ');
    if (r.err >= 0.17) worst.push({ name: r.p.name, line: `${should}; it is ${pct(r.h[0])} to ${pct(r.h[2])}, ${pct(r.h[1])} to ${pct(r.h[3])}${fix ? `: ${fix}` : ''}` });
    lines.push(` ${r.p.name}: ${should}; it is ${pct(r.h[0])} to ${pct(r.h[2])}, ${pct(r.h[1])} to ${pct(r.h[3])}${fix ? `: ${fix}` : ''}`);
  }
  return { lines, worst, off: seen.reduce((n, r) => n + Math.hypot(r.dx, r.dy), 0) / seen.length };
}
