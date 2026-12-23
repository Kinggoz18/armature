// Seeded noise for geo.displace and sdf.displace. ImprovedNoise is a fixed
// table, so it repeats; the seed moves where each octave samples it. Math.random is never read:
// its order of calls would tie the result to everything else a program did.
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

/** The generator the determinism shim uses for Math.random, as a value of its own. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const perlin = new ImprovedNoise();
/** Fractal noise in about -1 to 1: `octaves` layers, each twice as fine and half as strong. */
export function fbm(seed: number, octaves: number): (x: number, y: number, z: number) => number {
  const next = seeded(seed), shift: number[] = []; let norm = 0;
  for (let o = 0; o < octaves; o++) { shift.push(next() * 256, next() * 256, next() * 256); norm += 0.5 ** o; }
  return (x, y, z) => {
    let v = 0, f = 1, a = 1;
    for (let o = 0; o < octaves; o++) { v += a * perlin.noise(x * f + shift[3 * o], y * f + shift[3 * o + 1], z * f + shift[3 * o + 2]); f *= 2; a *= 0.5; }
    return v / norm;
  };
}
