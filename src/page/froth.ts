// What is wet and has a body: froth that stands up over an edge or lies in a heap, and what runs down over whatever is in its way: milk over the side of a pan, paint down a
// wall, water over the rim of a barrel. Froth is bubbles crowded on a mound. A run follows the surfaces under it, in several strands of their own length, each thicker at its
// lower end, and stands in a pool where it comes to a level place. What is sprayed is spray.ts, and steam is vapour.ts.
import * as THREE from 'three';
import { seeded } from './geo/noise.ts';

const POOL = /\b(puddles?|pools?|flood\w*|spillage|slick)\b/, FROTH = /\b(foam\w*|froth\w*|suds|lather|scum|head of beer)\b/, RUNS = /\b(trickl\w*|dribbl\w*|spill\w*|spilt|overflow\w*|runs?|running|rivulets?|drips?|dripping|drool\w*|ooz\w*|smear\w*|leak\w*|slop\w*|streaks?)\b/, FALLS = /\b(pour\w*|stream\w*|fall(?:s|ing)?|gush\w*|cascad\w*|leak\w*|drips?|dripping|drops?|empt\w*|tip(?:s|ped|ping)?|shed\w*|trickl\w*|down)\b/;
const plain = (s: unknown): string => String(s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_\d]+/g, ' ').toLowerCase();
/** What a word for something wet means, by its kind first and then by its name: froth, what runs down, or what stands on the ground. */
export function wetly(kind: unknown, id: string): 'froth' | 'run' | 'pool' | null {
  const k = plain(kind), n = plain(id), air = /^(steam|mist|splash|water|spray|smoke|breath|liquid|milk|paint|)$/.test(k.trim()); if (/\b(wake|surf|sea|wave|waves|breaker|bow|stern|ski|hull)\b/.test(n)) return null;
  return FROTH.test(k) || (air && FROTH.test(n)) ? 'froth' : RUNS.test(k) || (air && RUNS.test(n) && !/\b(steam|vapou?r|smoke|mist|nose)\b/.test(n)) ? 'run' : POOL.test(k) || (air && POOL.test(n)) ? 'pool' : null;
}
/** Whether something thrown is not thrown up but falls from where it begins: it is called that, or it is said to end lower down. */
export const fallsDown = (kind: unknown, id: string, from: number[] | null, to: number[] | null): boolean => (!!from && !!to && from.length > 2 && to.length > 2 && from[1] > to[1] + 0.12) || (!!from && from.length > 2 && from[1] > 0.15 && FALLS.test(`${plain(kind)} ${plain(id)}`));

