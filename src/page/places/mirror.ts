// A looking-glass that shows the room it hangs in: the scene is drawn once more as the camera's twin behind the glass sees it, just before the
// glass itself is drawn (as water.ts does for a lake). It works the same in every picture and in an exported scene, since all draw through the mesh.
import * as THREE from 'three';
import { apart, inMirror } from '../openness.ts';

/** `at` is a point of the glass, `n` the way it faces. The glass gets a material of its own. */
export function mirror(mesh: THREE.Mesh, at: THREE.Vector3, n: THREE.Vector3, size = 640): void {
  const mat = (mesh.material as THREE.MeshStandardMaterial).clone(), target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 }), eye = new THREE.PerspectiveCamera(), toPicture = new THREE.Matrix4(), half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), pos = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3(), turn = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(); let busy = false; mesh.material = mat;
  mat.onBeforeCompile = s => {
    s.uniforms.glassMap = { value: target.texture }; s.uniforms.glassAt = { value: toPicture };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 glassAt; varying vec4 vGlass;').replace('#include <project_vertex>', '#include <project_vertex>\nvGlass = glassAt * (modelMatrix * vec4(transformed, 1.0));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D glassMap; varying vec4 vGlass;').replace('#include <opaque_fragment>', 'if (vGlass.w > 0.0) outgoingLight = texture2D(glassMap, clamp(vGlass.xy / vGlass.w, 0.001, 0.999)).rgb * vec3(0.9, 0.925, 0.91) + outgoingLight * 0.02;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'armature-glass'; mat.userData = { ...mat.userData, placeMirror: false };
  const over = (v: THREE.Vector3, point: boolean): THREE.Vector3 => v.addScaledVector(n, -2 * (point ? v.clone().sub(at).dot(n) : v.dot(n)));
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const c = camera as THREE.PerspectiveCamera; if (busy || inMirror() || !c.isPerspectiveCamera || (c.parent as THREE.Object3D | null)?.type === 'CubeCamera' || scene.overrideMaterial || mesh.material !== mat) return; pos.setFromMatrixPosition(c.matrixWorld); if (pos.clone().sub(at).dot(n) <= 0.01) return;
    // The twin stands as far behind the glass as the camera before it, and its picture is the camera's seen from behind.
    turn.extractRotation(c.matrixWorld); ahead.set(0, 0, -1).applyMatrix4(turn); up.set(0, 1, 0).applyMatrix4(turn); over(pos, true); over(ahead, false); over(up, false); eye.position.copy(pos); eye.up.copy(up); eye.lookAt(ahead.add(pos)); eye.near = c.near; eye.far = c.far; eye.updateMatrixWorld(true); eye.projectionMatrix.copy(c.projectionMatrix); toPicture.copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Nothing behind the glass is seen in it: the near plane is laid along it (Lengyel's oblique clipping).
    plane.setFromNormalAndCoplanarPoint(n, at).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements; q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1 - 0.0005; P[14] = clip.w; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, shown = mesh.visible; busy = true; mesh.visible = false; renderer.shadowMap.autoUpdate = false; try { renderer.setRenderTarget(target); renderer.clear(); apart(() => renderer.render(scene, eye)); } finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; mesh.visible = shown; busy = false; }
  };
}
