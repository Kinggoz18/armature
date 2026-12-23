// A short, close coat: hairs too fine to be drawn one by one, seen as a grain that runs the way they lie, darker and lighter by the lock, with the band of
// light across it that a brushed coat has. Without it a deer is made of clay. Which way it runs is worked out for the strands anyway (geo/coat.ts)
// and is given with the skin (`lie`). (Colours at the vertices are asked for here: the kit would copy a material without them, and a copy
// loses its shader.)
import * as THREE from 'three';

const NOISE = `varying vec3 vFurP; varying vec3 vFurT; uniform float furSize;
float furH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float furN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(furH(i), furH(i + vec3(1,0,0)), f.x), mix(furH(i + vec3(0,1,0)), furH(i + vec3(1,1,0)), f.x), f.y), mix(mix(furH(i + vec3(0,0,1)), furH(i + vec3(1,0,1)), f.x), mix(furH(i + vec3(0,1,1)), furH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// The mean of what lies along the hair through this place: drawn out one way, sharp across it. Faded where a pixel holds more than a lock.
float furLay(vec3 p, vec3 t, float wide) { float near = length(fwidth(p)) / wide, keep = 1.0 - smoothstep(0.45, 1.1, near); if (keep < 0.01) return 0.5; float s = 0.0; for (int i = 0; i < 7; i++) s += furN((p + t * (float(i) - 3.0) * wide * 1.15) / wide); return mix(0.5, clamp((s / 7.0 - 0.5) * 2.7 + 0.5, 0.0, 1.0), keep); }`;

/** `size`: how high the animal is; a lock is a share of it. */
export function sleek(size: number, laid: boolean): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.66, sheen: 0.14, sheenRoughness: 0.42, sheenColor: new THREE.Color(0xfff1e0) }); if (!laid) return m;
  m.onBeforeCompile = s => {
    s.uniforms.furSize = { value: size };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lie; varying vec3 vFurP; varying vec3 vFurT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFurP = position; vFurT = lie;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 furT = dot(vFurT, vFurT) > 0.01 ? normalize(vFurT) : vec3(0.0, -1.0, 0.0); float furA = furLay(vFurP, furT, furSize * 0.0036), furB = furLay(vFurP + 3.1, furT, furSize * 0.013), fur = 0.45 * furA + 0.55 * furB; diffuseColor.rgb *= mix(0.74, 1.22, fur);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.24 * (0.5 - fur), 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1) * faceDirection, h = furSize * 0.0011; vec3 g = sign(det) * (dFdx(fur) * h * r1 + dFdy(fur) * h * r2); normal = normalize(abs(det) * normal - g); }');
  };
  m.customProgramCacheKey = () => 'armature-sleek'; m.userData.armatureLiving = `sleek ${size}`; return m;
}

const HIDE = `varying vec3 vFurP; uniform float furSize;
float furH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float furN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(furH(i), furH(i + vec3(1,0,0)), f.x), mix(furH(i + vec3(0,1,0)), furH(i + vec3(1,1,0)), f.x), f.y), mix(mix(furH(i + vec3(0,0,1)), furH(i + vec3(1,0,1)), f.x), mix(furH(i + vec3(0,1,1)), furH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// Folds and the fields between them: how near a place is to the edge of its field, 1 on it.
float hideEdge(vec3 p, float wide) { float near = length(fwidth(p)) / wide, keep = 1.0 - smoothstep(0.3, 0.9, near); if (keep < 0.01) return 0.0; vec3 x = p / wide, i = floor(x), f = fract(x); float a = 9.0, b = 9.0; for (int u = -1; u < 2; u++) for (int v = -1; v < 2; v++) for (int w = -1; w < 2; w++) { vec3 g = vec3(float(u), float(v), float(w)), o = vec3(furH(i + g), furH(i + g + 19.7), furH(i + g + 43.1)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return keep * (1.0 - smoothstep(0.0, 0.2, b - a)); }`;
/** Skin with no hair on it, thick and folded: fields between creases at two scales, as an elephant's or a hippopotamus's, or with `scaled` flat scales. */
export function hide(size: number, scaled: boolean): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: scaled ? 0.55 : 0.8, specularIntensity: scaled ? 0.8 : 0.5 });
  m.onBeforeCompile = s => {
    s.uniforms.furSize = { value: size };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFurP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFurP = position;');
    const wide = scaled ? 0.024 : 0.05;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HIDE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 hp = vFurP * vec3(1.0, ${scaled ? '1.0' : '1.7'}, 1.0) + 0.012 * furSize * vec3(furN(vFurP * 14.0 / furSize), furN(vFurP * 14.0 / furSize + 7.0), furN(vFurP * 14.0 / furSize + 13.0)); float hideA = hideEdge(hp, furSize * ${wide}), hideB = ${scaled ? '0.0' : `hideEdge(hp * 1.0 + 5.0, furSize * ${wide * 0.34})`}, fold = clamp(${scaled ? 'hideA' : '0.6 * hideA + 0.42 * hideB'}, 0.0, 1.0); diffuseColor.rgb *= (1.0 - ${scaled ? 0.42 : 0.34} * fold) * mix(0.84, 1.14, furN(vFurP * 9.0 / furSize));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.2 * fold, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1) * faceDirection, h = -furSize * ${scaled ? 0.0022 : 0.0014}; vec3 g = sign(det) * (dFdx(fold) * h * r1 + dFdy(fold) * h * r2); normal = normalize(abs(det) * normal - g); }`);
  };
  m.customProgramCacheKey = () => `armature-hide-${scaled}`; m.userData.armatureLiving = `hide ${size}`; return m;
}
