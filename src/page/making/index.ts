// Parts that are to be made, printed or milled: described in millimetres, cut from true solids, measured against what was asked for, and saved as they are measured. This is the one door
// to the folder, so that an export of a scene without any of it can leave it out.
import * as THREE from 'three';
import { cachedSync } from '../cache.ts';
import { carve, overlaps, screwed, type Arrays, type Carved, type Shape } from '../geo/manifold.ts';
import { mended } from '../mend.ts';
import { formsFor, Solid, type Forms, type V3 } from './forms.ts';
import { checked, Look, printing, sized, told, type Check, type Measured, type Printing } from './measure.ts';

export interface Fit { in?: string; on?: string; to?: string; at?: V3; play?: number; thread?: boolean; turn?: number }
export interface SolidSpec { /** Wide, high and deep, as it was asked for; null where nothing was. */ size?: (number | null)[]; build(s: Forms): Solid; check?: Check | Check[]; fits?: Fit | Fit[]; color?: string; material?: string; /** Where it lies on the table, right and nearer. */ at?: number[]; facing?: number; tolerance?: number; /** It is meant to be in so many pieces. */ pieces?: number }
export interface Part { id: string; /** In millimetres, as it was described. */ solid: Arrays; box: THREE.Box3; volume: number; color: string; material: string; checks: Measured[]; print: Printing; notes: string[] }
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

