// Which parts of the describing kit a scene has called on, and whether it went through the rules for described scenes (src/page/rules/kit.ts notes that). In the harness's own page every call through a family's door (src/page/<family>/index.ts) is noted
// here (src/host/doors.ts puts that in when the page is built), and an export takes in the families that were called and no others. What a scene needs is
// measured so, when it is made; a list of it kept by hand was out of date with every new use one family made of another.
const USED = new Set<string>();
export const used = (): string[] => [...USED].sort();
/** Another program is to run in this page: what the last one called on does not count for it. */
export const unused = (): void => USED.clear();
/** What is only looked at to tell whoever builds something changes nothing in the scene, and does not count. */
export const aside = <T>(look: () => T): T => { const was = [...USED]; try { return look(); } finally { USED.clear(); for (const w of was) USED.add(w); } };
export const noted = <T>(name: string, v: T): T => typeof v !== 'function' ? v : new Proxy(v as (...a: unknown[]) => unknown, {
  apply(f, self, args) { USED.add(name); return Reflect.apply(f, self, args) as unknown; },
  construct(f, args, as) { USED.add(name); return Reflect.construct(f, args, as) as object; },
}) as T;
