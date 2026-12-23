// Facts become checks: research ends as measurable
// acceptance. Each fact about a length or a count is compared with the live scene's measured sizes;
// two-source and confirmed facts block (the `facts` gate), the rest are notes.
import type { Facts } from '../page/sense.ts';
import type { GateResult } from '../page/gates.ts';
import type { Brief } from '../shared/brief.ts';
import { checked, SCENE_MEASURES, type Pack } from './research.ts';
import { convert } from './units.ts';

const fmt = (m: number) => (m < 0.1 ? `${(m * 1000).toFixed(1)} mm` : `${m.toFixed(3)} m`);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Sizes of one thing in the scene: its longer and shorter sides in plan, whichever way it is
 * turned, and its height. Older records without spans fall back to the world-aligned box. */
function spanOf(facts: Facts, key: string): [number, number, number] | null {
  const s = facts.spans?.[key]; if (s) return s;
  const members = facts.objects.filter(o => o.id === key || o.assembly === key); if (!members.length) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const o of members) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], o.min[k]); max[k] = Math.max(max[k], o.max[k]); }
  const dx = max[0] - min[0], dz = max[2] - min[2];
  return [Math.max(dx, dz), Math.min(dx, dz), max[1] - min[1]];
}

/** The copies of a part: objects or assemblies named exactly `name`, or `name-1`, `name-2` ...,
 * or the instances `name#0`, `name#1` ... of an instanced mesh. `rover-wheelbase` and
 * `rover-wheel-hub-1` are not wheels. */
export function copiesOf(facts: Facts, name: string): string[] {
  const numbered = new RegExp(`^${esc(name)}(?:-\\d+|#\\d+)$`), any = new RegExp(`^${esc(name)}(?:-\\d+|#\\d+)?$`), keys = new Set<string>();
  let groupOfCopies = false;
  for (const o of facts.objects) {
    if (numbered.test(o.id)) { keys.add(o.id); if (o.assembly === name) groupOfCopies = true; }
    else if (any.test(o.assembly)) keys.add(o.assembly);
    else if (o.id === name) keys.add(o.id);
  }
  // A group named `name` that holds the numbered copies is the set, not one more copy; an object
  // of its own named `name` beside `name-2`, `name-3` is the first copy.
  if (groupOfCopies && !facts.objects.some(o => o.id === name)) keys.delete(name);
  return [...keys].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

export function factsGate(facts: Facts, pack: Pack | null, brief: Brief | null): { gate: GateResult; notes: string[] } {
  const notes: string[] = [];
  if (!pack || !pack.facts.length) return { gate: { gate: 'facts', ok: true }, notes };
  const items: { msg: string; ids: string[] }[] = [];
  let compared = 0;
  for (const f of pack.facts) {
    const sl = pack.plan.find(s => s.slot === f.slot)!;
    const [subject, part, measure] = f.slot.split('.');
    const blocking = checked(pack, f);
    const say = (msg: string, ids: string[] = []) => (blocking ? items.push({ msg, ids }) : notes.push(`facts (${f.agreement}, not blocking): ${msg}`));
    if (sl.kind === 'text') { notes.push(`facts: ${f.slot} is "${String(f.value).slice(0, 30)}" (${f.agreement}; words the extractor read from a page); words are not checked on the scene`); continue; }
    if (sl.kind !== 'count' && !(sl.kind === 'length' && SCENE_MEASURES.includes(measure))) { notes.push(`facts: ${f.slot} is not checked on the scene (checked: ${SCENE_MEASURES.join(', ')} and count)`); continue; }
    const object = brief?.subjects.find(s => s.id === subject)?.object ?? subject;
    const name = part === 'overall' ? object : `${object}-${part}`;
    const copies = part === 'overall' ? (spanOf(facts, name) ? [name] : []) : copiesOf(facts, name);
    if (sl.kind === 'count') {
      compared++;
      if (copies.length !== Number(f.value)) say(`${f.slot}: the scene has ${copies.length} ${part} part${copies.length === 1 ? '' : 's'} (named ${name}, ${name}-1, ${name}-2 ... or instances of ${name}), the facts say ${f.value}. ${copies.length > Number(f.value) ? 'Remove' : 'Add'} ${Math.abs(copies.length - Number(f.value))}.`, copies.slice(0, 4));
      continue;
    }
    if (!copies.length) { say(`${f.slot}: nothing is named ${name}. ${part === 'overall' ? `Build the ${subject} as one assembly named ${name}, or bind it with arm_brief subjects[].object.` : `Name the part ${name}, or its copies ${name}-1, ${name}-2 and so on.`}`); continue; }
    const want = convert(Number(f.value), sl.unit, 'm');
    if (want === null || !Number.isFinite(want)) { notes.push(`facts: ${f.slot} has a unit the scene check cannot read (${sl.unit}); it is not checked`); continue; }
    compared++;
    const within = (have: number) => Math.abs(have - want) <= sl.tolerance * want + 0.001;
    for (const key of copies) {
      const [long, short, height] = spanOf(facts, key)!;
      // Height is the vertical extent; length is the longer side in plan, whichever way the thing
      // is turned. A page's "width", "depth" or "span" may be either side.
      // A round thing has two equal extents, and those are its diameter: an upright drum's sides in
      // plan, a wheel's longer side and height, a pipe's shorter side and height.
      const round = (a: number, b: number) => Math.abs(a - b) <= 0.03 * Math.max(a, b);
      const across = round(long, short) || round(long, height) ? long : round(short, height) ? short : long;
      const sides = measure === 'height' ? [height] : measure === 'length' ? [long] : measure === 'diameter' ? [across] : [short, long];
      if (sides.some(within)) continue;
      const have = sides.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
      const where = measure === 'height' ? 'in height (Y)' : measure === 'length' ? 'along its longer horizontal side' : measure === 'diameter' ? 'across' : `across (its sides in plan are ${fmt(long)} and ${fmt(short)})`;
      say(`${f.slot}: ${key} measures ${fmt(have)}, the facts say ${fmt(want)} (${f.agreement === 'user-confirmed' ? 'confirmed by the caller' : f.agreement}, within ${(sl.tolerance * 100).toFixed(0)}%). ${have > want ? 'Shrink' : 'Grow'} it ${fmt(Math.abs(have - want))} ${where}.`, [key]);
      break;
    }
  }
  notes.push(`facts: ${compared} compared with the scene from the reference pack (${pack.facts.filter(f => checked(pack, f)).length} blocking)`);
  const gate: GateResult = items.length ? { gate: 'facts', ok: false, message: items.slice(0, 4).map(i => i.msg).join(' | ') + (items.length > 4 ? ` | +${items.length - 4} more` : ''), ids: [...new Set(items.flatMap(i => i.ids))] } : { gate: 'facts', ok: true };
  return { gate, notes };
}
