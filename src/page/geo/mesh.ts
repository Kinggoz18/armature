// Mesh plumbing for the geo module: welding by position, per-corner normals (smooth, creased and
// the weighted normals), rebuilding an indexed geometry, and the counts
// the tests and later gates read (boundary edges, signed volume).
import * as THREE from 'three';

/** Tuples of integers to consecutive ids, without building a string per vertex. */
class Dedup {
  private head = new Map<number, number>(); private next: number[] = []; private keys: number[] = [];
  private width: number; count = 0;
  constructor(width: number) { this.width = width; }
  id(t: ArrayLike<number>): number {
    let h = 0x811c9dc5; for (let i = 0; i < this.width; i++) h = Math.imul(h ^ (t[i] | 0), 0x01000193);
    for (let e = this.head.get(h) ?? -1; e >= 0; e = this.next[e]) { let same = true; for (let i = 0; i < this.width; i++) if (this.keys[e * this.width + i] !== t[i]) { same = false; break; } if (same) return e; }
    const e = this.count++; for (let i = 0; i < this.width; i++) this.keys.push(t[i]);
    this.next.push(this.head.get(h) ?? -1); this.head.set(h, e); return e;
  }
}

/** A mesh welded by position: `P` holds each distinct position once, `tri` indexes it, and `src`
 * says which vertex of the source geometry each corner came from (to carry its other attributes). */
export interface Soup { P: Float32Array; tri: Uint32Array; src: Uint32Array }

/** Weld by position within `tol` (a grid; vertices a hair apart on two sides of a grid line stay
 * apart, which Manifold's own merge then closes for solids). Triangles that collapse are dropped. */
export function weld(g: THREE.BufferGeometry, tol: number): Soup {
  const pos = g.getAttribute('position'), index = g.index, n = index ? index.count : pos.count, inv = 1 / Math.max(tol, 1e-9);
  const d = new Dedup(3), P: number[] = [], tri: number[] = [], src: number[] = [], key = [0, 0, 0], id = new Int32Array(pos.count).fill(-1);
  const at = (v: number) => {
    if (id[v] >= 0) return id[v];
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v); key[0] = Math.round(x * inv); key[1] = Math.round(y * inv); key[2] = Math.round(z * inv);
    const before = d.count, e = d.id(key); if (e === before) P.push(x, y, z);
    return (id[v] = e);
  };
  for (let i = 0; i + 2 < n; i += 3) {
    const va = index ? index.getX(i) : i, vb = index ? index.getX(i + 1) : i + 1, vc = index ? index.getX(i + 2) : i + 2;
    const a = at(va), b = at(vb), c = at(vc); if (a === b || b === c || a === c) continue;
    tri.push(a, b, c); src.push(va, vb, vc);
  }
  return { P: new Float32Array(P), tri: new Uint32Array(tri), src: new Uint32Array(src) };
}
export const weldTolerance = (g: THREE.BufferGeometry): number => {
  g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3());
  // A tenth of a millimetre (the usual tolerance), less for parts under a metre so small parts keep their bevels.
  return Math.min(1e-4, Math.max(s.x, s.y, s.z) * 1e-4);
};

/** Unit face normals and areas, and for each corner its interior angle. */
function faces(s: Soup) {
  const nt = s.tri.length / 3, N = new Float32Array(nt * 3), area = new Float32Array(nt), angle = new Float32Array(nt * 3), P = s.P;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3(), bc = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < nt; t++) {
    a.fromArray(P, s.tri[3 * t] * 3); b.fromArray(P, s.tri[3 * t + 1] * 3); c.fromArray(P, s.tri[3 * t + 2] * 3);
    ab.subVectors(b, a); ac.subVectors(c, a); bc.subVectors(c, b); n.crossVectors(ab, ac);
    const l = n.length(); area[t] = l / 2; if (l > 0) n.divideScalar(l); n.toArray(N, 3 * t);
    const A = ab.angleTo(ac), B = Math.PI - ab.angleTo(bc); // at b the edges are -ab and bc
    angle[3 * t] = A || 0; angle[3 * t + 1] = B || 0; angle[3 * t + 2] = Math.max(0, Math.PI - (A || 0) - (B || 0));
  }
  return { N, area, angle, nt };
}
/** For each welded vertex, the corners (3 * triangle + k) that meet there. */
function corners(s: Soup): { start: Uint32Array; list: Uint32Array } {
  const nv = s.P.length / 3, start = new Uint32Array(nv + 1);
  for (let i = 0; i < s.tri.length; i++) start[s.tri[i] + 1]++;
  for (let v = 0; v < nv; v++) start[v + 1] += start[v];
  const fill = start.slice(0, nv), list = new Uint32Array(s.tri.length);
  for (let i = 0; i < s.tri.length; i++) list[fill[s.tri[i]]++] = i;
  return { start, list };
}

export type Shading = 'smooth' | 'creased' | 'weighted';
/** One normal per corner (9 numbers per triangle). `smooth` averages every face at a vertex;
 * `creased` and `weighted` leave out faces that turn more than `creaseDeg` from the corner's own.
 * `weighted` weighs each face by its area times its corner angle, which keeps the large flat faces
 * of a bevelled part flat (the look Blender calls weighted normals); `creased` weighs by angle alone. */
