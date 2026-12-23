// Organic and flowing form: what a sculptor does first, as calls a program can make for any subject.
//   form      masses (tapering limbs along a path, ellipsoids, blocks) melted together, carved and painted, as one skin
//   strands   tapering tubes: hair, manes, tails, grass, twigs, cables
//   profile   a body from the curves a drawing gives: its top and bottom line from the side, its half width from above
//   cover     copies of a shape laid over a surface: feathers, scales, plates, leaves, rivets
//   terrain   ground from a height function, coloured by height and slope
// sdf.* can blend shapes too, but has no tapering limb and no ellipsoid, one colour, and a dense grid that stops a
// head at 3 mm; every builder that managed an animal had first written these for itself.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mended, brief, asPoint } from '../mend.ts';
import { fail, num, size, int, options, vec3, points, stamp, triangles, geometry, extent, speck, MAX_TRIANGLES } from './check.ts';
import { fbm, seeded } from './noise.ts';
import { simplifyWithin } from './finish.ts';
import { cachedSync } from '../cache.ts';
import { weld, weldTolerance } from './mesh.ts';

type V3 = [number, number, number];
type Colour = THREE.ColorRepresentation;
export interface Mass {
  /** A limb: points it runs through and the radius at each (one number, one per point, or [across, up] pairs for a flattened one). */
  path?: V3[]; r?: number | (number | [number, number])[]; up?: V3;
  /** A mass: its centre and its three half sizes; square 0 to 1 turns the ellipsoid into a rounded block. */
  at?: V3; size?: V3; turn?: V3; square?: number;
  blend?: number; color?: Colour; cut?: boolean; mirror?: boolean;
  /** The part of the thing this mass belongs to (geo.masses): the skin keeps where each part is. */
  of?: string;
}
export interface Paint { at: V3; size: V3; color: Colour; soft?: number; amount?: number; mirror?: boolean }
export interface FormOptions { cell?: number; /** The cell is a wish of the kit's own, not of a program: where it is too much work a coarser one is taken without a word. */ wish?: boolean; blend?: number; color?: Colour; paint?: Paint[]; detail?: { amplitude: number; scale: number; octaves?: number; stretch?: V3 }; shade?: number; vary?: number }

const rgb = (where: string, c: unknown): [number, number, number] => { try { const k = new THREE.Color(c as Colour); if ([k.r, k.g, k.b].every(Number.isFinite)) return [k.r, k.g, k.b]; } catch { /* below */ } mended(`${where}: ${typeof c === 'string' ? `"${c.slice(0, 24)}"` : 'what was given'} is no colour (one is 0x8a5a3c or '#8a5a3c'); a middle grey is used`); return [0.4, 0.4, 0.4]; };
/** One distance primitive as 18 numbers. kind 0: a tapering segment; 1: an ellipsoid; 2: a rounded block. */
const W = 18;
interface Item { atoms: Float64Array; k: number; cut: boolean; color: number; plain: boolean; box: THREE.Box3 }

/** The distance to a flattened limb's section at one place h along a piece (the section's own ellipse, met at right angles). */
function flat(A: Float64Array, o: number, px: number, py: number, pz: number, h: number): number {
  const dx = px - A[o + 4] * h, dy = py - A[o + 5] * h, dz = pz - A[o + 6] * h, a = A[o + 8] + A[o + 9] * h, b = A[o + 10] + A[o + 11] * h, s = dx * A[o + 12] + dy * A[o + 13] + dz * A[o + 14], s2 = s * s, r2 = Math.max(0, dx * dx + dy * dy + dz * dz - s2), a2 = a * a, b2 = b * b, k0 = Math.sqrt(s2 / a2 + r2 / b2), k1 = Math.sqrt(s2 / (a2 * a2) + r2 / (b2 * b2));
  return k0 < 1e-3 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1;
}
function dist(A: Float64Array, x: number, y: number, z: number): number {
  let best = 1e9;
  for (let o = 0; o < A.length; o += W) {
    let d: number;
    if (A[o] === 0) {
      const px = x - A[o + 1], py = y - A[o + 2], pz = z - A[o + 3], ux = A[o + 4], uy = A[o + 5], uz = A[o + 6], L2 = A[o + 7];
      let h = (px * ux + py * uy + pz * uz) / L2;
      let dx = px - ux * h, dy = py - uy * h, dz = pz - uz * h;
      // A tapering limb is the envelope of balls of changing size: the nearest ball is not the one straight across but
      // a little further along the taper. Without this shift every joint of the chain shows as a ring.
      // On a flattened limb the nearest place along the piece has no closed form, and a near miss shows as a comb of ridges,
      // one at each piece: it is searched for, from the foot of the perpendicular.
      if (A[o + 16]) {
        h = h < 0 ? 0 : h > 1 ? 1 : h; let step = 0.5, dh = flat(A, o, px, py, pz, h); if (dh - A[o + 17] > best) continue;
        for (let n = 0; n < 4; n++) {
          const l = h - step < 0 ? 0 : h - step, r = h + step > 1 ? 1 : h + step, dl = l === h ? dh : flat(A, o, px, py, pz, l), dr = r === h ? dh : flat(A, o, px, py, pz, r);
          // The lowest point of the parabola through the three, or the lowest of them.
          let t = h; if (l < h && r > h) { const p = (h - l) * (dh - dr), q = (h - r) * (dh - dl), w = p - q; if (Math.abs(w) > 1e-15) t = h - ((h - l) * p - (h - r) * q) / (2 * w); if (!(t > l && t < r)) t = dl < dr ? l : r; } else t = dl < dh ? l : dr < dh ? r : h;
          const dt = t === h ? dh : flat(A, o, px, py, pz, t); if (dl < dh) { dh = dl; h = l; } if (dr < dh) { dh = dr; h = r; } if (dt < dh) { dh = dt; h = t; }
          step *= 0.28; if (dh - A[o + 17] * step * 2 > best) break;
        }
        if (dh < best) best = dh; continue;
      } else h += Math.sqrt(dx * dx + dy * dy + dz * dz) * A[o + 15];
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      dx = px - ux * h; dy = py - uy * h; dz = pz - uz * h;
      const a = A[o + 8] + A[o + 9] * h, b = A[o + 10] + A[o + 11] * h, q = dx * dx + dy * dy + dz * dz;
      if (Math.abs(a - b) < 1e-6 * a) d = Math.sqrt(q) - a;
      else { const s = dx * A[o + 12] + dy * A[o + 13] + dz * A[o + 14], s2 = s * s, r2 = Math.max(0, q - s2), a2 = a * a, b2 = b * b, k0 = Math.sqrt(s2 / a2 + r2 / b2), k1 = Math.sqrt(s2 / (a2 * a2) + r2 / (b2 * b2)); d = k0 < 1e-3 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1; }
    } else {
      const px = x - A[o + 1], py = y - A[o + 2], pz = z - A[o + 3];
      const u = A[o + 4] * px + A[o + 5] * py + A[o + 6] * pz, v = A[o + 7] * px + A[o + 8] * py + A[o + 9] * pz, w = A[o + 10] * px + A[o + 11] * py + A[o + 12] * pz, a = A[o + 13], b = A[o + 14], c = A[o + 15];
      if (A[o] === 2) { const r = A[o + 16], qx = Math.abs(u) - a + r, qy = Math.abs(v) - b + r, qz = Math.abs(w) - c + r; d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; }
      else { const k0 = Math.sqrt((u * u) / (a * a) + (v * v) / (b * b) + (w * w) / (c * c)), k1 = Math.sqrt((u * u) / a ** 4 + (v * v) / b ** 4 + (w * w) / c ** 4); d = k0 < 1e-3 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; }
    }
    if (d < best) best = d;
  }
  return best;
}
function field(list: Item[], x: number, y: number, z: number): number {
  let d = 1e3;
  for (let i = 0; i < list.length; i++) {
    const it = list[i], q = dist(it.atoms, x, y, z), k = it.k;
    if (it.cut) { const m = -d, h = k > 0 ? Math.max(k - Math.abs(m - q), 0) / k : 0; d = -(Math.min(m, q) - (h * h * k) / 4); }
    else { const h = k > 0 ? Math.max(k - Math.abs(d - q), 0) / k : 0; d = Math.min(d, q) - (h * h * k) / 4; }
  }
  return d;
}
/** Pieces of a limb between two of its points: enough that a bend and a taper read as smooth. */
const STEPS = 7;

