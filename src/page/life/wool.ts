// Fleece: wool grows in small crimped locks that stand side by side and hide one another's feet, not in hairs that lie over one another. A lumpy layer close over the skin keeps the fleece
// whole, so that nothing shows through it, and small domes with the crimp drawn on them make its surface and its edge; so the body has the rounded, woolly edge of a sheep and not that
// of a long-haired dog.
import * as THREE from 'three';
import { seeded } from '../geo/noise.ts';

let curl: THREE.DataTexture | null = null;
/** Four locks side by side: many short bent fibres, lighter and darker, with an edge that is nowhere straight. */
export function curls(): THREE.DataTexture {
  if (curl) return curl; const W = 128, N = 4, px = new Uint8Array(W * N * W * 4), rnd = seeded(911);
  for (let c = 0; c < N; c++) {
    const lit = new Float64Array(W * W).fill(0.8), wob = [rnd() * 6, rnd() * 6, rnd() * 6];
    // Each fibre a part of a small ring: its shadow below it first, then its lit side.
    for (let k = 0; k < 90; k++) {
      const hx = W * (0.1 + 0.8 * rnd()), hy = W * (0.1 + 0.8 * rnd()), r = W * (0.05 + 0.07 * rnd()), from = rnd() * 6.283, span = 2.5 + 2.5 * rnd(), tone = 0.9 + 0.14 * rnd();
      for (const [dy, t, wide] of [[-2.5, 0.6, 2.2], [0, tone, 1.7]]) for (let i = 0; i <= 40; i++) {
        const a = from + (span * i) / 40, x = hx + r * Math.cos(a), y = hy + r * Math.sin(a) + dy;
        for (let v = Math.max(0, Math.floor(y - wide)); v <= Math.min(W - 1, y + wide); v++) for (let u = Math.max(0, Math.floor(x - wide)); u <= Math.min(W - 1, x + wide); u++) { const q = Math.max(0, Math.min(1, wide - Math.hypot(u - x, v - y))); lit[v * W + u] += (t - lit[v * W + u]) * q; }
      }
    }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / W, R = Math.hypot(u - 0.5, v - 0.5) * 2, t = Math.atan2(v - 0.5, u - 0.5), edge = 0.84 + 0.06 * Math.sin(5 * t + wob[0]) + 0.05 * Math.sin(9 * t + wob[1]) + 0.04 * Math.sin(19 * t + wob[2]), i = 4 * (y * W * N + c * W + x);
      px[i] = px[i + 1] = px[i + 2] = Math.round(255 * Math.min(1, lit[y * W + x])); px[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (edge - R) * 14 + 0.5)));
    }
  }
  curl = new THREE.DataTexture(px, W * N, W, THREE.RGBAFormat); curl.colorSpace = THREE.NoColorSpace; curl.wrapS = curl.wrapT = THREE.ClampToEdgeWrapping; curl.minFilter = THREE.LinearMipmapLinearFilter; curl.magFilter = THREE.LinearFilter; curl.generateMipmaps = true; curl.anisotropy = 8; curl.name = 'curls'; curl.needsUpdate = true; return curl;
}
/** `bears`: how much of the wool grows at a place, 0 none to 1; `long`: how thick the fleece is, in metres. The skin under it is darkened where it bears any.
 * `covered` is given 1 for every vertex of the skin the fleece hides, where nothing else need grow. */
