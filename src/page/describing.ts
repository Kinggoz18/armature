// What a program that describes its scene is handed in place of the whole of it. The harness runs one so (runtime.ts), and so does the page it is exported to (player.ts): both must see the same scene.
import type { Arm } from './arm.ts';
import { mended } from './mend.ts';

/** What a described program is handed: everything the scene has but the exceptions. A small model that is told a pot hangs in the air wrote that it may, and the pot
 * stayed there; what the kit itself knows (a bird flies, a hand holds) it declares by itself. */
export const describing = (arm: Arm): Arm => {
  const none = (kind: string) => (a: unknown) => { const n = String((a as { name?: string } | null)?.name ?? a).slice(0, 40); mended(kind === 'floating' || kind === 'detached' ? `arm.allow.${kind}('${n}'): nothing is held up by saying so, and the line does nothing; what stands is put on what is under it, what hangs has its back against a wall or is hung, and what is really in the air has air: true` : `arm.allow.${kind}('${n}'): two things cannot be in one place, and the line does nothing; they are set apart`); };
  const allow = Object.fromEntries(['overlap', 'floating', 'outside', 'mirror', 'detached'].map(k => [k, none(k)]));
  // Somebody is described by human() here, whatever the call is written as: the two calls of the older way take other words, and what was said in human()'s was lost in them.
  let kit: object | null = null; const sdk = (): object => (kit ??= new Proxy(arm.sdk, { get: (o, k) => { const real = Reflect.get(o, k, o) as unknown; if (k !== 'person' && k !== 'figure') return real; const human = Reflect.get(o, 'human', o) as (...a: unknown[]) => unknown; return (...a: unknown[]) => { mended(`${String(k)}(): somebody is described by human(), which is used`); return human(...a); }; } }));
  return new Proxy(arm, { get: (o, k) => { if (k === 'allow') return allow; if (k === 'sdk') return sdk(); const v = Reflect.get(o, k, o) as unknown; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(o) : v; }, set: (o, k, v) => Reflect.set(o, k, v, o) });
};
