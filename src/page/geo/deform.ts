// Deformers: each moves every vertex by a pure function of its
// rest position, never of its index, so the result does not depend on how the mesh is triangulated.
// Long edges are split first so there are vertices to move, and normals are worked out again after.
// The spec routes solids through Manifold's warpBatch; the positions are moved here directly for
// every mesh, solid or not: the arithmetic is the same and open meshes (a vase) work too.
import * as THREE from 'three';
import { fail, num, int, options, vec3, axis, geometry, extent, stamp, provenance, type Axis } from './check.ts';
import { weld, weldTolerance, shade, build, type Soup, type Shading } from './mesh.ts';
import { fbm } from './noise.ts';

/** Refining stops here: a deformer never returns more triangles than this. */
const REFINE_MAX = 200_000;
/** Split every edge longer than `maxLen` at its midpoint until none is left (or the cap is near).
 * The choice is made per edge, so two triangles that share one always agree and no crack opens. */
export function refineLong(s: Soup, maxLen: number): Soup {
  let P = Array.from(s.P), tri = Array.from(s.tri);
  for (let pass = 0; pass < 12; pass++) {
    // A pass can make four triangles of one: it is not started unless its result fits.
    if (tri.length / 3 > REFINE_MAX / 4) break;
    const nv = P.length / 3, mid = new Map<number, number>(), next: number[] = [];
    const m = (a: number, b: number): number => {
      if (Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]) <= maxLen) return -1;
      const key = a < b ? a * nv + b : b * nv + a; let i = mid.get(key);
      if (i === undefined) { i = P.length / 3; P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2); mid.set(key, i); }
      return i;
    };
    for (let t = 0; t < tri.length; t += 3) {
      let a = tri[t], b = tri[t + 1], c = tri[t + 2], ab = m(a, b), bc = m(b, c), ca = m(c, a);
      const n = (ab >= 0 ? 1 : 0) + (bc >= 0 ? 1 : 0) + (ca >= 0 ? 1 : 0);
      if (n === 0) { next.push(a, b, c); continue; }
      if (n === 3) { next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); continue; }
      // Turn the triangle so that, with one split edge, it is ab; with two, they are ab and bc.
      for (let k = 0; k < 3 && !(n === 1 ? ab >= 0 : ab >= 0 && bc >= 0); k++) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
      if (n === 1) next.push(a, ab, c, ab, b, c); else next.push(ab, b, bc, a, ab, bc, a, bc, c);
    }
    tri = next;
    if (!mid.size) break;
  }
  return { P: new Float32Array(P), tri: new Uint32Array(tri), src: new Uint32Array(tri.length) };
}
/** One smooth normal per welded vertex. */
function vertexNormals(s: Soup): Float32Array {
  const corner = shade(s, 'smooth'), out = new Float32Array(s.P.length);
  for (let c = 0; c < s.tri.length; c++) out.set(corner.subarray(3 * c, 3 * c + 3), 3 * s.tri[c]);
  return out;
}

type Move = (x: number, y: number, z: number, out: Float32Array, at: number) => void;
/** Deformers that keep a hard-surface part hard (its creases stay creases). */
const KEEPS = new Set(['bend', 'twist', 'taper', 'lattice']);
/** How a part's normals are worked out when nobody says: the last operation that is not one of the
 * shape-keeping deformers decides. */
export function shadingOf(g: THREE.BufferGeometry): Shading {
  const p = provenance(g); if (!p) return 'weighted';
  const ops = [...(p.of ?? []), p.op], last = [...ops].reverse().find(o => !KEEPS.has(o)) ?? p.op;
  if (last === 'sdf') return p.op === 'sdf' && p.args.smooth === false ? 'weighted' : 'smooth';
  if (last === 'lathe') return p.op === 'lathe' && p.args.smooth === false ? 'weighted' : 'smooth';
  return ['displace', 'inflate', 'relax', 'round'].includes(last) ? 'smooth' : 'weighted';
}

