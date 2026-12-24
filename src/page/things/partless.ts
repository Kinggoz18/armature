// A thing that was named and measured, and not described: a towel over an arm, clippers in a hand. It is made of what is known of it, its name first and
// then its numbers, and never of a vase that nobody spoke of.
import { mended } from '../mend.ts';
import { implement } from '../people/tools.ts';
import type { Spec } from './job.ts';
import { meaning } from './words.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x !== 0, few = (x: unknown): number[] => (Array.isArray(x) ? x : [x]).filter(num).map(Math.abs);
const BODY = ['vessel', 'case', 'ball', 'bag', 'turned', 'heap'], SOFT = /cloth|cotton|linen|wool|canvas|silk|velvet|felt|fabric|towel|blanket|scarf|shawl|napkin|handkerchief|flannel|rag\b|sheet|curtain|flag|shirt|apron|sock|leather|suede/, WHOLE = ['at', 'facing', 'lay', 'metal', 'real', 'air', 'move', 'held', 'plain', 'dirt', 'on', 'in', 'parts', 'name', 'id'];
/** The parts of a thing that has none, what the whole is of where nothing was said, and whether it has still to be brought to its size in life. */
export function partless(where: string, id: string, spec: Spec, parts: readonly string[]): { parts: Spec[]; more?: Spec; real?: boolean } {
  const word = id.toLowerCase().replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^a-z]+/g, ' ').trim(), R = few(spec.real), S = R.length > 1 ? R : few(spec.size), W = S[0] ?? few(spec.width ?? spec.diameter)[0], H = S[1] ?? few(spec.height)[0], D = S[2] ?? few(spec.depth ?? spec.diameter)[0], of = `${typeof spec.material === 'string' ? spec.material : ''} ${word}`.toLowerCase();
  const own = Object.fromEntries(Object.entries(spec).filter(([k]) => !WHOLE.includes(k) && !['material', 'color', 'colour', 'wear', 'size', 'width', 'height', 'depth', 'diameter'].includes(k))), said = Object.keys(own).length > 0;
  // What a part would say stands on the thing itself: it is its only part.
  const kind = [spec.part, spec.kind, spec.type, spec.shape].find((x): x is string => typeof x === 'string'), named = kind ? meaning(kind.toLowerCase().trim().replace(/[\s_]+/g, '-'), parts) : null, by = named ?? meaning(word.replace(/ /g, '-'), parts), sizes = (k: string): Spec => (k === 'case' || k === 'bag' ? { size: [W ?? H ?? 0.16, H ?? (W ?? 0.16) * 0.6, D ?? Math.min(W ?? 0.16, H ?? 0.1)] } : k === 'ball' ? { width: W ?? H ?? 0.2 } : { width: W ?? (H ?? 0.2) * 0.6, height: H ?? (W ?? 0.12) * 1.4 });
  if (said && (named || own.profile !== undefined || own.path !== undefined || own.bars !== undefined || own.outline !== undefined)) { const k = named?.kind ?? (own.profile !== undefined ? 'turned' : own.path !== undefined ? 'cast' : own.bars !== undefined ? 'frame' : 'case'), { part: _p, kind: _k, type: _t, shape: _s, ...rest } = own; void _p; void _k; void _t; void _s; return { parts: [{ ...(named?.more ?? {}), ...(BODY.includes(k) ? sizes(k) : {}), ...rest, part: k, id: id || k }] }; }
  // So many of something small, said of the thing itself: it is a heap of them.
  if (spec.of !== undefined && spec.of !== false) { const { of: what, high, ...rest } = spec; return { parts: [{ part: 'heap', id: 'heap', of: what, ...(high !== undefined ? { high } : /strewn|scatter|spread/.test(String(spec.style ?? '')) ? { high: 0 } : {}), ...(W ? { width: W } : {}), ...(typeof rest.color === 'string' ? { color: rest.color } : {}) }] }; }
  const tell = (what: string): void => mended(`${where} has no parts: ${what} is made of ${R.length || S.length ? 'its size' : 'its name'}; build(g, mat) { ... } models it, in three.js`);
  // Its name says what it is: something people have in their hands, or a word of these parts.
  const tool = word ? implement(word) : null; if (tool && !(tool.word === 'cloth' && S.length > 1)) { const T = tool.spec; tell(`a plain ${tool.word}`); return { parts: T.parts.map(p => ({ ...p })), more: { ...(spec.material === undefined && spec.color === undefined ? { material: T.material } : {}), ...(T.metal && spec.metal === undefined ? { metal: T.metal } : {}), ...(/\b(crutches|skis|ski poles|dumbbells|drumsticks|knitting needles|chopsticks)$/.test(word) && spec.mirror === undefined && spec.pair === undefined ? { pair: true } : {}) }, real: true }; }
  if (by && BODY.includes(by.kind) && !(by.kind === 'case' && by.reads)) { tell(`a ${word.split(' ').pop()}`); return { parts: [{ ...(by.more ?? {}), ...sizes(by.kind), part: by.kind, id: id || by.kind }] }; }
  const all = [W, H, D].filter(num), most = Math.max(...all, 1e-9), least = Math.min(...all, most), w = W ?? 0.16, h = H ?? 0.09, d = D ?? Math.min(w, h, 0.07);
  // Flat and soft it lies folded; flat and hard it is a board; everything else is a body of its size, in two halves with a seam between them, its edges rounded.
  if (SOFT.test(of) && all.length > 1 && least < 0.14 * most) { const a = [...all].sort((p, q) => q - p), t = Math.max(0.006, Math.min(least, 0.03)); tell('a folded cloth'); return { parts: [{ part: 'case', id: id || 'cloth', size: [a[0] / 2, t * 1.25, (a[1] ?? a[0]) / 2], shape: 'soft', copies: 4, by: [0, t * 1.12, 0] }], more: spec.material === undefined ? { material: 'cotton' } : {} }; }
  if (SOFT.test(of)) { tell('a soft body'); return { parts: [{ part: 'case', id: id || 'body', size: [w, h, d], shape: 'soft' }] }; }
  if (all.length > 2 && least < 0.08 * most) { tell('a board'); return { parts: [{ part: 'case', id: id || 'board', size: [w, h, d], corner: 0.06, edge: 0.2 }] }; }
  if (all.length > 1 && most > 5.5 * [...all].sort((p, q) => q - p)[1]) { tell('a rod'); return { parts: [w >= h && w >= d ? { part: 'turned', id: id || 'rod', width: Math.max(h, d), height: w, lie: true } : d >= h ? { part: 'turned', id: id || 'rod', width: Math.max(w, h), height: d, lie: 'front' } : { part: 'turned', id: id || 'rod', width: Math.max(w, d), height: h }] }; }
  tell('a body with rounded edges'); return { parts: [{ part: 'case', id: id || 'body', size: [w, h, d], corner: 0.24, edge: 0.26, seam: 0.52 }] };
}
