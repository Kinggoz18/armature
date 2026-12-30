// What a thing made from parts does by itself in a moving scene where the request says so: cloth that the wind has, and a vessel that fills.
// Both are worked out from the time alone over what was made, so any moment can be looked at by itself. A still scene has none of this.
import * as THREE from 'three';
import { clamp, ease, type Piece } from './mesh.ts';

/** `flies`: held by one side, waves run out to the other. `hangs`: held by its top, swings and billows. `fills`: a liquid that rises. */
export interface Anim { group: string; frame: THREE.Matrix4; kind: 'flies' | 'hangs' | 'fills'; /** Held on its right side. */ right?: boolean; much?: number; fill?: Fill }
export interface Fill { /** The liquid up to a height in the vessel's own frame, with the same corners at every height. */ upTo(y: number): Piece; foot: number; top: number; /** The lip of the vessel, and how wide it is there. */ rim: number; wide: number; pour: boolean }

const TAU = 2 * Math.PI, /** Cloth comes round in this long, so the film has no seam. */ ROUND = 12, wave = (t: number, times: number, phase: number): number => Math.sin(phase - (TAU * times * t) / ROUND) - Math.sin(phase);
const CLOTHY = /curtain|drape|flag|towel|wash|laundry|linen|banner|pennant|sail|streamer|cape/, HUNG = /wash|laundry|linen|towel|curtain|drape|line\b|bunting|sheet/;
/** How a part moves in the wind, or null where it is not cloth. `names` are what the thing and the part are called. */
export function clothOf(kind: string, names: string): 'flies' | 'hangs' | null {
  const n = names.toLowerCase().replace(/[-_]/g, ' ');
  return kind === 'garment' || (kind === 'sheet' && CLOTHY.test(n)) ? 'hangs' : kind === 'banner' ? (HUNG.test(n) ? 'hangs' : 'flies') : null;
}

/** The wall of a round vessel, a wall's thickness in, filled from `foot` to a height: rings up the side, and a flat top. */
export function liquid(radius: (y: number) => number, foot: number, sides: number): (y: number) => Piece {
  const N = 16;
  return y => {
    const out: Piece = { P: [], N: [], U: [], I: [], S: [] }, row = sides + 1, high = Math.max(y, foot + 1e-5);
    const rings: [number, number, number, number][] = [[1e-6, foot, 0, -1], [radius(foot), foot, 0, -1]];
    for (let i = 0; i <= N; i++) { const at = foot + ((high - foot) * i) / N, d = (radius(at + 1e-4) - radius(at - 1e-4)) / 2e-4, l = Math.hypot(1, d); rings.push([radius(at), at, 1 / l, -d / l]); }
    rings.push([radius(high), high, 0, 1], [1e-6, high, 0, 1]);
    for (const [r, at, nr, ny] of rings) for (let j = 0; j <= sides; j++) { const a = (TAU * j) / sides, c = Math.sin(a), d = Math.cos(a); out.P.push(r * c, at, r * d); out.N.push(nr * c, ny, nr * d); out.U.push(a * r, at); out.S!.push(a * r, at, r); }
    for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < sides; j++) { const a = k * row + j, b = a + row; out.I.push(a, a + 1, b + 1, a, b + 1, b); }
    return out;
  };
}

interface Kept { g: THREE.BufferGeometry; from: Float32Array; back: THREE.Matrix4 }
/** Each mesh as it was made: its corners in the frame of its part, and the way back. */
function keep(meshes: THREE.Mesh[], frame: THREE.Matrix4): Kept[] {
  const inv = frame.clone().invert(), p = new THREE.Vector3();
  return meshes.map(o => {
    o.updateMatrixWorld(true); o.frustumCulled = false;
    const g = o.geometry, a = g.getAttribute('position'), from = new Float32Array(3 * a.count), to = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < a.count; i++) p.fromBufferAttribute(a, i).applyMatrix4(to).toArray(from, 3 * i);
    return { g, from, back: to.invert() };
  });
}
/** Every corner put where `at` says, in the part's own frame. */
function put(kept: Kept[], at: (p: THREE.Vector3, t: number) => void, t: number): void {
  const p = new THREE.Vector3();
  for (const k of kept) {
    const a = k.g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { p.fromArray(k.from, 3 * i); at(p, t); p.applyMatrix4(k.back); a.setXYZ(i, p.x, p.y, p.z); }
    a.needsUpdate = true; k.g.computeVertexNormals(); k.g.computeBoundingBox(); k.g.computeBoundingSphere();
  }
}

