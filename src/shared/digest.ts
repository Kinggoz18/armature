// The digest: measured facts as compact text. Problems and
// changes come first; the rest is trimmed to a token budget. Names come from the page and
// are untrusted: they are sanitised and truncated here.
import type { Facts, ObjectFact, V3 } from '../page/sense.ts';
import { qualityLines, lookAdvice, type Measure } from './quality.ts';

export interface GateLine { gate: string; ok: boolean; message?: string; ids?: string[] }
export interface DigestInput { revision: number; seed: number; facts: Facts; previous?: Facts | null; gates?: GateLine[]; quality?: Measure[]; /** False leaves the advice on the look out. */ look?: boolean; /** What the harness put right by itself. */ assisted?: string[]; /** Only what is wrong and what to do about it: for a model that sees the picture itself. */ short?: boolean; /** The comparison with the user's reference picture, as lines. */ reference?: string[]; notes?: string[]; declared?: string[]; solve?: string[]; claims?: { text: string; ok: boolean; detail: string }[]; motion?: { name: string; kind: string; duration: number | null; loop: string; hash?: string }[]; budgetTokens?: number }

const clean = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').slice(0, 40);
const m = (x: number) => x.toFixed(2);
const mm = (x: number) => (x < 0.01 ? `${(x * 1000).toFixed(1)} mm` : `${x.toFixed(3)} m`);
const pct = (x: number) => `${(x * 100).toFixed(x < 0.01 ? 1 : 0)}%`;
const pad = (s: string, n: number) => (s.length >= n ? s + ' ' : s + ' '.repeat(n - s.length));
const AX = ['X', 'Y', 'Z'];
const axisMoves = (d: V3) => d.map((v, i) => (Math.abs(v) >= 0.001 ? `${v > 0 ? '+' : '-'}${AX[i]} ${Math.abs(v).toFixed(2)}` : '')).filter(Boolean).join(', ');

export function changes(now: Facts, before: Facts | null | undefined): string[] {
  if (!before) return [];
  const prev = new Map(before.objects.map(o => [o.id, o])), cur = new Map(now.objects.map(o => [o.id, o]));
  const out: string[] = [];
  // A removed and an added object with the same size and centre is a rename.
  const same = (a: ObjectFact, b: ObjectFact) => a.size.every((v, i) => Math.abs(v - b.size[i]) < 0.001) && a.centre.every((v, i) => Math.abs(v - b.centre[i]) < 0.001);
  const renamedFrom = new Map<string, string>();
  for (const o of now.objects) if (!prev.has(o.id)) { const p = before.objects.find(x => !cur.has(x.id) && ![...renamedFrom.values()].includes(x.id) && same(x, o)); if (p) renamedFrom.set(o.id, p.id); }
  for (const o of now.objects) {
    const p = prev.get(o.id);
    if (!p && renamedFrom.has(o.id)) { out.push(`${clean(renamedFrom.get(o.id)!)}  renamed to ${clean(o.id)}`); continue; }
    if (!p) { out.push(`${clean(o.id)}  added`); continue; }
    const parts: string[] = [];
    const d: V3 = [o.centre[0] - p.centre[0], o.centre[1] - p.centre[1], o.centre[2] - p.centre[2]];
    if (d.some(v => Math.abs(v) >= 0.001)) parts.push(`moved ${axisMoves(d)}`);
    if (o.facing.axis !== p.facing.axis || Math.abs(o.facing.offDeg - p.facing.offDeg) > 1) parts.push(`now faces ${o.facing.axis}${o.facing.offDeg ? ` ${o.facing.offDeg} deg off` : ''}`);
    if (o.size.some((v, i) => Math.abs(v - p.size[i]) >= 0.001)) parts.push(`resized to ${o.size.map(m).join(' x ')}`);
    if (parts.length) out.push(`${clean(o.id)}  ${parts.join('; ')}`);
  }
  const renamed = new Set(renamedFrom.values());
  for (const p of before.objects) if (!cur.has(p.id) && !renamed.has(p.id)) out.push(`${clean(p.id)}  removed`);
  return out;
}

