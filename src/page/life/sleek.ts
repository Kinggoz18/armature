// A short, close coat: hairs too fine to be drawn one by one, seen as a grain that runs the way they lie, darker and lighter by the lock, with the band of
// light across it that a brushed coat has. Without it a deer is made of clay. Which way it runs is worked out for the strands anyway (geo/coat.ts)
// and is given with the skin (`lie`). (Colours at the vertices are asked for here: the kit would copy a material without them, and a copy
// loses its shader.)
import * as THREE from 'three';
import { seeded } from '../geo/noise.ts';
import { curls } from './wool.ts';

const NOISE = `varying vec3 vFurP; varying vec3 vFurT; uniform float furSize;
float furH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float furN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(furH(i), furH(i + vec3(1,0,0)), f.x), mix(furH(i + vec3(0,1,0)), furH(i + vec3(1,1,0)), f.x), f.y), mix(mix(furH(i + vec3(0,0,1)), furH(i + vec3(1,0,1)), f.x), mix(furH(i + vec3(0,1,1)), furH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// The mean of what lies along the hair through this place: drawn out one way, sharp across it. Faded where a pixel holds more than a lock.
float furLay(vec3 p, vec3 t, float wide) { float near = length(fwidth(p)) / wide, keep = 1.0 - smoothstep(0.45, 1.1, near); if (keep < 0.01) return 0.5; float s = 0.0; for (int i = 0; i < 7; i++) s += furN((p + t * (float(i) - 3.0) * wide * 1.15) / wide); return mix(0.5, clamp((s / 7.0 - 0.5) * 2.7 + 0.5, 0.0, 1.0), keep); }`;

/** `size`: how high the animal is; a lock is a share of it. */
export function sleek(size: number, laid: boolean, /** Under long hair, where only the face and the legs show it: a rougher grain without a sheen. */ under = false): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: under ? 0.85 : 0.66, sheen: under ? 0 : 0.14, sheenRoughness: 0.42, sheenColor: new THREE.Color(0xfff1e0) }); if (!laid) return m; const fine = under ? '0.0052' : '0.0036', broad = under ? '0.016' : '0.013';
  m.onBeforeCompile = s => {
    s.uniforms.furSize = { value: size };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lie; varying vec3 vFurP; varying vec3 vFurT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFurP = position; vFurT = lie;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 furT = dot(vFurT, vFurT) > 0.01 ? normalize(vFurT) : vec3(0.0, -1.0, 0.0); float furA = furLay(vFurP, furT, furSize * ' + fine + '), furB = furLay(vFurP + 3.1, furT, furSize * ' + broad + '), fur = 0.45 * furA + 0.55 * furB; diffuseColor.rgb *= mix(' + (under ? '0.66, 1.3' : '0.74, 1.22') + ', fur);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.24 * (0.5 - fur), 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1) * faceDirection, h = furSize * 0.0011; vec3 g = sign(det) * (dFdx(fur) * h * r1 + dFdy(fur) * h * r2); normal = normalize(abs(det) * normal - g); }');
  };
  m.customProgramCacheKey = () => `armature-sleek-${under}`; m.userData.armatureLiving = `sleek ${size} ${under}`; return m;
}

let tuft: THREE.DataTexture | null = null;
/** Four tufts side by side, root at the bottom: seven locks each, of nine hairs, lighter and darker, no two as long. */
function tufts(): THREE.DataTexture {
  if (tuft) return tuft; const W = 128, H = 256, N = 4, px = new Uint8Array(W * N * H * 4), rnd = seeded(4711); for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 205; px[i + 3] = 0; }
  // Hairs keep together in locks that run out to a point, each lock of its own length: from afar the edge is made of points, from near of hairs.
  const hair = (c: number, x0: number, x1: number, bend: number, long: number, r0: number, tone: number): void => {
    for (let y = 0; y < H * long - 1; y++) { const f = y / (H * long), x = x0 + (x1 - x0) * f + bend * f * (1 - f), r = Math.max(0.55, r0 * (1 - 0.8 * f * f)); for (let q = Math.max(1, Math.floor(x - r - 1)); q <= Math.min(W - 2, Math.ceil(x + r + 1)); q++) { const a = Math.max(0, Math.min(1, r + 0.5 - Math.abs(q + 0.5 - x))); if (a <= 0) continue; const i = 4 * (y * W * N + c * W + q), lit = 255 * Math.min(1, tone * (1.04 - 0.24 * Math.min(1, Math.abs(q + 0.5 - x) / r))); for (let j = 0; j < 3; j++) px[i + j] = px[i + 3] ? px[i + j] * (1 - a) + lit * a : lit; px[i + 3] = Math.max(px[i + 3], Math.round(255 * a)); } }
  };
  for (let c = 0; c < N; c++) for (let k = 0; k < 7; k++) {
    const mid = 14 + ((k * 3) % 7 + 0.2 + 0.6 * rnd()) * ((W - 28) / 7), tip = mid + (rnd() - 0.5) * 34, long = (0.56 + 0.44 * rnd()) * (1 - 0.3 * Math.abs(mid / W - 0.5) * 2), bend = (rnd() - 0.5) * 22, tone = 0.62 + 0.4 * rnd(), broad = 9 + 6 * rnd();
    for (let h = 0; h < 9; h++) { const o = (h / 8 - 0.5) * 2; hair(c, mid + o * broad, tip + o * 1.6, bend, long * (1 - 0.16 * Math.abs(o) * rnd()), 1.5 + rnd(), tone * (0.82 + 0.4 * rnd())); }
  }
  tuft = new THREE.DataTexture(px, W * N, H, THREE.RGBAFormat); tuft.colorSpace = THREE.NoColorSpace; tuft.wrapS = tuft.wrapT = THREE.ClampToEdgeWrapping; tuft.minFilter = THREE.LinearMipmapLinearFilter; tuft.magFilter = THREE.LinearFilter; tuft.generateMipmaps = true; tuft.anisotropy = 8; tuft.name = 'tufts'; tuft.needsUpdate = true; return tuft;
}
/** Hairs, drawn as flat strokes: lit as the skin they stand on whichever of their sides is seen (turned round with the side that shows, every other hair along
 * the edge of an animal was black), and let through by light from behind, which gives fur its bright rim. */
