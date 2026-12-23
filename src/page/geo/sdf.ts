// Signed distance modelling for organic and blended forms.
// A shape is a tree of plain data made by sdf.*, never a function from the program: the harness
// compiles it, so it can bound the work, hash the tree for the content cache, and repeat it exactly.
// Distances are NEGATIVE inside, the usual convention; manifold.ts flips the sign for Manifold.
import * as THREE from 'three';
import { fail, num, size, int, options, vec3, axis, type Axis } from './check.ts';
import { fbm } from './noise.ts';

type V3 = [number, number, number];
export type Sdf =
  | { k: 'sphere'; r: number } | { k: 'box'; size: V3; radius: number } | { k: 'capsule'; a: V3; b: V3; r: number }
  | { k: 'torus'; R: number; r: number } | { k: 'cone'; r: number; h: number }
  | { k: 'union' | 'subtract' | 'intersect'; a: Sdf; b: Sdf; blend: number }
  | { k: 'translate'; s: Sdf; v: V3 } | { k: 'rotate'; s: Sdf; r: V3 } | { k: 'scale'; s: Sdf; by: number }
  | { k: 'twist' | 'bend'; s: Sdf; rate: number } | { k: 'mirror'; s: Sdf; axis: 0 | 1 | 2 }
  | { k: 'repeat'; s: Sdf; cell: V3; count: V3 } | { k: 'displace'; s: Sdf; amplitude: number; scale: number; octaves: number; seed: number };

// Only what sdf.* made is a shape: a program cannot hand in a tree it wrote by hand, unchecked.
const MADE = new WeakMap<object, { nodes: number; depth: number }>();
// The depth also bounds the cache key, which refuses data nested more than 32 deep.
const MAX_NODES = 256, MAX_DEPTH = 24;
function make<T extends Sdf>(node: T, ...children: Sdf[]): T {
  const nodes = 1 + children.reduce((n, c) => n + MADE.get(c)!.nodes, 0), depth = 1 + Math.max(0, ...children.map(c => MADE.get(c)!.depth));
  if (nodes > MAX_NODES || depth > MAX_DEPTH) fail(`sdf.${node.k}: a shape may hold at most ${MAX_NODES} operations, nested ${MAX_DEPTH} deep`);
  MADE.set(node, { nodes, depth }); return Object.freeze(node);
}
export const isSdf = (x: unknown): x is Sdf => typeof x === 'object' && x !== null && MADE.has(x);
const shape = (where: string, name: string, x: unknown): Sdf => (isSdf(x) ? x : fail(`${where}: ${name} must be a shape from sdf.*`));
const blendOf = (where: string, opts: unknown): number => { const o = options<{ blend?: number }>(where, opts, ['blend']); return o.blend === undefined ? 0 : num(where, 'blend', o.blend, 0, 10, 'm'); };

