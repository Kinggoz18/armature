// The lines of the part of the reference book that is about nature, read as they are printed.
import { existsSync, readFileSync } from 'node:fs';
export function bookOfNature(): { name: string; group: string; code: string }[] {
  const file = ['../../docs-book-nature.txt', '../../docs-book-nature.draft.txt'].map(q => new URL(q, import.meta.url)).find(q => existsSync(q)); if (!file) return []; let group = '';
  return readFileSync(file, 'utf8').split('\n').flatMap(l => { if (/^[A-Z][A-Z ,'-]+$/.test(l)) { group = l; return []; } const m = /^ {2}([^\n:(]+?) \(([^)]*)\): (.+)$/.exec(l); return m ? [{ name: m[1], group, code: m[3] }] : []; });
}
