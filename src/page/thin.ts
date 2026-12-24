// What is made finer than a picture can show is drawn coarser. A car parked at the end of a street has the same two hundred thousand triangles as one that fills the
// picture, a street of them draws three million, and nobody sees one of them: at fifteen metres a pixel is six millimetres wide. Every still mesh of what was described
// goes down to as few triangles as keep its surface within half a pixel of where it was, from where the photograph is taken. The vertices that stay keep their normals,
// colours and textures. An export does the same again from the list of what was done.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { COUNTRY, GROWN, HORIZON, LAID, SCATTER, SOFT, STREWN, WATER, wholeOf } from './marks.ts';
import { at } from './replay.ts';
import { provenance, stamp } from './geo/check.ts';

export interface Thinned { path: number[]; /** How far the surface may lie from where it was, in the mesh's own units. */ error: number }
const LEAST = 1500, HIGH = 1200, PIXELS = 0.5;

/** The mesh with one corner for each place, normal, colour and texture place, so that its faces hang together. */
function joined(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index) return g; const list = Object.values(g.attributes) as THREE.BufferAttribute[], n = list[0].count, seen = new Map<string, number>(), index = new Uint32Array(n), keep: number[] = [];
  for (let i = 0; i < n; i++) { let k = ''; for (const a of list) for (let c = 0; c < a.itemSize; c++) k += `${Math.fround(a.getComponent(i, c))},`; let to = seen.get(k); if (to === undefined) { to = keep.length; seen.set(k, to); keep.push(i); } index[i] = to; }
  return take(g, index, keep);
}
/** A geometry of some of another's corners. */
function take(g: THREE.BufferGeometry, index: Uint32Array, keep: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const T = a.array.constructor as new (n: number) => Float32Array, b = new THREE.BufferAttribute(new T(keep.length * a.itemSize), a.itemSize, a.normalized); keep.forEach((from, to) => { for (let c = 0; c < a.itemSize; c++) b.setComponent(to, c, a.getComponent(from, c)); }); out.setAttribute(name, b); }
  out.setIndex(new THREE.BufferAttribute(index, 1)); out.userData = { ...g.userData }; return out;
}
export function coarser(g0: THREE.BufferGeometry, error: number): THREE.BufferGeometry | null {
  const g = joined(g0), P = g.getAttribute('position'), n = P.count, pos = new Float32Array(3 * n), N = g.getAttribute('normal'), rest = Object.entries(g.attributes).filter(([k]) => !['position', 'normal', 'uv', 'uv1', 'tangent'].includes(k)).map(([, a]) => a as THREE.BufferAttribute), /* its colour, and with it how worn it is, how it lies */ wide = (N ? 3 : 0) + rest.reduce((k, a) => k + a.itemSize, 0), more = new Float32Array(Math.max(1, wide) * n), index = Uint32Array.from(g.index!.array);
  for (let i = 0; i < n; i++) { pos[3 * i] = P.getX(i); pos[3 * i + 1] = P.getY(i); pos[3 * i + 2] = P.getZ(i); let k = wide * i; if (N) { more[k++] = N.getX(i); more[k++] = N.getY(i); more[k++] = N.getZ(i); } for (const a of rest) for (let c = 0; c < a.itemSize; c++) more[k++] = a.getComponent(i, c); }
  // A corner's normal and colour count as much as where it is: three degrees for a normal, a tenth for a colour, at the most that its place may be off. A curve goes on
  // losing corners with that, for between two of them its normal is nearly halfway; a flat face keeps its edge, and does not come through the band that is painted on it.
  const rel = error / Math.max(1e-9, MeshoptSimplifier.getScale(pos, 3)), weights = [...(N ? Array<number>(3).fill(rel / 0.05) : []), ...rest.flatMap(a => Array<number>(a.itemSize).fill(rel / 0.1))];
  const [few] = wide ? MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, more, wide, weights, null, 0, rel, ['Prune']) : MeshoptSimplifier.simplify(index, pos, 3, 0, error, ['ErrorAbsolute', 'Prune']);
  if (few.length < 12 || few.length > index.length * 0.8) return null; const keep: number[] = [], to = new Int32Array(n).fill(-1), next = new Uint32Array(few.length); few.forEach((v, i) => { if (to[v] < 0) { to[v] = keep.length; keep.push(v); } next[i] = to[v]; });
  const out = take(g, next, keep), made = provenance(g0); if (made) stamp(out, made.op, made.args, made.seed); return out;
}
const fits = (m: THREE.Mesh): boolean => { const g = m.geometry, mats = [m.material].flat(); return !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !!g.getAttribute('position') && g.groups.length < 2 && !Object.keys(g.morphAttributes).length && !mats.some(q => q.alphaTest > 0) && ![COUNTRY, GROWN, HORIZON, LAID, SCATTER, SOFT, STREWN, WATER].some(s => s.has(m)); };
const count = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const pathOf = (o: THREE.Object3D): number[] => { const p: number[] = []; for (let x = o; x.parent; x = x.parent) p.unshift(x.parent.children.indexOf(x)); return p; };

/** Thins what was described as far as a picture taken by this camera allows. */
export function thin(scene: THREE.Scene, camera: THREE.PerspectiveCamera): { thinned: Thinned[]; saved: number } {
  if (!MeshoptSimplifier.supported) return { thinned: [], saved: 0 }; scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const eye = camera.getWorldPosition(new THREE.Vector3()), k = HIGH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)), view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), box = new THREE.Box3(), size = new THREE.Vector3(), users = new Map<THREE.BufferGeometry, { m: THREE.Mesh; error: number }[]>(), shut = new Set<THREE.BufferGeometry>();
  scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry?.getAttribute('position')) return; if (!m.visible || !wholeOf(m) || !fits(m)) { shut.add(m.geometry); return; }
    box.setFromObject(m); m.getWorldScale(size); const off = Math.max(0.15, box.distanceToPoint(eye)), one = (off * PIXELS) / k / Math.max(1e-6, Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)); users.set(m.geometry, [...(users.get(m.geometry) ?? []), { m, error: (view.intersectsBox(box) ? one : 3 * one) * (typeof m.userData.armatureFine === 'number' ? m.userData.armatureFine : 1) /* a face shows what a wall does not, and clothes lie a hair's breadth over each other */ }]); });
  const thinned: Thinned[] = []; let saved = 0; for (const [g, list] of users) { const had = count(g); if (shut.has(g) || had < LEAST) continue; const error = +Math.min(...list.map(q => q.error)).toPrecision(4), next = coarser(g, error); if (!next) continue; saved += (had - count(next)) * list.length; for (const { m } of list) { m.geometry = next; thinned.push({ path: pathOf(m), error }); } g.dispose(); }
  return { thinned, saved };
}
/** The same again in an export. */
export async function thinAs(scene: THREE.Scene, list: Thinned[]): Promise<void> { if (!MeshoptSimplifier.supported) return; await MeshoptSimplifier.ready; const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>(); for (const { path, error } of list) { const m = at(scene, path) as THREE.Mesh | null; if (!m?.isMesh || !m.geometry?.getAttribute('position')) continue; const g = m.geometry; if (!done.has(g)) done.set(g, coarser(g, error)); const next = done.get(g); if (next) m.geometry = next; } }
