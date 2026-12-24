// A thing whose form a program makes itself, in three.js: thing(id, { real, build(g, mat) { ... } }). Models know three.js by heart, and shape one object
// better in it than in any language of parts. What they are poor at is all that comes after, and that is done here as for every other thing: its true size,
// its foot on what it stands on, its names, the hand that holds it, what touches what. Materials are the kit's, by words, or their own.
import * as THREE from 'three';
import { brief, mended } from '../mend.ts';
import { Maker } from './maker.ts';
import type { Piece, V3 } from './mesh.ts';
import type { Stuff, StuffSpec } from './stuff.ts';

interface Laid { piece: Piece; material: THREE.Material; words?: StuffSpec; tint?: THREE.Color }
export interface Hand { /** About how large it is, in metres. */ size: number; make(go?: Map<string, V3>): Maker }
const WORDS = Symbol('said in words'), tidy = (n: string): string => n.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** A material by words, as every call of the kit takes it: 'worn brass', { material: 'oak', color: '#5a3a20' }. */
function byWords(said: unknown, o?: unknown): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({ color: '#8a8a8a', roughness: 0.6 }), more = o && typeof o === 'object' ? o as Record<string, unknown> : null; (m as unknown as Record<symbol, unknown>)[WORDS] = typeof said === 'string' ? (more ? { material: said, ...more } : said) : said && typeof said === 'object' ? said : 'matt grey'; return m;
}
/** The triangles of one mesh where they stand in the thing, those of one material after the other. */
function piecesOf(q: THREE.Mesh, M: THREE.Matrix4): { piece: Piece; material: THREE.Material }[] {
  let g = q.geometry; const P0 = g?.getAttribute('position'); if (!P0 || !P0.count) return []; if (!g.getAttribute('normal')) { g = g.clone(); g.computeVertexNormals(); }
  const N0 = g.getAttribute('normal'), U0 = g.getAttribute('uv'), n = P0.count, P: number[] = [], N: number[] = [], U: number[] = [], v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M), back = M.determinant() < 0; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P0, i).applyMatrix4(M); if (!Number.isFinite(v.x + v.y + v.z)) return []; P.push(v.x, v.y, v.z); v.fromBufferAttribute(N0, i).applyMatrix3(nm).normalize(); N.push(v.x || 0, v.y || 0, v.z || 0); U.push(U0 ? U0.getX(i) : 0, U0 ? U0.getY(i) : 0); }
  const I0 = g.index, all = I0 ? I0.count : n, at = (i: number): number => (I0 ? I0.getX(i) : i), list = Array.isArray(q.material) ? q.material : [q.material], runs = Array.isArray(q.material) && g.groups.length ? g.groups : [{ start: 0, count: all, materialIndex: 0 }], out: { piece: Piece; material: THREE.Material }[] = [];
  for (const r of runs) { const I: number[] = [], to = Math.min(all, r.start + r.count); for (let i = r.start; i + 2 < to; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; if (a !== b && b !== c && a !== c) I.push(a, back ? c : b, back ? b : c); } if (!I.length) continue;
    // Only the points that are used: two materials on one body do not carry each other's.
    const map = new Map<number, number>(), piece: Piece = { P: [], N: [], U: [], I: [] }; for (const i of I) { let k = map.get(i); if (k === undefined) { k = map.size; map.set(i, k); piece.P.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); piece.N.push(N[3 * i], N[3 * i + 1], N[3 * i + 2]); piece.U.push(U[2 * i], U[2 * i + 1]); } piece.I.push(k); }
    out.push({ piece, material: list[Math.min(list.length - 1, r.materialIndex ?? 0)] ?? new THREE.MeshStandardMaterial({ color: '#999999' }) }); }
  return out;
}
export function byHand(where: string, build: unknown, seed: number): Hand | null {
  if (typeof build !== 'function') return null; const root = new THREE.Group();
  try { const back = (build as (g: THREE.Group, mat: typeof byWords) => unknown)(root, byWords); if ((back as THREE.Object3D | null)?.isObject3D && back !== root && !(back as THREE.Object3D).parent) root.add(back as THREE.Object3D); } catch (e) { mended(`${where}: build stops at "${String((e as Error)?.message ?? e).slice(0, 140)}"; ${root.children.length ? 'what it had made until then is kept' : 'nothing of it was made'}`); }
  root.updateMatrixWorld(true); const bodies = new Map<string, Laid[]>(), left: string[] = [], one = new THREE.Matrix4(), M = new THREE.Matrix4(); let k = 0;
  root.traverse(o => {
    const q = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number; instanceColor?: unknown; getMatrixAt?: (i: number, m: THREE.Matrix4) => void; getColorAt?: (i: number, c: THREE.Color) => void }; if ((o as THREE.Light).isLight) { left.push('a light'); return; } if ((o as THREE.Line).isLine || (o as THREE.Points).isPoints) { left.push('lines without thickness (a thin tube is one that is seen)'); return; } if (!q.isMesh || !o.visible) return;
    let name = ''; for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (p.name) { name = tidy(p.name); break; } if (!name) name = `piece-${++k}`; const to = bodies.get(name) ?? bodies.set(name, []).get(name)!;
    const put = (W: THREE.Matrix4, tint?: THREE.Color): void => { for (const { piece, material } of piecesOf(q, W)) to.push({ piece, material, words: (material as unknown as Record<symbol, StuffSpec>)[WORDS], tint }); };
    if (q.isInstancedMesh && q.getMatrixAt) for (let i = 0; i < Math.min(q.count ?? 0, 4000); i++) { q.getMatrixAt(i, one); let tint: THREE.Color | undefined; if (q.instanceColor && q.getColorAt) q.getColorAt(i, (tint = new THREE.Color())); put(M.multiplyMatrices(q.matrixWorld, one).clone(), tint); } else put(q.matrixWorld);
  });
  for (const [id, l] of [...bodies]) if (!l.length) { bodies.delete(id); left.push(`"${id}", whose sizes are no numbers`); } if (left.length) mended(`${where}: ${[...new Set(left)].slice(0, 3).join(' and ')} left out`); if (!bodies.size) return null;
  const box = new THREE.Box3(), v = new THREE.Vector3(); for (const l of bodies.values()) for (const { piece } of l) for (let i = 0; i < piece.P.length; i += 3) box.expandByPoint(v.set(piece.P[i], piece.P[i + 1], piece.P[i + 2])); const s = box.getSize(new THREE.Vector3()), size = Math.max(s.x, s.y, s.z, 1e-4); if (size > 60) mended(`${where}: it is ${brief(size)} m large; sizes are metres`);
  return { size, make: go => {
    const m = new Maker(where, seed, size), made = new Map<THREE.Material, Stuff>(), stuffFor = (q: Laid): Stuff => {
      let had = made.get(q.material); if (had) return had; const o = q.material as THREE.MeshPhysicalMaterial, own = !q.words && (!!o.map || o.vertexColors || (o.emissive && o.emissive.getHex() > 0 && (o.emissiveIntensity ?? 1) > 0) || typeof (o as unknown as { uniforms?: unknown }).uniforms === 'object' || o.side !== THREE.FrontSide || o.flatShading);
      had = q.words ? m.stuff(q.words, 'matt') : own ? m.own(`own-${made.size + 1}`, q.material) : m.stuff(q.material as unknown as StuffSpec, 'matt'); made.set(q.material, had); return had;
    };
    for (const [id, l] of bodies) { const off = go?.get(id) ?? [0, 0, 0], T = new THREE.Matrix4().makeTranslation(...off), b = m.carrier(id, T, false, () => { for (const q of l) { const f = stuffFor(q); m.lay(q.piece, f, T, q.tint ? q.tint.clone().multiply(f.color) : undefined); } }); b.stuff = stuffFor(l[0]); if (!/^piece-\d+$/.test(id)) m.spot(id, b.box.getCenter(new THREE.Vector3()).applyMatrix4(T)); }
    return m;
  } };
}
