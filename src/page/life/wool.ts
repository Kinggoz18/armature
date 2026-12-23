// Fleece: wool grows in curls that lie side by side like cobbles, not in hairs that lie over one another. Each is a small dome with the picture of a curl on it, lit as the ball it is, darker
// where it dips between its neighbours; so the body has the rounded, lumpy edge of a sheep and not that of a long-haired dog.
import * as THREE from 'three';
import { seeded } from '../geo/noise.ts';

let curl: THREE.DataTexture | null = null;
/** Four lots of curls side by side: strands that wind in on themselves, with an edge that is nowhere straight. */
export function curls(): THREE.DataTexture {
  if (curl) return curl; const W = 128, N = 4, px = new Uint8Array(W * N * W * 4), rnd = seeded(911);
  for (let c = 0; c < N; c++) {
    const hub = Array.from({ length: 5 }, (_, i) => ({ x: i ? 0.5 + 0.3 * Math.cos(i * 1.57 + rnd()) : 0.5, y: i ? 0.5 + 0.3 * Math.sin(i * 1.57 + rnd()) : 0.5, a: rnd() * 6.28, s: rnd() < 0.5 ? 1 : -1, r: 0.24 + 0.08 * rnd() })), wob = [rnd() * 6, rnd() * 6, rnd() * 6];
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / W; let best = 9, h = hub[0]; for (const q of hub) { const d = Math.hypot(u - q.x, v - q.y) / q.r; if (d < best) { best = d; h = q; } }
      const a = Math.atan2(v - h.y, u - h.x) * h.s + h.a, turn = Math.sin(best * 8.4 + a), fine = Math.sin(best * 41 + 3 * a), dip = Math.max(0, 1 - best ** 2 * 0.42), lit = (0.6 + 0.3 * (0.5 + 0.5 * turn) ** 0.8 + 0.07 * fine) * (0.62 + 0.38 * dip), R = Math.hypot(u - 0.5, v - 0.5) * 2, t = Math.atan2(v - 0.5, u - 0.5), edge = 0.84 + 0.06 * Math.sin(5 * t + wob[0]) + 0.05 * Math.sin(9 * t + wob[1]) + 0.03 * Math.sin(17 * t + wob[2]), i = 4 * (y * W * N + c * W + x);
      px[i] = px[i + 1] = px[i + 2] = Math.round(255 * Math.min(1, lit)); px[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (edge - R) * 14 + 0.5)));
    }
  }
  curl = new THREE.DataTexture(px, W * N, W, THREE.RGBAFormat); curl.colorSpace = THREE.NoColorSpace; curl.wrapS = curl.wrapT = THREE.ClampToEdgeWrapping; curl.minFilter = THREE.LinearMipmapLinearFilter; curl.magFilter = THREE.LinearFilter; curl.generateMipmaps = true; curl.anisotropy = 8; curl.name = 'curls'; curl.needsUpdate = true; return curl;
}
/** `bears`: how much of the wool grows at a place, 0 none to 1; `long`: how thick the fleece is, in metres. The skin under it is darkened where it bears any. */
export function woolOn(skin: THREE.BufferGeometry, bears: (p: THREE.Vector3, n: THREE.Vector3) => number, long: number, most: number, seed: number, /** Its colour, where it is not that of the skin: the wool on a black-faced sheep's crown is white. */ tint?: readonly [number, number, number]): THREE.BufferGeometry | null {
  const P = skin.getAttribute('position'), N = skin.getAttribute('normal'), K = skin.getAttribute('color') as THREE.BufferAttribute, I = skin.index!, tris = I.count / 3, rnd = seeded(seed ^ 0x2f1d), v = [0, 1, 2].map(() => new THREE.Vector3()), p = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Vector3(), sums = new Float64Array(tris); let area = 0;
  for (let t = 0; t < tris; t++) { v.forEach((q, k) => q.fromBufferAttribute(P, I.getX(3 * t + k))); p.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3); n.copy(v[1]).sub(v[0]).cross(one.copy(v[2]).sub(v[0])); const a = n.length() / 2; if (a > 1e-14) area += a * Math.max(0, Math.min(1, bears(p, n.normalize()))); sums[t] = area; } if (area < 1e-10) return null;
  // As close as cobbles: none nearer to another than half its own width.
  const size = Math.max(long * 0.62, Math.sqrt(area / most) * 0.92), gap = size * 0.86, grid = new Map<string, THREE.Vector3[]>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`, pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), c = [0, 0, 0]; let made = 0;
  for (let s = 0; s < most * 9 && made < most; s++) {
    const r = rnd() * area; let lo = 0, hi = tris - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < r) lo = m + 1; else hi = m; } let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const w = [1 - a - b, a, b]; p.set(0, 0, 0); n.set(0, 0, 0); c.fill(0);
    for (let k = 0; k < 3; k++) { const i = I.getX(3 * lo + k); p.addScaledVector(one.fromBufferAttribute(P, i), w[k]); n.addScaledVector(one.fromBufferAttribute(N, i), w[k]); c[0] += K.getX(i) * w[k]; c[1] += K.getY(i) * w[k]; c[2] += K.getZ(i) * w[k]; }
    const g = [p.x, p.y, p.z].map(q => Math.floor(q / gap)); let near = false; for (let x = -1; x < 2 && !near; x++) for (let y = -1; y < 2 && !near; y++) for (let z = -1; z < 2 && !near; z++) for (const q of grid.get(key(g[0] + x, g[1] + y, g[2] + z)) ?? []) if (q.distanceToSquared(p) < gap * gap) { near = true; break; } if (near) continue; const k0 = key(g[0], g[1], g[2]); (grid.get(k0) ?? grid.set(k0, []).get(k0)!).push(p.clone()); made++;
    if (tint) for (let k = 0; k < 3; k++) c[k] = tint[k]; n.normalize(); const full = Math.max(0.35, Math.min(1, bears(p, n))), R = size * (0.86 + 0.3 * rnd()) * (0.6 + 0.4 * full), high = long * full * (0.5 + 0.34 * rnd()), spin = rnd() * 6.2832, tone = 0.93 + 0.14 * rnd(), cell = Math.floor(rnd() * 4), first = pos.length / 3; one.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.55); const up = n.clone().add(one).normalize(); X.crossVectors(up, Math.abs(up.y) > 0.9 ? one.set(1, 0, 0) : one.set(0, 1, 0)).normalize(); Y.crossVectors(up, X); const cs = Math.cos(spin), sn = Math.sin(spin);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const e = x - 1, f = y - 1, u = e * cs - f * sn, q = e * sn + f * cs, d = Math.min(1.42, Math.hypot(e, f)), lift = high + R * (0.42 - 0.46 * d * d); pos.push(...[0, 1, 2].map(k => p.getComponent(k) + (X.getComponent(k) * u + Y.getComponent(k) * q) * R + up.getComponent(k) * lift)); one.copy(up).addScaledVector(X, u * 0.62).addScaledVector(Y, q * 0.62).normalize(); nor.push(one.x, one.y, one.z); const sh = tone * (1.1 - 0.2 * d); col.push(c[0] * sh, c[1] * sh, c[2] * sh); uv.push((cell + 0.02 + (0.96 * x) / 2) / 4, 0.02 + (0.96 * y) / 2); }
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = first + j * 3 + i; idx.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  }
  if (!idx.length) return null; for (let i = 0; i < P.count; i++) { const q = Math.max(0, Math.min(1, bears(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i)))), k = 1 - 0.42 * q; K.setXYZ(i, K.getX(i) * k, K.getY(i) * k, K.getZ(i) * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