/** The functions a program builds shapes with (arm.sdk.sdf, also geo.sdf.sphere and so on). */
export function sdfShapes(seed: number) {
  const pair = (k: 'union' | 'subtract' | 'intersect') => (a: Sdf, b: Sdf, opts?: { blend?: number }) => make({ k, a: shape(`sdf.${k}`, 'the first shape', a), b: shape(`sdf.${k}`, 'the second shape', b), blend: blendOf(`sdf.${k}`, opts) }, a, b);
  return {
    sphere: (r: number) => make({ k: 'sphere', r: size('sdf.sphere', 'r', r) }),
    box: (w: number, h: number, d: number, opts?: { radius?: number }) => {
      const o = options<{ radius?: number }>('sdf.box', opts, ['radius']); size('sdf.box', 'w', w); size('sdf.box', 'h', h); size('sdf.box', 'd', d);
      return make({ k: 'box', size: [w, h, d], radius: o.radius === undefined ? 0 : num('sdf.box', 'radius', o.radius, 0, Math.min(w, h, d) / 2, 'm (half the smallest side)') });
    },
    capsule: (a: V3, b: V3, r: number) => make({ k: 'capsule', a: vec3('sdf.capsule', 'a', a), b: vec3('sdf.capsule', 'b', b), r: size('sdf.capsule', 'r', r) }),
    /** A ring about +Y: R from the axis to the tube's centre, r the tube's radius. */
    torus: (R: number, r: number) => make({ k: 'torus', R: size('sdf.torus', 'R', R), r: num('sdf.torus', 'r', r, 1e-4, R, 'm (at most R)') }),
    /** A cone standing on +Y, centred: base radius r at the bottom, the tip h above it. */
    cone: (r: number, h: number) => make({ k: 'cone', r: size('sdf.cone', 'r', r), h: size('sdf.cone', 'h', h) }),
    union: pair('union'), subtract: pair('subtract'), intersect: pair('intersect'),
    translate: (s: Sdf, v: V3) => make({ k: 'translate', s: shape('sdf.translate', 'the shape', s), v: vec3('sdf.translate', 'offset', v) }, s),
    /** Turn by [rx, ry, rz] degrees, applied in that order. */
    rotate: (s: Sdf, r: V3) => make({ k: 'rotate', s: shape('sdf.rotate', 'the shape', s), r: vec3('sdf.rotate', 'angles', r, -3600, 3600) }, s),
    scale: (s: Sdf, by: number) => make({ k: 'scale', s: shape('sdf.scale', 'the shape', s), by: num('sdf.scale', 'k', by, 0.001, 1000) }, s),
    /** Twist about +Y by `rate` degrees per metre of height. */
    twist: (s: Sdf, rate: number) => make({ k: 'twist', s: shape('sdf.twist', 'the shape', s), rate: num('sdf.twist', 'degrees per metre', rate, -3600, 3600) }, s),
    /** Bend the shape's X length up towards +Y by `rate` degrees per metre along X. */
    bend: (s: Sdf, rate: number) => make({ k: 'bend', s: shape('sdf.bend', 'the shape', s), rate: num('sdf.bend', 'degrees per metre', rate, -3600, 3600) }, s),
    /** Keep the positive side along `axis` and reflect it onto the other. */
    mirror: (s: Sdf, ax: Axis) => make({ k: 'mirror', s: shape('sdf.mirror', 'the shape', s), axis: axis('sdf.mirror', ax) }, s),
    /** `count` copies along each axis, `cell` apart, centred on the shape (a count of 1 leaves that axis alone). */
    repeat: (s: Sdf, cell: V3, count: V3) => {
      const c = vec3('sdf.repeat', 'cell', cell, 0, 1000), n = vec3('sdf.repeat', 'count', count, 1, 64);
      n.forEach((v, i) => { int('sdf.repeat', `count[${i}]`, v, 1, 64); if (v > 1 && !(c[i] >= 1e-4)) fail(`sdf.repeat: cell[${i}] must be 0.0001 m or more where count[${i}] is more than 1`); });
      return make({ k: 'repeat', s: shape('sdf.repeat', 'the shape', s), cell: c, count: n }, s);
    },
    /** Push the surface in and out by noise: `amplitude` metres at most, `scale` waves per metre. */
    displace: (s: Sdf, opts: { amplitude: number; scale: number; octaves?: number; seed?: number }) => {
      const o = options<{ amplitude: number; scale: number; octaves?: number; seed?: number }>('sdf.displace', opts ?? fail('sdf.displace: give { amplitude, scale }'), ['amplitude', 'scale', 'octaves', 'seed']);
      return make({ k: 'displace', s: shape('sdf.displace', 'the shape', s), amplitude: num('sdf.displace', 'amplitude', o.amplitude, 0, 10, 'm'), scale: num('sdf.displace', 'scale', o.scale, 0.001, 10000, 'per metre'), octaves: o.octaves === undefined ? 4 : int('sdf.displace', 'octaves', o.octaves, 1, 8), seed: o.seed === undefined ? seed : int('sdf.displace', 'seed', o.seed, 0, 2 ** 32 - 1) }, s);
    },
  };
}

