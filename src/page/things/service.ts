// What a vehicle is given for its work: what lies on it (hay, logs, crates, coal), a ladder on its roof, lamps that flash, a counter in its side,
// and what it pulls. Said in a word each; made of the same parts that thing() has, so that they are finished like everything else.
import { mended } from '../mend.ts';
import type { Spec } from './job.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), isObj = (x: unknown): x is Spec => !!x && typeof x === 'object' && !Array.isArray(x), some = (x: unknown): boolean => x !== undefined && x !== null && x !== false && x !== 'none';
/** Where something can be laid: how wide and long it is between its sides, and what it is called. */
export interface Floor { on: string; w: number; len: number; sides: number }
/** As many of one size as go across and along, side by side. */
const rows = (f: Floor, w: number, l: number): { row: number; rows: number } => ({ row: Math.max(1, Math.floor((f.w + 0.02) / (w * 1.06))), rows: Math.max(1, Math.floor((f.len + 0.02) / (l * 1.06))) });
type Goods = (f: Floor, small: number) => Spec[];
const layers = (f: Floor, size: [number, number, number], high: number, more: Spec): Spec[] => { const r = rows(f, size[0], size[2]); return Array.from({ length: high }, (_, i) => { const less = i && r.rows > 2 ? 1 : 0; return { part: 'case', on: `${f.on} top`, size, row: r.row, rows: r.rows - less, shift: [0, i * size[1] * 0.99, 0], ...more } as Spec; }); };
const mound = (f: Floor, width: number, n: number, material: string, more: Spec = {}): Spec[] => [{ part: 'ball', on: `${f.on} top`, width, heap: n, material, ...more }];
/** What a load is, by the word for it. */
const GOODS: [RegExp, Goods][] = [
  [/hay|straw|bale/, (f, k) => [...layers(f, [0.5 * k, 0.4 * k, 0.95 * k], Math.max(2, Math.min(4, Math.round((f.w * 0.62) / (0.4 * k)))), { material: 'straw', edge: 0.16, corner: 0.12 }), { part: 'tuft', on: `${f.on} top`, at: [0.3, 0.92], size: [f.w * 0.5, 0.2 * k], long: 0.3 * k, count: 160, spread: 30, material: 'straw' }]],
  [/plank|board|lumber/, (f, k) => layers({ ...f, len: f.len * 0.98 }, [0.24 * k, 0.05 * k, f.len * 0.95], Math.max(4, Math.round((f.sides + 0.25 * k) / (0.05 * k))), { material: 'pine' })],
  [/log|timber|trunk|wood/, (f, k) => { const d = 0.3 * k, n = Math.max(2, Math.floor(f.w / (d * 1.04))); return Array.from({ length: Math.min(4, n) }, (_, i) => ({ part: 'turned', on: `${f.on} top`, lie: 'front', width: d * 0.98, height: f.len * 0.97, row: n - i, shift: [0, i * d * 0.88, 0], material: 'driftwood' } as Spec)); }],
  [/pipe|tube/, (f, k) => { const d = 0.34 * k, n = Math.max(2, Math.floor(f.w / (d * 1.04))); return Array.from({ length: Math.min(3, n) }, (_, i) => ({ part: 'tube', on: `${f.on} top`, path: [[0, d / 2, -f.len * 0.48], [0, d / 2, f.len * 0.48]], thick: d * 0.98, open: 'both', wall: d * 0.06, row: n - i, gap: (d * 1.04) / f.w, shift: [0, i * d * 0.88, 0], material: 'rust' } as Spec)); }],
  [/sack|bag|flour|grain|potato|cement|mail|post/, (f, k) => layers(f, [0.62 * k, 0.22 * k, 0.42 * k], Math.max(2, Math.min(3, Math.round((f.sides + 0.3 * k) / (0.22 * k)))), { shape: 'soft', material: 'canvas', color: '#b9a27a' })],
  [/barrel|cask|keg|drum/, (f, k) => { const d = 0.58 * k, r = rows(f, d, d); return [{ part: 'turned', on: `${f.on} top`, width: d * 0.97, height: 0.86 * k, profile: [[0.84, 0], [1, 0.5], [0.84, 1]], row: r.row, rows: r.rows, material: 'oak' }]; }],
  [/churn|milk/, (f, k) => { const d = 0.36 * k, r = rows(f, d, d); return [{ part: 'turned', on: `${f.on} top`, width: d * 0.94, height: 0.68 * k, profile: [[0.92, 0], [1, 0.03], [1, 0.62], [0.62, 0.78], [0.6, 0.9], [0.8, 0.92], [0.8, 1]], row: r.row, rows: r.rows, material: 'aluminium' }]; }],
  [/coal|coke/, (f, k) => mound(f, 0.24 * k, 60, 'black matt', { squash: 0.8 })], [/sand|gravel|earth|soil|rubble|stone|dung|manure|snow/, (f, k) => mound(f, 0.26 * k, 60, 'driftwood', { squash: 0.7 })],
  [/pumpkin|orange/, (f, k) => mound(f, 0.3 * k, 46, 'orange fruit', { squash: 0.8 })], [/apple|tomato|beet|cherr/, (f, k) => mound(f, 0.16 * k, 60, 'red fruit')], [/cabbage|melon|lettuce|vegetable/, (f, k) => mound(f, 0.28 * k, 46, 'green fruit', { squash: 0.85 })], [/fruit|turnip|lemon/, (f, k) => mound(f, 0.17 * k, 60, 'yellow fruit')],
  [/brick/, (f, k) => layers(f, [0.52 * k, 0.4 * k, 0.52 * k], 2, { material: 'terracotta' })], [/tyre|tire/, (f, k) => [{ part: 'turned', on: `${f.on} top`, width: 0.62 * k, height: 0.2 * k, ...rows(f, 0.64 * k, 0.64 * k), copies: 3, by: [0, 0.2 * k, 0], material: 'rubber' }]],
  [/crate|box|parcel|case|goods|cargo|luggage|suitcase/, (f, k) => layers(f, [0.56 * k, 0.36 * k, 0.42 * k], 2, { material: 'pine', layers: [{ to: 0.3 }, { to: 0.66 }, { to: 1 }] })],
];
export function loaded(where: string, given: unknown, f: Floor): Spec[] {
  const list = (Array.isArray(given) ? given : [given]).filter(some).map(x => (isObj(x) ? String(x.of ?? x.kind ?? x.material ?? x.what ?? 'crates') : x === true ? 'crates' : String(x)).toLowerCase()).slice(0, 4), small = Math.min(1, Math.max(0.12, f.w / 1.5)); if (!list.length) return [];
  return list.flatMap((w, i) => { const hit = GOODS.find(([r]) => r.test(w)); if (!hit) mended(`${where} load: "${w.slice(0, 24)}" is not known as a load; crates are laid on it (there are hay, logs, planks, sacks, crates, barrels, churns, coal, sand, pumpkins, apples, bricks, tyres)`); const part = list.length > 1 ? { ...f, len: f.len / list.length } : f, z = list.length > 1 ? (-1 + (2 * i + 1) / list.length) : 0, l = (hit?.[1] ?? GOODS[GOODS.length - 1][1])(part, small); return l.map((p, j) => ({ id: `load${i ? `-${i + 1}` : ''}${j ? `-${j + 1}` : ''}`, ...p, ...(z && !Array.isArray(p.at) ? { at: [0, z] } : {}) })); });
}
/** A ladder on a roof: lying there, or turned up from its foot at the back. */
export function ladderOn(given: unknown, on: string, len: number, wide: number): Spec[] {
  const o = isObj(given) ? given : num(given) ? { long: given } : typeof given === 'string' ? { style: given } : {}, up = [o.raise, o.up, o.raised, o.angle, o.tilt].find(num) ?? 0, long = num(o.long) ? o.long : num(o.length) ? o.length : Math.max(len * 0.92, Math.min(3, len * 1.3)), w = num(o.wide) ? o.wide : num(o.width) ? o.width : Math.min(0.55, wide * 0.34), y = up > 3 ? 1 - (0.35 + long / 2) / (len / 2) : num(o.at) ? o.at : 0;
  return [{ part: 'ladder', id: 'ladder', on: `${on} top`, at: [0, Math.max(-0.95, Math.min(0.95, y))], size: [w, long], roll: 180, raise: Math.max(0, Math.min(80, up)), sections: long > 3.2 ? 2 : 1, ...(o.material !== undefined ? { material: o.material } : /wood/.test(String(o.style)) ? { material: 'oak' } : { material: 'aluminium' }) }];
}
/** Lamps on a roof that flash: a dome of coloured glass on a black foot at either side, or a bar of them. */
export function beacons(given: unknown, on: string, wide: number, at: number): Spec[] {
  const word = isObj(given) ? String(given.color ?? given.colour ?? 'blue') : given === true ? 'blue' : String(given), bar = /bar/.test(word) || (isObj(given) && /bar/.test(String(given.style))), c = word.replace(/\b(bar|light|lights|lamp|lamps|flashing|true)\b/g, '').trim() || 'blue', d = Math.min(0.17, wide * 0.09);
  if (bar) return [{ part: 'case', id: 'beacon', on: `${on} top`, at: [0, at], size: [wide * 0.62, d * 0.35, d * 1.6], material: 'black matt', corner: 0.3 }, { part: 'case', on: 'beacon top', size: [wide * 0.58, d * 0.75, d * 1.4], material: `${c} plastic`, corner: 0.45, edge: 0.3 }];
  return [{ part: 'turned', id: 'beacon', on: `${on} top`, at: [0.62, at], width: d * 1.15, height: d * 0.32, material: 'black matt', mirror: true }, { part: 'turned', on: 'beacon top', width: d, height: d * 1.05, profile: [[1, 0], [1, 0.5], [0.8, 0.85], [0.3, 1]], crisp: false, material: `${c} glass`, solid: true }];
}
/** A word on a roof, in a box with a lamp in it: a taxi, a car that teaches. */
export function roofSign(given: unknown, on: string, wide: number, at: number): Spec[] {
  const g = isObj(given) ? given : {}, text = (typeof given === 'string' && given !== 'true' ? given : typeof g.text === 'string' ? g.text : 'TAXI').slice(0, 16), h = Math.min(0.2, wide * 0.1), w = Math.min(wide * 0.6, h * (1.1 + text.length * 0.66)); return [{ part: 'case', id: 'roof-sign', on: `${on} top`, at: [0, at], size: [w, h, h * 0.95], material: { material: 'plastic', color: String(g.color ?? '#ffb52e') }, corner: 0.22, edge: 0.12 }, ...(['front', 'back'] as const).map(face => ({ part: 'text', on: `roof-sign ${face}`, text, size: [w * 0.84, h * 0.62], color: String(g.ink ?? '#16130c') }))];
}
/** A counter in its side to sell from: an opening with a shelf before it and a striped awning over it. Places in metres of the vehicle: x out of its side, y up, z along. */
export function counter(given: unknown, o: { /** How far out its skin is there. */ x: (side: 1 | -1, y: number, z: number) => number; y: number; top: number; z0: number; z1: number }): Spec[] {
  const g = isObj(given) ? given : {}, side = g.side === 'left' || given === 'left' ? 1 : -1, w = Math.abs(o.z1 - o.z0), mid = (o.z0 + o.z1) / 2, two = Array.isArray(g.awning) ? g.awning : typeof g.awning === 'string' ? [g.awning, '#f4f1e8'] : ['#c8402f', '#f4f1e8'], p = (y: number, z: number, out: number): number[] => [side * (o.x(side, y, z) + out), y, z], around = [p(o.y, o.z0, 0.012), p(o.top, o.z0, 0.012), p(o.top, o.z1, 0.012), p(o.y, o.z1, 0.012)], low = o.x(side, o.y, mid);
  return [{ part: 'sheet', id: 'opening', corners: around, sag: 0, thick: 0.012, material: 'black matt' }, { part: 'tube', path: around, closed: true, thick: 0.04, section: 'square', material: 'chrome' }, { part: 'case', id: 'shelf', at: [side * (low + 0.13), o.y - 0.03, mid], turn: side > 0 ? 90 : -90, size: [w * 1.05, 0.035, 0.32], material: 'steel' }, { part: 'sheet', corners: [p(o.top + 0.05, o.z0 + 0.04, 0.01), p(o.top + 0.05, o.z1 - 0.04, 0.01), p(o.top - 0.16, o.z1 - 0.04, 0.62), p(o.top - 0.16, o.z0 + 0.04, 0.62)], sag: 0.02, stripes: two, count: 11, valance: 0.12 }];
}
/** What is pulled, one behind the other: a kind, a description, how many of them, or a list. */
export function pulled(given: unknown): Spec[] {
  if (!some(given) || given === true) return []; if (num(given)) return Array.from({ length: Math.max(1, Math.min(8, Math.round(given))) }, () => ({})); const one = (x: unknown): Spec[] => (typeof x === 'string' ? [{ kind: x }] : isObj(x) ? (() => { const n = num(x.count) ? Math.max(1, Math.min(8, Math.round(x.count))) : 1, { count: _c, ...rest } = x; void _c; return Array.from({ length: n }, () => ({ ...rest })); })() : []); return (Array.isArray(given) ? given : [given]).flatMap(one).slice(0, 10);
}