export interface Motion { name: string; duration: number; loop: 'once' | 'repeat'; objects: THREE.Object3D[]; at(t: number): void }
/** The motion of one of them over its meshes, set into the world by `M`. A pour adds its stream, which goes with the liquid. */
export function moving(a: Anim, meshes: THREE.Mesh[], M: THREE.Matrix4, name: string): { motion: Motion; stream?: THREE.Mesh } {
  const frame = M.clone().multiply(a.frame);
  if (a.fill) return filling(a.fill, meshes, frame, name);
  const kept = keep(meshes, frame), box = new THREE.Box3(), v = new THREE.Vector3();
  for (const k of kept) for (let i = 0; i < k.from.length; i += 3) box.expandByPoint(v.fromArray(k.from, i));
  const w = Math.max(1e-6, box.max.x - box.min.x), h = Math.max(1e-6, box.max.y - box.min.y), k = a.much ?? 1;
  const at = a.kind === 'flies'
    // Waves that run out from the held side and grow on the way; what is pushed aside is drawn in a little, and the free end lifts.
    ? (p: THREE.Vector3, t: number): void => {
      const u = clamp((a.right ? box.max.x - p.x : p.x - box.min.x) / w, 0, 1), v0 = (p.y - box.min.y) / h, out = w * 0.11 * k * u ** 0.9, z = out * (wave(t, 14, 8 * u - 1.1 * v0) + 0.35 * wave(t, 23, 14 * u + 2.3 * v0));
      p.z += z; p.x -= (a.right ? -1 : 1) * 0.12 * Math.abs(z); p.y += h * 0.05 * k * u ** 1.5 * wave(t, 11, 5 * u);
    }
    // Held along its top: it swings as a whole, the gusts running along the line, and billows towards its foot.
    : (p: THREE.Vector3, t: number): void => {
      const s = clamp((box.max.y - p.y) / h, 0, 1), long = Math.min(h, 1.5) * k, along = p.x * 2.2 / Math.max(0.5, w);
      const z = long * (s ** 1.3 * (0.16 * wave(t, 7, along) + 0.07 * wave(t, 13, 2.3 * along + 3 * s)) + s * s * 0.035 * wave(t, 23, 9 * (p.x / w) + 4 * s));
      p.z += z; p.y += 0.25 * Math.abs(z) * s; p.x += long * 0.025 * s ** 1.5 * wave(t, 9, along + 1);
    };
  return { motion: { name, duration: ROUND, loop: 'repeat', objects: [...meshes], at: t => put(kept, at, t) } };
}

/** Empty at the start; the liquid rises to its level and stays. When it is poured, a stream comes down from above while it does. */
function filling(f: Fill, meshes: THREE.Mesh[], frame: THREE.Matrix4, name: string): { motion: Motion; stream?: THREE.Mesh } {
  const START = 0.6, FULL = 5.5, FALL = 0.25, level = (t: number): number => f.foot + (f.top - f.foot) * ease(START + FALL, FULL, t);
  meshes[0].updateMatrixWorld(true);
  const back = meshes[0].matrixWorld.clone().invert().multiply(frame), kept = meshes.map(o => { o.frustumCulled = false; return o.geometry; });
  const lay = (t: number): void => {
    const q = f.upTo(level(t)), p = new THREE.Vector3(), n = new THREE.Vector3(), R = new THREE.Matrix3().getNormalMatrix(back);
    for (const g of kept) {
      const a = g.getAttribute('position') as THREE.BufferAttribute, b = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) { p.fromArray(q.P, 3 * i).applyMatrix4(back); a.setXYZ(i, p.x, p.y, p.z); n.fromArray(q.N, 3 * i).applyMatrix3(R).normalize(); b.setXYZ(i, n.x, n.y, n.z); }
      a.needsUpdate = b.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
    }
  };
  let stream: THREE.Mesh | undefined, pour: (t: number) => void = () => {};
  if (f.pour) {
    const r = f.wide * 0.13, high = f.rim + Math.max(5 * (f.rim - f.foot), 8 * f.wide) /* out of the picture: whoever pours is not seen */, geo = new THREE.CylinderGeometry(1, 1, 1, 12, 48, true), unit = Float32Array.from(geo.getAttribute('position').array);
    stream = new THREE.Mesh(geo, meshes[0].material); stream.name = `${name}-stream`; stream.frustumCulled = false;
    const p = new THREE.Vector3();
    pour = t => {
      // Its head falls when the pouring begins, and its tail follows when it stops.
      const surface = level(t), tail = high - (high - surface) * clamp((t - FULL) / FALL, 0, 1), head = high - (high - surface) * clamp((t - START) / FALL, 0, 1), on = t > START && t < FULL + FALL, a = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        const y = on ? head + (tail - head) * (unit[3 * i + 1] + 0.5) : surface, up = clamp((y - surface) / (high - surface), 0, 1), thick = on ? r * (1.15 - 0.4 * (1 - up) + 0.12 * Math.sin((y / r) * 0.9 + t * 38)) : 0;
        p.set(unit[3 * i] * thick + f.wide * 0.18 + r * 0.25 * Math.sin((y / r) * 0.23 + t * 17) * (1 - up), y, unit[3 * i + 2] * thick).applyMatrix4(back); a.setXYZ(i, p.x, p.y, p.z);
      }
      a.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
    };
  }
  const at = (t: number): void => { lay(t); pour(t); };
  at(0);
  return { motion: { name, duration: 8, loop: 'once', objects: [...meshes, ...(stream ? [stream] : [])], at }, stream };
}
