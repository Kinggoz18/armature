// Coats: what grows on a skin. A form with a hair or feather surface was painted with a picture of hair, and read as a toy at any
// distance; what makes an animal look alive is thousands of strands that follow the body, and no small model writes those. Here the skin
// itself says how they lie: they run away from the front of the animal, over the head, down the neck, along the back and down the legs
// (the way the distance grows, walked along the skin), are short on the face and on thin limbs and long on the trunk, and have the colour
// the skin has where they stand. Any form will do; nothing here knows what animal it is.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { fail, geometry, int, num, options, vec3 } from './check.ts';
import { seeded } from './noise.ts';

/** `hair` is a short, close coat: flat strokes that lie on the skin and have its colour, so that light runs over the body as it does over a horse. */
export type CoatKind = 'fur' | 'hair' | 'feathers';
export interface CoatOptions {
  /** Longest strand, in metres (default: from how thick the body is). */
  length?: number;
  /** How many strands (default: from the area and the length, at most 60,000). */
  count?: number;
  /** How far they stand off the skin, 0 (flat) to 1. */
  lift?: number;
  /** Where the coat runs from: the nose or the bill (default: the foremost point, +Z). */
  from?: [number, number, number];
  /** How much the tones differ from strand to strand, 0 to 1. */
  vary?: number;
  /** Places without a coat, such as round an eye: a middle and a radius each. */
  bare?: { at: [number, number, number]; r: number }[];
  /** As long where it begins as elsewhere: for a body whose head has a coat of its own. */
  even?: boolean;
  /** How far from its beginning it is at its full length, as a share of the way to the far end (default 0.26): a face is short-haired up to the cheeks. */
  face?: number;
  /** Each stroke a strip with a whole tuft of fine hairs drawn on it (life/sleek.ts has the picture), and not one hair as broad as a ribbon. */
  tufts?: boolean;
  /** At a vertex of the skin 1 where nothing grows, as in the hollow of an ear. */
  none?: Float32Array;
  /** At a vertex of the skin, how much longer the hair is there than elsewhere: 1 as long. */
  longer?: Float32Array;
  /** How long the coat is for its wearer: 0 sleek, 1 shaggy (default: from the length and how thick the body is). */
  shag?: number;
  /** The colour of the markings at a place on the skin, asked for where each hair is: taken from the corners of the skin's triangles, a spot was a smear. */
  paint?: (p: THREE.Vector3, n: THREE.Vector3) => [number, number, number];
}
/** How the form under a marked coat is shaded, per vertex: kept beside the geometry and not in its userData, which an exported file would carry. */
export const shadingOf = new WeakMap<THREE.BufferGeometry, Float32Array>();
const KNOWN = ['length', 'count', 'lift', 'from', 'vary', 'bare', 'even', 'face', 'tufts', 'shag', 'none', 'longer', 'paint'];
const MOST = 60_000;

