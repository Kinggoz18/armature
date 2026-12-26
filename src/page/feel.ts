// What lies along an upright line: how high the ground, a road, a table is at a place. A thing that goes over the land asks this hundreds of times along
// its way, and asking every triangle of a hillside each time took a minute; a tree of bounds, built once for each mesh, answers in no time.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

interface Kept { tree: MeshBVH; points: ArrayLike<number>; version: number; count: number }
const trees = new WeakMap<THREE.BufferGeometry, Kept>(), SMALL = 600;
/** The tree of a mesh; the triangles stay in their order, so that whoever else reads them finds them as they were. */
export function treeOf(g: THREE.BufferGeometry): MeshBVH | null {
  const p = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (!p || p.count < 3 || (p as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) return null; const had = trees.get(g); if (had && had.points === p.array && had.version === p.version && had.count === p.count) return had.tree;
  const tree = new MeshBVH(g, { indirect: true }); trees.set(g, { tree, points: p.array, version: p.version, count: p.count }); return tree;
}
export interface Face { y: number; /** How far it faces up, -1 to 1. */ up: number }
/** Asks a list of meshes, as they stand now, what lies on the upright line through a place: from a height, up or down, no further than so far. */
export function feeler(list: THREE.Mesh[]): (x: number, z: number, from: number, way: 1 | -1, far: number) => Face[] {
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), line = new THREE.Ray(), known = list.map(m => {
    const g = m.geometry, big = !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !m.morphTargetInfluences?.length && ((g.index?.count ?? g.getAttribute('position')?.count ?? 0) / 3) > SMALL; if (!big) return { m, box: null, inv: null, tree: null };
    if (!g.boundingBox) g.computeBoundingBox(); const box = g.boundingBox!.clone().applyMatrix4(m.matrixWorld), tree = treeOf(g); return tree && Math.abs(m.matrixWorld.determinant()) > 1e-12 ? { m, box, inv: m.matrixWorld.clone().invert(), tree } : { m, box: null, inv: null, tree: null };
  });
  return (x, z, from, way, far) => {
    const out: Face[] = [], plain: THREE.Mesh[] = []; for (const k of known) {
      if (!k.tree) { plain.push(k.m); continue; } if (x < k.box!.min.x || x > k.box!.max.x || z < k.box!.min.z || z > k.box!.max.z) continue;
      line.origin.copy(o.set(x, from, z)).applyMatrix4(k.inv!); line.direction.copy(d.set(0, way, 0)).transformDirection(k.inv!); for (const h of k.tree.raycast(line, THREE.DoubleSide)) { p.copy(h.point).applyMatrix4(k.m.matrixWorld); if ((p.y - from) * way > far) continue; out.push({ y: p.y, up: h.face ? n.copy(h.face.normal).transformDirection(k.m.matrixWorld).y : 1 }); }
    }
    if (plain.length) { ray.set(o.set(x, from, z), d.set(0, way, 0)); ray.near = 0; ray.far = far; for (const h of ray.intersectObjects(plain, false)) out.push({ y: h.point.y, up: h.face ? n.copy(h.face.normal).transformDirection(h.object.matrixWorld).y : 1 }); }
    /* a height that is no number would be everybody's who stands there */ return out.some(f => !Number.isFinite(f.y)) ? out.filter(f => Number.isFinite(f.y)) : out;
  };
}
