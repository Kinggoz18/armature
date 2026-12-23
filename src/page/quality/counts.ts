// The simplest measures: how much geometry each mesh holds. They also prove the plumbing.
import * as THREE from 'three';
import type { MeasureCtx, RawMeasure } from './index.ts';

export function counts({ arm, idOf }: MeasureCtx): RawMeasure[] {
  let triangles = 0, most = 0, mostName = '';
  arm.scene.traverse(o => {
    const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null; if (!g || !idOf.has(o)) return;
    const vertices = g.getAttribute('position')?.count ?? 0, tri = (g.index ? g.index.count : vertices) / 3;
    const n = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
    triangles += tri * n;
    if (vertices > most) { most = vertices; mostName = o.name; }
  });
  return [{ id: 'mesh.triangles', value: Math.round(triangles) }, { id: 'mesh.vertices-max', value: most, ...(mostName ? { object: mostName } : {}) }];
}
