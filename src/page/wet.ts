// Ground after rain: darker, with a film on it that smears the lit windows and the lamps down it, and pools in its hollows that show them clear. Whoever asks
// for a wet street asks for exactly that, and a road without it is a black hole in the lower half of the picture. The scene is drawn once more as the
// camera's twin under the ground sees it (as water.ts does for a lake), once for all the ground there is, and the ground's own materials take it in.
import * as THREE from 'three';
import { GROWN, STREWN } from './marks.ts';
import { apart } from './openness.ts';

export interface Wet { /** 0 damp, 1 standing in water. */ amount: number; /** The height of the ground where it is looked at. */ level: number }
interface Twin { map: THREE.WebGLRenderTarget; at: THREE.Matrix4; level: { value: number }; amount: { value: number }; on: { value: number }; own: Set<THREE.Mesh> }
const TWINS = new WeakMap<THREE.Scene, Twin>(), SOAKED = new WeakSet<THREE.Material>(), SIZE = 1024;

/** The scene seen from under its ground, drawn just before the scene itself. */
function twinOf(scene: THREE.Scene, wet: Wet): Twin {
  const had = TWINS.get(scene); if (had) { had.level.value = wet.level; had.amount.value = wet.amount; return had; }
  const t: Twin = { map: new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 }), at: new THREE.Matrix4(), level: { value: wet.level }, amount: { value: wet.amount }, on: { value: 0 }, own: new Set() }; TWINS.set(scene, t);
  const eye = new THREE.PerspectiveCamera(), half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), ahead = new THREE.Vector3(), top = new THREE.Vector3(), at = new THREE.Vector3(), turn = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), before = scene.onBeforeRender as unknown as (this: unknown, ...a: unknown[]) => void; let busy = false;
  scene.onBeforeRender = function (this: unknown, renderer: THREE.WebGLRenderer, s: THREE.Scene, camera: THREE.Camera, ...rest: unknown[]) {
    before?.call(this, renderer, s, camera, ...rest); if (busy) return; const c = camera as THREE.PerspectiveCamera; t.on.value = 0; if (!c.isPerspectiveCamera || (c.parent as THREE.Object3D | null)?.type === 'CubeCamera' || scene.overrideMaterial || ![...t.own].some(m => m.visible && [m.material].flat().some(q => SOAKED.has(q)))) return;   // the passes that only want to know how far away things are bring materials of their own
    pos.setFromMatrixPosition(c.matrixWorld); if (pos.y <= t.level.value + 0.01) return; at.set(0, t.level.value, 0); turn.extractRotation(c.matrixWorld);
    ahead.set(0, 0, -1).applyMatrix4(turn); ahead.y *= -1; top.set(0, 1, 0).applyMatrix4(turn); top.y *= -1; pos.y = 2 * at.y - pos.y; eye.position.copy(pos); eye.up.copy(top); eye.lookAt(ahead.add(pos)); eye.near = c.near; eye.far = c.far; eye.fov = c.fov; eye.updateMatrixWorld(true); eye.projectionMatrix.copy(c.projectionMatrix); t.at.copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Nothing under the ground is seen in it: the near plane is laid along it (Lengyel's oblique clipping).
    plane.setFromNormalAndCoplanarPoint(up, at).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements; q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping, back = scene.background, plain = scene.userData.armaturePlain as THREE.Color | undefined, hid = [...t.own].filter(m => m.visible); for (const m of slight(scene, eye)) hid.push(m); busy = true; for (const m of hid) m.visible = false; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; if (!back && plain) scene.background = plain;
    try { renderer.setRenderTarget(t.map); if (renderer.autoClear === false) renderer.clear(); apart(() => renderer.render(scene, eye)); t.on.value = 1; } finally { scene.background = back; for (const m of hid) m.visible = true; renderer.shadowMap.autoUpdate = auto; renderer.toneMapping = tone; renderer.setRenderTarget(was); busy = false; }
  } as unknown as THREE.Scene['onBeforeRender'];
  return t;
}

const BALL = new THREE.Sphere();
/** What nobody misses in wet ground: grass and pebbles, and whatever is so small there, or so finely made for its size there, that the smear swallows it. Drawn all the same it cost as much again as the picture. */
function* slight(scene: THREE.Scene, eye: THREE.PerspectiveCamera): Generator<THREE.Mesh> {
  const from = eye.position, k = SIZE / (2 * Math.tan(THREE.MathUtils.degToRad(eye.fov || 40) / 2)), list: THREE.Mesh[] = []; scene.traverseVisible(o => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
  for (const m of list) { if (GROWN.has(m) || STREWN.has(m)) { yield m; continue; } const g = m.geometry, n = ((g.index ? g.index.count : g.getAttribute('position')?.count ?? 0) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); if (n < 400) continue; if (!g.boundingSphere) g.computeBoundingSphere(); BALL.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld); const px = (BALL.radius * k) / Math.max(0.1, BALL.center.distanceTo(from)); if (px < 14 || n > 6 * px * px) yield m; }
}