/** Froth: a mound as wide and as high as is said, its middle at the ground of it, hanging over a little at its foot. */
export function froth(wide: number, high: number, color: THREE.Color, seed: number): THREE.BufferGeometry {
  const r = seeded(seed * 29 + 5), P: number[] = [], N: number[] = [], C: number[] = [], U: number[] = [], I: number[] = [], f0 = [r() * 6.28, r() * 6.28, r() * 6.28], S = Math.min(wide, 2 * high), out = (a: number): number => 1 + 0.07 * Math.sin(2 * a + f0[0]) + 0.06 * Math.sin(3 * a + f0[1]) + 0.03 * Math.sin(5 * a + f0[2]);
  // Its skin at a share of the way from the middle of the top to the foot: heaped in billows that press against each other, and rolling in under itself where it hangs over.
  const billows = Array.from({ length: 34 }, (_, i) => { const u = Math.sqrt((i + 0.5) / 34), a = i * 2.39996 + f0[0]; return { x: Math.cos(a) * u * 0.47, z: Math.sin(a) * u * 0.47, w: 0.085 + 0.075 * r() ** 1.4, h: 0.6 + 0.5 * r() }; });
  const skin = (u: number, a: number): [number, number, number] => { const t = u * 2.05, q = 0.5 * out(a) * (t < 1.5708 ? Math.sin(t) ** 0.8 : Math.sin(t)), x = Math.cos(a) * q, z = Math.sin(a) * q; let up = 0; for (const w of billows) up = Math.max(up, w.h * Math.sqrt(Math.max(0, 1 - ((x - w.x) ** 2 + (z - w.z) ** 2) / (w.w * w.w)))); const y = t < 1.5708 ? Math.cos(t) ** 0.62 : 0.3 * Math.cos(t), k = 1 + 0.1 * up; return [x * k * wide, (0.74 * y + 0.3 * up * (t < 1.5708 ? 1 : 0.4)) * high, z * k * wide]; };
  const rows = 44, cols = 110, down = [0]; for (let i = 1; i <= rows; i++) { const a = skin((i - 1) / rows, 0.4), b = skin(i / rows, 0.4); down.push(down[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); } const each = 0.5 * S; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const u = i / rows, a = (6.28319 * (j % cols)) / cols, p = skin(u, a), p1 = skin(Math.min(1, u + 0.011), a), p0 = skin(Math.max(0.001, u - 0.011), a), s1 = skin(Math.max(0.02, u), a + 0.025), s0 = skin(Math.max(0.02, u), a - 0.025), A = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), B = new THREE.Vector3(s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]), n = B.cross(A).normalize(); if (n.dot(new THREE.Vector3(p[0], p[1] + 0.2 * high, p[2])) < 0) n.negate(); if (i === 0) n.set(0, 1, 0); const k = 0.8 + 0.2 * Math.max(0, n.y); P.push(...p); N.push(n.x, n.y, n.z); C.push(color.r * k, color.g * k, color.b * k); U.push((a / 6.28319) * Math.max(2, Math.round((2.9 * wide) / each)), down[i] / each); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j; I.push(a, a + 1, a + cols + 2, a, a + cols + 2, a + cols + 1); }
  // Single bubbles that are larger than the rest, in the folds between the billows and at the edge.
  for (let i = 0; i < 260; i++) { const u = Math.min(1, Math.acos(1 - 1.2 * r()) / 2.05), a = 6.28319 * r(), p = skin(u, a), s = S * (0.005 + 0.017 * r() ** 3), o = P.length / 3, m = s > 0.011 * S ? 5 : 3, k = 0.92 + 0.12 * r(); for (let e = 0; e <= m; e++) for (let f = 0; f <= 2 * m; f++) { const c = (Math.PI * e) / m, d = (Math.PI * f) / m, n = [Math.sin(c) * Math.cos(d), Math.cos(c), Math.sin(c) * Math.sin(d)], l = k * (0.86 + 0.14 * Math.max(0, n[1])); P.push(p[0] + n[0] * s, p[1] + n[1] * s * 0.8, p[2] + n[2] * s); N.push(...n); C.push(color.r * l, color.g * l, color.b * l); U.push(0.5, 0.5); } for (let e = 0; e < m; e++) for (let f = 0; f < 2 * m; f++) { const c = o + e * (2 * m + 1) + f; I.push(c, c + 1, c + 2 * m + 2, c, c + 2 * m + 2, c + 2 * m + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/** The small bubbles its skin is made of, as a relief that repeats without a seam: circles of every size pressed together, each a little dome. */
let fizz: THREE.DataTexture | null = null;
export function bubbled(): THREE.DataTexture {
  if (fizz) return fizz; const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), r = seeded(77); for (let i = 0; i < 1500; i++) { const R = 2.4 + 13 * r() ** 3.2, cx = r() * n, cy = r() * n; for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) { const q = ((x - cx) ** 2 + (y - cy) ** 2) / (R * R); if (q >= 1) continue; const o = (((y % n) + n) % n) * n + (((x % n) + n) % n); h[o] = Math.max(h[o], (0.35 + 0.65 * (R / 15)) * Math.sqrt(1 - q)); } }
  for (let i = 0; i < n * n; i++) { const v = Math.round(255 * Math.min(1, h[i])); d.set([v, v, v, 255], 4 * i); } fizz = new THREE.DataTexture(d, n, n); fizz.wrapS = fizz.wrapT = THREE.RepeatWrapping; fizz.magFilter = THREE.LinearFilter; fizz.minFilter = THREE.LinearMipmapLinearFilter; fizz.generateMipmaps = true; fizz.needsUpdate = true; return fizz;
}

type P3 = [number, number, number];
/** Where a run lies: points down over what is in its way, each with the way the surface looks there. */
export interface Course { p: P3; n: P3; /** Nothing is under it there: it falls, and draws together into a thread. */ free?: boolean }
/** One strand along its course, `w` across: a low ridge with rounded edges, broader and higher at its lower end where the drop is. */
export function strand(P: number[], N: number[], I: number[], line: Course[], w: number, seed: number): void {
  const r = seeded(seed), n = line.length; if (n < 3) return; const long: number[] = [0]; for (let i = 1; i < n; i++) long.push(long[i - 1] + Math.hypot(line[i].p[0] - line[i - 1].p[0], line[i].p[1] - line[i - 1].p[1], line[i].p[2] - line[i - 1].p[2])); const L = long[n - 1] || 1, ph = r() * 6.28, cols = 8, first = P.length / 3, loose = line.map((_, i) => { let m = 0, k = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 2); j++) { k++; if (line[j].free) m++; } return m / k; });
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)].p, b = line[Math.min(n - 1, i + 1)].p, T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), M = new THREE.Vector3(...line[i].n).normalize(), S = new THREE.Vector3().crossVectors(T, M).normalize(), u = long[i] / L, left = L - long[i], drop = Math.exp(-(((left - 0.75 * w) / (0.75 * w)) ** 2)), half = 0.5 * w * (0.72 + 0.16 * Math.sin(long[i] / w * 0.8 + ph) + 0.1 * Math.sin(long[i] / w * 2.1 + 2 * ph) + 0.45 * drop) * Math.sqrt(Math.max(0, Math.min(1, left / (0.55 * w)))) * Math.min(1, 0.6 + 4 * u) * (1 - 0.62 * loose[i]), high = Math.min(1, left / (0.4 * w)) * (w * (0.13 + 0.2 * drop) * (1 - loose[i]) + 1.1 * half * loose[i]);
    for (let j = 0; j <= cols; j++) { const e = (j / cols) * 2 - 1, lift = high * Math.sqrt(Math.max(0, 1 - e * e)), o = new THREE.Vector3(...line[i].p).addScaledVector(S, e * half).addScaledVector(M, lift + 0.0006), m = new THREE.Vector3().copy(M).multiplyScalar(Math.sqrt(Math.max(0.02, 1 - e * e))).addScaledVector(S, e * 0.9).normalize(); P.push(o.x, o.y, o.z); N.push(m.x, m.y, m.z); }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < cols; j++) { const a = first + i * (cols + 1) + j; I.push(a, a + cols + 2, a + cols + 1, a, a + 1, a + cols + 2); }
}
/** Where it stands on a level place: a pool with a rounded edge and arms. */
export function pool(P: number[], N: number[], I: number[], at: P3, wide: number, seed: number): void {
  const r = seeded(seed + 7), f = [r() * 6.28, r() * 6.28, r() * 6.28], n = 56, rows = 7, high = Math.min(0.006, 0.05 * wide), first = P.length / 3; for (let i = 0; i <= rows; i++) for (let j = 0; j < n; j++) { const a = (6.2832 * j) / n, q = i / rows, R = 0.5 * wide * (1 + 0.2 * Math.sin(2 * a + f[0]) + 0.13 * Math.sin(3 * a + f[1]) + 0.07 * Math.sin(5 * a + f[2])), u = 1 - (1 - q) ** 1.6, h = high * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.75) / 0.25) ** 2)), k = u > 0.75 ? ((u - 0.75) / 0.25) * 0.8 : 0; P.push(at[0] + Math.cos(a) * R * u, at[1] + h + 0.0008, at[2] + Math.sin(a) * R * u); const l = Math.hypot(1, k); N.push((Math.cos(a) * k) / l, 1 / l, (Math.sin(a) * k) / l); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const a = first + i * n + j, b = first + i * n + ((j + 1) % n); I.push(a, b + n, a + n, a, b, b + n); }
}
/** What it is like to look at: water lets one see through it, milk and paint do not. */
export function wet(color: THREE.Color, clear: boolean): THREE.MeshStandardMaterial {
  if (!clear) { const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.08, side: THREE.DoubleSide }); m.name = 'armature-wet'; return m; }
  // Clear water has no colour of its own to speak of: what is under it is darker for it, and what it mirrors is laid over that, all of it, brightest where one looks along it.
  const m = new THREE.MeshPhysicalMaterial({ color: color.clone().multiplyScalar(0.05), roughness: 0.05, metalness: 0, specularIntensity: 1, envMapIntensity: 1.5, side: THREE.FrontSide, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.name = 'armature-wet-clear'; return m;
}
