// The doors of the describing kit: src/page/<family>/index.ts, the one file of a family that the rest of the page calls. The harness's own page notes what is
// called through them (src/page/used.ts); an export shuts those that its scene never went through (src/host/export.ts).
import type { Plugin } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const DOOR = /[\\/]src[\\/]page[\\/](?:life|people|wings|nature|places|things)[\\/]index\.ts$/;
export const familyOf = (door: string): string => path.basename(path.dirname(door));
/** The names a door gives out, without its types. */
export function namesOf(door: string): string[] {
  const source = readFileSync(door, 'utf8'), listed = [...source.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].replace(/\/\*.*?\*\//gs, '').split(',')).map(n => n.trim()).filter(n => n && !n.startsWith('type ')).map(n => n.split(/\s+as\s+/).pop()!);
  return [...new Set([...listed, ...[...source.matchAll(/^export (?:async )?(?:const|let|function|class) (\w+)/gm)].map(m => m[1])])];
}
/** For the harness's own page: each door is given out through one that notes what is called. */
export const doorsNoted: Plugin = { name: 'armature-doors', setup(b) {
  b.onLoad({ filter: DOOR }, a => a.suffix === '?own' ? undefined : { resolveDir: path.dirname(a.path), loader: 'js',
    contents: `import * as own from './index.ts?own'; import { noted } from '../used.ts';\n${namesOf(a.path).map(n => `export const ${n} = noted('${familyOf(a.path)}/${n}', own.${n});`).join('\n')}` });
} };
/** For an export: a door that the scene never went through gives out nothing but a plain error. */
export const shut = (door: string): string => `const no = Object.assign(() => { throw new Error('this export was made without the part of the kit that describes it (${familyOf(door)})'); }, { missing: true });\n${namesOf(door).map(n => `export const ${n} = no;`).join('\n')}`;