function objectRow(o: ObjectFact): string {
  if (!o.finite) return ` ${pad(clean(o.id), 16)}NON-FINITE transform or geometry`;
  const leans = o.leansOn?.length ? `leans on ${o.leansOn.map(clean).join(', ')}` : '';
  const rests = o.support === 'ground' ? '(the ground)' : o.support === 'backdrop' ? '(backdrop)'
    : o.restsOn.length ? o.restsOn.map(clean).join(', ') + (leans ? `; ${leans}` : '')
    : leans || (o.gap === null ? 'nothing below' : `nothing (${mm(o.gap)} gap)`);
  return ` ${pad(clean(o.id), 16)}${pad(o.size.map(m).join('x'), 17)}${pad(o.centre.map(m).join(','), 20)}${pad(o.facing.axis + (o.facing.offDeg ? ` ${o.facing.offDeg}deg` : ''), 10)}${rests}`;
}

export function digest(input: DigestInput): string {
  const { facts, gates = [], budgetTokens = 1200 } = input;
  const lines: string[] = [];
  lines.push(`REV ${input.revision} · seed ${input.seed} · ${facts.objects.length} objects · metres · +Y up${facts.stage.bounds ? ` · stage ${facts.stage.bounds.map(m).join('x')}` : ''}`);
  const failed = gates.filter(g => !g.ok);
  if (gates.length) {
    lines.push(`GATES ${failed.length} fail · ${gates.length - failed.length} pass`);
    for (const g of failed) lines.push(` FAIL ${pad(g.gate, 15)}${g.message ?? ''}`);
  }
  if (input.assisted?.length) { lines.push('DONE FOR YOU (by the harness; nothing to do)'); for (const l of input.assisted) lines.push(` ${l.replace(/[^\x20-\x7e]/g, '?').slice(0, 640)}`); }
  // Quality measures outside their thresholds. Only promoted ones block; the rest are notes.
  const q = qualityLines(input.quality ?? []).filter(l => !input.short || l.startsWith(' FAIL'));
  if (q.length) { lines.push('QUALITY (FAIL blocks; note does not yet)'); lines.push(...q); }
  // What would most improve the picture (advice): shadows, something behind the scene, surfaces that are not flat colours.
  // Only once nothing fails: while a check fails, that is the work, and these lines would be read past.
  const look = failed.length || input.look === false || input.short ? [] : lookAdvice(input.quality ?? []);
  if (look.length) { lines.push('LOOK (every check passes; these would most improve the picture)'); for (const l of look) lines.push(` ${l}`); }
  if (input.reference?.length && !input.short) lines.push(...input.reference.map(l => l.replace(/[^\x20-\x7e]/g, '?').slice(0, 760)));
  if (input.notes?.length) { lines.push('NOTES'); for (const n of input.notes.slice(0, 14)) lines.push(` ${n.replace(/[^\x20-\x7e]/g, '?').slice(0, 300)}`); }
  if (input.short) {
    const bad = (input.claims ?? []).filter(c => !c.ok).slice(0, 6); if (bad.length) { lines.push('CLAIMS that fail'); for (const x of bad) lines.push(` ${x.text}: ${x.detail}`.replace(/[^\x20-\x7e]/g, '?').slice(0, 220)); }
    for (const l of (input.solve ?? []).filter(l => /UNMET|NOTE/.test(l)).slice(0, 4)) lines.push(l.replace(/[^\x20-\x7e\u00b7]/g, '?').slice(0, 260));
    const seen = new Map<string, number>(); for (const v of facts.views) for (const o of v.objects) seen.set(o.id, Math.max(seen.get(o.id) ?? 0, o.inFrame));
    const out = facts.views.length ? facts.objects.filter(o => o.finite && o.support !== 'ground' && o.support !== 'backdrop' && (seen.get(o.id) ?? 0) < 0.1).map(o => clean(o.id)) : []; if (out.length) lines.push(`OUT OF THE PICTURE: ${out.slice(0, 8).join(', ')}${out.length > 8 ? `, and ${out.length - 8} more` : ''}`);
    lines.push('Sizes, positions and contacts of any object: arm_sense.'); return lines.join('\n');
  }
  // Claims: failures first, then passes, each with what was measured.
  if (input.claims?.length) {
    const c = [...input.claims].sort((a, b) => Number(a.ok) - Number(b.ok));
    lines.push(`CLAIMS ${c.filter(x => x.ok).length} pass · ${c.filter(x => !x.ok).length} fail`);
    for (const x of c.slice(0, 12)) lines.push(` ${x.ok ? 'PASS' : 'FAIL'} ${x.text}: ${x.detail}`.replace(/[^\x20-\x7e\u00b7]/g, '?').slice(0, 220));
    if (c.length > 12) lines.push(` +${c.length - 12} more`);
  }
  // What moves, for how long, and each bake's snapshot hash.
  if (input.motion?.length) lines.push(`MOTION ${input.motion.slice(0, 6).map(m => `${m.name} (${m.kind}${m.duration && Number.isFinite(m.duration) ? `, ${m.duration.toFixed(2)} s` : ''}${m.loop !== 'once' ? `, ${m.loop}` : ''}${m.hash ? `, hash ${m.hash}` : ''})`).join(', ')}${input.motion.length > 6 ? `, +${input.motion.length - 6} more` : ''}`.replace(/[^\x20-\x7e\u00b7]/g, '?').slice(0, 300));
  // The solver report (arm.sdk.solve), capped: the relations gate carries the failures.
  if (input.solve?.length) { for (const l of input.solve.slice(0, 18)) lines.push(l.replace(/[^\x20-\x7e\u00b7]/g, '?').slice(0, 200)); if (input.solve.length > 18) lines.push(` +${input.solve.length - 18} more lines`); }
  // Every declaration, so the owner can see what the program excused and why.
  if (input.declared?.length) { lines.push('DECLARED'); for (const d of input.declared.slice(0, 10)) lines.push(` ${d.replace(/[^\x20-\x7e]/g, '?').slice(0, 200)}`); if (input.declared.length > 10) lines.push(` +${input.declared.length - 10} more`); }
  const ch = changes(facts, input.previous);
  if (input.previous) { lines.push(`CHANGED since rev ${input.revision - 1}${ch.length ? '' : ': nothing'}`); for (const c of ch) lines.push(` ${c}`); }

  // Objects: anything named by a failing gate or a change first, then by visibility.
  const flagged = new Set<string>([...failed.flatMap(g => g.ids ?? []), ...ch.map(c => c.split(/\s+/)[0])]);
  const share = new Map<string, number>();
  for (const v of facts.views) for (const o of v.objects) share.set(o.id, Math.max(share.get(o.id) ?? 0, o.frameShare));
  const ordered = [...facts.objects].sort((a, b) => Number(flagged.has(b.id)) - Number(flagged.has(a.id)) || (share.get(b.id) ?? 0) - (share.get(a.id) ?? 0));
  const header = `OBJECTS  ${pad('', 7)}${pad('size w x h x d', 17)}${pad('centre x,y,z', 20)}${pad('faces', 10)}rests on`;

  const relations: string[] = [];
  const asm = new Map(facts.objects.map(o => [o.id, o.assembly]));
  const inner = facts.penetrations.filter(p => asm.get(p.a) === asm.get(p.b));
  for (const p of facts.penetrations) if (asm.get(p.a) !== asm.get(p.b)) relations.push(` ${clean(p.a)} x ${clean(p.b)}: ${mm(p.depth!)} deep; separate along ${p.direction}`);
  if (inner.length) relations.push(` ${inner.length} overlap(s) between parts of one group (allowed): ${[...new Set(inner.map(p => clean(asm.get(p.a)!)))].join(', ')}`);
  // Floating is judged per group by the gate; a part of a group is not reported on its own.
  for (const o of facts.objects) if (o.finite && o.assembly === o.id && o.support === 'none' && o.gap !== null && o.gap > 0.002) relations.push(` ${clean(o.id)} floats ${mm(o.gap)} above the nearest surface below`);
  // Out of every camera's view: not a gate failure (a room's wall behind the camera is normal), but
  // the model should see it, since a hero behind the camera passes `frame` while others are in view.
  const seen = new Map<string, number>(); for (const v of facts.views) for (const o of v.objects) seen.set(o.id, Math.max(seen.get(o.id) ?? 0, o.inFrame));
  const unseen = facts.views.length ? facts.objects.filter(o => o.finite && o.support !== 'ground' && o.support !== 'backdrop' && (seen.get(o.id) ?? 0) < 0.1).map(o => clean(o.id)) : [];
  if (unseen.length) relations.push(` out of every camera's view: ${unseen.slice(0, 8).join(', ')}${unseen.length > 8 ? `, +${unseen.length - 8} more` : ''}`);
  if (facts.contacts.length) relations.push(` touching: ${facts.contacts.slice(0, 12).map(c => `${clean(c.a)} & ${clean(c.b)}`).join(', ')}${facts.contacts.length > 12 ? `, +${facts.contacts.length - 12} more` : ''}`);

  const viewBlocks = facts.views.map(v => {
    const b: string[] = [];
    const lens = v.fovDeg ? `${v.fovDeg.toFixed(0)} deg vertical field of view` : 'orthographic';
    b.push(`VIEW camera "${clean(v.camera)}" (${lens}, at ${v.position.map(m).join(',')}, looking ${v.lookDir}) · objects fill ${pct(v.objectShare)} of the frame`);
    b.push(`  ${pad('', 14)}${pad('in frame', 10)}${pad('unoccluded', 12)}${pad('frame share', 13)}${pad('position in view', 18)}occluded by`);
    const rows = [...v.objects].sort((a, c) => c.frameShare - a.frameShare);
    for (const o of rows.slice(0, 12)) b.push(`  ${pad(clean(o.id), 14)}${pad(pct(o.inFrame), 10)}${pad(pct(o.unoccluded), 12)}${pad(pct(o.frameShare), 13)}${pad(o.position, 18)}${o.occluders.map(x => `${clean(x.id)} ${pct(x.share)}`).join(', ') || '-'}`);
    if (rows.length > 12) b.push(`  +${rows.length - 12} more objects in this view`);
    b.push(`  depth order, nearer to farther: ${v.depthOrder.slice(0, 16).map(clean).join(', ') || 'nothing visible'}`);
    b.push(`EXPOSURE "${clean(v.camera)}", on object pixels: mean luminance ${v.exposure.meanLuminance.toFixed(2)} · clipped high ${pct(v.exposure.clippedHigh)} · clipped low ${pct(v.exposure.clippedLow)}`);
    return b;
  });

  // Budget: about 4 characters a token. Trim object rows first, keeping flagged ones.
  const fixed = [...lines, ...(relations.length ? ['RELATIONS (notable)', ...relations] : []), ...viewBlocks.flat()];
  const budgetChars = budgetTokens * 4 - fixed.join('\n').length - header.length - 80;
  const rows: string[] = [];
  let used = 0;
  for (const o of ordered) {
    const r = objectRow(o);
    if (used + r.length + 1 > budgetChars && !flagged.has(o.id) && rows.length >= 3) break;
    rows.push(r); used += r.length + 1;
  }
  const out = [...lines, header, ...rows];
  const unnamed = facts.objects.filter(o => /\/\d+$|^mesh-\d+$/.test(o.id)).length;
  if (unnamed) out.push(` (${unnamed} mesh(es) have no name and are listed as group/index or mesh-N; name them so ids say what they are)`);
  if (rows.length < facts.objects.length) out.push(` +${facts.objects.length - rows.length} more objects (arm_sense returns the full table)`);
  if (relations.length) out.push('RELATIONS (notable)', ...relations);
  out.push(...viewBlocks.flat());
  return out.join('\n');
}
