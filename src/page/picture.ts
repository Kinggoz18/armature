// The camera that took the reference picture, and what follows from knowing it: a place in the picture becomes
// a place in the scene. A model that sees can say where in a picture a thing stands far better than it can say how
// many metres away it is; with the camera's height, lens and horizon the second follows from the first.
import * as THREE from 'three';
import type { Arm } from './arm.ts';

type V3 = [number, number, number];
export interface PictureOptions { horizon?: number; eye?: number; /** Where in the picture the subject at z = 0 meets the ground: the camera's height follows from it. */ foot?: number; distance?: number; fov?: number; lens?: number; aspect?: number }
export interface Picture {
  camera: THREE.PerspectiveCamera;
  ground(u: number, v: number, y?: number | ((x: number, z: number) => number)): V3;
  lay(target: unknown, points: [number, number][], opts?: { lift?: number }): V3[];
  on(u: number, v: number, z?: number): V3;
  width(share: number, z?: number): number;
  height(share: number, z?: number): number;
  stand(u: number, vBase: number, vTop: number, opts?: { width?: number; y?: number | ((x: number, z: number) => number) }): { at: V3; height: number; width?: number; distance: number };
  see(p: V3): [number, number];
  trace(line: number[][], opts?: { z?: number; deep?: number }): { path: V3[]; r: (number | [number, number])[]; up?: V3 };
  line(points: [number, number][], z: number): (x: number, at?: number) => number;
}
/** The lens (vertical angle, degrees) a camera needs in a frame of another shape, from the lens it has in a square one.
 * A camera solved for a square keeps the square in view; a picture's camera keeps the whole picture in view, and shows
 * exactly the picture in a frame of its shape. */