function compile(masses: Mass[], o: FormOptions, where: string): { items: Item[]; painted: boolean; smallest: number } {
  const items: Item[] = [], base = rgb(where, o.color ?? 0xffffff); let painted = o.color !== undefined || !!o.paint?.length, smallest = Infinity;
  const add = (m: Mass, n: string, flip: boolean) => {
    const s = flip ? -1 : 1, atoms: number[] = [], box = new THREE.Box3(); let least = Infinity;
    if (m.path) {
      const pts = m.path.map(p => new THREE.Vector3(p[0] * s, p[1], p[2])), radii = m.path.map((_, i) => { const r = Array.isArray(m.r) ? m.r[i] : m.r!; return Array.isArray(r) ? r : [r, r]; });
      const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]), broad = radii.some(r => Math.max(...r) > 2.2 * Math.min(...r)), count = (pts.length - 1) * (pts.length > 2 ? (broad ? STEPS * 2 : STEPS) : radii.some(r => r[0] !== radii[0][0] || r[1] !== radii[0][1]) && broad ? STEPS : 1);
      const up = new THREE.Vector3((m.up?.[0] ?? 0) * s, m.up?.[1] ?? 1, m.up?.[2] ?? 0).normalize();
      const at = Array.from({ length: count + 1 }, (_, i) => {
        const f = (i / count) * (radii.length - 1), j = Math.min(radii.length - 2, Math.floor(f)), t = f - j;
        // Radii are eased by the same kind of curve as the path, so a limb swells and thins without corners.
        const R = [0, 1].map(k => { const r0 = radii[Math.max(0, j - 1)][k], r1 = radii[j][k], r2 = radii[j + 1][k], r3 = radii[Math.min(radii.length - 1, j + 2)][k], m1 = (r2 - r0) / 2, m2 = (r3 - r1) / 2, t2 = t * t, t3 = t2 * t; const v = (2 * t3 - 3 * t2 + 1) * r1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * r2 + (t3 - t2) * m2; return Math.max(Math.min(r1, r2) * 0.9, Math.min(Math.max(r1, r2) * 1.1, v)); });
        return { p: curve.getPoint(i / count), a: R[0], b: R[1] };
      });
      for (let i = 0; i < count; i++) {
        const A = at[i], B = at[i + 1], u = B.p.clone().sub(A.p), L = Math.max(u.length(), 1e-9);
        let side = new THREE.Vector3().crossVectors(u, up); if (side.length() < 1e-3 * L) side = new THREE.Vector3(1, 0, 0); side.normalize();
        const grow = Math.max(-0.95, Math.min(0.95, (B.a + B.b - A.a - A.b) / 2 / L));
        atoms.push(0, A.p.x, A.p.y, A.p.z, u.x, u.y, u.z, L * L, A.a, B.a - A.a, A.b, B.b - A.b, side.x, side.y, side.z, grow / Math.sqrt(1 - grow * grow) / L, Math.abs(A.a - A.b) + Math.abs(B.a - B.b) > 1e-6 * A.a ? 1 : 0, L + Math.abs(B.a - A.a) + Math.abs(B.b - A.b));
      }
      for (const q of at) { const r = Math.max(q.a, q.b); box.expandByPoint(q.p.clone().addScalar(r)); box.expandByPoint(q.p.clone().addScalar(-r)); }
      least = radii.reduce((t, r) => t + Math.min(r[0], r[1]), 0) / radii.length;
    } else {
      const [a, b, c] = m.size!, t = m.turn ?? [0, 0, 0], e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(t[0]), THREE.MathUtils.degToRad(t[1] * s), THREE.MathUtils.degToRad(t[2] * s))).elements;
      least = Math.min(a, b, c);
      atoms.push(m.square ? 2 : 1, m.at![0] * s, m.at![1], m.at![2], e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], a, b, c, least * (1 - (m.square ?? 0)), 0);
      const h = [0, 1, 2].map(i => (m.square ? Math.abs(e[i]) * a + Math.abs(e[4 + i]) * b + Math.abs(e[8 + i]) * c : Math.hypot(e[i] * a, e[4 + i] * b, e[8 + i] * c)));
      const mid = new THREE.Vector3(m.at![0] * s, m.at![1], m.at![2]), half = new THREE.Vector3(h[0], h[1], h[2]); box.set(mid.clone().sub(half), mid.clone().add(half));
    }
    if (!m.cut) smallest = Math.min(smallest, least);
    if (m.color !== undefined) painted = true;
    const c = m.color === undefined ? base : rgb(`${where} ${n}`, m.color);
    items.push({ atoms: new Float64Array(atoms), k: m.blend ?? o.blend ?? least * 0.55, cut: !!m.cut, plain: m.color === undefined && o.color === undefined, color: new THREE.Color(c[0], c[1], c[2]).getHex(THREE.LinearSRGBColorSpace), box });
  };
  masses.forEach((m, i) => { const n = `mass ${i + 1}`; add(m, n, false); if (m.mirror) add(m, n, true); });
  return { items, painted, smallest };
}

const EDGES: [number, number][] = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b]);
const BLOCK = 8;
/** Samples taken near the skin only. This many is a second or two of work. */
const NEAR_MAX = 6_000_000;

