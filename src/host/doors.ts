// The doors of the describing kit: src/page/<family>/index.ts, the one file of a family that the rest of the page calls. The harness's own page notes what is
// called through them (src/page/used.ts); an export shuts those that its scene never went through (src/host/export.ts). The rules for described scenes
// (src/page/rules/index.ts) have a door of the same kind: they are the kit itself, so shutting it hands out the plain one.
import { transform, type Plugin } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { otherNames } from '../page/guard.ts';
import { FAMILIES, LIGHT, RULES, SEARCHING, SMOKES } from '../shared/calls.ts';

export const DOOR = /[\\/]src[\\/]page[\\/](?:life|people|wings|nature|places|things|making)[\\/]index\.ts$/;
export const familyOf = (door: string): string => path.basename(path.dirname(door));
/** The names a door gives out, without its types. */
export function namesOf(door: string): string[] {
  const source = readFileSync(door, 'utf8'), listed = [...source.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].replace(/\/\*.*?\*\//gs, '').split(',')).map(n => n.trim()).filter(n => n && !n.startsWith('type ')).map(n => n.split(/\s+as\s+/).pop()!);
  return [...new Set([...listed, ...[...source.matchAll(/^export (?:async )?(?:const|let|function|class) (\w+)/gm)].map(m => m[1])])];
}
/** For the harness's own page: each door is given out through one that notes what is called. The rules note it by themselves (src/page/rules/kit.ts): that their kit is made says nothing, since every page makes it. */
export const doorsNoted: Plugin = { name: 'armature-doors', setup(b) {
  b.onLoad({ filter: DOOR }, a => a.suffix === '?own' ? undefined : { resolveDir: path.dirname(a.path), loader: 'js',
    contents: `import * as own from './index.ts?own'; import { noted } from '../used.ts';\n${namesOf(a.path).map(n => `export const ${n} = noted('${familyOf(a.path)}/${n}', own.${n});`).join('\n')}` });
} };
/** For an export: a door that the scene never went through gives out nothing but a plain error. */
export const shut = (door: string): string => `const no = Object.assign(() => { throw new Error('this export was made without the part of the kit that describes it (${familyOf(door)})'); }, { missing: true });\n${namesOf(door).map(n => `export const ${n} = no;`).join('\n')}`;

export const RULES_DOOR = /[\\/]src[\\/]page[\\/]rules[\\/]index\.ts$/;
/** For an export of a scene that went through no rule: the kit as it is without them. */
export const PLAIN = `export { Kit } from '../sdk.ts';`;

/** What an export takes along of all that: whatever was called on when the scene was made, as its page noted it, and whatever its program reaches for by name, since it may call on that later, on a click.
 * A program reaches for a name as a member of something (sdk.table) or takes it out between braces ({ table } = arm.sdk); a variable of its own that is called table is no such thing. The rules
 * make every describing call, so where any family goes along they do too. */
export async function along(calls: string[], program: string): Promise<{ families: Set<string>; rules: boolean }> {
  const own = [...RULES, ...LIGHT, ...SEARCHING.filter(n => n !== 'sweep')], common = [...SMOKES, ...otherNames('smoke'), 'sweep'];
  // The bundler reads the program for this: asked to shorten these names wherever they are a property, it says which of them it met.
  const met = new Set(Object.keys((await transform(program, { loader: 'js', format: 'esm', logLevel: 'silent', mangleProps: new RegExp(`^(?:${[...Object.values(FAMILIES).flat(), ...own, ...common].join('|')})$`), mangleQuoted: true, mangleCache: {} })).mangleCache ?? {}));
  // Some are what much else goes by as well (scene.fog, geo.sweep): these count where they are called on something else than geo, or taken out between braces.
  const code = program.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, "''"), taken = common.some(n => met.has(n) && new RegExp(`(?<!\\bgeo)\\.${n}\\(|[{,]\\s*${n}\\s*[,}:=]`).test(code));
  const families = new Set(Object.entries(FAMILIES).filter(([f, l]) => calls.some(c => c.startsWith(`${f}/`)) || l.some(n => met.has(n))).map(([f]) => f));
  return { families, rules: families.size > 0 || taken || calls.some(c => c.startsWith('rules/')) || own.some(n => met.has(n)) };
}

/** What handles models and pictures somebody brought in. An export carries those its scene used and no others, so without any it has no use for this. */
export const ASSET_DOOR = /[\\/]src[\\/]page[\\/]asset\.ts$/;
export const shutAssets = (door: string): string => `const no = () => { throw new Error('this export was made without anything brought in'); };\n${namesOf(door).map(n => `export const ${n} = no;`).join('\n')}`;
