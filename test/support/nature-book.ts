// The lines of the part of the reference book that is about nature, read as they are printed: those in the book, and those that wait to be looked at.
import { existsSync, readFileSync } from 'node:fs';
export function bookOfNature(): { name: string; group: string; code: string }[] {
  return ['../../docs-book-nature.txt', '../../docs-book-nature.draft.txt'].map(q => new URL(q, import.meta.url)).filter(q => existsSync(q)).flatMap(file => {
    let group = ''; return readFileSync(file, 'utf8').split('\n').flatMap(l => { if (/^[A-Z][A-Z ,'-]+$/.test(l)) { group = l; return []; } const m = /^ {2}([^\n:(]+?) \(([^)]*)\): (.+)$/.exec(l); return m ? [{ name: m[1], group, code: m[3] }] : []; });
  });
}
