// What stands behind a bird on a branch when nobody said: leaves, some way off and out of focus, as they are in every photograph of one.
// Far out of focus a leaf is a disc of its own colour, and a gap with the sky in it a bright one. A few thousand of them are laid over each
// other here on the inside of a ball: deep ones first, then those the sun is on, then the gaps, in the light of the hour and the colours of
// the season. It keeps off no light and throws no shadow.
import * as THREE from 'three';
import { chance, clamp, deg, lerp, mixed, smooth, type RGB } from './words.ts';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** Light on a leaf, light in the shade, and a gap with the sky behind it. */
const HOURS: Record<string, [RGB, RGB, RGB]> = { morning: [[1.08, 1, 0.76], [0.34, 0.42, 0.4], [1, 0.96, 0.84]], day: [[1.02, 1, 0.84], [0.36, 0.44, 0.38], [0.94, 0.98, 1]], golden: [[1.28, 0.94, 0.52], [0.36, 0.34, 0.28], [1.15, 0.88, 0.58]], dusk: [[0.62, 0.52, 0.56], [0.2, 0.22, 0.3], [0.86, 0.64, 0.62]], overcast: [[0.76, 0.81, 0.76], [0.42, 0.48, 0.46], [0.86, 0.9, 0.92]], night: [[0.12, 0.16, 0.24], [0.04, 0.055, 0.09], [0.3, 0.38, 0.55]] };
const LEAVES: Record<Season, RGB[]> = { spring: [[0.44, 0.57, 0.27], [0.58, 0.68, 0.38], [0.33, 0.46, 0.23]], summer: [[0.3, 0.42, 0.2], [0.44, 0.54, 0.27], [0.21, 0.33, 0.18]], autumn: [[0.62, 0.42, 0.18], [0.7, 0.56, 0.26], [0.42, 0.28, 0.16]], winter: [[0.5, 0.46, 0.43], [0.66, 0.66, 0.67], [0.36, 0.34, 0.34]] };