type Fn = (x: number, y: number, z: number) => number;
const rad = THREE.MathUtils.degToRad;
/** Polynomial smooth minimum: h = max(k - |a - b|, 0) / k; min(a, b) - h * h * k / 4. */
const smin = (a: number, b: number, k: number) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** The distance function of a shape. */
export function compile(n: Sdf): Fn {
  switch (n.k) {
    case 'sphere': { const r = n.r; return (x, y, z) => Math.hypot(x, y, z) - r; }
    case 'box': { const R = n.radius, bx = n.size[0] / 2 - R, by = n.size[1] / 2 - R, bz = n.size[2] / 2 - R;
      return (x, y, z) => { const qx = Math.abs(x) - bx, qy = Math.abs(y) - by, qz = Math.abs(z) - bz; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - R; }; }
    case 'capsule': { const [ax, ay, az] = n.a, bx = n.b[0] - ax, by = n.b[1] - ay, bz = n.b[2] - az, bb = bx * bx + by * by + bz * bz, r = n.r;
      return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, h = bb > 0 ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / bb)) : 0; return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - r; }; }
    case 'torus': { const R = n.R, r = n.r; return (x, y, z) => Math.hypot(Math.hypot(x, z) - R, y) - r; }
    case 'cone': { const h = n.h / 2, r1 = n.r, k2x = -r1, k2y = 2 * h, kk = k2x * k2x + k2y * k2y;
      return (x, y, z) => {
        const qx = Math.hypot(x, z), cax = qx - Math.min(qx, y < 0 ? r1 : 0), cay = Math.abs(y) - h;
        const t = Math.max(0, Math.min(1, ((0 - qx) * k2x + (h - y) * k2y) / kk)), cbx = qx - 0 + k2x * t, cby = y - h + k2y * t;
        return (cbx < 0 && cay < 0 ? -1 : 1) * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
      }; }
    case 'union': { const a = compile(n.a), b = compile(n.b), k = n.blend; return (x, y, z) => smin(a(x, y, z), b(x, y, z), k); }
    case 'subtract': { const a = compile(n.a), b = compile(n.b), k = n.blend; return (x, y, z) => smax(a(x, y, z), -b(x, y, z), k); }
    case 'intersect': { const a = compile(n.a), b = compile(n.b), k = n.blend; return (x, y, z) => smax(a(x, y, z), b(x, y, z), k); }
    case 'translate': { const s = compile(n.s), [tx, ty, tz] = n.v; return (x, y, z) => s(x - tx, y - ty, z - tz); }
    case 'rotate': { const s = compile(n.s), e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(n.r[0]), rad(n.r[1]), rad(n.r[2]), 'XYZ')).invert().elements;
      return (x, y, z) => s(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z); }
    case 'scale': { const s = compile(n.s), by = n.by; return (x, y, z) => s(x / by, y / by, z / by) * by; }
    case 'twist': { const s = compile(n.s), rate = rad(n.rate); return (x, y, z) => { const c = Math.cos(rate * y), w = Math.sin(rate * y); return s(c * x + w * z, y, -w * x + c * z); }; }
    case 'bend': { const s = compile(n.s), rate = rad(n.rate); return (x, y, z) => { const c = Math.cos(rate * x), w = Math.sin(rate * x); return s(c * x + w * y, -w * x + c * y, z); }; }
    case 'mirror': { const s = compile(n.s), ax = n.axis; return (x, y, z) => s(ax === 0 ? Math.abs(x) : x, ax === 1 ? Math.abs(y) : y, ax === 2 ? Math.abs(z) : z); }
    case 'repeat': { const s = compile(n.s), c = n.cell, m = n.count;
      const fold = (p: number, i: number) => (m[i] <= 1 ? p : p - c[i] * (Math.max(0, Math.min(m[i] - 1, Math.round(p / c[i] + (m[i] - 1) / 2))) - (m[i] - 1) / 2));
      return (x, y, z) => s(fold(x, 0), fold(y, 1), fold(z, 2)); }
    case 'displace': { const s = compile(n.s), noise = fbm(n.seed, n.octaves), a = n.amplitude, f = n.scale; return (x, y, z) => s(x, y, z) + a * noise(x * f, y * f, z * f); }
  }
}