const NOISE = `
float wtH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wtN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wtH(i), wtH(i + vec2(1, 0)), f.x), mix(wtH(i + vec2(0, 1)), wtH(i + vec2(1, 1)), f.x), f.y); }
float wtPool(vec2 p){ return 0.56 * wtN(p * 0.42 + 3.7) + 0.29 * wtN(p * 1.05 + 11.0) + 0.15 * wtN(p * 2.9 + 5.0); }
`;
/** Lets a piece of ground be wet. `pools`: whether water stands on it (not in grass). */
export function soak(scene: THREE.Scene, mesh: THREE.Mesh, wet: Wet, pools = true): void {
  const t = twinOf(scene, wet); t.own.add(mesh); const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; if (list.every(m => SOAKED.has(m))) return;
  const done = list.map(m => {
    if (SOAKED.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return m; const mat = m.clone() as THREE.MeshStandardMaterial, own = m.onBeforeCompile, key = m.customProgramCacheKey; SOAKED.add(mat); mat.defines = { ...(m as THREE.MeshStandardMaterial).defines };   // a copy of a material leaves its own defines behind
    mat.onBeforeCompile = function (s, r) {
      own.call(m, s, r); Object.assign(s.uniforms, { wtMap: { value: t.map.texture }, wtAt: { value: t.at }, wtLevel: t.level, wtAmount: t.amount, wtOn: t.on });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 wtAt; varying vec4 vWtMap; varying vec3 vWtPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvWtPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWtMap = wtAt * vec4(vWtPos, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D wtMap; uniform float wtLevel, wtAmount, wtOn; varying vec4 vWtMap; varying vec3 vWtPos; float wtPooled = 0.0, wtFilm = 0.0;${NOISE}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ vec3 wtG = cross(dFdx(vWtPos), dFdy(vWtPos)); wtG = normalize(wtG); float flat1 = smoothstep(0.93, 0.995, abs(wtG.y)); wtFilm = smoothstep(0.35, 0.85, abs(wtG.y)) * min(1.0, 0.45 + 0.7 * wtAmount);
  float edge = 1.0 - 0.5 * wtAmount; wtPooled = ${pools ? 'smoothstep(edge - 0.02, edge + 0.05, wtPool(vWtPos.xz) + 0.16) * flat1 * (1.0 - smoothstep(0.16, 0.5, abs(vWtPos.y - wtLevel)))' : '0.0'};
  diffuseColor.rgb *= mix(1.0, ${pools ? '0.5' : '0.72'}, wtFilm) * mix(1.0, 0.7, wtPooled); roughnessFactor = mix(roughnessFactor, mix(0.34, 0.05, wtPooled), wtFilm${pools ? '' : ' * 0.35'}); }`)
        .replace('#include <opaque_fragment>', `${pools ? `if (wtOn > 0.5 && vWtMap.w > 0.0) {
  vec3 wtE = cameraPosition - vWtPos; float wtFar = length(wtE); wtE /= wtFar; vec3 wtB = inverseTransformDirection(normal, viewMatrix); wtB = normalize(mix(wtB, vec3(0.0, 1.0, 0.0), wtPooled));
  // Over rough ground what is mirrored is smeared up and down; a pool shows it as it is.
  float wtC = clamp(dot(mix(vec3(0.0, 1.0, 0.0), wtB, 0.5), wtE), 0.0, 1.0), wtF = 0.03 + 0.97 * pow(1.0 - wtC, 5.0), wtS = mix(0.085, 0.0025, wtPooled), wtSum = 0.0; vec3 wtR = vec3(0.0); vec2 wtUv = vWtMap.xy / vWtMap.w + wtB.xz * vec2(0.03, 0.09);
  float wtJ = wtH(gl_FragCoord.xy) - 0.5; for (int i = 0; i < 11; i++) { float k = (float(i) - 5.0 + wtJ) / 5.0, a = 1.0 - 0.75 * abs(k); wtR += min(texture2D(wtMap, clamp(wtUv + vec2(k * wtS * 0.1 * sin(float(i) * 2.4), k * wtS), 0.002, 0.998)).rgb, vec3(12.0)) * a; wtSum += a; }
  float wtL = wtFilm * (1.0 - smoothstep(0.3, 0.9, abs(vWtPos.y - wtLevel))); outgoingLight = mix(outgoingLight, wtR / wtSum, clamp(wtF * mix(1.25, 1.7, wtPooled), 0.0, 0.94) * wtL);
}
` : ''}#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `${key.call(m)}|wet${pools ? 1 : 0}`; mat.needsUpdate = true; return mat;
  }); mesh.material = Array.isArray(mesh.material) ? done : done[0];
}