export function fleece(close: boolean, /** Its strips have tufts drawn on them; or it is wool, in curls. */ drawn: boolean | 'curls' = false): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: close ? 0.7 : 0.88, side: THREE.DoubleSide, ...(close ? { sheen: 0.16, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xfff1e0) } : {}) });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal ); nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 #if NUM_DIR_LIGHTS > 0
 { vec3 furV = normalize( vViewPosition ); float furIn = pow( clamp( dot( -furV, directionalLights[ 0 ].direction ), 0.0, 1.0 ), 4.0 ), furEdge = 1.0 - abs( dot( normal, furV ) ); reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * ( ${close ? '0.1' : '0.3'} * furIn * furEdge * furEdge ); }
 #endif`);
  };
  if (drawn) { m.map = drawn === 'curls' ? curls() : tufts(); m.alphaTest = drawn === 'curls' ? 0.5 : 0.34; m.color.setScalar(drawn === 'curls' ? 1.28 : 1.22); }
  m.customProgramCacheKey = () => `armature-fleece-${close}-${drawn}`; m.userData.armatureLiving = `fleece ${close} ${drawn}`; return m;
}

const HIDE = `varying vec3 vFurP; uniform float furSize;
float furH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float furN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(furH(i), furH(i + vec3(1,0,0)), f.x), mix(furH(i + vec3(0,1,0)), furH(i + vec3(1,1,0)), f.x), f.y), mix(mix(furH(i + vec3(0,0,1)), furH(i + vec3(1,0,1)), f.x), mix(furH(i + vec3(0,1,1)), furH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// Folds and the fields between them: how near a place is to the edge of its field, 1 on it.
float hideEdge(vec3 p, float wide) { float near = length(fwidth(p)) / wide, keep = 1.0 - smoothstep(0.3, 0.9, near); if (keep < 0.01) return 0.0; vec3 x = p / wide, i = floor(x), f = fract(x); float a = 9.0, b = 9.0; for (int u = -1; u < 2; u++) for (int v = -1; v < 2; v++) for (int w = -1; w < 2; w++) { vec3 g = vec3(float(u), float(v), float(w)), o = vec3(furH(i + g), furH(i + g + 19.7), furH(i + g + 43.1)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return keep * (1.0 - smoothstep(0.0, 0.2, b - a)); }`;
export type Hide = 'folded' | 'smooth' | 'scaled' | 'wet';
/** Skin with no hair on it. `folded`: thick, in long soft wrinkles that run round the limbs and hang on the flanks, with a fine net between them, as on what is very heavy.
 * `smooth`: tight and a little moist, with pores, a few creases and flushes of colour. `scaled`: flat scales, larger on the back. A net of cracks alone, which this was, is dried mud. */