interface Mesh { pos: Float32Array; nor: Float32Array; col: Float32Array; own: Float32Array; index: Uint32Array }
/** A limb with only those of its pieces that can be the nearest within reach of a point, the nearest first, so that the rest are passed over early. */
function closest(it: Item, x: number, y: number, z: number, reach: number): { item: Item; lo: number } {
  const n = it.atoms.length / W, ds = new Float64Array(n); let lo = 1e9; for (let a = 0; a < n; a++) { const d = dist(it.atoms.subarray(a * W, a * W + W), x, y, z); ds[a] = d; if (d < lo) lo = d; }
  const keep: number[] = []; for (let a = 0; a < n; a++) if (ds[a] <= lo + reach) keep.push(a); keep.sort((a, b) => ds[a] - ds[b]);
  const A = new Float64Array(keep.length * W); keep.forEach((a, q) => A.set(it.atoms.subarray(a * W, a * W + W), q * W)); return { item: { ...it, atoms: A }, lo };
}
/** How much a skin at this cell costs, before any of it is made: the samples near it, each by the pieces it is measured against. */
export function effort(items: Item[], box: THREE.Box3, cell: number, amp: number): number {
  const n = box.getSize(new THREE.Vector3()).toArray().map(v => Math.ceil(v / cell) + 2), R = (cell * BLOCK * Math.sqrt(3)) / 2, kmax = Math.max(0, ...items.map(i => i.k)), p = new THREE.Vector3(); let sum = 0;
  // Every second block each way: an eighth of them says it well enough.
  for (let k = 0; k < n[2]; k += 2 * BLOCK) for (let j = 0; j < n[1]; j += 2 * BLOCK) for (let i = 0; i < n[0]; i += 2 * BLOCK) {
    p.set(box.min.x + (i + BLOCK / 2) * cell, box.min.y + (j + BLOCK / 2) * cell, box.min.z + (k + BLOCK / 2) * cell); const list: Item[] = []; let pieces = 0;
    for (const it of items) { if (it.box.distanceToPoint(p) > R + it.k) continue; const c = closest(it, p.x, p.y, p.z, R * 1.6); if (c.lo > R * 2 + it.k * 1.5) continue; list.push(c.item); pieces += 1 + c.item.atoms.length / W; }
    if (list.some(it => !it.cut) && Math.abs(field(list, p.x, p.y, p.z)) <= R * 2.2 + kmax * 0.25 + amp) sum += pieces + 4;
  }
  return sum * 8 * BLOCK ** 3;
}
function skin(items: Item[], box: THREE.Box3, cell: number, o: FormOptions, seed: number): Mesh {
  const n = box.getSize(new THREE.Vector3()).toArray().map(v => Math.ceil(v / cell) + 2), [nx, ny, nz] = n, N = nx * ny * nz, x0 = box.min.x, y0 = box.min.y, z0 = box.min.z;
  if (N > 9e7) fail(`geo.form: cell ${cell} m is too fine for a form ${n.map(v => +(v * cell).toPrecision(2)).join(' by ')} m; give a larger cell, or build the small part (a head, a hand) as a form of its own`);
  const D = new Float32Array(N).fill(1e3), Y = nx, Z = nx * ny, kmax = Math.max(0, ...items.map(i => i.k)), R = (cell * BLOCK * Math.sqrt(3)) / 2;
  const dt = o.detail, rough = dt ? fbm(seed, dt.octaves ?? 3) : null, st = dt?.stretch ?? [1, 1, 1], amp = dt?.amplitude ?? 0, fr = dt?.scale ?? 0;
  const at = (l: Item[], x: number, y: number, z: number) => { const d = field(l, x, y, z); return rough && Math.abs(d) < cell * 3 + amp ? d + amp * rough((x * fr) / st[0], (y * fr) / st[1], (z * fr) / st[2]) : d; };
  const active: { i: number; j: number; k: number; eighths: Item[][] }[] = [], p = new THREE.Vector3(), H = BLOCK / 2, C1 = BLOCK / 2 + 1, coarse = new Float64Array(C1 ** 3), c8 = new Float64Array(8), band = cell * 4 + amp * 2; let near = 0;
  for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    const cx = x0 + (i + BLOCK / 2) * cell, cy = y0 + (j + BLOCK / 2) * cell, cz = z0 + (k + BLOCK / 2) * cell, list: Item[] = []; p.set(cx, cy, cz);
    for (const it of items) {
      if (it.box.distanceToPoint(p) > R + it.k) continue;
      if (it.atoms.length <= W) { if (dist(it.atoms, cx, cy, cz) < R * 2 + it.k * 1.5) list.push(it); continue; }
      // Of a long limb only the pieces near this block can be its nearest.
      const c = closest(it, cx, cy, cz, R * 2.6); if (c.lo > R * 2 + it.k * 1.5) continue; list.push(c.item);
    }
    if (!list.some(it => !it.cut)) continue;
    const d0 = field(list, cx, cy, cz), iX = Math.min(i + BLOCK, nx), jX = Math.min(j + BLOCK, ny), kX = Math.min(k + BLOCK, nz);
    if (Math.abs(d0) > R * 2.2 + kmax * 0.25 + amp) { if (d0 < 0) for (let c = k; c < kX; c++) for (let b = j; b < jX; b++) D.fill(-1, i + Y * b + Z * c, iX + Y * b + Z * c); continue; }
    near += BLOCK ** 3; if (near > NEAR_MAX) fail(`geo.form: cell ${+cell.toPrecision(3)} m is too fine for this form; give cell ${+(cell * 1.5).toPrecision(2)} or more, or build the part that needs detail as a form of its own`);
    // Every second sample first. Only beside the skin are the ones between them measured too; further off, where the field is read for the shading in hollows alone, they are filled in.
    // Each eighth of the block has its own shorter list of pieces.
    const eighths = Array.from({ length: 8 }, (_, e) => { const x = x0 + (i + H * ((e & 1) + 0.5)) * cell, y = y0 + (j + H * (((e >> 1) & 1) + 0.5)) * cell, z = z0 + (k + H * ((e >> 2) + 0.5)) * cell; return list.map(it => (it.atoms.length <= 2 * W ? it : closest(it, x, y, z, R * 1.3 + cell * 2).item)); });
    coarse.fill(NaN);
    for (let c = 0; c < C1 - 1; c++) for (let b = 0; b < C1 - 1; b++) for (let a = 0; a < C1 - 1; a++) {
      const l = eighths[(a >= H / 2 ? 1 : 0) + (b >= H / 2 ? 2 : 0) + (c >= H / 2 ? 4 : 0)]; let least = Infinity;
      for (let e = 0; e < 8; e++) { const u = a + (e & 1), v = b + ((e >> 1) & 1), w = c + (e >> 2), o = u + C1 * (v + C1 * w); let d = coarse[o]; if (d !== d) coarse[o] = d = at(l, x0 + (i + 2 * u) * cell, y0 + (j + 2 * v) * cell, z0 + (k + 2 * w) * cell); c8[e] = d; if (Math.abs(d) < least) least = Math.abs(d); }
      const far = least > band;
      for (let e = 0; e < 8; e++) { const u = i + 2 * a + (e & 1), v = j + 2 * b + ((e >> 1) & 1), w = k + 2 * c + (e >> 2); if (u >= nx || v >= ny || w >= nz) continue; let d = c8[0]; if (e) { if (far) { d = 0; let m = 0; for (let f = 0; f < 8; f++) if ((f & e) === f) { d += c8[f]; m++; } d /= m; } else d = at(l, x0 + u * cell, y0 + v * cell, z0 + w * cell); } D[u + Y * v + Z * w] = d; }
    }
    active.push({ i, j, k, eighths });
  }
  // One vertex in each cell the skin passes through, joined across the edges it crosses.
  const vert = new Int32Array(N).fill(-1), pos: number[] = [], own: number[] = [], where: number[] = [], off = [0, 1, Y, Y + 1, Z, Z + 1, Y + Z, Y + Z + 1];
  active.forEach((b, bi) => { for (let k = Math.max(0, b.k - 1); k < Math.min(b.k + BLOCK, nz - 1); k++) for (let j = Math.max(0, b.j - 1); j < Math.min(b.j + BLOCK, ny - 1); j++) for (let i = Math.max(0, b.i - 1); i < Math.min(b.i + BLOCK, nx - 1); i++) {
    const q = i + Y * j + Z * k; if (vert[q] >= 0) continue; let m = 0; for (let e = 0; e < 8; e++) { c8[e] = D[q + off[e]]; if (c8[e] < 0) m |= 1 << e; } if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, e = 0; for (const [s, t] of EDGES) if (c8[s] < 0 !== c8[t] < 0) { const f = c8[s] / (c8[s] - c8[t]); x += (s & 1) + f * ((t & 1) - (s & 1)); y += ((s >> 1) & 1) + f * (((t >> 1) & 1) - ((s >> 1) & 1)); z += (s >> 2) + f * ((t >> 2) - (s >> 2)); e++; }
    vert[q] = pos.length / 3; pos.push(x0 + (i + x / e) * cell, y0 + (j + y / e) * cell, z0 + (k + z / e) * cell); own.push(bi); where.push(i, j, k);
  } });
  const nv = pos.length / 3; if (!nv) fail('geo.form: nothing is left of the form; check the radii and what the cuts take away');
  const index: number[] = [], step = [1, Y, Z];
  for (let v = 0; v < nv; v++) { const i = where[3 * v], j = where[3 * v + 1], k = where[3 * v + 2], q = i + Y * j + Z * k, c = [i, j, k]; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, d = (a + 2) % 3; if (!c[b] || !c[d]) continue; const s = D[q] < 0; if (s === D[q + step[a]] < 0) continue; const v1 = vert[q - step[b]], v2 = vert[q - step[b] - step[d]], v3 = vert[q - step[d]]; if (v1 < 0 || v2 < 0 || v3 < 0) continue; if (s) index.push(v, v1, v2, v, v2, v3); else index.push(v, v2, v1, v, v3, v2); } }
  const P = new Float32Array(pos), nor = new Float32Array(nv * 3), slope = (q: number, s: number) => { const a = D[q + s] ?? 1e3, b = D[q - s] ?? 1e3, c = D[q]; return a > 100 ? c - b : b > 100 ? a - c : (a - b) / 2; };
  const read = (x: number, y: number, z: number) => { const i = Math.round((x - x0) / cell), j = Math.round((y - y0) / cell), k = Math.round((z - z0) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1e3 : D[i + Y * j + Z * k]; };
  const col = new Float32Array(nv * 3), own2 = new Float32Array(nv), paints = (o.paint ?? []).flatMap(q => [q, ...(q.mirror ? [{ ...q, at: [-q.at[0], q.at[1], q.at[2]] as V3 }] : [])]).map(q => ({ ...q, c: rgb('geo.form paint', q.color) })), shade = o.shade ?? 0.5, vary = o.vary ?? 0.05, mottle = vary ? fbm(seed + 17, 3) : null, big = Math.max(nx, ny, nz) * cell, unit = new THREE.Color();
  for (let v = 0; v < nv; v++) {
    const i = where[3 * v], j = where[3 * v + 1], k = where[3 * v + 2], q = i + Y * j + Z * k; let x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2]; const fx = (x - x0) / cell - i, fy = (y - y0) / cell - j, fz = (z - z0) / cell - k;
    let gx = 0, gy = 0, gz = 0; for (let e = 0; e < 8; e++) { const w = (e & 1 ? fx : 1 - fx) * (e & 2 ? fy : 1 - fy) * (e & 4 ? fz : 1 - fz), s = q + off[e]; gx += w * slope(s, 1); gy += w * slope(s, Y); gz += w * slope(s, Z); }
    const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
    const block = active[own[v]], list = block.eighths[(i - block.i >= H ? 1 : 0) + (j - block.j >= H ? 2 : 0) + (k - block.k >= H ? 4 : 0)], d = Math.max(-0.4 * cell, Math.min(0.4 * cell, at(list, x, y, z))); x -= gx * d; y -= gy * d; z -= gz * d;
    P[3 * v] = x; P[3 * v + 1] = y; P[3 * v + 2] = z; nor[3 * v] = gx; nor[3 * v + 1] = gy; nor[3 * v + 2] = gz;
    // Colour: the masses nearest here, mixed over about two cells; then what is painted over them.
    let best = 1e9, r = 0, gr = 0, b = 0, W0 = 0, bare = 0; const ds: number[] = []; for (const it of list) { const e = it.cut ? 1e9 : dist(it.atoms, x, y, z); ds.push(e); if (e < best) best = e; }
    list.forEach((it, e) => { if (it.cut) return; const w = Math.exp(-(ds[e] - best) / (cell * 1.2)); if (w < 1e-3) return; unit.setHex(it.color, THREE.LinearSRGBColorSpace); W0 += w; if (it.plain) bare += w; r += w * unit.r; gr += w * unit.g; b += w * unit.b; });
    r /= W0; gr /= W0; b /= W0; bare /= W0;
    for (const t of paints) { const e = Math.hypot((x - t.at[0]) / t.size[0], (y - t.at[1]) / t.size[1], (z - t.at[2]) / t.size[2]), f = Math.max(0, Math.min(1, (1 - e) / (t.soft ?? 0.25) + 0.5)) * (t.amount ?? 1); if (f > 0) { r += (t.c[0] - r) * f; gr += (t.c[1] - gr) * f; b += (t.c[2] - b) * f; bare *= 1 - f; } }
    own2[v] = bare;
    // Shading held in the hollows (an eye socket, between the legs): how much of the way out along the normal is filled.
    let light = 1; if (shade > 0) { let occ = 0, w = 1, tot = 0; for (const s of [2.5, 5, 9]) { const e = read(x + gx * s * cell, y + gy * s * cell, z + gz * s * cell); occ += w * (e > 100 ? 0 : Math.max(0, Math.min(1, 1 - e / (s * cell)))); tot += w; w *= 0.75; } light = 1 - shade * Math.min(1, (occ / tot) * 1.4); }
    if (mottle) light *= 1 + vary * mottle((x / big) * 14, (y / big) * 14, (z / big) * 14);
    col[3 * v] = r * light; col[3 * v + 1] = gr * light; col[3 * v + 2] = b * light;
  }
  let mesh: Mesh = { pos: P, nor, col, own: own2, index: new Uint32Array(index) };
  // Fewer triangles where the skin is nearly flat. The simplifier keeps vertices where they are, so each keeps its normal and colour.
  if (index.length / 3 > 12_000) {
    const s = simplifyWithin(P, mesh.index, cell * 0.12);
    if (s && s.index.length < index.length * 0.8) {
      const key = (a: Float32Array, v: number) => `${a[3 * v]},${a[3 * v + 1]},${a[3 * v + 2]}`, from = new Map<string, number>(); for (let v = 0; v < nv; v++) from.set(key(P, v), v);
      const m = s.positions.length / 3, N2 = new Float32Array(m * 3), C2 = new Float32Array(m * 3), O2 = new Float32Array(m); let whole = true;
      for (let v = 0; v < m; v++) { const f = from.get(key(s.positions, v)); if (f === undefined) { whole = false; break; } O2[v] = own2[f]; for (let c = 0; c < 3; c++) { N2[3 * v + c] = nor[3 * f + c]; C2[3 * v + c] = col[3 * f + c]; } }
      if (whole) mesh = { pos: s.positions, nor: N2, col: C2, own: O2, index: s.index };
    }
  }
  return mesh;
}