export function deformers(seed: number) {
  const apply = (g: THREE.BufferGeometry, op: string, args: Record<string, unknown>, refineTo: number, move: (s: Soup) => Move | null) => {
    let s = weld(g, weldTolerance(g)); if (refineTo > 0) s = refineLong(s, refineTo);
    const f = move(s);
    if (f) { const P = new Float32Array(s.P.length); for (let i = 0; i < P.length; i += 3) f(s.P[i], s.P[i + 1], s.P[i + 2], P, i); s = { ...s, P }; }
    for (let i = 0; i < s.P.length; i++) if (!Number.isFinite(s.P[i])) fail(`geo.${op}: the result is not finite`);
    const out = build(s, shade(s, KEEPS.has(op) ? shadingOf(g) : 'smooth'));
    return stamp(out, op, args, seed, [g]);
  };
  const span = (g: THREE.BufferGeometry, k: 0 | 1 | 2) => { const e = extent(g); return { e, lo: e.box.min.getComponent(k), length: e.size.getComponent(k), mid: e.box.getCenter(new THREE.Vector3()) }; };
  const rad = THREE.MathUtils.degToRad;

  /** Bend the part along `axis` into an arc of `angle` degrees. The low end stays where it is; the
   * part curls towards +Y (towards +X when the axis is y). */
  const bend = (g: THREE.BufferGeometry, opts: { axis: Axis; angle: number }) => {
    geometry('geo.bend', 'the shape', g);
    const o = options<{ axis: Axis; angle: number }>('geo.bend', opts ?? fail('geo.bend: give { axis, angle }'), ['axis', 'angle']);
    const k = axis('geo.bend', o.axis), angle = num('geo.bend', 'angle', o.angle, -360, 360, 'degrees'), { e, lo, length, mid } = span(g, k), up = k === 1 ? 0 : 1;
    if (angle === 0 || !(length > 0)) return apply(g, 'bend', { axis: o.axis, angle }, 0, () => null);
    const total = rad(angle), R = length / total, c0 = mid.getComponent(up);
    return apply(g, 'bend', { axis: o.axis, angle }, e.max / 24, () => (x, y, z, out, at) => {
      const p = [x, y, z], theta = ((p[k] - lo) / length) * total, off = p[up] - c0;
      p[k] = lo + (R - off) * Math.sin(theta); p[up] = c0 + R - (R - off) * Math.cos(theta);
      out[at] = p[0]; out[at + 1] = p[1]; out[at + 2] = p[2];
    });
  };
  /** Twist about the part's centre line along `axis`: nothing at the low end, `angle` degrees at the high end. */
  const twist = (g: THREE.BufferGeometry, opts: { axis: Axis; angle: number }) => {
    geometry('geo.twist', 'the shape', g);
    const o = options<{ axis: Axis; angle: number }>('geo.twist', opts ?? fail('geo.twist: give { axis, angle }'), ['axis', 'angle']);
    const k = axis('geo.twist', o.axis), angle = num('geo.twist', 'angle', o.angle, -3600, 3600, 'degrees'), { e, lo, length, mid } = span(g, k), u = (k + 1) % 3, v = (k + 2) % 3;
    return apply(g, 'twist', { axis: o.axis, angle }, angle ? e.max / 24 : 0, () => (x, y, z, out, at) => {
      const p = [x, y, z], a = rad(angle) * (length > 0 ? (p[k] - lo) / length : 0), c = Math.cos(a), s = Math.sin(a), pu = p[u] - mid.getComponent(u), pv = p[v] - mid.getComponent(v);
      p[u] = mid.getComponent(u) + pu * c - pv * s; p[v] = mid.getComponent(v) + pu * s + pv * c;
      out[at] = p[0]; out[at + 1] = p[1]; out[at + 2] = p[2];
    });
  };
  /** Scale the cross-section along `axis`: by `from` at the low end, by `to` at the high end. */
  const taper = (g: THREE.BufferGeometry, opts: { axis: Axis; from: number; to: number }) => {
    geometry('geo.taper', 'the shape', g);
    const o = options<{ axis: Axis; from: number; to: number }>('geo.taper', opts ?? fail('geo.taper: give { axis, from, to }'), ['axis', 'from', 'to']);
    const k = axis('geo.taper', o.axis), from = num('geo.taper', 'from', o.from, 0.01, 100), to = num('geo.taper', 'to', o.to, 0.01, 100), { lo, length, mid } = span(g, k), u = (k + 1) % 3, v = (k + 2) % 3;
    return apply(g, 'taper', { axis: o.axis, from, to }, 0, () => (x, y, z, out, at) => {
      const p = [x, y, z], s = from + (to - from) * (length > 0 ? (p[k] - lo) / length : 0);
      p[u] = mid.getComponent(u) + (p[u] - mid.getComponent(u)) * s; p[v] = mid.getComponent(v) + (p[v] - mid.getComponent(v)) * s;
      out[at] = p[0]; out[at + 1] = p[1]; out[at + 2] = p[2];
    });
  };
  /** A cage over the part's box, `cells` along each axis. `moves` shifts cage corners by metres;
   * corner i + (nx + 1) * (j + (ny + 1) * k) is the i-th along x, j-th along y, k-th along z. The
   * part follows the cage (each point moves by the blend of the eight corners around it). */
  const lattice = (g: THREE.BufferGeometry, opts: { cells: [number, number, number]; moves: Record<string, [number, number, number]> }) => {
    geometry('geo.lattice', 'the shape', g);
    const o = options<{ cells: [number, number, number]; moves: Record<string, [number, number, number]> }>('geo.lattice', opts ?? fail('geo.lattice: give { cells, moves }'), ['cells', 'moves']);
    const n = vec3('geo.lattice', 'cells', o.cells, 1, 8); n.forEach((c, i) => int('geo.lattice', `cells[${i}]`, c, 1, 8));
    if (!o.moves || typeof o.moves !== 'object' || Array.isArray(o.moves)) fail('geo.lattice: moves must be an object such as { 0: [0, 0.1, 0] }');
    const nx = n[0] + 1, ny = n[1] + 1, nz = n[2] + 1, D = new Float32Array(nx * ny * nz * 3), moved: Record<string, number[]> = {};
    for (const [key, d] of Object.entries(o.moves)) {
      const i = Number(key); if (!Number.isInteger(i) || i < 0 || i >= nx * ny * nz) fail(`geo.lattice: corner ${String(key).slice(0, 12)} is not a whole number from 0 to ${nx * ny * nz - 1}`);
      D.set(vec3('geo.lattice', `moves[${i}]`, d, -100, 100), 3 * i); moved[String(i)] = [...d];
    }
    const e = extent(g), min = e.box.min, sz = e.size;
    return apply(g, 'lattice', { cells: n, moves: moved }, e.max / 24, () => (x, y, z, out, at) => {
      const f = [sz.x > 0 ? ((x - min.x) / sz.x) * n[0] : 0, sz.y > 0 ? ((y - min.y) / sz.y) * n[1] : 0, sz.z > 0 ? ((z - min.z) / sz.z) * n[2] : 0];
      const i0 = f.map((v, a) => Math.max(0, Math.min(n[a] - 1, Math.floor(v)))), t = f.map((v, a) => Math.max(0, Math.min(1, v - i0[a])));
      let dx = 0, dy = 0, dz = 0;
      for (let c = 0; c < 8; c++) {
        const a = c & 1, b = (c >> 1) & 1, d = (c >> 2) & 1, w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]), q = 3 * (i0[0] + a + nx * (i0[1] + b + ny * (i0[2] + d)));
        dx += w * D[q]; dy += w * D[q + 1]; dz += w * D[q + 2];
      }
      out[at] = x + dx; out[at + 1] = y + dy; out[at + 2] = z + dz;
    });
  };
  /** Push the surface in and out along its normals by seeded noise: `amplitude` metres at most, `scale` waves per metre. */
  const displace = (g: THREE.BufferGeometry, opts: { amplitude: number; scale: number; octaves?: number; seed?: number }) => {
    geometry('geo.displace', 'the shape', g);
    const o = options<{ amplitude: number; scale: number; octaves?: number; seed?: number }>('geo.displace', opts ?? fail('geo.displace: give { amplitude, scale }'), ['amplitude', 'scale', 'octaves', 'seed']);
    const e = extent(g), amplitude = num('geo.displace', 'amplitude', o.amplitude, 0, +(e.max / 2).toPrecision(3), 'm (half the part)'), scale = num('geo.displace', 'scale', o.scale, 0.001, 10000, 'per metre');
    const octaves = o.octaves === undefined ? 4 : int('geo.displace', 'octaves', o.octaves, 1, 8), s0 = o.seed === undefined ? seed : int('geo.displace', 'seed', o.seed, 0, 2 ** 32 - 1), noise = fbm(s0, octaves);
    // Fine enough to show a wave of the first octave, but no finer than a 96th of the part.
    return apply(g, 'displace', { amplitude, scale, octaves, seed: s0 }, Math.max(e.max / 96, Math.min(e.max / 24, 1 / (4 * scale))), s => {
      const N = vertexNormals(s);
      return (x, y, z, out, at) => { const d = amplitude * noise(x * scale, y * scale, z * scale); out[at] = x + N[at] * d; out[at + 1] = y + N[at + 1] * d; out[at + 2] = z + N[at + 2] * d; };
    });
  };
  /** Move the surface out along its normals by `distance` metres (in, when negative). */
  const inflate = (g: THREE.BufferGeometry, distance: number) => {
    geometry('geo.inflate', 'the shape', g);
    const e = extent(g), d = num('geo.inflate', 'distance', distance, -+(e.min / 2).toPrecision(3), +e.max.toPrecision(3), 'm');
    return apply(g, 'inflate', { distance: d }, 0, s => { const N = vertexNormals(s); return (x, y, z, out, at) => { out[at] = x + N[at] * d; out[at + 1] = y + N[at + 1] * d; out[at + 2] = z + N[at + 2] * d; }; });
  };
  /** Taubin smoothing: each pass pulls every vertex towards its neighbours' average by `lambda`,
   * then pushes it back by `mu`, which smooths without shrinking. */
  const relax = (g: THREE.BufferGeometry, opts?: { iterations?: number; lambda?: number; mu?: number }) => {
    geometry('geo.relax', 'the shape', g);
    const o = options<{ iterations?: number; lambda?: number; mu?: number }>('geo.relax', opts, ['iterations', 'lambda', 'mu']);
    const iterations = o.iterations === undefined ? 5 : int('geo.relax', 'iterations', o.iterations, 1, 100), lambda = o.lambda === undefined ? 0.5 : num('geo.relax', 'lambda', o.lambda, 0.01, 1), mu = o.mu === undefined ? -0.53 : num('geo.relax', 'mu', o.mu, -1.1, 0);
    return apply(g, 'relax', { iterations, lambda, mu }, 0, s => {
      const nv = s.P.length / 3, near: Set<number>[] = Array.from({ length: nv }, () => new Set<number>());
      for (let t = 0; t < s.tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.tri[t + k], b = s.tri[t + (k + 1) % 3]; near[a].add(b); near[b].add(a); }
      let P = Float32Array.from(s.P);
      const step = (f: number) => { const Q = new Float32Array(P.length); for (let v = 0; v < nv; v++) { let x = 0, y = 0, z = 0; for (const u of near[v]) { x += P[3 * u]; y += P[3 * u + 1]; z += P[3 * u + 2]; } const n = near[v].size || 1; Q[3 * v] = P[3 * v] + f * (x / n - P[3 * v]); Q[3 * v + 1] = P[3 * v + 1] + f * (y / n - P[3 * v + 1]); Q[3 * v + 2] = P[3 * v + 2] + f * (z / n - P[3 * v + 2]); } P = Q; };
      for (let i = 0; i < iterations; i++) { step(lambda); step(mu); }
      return (_x, _y, _z, out, at) => { out[at] = P[at]; out[at + 1] = P[at + 1]; out[at + 2] = P[at + 2]; };
    });
  };
  return { bend, twist, taper, lattice, displace, inflate, relax };
}
