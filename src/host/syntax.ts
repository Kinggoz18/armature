// Where a program does not parse. The browser says "Identifier 'mat' has already been declared" and no more: a run spent
// ten programs looking for it. esbuild reads the same text and knows the line.
import { transform } from 'esbuild';

const clean = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').trim().slice(0, 140);
/** The first places a program fails to parse, with their lines; '' when it parses. Never runs it. */
export async function syntaxAt(code: string): Promise<string> {
  try { await transform(code, { loader: 'js', format: 'esm', logLevel: 'silent' }); return ''; }
  catch (e) {
    const errors = (e as { errors?: { text: string; location: { line: number; lineText: string } | null; notes: { text: string; location: { line: number; lineText: string } | null }[] }[] }).errors ?? [];
    return errors.slice(0, 3).map(x => `${x.location ? `line ${x.location.line} (${clean(x.location.lineText)}): ` : ''}${clean(x.text)}${x.notes.filter(n => n.location).slice(0, 1).map(n => `; first at line ${n.location!.line} (${clean(n.location!.lineText)})`).join('')}`).join(' | ');
  }
}