/** A part from its description: made, measured, and held against what was asked for. `others` are the parts made before it, which it may have to fit. */
export function solid(id: string, given: SolidSpec, others: Map<string, Part>): Part {
  const where = `solid "${id}"`, spec = given && typeof given === 'object' ? given : {} as SolidSpec, unknown = Object.keys(spec).filter(k => !['size', 'build', 'check', 'fits', 'color', 'colour', 'material', 'at', 'facing', 'tolerance', 'pieces'].includes(k)); if (unknown.length) mended(`${where}: it has no ${unknown.slice(0, 4).map(k => `"${k.slice(0, 24)}"`).join(', ')} (it has size, check, fits, color, material, at, facing, tolerance, pieces, build)`);
  if (typeof spec.build !== 'function') throw new Error(`${where}: it needs build(s) { return s.box(40, 5, 20)...; }`);
  const asked = [0, 1, 2].map(i => { const v = Array.isArray(spec.size) ? spec.size[i] : null; return num(v) && v > 0 ? v : null; }), about = asked.map(v => v ?? 100), big = 2 * (about[0] + about[1] + about[2]) + 200, tol = num(spec.tolerance) && spec.tolerance > 0 ? Math.min(2, spec.tolerance) : 0.1;
  const back = spec.build(formsFor(where, big)) as unknown, made = Array.isArray(back) ? back.flat(3).filter((q): q is Solid => q instanceof Solid).reduce((a: Solid | null, b) => (a ? a.add(b) : b), null) : back; if (!(made instanceof Solid)) throw new Error(`${where}: build(s) has to return the solid it made`);
  const arrays = kept(where, made), look = new Look(arrays), checks: Measured[] = [], notes: string[] = [];
  if (asked.some(v => v !== null)) checks.push(sized(id, look, asked, tol)); else notes.push(`${where}: no size was given (size: [wide, high, deep] in millimetres), so none could be checked`);
  const pieces = arrays.pieces, want = num(spec.pieces) ? Math.max(1, Math.round(spec.pieces)) : 1; checks.push({ text: `pieces(${id}: ${want === 1 ? 'one' : want})`, ok: pieces.length === want, detail: pieces.length === want ? `closed, ${want === 1 ? 'in one piece' : `in ${want} pieces`}` : `it is in ${pieces.length} pieces of ${pieces.slice(0, 4).map(v => `${Math.round(v)} mm3`).join(', ')}: what is to be one has to overlap by a little` });
  for (const c of list(spec.check).filter(c => c && typeof c === 'object')) checks.push(checked(id, look, c, tol));
  const part: Part = { id, solid: arrays, box: look.box.clone(), volume: arrays.volume, color: typeof spec.color === 'string' ? spec.color : typeof (spec as { colour?: unknown }).colour === 'string' ? (spec as unknown as { colour: string }).colour : '#5b7fa6', material: typeof spec.material === 'string' ? spec.material : 'matt plastic', checks, print: printing(look, arrays.volume), notes };
  for (const q of list(spec.fits).filter(q => q && typeof q === 'object')) checks.push(fitted(part, q, others)); const w = told(part.print); notes.push(`${id}: ${w.line}`, ...w.warn.map(t => `${id}: ${t}`)); if (checks.some(q => !q.ok)) notes.push(`${id} is made of, in mm: ${formsOf(where, made.shape).join(' | ')}`); return part;
}
/** Worked out once: the pages of a revision that are opened after the first find it in the cache. */
function kept(where: string, made: Solid): Carved {
  const { bytes } = cachedSync('making.solid', { shape: made.shape }, () => { const c = carve(where, made.shape), head = new Float64Array([c.volume, c.positions.length, c.index.length, c.pieces.length, ...c.pieces]), out = new Uint8Array(head.byteLength + c.positions.byteLength + c.index.byteLength); out.set(new Uint8Array(head.buffer), 0); out.set(new Uint8Array(c.positions.buffer, c.positions.byteOffset, c.positions.byteLength), head.byteLength); out.set(new Uint8Array(c.index.buffer, c.index.byteOffset, c.index.byteLength), head.byteLength + c.positions.byteLength); return out; });
  const b = bytes.slice().buffer as ArrayBuffer, [volume, np, ni, nk] = new Float64Array(b, 0, 4), o = 32 + 8 * nk; return { volume, pieces: [...new Float64Array(b, 32, nk)], positions: new Float32Array(b, o, np), index: new Uint32Array(b, o + 4 * np, ni) };
}
/** The forms it is put together from, with how far each reaches: which of them sticks out is told by its numbers. */
export function formsOf(where: string, shape: Shape, most = 14): string[] {
  const out: string[] = [], n = (x: number): string => String(+x.toFixed(2)), walk = (s: Shape, sign: string, wrap: (q: Shape) => Shape): void => { if (out.length >= most) return; switch (s.is) { case 'add': case 'keep': case 'hull': { const l = s.of; if (l.length > 6) { walk(l[0], sign, wrap); out[out.length - 1] += `, and ${l.length - 1} more like it or beside it`; return; } l.forEach((q, i) => walk(q, s.is === 'keep' && i ? 'kept inside' : sign, wrap)); return; } case 'cut': s.of.forEach((q, i) => walk(q, i ? (sign === '+' ? '-' : '+') : sign, wrap)); return; case 'move': case 'turn': case 'size': case 'mirror': walk(s.of, sign, q => wrap({ ...s, of: q })); return; default: { try { const P = carve(where, wrap(s)).positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } out.push(`${sign} ${s.is === 'turned' ? 'round form' : s.is === 'screw' ? 'thread' : s.is === 'drill' ? 'hole' : s.is === 'prism' ? 'outline' : s.is}: ${[0, 1, 2].filter(k => s.is !== 'drill' || k !== s.axis).map(k => `${'xyz'[k]} ${n(lo[k])} to ${n(hi[k])}`).join(', ')}`); } catch { /* it is told of elsewhere */ } } } };
  walk(shape, '+', q => q); return out;
}
/** One part tried in its place in or on another: it is not in the other's material, it has the play it was given, and with much more than that it is held. */
function fitted(part: Part, f: Fit, others: Map<string, Part>): Measured {
  const to = String(f.in ?? f.on ?? f.to ?? ''), other = others.get(to), at: V3 = Array.isArray(f.at) ? [0, 1, 2].map(i => (num(f.at![i]) ? f.at![i] : 0)) as V3 : [0, 0, 0], play = num(f.play) && f.play >= 0 ? f.play : 0.2, text = `fits(${part.id} in ${to}, ${play} mm of play)`, where = `solid "${part.id}" fits`; if (!other) return { text, ok: false, detail: `there is no solid "${to}" made before it (there are ${[...others.keys()].join(', ') || 'none'})` };
  const by = (x: number, y: number, z: number): V3 => [at[0] + x, at[1] + y, at[2] + z], turn = num(f.turn) ? f.turn : 0, little = Math.max(0.5, 2e-5 * part.volume);
  if (f.thread) {
    // One on the other, in slices across both: with the same pitch there is a turn at which they pass each other at every height, and at the others they catch.
    const low = Math.max(other.box.min.y, part.box.min.y + at[1]), high = Math.min(other.box.max.y, part.box.max.y + at[1]); if (high - low < 1) return { text, ok: false, detail: `at [${at.join(', ')}] the two do not reach each other` }; const all = screwed(where, other.solid, part.solid, at[1], [0.31, 0.47, 0.58, 0.73].map(k => low + (high - low) * k), Array.from({ length: 72 }, (_, i) => i * 5)), least = Math.min(...all), most = Math.max(...all);
    return least > 0.03 * most + 0.3 ? { text, ok: false, detail: `however it is turned, at [${at.join(', ')}] at least ${least.toFixed(1)} mm2 of a slice of it are in the other's material: the two threads need the same width and pitch, and the inner one its play` } : most < 2 ? { text, ok: false, detail: 'the threads do not reach into each other there: it would slip off' } : { text, ok: true, detail: 'it screws on: turned the right way nothing of it is in the other, turned otherwise it is held' };
  }
  const [there] = overlaps(where, other.solid, part.solid, [{ by: at, turn }]); if (there > little) return { text, ok: false, detail: `at [${at.join(', ')}] ${there.toFixed(1)} mm3 of it are in the other's material: it does not go in` };
  // A hair above where it rests, so that faces that lie on each other do not count.
  const side = (d: number): number[] => overlaps(where, other.solid, part.solid, [[d, 0], [-d, 0], [0, d], [0, -d]].map(([x, z]) => ({ by: by(x, 0.02, z), turn }))), loose = side(play * 0.9), held = side(2.5 * play + 0.4); if (play > 0 && loose.some(v => v > little)) return { text, ok: false, detail: `it goes in, and has less than ${play} mm of play beside it` };
  return held.some(v => v <= little) ? { text, ok: false, detail: `it goes in and is loose there: it can be moved sideways by more than ${n1(2.5 * play + 0.4)} mm` } : { text, ok: true, detail: `it goes in, with ${play} mm of play all round, and is held` };
}
const n1 = (x: number): string => x.toFixed(1);
/** The part as it is shown: in metres, standing on 0, flat where it is flat and round where it is round. */
export function shown(part: Part): THREE.BufferGeometry {
  const { positions: P, index: I } = part.solid, y0 = part.box.min.y, n = I.length, pos = new Float32Array(3 * n), nor = new Float32Array(3 * n), face: THREE.Vector3[] = [], at = new Map<number, number[]>(); for (let t = 0; t < n; t += 3) { const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromArray(P, I[t + k] * 3)); face.push(b.sub(a).cross(c.sub(a))); for (let k = 0; k < 3; k++) { const v = I[t + k], l = at.get(v); if (l) l.push(t / 3); else at.set(v, [t / 3]); } }
  const unit = face.map(f => f.clone().normalize()), s = new THREE.Vector3(); for (let t = 0; t < n; t++) { const v = I[t], f = Math.floor(t / 3); pos[3 * t] = P[3 * v] / 1000; pos[3 * t + 1] = (P[3 * v + 1] - y0) / 1000; pos[3 * t + 2] = P[3 * v + 2] / 1000; s.set(0, 0, 0); for (const q of at.get(v)!) if (unit[q].dot(unit[f]) > 0.86) s.add(face[q]); if (s.lengthSq() < 1e-20) s.copy(unit[f]); s.normalize().toArray(nor, 3 * t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
