// Still or rippled water that shows what stands round it (mat.surface('water') on a flat, level part). A flat blue plane is
// the plainest sign of a model: four of ten benchmark pictures had water, and in none did it mirror anything.
// The scene is drawn once more from below the surface, as a mirror sees it, just before the water itself is drawn; it
// works the same in the harness's passes and in an exported scene, since both draw through the mesh.
import * as THREE from 'three';
import { apart, inMirror } from './openness.ts';

const SIZE = 768;
export function mirrorWater(mesh: THREE.Mesh, ripple: number): void {
  const mat = mesh.material as THREE.MeshStandardMaterial, target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 }), eye = new THREE.PerspectiveCamera(), toPicture = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), pos = new THREE.Vector3(), look = new THREE.Vector3(), q = new THREE.Vector4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), turn = new THREE.Matrix4(); let busy = false;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  mat.roughness = Math.min(mat.roughness, 0.18); mat.envMapIntensity = 0.35;
  mat.onBeforeCompile = s => {
    s.uniforms.mirrorMap = { value: target.texture }; s.uniforms.mirrorAt = { value: toPicture }; s.uniforms.mirrorRipple = { value: ripple };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mirrorAt; varying vec4 vMirror; varying vec3 vWaterAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvWaterAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = mirrorAt * vec4(vWaterAt, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D mirrorMap; uniform float mirrorRipple; varying vec4 vMirror; varying vec3 vWaterAt;
float wH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wH(i), wH(i + vec2(1, 0)), f.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), f.x), f.y); }
vec2 wSlope(vec2 p){ float e = 0.15; return vec2(wN(p + vec2(e, 0.0)) - wN(p - vec2(e, 0.0)), wN(p + vec2(0.0, e)) - wN(p - vec2(0.0, e))); }`)
      .replace('#include <opaque_fragment>', `{
  vec3 toEye = cameraPosition - vWaterAt; float far = length(toEye); toEye /= far;
  // Ripples about the size of a hand near by; each distance adds longer ones, and the finest fade out before they would shimmer.
  vec2 w = wSlope(vWaterAt.xz * 9.0) * exp(-far * 0.12) + wSlope(vWaterAt.xz * 2.1 + 7.0) * exp(-far * 0.02) + wSlope(vWaterAt.xz * vec2(0.25, 0.6) + 3.0) * 0.8;
  vec2 uv = vMirror.xy / vMirror.w + w * mirrorRipple * vec2(0.012, 0.05);
  float F = 0.05 + 0.95 * pow(1.0 - clamp(dot(normalize(vec3(w.x * mirrorRipple * 0.25, 1.0, w.y * mirrorRipple * 0.25)), toEye), 0.0, 1.0), 4.0);
  outgoingLight = mix(outgoingLight, texture2D(mirrorMap, clamp(uv, 0.002, 0.998)).rgb, F);${mat.transparent ? ' diffuseColor.a = mix(diffuseColor.a, 1.0, clamp(F, 0.0, 1.0));   // clear water: what lies under it is seen where it does not mirror' : ''}
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (mat.transparent ? 'armature-water-clear' : 'armature-water');
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const c = camera as THREE.PerspectiveCamera; if (busy || inMirror() || !c.isPerspectiveCamera || scene.overrideMaterial || mesh.material !== mat) return;
    at.set(0, mesh.geometry.boundingBox!.max.y, 0).applyMatrix4(mesh.matrixWorld); pos.setFromMatrixPosition(c.matrixWorld); if (pos.y <= at.y) return;
    // The camera's twin under the surface, looking up at the same things.
    turn.extractRotation(c.matrixWorld); look.set(0, 0, -1).applyMatrix4(turn); look.y *= -1; pos.y = 2 * at.y - pos.y;
    eye.position.copy(pos); eye.up.set(0, 1, 0).applyMatrix4(turn); eye.up.y *= -1; eye.up.negate(); eye.up.multiplyScalar(-1); eye.lookAt(look.add(pos)); eye.far = c.far; eye.near = c.near; eye.updateMatrixWorld(); eye.projectionMatrix.copy(c.projectionMatrix);
    toPicture.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Nothing below the water is mirrored: the near plane is laid along the surface (Lengyel's oblique clipping).
    plane.setFromNormalAndCoplanarPoint(up, at).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping; busy = true; mesh.visible = false; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    // The harness takes a plain background out while it draws; the water still mirrors it, as it will in a browser.
    const back = scene.background, plain = scene.userData.armaturePlain as THREE.Color | undefined; if (!back && plain) scene.background = plain;
    try { renderer.setRenderTarget(target); if (renderer.autoClear === false) renderer.clear(); apart(() => renderer.render(scene, eye)); } finally { scene.background = back; mesh.visible = true; renderer.shadowMap.autoUpdate = auto; renderer.toneMapping = tone; renderer.setRenderTarget(was); busy = false; }
  };
}
