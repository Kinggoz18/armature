// A thing whose form a program makes itself, in three.js: thing(id, { real, build(g, mat) { ... } }). Models know three.js by heart, and shape one object
// better in it than in any language of parts. What they are poor at is all that comes after, and that is done here as for every other thing: its true size,
// its foot on what it stands on, its names, the hand that holds it, what touches what. Materials are the kit's, by words, or their own.
import * as THREE from 'three';
import { brief, mended, quiet } from '../mend.ts';
import { outwards } from './inwards.ts';
import { tumbleIn } from './tumbles.ts';
import { Maker, type Body } from './maker.ts';
import { seated } from './seated.ts';
import type { Piece, V3 } from './mesh.ts';
import type { Stuff, StuffSpec } from './stuff.ts';

interface Laid { piece: Piece; material: THREE.Material; words?: StuffSpec; tint?: THREE.Color }
export interface Hand { /** About how large it is, in metres. */ size: number; /** `move`: what on it goes by itself, by the names in the build. */ make(go?: Map<string, V3>, move?: unknown): Maker }
const WORDS = Symbol('said in words'), tidy = (n: string): string => n.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** A material by words, as every call of the kit takes it: 'worn brass', { material: 'oak', color: '#5a3a20' }. */
function byWords(said: unknown, o?: unknown): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({ color: '#8a8a8a', roughness: 0.6 }), more = o && typeof o === 'object' ? o as Record<string, unknown> : null; (m as unknown as Record<symbol, unknown>)[WORDS] = typeof said === 'string' ? (more ? { material: said, ...more } : said) : said && typeof said === 'object' ? said : 'matt grey'; return m;
}
/** Forms that have no inside of their own. */
const OPEN = /^(?:Lathe|Plane|Shape|Circle|Ring|Tube|Parametric|Buffer)Geometry$/;
type Points = unknown[] | undefined;
const pairs = (l: Points): boolean => Array.isArray(l) && l.length > 1 && l.every(p => Array.isArray(p) && p.length > 1 && p.every(v => typeof v === 'number')), v2 = (p: unknown): THREE.Vector2 => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : p as THREE.Vector2), v3 = (p: unknown): THREE.Vector3 => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2] ?? 0) : p as THREE.Vector3);
/** Points written as [x, y] and [x, y, z], where three.js wants vectors and makes nothing that has a size: taken as they were meant. */
function asMeant(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const p = (g as unknown as { parameters?: Record<string, unknown> }).parameters; if (!p) return null; const has = (c: unknown): { points?: unknown[] } | null => (c && typeof c === 'object' ? c as { points?: unknown[] } : null);
  if (g.type === 'LatheGeometry' && pairs(p.points as Points)) return new THREE.LatheGeometry((p.points as unknown[]).map(v2), p.segments as number, p.phiStart as number, p.phiLength as number);
  if (g.type === 'TubeGeometry') { const c = has(p.path); if (c && pairs(c.points)) { c.points = c.points!.map(v3); (p.path as THREE.Curve<THREE.Vector3>).updateArcLengths?.(); return new THREE.TubeGeometry(p.path as THREE.Curve<THREE.Vector3>, p.tubularSegments as number, p.radius as number, p.radialSegments as number, p.closed as boolean); } }
  if (g.type === 'ExtrudeGeometry' || g.type === 'ShapeGeometry') { let found = false; const shapes = [p.shapes].flat() as (THREE.Shape | undefined)[]; for (const s of shapes) for (const path of [s, ...(s?.holes ?? [])]) for (const c of (path?.curves ?? []) as unknown as Record<string, unknown>[]) for (const k of ['v0', 'v1', 'v2', 'v3']) if (Array.isArray(c[k])) { c[k] = v2(c[k]); found = true; } if (found) return g.type === 'ExtrudeGeometry' ? new THREE.ExtrudeGeometry(shapes as THREE.Shape[], p.options as THREE.ExtrudeGeometryOptions) : new THREE.ShapeGeometry(shapes as THREE.Shape[], p.curveSegments as number); }
  return null;
}
/** The triangles of one mesh where they stand in the thing, those of one material after the other. */
function piecesOf(q: THREE.Mesh, M: THREE.Matrix4): { piece: Piece; material: THREE.Material }[] {
  let g = q.geometry; { const p = g?.getAttribute('position'); if (p?.count && !Number.isFinite(p.getX(0) + p.getY(0) + p.getX(p.count >> 1))) g = asMeant(g) ?? g; } const P0 = g?.getAttribute('position'); if (!P0 || !P0.count) return []; if (!g.getAttribute('normal')) { g = g.clone(); g.computeVertexNormals(); }
  const N0 = g.getAttribute('normal'), U0 = g.getAttribute('uv'), C0 = g.getAttribute('color'), n = P0.count, P: number[] = [], N: number[] = [], U: number[] = [], v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), back = M.determinant() < 0; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P0, i).applyMatrix4(M); if (!Number.isFinite(v.x + v.y + v.z)) return []; P.push(v.x, v.y, v.z); v.fromBufferAttribute(N0, i).applyMatrix3(nm).normalize(); N.push(v.x || 0, v.y || 0, v.z || 0); U.push(U0 ? U0.getX(i) : 0, U0 ? U0.getY(i) : 0); }
  const I0 = g.index, all = I0 ? I0.count : n, at = (i: number): number => (I0 ? I0.getX(i) : i), list = Array.isArray(q.material) ? q.material : [q.material], /* colours painted on the form itself count where its material says so */ painted = !!C0 && C0.count >= n && list.some(m => (m as THREE.MeshStandardMaterial | undefined)?.vertexColors), runs = Array.isArray(q.material) && g.groups.length ? g.groups : [{ start: 0, count: all, materialIndex: 0 }], out: { piece: Piece; material: THREE.Material }[] = [];
  for (const r of runs) { const I: number[] = [], to = Math.min(all, r.start + r.count); for (let i = r.start; i + 2 < to; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; if (a !== b && b !== c && a !== c) I.push(a, back ? c : b, back ? b : c); } if (!I.length) continue;
    // Only the points that are used: two materials on one body do not carry each other's.
    const map = new Map<number, number>(), piece: Piece = { P: [], N: [], U: [], I: [], ...(painted ? { C: [] } : {}) }; for (const i of I) { let k = map.get(i); if (k === undefined) { k = map.size; map.set(i, k); piece.P.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); piece.N.push(N[3 * i], N[3 * i + 1], N[3 * i + 2]); piece.U.push(U[2 * i], U[2 * i + 1]); if (painted) piece.C!.push(C0.getX(i), C0.getY(i), C0.getZ(i)); } piece.I.push(k); }
    // A cup turned from one line, a sheet, a pipe that is open: seen from its other side as well.
    if (OPEN.test(g.type) || (g as unknown as { parameters?: { openEnded?: boolean } }).parameters?.openEnded) { const c = piece.P.length / 3, m0 = piece.I.length; for (let i = 0; i < c; i++) { piece.P.push(piece.P[3 * i], piece.P[3 * i + 1], piece.P[3 * i + 2]); piece.N.push(-piece.N[3 * i], -piece.N[3 * i + 1], -piece.N[3 * i + 2]); piece.U.push(piece.U[2 * i], piece.U[2 * i + 1]); if (piece.C) piece.C.push(piece.C[3 * i], piece.C[3 * i + 1], piece.C[3 * i + 2]); } for (let i = 0; i < m0; i += 3) piece.I.push(piece.I[i] + c, piece.I[i + 2] + c, piece.I[i + 1] + c); }
    out.push({ piece, material: list[Math.min(list.length - 1, r.materialIndex ?? 0)] ?? new THREE.MeshStandardMaterial({ color: '#999999' }) }); }
  return out;
}
/** A mesh goes by its own name or by that of the nearest group round it that has one. */
const nameOf = (o: THREE.Object3D, root: THREE.Object3D): string => { for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.name) return tidy(p.name); return ''; };
type Build = (g: THREE.Group, mat: typeof byWords) => unknown;
const run = (build: Build, root: THREE.Group): void => { const back = build(root, byWords); if ((back as THREE.Object3D | null)?.isObject3D && back !== root && !(back as THREE.Object3D).parent) root.add(back as THREE.Object3D); };
/** What the parts of a build are called, asked before it is made: nothing is told here, it is told when it is made. */
export function partNames(build: unknown): string[] {
  if (typeof build !== 'function') return []; return quiet(() => { const root = new THREE.Group(), out = new Set<string>(); try { run(build as Build, root); } catch { /* said when it is made */ } root.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) { const n = nameOf(o, root); if (n) out.add(n); } }); return [...out]; });
}
interface Joint { group: string; pivot: V3; axis: V3 }
const LID = /\b(?:lid|hatch|flap|cover)\b/, HAND = /\b(?:hour|minute|second)\b/, bare = (n: string): string => n.replace(/-?\d+$/, ''), words = (n: string): string => n.replace(/-/g, ' ');
/** Which bodies are kept apart to go by themselves, and about where each turns: a swing hangs from its top, a lid turns on its back edge, a door on a side edge, a wheel about its middle. */
function joints(boxes: Map<string, THREE.Box3>, move: unknown): Map<string, Joint> {
  const out = new Map<string, Joint>(); if (!move || typeof move !== 'object' || tumbleIn(move) || (move as { movement?: unknown }).movement) return out; const ids = [...boxes.keys()].filter(n => !/^piece-\d+$/.test(n)), all = new THREE.Box3(); for (const b of boxes.values()) all.union(b);
  const find = (key: string): string[] => { const k = tidy(key); if (boxes.has(k)) return [k]; const l = ids.filter(n => bare(n) === k); if (l.length) return l; const one = ids.find(n => n.includes(k) || k.includes(n)); return one ? [one] : []; };
  for (const [key, a] of Object.entries(move as Record<string, unknown>)) {
    const hands = /^hands?$/i.test(key), found = hands ? ids.filter(n => HAND.test(words(n))) : find(key); if (!found.length) continue; const v = (a && typeof a === 'object' ? a : {}) as { swing?: unknown; open?: unknown; with?: unknown }, along = [v.with].flat().filter((w): w is string => typeof w === 'string').flatMap(find);
    // Blades that meet at a hub turn together; wheels that stand apart turn each about its own middle.
    const joined = !hands && found.length > 1 && found.every((n, i) => !i || found.slice(0, i).some(m => boxes.get(m)!.intersectsBox(boxes.get(n)!)));
    for (const set of joined ? [found] : found.map(n => [n])) {
      const members = [...set, ...along].filter(n => !out.has(n)); if (!members.length) continue; const box = new THREE.Box3(); for (const n of members) box.union(boxes.get(n)!); const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), mid = all.getCenter(new THREE.Vector3()), name = words(set[0]);
      let pivot: V3 = [c.x, c.y, c.z], axis: V3 = [0, 0, 1];
      if (v.swing !== undefined) pivot = [c.x, box.max.y, c.z];
      else if (v.open !== undefined && LID.test(name)) { pivot = [c.x, box.min.y, box.min.z]; axis = [-1, 0, 0]; }
      else if (v.open !== undefined && /\bdoor\b/.test(name)) { const wide = s.x >= s.z; pivot = wide ? [box.min.x, c.y, c.z] : [c.x, c.y, box.min.z]; axis = [0, wide ? (c.z >= mid.z ? -1 : 1) : c.x >= mid.x ? 1 : -1, 0]; }
      else if (v.open === undefined) { const d = s.toArray(), i = d.indexOf(Math.min(...d)), [p, q] = d.filter((_, k) => k !== i); if (d[i] < 0.6 * Math.min(p, q) && Math.min(p, q) > 0.8 * Math.max(p, q)) axis = [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0]; }
      // The hands of a clock turn where they all cross, not each about its own middle.
      if (HAND.test(name)) { const cross = found.reduce((b, n) => b.intersect(boxes.get(n)!), boxes.get(found[0])!.clone()); if (found.length > 1 && !cross.isEmpty()) pivot = cross.getCenter(new THREE.Vector3()).toArray() as V3; }
      const group = joined ? tidy(key) : set[0]; for (const n of members) out.set(n, { group, pivot, axis });
    }
  }
  return out;
}
export function byHand(where: string, build: unknown, seed: number): Hand | null {
  if (typeof build !== 'function') return null; const root = new THREE.Group();
  try { run(build as Build, root); } catch (e) { mended(`${where}: build stops at "${String((e as Error)?.message ?? e).slice(0, 140)}"; ${root.children.length ? 'what it had made until then is kept' : 'nothing of it was made'}`); }
  const said = (m: THREE.Material): string => { const w = (m as unknown as Record<symbol, unknown>)[WORDS] as { material?: unknown; color?: unknown } | string | undefined; return typeof w === 'string' ? w : [w?.material, w?.color].filter(x => x !== undefined).join(' '); };
  outwards(root, where, said); seated(root, where, said);
  root.updateMatrixWorld(true); const bodies = new Map<string, Laid[]>(), left: string[] = [], one = new THREE.Matrix4(), M = new THREE.Matrix4(); let k = 0;
  root.traverse(o => {
    const q = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number; instanceColor?: unknown; getMatrixAt?: (i: number, m: THREE.Matrix4) => void; getColorAt?: (i: number, c: THREE.Color) => void }; if ((o as THREE.Light).isLight) { left.push('a light'); return; } if ((o as THREE.Line).isLine || (o as THREE.Points).isPoints) { left.push('lines without thickness (a thin tube is one that is seen)'); return; } if (!q.isMesh || !o.visible) return;
    const name = nameOf(o, root) || `piece-${++k}`, to = bodies.get(name) ?? bodies.set(name, []).get(name)!;
    const put = (W: THREE.Matrix4, tint?: THREE.Color): void => { for (const { piece, material } of piecesOf(q, W)) to.push({ piece, material, words: (material as unknown as Record<symbol, StuffSpec>)[WORDS], tint }); };
    if (q.isInstancedMesh && q.getMatrixAt) for (let i = 0; i < Math.min(q.count ?? 0, 4000); i++) { q.getMatrixAt(i, one); let tint: THREE.Color | undefined; if (q.instanceColor && q.getColorAt) q.getColorAt(i, (tint = new THREE.Color())); put(M.multiplyMatrices(q.matrixWorld, one).clone(), tint); } else put(q.matrixWorld);
  });
  for (const [id, l] of [...bodies]) if (!l.length) { bodies.delete(id); left.push(`"${id}", whose sizes are no numbers`); } if (left.length) mended(`${where}: ${[...new Set(left)].slice(0, 3).join(' and ')} left out`); if (!bodies.size) return null;
  const box = new THREE.Box3(), v = new THREE.Vector3(); for (const l of bodies.values()) for (const { piece } of l) for (let i = 0; i < piece.P.length; i += 3) box.expandByPoint(v.set(piece.P[i], piece.P[i + 1], piece.P[i + 2])); const s = box.getSize(new THREE.Vector3()), size = Math.max(s.x, s.y, s.z, 1e-4); if (size > 60) mended(`${where}: it is ${brief(size)} m large; sizes are metres`);
  return { size, make: (go, move) => {
    const m = new Maker(where, seed, size), made = new Map<THREE.Material, Stuff>(), stuffFor = (q: Laid): Stuff => {
      let had = made.get(q.material); if (had) return had; const o = q.material as THREE.MeshPhysicalMaterial, own = !q.words && (!!o.map || o.vertexColors || (o.emissive && o.emissive.getHex() > 0 && (o.emissiveIntensity ?? 1) > 0) || typeof (o as unknown as { uniforms?: unknown }).uniforms === 'object' || o.flatShading);
      had = q.words ? m.stuff(q.words, 'matt') : own ? m.own(`own-${made.size + 1}`, q.material) : m.stuff(q.material as unknown as StuffSpec, 'matt'); made.set(q.material, had); return had;
    };
    const boxes = new Map([...bodies].map(([id, l]) => { const b = new THREE.Box3(), off = go?.get(id) ?? [0, 0, 0]; for (const { piece } of l) for (let i = 0; i < piece.P.length; i += 3) b.expandByPoint(v.set(piece.P[i] + off[0], piece.P[i + 1] + off[1], piece.P[i + 2] + off[2])); return [id, b] as const; })), turning = joints(boxes, move), begun = new Set<string>();
    for (const [id, l] of bodies) { const off = go?.get(id) ?? [0, 0, 0], T = new THREE.Matrix4().makeTranslation(...off), b = ((): Body => { let c!: Body; const lay = (): void => { m.part(id, {}, () => { c = m.carrier(id, T, false, () => { for (const q of l) { const f = stuffFor(q); m.lay(q.piece, f, T, q.tint ? q.tint.clone().multiply(f.color) : undefined); } }); }); }, j = turning.get(id); if (!j) lay(); else if (begun.has(j.group)) m.goesWith(j.group, lay); else { begun.add(j.group); m.apart(j.group, j.pivot, lay, undefined, j.axis); } return c; })(); b.stuff = stuffFor(l[0]); if (!/^piece-\d+$/.test(id)) m.spot(id, b.box.getCenter(new THREE.Vector3()).applyMatrix4(T)); }
    return m;
  } };
}
