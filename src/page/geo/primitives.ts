// The primitives of the geometry vocabulary: shapes with
// bevelled or rounded edges, enough segments for a smooth silhouette, and no hidden defaults.
// box, cylinder, lathe and extrude are centred on their own box, as shapes.* are; sweep and loft
// stay where their points put them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LoftGeometry } from 'three/addons/geometries/LoftGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mended } from '../mend.ts';
import { fail, num, size, int, oneOf, options, points, vec3, axis, geometry, triangles, centre, stamp, MAX_TRIANGLES, type Axis } from './check.ts';
import { autoEdgeSegments, autoRadius, autoSegments } from './auto.ts';
import { faceOutwards, consistent, weld, weldTolerance } from './mesh.ts';
import { offset, type Join } from './manifold.ts';

type P2 = [number, number];
type P3 = [number, number, number];

/** Revolve a profile of [radius, y] points about +Y. `sharp[i]` splits the surface at point i so
 * its two sides shade apart. The seam is at the back (-Z), where a texture's edge shows least. */
function revolve(profile: P2[], sharp: boolean[], segments: number): THREE.BufferGeometry {
  // Outwards is to the right of the direction of travel, so the profile must run anticlockwise in (r, y).
  let area = 0; for (let i = 0; i < profile.length; i++) { const a = profile[i], b = profile[(i + 1) % profile.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const pts = area < 0 ? [...profile].reverse() : profile, crease = area < 0 ? [...sharp].reverse() : sharp, n = pts.length;
  const seg = (i: number): P2 => { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
  // One ring per point, two at a crease: [radius, y, normal r, normal y, v, the segment it starts].
  const rings: [number, number, number, number, number, boolean][] = [];
  let along = 0; const total = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1;
  for (let i = 0; i < n; i++) {
    if (i) along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const before = i > 0 ? seg(i - 1) : null, after = i < n - 1 ? seg(i) : null, v = along / total;
    if (before && after && !crease[i]) { const x = before[0] + after[0], y = before[1] + after[1], l = Math.hypot(x, y) || 1; rings.push([pts[i][0], pts[i][1], x / l, y / l, v, true]); continue; }
    if (before) rings.push([pts[i][0], pts[i][1], before[0], before[1], v, false]);
    if (after) rings.push([pts[i][0], pts[i][1], after[0], after[1], v, true]);
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [], row = segments + 1;
  for (const [r, y, nr, ny, v] of rings) for (let j = 0; j <= segments; j++) {
    const phi = Math.PI + (2 * Math.PI * j) / segments, s = j === segments ? Math.sin(Math.PI) : Math.sin(phi), c = j === segments ? Math.cos(Math.PI) : Math.cos(phi);
    pos.push(r * s, y, r * c); nor.push(nr * s, ny, nr * c); uv.push(j / segments, v);
  }
  for (let e = 0; e + 1 < rings.length; e++) {
    if (!rings[e][5]) continue; // the second ring of a crease starts the next segment
    const r0 = rings[e][0] > 1e-9, r1 = rings[e + 1][0] > 1e-9;
    for (let j = 0; j < segments; j++) {
      const a = e * row + j, b = a + 1, d = (e + 1) * row + j, c = d + 1;
      if (r0) index.push(a, b, d); if (r1) index.push(b, c, d); // a ring on the axis is a point
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
/** A quarter circle from angle a0 to a1 (radians) about (cr, cy), end points left out. */
const arc = (cr: number, cy: number, radius: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n - 1 }, (_, k) => { const a = a0 + ((a1 - a0) * (k + 1)) / n; return [cr + radius * Math.cos(a), cy + radius * Math.sin(a)] as P2; });

/** LoftGeometry turns its caps to face away from the walls, but the walls face out only when the
 * sections wind the right way round. If the two disagree, wind the sections the other way. */
function skin(sections: THREE.Vector3[][], o: { closed: boolean; capStart: boolean; capEnd: boolean }): THREE.BufferGeometry {
  const g = new LoftGeometry(sections, o);
  if (consistent(weld(g, weldTolerance(g)))) return faceOutwards(g);
  return faceOutwards(new LoftGeometry(sections.map(s => [...s].reverse()), o));
}

export function primitives(seed: number) {
  const box = (w: number, h: number, d: number, opts?: { radius?: number; segments?: number }) => {
    const o = options<{ radius?: number; segments?: number }>('geo.box', opts, ['radius', 'segments']);
    w = size('geo.box', 'w', w); h = size('geo.box', 'h', h); d = size('geo.box', 'd', d);
    const least = Math.min(w, h, d), radius = o.radius === undefined ? autoRadius(least) : Math.min(least / 2, num('geo.box', 'radius', o.radius, 0, 1e6, 'm'));
    const segments = radius === 0 ? 0 : o.segments === undefined ? autoEdgeSegments(radius, Math.max(w, h, d)) : int('geo.box', 'segments', o.segments, 1, 16);
    // RoundedBoxGeometry rounds inwards, so the box keeps its size; with no radius it is a plain box.
    const g = radius === 0 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, segments, radius);
    return stamp(g, 'box', { w, h, d, radius, segments }, seed);
  };

  const lathe = (profile: P2[], opts?: { segments?: number; smooth?: boolean }) => {
    const o = options<{ segments?: number; smooth?: boolean }>('geo.lathe', opts, ['segments', 'smooth']);
    const pts = points<P2>('geo.lathe', 'profile', profile, 2, 2, 512).map(p => [Math.abs(p[0]), p[1]] as P2); if (profile.some(p => Array.isArray(p) && p[0] < 0)) mended('geo.lathe: the first number of a point is a radius, 0 or more; one below 0 is taken as the same without its sign');
    const widest = Math.max(...pts.map(p => p[0])); if (!(widest >= 1e-4)) fail('geo.lathe: the profile lies on the axis; give at least one radius of 0.0001 m or more');
    const smooth = o.smooth !== false, segments = o.segments === undefined ? autoSegments(widest) : int('geo.lathe', 'segments', o.segments, 3, 256);
    return stamp(centre(revolve(pts, pts.map(() => !smooth), segments)), 'lathe', { points: pts.length, segments, smooth, radius: widest }, seed);
  };

  const cylinder = (r: number, h: number, opts?: { segments?: number; edge?: number; edgeSegments?: number } | number, ...rest: unknown[]): THREE.BufferGeometry => {
    const o = options<{ segments?: number; edge?: number; edgeSegments?: number }>('geo.cylinder', typeof opts === 'number' ? undefined : opts, ['segments', 'edge', 'edgeSegments']);
    // Two radii first, as three.js has them, is a cylinder that narrows.
    if (typeof opts === 'number') { const [top, bottom, tall, seg] = [r, h, opts, rest[0]]; mended('geo.cylinder is (r, h, { segments }); with two radii it is taken as geo.frustum(top, bottom, h)'); return frustum(top, bottom, tall, typeof seg === 'number' ? { segments: seg } : undefined); }
    r = size('geo.cylinder', 'r', r); h = size('geo.cylinder', 'h', h);
    const least = Math.min(2 * r, h), edge = o.edge === undefined ? autoRadius(least) : num('geo.cylinder', 'edge', o.edge, 0, least / 2, 'm (half the smaller of the diameter and the height)');
    const segments = o.segments === undefined ? autoSegments(r) : int('geo.cylinder', 'segments', o.segments, 3, 256);
    const edgeSegments = edge === 0 ? 0 : o.edgeSegments === undefined ? autoEdgeSegments(edge, Math.max(2 * r, h)) : int('geo.cylinder', 'edgeSegments', o.edgeSegments, 1, 16);
    const y = h / 2, profile: P2[] = edge === 0
      ? [[0, -y], [r, -y], [r, y], [0, y]]
      : [[0, -y], [r - edge, -y], ...arc(r - edge, -y + edge, edge, -Math.PI / 2, 0, edgeSegments), [r, -y + edge], [r, y - edge], ...arc(r - edge, y - edge, edge, 0, Math.PI / 2, edgeSegments), [r - edge, y], [0, y]];
    // A rounded rim is tangent to the cap and the side, so the surface shades as one; a square rim is a crease.
    // Points that coincide (a rim as wide as the radius, or as tall as half the height) are dropped.
    const keep = profile.map((p, i) => i === 0 || Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]) > 1e-9), pts = profile.filter((_, i) => keep[i]);
    return stamp(revolve(pts, pts.map((_, i) => edge === 0 && (i === 1 || i === 2)), segments), 'cylinder', { r, h, segments, edge, edgeSegments }, seed);
  };

  const outline2 = (where: string, name: string, x: unknown): P2[] => {
    const pts = points<P2>(where, name, x, 2, 3, 2048);
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (!(Math.abs(area) / 2 > 1e-10)) fail(`${where}: ${name} encloses no area`);
    return pts;
  };
  const extrude = (outline: P2[], depth: number, opts?: { bevel?: number; bevelSegments?: number; holes?: P2[][] }) => {
    const o = options<{ bevel?: number; bevelSegments?: number; holes?: P2[][] }>('geo.extrude', opts, ['bevel', 'bevelSegments', 'holes']);
    const pts = outline2('geo.extrude', 'outline', outline); depth = size('geo.extrude', 'depth', depth);
    if (o.holes !== undefined && !Array.isArray(o.holes)) fail('geo.extrude: holes must be a list of at most 64 outlines');
    const holes = (o.holes ?? []).slice(0, 64).map((hole, i) => outline2('geo.extrude', `holes[${i}]`, hole));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), least = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), depth);
    // With no bevel given, the edges are bevelled INWARDS, so the part measures exactly its outline
    // and depth. A bevel given by hand is three's own: it grows the part by that much on every side.
    const inset = o.bevel === undefined, bevel = inset ? autoRadius(least) : num('geo.extrude', 'bevel', o.bevel, 0, least / 2, 'm (half the smallest dimension)');
    const bevelSegments = bevel === 0 ? 0 : o.bevelSegments === undefined ? autoEdgeSegments(bevel, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), depth)) : int('geo.extrude', 'bevelSegments', o.bevelSegments, 1, 16);
    const v2 = (p: P2) => new THREE.Vector2(p[0], p[1]), shape = new THREE.Shape(pts.map(v2));
    for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(v2)));
    // Every bevel option is passed: three's defaults (thickness 0.2, size 0.1) would add 0.1 m unasked.
    const g = new THREE.ExtrudeGeometry(shape, { depth: inset ? depth - 2 * bevel : depth, steps: 1, curveSegments: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: inset ? -bevel : 0, bevelSegments: Math.max(1, bevelSegments) });
    return stamp(centre(g), 'extrude', { points: pts.length, depth, bevel, bevelSegments, inset: inset && bevel > 0, holes: holes.length }, seed);
  };

  const sections3 = (where: string, x: unknown, closed: boolean): THREE.Vector3[][] => {
    if (!Array.isArray(x) || x.length < 2 || x.length > 256) fail(`${where}: sections must be a list of 2 to 256 sections, got ${Array.isArray(x) ? x.length : typeof x}`);
    const out = (x as unknown[]).map((s, i) => points<P3>(where, `sections[${i}]`, s, 3, closed ? 3 : 2, 512).map(p => new THREE.Vector3(...p))), most = Math.max(...out.map(s => s.length)); if (out.every(s => s.length === most)) return out;
    mended(`${where}: the sections have ${[...new Set(out.map(s => s.length))].join(', ')} points, and every one needs the same number; the shorter ones are read at ${most} places`);
    return out.map(s => (s.length === most ? s : (s.length === 2 ? new THREE.LineCurve3(s[0], s[1]) : new THREE.CatmullRomCurve3(s, closed, 'centripetal')).getPoints(closed ? most : most - 1).slice(0, most)));
  };
  const flag = (where: string, name: string, x: unknown, fallback: boolean): boolean => (x === undefined ? fallback : typeof x === 'boolean' ? x : (mended(`${where}: ${name} is true or false`), !!x));
  const loft = (sections: P3[][], opts?: { closed?: boolean; capStart?: boolean; capEnd?: boolean }) => {
    const o = options<{ closed?: boolean; capStart?: boolean; capEnd?: boolean }>('geo.loft', opts, ['closed', 'capStart', 'capEnd']);
    const closed = flag('geo.loft', 'closed', o.closed, true), capStart = flag('geo.loft', 'capStart', o.capStart, true) && closed, capEnd = flag('geo.loft', 'capEnd', o.capEnd, true) && closed;
    const s = sections3('geo.loft', sections, closed);
    return stamp(skin(s, { closed, capStart, capEnd }), 'loft', { sections: s.length, points: s[0].length, closed, capStart, capEnd }, seed);
  };

  const sweep = (outline: P2[], path: P3[], opts?: { closed?: boolean; segments?: number; twist?: number }) => {
    const o = options<{ closed?: boolean; segments?: number; twist?: number }>('geo.sweep', opts, ['closed', 'segments', 'twist']);
    const pts = outline2('geo.sweep', 'outline', outline), closed = flag('geo.sweep', 'closed', o.closed, false), asked = points<P3>('geo.sweep', 'path', path, 3, closed ? 3 : 2, 256), same = (p: P3, q: P3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6;
    const way = asked.filter((p, i) => !i || !same(p, asked[i - 1])); if (closed && way.length > 3 && same(way[0], way[way.length - 1])) way.pop(); if (way.length < (closed ? 3 : 2)) fail('geo.sweep: the points of the path are all in one place');
    const twist = o.twist === undefined ? 0 : num('geo.sweep', 'twist', o.twist, -3600, 3600, 'degrees');
    // A straight path needs one step; a curved one twelve per span (a guess), more when it twists.
    const auto = way.length === 2 && !twist ? 1 : Math.min(256, Math.max(12, 12 * (way.length - (closed ? 0 : 1)), Math.ceil(Math.abs(twist) / 10)));
    let segments = o.segments === undefined ? auto : int('geo.sweep', 'segments', o.segments, 1, 512);
    if (pts.length * segments * 2 > MAX_TRIANGLES) { const fewer = Math.max(1, Math.floor(MAX_TRIANGLES / (pts.length * 2))); mended(`geo.sweep: ${pts.length} outline points over ${segments} segments is more than ${MAX_TRIANGLES.toLocaleString('en-US')} triangles; ${fewer} segments are used`); segments = fewer; }
    const curve = new THREE.CatmullRomCurve3(way.map(p => new THREE.Vector3(...p)), closed, 'centripetal'), frames = curve.computeFrenetFrames(segments, closed);
    const sections: THREE.Vector3[][] = [];
    for (let i = 0; i <= segments; i++) {
      const at = curve.getPointAt(i / segments), a = THREE.MathUtils.degToRad(twist) * (i / segments), c = Math.cos(a), s = Math.sin(a), N = frames.normals[i], B = frames.binormals[i];
      sections.push(pts.map(([x, y]) => at.clone().addScaledVector(N, x * c - y * s).addScaledVector(B, x * s + y * c)));
    }
    return stamp(skin(sections, { closed: true, capStart: !closed, capEnd: !closed }), 'sweep', { points: pts.length, path: way.length, closed, segments, twist }, seed);
  };

  /** Grow (or, with a negative delta, shrink) a closed outline; returns the new outline's points. */
  const offsetOutline = (outline: P2[], delta: number, opts?: { join?: 'round' | 'square' | 'miter' }): P2[] => {
    const o = options<{ join?: string }>('geo.offsetOutline', opts, ['join']);
    const pts = outline2('geo.offsetOutline', 'outline', outline); num('geo.offsetOutline', 'delta', delta, -100, 100, 'm');
    const join = oneOf('geo.offsetOutline', 'join', o.join ?? 'round', ['round', 'square', 'miter'] as const);
    const contours = offset(pts, delta, (join[0].toUpperCase() + join.slice(1)) as Join, autoSegments(Math.abs(delta) || 1));
    if (!contours.length) fail(`geo.offsetOutline: nothing is left after moving the outline by ${delta} m`);
    if (contours.length > 1) fail(`geo.offsetOutline: moving the outline by ${delta} m splits it into ${contours.length} pieces; use a smaller delta`);
    return contours[0];
  };

  const text = (_string?: unknown, _opts?: unknown): never => fail('geo.text is not available yet: it needs a typeface file, and the pinned three package ships none (node_modules/three has no examples/fonts). It will work once a licence-clean font is vendored');

  /** A mirrored copy across the plane through the origin that `axis` is normal to. */
  const mirror = (g: THREE.BufferGeometry, ax: Axis) => {
    geometry('geo.mirror', 'the shape', g); const k = axis('geo.mirror', ax), out = g.clone();
    out.scale(k === 0 ? -1 : 1, k === 1 ? -1 : 1, k === 2 ? -1 : 1);
    // Reflecting turns every triangle inside out: wind them back. scale() already reflected the normals.
    const idx = out.index;
    if (idx) for (let i = 0; i + 2 < idx.count; i += 3) { const b = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, b); }
    else for (const name of Object.keys(out.attributes)) { const a = out.getAttribute(name) as THREE.BufferAttribute; for (let i = 0; i + 2 < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) { const t = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, t); } }
    out.userData = {};
    return stamp(out, 'mirror', { axis: ax }, seed, [g]);
  };

  /** Copies in a row (`offset` between them) or in a ring (`radius` from `axis`), as one geometry. */
  const array = (g: THREE.BufferGeometry, opts: { count: number; offset?: P3; radius?: number; axis?: Axis }) => {
    geometry('geo.array', 'the shape', g);
    const o = options<{ count: number; offset?: P3; radius?: number; axis?: Axis }>('geo.array', opts ?? fail('geo.array: give { count, offset } or { count, radius, axis }'), ['count', 'offset', 'radius', 'axis']);
    const count = int('geo.array', 'count', o.count, 2, 512);
    if (count * triangles(g) > MAX_TRIANGLES) fail(`geo.array: ${count} copies of ${triangles(g)} triangles is more than ${MAX_TRIANGLES}; use fewer copies`);
    if ((o.offset === undefined) === (o.radius === undefined)) fail('geo.array: give either offset: [x, y, z] (a row) or radius (a ring), not both');
    const copies: THREE.BufferGeometry[] = [];
    if (o.offset !== undefined) {
      if (o.axis !== undefined) fail('geo.array: axis goes with radius; a row follows its offset');
      const d = vec3('geo.array', 'offset', o.offset);
      for (let i = 0; i < count; i++) copies.push(g.clone().translate(d[0] * i, d[1] * i, d[2] * i));
    } else {
      const radius = num('geo.array', 'radius', o.radius, 0, 1000, 'm'), k = axis('geo.array', o.axis ?? 'y'), out = (k + 1) % 3, about = new THREE.Vector3().setComponent(k, 1);
      const m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) copies.push(g.clone().translate(out === 0 ? radius : 0, out === 1 ? radius : 0, out === 2 ? radius : 0).applyMatrix4(m.makeRotationAxis(about, (2 * Math.PI * i) / count)));
    }
    const merged = mergeGeometries(copies, false) ?? fail('geo.array: the copies could not be merged');
    merged.userData = {};
    return stamp(merged, 'array', { count, offset: o.offset, radius: o.radius, axis: o.axis ?? (o.radius !== undefined ? 'y' : undefined) }, seed, [g]);
  };

  /** Several geometries as one, for one material. Lists inside lists are fine; what one has and another lacks (colours, uv) is filled in. */
  const merge = (...list: unknown[]) => {
    const parts = (list.flat(Infinity) as (THREE.BufferGeometry | THREE.Mesh)[]).filter(Boolean).map(g => { if (!(g as THREE.Mesh).isMesh) return geometry('geo.merge', 'each part', g as THREE.BufferGeometry); const m = g as THREE.Mesh; m.updateWorldMatrix(true, false); return m.geometry.clone().applyMatrix4(m.matrixWorld); });
    if (!parts.length) fail('geo.merge: give the geometries to join, for example geo.merge(a, b) or geo.merge(list)');
    const coloured = parts.some(g => g.getAttribute('color')), ready = parts.map(g => {
      const c = g.index ? g.toNonIndexed() : g.clone(); if (!c.getAttribute('normal')) c.computeVertexNormals(); const n = c.getAttribute('position').count, out = new THREE.BufferGeometry();
      // Three numbers a colour and plain floats throughout: parts that differ in either could not be joined.
      const copy = (name: string, size: number, empty: number) => { const a = c.getAttribute(name), v = new Float32Array(n * size).fill(empty); if (a) for (let i = 0; i < n; i++) for (let k = 0; k < Math.min(size, a.itemSize); k++) v[size * i + k] = a.getComponent(i, k); out.setAttribute(name, new THREE.BufferAttribute(v, size)); };
      copy('position', 3, 0); copy('normal', 3, 0); copy('uv', 2, 0); if (coloured) copy('color', 3, 1); c.dispose(); return out;
    });
    const merged = mergeGeometries(ready, false) ?? fail('geo.merge: the parts could not be joined'); for (const g of ready) g.dispose(); merged.userData = {};
    return stamp(merged, 'merge', { parts: parts.length }, seed, parts);
  };
  // Round things as every three.js programmer expects them, in metres and centred on themselves.
  const ringed = (where: string, opts: unknown, r: number) => { const o = options<{ segments?: number; sides?: number }>(where, typeof opts === 'number' ? { segments: opts } : opts, ['segments', 'sides']); return { segments: o.segments === undefined ? autoSegments(r) : int(where, 'segments', o.segments, 3, 256), sides: o.sides === undefined ? undefined : int(where, 'sides', o.sides, 3, 128) }; };
  const sphere = (r: number, opts?: { segments?: number } | number): THREE.BufferGeometry => { r = size('geo.sphere', 'r', r); const { segments } = ringed('geo.sphere', opts, r); return stamp(new THREE.SphereGeometry(r, segments, Math.max(3, Math.round(segments / 2))), 'sphere', { r, segments }, seed); };
  const frustum = (top: number, bottom: number, h: number, opts?: { segments?: number } | number): THREE.BufferGeometry => { const w = 'geo.frustum', a = top === 0 ? 0 : size(w, 'top', top), b = bottom === 0 ? 0 : size(w, 'bottom', bottom); if (!a && !b) fail(`${w}: give the radius at the top, the radius at the bottom and the height; one of the radii has to be more than 0`); h = size(w, 'h', h); const { segments } = ringed(w, opts, Math.max(a, b)); return stamp(new THREE.CylinderGeometry(a, b, h, segments), 'frustum', { top: a, bottom: b, h, segments }, seed); };
  const cone = (r: number, h: number, opts?: { segments?: number } | number): THREE.BufferGeometry => frustum(0, r, h, opts);
  const capsule = (r: number, h: number, opts?: { segments?: number } | number): THREE.BufferGeometry => { r = size('geo.capsule', 'r', r); h = h === 0 ? 0 : size('geo.capsule', 'h', h); const { segments } = ringed('geo.capsule', opts, r); return stamp(new THREE.CapsuleGeometry(r, h, Math.max(4, Math.round(segments / 4)), segments), 'capsule', { r, h, segments }, seed); };
  /** A ring standing in XY as three.js makes it: R from its middle to the middle of the bar, r the bar's own radius. */
  const torus = (R: number, r: number, opts?: { segments?: number; sides?: number } | number): THREE.BufferGeometry => { R = size('geo.torus', 'R', R); r = size('geo.torus', 'r', r); const { segments, sides } = ringed('geo.torus', opts, R); return stamp(new THREE.TorusGeometry(R, r, sides ?? Math.max(8, Math.min(32, autoSegments(r))), segments), 'torus', { R, r, segments }, seed); };
  /** A round bar along a path: a pipe, a handle, a wire frame. For hair and tails that thin out use geo.strands. */
  const tube = (path: P3[] | THREE.Curve<THREE.Vector3>, r: number, opts?: { segments?: number; sides?: number; closed?: boolean } | number): THREE.BufferGeometry => {
    const w = 'geo.tube', o = options<{ segments?: number; sides?: number; closed?: boolean }>(w, typeof opts === 'number' ? { segments: opts } : opts, ['segments', 'sides', 'closed']); r = size(w, 'r', r);
    let c: THREE.Curve<THREE.Vector3>, n = 24; if (path instanceof THREE.Curve) c = path; else { const all = points<P3>(w, 'path', path, 3, 2, 400), way = all.filter((p, i) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1], p[2] - all[i - 1][2]) > 1e-6).map(p => new THREE.Vector3(...p)); if (way.length < 2) fail(`${w}: the points of the path are all in one place`); n = way.length; c = way.length > 2 ? new THREE.CatmullRomCurve3(way, o.closed === true, 'centripetal') : new THREE.LineCurve3(way[0], way[1]); }
    const segments = o.segments === undefined ? (n === 2 ? 1 : Math.min(256, n * 10)) : int(w, 'segments', o.segments, 1, 512), sides = o.sides === undefined ? Math.max(8, Math.min(24, autoSegments(r))) : int(w, 'sides', o.sides, 3, 64), body = new THREE.TubeGeometry(c, segments, r, sides, o.closed === true); if (o.closed === true) return stamp(body, 'tube', { r, segments, sides }, seed);
    // Closed at its ends, or one looks into it.
    const ends = [0, 1].map(t => { const g = new THREE.CircleGeometry(r, sides), T = c.getTangentAt(t).multiplyScalar(t ? 1 : -1); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), T)).translate(...c.getPointAt(t).toArray()); });
    const g = merge(body, ...ends); return stamp(g, 'tube', { r, segments, sides }, seed);
  };
  return { box, cylinder, lathe, extrude, sweep, loft, offsetOutline, text, mirror, array, merge, sphere, cone, frustum, capsule, torus, tube };
}