/** A box that holds the shape (not always the tightest). */
export function boundsOf(n: Sdf): THREE.Box3 {
  const B = (x: number, y: number, z: number) => new THREE.Box3(new THREE.Vector3(-x, -y, -z), new THREE.Vector3(x, y, z));
  // A deformed shape lies inside the sphere about the origin that holds the undeformed one.
  const ball = (b: THREE.Box3) => { const r = Math.max(b.min.length(), b.max.length(), new THREE.Vector3(b.min.x, b.max.y, b.min.z).length(), new THREE.Vector3(b.max.x, b.min.y, b.max.z).length(), new THREE.Vector3(b.min.x, b.min.y, b.max.z).length(), new THREE.Vector3(b.max.x, b.max.y, b.min.z).length(), new THREE.Vector3(b.min.x, b.max.y, b.max.z).length(), new THREE.Vector3(b.max.x, b.min.y, b.min.z).length()); return r; };
  switch (n.k) {
    case 'sphere': return B(n.r, n.r, n.r);
    case 'box': return B(n.size[0] / 2, n.size[1] / 2, n.size[2] / 2);
    case 'capsule': return new THREE.Box3().setFromPoints([new THREE.Vector3(...n.a), new THREE.Vector3(...n.b)]).expandByScalar(n.r);
    case 'torus': return B(n.R + n.r, n.r, n.R + n.r);
    case 'cone': return B(n.r, n.h / 2, n.r);
    // A blend adds material near the seam, at most a quarter of the blend distance.
    case 'union': return boundsOf(n.a).union(boundsOf(n.b)).expandByScalar(n.blend / 4);
    case 'subtract': return boundsOf(n.a);
    case 'intersect': { const a = boundsOf(n.a), b = boundsOf(n.b), i = a.clone().intersect(b); return i.isEmpty() ? a : i; }
    case 'translate': return boundsOf(n.s).translate(new THREE.Vector3(...n.v));
    case 'rotate': return boundsOf(n.s).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rad(n.r[0]), rad(n.r[1]), rad(n.r[2]), 'XYZ')));
    case 'scale': { const b = boundsOf(n.s); b.min.multiplyScalar(n.by); b.max.multiplyScalar(n.by); return b; }
    case 'twist': { const b = boundsOf(n.s), r = Math.max(Math.hypot(b.min.x, b.min.z), Math.hypot(b.max.x, b.max.z), Math.hypot(b.min.x, b.max.z), Math.hypot(b.max.x, b.min.z)); return new THREE.Box3(new THREE.Vector3(-r, b.min.y, -r), new THREE.Vector3(r, b.max.y, r)); }
    case 'bend': { const b = boundsOf(n.s), r = ball(b); return new THREE.Box3(new THREE.Vector3(-r, -r, b.min.z), new THREE.Vector3(r, r, b.max.z)); }
    case 'mirror': { const b = boundsOf(n.s), m = Math.max(0, b.max.getComponent(n.axis)); b.min.setComponent(n.axis, -m); b.max.setComponent(n.axis, m); return b; }
    case 'repeat': { const b = boundsOf(n.s); for (let i = 0; i < 3; i++) { const half = ((n.count[i] - 1) / 2) * n.cell[i]; b.min.setComponent(i, b.min.getComponent(i) - half); b.max.setComponent(i, b.max.getComponent(i) + half); } return b; }
    case 'displace': return boundsOf(n.s).expandByScalar(n.amplitude);
  }
}
/** The largest blend distance in a shape: the bounds are padded by twice it. */
export function maxBlend(n: Sdf): number {
  switch (n.k) {
    case 'union': case 'subtract': case 'intersect': return Math.max(n.blend, maxBlend(n.a), maxBlend(n.b));
    case 'sphere': case 'box': case 'capsule': case 'torus': case 'cone': return 0;
    default: return maxBlend(n.s);
  }
}
