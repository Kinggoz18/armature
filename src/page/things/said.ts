// What is said of a part in other words than the kit's own: a radius for a width, "made" for what it is of, a cylinder for something turned, a handle a
// metre long for a pole. Each is put under the name it has here, without a word about it, since nothing is lost by it.
import * as THREE from 'three';
import type { Maker } from './maker.ts';
import type { Spec } from './job.ts';
import type { StuffSpec } from './stuff.ts';

const plain = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), few = (x: unknown): number[] => (plain(x) ? [x] : Array.isArray(x) ? x.filter(plain) : []);
const METALS = /brass|steel|copper|bronze|nickel|chrome|silver|gold|alumin|\btin\b|iron|zinc|pewter/, ROUND = ['vessel', 'turned', 'ball'];
/** Styles by the other names they have. */
const STYLE_AS: Record<string, Record<string, string>> = {
  knob: { round: 'plain', smooth: 'plain', flat: 'plain', cylinder: 'plain', sphere: 'ball', spherical: 'ball', mushroom: 'pull', drawer: 'pull', ribbed: 'fluted', ridged: 'fluted', grooved: 'fluted', grip: 'knurled' },
  grille: { slots: 'slats', slot: 'slats', slotted: 'slats', slits: 'slats', slit: 'slats', horizontal: 'slats', lines: 'slats', vents: 'louvres', vent: 'louvres', vented: 'louvres', vertical: 'bars', perforated: 'holes', dots: 'holes', round: 'holes', wire: 'mesh', lattice: 'mesh', grid: 'mesh', woven: 'cloth', fabric: 'cloth' },
  button: { bar: 'square', rect: 'square', rectangle: 'square', rectangular: 'square', long: 'square', spacebar: 'square', circular: 'round', flat: 'round' },
  handle: { arch: 'bail', arched: 'bail', swing: 'bail', bucket: 'bail', wire: 'bail', rope: 'strap', leather: 'strap', curved: 'ear', c: 'ear', d: 'bar', straight: 'stick', long: 'stick', pole: 'stick', grip: 'bar' },
  lid: { domed: 'dome', round: 'dome', plain: 'flat', stopper: 'stopper', screwed: 'screw' }, dial: { round: 'gauge', analog: 'gauge', analogue: 'gauge', rotary: 'finger', watch: 'clock' }, foot: { round: 'pad', turned: 'bun', square: 'pad', block: 'pad' },
};
export const styled = (kind: string, p: Spec): void => { const as = typeof p.style === 'string' ? STYLE_AS[kind]?.[p.style.toLowerCase().trim()] : undefined; if (as) p.style = as; };