export function shade(s: Soup, mode: Shading, creaseDeg = 30): Float32Array {
  const { N, area, angle, nt } = faces(s), { start, list } = corners(s), out = new Float32Array(nt * 9), cos = Math.cos(THREE.MathUtils.degToRad(creaseDeg + 0.5)); // half a degree of slack: a bevel of three even steps turns exactly 30
  for (let v = 0; v + 1 < start.length; v++) {
    const from = start[v], to = start[v + 1], many = to - from > 256; // a fan of hundreds of faces is shaded as one
    let sx = 0, sy = 0, sz = 0;
    if (mode === 'smooth' || many) for (let i = from; i < to; i++) { const t = (list[i] / 3) | 0, w = area[t] * angle[list[i]]; sx += N[3 * t] * w; sy += N[3 * t + 1] * w; sz += N[3 * t + 2] * w; }
    for (let i = from; i < to; i++) {
      const c = list[i], t = (c / 3) | 0; let x = sx, y = sy, z = sz;
      if (mode !== 'smooth' && !many) {
        x = y = z = 0;
        for (let j = from; j < to; j++) {
          const u = (list[j] / 3) | 0; if (N[3 * t] * N[3 * u] + N[3 * t + 1] * N[3 * u + 1] + N[3 * t + 2] * N[3 * u + 2] < cos) continue;
          const w = (mode === 'weighted' ? area[u] : 1) * angle[list[j]]; x += N[3 * u] * w; y += N[3 * u + 1] * w; z += N[3 * u + 2] * w;
        }
      }
      let l = Math.hypot(x, y, z); if (!(l > 1e-20)) { x = N[3 * t]; y = N[3 * t + 1]; z = N[3 * t + 2]; l = Math.hypot(x, y, z) || 1; }
      out[3 * c] = x / l; out[3 * c + 1] = y / l; out[3 * c + 2] = z / l;
    }
  }
  return out;
}

/** An indexed geometry from a welded mesh and its per-corner normals and UVs: corners that agree share a vertex. */
export function build(s: Soup, normals: Float32Array, uvs?: Float32Array | null): THREE.BufferGeometry {
  const d = new Dedup(uvs ? 6 : 4), key = [0, 0, 0, 0, 0, 0], pos: number[] = [], nor: number[] = [], uv: number[] = [], index = new Uint32Array(s.tri.length);
  for (let c = 0; c < s.tri.length; c++) {
    const p = s.tri[c]; key[0] = p; key[1] = Math.round(normals[3 * c] * 4096); key[2] = Math.round(normals[3 * c + 1] * 4096); key[3] = Math.round(normals[3 * c + 2] * 4096);
    if (uvs) { key[4] = Math.round(uvs[2 * c] * 65536); key[5] = Math.round(uvs[2 * c + 1] * 65536); }
    const before = d.count, e = d.id(key);
    if (e === before) { pos.push(s.P[3 * p], s.P[3 * p + 1], s.P[3 * p + 2]); nor.push(normals[3 * c], normals[3 * c + 1], normals[3 * c + 2]); if (uvs) uv.push(uvs[2 * c], uvs[2 * c + 1]); }
    index[c] = e;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(d.count > 65535 ? index : new Uint16Array(index), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** A geometry of welded positions only, indexed (what Manifold and the add-ons are handed). */
export function bare(s: Soup): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s.P, 3)); g.setIndex(new THREE.BufferAttribute(s.tri, 1));
  return g;
}
/** Positions and triangles as a geometry with normals for hard-surface parts (creased at 30 degrees). */
export function fromArrays(P: Float32Array, tri: Uint32Array, mode: Shading = 'weighted', creaseDeg = 30): THREE.BufferGeometry {
  const s: Soup = { P, tri, src: tri };
  return build(s, shade(s, mode, creaseDeg));
}

/** Edges used by one triangle only (holes), and by more than two (not a surface). A closed solid has neither. */
export function edgeCounts(s: Soup): { boundary: number; nonManifold: number } {
  const nv = s.P.length / 3, uses = new Map<number, number>();
  for (let t = 0; t < s.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.tri[t + k], b = s.tri[t + (k + 1) % 3], e = a < b ? a * nv + b : b * nv + a; uses.set(e, (uses.get(e) ?? 0) + 1); }
  let boundary = 0, nonManifold = 0; for (const n of uses.values()) { if (n === 1) boundary++; else if (n > 2) nonManifold++; }
  return { boundary, nonManifold };
}
/** Whether neighbouring triangles agree on which side is out: no edge is walked twice in the same direction. */
export function consistent(s: Soup): boolean {
  const nv = s.P.length / 3, seen = new Set<number>();
  for (let t = 0; t < s.tri.length; t += 3) for (let k = 0; k < 3; k++) { const key = s.tri[t + k] * nv + s.tri[t + (k + 1) % 3]; if (seen.has(key)) return false; seen.add(key); }
  return true;
}
/** Signed volume: positive when the triangles face outwards. */
export function signedVolume(s: Soup): number {
  let v = 0; const P = s.P;
  for (let t = 0; t < s.tri.length; t += 3) {
    const a = s.tri[t] * 3, b = s.tri[t + 1] * 3, c = s.tri[t + 2] * 3;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return v / 6;
}
/** Turn a geometry inside out if its triangles face inwards (a loft or sweep wound the other way). */
export function faceOutwards<G extends THREE.BufferGeometry>(g: G): G {
  if (signedVolume(weld(g, weldTolerance(g))) >= 0) return g;
  const idx = g.index;
  if (idx) { for (let i = 0; i + 2 < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); } idx.needsUpdate = true; }
  else for (const name of Object.keys(g.attributes)) { const a = g.getAttribute(name) as THREE.BufferAttribute, tmp = new Array<number>(a.itemSize); for (let i = 0; i + 2 < a.count; i += 3) { for (let k = 0; k < a.itemSize; k++) { tmp[k] = a.getComponent(i + 1, k); a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, tmp[k]); } } }
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined; if (n) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