export function woolOn(skin: THREE.BufferGeometry, bears: (p: THREE.Vector3, n: THREE.Vector3) => number, long: number, most: number, seed: number, /** Its colour, where it is not that of the skin: the wool on a black-faced sheep's crown is white. */ tint?: readonly [number, number, number], covered?: Float32Array): THREE.BufferGeometry | null {
  const P = skin.getAttribute('position'), N = skin.getAttribute('normal'), K = skin.getAttribute('color') as THREE.BufferAttribute, I = skin.index!, tris = I.count / 3, rnd = seeded(seed ^ 0x2f1d), v = [0, 1, 2].map(() => new THREE.Vector3()), p = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Vector3(), sums = new Float64Array(tris); let area = 0;
  const at = new Float32Array(P.count); for (let i = 0; i < P.count; i++) at[i] = Math.max(0, Math.min(1, bears(p.fromBufferAttribute(P, i), n.fromBufferAttribute(N, i))));
  for (let t = 0; t < tris; t++) { v.forEach((q, k) => q.fromBufferAttribute(P, I.getX(3 * t + k))); p.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3); n.copy(v[1]).sub(v[0]).cross(one.copy(v[2]).sub(v[0])); const a = n.length() / 2; if (a > 1e-14) area += a * Math.max(0, Math.min(1, bears(p, n.normalize()))); sums[t] = area; } if (area < 1e-10) return null;
  // As close as cobbles: none nearer to another than half its own width.
  const size = Math.max(long * 0.22, Math.sqrt(area / most) * 0.95), gap = size * 0.8, deep = long * 0.42;
  // The fleece stands in soft lumps, each a lock: how high it is over a place of the skin, 0 to 1.
  const wide = size * 2.6, spot = (x: number, y: number, z: number, k: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 53.3) * 43758.5453; return h - Math.floor(h); }, lump = (q: THREE.Vector3): number => { const x = q.x / wide, y = q.y / wide, z = q.z / wide, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) d = Math.min(d, Math.hypot(X + i + spot(X + i, Y + j, Z + k, 1) - x, Y + j + spot(X + i, Y + j, Z + k, 2) - y, Z + k + spot(X + i, Y + j, Z + k, 3) - z)); return Math.max(0, 1 - d * d * 1.3); };
  const rise = (q: THREE.Vector3, full: number, l: number) => deep * Math.min(1, full * 1.4) * (0.62 + 0.55 * l);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  // The layer under the locks: the skin itself, raised.
  const under = new Int32Array(P.count).fill(-1), layer: number[] = [], shade: number[] = [], faces: number[] = [];
  for (let t = 0; t < tris; t++) {
    const ids = [I.getX(3 * t), I.getX(3 * t + 1), I.getX(3 * t + 2)]; if (ids.some(i => at[i] < 0.12)) continue;
    for (const i of ids) { if (under[i] < 0) { p.fromBufferAttribute(P, i); const l = lump(p); n.fromBufferAttribute(N, i); p.addScaledVector(n, rise(p, at[i], l)); under[i] = layer.length / 3; layer.push(p.x, p.y, p.z); const sh = 0.8 + 0.28 * l; for (let k = 0; k < 3; k++) shade.push((tint ? tint[k] : K.getComponent(i, k)) * sh); if (covered && at[i] > 0.5) covered[i] = 1; } faces.push(under[i]); }
  }
  if (faces.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(layer, 3)); g.setIndex(faces); g.computeVertexNormals(); const q = g.getAttribute('normal').array;
    for (let i = 0; i < layer.length; i += 3) { pos.push(layer[i], layer[i + 1], layer[i + 2]); nor.push(q[i], q[i + 1], q[i + 2]); col.push(shade[i], shade[i + 1], shade[i + 2]); uv.push(0.125, 0.5); } for (const i of faces) idx.push(i);
  }
  const grid = new Map<string, THREE.Vector3[]>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`, X = new THREE.Vector3(), Y = new THREE.Vector3(), c = [0, 0, 0]; let made = 0;
  for (let s = 0; s < most * 9 && made < most; s++) {
    const r = rnd() * area; let lo = 0, hi = tris - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < r) lo = m + 1; else hi = m; } let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const w = [1 - a - b, a, b]; p.set(0, 0, 0); n.set(0, 0, 0); c.fill(0);
    for (let k = 0; k < 3; k++) { const i = I.getX(3 * lo + k); p.addScaledVector(one.fromBufferAttribute(P, i), w[k]); n.addScaledVector(one.fromBufferAttribute(N, i), w[k]); c[0] += K.getX(i) * w[k]; c[1] += K.getY(i) * w[k]; c[2] += K.getZ(i) * w[k]; }
    const g = [p.x, p.y, p.z].map(q => Math.floor(q / gap)); let near = false; for (let x = -1; x < 2 && !near; x++) for (let y = -1; y < 2 && !near; y++) for (let z = -1; z < 2 && !near; z++) for (const q of grid.get(key(g[0] + x, g[1] + y, g[2] + z)) ?? []) if (q.distanceToSquared(p) < gap * gap) { near = true; break; } if (near) continue; const k0 = key(g[0], g[1], g[2]); (grid.get(k0) ?? grid.set(k0, []).get(k0)!).push(p.clone()); made++;
    if (tint) for (let k = 0; k < 3; k++) c[k] = tint[k]; n.normalize(); const full = Math.max(0, Math.min(1, bears(p, n))); if (full < 0.12) continue;
    const l = lump(p), R = size * (0.85 + 0.35 * rnd()) * (0.6 + 0.4 * full), spin = rnd() * 6.2832, tone = 0.88 + 0.22 * rnd(), cell = Math.floor(rnd() * 4), first = pos.length / 3; p.addScaledVector(n, rise(p, full, l)); one.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.3); const up = n.clone().add(one).normalize(); X.crossVectors(up, Math.abs(up.y) > 0.9 ? one.set(1, 0, 0) : one.set(0, 1, 0)).normalize(); Y.crossVectors(up, X); const cs = Math.cos(spin), sn = Math.sin(spin);
    for (const [e, f] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = (e * cs - f * sn) * R, y = (e * sn + f * cs) * R, high = R * (e || f ? -0.12 : 0.45); pos.push(...[0, 1, 2].map(k => p.getComponent(k) + X.getComponent(k) * x + Y.getComponent(k) * y + up.getComponent(k) * high));
      one.copy(up).addScaledVector(X, (x / R) * 0.45).addScaledVector(Y, (y / R) * 0.45).normalize(); nor.push(one.x, one.y, one.z); const sh = tone * (0.8 + 0.28 * l) * (e || f ? 0.94 : 1.06); col.push(c[0] * sh, c[1] * sh, c[2] * sh); uv.push((cell + 0.5 + 0.48 * e) / 4, 0.5 + 0.48 * f);
    }
    for (let k = 0; k < 4; k++) idx.push(first, first + 1 + k, first + 1 + ((k + 1) % 4));
  }
  if (!idx.length) return null; for (let i = 0; i < P.count; i++) { const k = 1 - 0.42 * at[i]; K.setXYZ(i, K.getX(i) * k, K.getY(i) * k, K.getZ(i) * k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