/** `own`: colours of the leaves or flowers that are on the branch itself; what is behind has something of them. */
export function leavesBehind(o: { time: string; azimuth: number; season: Season; own: RGB[]; seed: number; radius: number }): THREE.Mesh {
  const W = 2048, H = 860, D = new Float32Array(W * H * 3), [lit, shade, sky] = HOURS[o.time] ?? HOURS.day, kinds = [...LEAVES[o.season], ...o.own], bare = o.season === 'winter', sunX = ((o.azimuth / 360 + 0.5) % 1 + 1) % 1, times = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], near = (x: number) => { const d = Math.abs(x - sunX); return Math.min(d, 1 - d); };
  // From the ground, dark, up into the light of the crowns.
  const low: RGB = times(mixed(kinds[2], [0.2, 0.15, 0.1], 0.45), shade), high: RGB = times(mixed(kinds[0], [0.8, 0.85, 0.7], bare ? 0.6 : 0.2), mixed(shade, lit, 0.4)); const warm = Float32Array.from({ length: W }, (_, i) => 1 + 0.3 * smooth(0.25, 0, near(i / W))); for (let j = 0; j < H; j++) { const f = smooth(0.12, 0.9, j / (H - 1)), a = lerp(low[0], high[0], f), b = lerp(low[1], high[1], f), c = lerp(low[2], high[2], f); for (let i = 0; i < W; i++) { const k = warm[i], p = 3 * (j * W + i); D[p] = a * k; D[p + 1] = b * k; D[p + 2] = c * k; } }
  // One disc: even within, soft at its edge, a little brighter at its rim. There are thousands, so how it falls off is looked up by the square of how far out a dot is.
  const N = 512, soft = Float32Array.from({ length: N + 1 }, (_, i) => smooth(1, 0.55, Math.sqrt(i / N))), edge = Float32Array.from({ length: N + 1 }, (_, i) => smooth(0.4, 0.8, Math.sqrt(i / N)));
  const disc = (u: number, v: number, size: number, c: RGB, a: number, rim = 0): void => {
    const r = size * W, cx = u * W, cy = v * H, y0 = Math.max(0, Math.ceil(cy - r)), y1 = Math.min(H - 1, Math.floor(cy + r)), wide = 1 / Math.max(0.35, Math.cos((v - 0.5) * 2.4)), per = N / (r * r), [c0, c1, c2] = c;
    for (let y = y0; y <= y1; y++) { const dy = y - cy, half = Math.sqrt(Math.max(0, r * r - dy * dy)) * wide, x1 = Math.floor(cx + half), row = y * W; for (let x = Math.ceil(cx - half); x <= x1; x++) { const dx = (x - cx) / wide, q = Math.min(N, ((dx * dx + dy * dy) * per) | 0), k = a * soft[q] * (1 + rim * edge[q]), p = 3 * (row + (x & (W - 1))); D[p] += (c0 - D[p]) * k; D[p + 1] += (c1 - D[p + 1]) * k; D[p + 2] += (c2 - D[p + 2]) * k; } }
  };
  const h = (i: number, k: number) => chance(i * 13 + k, o.seed + 17), leaf = (i: number): RGB => { const c = kinds[Math.floor(h(i, 1) * kinds.length)]; return [c[0] * lerp(0.82, 1.2, h(i, 2)), c[1] * lerp(0.86, 1.14, h(i, 2)), c[2] * lerp(0.8, 1.2, h(i, 3))]; };
  // Masses in the shade, and stems between them.
  for (let i = 0; i < 520; i++) disc(h(i, 4), lerp(0.05, 1, h(i, 5)), lerp(0.014, 0.04, h(i, 6)), times(leaf(i), mixed(shade, lit, 0.2 * h(i, 7))), 0.3);
  for (let i = 0; i < 17; i++) { const u = h(i, 8), w = lerp(0.004, 0.011, h(i, 9)), lean = (h(i, 10) - 0.5) * 0.1, c = times(bare ? [0.42, 0.38, 0.36] : [0.34, 0.28, 0.22], mixed(shade, lit, 0.25)); for (let q = 0; q < 90; q++) disc(u + lean * (q / 90), 0.05 + 0.94 * (q / 90), w * (1.2 - 0.6 * (q / 90)), c, 0.14); }
  // Leaves the light is on: more of them towards the sun, and higher up.
  for (let i = 0; i < (bare ? 900 : 3600); i++) { const u = h(i, 11), v = lerp(0.12, 1, h(i, 12) ** 0.8), sun = smooth(0.42, 0.05, near(u)), k = clamp(0.18 + 0.5 * v + 0.45 * sun - 0.35 * h(i, 13)); disc(u, v, lerp(0.0035, 0.0105, h(i, 14) ** 1.6), times(leaf(i + 900), mixed(shade, lit, k).map(x => x * (1 + 0.4 * k)) as RGB), lerp(0.12, 0.34, h(i, 15)), 0.1); }
  // Gaps with the sky in them, in clusters.
  for (let i = 0; i < (bare ? 380 : 230); i++) { const g = Math.floor(h(i, 16) * 26), u = h(g, 17) + (h(i, 18) - 0.5) * 0.1, v = clamp(lerp(0.5, 0.95, h(g, 19)) + (h(i, 20) - 0.5) * 0.26, 0.3, 1), sun = smooth(0.4, 0, near(((u % 1) + 1) % 1)); disc(u, v, lerp(0.0028, 0.0072, h(i, 21)), times(sky, [1 + 0.35 * sun, 1 + 0.28 * sun, 1 + 0.1 * sun]), lerp(0.08, 0.36, h(i, 22)) * (0.65 + 0.55 * sun), 0.2); }
  const px = new Uint8Array(W * H * 4); for (let i = 0, p = 0, q = 0; i < W * H; i++, p += 4, q += 3) { px[p] = Math.min(1, D[q]) * 255; px[p + 1] = Math.min(1, D[q + 1]) * 255; px[p + 2] = Math.min(1, D[q + 2]) * 255; px[p + 3] = 255; } const t = new THREE.DataTexture(px, W, H); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  // A ball seen from inside: once round it, and from well under the bird to over its head.
  const g = new THREE.SphereGeometry(o.radius, 64, 40), P = g.getAttribute('position'), U = g.getAttribute('uv'); for (let i = 0; i < P.count; i++) { const e = Math.asin(clamp(P.getY(i) / o.radius, -1, 1)); U.setXY(i, 1 - U.getX(i), clamp((e / deg(1) + 58) / 116)); } const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })); m.name = 'leaves-behind'; m.castShadow = m.receiveShadow = false; return m;
}