/** The nearest first, for the walk over the skin. */
class Heap {
  private readonly ids: number[] = []; private readonly keys: Float64Array;
  constructor(keys: Float64Array) { this.keys = keys; }
  get size(): number { return this.ids.length; }
  push(id: number): void { const a = this.ids, k = this.keys; a.push(id); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (k[a[p]] <= k[a[i]]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop(): number { const a = this.ids, k = this.keys, top = a[0], last = a.pop()!; if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && k[a[l]] < k[a[m]]) m = l; if (r < a.length && k[a[r]] < k[a[m]]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

/** How a coat lies on a skin: at every vertex which way it runs, how far that is from where it begins, and how thick the body is there. */
export interface Lie { flow: Float32Array; away: Float64Array; furthest: number; thick: Float32Array; broad: number; /** The skin, to feel along. */ skin: MeshBVH }
export function lieOf(g: THREE.BufferGeometry, from?: [number, number, number]): Lie {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), I = g.index!.array, n = P.count, tris = I.length / 3;
  // Vertices in one place are one vertex: a seam in the mesh would stop the walk.
  const same = new Map<string, number>(), id = new Int32Array(n); for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`, h = same.get(k); if (h === undefined) { same.set(k, i); id[i] = i; } else id[i] = h; }
  const degree = new Int32Array(n + 1); for (let t = 0; t < I.length; t++) degree[id[I[t]] + 1] += 2; for (let i = 0; i < n; i++) degree[i + 1] += degree[i];
  const next = new Int32Array(degree[n]), fill = degree.slice(0, n); for (let t = 0; t < tris; t++) for (let e = 0; e < 3; e++) { const a = id[I[3 * t + e]], b = id[I[3 * t + (e + 1) % 3]], c = id[I[3 * t + (e + 2) % 3]]; next[fill[a]++] = b; next[fill[a]++] = c; }
  const start = from ?? null; let source = 0, best = Infinity; for (let i = 0; i < n; i++) { const v = start ? Math.hypot(P.getX(i) - start[0], P.getY(i) - start[1], P.getZ(i) - start[2]) : -P.getZ(i); if (v < best) { best = v; source = id[i]; } }
  const away = new Float64Array(n).fill(Infinity), heap = new Heap(away), done = new Uint8Array(n); away[source] = 0; heap.push(source); let furthest = 0;
  while (heap.size) { const a = heap.pop(); if (done[a]) continue; done[a] = 1; furthest = Math.max(furthest, away[a]); const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a); for (let e = degree[a]; e < degree[a + 1]; e++) { const b = next[e], d = away[a] + Math.hypot(P.getX(b) - ax, P.getY(b) - ay, P.getZ(b) - az); if (d < away[b] - 1e-12) { away[b] = d; heap.push(b); } } }
  // Pieces that hang on nothing: straight away from the start.
  const sx = P.getX(source), sy = P.getY(source), sz = P.getZ(source); for (let i = 0; i < n; i++) { if (id[i] !== i) continue; if (!Number.isFinite(away[i])) away[i] = Math.hypot(P.getX(i) - sx, P.getY(i) - sy, P.getZ(i) - sz) * 1.15; }
  for (let i = 0; i < n; i++) away[i] = away[id[i]];
  let flow = new Float32Array(3 * n); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), m = new THREE.Vector3(), d = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    const i = I[3 * t], j = I[3 * t + 1], k = I[3 * t + 2]; a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, j); c.fromBufferAttribute(P, k); u.subVectors(b, a); v.subVectors(c, a); m.crossVectors(u, v); const area2 = m.lengthSq(); if (area2 < 1e-24) continue;
    // The slope of the distance over this triangle.
    d.set(0, 0, 0); d.addScaledVector(w.subVectors(c, b).cross(m).negate(), away[i]); d.addScaledVector(w.subVectors(a, c).cross(m).negate(), away[j]); d.addScaledVector(w.subVectors(b, a).cross(m).negate(), away[k]); d.multiplyScalar(1 / area2); const s = Math.sqrt(area2); for (const q of [id[i], id[j], id[k]]) { flow[3 * q] += d.x * s; flow[3 * q + 1] += d.y * s; flow[3 * q + 2] += d.z * s; }
  }
  const level = (f: Float32Array, weight: boolean) => { for (let i = 0; i < n; i++) { if (id[i] !== i) continue; m.fromBufferAttribute(N, i); d.set(f[3 * i], f[3 * i + 1], f[3 * i + 2]); if (weight) d.normalize().add(w.set(0, -0.34, 0)); d.addScaledVector(m, -d.dot(m)); if (d.lengthSq() < 1e-12) d.set(0, -1, 0).addScaledVector(m, m.y); d.normalize(); f[3 * i] = d.x; f[3 * i + 1] = d.y; f[3 * i + 2] = d.z; } };
  level(flow, true);
  for (let pass = 0; pass < 10; pass++) { const f = new Float32Array(3 * n); for (let i = 0; i < n; i++) { if (id[i] !== i) continue; let x = flow[3 * i] * 2, y = flow[3 * i + 1] * 2, z = flow[3 * i + 2] * 2; for (let e = degree[i]; e < degree[i + 1]; e++) { const q = 3 * next[e]; x += flow[q]; y += flow[q + 1]; z += flow[q + 2]; } f[3 * i] = x; f[3 * i + 1] = y; f[3 * i + 2] = z; } level(f, false); flow = f; }
  for (let i = 0; i < n; i++) if (id[i] !== i) for (let k = 0; k < 3; k++) flow[3 * i + k] = flow[3 * id[i] + k];
  // How thick the body is under each place: straight through to the other side.
  const bvh = new MeshBVH(g.clone().setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1))), ray = new THREE.Ray(), size = new THREE.Box3().setFromBufferAttribute(P as THREE.BufferAttribute).getSize(w).length(); let thick = new Float32Array(n);
  for (let i = 0; i < n; i++) { if (id[i] !== i) continue; m.fromBufferAttribute(N, i); ray.origin.fromBufferAttribute(P, i).addScaledVector(m, -size * 1e-4); ray.direction.copy(m).negate(); const hit = bvh.raycastFirst(ray, THREE.DoubleSide); thick[i] = hit ? Math.min(hit.distance, size) : size * 0.05; }
  for (let pass = 0; pass < 6; pass++) { const f = new Float32Array(n); for (let i = 0; i < n; i++) { if (id[i] !== i) continue; let s = thick[i] * 2, k = 2; for (let e = degree[i]; e < degree[i + 1]; e++) { s += thick[next[e]]; k++; } f[i] = s / k; } thick = f; }
  for (let i = 0; i < n; i++) thick[i] = thick[id[i]];
  const all = Array.from(thick).sort((p, q) => p - q); return { flow, away, furthest: furthest || 1, thick, broad: all[Math.floor(all.length * 0.85)], skin: bvh };
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The coat itself, as one geometry in the colours of the skin. */
export function coat(target: THREE.BufferGeometry, kind: CoatKind, opts: CoatOptions, seed: number, where = 'geo.coat'): THREE.BufferGeometry {
  options(where, opts as Record<string, unknown>, KNOWN); const g = target.index ? target : (() => { const c = target.clone(); c.setIndex(Array.from({ length: c.getAttribute('position').count }, (_, i) => i)); return c; })();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const from = opts.from === undefined ? undefined : vec3(where, 'from', opts.from) as [number, number, number], lie = lieOf(g, from), P = g.getAttribute('position'), N = g.getAttribute('normal'), K = g.getAttribute('color'), I = g.index!.array, feathers = kind === 'feathers', close = kind === 'hair';
  // The skin under a close coat keeps which way it lies: its own grain runs that way (life/sleek.ts).
  if (!feathers && g === target) g.setAttribute('lie', new THREE.BufferAttribute(Float32Array.from(lie.flow), 3));
  const longest = opts.length === undefined ? lie.broad * (feathers ? 0.24 : close ? 0.05 : 0.2) : num(where, 'length', opts.length, 1e-4, 5), lift = opts.lift === undefined ? (feathers ? 0.1 : close ? 0.03 : 0.3) : num(where, 'lift', opts.lift, 0, 1), vary = opts.vary === undefined ? (feathers ? 0.16 : close ? 0.2 : 0.2) : num(where, 'vary', opts.vary, 0, 1), bare = (opts.bare ?? []).map((b, i) => ({ at: new THREE.Vector3(...(vec3(`${where} bare ${i + 1}`, 'at', b.at) as [number, number, number])), r: num(`${where} bare ${i + 1}`, 'r', b.r, 1e-5, 10) }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tris = I.length / 3, sums = new Float64Array(tris); let area = 0;
  // Short on the face, growing towards the neck; short on what is thin. Where they are short they stand closer, or a leg would show its skin between them.
  const faceOf = (away: number): number => (opts.even ? 1 : 0.16 + 0.84 * smooth(0.02 + 0.2 * Math.max(0, (opts.face ?? 0.26) - 0.26), opts.face ?? 0.26, away / lie.furthest)), longAt = (away: number, thick: number): number => Math.min(longest, thick * (feathers ? 0.55 : 0.17 + 0.25 * smooth(0.22, 0.75, thick / lie.broad))) * faceOf(away);
  let plain = 0; for (let t = 0; t < tris; t++) { const i = I[3 * t], j = I[3 * t + 1], k = I[3 * t + 2]; a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, j); c.fromBufferAttribute(P, k); const own = b.sub(a).cross(c.sub(a)).length() / 2; plain += own; area += own * (feathers || close ? 1 : Math.min(4.5, Math.max(1, (longest / Math.max(1e-6, longAt((lie.away[i] + lie.away[j] + lie.away[k]) / 3, (lie.thick[i] + lie.thick[j] + lie.thick[k]) / 3))) ** 1.25))); sums[t] = area; }
  // Strands overlap several times over, or the skin shows between them.
  const count = opts.count === undefined ? Math.min(MOST, Math.max(4000, Math.round((plain / longest ** 2) * (feathers ? 26 : 210)))) : int(where, 'count', opts.count, 1, 200_000), rnd = seeded(seed ^ 0x5f3a);
  // How long the coat is for the body it is on: 0 a cat's, 1 a sheepdog's.
  const shag = opts.shag ?? smooth(0.09, 0.26, longest / Math.max(1e-6, lie.broad));
  const uv: number[] = [], pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3(), t1 = new THREE.Vector3();
  // Long hair follows the body: straight from its root it left a round flank like a quill. Where a place along it would be, the skin nearest to it is felt for, and the hair
  // is kept close over that, falling a little under its own weight and further where the skin looks down.
  const skinP = lie.skin.geometry.getAttribute('position'), skinI = lie.skin.geometry.index!, near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), tri = new THREE.Triangle();
  const laid = (at: THREE.Vector3, n: THREE.Vector3, d: THREE.Vector3, L: number, f: number, up: number): { at: THREE.Vector3; n: THREE.Vector3 } => {
    const to = at.clone().addScaledVector(d, L * f); to.y -= L * 0.3 * shag * f * f; lie.skin.closestPointToPoint(to, near);
    tri.set(ta.fromBufferAttribute(skinP, skinI.getX(3 * near.faceIndex)), tb.fromBufferAttribute(skinP, skinI.getX(3 * near.faceIndex + 1)), tc.fromBufferAttribute(skinP, skinI.getX(3 * near.faceIndex + 2))); const m = tri.getNormal(new THREE.Vector3());
    // Past the edge of something thin the nearest skin is its other side: the hair goes on as it was.
    if (m.dot(n) < -0.1) return { at: to.addScaledVector(n, L * up * f * 0.3), n };
    // Where the nearest skin is a long way off, as between a chest and a leg, it hangs free.
    if (near.point.distanceTo(at) > L * f * 1.15) return { at: to, n };
    const off = to.sub(near.point).dot(m), high = Math.max(L * 0.012 + L * 0.05 * f, Math.min(off, L * f * (up * 0.45 + 0.4 * Math.max(0, -m.y)))) ; return { at: near.point.clone().addScaledVector(m, high), n: m.addScaledVector(n, 0.6).normalize() };
  };
  // Those furthest from the start come first and lie under those before them, as tiles do from the eaves up.
  for (let s = 0; s < count; s++) {
    const r = rnd() * area; let lo = 0, hi = tris - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < r) lo = m + 1; else hi = m; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, ids = [I[3 * lo], I[3 * lo + 1], I[3 * lo + 2]], W = [w, u, v]; p.set(0, 0, 0); n.set(0, 0, 0); d.set(0, 0, 0); let away = 0, thick = 0, R = 0, G = 0, B = 0;
    for (let k = 0; k < 3; k++) { const i = ids[k], x = W[k]; p.addScaledVector(t1.fromBufferAttribute(P, i), x); n.addScaledVector(t1.fromBufferAttribute(N, i), x); d.x += lie.flow[3 * i] * x; d.y += lie.flow[3 * i + 1] * x; d.z += lie.flow[3 * i + 2] * x; away += lie.away[i] * x; thick += lie.thick[i] * x; if (K) { R += K.getX(i) * x; G += K.getY(i) * x; B += K.getZ(i) * x; } else { R += x; G += x; B += x; } }
    if (bare.some(z => z.at.distanceToSquared(p) < z.r * z.r) || (opts.none && ids.reduce((m, i, k) => m + W[k] * (opts.none![i] ?? 0), 0) > 0.25)) continue;
    n.normalize(); d.addScaledVector(n, -d.dot(n)); if (d.lengthSq() < 1e-10) continue; d.normalize();
    let L = longAt(away, thick) * (opts.longer ? ids.reduce((m, i, k) => m + W[k] * opts.longer![i], 0) : 1) * (0.72 + 0.56 * rnd()); if (L < longest * 0.02) continue;
    const spread = feathers ? 0.16 : 0.3; d.x += (rnd() - 0.5) * spread; d.y += (rnd() - 0.5) * spread; d.z += (rnd() - 0.5) * spread; d.addScaledVector(n, -d.dot(n)).normalize(); side.crossVectors(d, n).normalize();
    // None of it lies across an eye.
    if (!feathers && bare.some(z => z.at.distanceToSquared(q.copy(p).addScaledVector(d, L)) < z.r * z.r * 1.6)) L *= 0.45;
    if (opts.paint && K) { const k = opts.paint(p, n), was = shadingOf.get(target); R = k[0]; G = k[1]; B = k[2]; if (was) { let s = 0; for (let j = 0; j < 3; j++) s += was[3 * ids[j]] * W[j]; R *= s; G *= s; B *= s; } }
    const W0 = feathers ? L * 0.46 : close ? L * 0.085 : Math.max(L * 0.05, longest * 0.012), up = lift * (0.6 + 0.8 * rnd()) + (feathers ? 0.02 : 0.04), tone = 1 + (rnd() - 0.5) * 2 * vary, first = pos.length / 3;
    const put = (along: number, across: number, high: number, shade: number, belly = 0) => { q.copy(p).addScaledVector(d, L * along).addScaledVector(side, across).addScaledVector(n, L * high - belly + L * (close ? 0.1 : -0.02)); pos.push(q.x, q.y, q.z); t1.copy(n).addScaledVector(d, feathers ? 0.1 : close ? 0.05 : 0.18).addScaledVector(side, feathers ? across / Math.max(W0, 1e-9) * 0.35 : 0).normalize(); nor.push(t1.x, t1.y, t1.z); col.push(R * tone * shade, G * tone * shade, B * tone * shade); };
    if (opts.tufts && !feathers && !close) {
      // Strips that lie like shingles, each rolled a little to one side or the other, so that the edge of the animal is made of hairs and not of sheets. A short coat is sleek: narrow
      // strips close to the skin, hardly darker at the root than at the tip. Broad ones that stood off it were scraps of felt.
      const cell = Math.floor(rnd() * 4), roll = (rnd() - 0.5) * (0.5 + shag), wide = L * (0.14 + 0.09 * shag), low = 0.86 - 0.2 * shag, high = 1.05 + 0.09 * shag; side.multiplyScalar(Math.cos(roll)).addScaledVector(n, Math.sin(roll));
      if (shag >= 0.35) {
        // A fine lock, broad at the root and run out to a point.
        const fine = Math.min(L * 0.085, longest * 0.065);
        for (const [f, w2, sh] of [[0, 0.85, low], [0.5, 1, 0.98], [1, 0.4, high]] as const) {
          const h = f ? laid(p, n, d, L, f, up) : { at: q.copy(p).addScaledVector(n, -L * 0.02).clone(), n }, across = d.clone().cross(h.n).normalize().multiplyScalar(Math.cos(roll)).addScaledVector(h.n, Math.sin(roll));
          let r = R, g2 = G, b2 = B; if (opts.paint && f) { const k = opts.paint(h.at, h.n), own = opts.paint(p, n), s = (R + G + B) / Math.max(1e-6, own[0] + own[1] + own[2]); r = k[0] * s; g2 = k[1] * s; b2 = k[2] * s; }
          for (const side2 of [-1, 1]) { t1.copy(h.at).addScaledVector(across, side2 * fine * w2); pos.push(t1.x, t1.y, t1.z); t1.copy(h.n).addScaledVector(d, 0.18).normalize(); nor.push(t1.x, t1.y, t1.z); col.push(r * tone * sh, g2 * tone * sh, b2 * tone * sh); }
          uv.push((cell + 0.02) / 4, f, (cell + 0.98) / 4, f);
        }
        index.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 5, first + 2, first + 5, first + 4); continue;
      }
      // A marked short coat lies flatter and in shorter, narrower strokes: at full length the edge of every spot was a fringe of dashes.
      const k = opts.paint ? 0.7 : 1; put(0, -wide * k, 0.012, low); put(0, wide * k, 0.012, low); put(k, -wide * 0.9 * k, up * k * k, high); put(k, wide * 0.9 * k, up * k * k, high);
      // Where its tip is another colour than its root, the edge of a spot runs through the hair and not round it.
      if (opts.paint) { const own = opts.paint(p, n), end = opts.paint(q.copy(p).addScaledVector(d, L * k), n); for (let j = 6; j < 12; j++) col[3 * first + j] *= end[j % 3] / Math.max(1e-6, own[j % 3]); }
      uv.push((cell + 0.02) / 4, 0, (cell + 0.98) / 4, 0, (cell + 0.02) / 4, 1, (cell + 0.98) / 4, 1); index.push(first, first + 1, first + 3, first, first + 3, first + 2);
    } else if (feathers) {
      // A feather: a rounded blade, a little hollow across, darker where the one above lies on it.
      put(0, 0, 0, 0.62); for (const [f, wide, sh] of [[0.32, 0.9, 0.8], [0.68, 1, 1], [0.9, 0.62, 1.08]] as const) { put(f, -W0 * wide / 1, up * f, sh, W0 * 0.12); put(f, W0 * wide / 1, up * f, sh, W0 * 0.12); } put(1, 0, up, 1.14);
      index.push(first, first + 2, first + 1); for (let k = 0; k < 2; k++) { const o = first + 1 + 2 * k; index.push(o, o + 1, o + 3, o, o + 3, o + 2); } index.push(first + 5, first + 6, first + 7);
    } else if (close) { put(0, 0, 0, 0.95); put(0.45, -W0, up * 0.6, 1); put(0.45, W0, up * 0.6, 1); put(1, 0, up, 1.05); index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3); }
    else if (L < 0.5 * longest) { put(0, -W0, 0, 0.8); put(0, W0, 0, 0.8); put(1, 0, up, 1.16); index.push(first, first + 1, first + 2); }
    else { put(0, -W0, 0, 0.74); put(0, W0, 0, 0.74); put(0.55, -W0 * 0.7, up * 0.72, 1); put(0.55, W0 * 0.7, up * 0.72, 1); put(1, 0, up - 0.1, 1.2); index.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 4); }

  }
  if (!index.length) fail(`${where}: nothing of the skin is left for a coat; check bare, length and count`);
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (uv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(index); out.computeBoundingBox(); out.computeBoundingSphere(); return geometry(where, 'coat', out);
}