/** The same shape in at most about \`most\` triangles, or null if it will not go. */
export function lighter(g: THREE.BufferGeometry, most: number): THREE.BufferGeometry | null {
  const s = weld(g, weldTolerance(g)), size0 = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3()).length();
  let best: { positions: Float32Array; index: Uint32Array } | null = null;
  for (const e of [0.004, 0.01, 0.02, 0.04, 0.08]) { const r = simplifyWithin(s.P, s.tri, size0 * e); if (r && r.index.length >= 12) best = r; if (r && r.index.length / 3 <= most) break; }
  if (!best) return null; const out = build(best.positions, null, null, best.index), c = g.getAttribute('color'), p = g.getAttribute('position'); if (c) { const P = out.getAttribute('position'), n = P.count, col = new Float32Array(n * 3); for (let v = 0; v < n; v++) { let k = 0, d = Infinity; for (let u = 0; u < p.count; u++) { const q = (p.getX(u) - P.getX(v)) ** 2 + (p.getY(u) - P.getY(v)) ** 2 + (p.getZ(u) - P.getZ(v)) ** 2; if (q < d) { d = q; k = u; } } for (let q = 0; q < 3; q++) col[3 * v + q] = c.getComponent(k, q); } out.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  return out;
}
const pack = (m: Mesh): Uint8Array => { const out = new Uint8Array(8 + m.pos.byteLength * 3 + m.own.byteLength + m.index.byteLength); out.set(new Uint8Array(new Uint32Array([m.pos.length, m.index.length]).buffer)); let o = 8; for (const a of [m.pos, m.nor, m.col, m.own, m.index]) { out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), o); o += a.byteLength; } return out; };
const unpack = (b: Uint8Array): Mesh => { const buf = b.slice().buffer, [np, ni] = new Uint32Array(buf, 0, 2); if (8 + 12 * np + (4 * np) / 3 + 4 * ni !== b.byteLength) throw new Error('geo.form: a stored mesh is damaged'); return { pos: new Float32Array(buf, 8, np), nor: new Float32Array(buf, 8 + 4 * np, np), col: new Float32Array(buf, 8 + 8 * np, np), own: new Float32Array(buf, 8 + 12 * np, np / 3), index: new Uint32Array(buf, 8 + 12 * np + (4 * np) / 3, ni) }; };
function build(pos: ArrayLike<number>, nor: ArrayLike<number> | null, col: ArrayLike<number> | null, index: ArrayLike<number>, own?: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
  if (nor) g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor), 3)); else g.computeVertexNormals();
  if (col) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(col), 3));
  // The share of each vertex that was given no colour: there the part's material keeps its own.
  if (own && own.some(v => v > 0)) g.setAttribute('own', new THREE.BufferAttribute(Float32Array.from(own), 1));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); return g;
}
/** A smooth curve through [t, value] points that never overshoots them (monotone cubic). */
function curve1(where: string, name: string, x: unknown): (t: number) => number {
  if (typeof x === 'number') { const v = num(where, name, x, -1000, 1000); return () => v; }
  const all = points<[number, number]>(where, name, x, 2, 2, 200).sort((a, b) => a[0] - b[0]), p = all.filter((q, i) => !i || q[0] - all[i - 1][0] > 1e-9), n = p.length;
  if (n < all.length) mended(`${where}: ${name} gives two values at one place along the length; the first is used`); if (n < 2) return () => p[0][1];
  const s = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  return t => { if (t <= p[0][0]) return p[0][1]; if (t >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (t > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], u = (t - p[i][0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * h * m[i + 1]; };
}

/** Radii given for one number of points, read off at another: evenly from the first to the last. */
function spread(r: (number | [number, number])[], n: number): (number | [number, number])[] {
  const at = (v: number | [number, number], k: 0 | 1) => (Array.isArray(v) ? v[k] : v);
  return Array.from({ length: n }, (_, i) => { const t = r.length < 2 || n < 2 ? 0 : (i * (r.length - 1)) / (n - 1), a = r[Math.floor(t)], b = r[Math.min(r.length - 1, Math.floor(t) + 1)], f = t - Math.floor(t), mix = (k: 0 | 1) => at(a, k) + (at(b, k) - at(a, k)) * f; return Array.isArray(a) || Array.isArray(b) ? [mix(0), mix(1)] : mix(0); });
}

/** What one form may cost, and all the forms of a program (see effort: a million is a tenth to a quarter of a second). A program is given 20 seconds. */
const ONE_FORM = 45e6, ALL_FORMS = 95e6, LEAST = 12e6;
export function forms(seed: number, note: (text: string) => void = () => {}) {
  let spent = 0;
  const form = (given: Mass[], opts?: FormOptions): THREE.BufferGeometry => {
    const w = 'geo.form', o = { ...options<FormOptions>(w, opts, ['cell', 'wish', 'blend', 'color', 'paint', 'detail', 'shade', 'vary']) };
    if (!Array.isArray(given) || !given.length) fail(`${w}: give a list of 1 to 600 masses, each { path: [[x, y, z], ...], r: [...] } or { at: [x, y, z], size: [rx, ry, rz] }`);
    const masses = (given as unknown[]).flat(3).filter((m): m is Mass => !!m && typeof m === 'object'); if (masses.length > 600) { mended(`${w}: ${masses.length} masses, and 600 is the most; the first 600 are used`); masses.length = 600; } if (!masses.length) fail(`${w}: none of what was given is a mass { path, r } or { at, size }`);
    masses.forEach((m, i) => {
      const n = `${w} mass ${i + 1}`;
      // What belongs to the whole form and was written into one of its masses goes where it belongs.
      for (const k of ['detail', 'paint', 'cell', 'shade', 'vary'] as const) if (k in m) { const v = (m as unknown as FormOptions)[k]; if (k === 'paint' && Array.isArray(v)) o.paint = [...(o.paint ?? []), ...(v as NonNullable<FormOptions['paint']>)]; else if (k !== 'paint') (o as Record<string, unknown>)[k] ??= v; mended(`${n}: ${k} belongs to the whole form, geo.form([...masses], { ${k}: ... }), and is taken there`); m = Object.fromEntries(Object.entries(m).filter(([q]) => q !== k)) as unknown as Mass; }
      m = { ...options<Mass>(n, m, ['path', 'r', 'up', 'at', 'size', 'turn', 'square', 'blend', 'color', 'cut', 'mirror', 'of']) }; if (m.of !== undefined && (typeof m.of !== 'string' || !m.of || m.of.length > 60)) delete m.of;
      if (m.path !== undefined && m.r === undefined && m.at !== undefined && m.size !== undefined) delete m.path;
      if (m.path !== undefined) {
        let way = points<V3>(n, 'path', m.path, 3, 1, 4096); if (m.r === undefined) fail(`${n}: a path needs r, the radius at each of its points`);
        if (way.length > 64) { const c = new THREE.CatmullRomCurve3(way.map(p => new THREE.Vector3(...p)), false, 'centripetal'); mended(`${n}: ${way.length} points along one path, and 64 is the most; it is read at 64`); way = c.getPoints(63).map(p => p.toArray() as V3); }
        const pair = (r: unknown, k: number): number | [number, number] => (Array.isArray(r) ? (r.length === 1 ? size(n, `r[${k}]`, r[0]) : [size(n, `r[${k}]`, r[0]), size(n, `r[${k}]`, r[1])]) : size(n, `r[${k}]`, r)); let rs = (Array.isArray(m.r) ? m.r : [m.r]).map(pair); if (!rs.length) fail(`${n}: r is empty; give the radius at each point of the path`);
        // Too few or too many, as a weak model counts them, are spread along the path: the whole program is not worth sending again for that.
        if (Array.isArray(m.r) && rs.length > 1 && Math.abs(rs.length - way.length) > Math.max(1, way.length * 0.34)) mended(`${n}: r has ${rs.length} radii for ${way.length} points; they are spread along the path`); if (rs.length !== way.length) rs = spread(rs, way.length);
        if (m.at !== undefined || m.size !== undefined) { mended(`${n}: a mass has path and r, or at and size; path and r are used`); delete m.at; delete m.size; }
        m.path = way; m.r = rs; if (m.up !== undefined) m.up = vec3(n, 'up', m.up);
        if (way.length === 1 || way.every(p => Math.hypot(p[0] - way[0][0], p[1] - way[0][1], p[2] - way[0][2]) < 1e-7)) { const r = rs[0], [a, b] = Array.isArray(r) ? r : [r, r]; mended(`${n}: a path of one point is a ball there`); m = { ...m, at: way[0], size: [a, b, a] }; delete m.path; delete m.r; delete m.up; }
      } else {
        if (m.at === undefined || m.size === undefined) fail(`${n}: needs path and r (a limb), or at and size (a mass; size is its three half sizes)`); m.at = vec3(n, 'at', m.at); m.size = (typeof m.size === 'number' ? [m.size, m.size, m.size] : asPoint(m.size) ?? fail(`${n}: size is its three half sizes, [x, y, z]`)).slice(0, 3).map((v, k) => size(n, `size[${k}]`, v)) as V3; while (m.size.length < 3) m.size.push(m.size[0]);
        if (m.turn !== undefined) m.turn = typeof m.turn === 'number' ? [0, m.turn, 0] : vec3(n, 'turn', m.turn, -3600, 3600); if (m.square !== undefined) m.square = num(n, 'square', Number(m.square), 0, 1);
      }
      if (m.blend !== undefined) m.blend = num(n, 'blend', m.blend, 0, 100, 'm'); if (m.color !== undefined) m.color = new THREE.Color(...rgb(n, m.color)).getHex(); masses[i] = m;
    });
    if (o.blend !== undefined) o.blend = num(w, 'blend', o.blend, 0, 100, 'm'); if (o.shade !== undefined) o.shade = num(w, 'shade', o.shade, 0, 1); if (o.vary !== undefined) o.vary = num(w, 'vary', o.vary, 0, 1); if (o.color !== undefined) o.color = new THREE.Color(...rgb(w, o.color)).getHex();
    if (o.paint !== undefined && !Array.isArray(o.paint)) o.paint = [o.paint];
    o.paint = o.paint?.filter(Boolean).flatMap((p0, i) => { const n = `${w} paint ${i + 1}`, p = { ...options<NonNullable<FormOptions['paint']>[number]>(n, p0, ['at', 'size', 'color', 'soft', 'amount', 'mirror']) }; if (p.at === undefined || p.size === undefined) { mended(`${n}: a patch of paint is { at, size, color, soft }; one without at or size is left out`); return []; } p.at = vec3(n, 'at', p.at); p.size = vec3(n, 'size', p.size, 1e-4, 1000); p.color = new THREE.Color(...rgb(n, p.color)).getHex(); if (p.soft !== undefined) p.soft = num(n, 'soft', p.soft, 0.001, 10); if (p.amount !== undefined) p.amount = num(n, 'amount', p.amount, 0, 1); return [p]; });
    if (o.detail) { const d = (o.detail = { ...options<NonNullable<FormOptions['detail']>>(`${w} detail`, o.detail, ['amplitude', 'scale', 'octaves', 'stretch']) }); if (d.amplitude === undefined || d.scale === undefined) { mended(`${w}: detail is { amplitude, scale }; without both there is none`); delete o.detail; } else { d.amplitude = num(w, 'detail.amplitude', d.amplitude, 0, 10, 'm'); d.scale = num(w, 'detail.scale', d.scale, 0.001, 10000, 'per metre'); if (d.octaves !== undefined) d.octaves = int(w, 'detail.octaves', d.octaves, 1, 6); if (d.stretch) d.stretch = vec3(w, 'detail.stretch', d.stretch, 0.01, 1000); } }
    const { items, painted, smallest } = compile(masses, o, w), box = new THREE.Box3(); for (const it of items) if (!it.cut) box.union(it.box);
    if (box.isEmpty()) fail(`${w}: every mass is a cut; something has to be there to carve`);
    const s = box.getSize(new THREE.Vector3()), most = Math.max(s.x, s.y, s.z), auto = Math.max(most / 420, Math.min(most / 170, smallest * 0.6)), wanted = o.cell === undefined ? auto : Math.max(most / 900, Math.min(most / 8, num(w, 'cell', o.cell, 1e-6, 1e6, 'm')));   // held to what the form's size can take: what was meant is plain, as fine or as coarse as it goes
    const tight = box.clone(), roomy = (c: number) => tight.clone().expandByScalar(c * 3 + Math.max(...items.map(i => i.k)) * 0.26 + (o.detail?.amplitude ?? 0)), may = Math.max(LEAST, Math.min(ONE_FORM, ALL_FORMS - spent));
    // Too much work at the cell that was asked for is done at a coarser one and said, not refused after it has taken all the time there is: a car's body at 11 mm took 30 seconds, and a model wrote the whole program again for it.
    let cell = wanted, cost = effort(items, roomy(cell), cell, o.detail?.amplitude ?? 0); for (let n = 0; n < 6 && cost > may && cell < most / 60; n++) { cell *= Math.max(1.08, Math.min(2, Math.sqrt(cost / may) * 1.02)); cost = effort(items, roomy(cell), cell, o.detail?.amplitude ?? 0); }
    spent += cost; if (cell > wanted * 1.001) { cell = +cell.toPrecision(3); if (o.cell !== undefined && !o.wish) note(`geo.form: cell ${wanted} m was too much work for a form of ${masses.length} masses ${[s.x, s.y, s.z].map(v => +v.toPrecision(2)).join(' by ')} m; it is made at ${cell} m. For finer detail in one place, make that part a form of its own`); }
    box.expandByScalar(cell * 3 + Math.max(...items.map(i => i.k)) * 0.26 + (o.detail?.amplitude ?? 0));
    const key = { masses: masses.map(({ of: _of, ...m }) => m), o: { ...o, color: o.color === undefined ? null : new THREE.Color(o.color).getHex() }, cell, seed, v: 3 };
    let made: Mesh; const work = (c: number) => skin(items, roomy(c), c, o, seed);
    // The harness chose the cell, so the harness coarsens it when it is too much work: an error is for a cell that was asked for.
    const go = () => { if (o.cell !== undefined) return skin(items, box, cell, o, seed); for (let c = cell; ; c *= 1.35) { try { return work(c); } catch (e) { if (!/too fine/.test(String((e as Error).message)) || c > most / 60) throw e; } } };
    try { made = unpack(cachedSync('geo.form', JSON.parse(JSON.stringify(key)), () => pack(go())).bytes); } catch (e) { if (/^geo\.form/.test(String((e as Error).message)) && !/damaged/.test(String((e as Error).message))) throw e; made = go(); }
    // More triangles than one shape may have: once more, as much coarser as that takes.
    for (let n = 0; n < 3 && made.index.length / 3 > MAX_TRIANGLES; n++) { cell = +(cell * Math.sqrt((made.index.length / 3) / MAX_TRIANGLES) * 1.08).toPrecision(3); note(`geo.form: at its cell the form has ${Math.round(made.index.length / 3).toLocaleString('en-US')} triangles, over the ${MAX_TRIANGLES.toLocaleString('en-US')} one shape may have; it is made at ${cell} m`); made = work(cell); }
    if (made.index.length / 3 > MAX_TRIANGLES) fail(`${w}: ${made.index.length / 3} triangles; the limit is ${MAX_TRIANGLES}. Give a larger cell`);
    const g = build(made.pos, made.nor, made.col, made.index, painted ? made.own : undefined); g.userData.painted = painted;
    // Where each named part is in the skin, so one part of an animal or a car's body can be looked at by itself.
    const regions: Record<string, number[]> = {}; masses.forEach(m => { if (!m.of || m.cut) return; const q = (Array.isArray(m.r) ? m.r : [m.r ?? 0]).flat(), r = Math.max(...q.map(Number)), pts = m.path ?? [m.at!], pad = m.path ? [r, r, r] : m.size!; for (const s of m.mirror ? [1, -1] : [1]) for (const p of pts) { const b = (regions[m.of] ??= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); [p[0] * s, p[1], p[2]].forEach((v, a) => { b[a] = Math.min(b[a], v - pad[a]); b[a + 3] = Math.max(b[a + 3], v + pad[a]); }); } });
    if (Object.keys(regions).length) g.userData.regions = regions;
    return stamp(g, 'form', { masses: masses.length, cell, painted }, seed);
  };
  /** The masses of one part of a larger skin, marked as that part's: spread them into the form() that makes the skin. */
  const masses = (part: string, list: Mass[]): Mass[] => { if (typeof part !== 'string' || !/^[a-z0-9][a-z0-9-]{0,59}$/.test(part)) fail("geo.masses: the first argument is the part's name in lowercase, such as 'head'"); if (!Array.isArray(list) || !list.length) fail(`geo.masses("${part}"): give a list of masses, as geo.form takes them`); return list.map(m => ({ ...m, of: part })); };
  const strands = (listed: { path: V3[]; r: number | (number | [number, number])[]; color?: Colour; up?: V3 }[], opts?: { sides?: number; steps?: number; color?: Colour }): THREE.BufferGeometry => {
    const w = 'geo.strands', o = options<{ sides?: number; steps?: number; color?: Colour }>(w, opts, ['sides', 'steps', 'color']);
    if (!Array.isArray(listed) || !listed.length) fail(`${w}: give a list of strands, each { path: [[x, y, z], ...], r: [...] }`);
    let list = (listed as unknown[]).flat(2).filter((s): s is (typeof listed)[number] => !!s && Array.isArray((s as { path?: unknown }).path) && (s as { path: unknown[] }).path.length > 1); if (list.length < listed.length) mended(`${w}: ${listed.length - list.length} of ${listed.length} strands have no path of two points or more and are left out`); if (!list.length) fail(`${w}: no strand has a path of two points or more`);
    let sides = o.sides === undefined ? 7 : int(w, 'sides', o.sides, 3, 32), steps = o.steps === undefined ? 12 : int(w, 'steps', o.steps, 1, 400); const asked = list.length * steps * sides * 2;
    // Too many triangles: fewer steps, then fewer sides, then fewer strands, as far as it takes.
    if (asked > MAX_TRIANGLES) { const fits = () => list.length * steps * sides * 2 <= MAX_TRIANGLES; while (!fits() && steps > 3) steps--; while (!fits() && sides > 3) sides--; while (!fits() && steps > 1) steps--; if (!fits()) { const most = Math.floor(MAX_TRIANGLES / (steps * sides * 2)), skip = list.length / most; list = Array.from({ length: most }, (_, i) => list[Math.floor(i * skip)]); } mended(`${w}: ${asked.toLocaleString('en-US')} triangles, and ${MAX_TRIANGLES.toLocaleString('en-US')} is the most; it is made with ${list.length} strands of ${steps} steps and ${sides} sides`); }
    const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], S = new THREE.Vector3(), U = new THREE.Vector3(), v = new THREE.Vector3(), nn = new THREE.Vector3(); let painted = o.color !== undefined;
    list.forEach((s, i) => {
      const n = `${w} strand ${i + 1}`; options(n, s, ['path', 'r', 'color', 'up']); const pts = points<V3>(n, 'path', s.path, 3, 2, 400).map(p => new THREE.Vector3(...p));
      if (s.r === undefined || (Array.isArray(s.r) && !s.r.length)) fail(`${n}: r is one radius, or a list of two or more spread along the strand`);
      // A tip that runs out to nothing is as thin as a thing can be here, and not worth a word.
      const R = (Array.isArray(s.r) ? (s.r.length < 2 ? [s.r[0], s.r[0]] : s.r) : [s.r, s.r]).map(r => (Array.isArray(r) ? (r.length < 2 ? [r[0], r[0]] : r) : [r, r]).map(q => (typeof q === 'number' && q >= 0 && q < 1e-4 ? 1e-4 : size(n, 'r', q)))), c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]), k = pos.length / 3;
      if (s.color !== undefined) painted = true; const C = rgb(n, s.color ?? o.color ?? 0xffffff), up = new THREE.Vector3(...(s.up === undefined ? [0, 1, 0] : vec3(n, 'up', s.up)));
      for (let a = 0; a <= steps; a++) {
        const t = a / steps, p = c.getPoint(t), T = c.getTangent(t); const f = t * (R.length - 1), j = Math.min(R.length - 2, Math.floor(f)), u = f - j, ra = R[j][0] + (R[j + 1][0] - R[j][0]) * u, rb = R[j][1] + (R[j + 1][1] - R[j][1]) * u;
        // Sideways to the way it runs and to up. Where it passes the vertical that turns over (a tail falling and curling under was
        // pinched in two there), so it is carried on from the step before: the same side for a flat band, no turn at all for a round one.
        const round = Math.abs(ra - rb) < 1e-9, near = S.clone().addScaledVector(T, -S.dot(T)); S.crossVectors(T, up); const lean = S.length();
        if (a > 0 && near.lengthSq() > 1e-6 && (round || lean < 0.12)) S.copy(near); else if (lean < 1e-3) S.set(1, 0, 0).addScaledVector(T, -T.x); else if (a > 0 && S.dot(near) < 0) S.negate();
        S.normalize(); U.crossVectors(S, T);
        const dark = 0.72 + 0.28 * Math.min(1, t * 3);
        for (let b = 0; b < sides; b++) { const q = (b / sides) * Math.PI * 2, x = Math.cos(q), y = Math.sin(q); v.copy(p).addScaledVector(S, x * ra).addScaledVector(U, y * rb); nn.copy(S).multiplyScalar(x / ra).addScaledVector(U, y / rb).normalize(); pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z); col.push(C[0] * dark, C[1] * dark, C[2] * dark); }
      }
      for (let a = 0; a < steps; a++) for (let b = 0; b < sides; b++) { const p = k + a * sides + b, q = k + a * sides + ((b + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides); }
      for (let b = 1; b < sides - 1; b++) index.push(k, k + b, k + b + 1, k + steps * sides, k + steps * sides + b + 1, k + steps * sides + b);
    });
    const g = build(pos, nor, col, index); g.userData.painted = painted; return stamp(g, 'strands', { strands: list.length, painted }, seed);
  };
  /** A line laid on a surface: braces on a shirt, piping, a seam, a strap round a leg. The points are only near it; the
   * line comes back on it, lifted by `lift`, with the way out of the surface at each point. */
  const onto = (target: THREE.BufferGeometry | THREE.Mesh, path: V3[], opts?: { lift?: number; steps?: number }): V3[] => {
    const w = 'geo.onto', o = options<{ lift?: number; steps?: number }>(w, opts, ['lift', 'steps']), pts = points<V3>(w, 'path', path, 3, 2, 400).map(p => new THREE.Vector3(...p)), lift = o.lift === undefined ? 0.002 : num(w, 'lift', o.lift, -10, 10, 'm'), steps = o.steps === undefined ? Math.max(24, pts.length * 6) : int(w, 'steps', o.steps, 1, 400);
    const on = (target as THREE.Mesh)?.isMesh ? (() => { const m = target as THREE.Mesh; m.updateWorldMatrix(true, false); return m.geometry.clone().applyMatrix4(m.matrixWorld); })() : geometry(w, 'the surface', target);
    const bvh = new MeshBVH(on.clone(), { indirect: true }), c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]), P = on.getAttribute('position'), index = on.index, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), out: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = c.getPoint(i / steps), hit = bvh.closestPointToPoint(p); if (!hit) fail(`${w}: the surface has no triangles`);
      const at = (k: number) => (index ? index.getX(3 * hit!.faceIndex + k) : 3 * hit!.faceIndex + k); A.fromBufferAttribute(P, at(0)); B.fromBufferAttribute(P, at(1)); C.fromBufferAttribute(P, at(2));
      out.push(hit!.point.clone().addScaledVector(B.sub(A).cross(C.sub(A)).normalize(), lift));
    }
    // The nearest places jump a little from one fold to the next: a strap spans them.
    for (let r = 0; r < 2; r++) for (let i = 1; i < out.length - 1; i++) out[i].multiplyScalar(0.5).addScaledVector(out[i - 1], 0.25).addScaledVector(out[i + 1], 0.25);
    return out.map(p => p.toArray() as V3);
  };
  const profile = (spec: { top: [number, number][]; bottom: [number, number][]; half: [number, number][]; round?: number | [number, number][]; widest?: number | [number, number][] }, opts?: { stations?: number; sides?: number }): THREE.BufferGeometry => {
    const w = 'geo.profile'; options(w, spec, ['top', 'bottom', 'half', 'round', 'widest']); const o = options<{ stations?: number; sides?: number }>(w, opts, ['stations', 'sides']);
    for (const k of ['top', 'bottom', 'half'] as const) if (spec?.[k] === undefined) fail(`${w}: give top, bottom and half: the height of its upper and lower edge and half its width, each as [along, value] points`);
    const top = curve1(w, 'top', spec.top), bot = curve1(w, 'bottom', spec.bottom), half = curve1(w, 'half', spec.half), round = curve1(w, 'round', spec.round ?? 0.8), wide = curve1(w, 'widest', spec.widest ?? 0.5);
    const zs = [spec.top, spec.bottom, spec.half].flatMap(l => (Array.isArray(l) ? l.map(p => p[0]) : [])); if (zs.length < 2) fail(`${w}: at least one of top, bottom and half has to be a list of [along, value] points, so that it is known how long the body is`); const z0 = Math.min(...zs), z1 = Math.max(...zs), M = o.stations === undefined ? 90 : int(w, 'stations', o.stations, 4, 400), S = o.sides === undefined ? 48 : int(w, 'sides', o.sides, 8, 200);
    const pos: number[] = [], index: number[] = [];
    // Stations crowd towards the ends, where a body closes quickly.
    for (let i = 0; i <= M; i++) {
      const t = i / M, z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos(Math.PI * t)) * 0.6 + (z1 - z0) * t * 0.4, a0 = top(z), b0 = bot(z), a = Math.max(a0, b0), b = Math.min(a0, b0), h = Math.max(1e-4, half(z)); if (a0 < b0 - 1e-6) mended(`${w}: at ${+z.toFixed(3)} along, the top (${+a0.toFixed(3)}) is below the bottom (${+b0.toFixed(3)}); they are taken the other way round there`);
      // round 1 is an ellipse, 0 a box with small corners.
      const e = 2 / (2 + 10 * (1 - Math.max(0, Math.min(1, round(z)))) ** 1.6), m = b + (a - b) * Math.max(0.02, Math.min(0.98, wide(z)));
      for (let k = 0; k < S; k++) { const q = (k / S) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); pos.push(h * Math.sign(c) * Math.abs(c) ** e, m + (s >= 0 ? Math.max(5e-5, a - m) : Math.max(5e-5, m - b)) * Math.sign(s) * Math.abs(s) ** e, z); }
    }
    for (let i = 0; i < M; i++) for (let k = 0; k < S; k++) { const p = i * S + k, q = i * S + ((k + 1) % S); index.push(p, q, p + S, q, q + S, p + S); }
    for (const [i, f] of [[0, 1], [M, 0]] as const) { const c = pos.length / 3; let y = 0; for (let k = 0; k < S; k++) y += pos[3 * (i * S + k) + 1]; pos.push(0, y / S, pos[3 * i * S + 2]); for (let k = 0; k < S; k++) { const p = i * S + k, q = i * S + ((k + 1) % S); if (f) index.push(c, q, p); else index.push(c, p, q); } }
    return stamp(build(pos, null, null, index), 'profile', { length: z1 - z0 }, seed);
  };
  const cover = (target: THREE.BufferGeometry | THREE.Mesh, shape: THREE.BufferGeometry, opts: { count?: number; spacing?: number; flow?: V3 | ((p: V3, n: V3) => V3); lean?: number; sink?: number; scale?: [number, number]; turn?: number; where?: (p: V3, n: V3) => boolean | number; color?: Colour | Colour[] | ((p: V3, n: V3) => Colour); seed?: number }): THREE.BufferGeometry => {
    const w = 'geo.cover'; let o = options<typeof opts>(w, opts, ['count', 'spacing', 'flow', 'lean', 'sink', 'scale', 'turn', 'where', 'color', 'seed']);
    const sc0 = o.scale as unknown; if (typeof sc0 === 'number') o = { ...o, scale: [sc0 * 0.9, sc0 * 1.1] };
    const on = (target as THREE.Mesh)?.isMesh ? (() => { const m = target as THREE.Mesh; m.updateWorldMatrix(true, false); return m.geometry.clone().applyMatrix4(m.matrixWorld); })() : geometry(w, 'the surface to cover', target), at0 = geometry(w, 'the shape', shape).clone(); let one = at0;
    if (o.count === undefined && o.spacing === undefined) { const s = extent(at0).size; o = { ...o, spacing: Math.max(1e-4, Math.min(s.x, s.z) * 0.6) }; mended(`${w}: it needs count (how many) or spacing (metres between neighbours); a spacing of ${brief(o.spacing!)} m is used, from the size of the shape`); }
    const src = on.index ? on.toNonIndexed() : on, P = src.getAttribute('position'), Nr = src.getAttribute('normal') ?? (src.computeVertexNormals(), src.getAttribute('normal')), nt = P.count / 3, area = new Float64Array(nt + 1), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let t = 0; t < nt; t++) { A.fromBufferAttribute(P, 3 * t); B.fromBufferAttribute(P, 3 * t + 1); C.fromBufferAttribute(P, 3 * t + 2); area[t + 1] = area[t] + B.sub(A).cross(C.sub(A)).length() / 2; }
    const space = o.spacing === undefined ? Math.sqrt(area[nt] / num(w, 'count', o.count, 1, 60000)) * 0.72 : num(w, 'spacing', o.spacing, 1e-4, 1000, 'm'), want = o.count ?? 60000, rnd = seeded((o.seed ?? seed) + 101), sc = o.scale ?? [0.85, 1.15];
    // Copied hundreds of times, a shape can afford few triangles: a heavy one is thinned until the whole is about 120,000.
    const guess = Math.min(want, (area[nt] / space ** 2) * 0.75), room = Math.max(12, Math.floor(120_000 / Math.max(1, guess)));
    if (triangles(one) > room) { const thin = lighter(one, room); if (thin) one = thin; }
    const each = triangles(one), max = Math.min(want, Math.floor(MAX_TRIANGLES / each)), grid = new Map<string, THREE.Vector3[]>(), placed: { p: THREE.Vector3; n: THREE.Vector3; f: number }[] = [];
    for (let tries = 0, miss = 0; placed.length < max && tries < max * 30 && miss < 3000; tries++) {
      const r = rnd() * area[nt]; let lo = 0, hi = nt; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (area[m] <= r) lo = m; else hi = m; }
      let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const c = 1 - a - b, p = new THREE.Vector3(), n = new THREE.Vector3();
      for (const [k, q] of [a, b, c].entries()) { p.addScaledVector(A.fromBufferAttribute(P, 3 * lo + k), q); n.addScaledVector(A.fromBufferAttribute(Nr, 3 * lo + k), q); } n.normalize();
      const f0 = o.where ? o.where(p.toArray(), n.toArray()) : 1, f = f0 === true ? 1 : Number(f0) || 0; if (f <= 0 || (f < 1 && rnd() > f)) { miss += o.where ? 0 : 1; continue; }
      const g = [p.x, p.y, p.z].map(v => Math.floor(v / space)); let near = false; for (let x = -1; x <= 1 && !near; x++) for (let y = -1; y <= 1 && !near; y++) for (let z = -1; z <= 1; z++) if (grid.get(`${g[0] + x},${g[1] + y},${g[2] + z}`)?.some(q => q.distanceTo(p) < space)) { near = true; break; }
      if (near) { miss++; continue; } miss = 0; const key = g.join(','); (grid.get(key) ?? grid.set(key, []).get(key)!).push(p); placed.push({ p, n, f });
    }
    if (!placed.length) { mended(`${w}: where() lets none stand on this surface, so there are none`); return stamp(speck(on), 'cover', { copies: 0, painted: false }, seed); }
    const flow = o.flow ?? [0, -1, 0], lean = THREE.MathUtils.degToRad(o.lean ?? 0), M = new THREE.Matrix4(), X = new THREE.Vector3(), Zv = new THREE.Vector3(), Yv = new THREE.Vector3(), jitter = THREE.MathUtils.degToRad(o.turn ?? 12);
    for (const k of Object.keys(one.attributes)) if (!['position', 'normal', 'color'].includes(k)) one.deleteAttribute(k); if (!one.getAttribute('normal')) one.computeVertexNormals(); const flat = one.index ? one.toNonIndexed() : one, nv = flat.getAttribute('position').count, had = flat.getAttribute('color');
    const copies = placed.map(({ p, n }) => {
      const f = typeof flow === 'function' ? flow(p.toArray(), n.toArray()) : flow; Zv.set(f[0], f[1], f[2]).addScaledVector(n, -Zv.dot(n)); if (Zv.lengthSq() < 1e-8) Zv.set(n.y, n.z, n.x).addScaledVector(n, -(n.y * n.x + n.z * n.y + n.x * n.z)); Zv.normalize().applyAxisAngle(n, (rnd() * 2 - 1) * jitter);
      X.crossVectors(n, Zv).normalize(); Yv.copy(n).applyAxisAngle(X, -lean); Zv.applyAxisAngle(X, -lean); const k = sc[0] + (sc[1] - sc[0]) * rnd(); M.makeBasis(X, Yv, Zv).scale(A.set(k, k, k)).setPosition(B.copy(p).addScaledVector(n, -(o.sink ?? 0)));
      const g = flat.clone().applyMatrix4(M), c = rgb(w, typeof o.color === 'function' ? o.color(p.toArray(), n.toArray()) : Array.isArray(o.color) ? o.color[Math.floor(rnd() * o.color.length)] : o.color ?? 0xffffff), l = 0.88 + 0.24 * rnd(), col = new Float32Array(nv * 3);
      for (let v = 0; v < nv; v++) for (let q = 0; q < 3; q++) col[3 * v + q] = c[q] * l * (had ? had.getComponent(v, q) : 1); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    });
    const g = mergeGeometries(copies, false) ?? fail(`${w}: the copies could not be merged`); for (const c of copies) c.dispose(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2)); g.userData.painted = o.color !== undefined;
    return stamp(g, 'cover', { copies: placed.length, painted: o.color !== undefined }, seed);
  };
  /** A leaf, a feather, a scale, a petal: a thin blade lying in XZ, its root at the origin and its tip along +Z, a little domed. Few triangles, for cover and scatter. */
  const leaf = (length: number, width: number, opts?: { thickness?: number; curl?: number; tip?: number; fold?: number }): THREE.BufferGeometry => {
    const w = 'geo.leaf', o = options<{ thickness?: number; curl?: number; tip?: number; fold?: number }>(w, opts, ['thickness', 'curl', 'tip', 'fold']); size(w, 'length', length); size(w, 'width', width);
    const th = o.thickness === undefined ? width * 0.12 : num(w, 'thickness', o.thickness, 0, length, 'm'), curl = THREE.MathUtils.degToRad(o.curl === undefined ? 12 : num(w, 'curl', o.curl, -360, 360)), tip = o.tip === undefined ? 0.5 : num(w, 'tip', o.tip, 0, 1), fold = o.fold === undefined ? 0.15 : num(w, 'fold', o.fold, -2, 2), N = 6, pos: number[] = [], index: number[] = [];
    // tip 0 is round like a scale, 1 long and pointed like a blade of grass; curl bends it down along its length; fold raises (or, below 0, drops) its edges.
    for (let i = 0; i <= N; i++) { const t = i / N, half = i === N ? 0 : (width / 2) * Math.min(1, Math.sin(Math.PI * Math.min(1, t * 0.72 + 0.14)) * (1 - tip * t ** 1.6)) * (i === N - 1 ? 0.8 : 1), a = curl * t, z = curl ? (length * Math.sin(a)) / curl : length * t, y = curl ? (-length * (1 - Math.cos(a))) / curl : 0; pos.push(-half, y + half * fold, z, 0, y + th * (1 - t * 0.7), z, half, y + half * fold, z); }
    for (let i = 0; i < N; i++) for (const k of [0, 1]) { const p = 3 * i + k; index.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); }
    // Seen from below too: the same again, turned over.
    const n = pos.length / 3, back = pos.slice(), all = index.slice(); for (let i = 0; i < back.length; i += 3) back[i + 1] -= 1e-5; for (let i = 0; i < index.length; i += 3) all.push(index[i] + n, index[i + 2] + n, index[i + 1] + n);
    return stamp(build([...pos, ...back], null, null, all), 'leaf', { length, width }, seed);
  };
  const noises = new Map<string, (x: number, y: number, z: number) => number>();
  /** Seeded noise at a point: about -1 to 1; ridge: 0 to 1 with sharp crests, the shape of mountains. */
  type NoiseOptions = { scale?: number; octaves?: number; ridge?: boolean; seed?: number; y?: number };
  const noise = (x: number, b: number, c?: number | NoiseOptions, d?: NoiseOptions): number => {
    // noise(x, z, { ... }) on the ground, noise(x, y, z, { ... }) in space.
    const deep = typeof c === 'number', z = deep ? c : b, opts = deep ? d : c as NoiseOptions | undefined; if (deep) return noise(x, z, { ...d, y: b });
    const o = opts ?? {}, oct = Math.max(1, Math.min(8, Math.round(o.octaves ?? 4))), key = `${o.seed ?? seed}|${oct}`; let f = noises.get(key); if (!f) { options('geo.noise', opts, ['scale', 'octaves', 'ridge', 'seed', 'y']); noises.set(key, (f = fbm(o.seed ?? seed, oct))); }
    const k = o.scale ?? 1; if (!o.ridge) return f(x * k, (o.y ?? 0) * k, z * k);
    let v = 0, a = 0.5, w = 1, q = k; const one = noises.get(`${o.seed ?? seed}|r`) ?? (() => { const h = fbm((o.seed ?? seed) + 5, 1); noises.set(`${o.seed ?? seed}|r`, h); return h; })();
    for (let i = 0; i < oct; i++) { let n = 1 - Math.min(1, Math.abs(one(x * q + i * 17.3, i * 3.1, z * q - i * 9.7)) * 1.7); n *= n; v += n * a * w; w = Math.max(0, Math.min(1, n * 2)); q *= 2.03; a *= 0.5; } return Math.min(1, v);
  };
  const terrain = (spec: { size: [number, number]; at?: [number, number]; height: (x: number, z: number) => number; color?: (x: number, z: number, y: number, slope: number) => Colour; cells?: number }): THREE.BufferGeometry => {
    const w = 'geo.terrain'; let o = options<typeof spec>(w, spec, ['size', 'at', 'height', 'color', 'cells']); if (!Array.isArray(o.size) || o.size.length !== 2) fail(`${w}: size is [width, depth] in metres`); o.size.forEach((v, i) => num(w, `size[${i}]`, v, 0.01, 100_000, 'm'));
    if (typeof o.height !== 'function') fail(`${w}: height is a function (x, z) => metres`); if (o.color !== undefined && typeof o.color !== 'function') { const one = o.color as unknown as Colour; o = { ...o, color: () => one }; }
    const cells = o.cells === undefined ? 200 : int(w, 'cells', o.cells, 2, 440), long = Math.max(...o.size), nx = Math.max(2, Math.round((cells * o.size[0]) / long)), nz = Math.max(2, Math.round((cells * o.size[1]) / long)), [ax, az] = o.at ?? [0, 0], dx = o.size[0] / nx, dz = o.size[1] / nz, X = nx + 3, H = new Float32Array(X * (nz + 3));
    for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) { const x = ax - o.size[0] / 2 + i * dx, z = az - o.size[1] / 2 + j * dz; let y = o.height(x, z); if (!Number.isFinite(y)) { mended(`${w}: height(${+x.toFixed(1)}, ${+z.toFixed(1)}) is ${y}, and it is to be a number everywhere; 0 is used there`); y = 0; } H[i + 1 + X * (j + 1)] = y; }
    const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = i + 1 + X * (j + 1), x = ax - o.size[0] / 2 + i * dx, z = az - o.size[1] / 2 + j * dz, y = H[q], a = (H[q - 1] - H[q + 1]) / (2 * dx), b = (H[q - X] - H[q + X]) / (2 * dz), l = Math.hypot(a, 1, b); pos.push(x, y, z); nor.push(a / l, 1 / l, b / l); if (o.color) col.push(...rgb(w, o.color(x, z, y, THREE.MathUtils.radToDeg(Math.acos(1 / l))))); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = i + (nx + 1) * j; index.push(p, p + nx + 1, p + 1, p + 1, p + nx + 1, p + nx + 2); }
    const g = build(pos, nor, o.color ? col : null, index); g.userData.painted = !!o.color; return stamp(g, 'terrain', { size: [...o.size], cells, painted: !!o.color }, seed);
  };
  return { form, masses, strands, onto, profile, cover, leaf, terrain, noise };
}
/** Geometry whose normals, colours and triangles are already what they should be: the finishing pass leaves it alone. */
export const READY = new Set(['form', 'strands', 'cover', 'coat', 'merge', 'terrain', 'leaf', 'wall', 'frames', 'panes', 'roof', 'patch', 'sheet']);