/** Too dark for dark words on it. */
const dark = (c: unknown): boolean => { try { const q = new THREE.Color(c as string); return q.r * 0.3 + q.g * 0.59 + q.b * 0.11 < 0.2; } catch { return false; } };
/** The part as it is called here, and what was said of it under our names. */
export function inOurWords(m: Maker, p: Spec, said0: string): string {
  let said = said0; const move = (a: string, b: string): void => { if (p[a] === undefined) return; if (p[b] === undefined) p[b] = p[a]; delete p[a]; }, drop = (...l: string[]): void => { for (const k of l) delete p[k]; }, tone = (): string | undefined => { try { return `#${m.stuff(p.material as StuffSpec, 'paint').color.getHexString()}`; } catch { return undefined; } };
  if (typeof p.name === 'string' && p.text === undefined) move('name', 'id'); move('made', 'material'); move('colour', 'color'); const pipe = ['tube', 'cast', 'pipe', 'rod'].includes(said), round = ROUND.includes(said);
  for (const k of ['radius', 'r']) if (plain(p[k])) { const w = 2 * Math.abs(p[k] as number); if (pipe) p.thick ??= w; else if (p.width === undefined && p.size === undefined && p.diameter === undefined) p.width = w; delete p[k]; }
  if (plain(p.w)) move('w', 'width'); if (plain(p.h)) move('h', 'height'); if (plain(p.d)) move('d', round ? 'width' : 'depth');
  // A handle that stands by itself and is so many metres long is the pole of a broom and not something to lift a lid by.
  const L = plain(p.length) ? p.length : plain(p.len) ? p.len as number : undefined, alone = p.on === undefined || p.on === null; if (['handle', 'pole', 'shaft'].includes(said) && alone && p.path === undefined && (L ?? (plain(p.long) ? p.long : 0)) > 0.12) { const l = L ?? p.long as number; p.path = [[0, 0, 0], [0, l, 0]]; p.thick ??= few(p.width)[0] ?? few(p.size)[0] ?? Math.min(0.034, l * 0.05); drop('width', 'height', 'length', 'len', 'long', 'shape', 'size', 'style'); return 'tube'; }
  if (L !== undefined) { if (pipe && p.path === undefined && ['tube', 'cast'].includes(said)) { p.path = [[0, 0, 0], [0, L, 0]]; drop('length', 'len'); } else if (round) { p.height ??= L; drop('length', 'len'); } else if (said === 'case') { p.depth ??= L; drop('length', 'len'); } else if (!pipe) { p.long ??= L; drop('length', 'len'); } }
  if (['strap', 'ribbon', 'band'].includes(said) && plain(p.long)) { const s = few(p.size); if (s.length < 2) { p.size = [s[0] ?? few(p.width ?? p.wide)[0] ?? 0.03, p.long]; drop('long'); } }
  // Shapes by the words of other kits.
  const shape = typeof p.shape === 'string' ? p.shape.toLowerCase().trim() : ''; if (said === 'case' || said === 'box') {
    if (/^(rect|rectangle|rectangular|flat|cube|cuboid|block|square|plate|panel|board|slab|plain|solid)$/.test(shape)) drop('shape'); else if (/^(cylinder|cylindrical|disc|disk|drum|tube|pipe)$/.test(shape)) { const s = few(p.size); if (s.length > 2) { p.width = Math.max(s[0], s[2]); p.height = s[1]; drop('size'); } drop('shape', 'depth', 'edge', 'corner'); said = 'turned'; } else if (/^(sphere|spherical|globe)$/.test(shape)) { p.width ??= few(p.size)[0]; drop('shape', 'size', 'height', 'depth', 'edge', 'corner'); said = 'ball'; }
    if (said === 'case' || said === 'box') drop('solid', 'hollow');
  } else if (round && /^(cylinder|cylindrical|round|drum|tube|disc|disk)$/.test(shape)) drop('shape'); else if (round && /^(cone|conical|tapered|taper)$/.test(shape)) { p.profile ??= /^tap/.test(shape) ? [[1, 0], [0.7, 1]] : [[1, 0], [0.04, 1]]; drop('shape'); } if (said === 'vessel' && p.hollow !== undefined) drop('hollow');
  // What lettering, ornament and stitches are of is their colour; a label of metal is a plate, and what is written on it stays.
  // Whatever has words on it and is no dial, sign or screen of its own is printed: a badge, an ornament or a disc with PARIS on it is a sticker, in the colour that was said.
  if (typeof p.text === 'string' && p.text.trim() && (/(^|-)(sticker|decal|stamp|badge|poster|patch|ticket)(-|\d|$)/.test(`${String(p.id ?? '')} ${said}`.toLowerCase().replace(/ /g, '-')) ? !['text', 'dial', 'screen', 'keys'].includes(said) : ['ornament', 'disc', 'pad', 'grille', 'button', 'stitch', 'ring'].includes(said))) { if (!(said === 'plate' && METALS.test(String(p.material ?? '')) && p.color === undefined)) { said = 'sticker'; drop('style', 'screws', 'tall', 'corner', 'depth', 'thick'); if (few(p.size).length > 2) p.size = few(p.size).slice(0, 2); if (p.color === undefined && p.material !== undefined && !/paper|vinyl|cloth|felt|canvas|enamel|leather|plastic|card/.test(String(p.material))) { p.color = tone(); drop('material'); } } }
  if (said === 'label') { if (p.paper !== undefined || p.material !== undefined) move('color', 'ink'); else move('color', 'paper'); if (p.paper !== undefined && p.ink === undefined && dark(p.paper)) p.ink = '#f4ecd8'; if (METALS.test(String(p.material ?? ''))) said = 'plate'; else if (p.material !== undefined) { p.paper ??= tone(); drop('material'); } } else if ((said === 'ornament' || said === 'stitch') && p.material !== undefined) { p.color ??= tone(); drop('material'); } else if (said === 'window') move('material', 'frame');
  if (said === 'drawer' && plain(p.count)) move('count', 'rows'); if (said === 'wheel' && typeof p.rim === 'string') move('rim', 'material'); if (said === 'ring' && plain(p.count) && p.count > 1 && p.copies === undefined) { p.copies = p.count; p.by ??= [0, 2.4 * (few(p.size ?? p.width)[0] ?? 0.01), 0]; drop('count'); }
  return said;
}
/** Whoever leaves out the name of a part calls it by its word later on: "boiler" is the vessel that was said to be a boiler. The names go by the words; one that was
 * counted by what it is made as, "case-2", and the name of the thing itself for its body, find what they mean. */
export function byName<I extends { p: Spec; kind: string; id: string }>(all: I[], hostOf: (p: Spec) => { host: string; face: string }, own: string): I[] {
  const ids = new Set(all.map(x => x.id)), count = new Map<string, number>(), old = new Map<string, string>(); for (const x of all) { const n = (count.get(x.kind) ?? 0) + 1; count.set(x.kind, n); const k = n > 1 ? `${x.kind}-${n}` : x.kind; if (!ids.has(k) && !old.has(k)) old.set(k, x.id); }
  for (const x of all) { if (typeof x.p.on !== 'string') continue; const { host, face } = hostOf(x.p); if (!host || ids.has(host)) continue; const to = old.get(host) ?? (host === own && all[0] !== x ? all[0].id : undefined); if (to && to !== x.id) x.p.on = /\d/.test(x.p.on.replace(/[a-z][\w-]*/gi, '')) || !face || x.p.face !== undefined ? x.p.on.replace(new RegExp(host.replace(/-/g, '[-\\s_]'), 'i'), to) : `${to} ${face}`; } return all;
}
