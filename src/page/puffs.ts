// Rings of smoke: blown one after the other from a mouth or a pipe, each a soft hoop that grows as it goes and thins out, tilted a little more than the last. A hoop is drawn as a
// tube that is thick where one looks through the middle of it and nothing at its edge, so that it has no outline. Smoke that only rises is vapour.ts.
import * as THREE from 'three';
import { seeded } from './geo/noise.ts';

/** Whether a word, or a name where the word is only smoke, means rings. */
export const ofRings = (kind: unknown, id: string): boolean => /\brings?\b/.test(`${String(kind ?? '')} ${id}`.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').toLowerCase()) && (kind === undefined || /smoke|steam|breath|mist|vapou?r|rings?|puff/i.test(String(kind)));
export interface RingsSpec { /** Where the first is blown from. */ at: number[]; /** How wide the last of them is, how high they rise, how far they go to the right (and nearer). */ width?: number; height?: number; drift?: number | number[]; thick?: number; color?: string }

export function smokeRings(spec: RingsSpec, seed: number): THREE.BufferGeometry {
  const wide = Math.max(0.05, spec.width ?? 0.3), high = spec.height ?? 0.5, go = typeof spec.drift === 'number' ? [spec.drift, 0] : Array.isArray(spec.drift) ? [Number(spec.drift[0]) || 0, Number(spec.drift[spec.drift.length - 1]) || 0] : [0.35, 0.1], r = seeded(seed + 41), n = 4, P: number[] = [], N: number[] = [], A: number[] = [], I: number[] = [];
  // Out level at first and then up, each further than the one that was blown after it.
  const far = Math.max(Math.hypot(go[0], go[1]), 0.75 * high), l = Math.hypot(go[0], go[1]) || 1, way = go[0] || go[1] ? [go[0] / l, go[1] / l] : [0.95, 0.3], spot = (u: number): THREE.Vector3 => new THREE.Vector3(way[0] * far * u ** 0.75, high * u ** 1.7, way[1] * far * u ** 0.75);
  for (let i = 0; i < n; i++) {
    const u = 0.16 + (0.84 * (i + 0.15 * r())) / (n - 1), c = spot(u), on = spot(u + 0.05).sub(spot(u - 0.05)).normalize(), S = new THREE.Vector3().crossVectors(on, new THREE.Vector3(0, 1, 0)).normalize(), T = new THREE.Vector3().crossVectors(S, on).normalize().applyAxisAngle(S, 0.5 * (r() - 0.5)), R = 0.5 * wide * (0.34 + 0.66 * u), w0 = 0.21 * R * (0.8 + 0.6 * u), ph = r() * 6.28, m = 56, k = 12, first = P.length / 3, most = (1 - 0.62 * u) * (0.8 + 0.4 * r());
    for (let a = 0; a <= m; a++) for (let b = 0; b <= k; b++) { const q = (2 * Math.PI * a) / m, e = (2 * Math.PI * b) / k, rr = R * (1 + 0.05 * Math.sin(2 * q + ph) + 0.03 * Math.sin(5 * q - ph)), w = w0 * (1 + 0.3 * Math.sin(3 * q + ph) + 0.16 * Math.sin(7 * q)), out = new THREE.Vector3().addScaledVector(S, Math.cos(q)).addScaledVector(T, Math.sin(q)), side = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(on, Math.sin(e)), p = c.clone().addScaledVector(out, rr).addScaledVector(side, w).addScaledVector(on, 0.12 * R * Math.sin(2 * q + 2 * ph)); P.push(p.x, p.y, p.z); N.push(side.x, side.y, side.z); A.push(most * (0.75 + 0.25 * Math.sin(4 * q + ph))); }
    for (let a = 0; a < m; a++) for (let b = 0; b < k; b++) { const o = first + a * (k + 1) + b; I.push(o, o + 1, o + k + 2, o, o + k + 2, o + k + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('puff', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return g;
}
export function ringSkin(color: string | undefined, thick: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color ?? '#dfe1e3'), roughness: 1, metalness: 0, transparent: true, opacity: Math.min(1, 0.45 + 0.6 * thick), depthWrite: false, side: THREE.FrontSide }); m.name = 'armature-rings'; m.emissive.copy(m.color).multiplyScalar(0.12);
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float puff; varying float vPuff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPuff = puff;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPuff;').replace('#include <opaque_fragment>', 'diffuseColor.a *= vPuff * pow( clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 2.2 );\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'armature-rings'; return m;
}
