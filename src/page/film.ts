// One soap bubble, large enough to be looked at by itself. A film of water a few hundred millionths of a millimetre thick mirrors the light and the land about it in bands of
// colour, for the two sides of it send back their light in step for one colour and out of step for another; it is thinnest at the top, hardly seen in the middle and plain at the
// rim. It never is quite round. Many small ones that rise are flutter.ts.
import * as THREE from 'three';
import { brief, mended } from './mend.ts';
import { seeded } from './geo/noise.ts';

export interface FilmSpec { width?: number; height?: number; color?: string; /** The light that plays on it. */ lit?: string; /** 0 a hardly seen one, 1 a strong one. */ thick?: number }
export interface Film { geometry: THREE.BufferGeometry; material: THREE.Material; round: number; /** Puts the points of it, or of a copy, where they are at a moment. */ at(t: number, g?: THREE.BufferGeometry): void }
/** Whether a word is one bubble, and not a stream of them. */
export const ofBubble = (kind: unknown, id: string): boolean => { const k = String(kind ?? '').toLowerCase().replace(/[-_\d]+/g, ' ').trim(), n = id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[-_\d]+/g, ' ').trim(); return /\bbubble\b/.test(k) || (/\bbubble\b/.test(n) && (k === '' || /bubbles?|soap|film|sphere/.test(k)) && !/\bbubbles\b/.test(n)); };

export function film(where: string, spec: FilmSpec, seed: number): Film {
  const num = (what: string, x: unknown, lo: number, hi: number, d: number): number => { if (typeof x !== 'number' || !Number.isFinite(x)) return d; const v = Math.max(lo, Math.min(hi, x)); if (v !== x) mended(`${where} ${what} is from ${lo} to ${hi} and was ${brief(x)}; ${v} is used`); return v; };
  const wide = num('width', spec.width, 0.01, 40, typeof spec.height === 'number' ? spec.height : 0.3), high = num('height', spec.height, 0.01, 40, wide), strong = num('thick', spec.thick, 0, 1, 0.6), r = seeded(seed * 17 + 3), geometry = new THREE.SphereGeometry(1, 72, 48), base = Float32Array.from(geometry.getAttribute('position').array as Float32Array), turn = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28], round = 6, v = new THREE.Vector3();
  // It trembles: longer one way than the other, and the way goes round.
  const pose = (t: number, g: THREE.BufferGeometry = geometry): void => { const P = g.getAttribute('position'), a = (2 * Math.PI * t) / round; for (let i = 0; i < P.count; i++) { v.set(base[3 * i], base[3 * i + 1], base[3 * i + 2]).normalize(); const f = Math.atan2(v.z, v.x), k = 1 + 0.045 * Math.sin(2 * f + turn[0] + a) * (1 - v.y * v.y) + 0.04 * Math.sin(3 * Math.acos(v.y) + turn[1] + a) + 0.022 * Math.sin(3 * f + 2 * v.y + turn[2] - a) * (1 - v.y * v.y) + 0.018 * Math.cos(4 * v.y + 2 * f + turn[3] + 2 * a); P.setXYZ(i, (v.x * k * wide) / 2, (v.y * k * high) / 2, (v.z * k * wide) / 2); } P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); };
  const tint = new THREE.Color(spec.color ?? '#ffffff').lerp(new THREE.Color('#ffffff'), 0.45), lit = new THREE.Color(spec.lit ?? '#ffffff').lerp(new THREE.Color('#ffffff'), 0.5), m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.03, envMapIntensity: 1.25, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }); m.name = 'armature-film';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { fTint: { value: tint }, fLit: { value: lit }, fHalf: { value: high / 2 }, fStrong: { value: 0.55 + 0.9 * strong }, fSeed: { value: turn[0] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFilm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFilm = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFilm; uniform vec3 fTint, fLit; uniform float fHalf, fStrong, fSeed;
float fWave( vec3 p ) { return sin( p.x * 2.1 + 1.7 * sin( p.y * 2.3 + fSeed ) ) + 0.6 * sin( p.z * 3.7 + 2.1 * sin( p.x * 1.9 - p.y * 3.1 ) ) + 0.35 * sin( p.y * 9.0 + 3.0 * sin( p.x * 2.7 + p.z * 1.3 + fSeed ) ); }`).replace('#include <opaque_fragment>', `
  { vec3 q = vFilm / fHalf; float c = clamp( abs( dot( normalize( vViewPosition ), normal ) ), 0.0, 1.0 ), rim = pow( 1.0 - c, 2.6 ), d = mix( 620.0, 190.0, smoothstep( -1.0, 1.0, q.y ) ) + 70.0 * fWave( q * 1.3 ), inside = sqrt( 1.0 - ( 1.0 - c * c ) / 1.7689 );
    vec3 w = sin( 3.14159 * 2.66 * d * inside / vec3( 640.0, 535.0, 450.0 ) ), band = w * w, sent = outgoingLight * fTint * ( 0.22 + 1.5 * band ) * ( 0.1 + 0.62 * rim ) * fStrong; sent += fLit * band * ( 0.015 + 0.1 * rim ) * fStrong * dot( outgoingLight, vec3( 0.3, 0.5, 0.2 ) );
    // What it sends is added whole; what is behind it is dimmed a little, most at the rim.
    float a = clamp( 0.03 + 0.34 * rim + 0.7 * max( sent.r, max( sent.g, sent.b ) ), 0.0, 0.94 ); outgoingLight = sent / a; diffuseColor.a = a; }
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'armature-film'; pose(0); return { geometry, material: m, round, at: pose };
}