export function hide(size: number, kind: Hide, /** A film, seen from both sides. */ both = false): THREE.MeshPhysicalMaterial {
  const folded = kind === 'folded', scaled = kind === 'scaled', m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: scaled ? 0.5 : folded ? 0.86 : 0.52, specularIntensity: scaled ? 0.8 : folded ? 0.35 : 0.6, ...(both ? { side: THREE.DoubleSide } : {}) }); const wet = kind === 'wet'; if (wet) { m.roughness = 0.38; m.specularIntensity = 0.9; m.clearcoat = 0.45; m.clearcoatRoughness = 0.22; }
  m.onBeforeCompile = s => {
    s.uniforms.furSize = { value: size };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFurP; varying vec3 vFurO;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vFurP = position; vFurO = objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFurO;\n${HIDE}
// A valley of a noise: 1 along its floor, 0 away from it. Faded where a pixel holds more than one.
float hideFold(vec3 p, float wide, float sharp) { float near = length(fwidth(p)) / wide, keep = 1.0 - smoothstep(0.35, 1.0, near); if (keep < 0.01) return 0.0; float n = furN(p / wide) * 0.7 + furN(p / (wide * 0.47) + 11.3) * 0.3; return keep * (1.0 - smoothstep(0.0, sharp, abs(n - 0.5))); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 vec3 hq = vFurP / furSize, hw = hq + 0.03 * vec3(furN(hq * 6.0), furN(hq * 6.0 + 7.0), furN(hq * 6.0 + 13.0)); float fold = 0.0, tint = 1.0;
${scaled ? ` float up = clamp(vFurO.y, 0.0, 1.0); fold = hideEdge(hw * vec3(1.0, 1.15, 0.8), mix(0.017, 0.026, up)); tint = mix(0.8, 1.16, furN(hq * 11.0)) * mix(0.92, 1.1, furN(hq * 47.0)); diffuseColor.rgb *= (1.0 - 0.5 * fold) * tint;`
  : folded ? ` float side = 1.0 - abs(vFurO.y), ring = hideFold(hw * vec3(0.55, 2.6, 0.55), 0.13, 0.11), hang = hideFold(hw * vec3(1.5, 0.5, 1.5) + 3.7, 0.12, 0.1), net = hideEdge(hw * vec3(1.0, 1.5, 1.0), 0.03), fine = hideEdge(hw + 5.0, 0.012);
 fold = clamp(0.5 * ring * side + 0.3 * hang * side + 0.26 * net + 0.12 * fine, 0.0, 1.0); tint = mix(0.8, 1.18, furN(hq * 5.0)) * mix(0.9, 1.1, furN(hq * 23.0)); diffuseColor.rgb *= (1.0 - 0.42 * fold) * tint;`
  : wet ? ` float grain = furN(hq * 92.0) * (1.0 - smoothstep(0.3, 0.9, length(fwidth(hq)) * 92.0)), wart = smoothstep(0.55, 0.8, furN(hq * 34.0 + 3.0)) * (1.0 - smoothstep(0.3, 0.9, length(fwidth(hq)) * 34.0)); fold = clamp(0.3 * grain - 0.5 * wart + 0.4, 0.0, 1.0); float speck = smoothstep(0.6, 0.74, furN(hq * 130.0 + 9.0)) * (1.0 - smoothstep(0.3, 0.9, length(fwidth(hq)) * 130.0)); diffuseColor.rgb *= mix(0.86, 1.12, furN(hq * 7.0)) * (1.0 - 0.3 * speck);`
  : ` float crease = 0.6 * furN(hq * 26.0) * furN(hq * 11.0 + 4.0), pore = furN(hq * 210.0) * (1.0 - smoothstep(0.3, 0.9, length(fwidth(hq)) * 210.0)); fold = clamp(0.4 * crease + 0.22 * pore, 0.0, 1.0); float flush = furN(hq * 3.6) * 0.65 + furN(hq * 9.0) * 0.35; diffuseColor.rgb *= mix(vec3(0.9, 0.84, 0.83), vec3(1.07, 1.1, 1.1), smoothstep(0.25, 0.75, flush)) * (1.0 - 0.24 * fold);`}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + 0.2 * fold, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1) * faceDirection, h = -furSize * ${scaled ? 0.0018 : folded ? 0.0034 : wet ? 0.0028 : 0.0011}; vec3 g = sign(det) * (dFdx(fold) * h * r1 + dFdy(fold) * h * r2); normal = normalize(abs(det) * normal - g); }`);
  };
  m.customProgramCacheKey = () => `armature-hide-${kind}`; m.userData.armatureLiving = `hide ${size} ${kind}${both ? ' both' : ''}`; return m;
}
/** A skin that light goes through, as that of what drifts in the sea: hardly there where it is looked straight through, milky where it turns away. It gives back a little of the light that is in it. */
export function jelly(clear: number): THREE.MeshPhysicalMaterial {
  const c = Math.max(0, Math.min(0.95, clear)), m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.24, specularIntensity: 0.8, clearcoat: 0.5, clearcoatRoughness: 0.15, side: THREE.DoubleSide, transparent: true, depthWrite: c < 0.25, emissive: 0xffffff, emissiveIntensity: 0.12 });
  m.onBeforeCompile = s => { s.uniforms.jellyClear = { value: c }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float jellyClear;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = vColor.rgb * (0.05 + 0.13 * jellyClear);').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n { float turned = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.a = mix(1.0 - jellyClear, min(1.0, 1.25 - 0.45 * jellyClear), pow(turned, 1.7)); }'); };
  m.customProgramCacheKey = () => 'armature-jelly'; m.userData.armatureLiving = `jelly ${c}`; return m;
}