export function lensAt(camera: THREE.PerspectiveCamera, square: number, aspect: number): number {
  const p = camera.userData.picture as { t: number; aspect: number } | undefined, t = Math.tan(THREE.MathUtils.degToRad(square) / 2);
  return THREE.MathUtils.radToDeg(2 * Math.atan(p ? p.t * Math.max(1, p.aspect / aspect) : t / Math.min(1, aspect)));
}
export function makePicture(arm: Arm, name: string, o: PictureOptions, reference: { width: number; height: number } | null, fail: (m: string) => never, seen?: (target: unknown, eye: V3, to: V3) => V3 | null): Picture {
  const w = `picture "${String(name).slice(0, 40)}"`, n = (k: string, v: unknown, lo: number, hi: number, d?: number): number => (v === undefined && d !== undefined ? d : typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : fail(`${w}: ${k} must be a number from ${lo} to ${hi}`));
  for (const k of Object.keys(o)) if (!['horizon', 'eye', 'foot', 'distance', 'fov', 'lens', 'aspect'].includes(k)) fail(`${w}: unknown option "${k.slice(0, 30)}"; use horizon, eye or foot, distance, fov (or lens), aspect`);
  if (o.horizon === undefined) fail(`${w}: give horizon, how far down the picture eye level is (0 is the top edge, 1 the bottom; it can be outside the picture: a view from above has it near or over the top). It is where the lines of flat, level things meet, and the height of anything as high as the camera`);
  const aspect = n('aspect', o.aspect, 0.2, 5, reference ? reference.width / reference.height : 1), V = o.lens !== undefined ? 2 * Math.atan(12 / n('lens', o.lens, 8, 400)) : THREE.MathUtils.degToRad(n('fov', o.fov, 3, 120, 40)), t = Math.tan(V / 2);
  const back = n('distance', o.distance, 0, 20000, 0), pitch = Math.atan((1 - 2 * n('horizon', o.horizon, -6, 7)) * t);
  let eye = n('eye', o.eye, 0.001, 20000, 1.6);
  if (o.foot !== undefined) {
    const s = (1 - 2 * n('foot', o.foot, -5, 6)) * t; if (!back) fail(`${w}: foot is where a subject at z = 0 meets the ground, so it needs distance too`); if (o.eye !== undefined) fail(`${w}: give eye or foot, not both: the camera's height follows from foot`);
    eye = (back * (Math.sin(pitch) - Math.cos(pitch) * s)) / (Math.cos(pitch) + Math.sin(pitch) * s); if (!(eye > 0)) fail(`${w}: foot ${o.foot} is not below the horizon ${o.horizon}: a thing that stands on the ground meets it further down the picture than eye level`);
  }
  // A square frame shows the whole picture and what lies beyond its shorter side; any other frame does the same (lensAt).
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(t * Math.max(1, aspect))), 1, Math.max(0.001, Math.min(0.5, (back || eye) / 12)), Math.max(2000, (back + eye) * 60));
  const pos = new THREE.Vector3(0, eye, back), f = new THREE.Vector3(0, -Math.sin(pitch), -Math.cos(pitch)), up = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch));
  camera.userData.picture = { t, aspect }; camera.position.copy(pos); camera.lookAt(pos.clone().add(f)); camera.updateMatrixWorld(true); arm.camera(name, camera);
  const ray = (u: number, v: number) => { n('across (u)', u, -5, 6); n('down (v)', v, -5, 6); return f.clone().addScaledVector(up, (1 - 2 * v) * t).add(new THREE.Vector3((2 * u - 1) * t * aspect, 0, 0)); };
  const on = (u: number, v: number, z = 0): V3 => { const d = ray(u, v), k = (z - back) / d.z; if (!(k > 0)) fail(`${w}.on(${u}, ${v}, ${z}): that depth is behind the camera, which stands at z = ${back} and looks towards -Z`); return pos.clone().addScaledVector(d, k).toArray(); };
  let seeking = false;
  /** Where the line of sight meets land that rises and falls: walked out along it until it is under the ground, then halved. */
  const land = (u: number, v: number, height: (x: number, z: number) => number): V3 => {
    const d = ray(u, v), at = (k: number) => pos.clone().addScaledVector(d, k), over = (k: number) => { const p = at(k); return p.y - height(p.x, p.z); }, first = Math.max(0.02, (back || eye) * 0.02); let was = first, k = first;
    if (over(first) < 0) fail(`${w}: the land is above the camera where it stands (height(${pos.x}, ${pos.z}) is ${+height(pos.x, pos.z).toFixed(2)}, the eye is at ${eye}): raise eye, or lower the land there`);
    for (let i = 0; i < 900 && k < 20000; i++) { was = k; k *= 1.013; if (over(k) <= 0) { for (let j = 0; j < 30; j++) { const m = (was + k) / 2; if (over(m) > 0) was = m; else k = m; } return at(k).toArray(); } }
    // A place read a little above the land's own skyline is on it: the crest there, which is the furthest that can be seen.
    if (v < 0.98 && !seeking) { seeking = true; try { for (let lower = v + 0.01; lower <= Math.min(1, v + 0.12); lower += 0.01) { try { const p = land(u, lower, height); arm.notes.push(`${w}: (${u}, ${v}) is above the skyline of the land there; the crest at ${lower.toFixed(2)} down was taken`); return p; } catch { /* still above it */ } } } finally { seeking = false; } }
    return fail(`${w}: the line of sight at (${u}, ${v}) never meets the land: that place in the picture is above its skyline`);
  };
  const ground = (u: number, v: number, y: number | ((x: number, z: number) => number) = 0): V3 => { if (typeof y === 'function') return land(u, v, y); const d = ray(u, v), k = (y - eye) / d.y; if (!(k > 0) || d.y === 0) fail(`${w}.ground(${u}, ${v}${y ? `, ${y}` : ''}): that point is ${y < eye ? 'at or above' : 'below'} the horizon (${o.horizon}), so the line of sight never meets the ground there. Use a point where the thing touches the ground; for something far off use on(u, v, z) with a depth`); return pos.clone().addScaledVector(d, k).toArray(); };
  // How far in front of the camera a point is, along the way it looks: from above that is more than the distance over the ground.
  const deep = (z: number, y = back > 0 ? eye - back * Math.tan(pitch) : 0) => { const d = back - z; return d > 0 ? d * Math.cos(pitch) + (eye - y) * Math.sin(pitch) : fail(`${w}: z = ${z} is behind the camera (it stands at z = ${back} and looks towards -Z)`); };
  const deep0 = (p: V3) => new THREE.Vector3(...p).sub(pos).dot(f);
  // An outline traced off the picture, as heights: over any x, how high the thing whose edge that is must stand at depth z
  // to be seen there. At another depth \`at\` it is the height that is seen at the same place in the picture.
  const line = (points: [number, number][], z: number) => {
    if (!Array.isArray(points) || points.length < 2 || points.some(p => !Array.isArray(p) || p.length !== 2)) fail(`${w}.line: give two or more [u, v] points along the edge, left to right, and the depth z it stands at`);
    const at = points.map(([u, v]) => on(u, v, z)).sort((a, b) => a[0] - b[0]), y = (x: number) => { let i = 0; while (i < at.length - 2 && x > at[i + 1][0]) i++; const a = at[i], b = at[i + 1], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; };
    return (x: number, there = z) => { const k = (back - there) / (back - z); return k > 0.02 ? eye + (y(x / k) - eye) * k : 0; };
  };
  return {
    // Places in the picture that lie on something already made: the corners of a pocket, the line of a seam.
    lay: (target, points, opts = {}) => {
      if (!seen) fail(`${w}.lay: the geometry kit is not here`); if (!Array.isArray(points) || !points.length || points.some(p => !Array.isArray(p) || p.length !== 2)) fail(`${w}.lay: give the thing it lies on (a part or its geometry) and a list of [u, v] places in the picture`);
      const lift = opts.lift === undefined ? 0 : n('lay lift', opts.lift, -10, 10), eyeAt = pos.toArray() as V3, to = points.map(p => ray(p[0], p[1])), hits = to.map(d => seen!(target, eyeAt, pos.clone().add(d).toArray() as V3));
      if (hits.every(h => !h)) fail(`${w}.lay: none of these places falls on it: seen from the camera it is somewhere else (pic.see([x, y, z]) says where a point shows)`);
      // A corner just past its edge takes the depth of the nearest one that is on it.
      return hits.map((h, i) => { const k = h ? 0 : hits.map((x, j) => [x ? Math.hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]) : Infinity, j]).sort((a, b) => a[0] - b[0])[0][1], p = new THREE.Vector3(...(h ?? on(points[i][0], points[i][1], hits[k]![2]))); return p.addScaledVector(to[i].clone().normalize(), -lift).toArray() as V3; });
    },
    camera, ground, on, line, width: (s, z = 0) => s * 2 * t * aspect * deep(z), height: (s, z = 0) => s * 2 * t * deep(z),
    stand: (u, b, top, opts = {}) => { const at = ground(u, b, opts.y ?? 0), head = on(u, top, at[2]); if (!(head[1] > at[1])) fail(`${w}.stand(${u}, ${b}, ${top}): the third number is where its top is, which must be higher in the picture (smaller) than where it stands`); return { at, height: head[1] - at[1], ...(opts.width !== undefined ? { width: opts.width * 2 * t * aspect * deep(at[2], at[1]) } : {}), distance: back - at[2] }; },
    // A limb, a tail, a strap as it is drawn: the middle of it and how thick it looks at each place.
    trace: (points, opts = {}) => {
      if (!Array.isArray(points) || points.length < 2 || points.length > 64 || points.some(p => !Array.isArray(p) || p.length < 3 || p.length > 4)) fail(`${w}.trace: give 2 to 64 points along the middle of the thing, each [across, down, thickness] (thickness as a share of the picture's width) or [across, down, thickness, z]`);
      const z = n('trace z', opts.z, -20000, 20000, 0), deep = opts.deep === undefined ? null : n('trace deep', opts.deep, 0.05, 20);
      const path = points.map(p => on(p[0], p[1], p[3] === undefined ? z : n('z', p[3], -20000, 20000))), r = points.map((p, i) => { const q = (n('thickness', p[2], 1e-4, 2) * 2 * t * aspect * deep0(path[i])) / 2; return deep === null ? q : [q, q * deep] as [number, number]; });
      // Its thickness lies in the picture and its depth along the view, whichever way it runs: against the world's up, the two change places where a leg stands straight.
      return { path, r, ...(deep === null ? {} : { up: f.clone().negate().toArray() as V3 }) };
    },
    see: p => { const q = new THREE.Vector3(...p).sub(pos), d = q.dot(f); if (!(d > 0)) fail(`${w}.see: that point is behind the camera`); return [0.5 + q.x / d / (2 * t * aspect), 0.5 - q.dot(up) / d / (2 * t)]; },
  };
}
