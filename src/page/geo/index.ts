// The geometry vocabulary: arm.sdk.geo and arm.sdk.sdf. Every helper checks
// its arguments, returns a three.js BufferGeometry usable with part(), and records what made it in
// geometry.userData.armature. Programs never touch Manifold.
import * as THREE from 'three';
import { fail, num, options, vec3, stamp, geometry, MAX_TRIANGLES, oneOf } from './check.ts';
import { primitives } from './primitives.ts';
import { solids, type RoundExactRunner } from './solids.ts';
import { deformers } from './deform.ts';
import { finisher, initFinish, simplifyWithin } from './finish.ts';
import { sdfShapes, compile, boundsOf, maxBlend, isSdf, type Sdf } from './sdf.ts';
import { coat, type CoatKind, type CoatOptions } from './coat.ts';
import { forms, lighter, READY } from './form.ts';
import { buildings } from './building.ts';
import { sheets } from './sheet.ts';
import { initManifold, levelSet, facts, manifoldUsed, type Arrays, type Factory } from './manifold.ts';
import { measure, turns, SHARP_DEG } from './measure.ts';
import { fromArrays } from './mesh.ts';
import { SAGITTA_PX, VIEW } from './auto.ts';
import { cachedSync } from '../cache.ts';
import { MANIFOLD_WASM_BASE64 } from './embedded.ts';
import { roundExactInWorker } from './worker.ts';

export { provenance } from './check.ts';
export { PartLOD, levelsOf, type FinishOptions } from './finish.ts';
export { manifoldUsed, READY, lighter };

/** The most samples one SDF may take: about a second of work. Mandatory: without it a program could ask for hours. */
export const SDF_SAMPLES_MAX = 2_000_000;
/** The simplification error of an SDF mesh, as a share of the part's largest extent. */
const SIMPLIFY_SHARE = (SAGITTA_PX * 2 * (VIEW.radii / 2) * Math.tan(THREE.MathUtils.degToRad(VIEW.fovy) / 2)) / VIEW.height;
let embedded = false;
/** Start what the helpers need before a program runs: the solid kernel and the simplifier. Both
 * are WebAssembly and start asynchronously, while every helper is an ordinary call. An export
 * starts the kernel only if the program it holds used it. */
export async function prepareGeo(kernel = true): Promise<void> {
  const wasm = MANIFOLD_WASM_BASE64 ? Uint8Array.from(atob(MANIFOLD_WASM_BASE64), c => c.charCodeAt(0)) : undefined;
  embedded = !!wasm;
  await Promise.all([kernel ? import('manifold-3d').then(m => initManifold(m.default as unknown as Factory, wasm)) : null, initFinish()]);
}

const pack = (a: { positions: Float32Array; index: Uint32Array }): Uint8Array => {
  const out = new Uint8Array(8 + a.positions.byteLength + a.index.byteLength), head = new Uint32Array([a.positions.length, a.index.length]);
  out.set(new Uint8Array(head.buffer), 0); out.set(new Uint8Array(a.positions.buffer, a.positions.byteOffset, a.positions.byteLength), 8); out.set(new Uint8Array(a.index.buffer, a.index.byteOffset, a.index.byteLength), 8 + a.positions.byteLength);
  return out;
};
const unpack = (bytes: Uint8Array) => {
  const buf = bytes.slice().buffer, [np, ni] = new Uint32Array(buf, 0, 2);
  if (8 + 4 * (np + ni) !== bytes.byteLength || np % 3 || ni % 3) throw new Error('geo.sdf: a stored mesh is damaged');
  return { positions: new Float32Array(buf, 8, np), index: new Uint32Array(buf, 8 + 4 * np, ni) };
};

/** A level set has many more triangles than its shape needs (a sphere at the default edge comes out
 * at about 150,000). It is simplified to within `error` of the surface, but simplifiers leave the
 * odd sliver or fold turned 70 degrees or more on a smooth surface (measured with Manifold's own
 * and with meshoptimizer, with and without normals in the error). So: simplify, relax the few
 * vertices on a fold towards their neighbours, and keep the result only if it is a closed solid
 * with no fold left. On rounded forms that holds; on forms with flat faces it often does not, and
 * the level set is kept as it is (many triangles, all clean; a larger edge gives fewer). */
function simplified(raw: Arrays, error: number): { mesh: Arrays; simplified: boolean } {
  const folds = (a: Arrays) => turns(a.positions, a.index).filter(e => e.deg > SHARP_DEG);
  if (folds(raw).length) return { mesh: raw, simplified: false }; // creases of its own: leave them alone
  for (const e of [error, 2 * error]) {
    const s = simplifyWithin(raw.positions, raw.index, e); if (!s) break;
    const nv = s.positions.length / 3, near: number[][] = Array.from({ length: nv }, () => []);
    for (let t = 0; t < s.index.length; t += 3) for (let k = 0; k < 3; k++) near[s.index[t + k]].push(s.index[t + (k + 1) % 3]);
    for (let round = 0; round < 4; round++) {
      const bad = folds(s); if (!bad.length) { if (facts(s).status === 'NoError') return { mesh: s, simplified: true }; break; }
      const P = s.positions, Q = P.slice();
      for (const v of new Set(bad.flatMap(b => [b.a, b.b]))) for (let c = 0; c < 3; c++) { let sum = 0; for (const u of near[v]) sum += P[3 * u + c]; Q[3 * v + c] = (P[3 * v + c] + sum / near[v].length) / 2; }
      P.set(Q);
    }
  }
  return { mesh: raw, simplified: false };
}

export type Geo = ReturnType<typeof makeGeo>;
export function makeGeo(seed: number, note?: (text: string) => void) {
  const shapes = sdfShapes(seed);
  /** Mesh a shape made with sdf.*. The work is bounded by a sample budget and stored in the content
   * cache by the shape's own data, so the second page of a revision does not mesh it again. */
  const mesh = (shape: Sdf, opts?: { bounds?: { min: [number, number, number]; max: [number, number, number] }; edge?: number; smooth?: boolean }) => {
    if (!isSdf(shape)) fail('geo.sdf: the shape must come from sdf.* (sdf.sphere, sdf.union, ...)');
    const o = options<{ bounds?: { min: [number, number, number]; max: [number, number, number] }; edge?: number; smooth?: boolean }>('geo.sdf', opts, ['bounds', 'edge', 'smooth']);
    if (o.smooth !== undefined && typeof o.smooth !== 'boolean') fail('geo.sdf: smooth must be true or false');
    let box: THREE.Box3;
    if (o.bounds !== undefined) {
      options('geo.sdf bounds', o.bounds, ['min', 'max']);
      box = new THREE.Box3(new THREE.Vector3(...vec3('geo.sdf', 'bounds.min', o.bounds.min)), new THREE.Vector3(...vec3('geo.sdf', 'bounds.max', o.bounds.max)));
      const s = box.getSize(new THREE.Vector3()); if (!(Math.min(s.x, s.y, s.z) >= 1e-4)) fail('geo.sdf: bounds.max must be more than bounds.min on every axis');
    } else box = boundsOf(shape).expandByScalar(2 * maxBlend(shape));
    const size = box.getSize(new THREE.Vector3()), most = Math.max(size.x, size.y, size.z);
    // A 96th of the part, and not under 2 mm unless the part is so small that 2 mm would leave under 48 cells across it.
    const edge = o.edge === undefined ? Math.max(most / 96, Math.min(0.002, most / 48)) : num('geo.sdf', 'edge', o.edge, 0.0002, +(most / 4).toPrecision(3), 'm');
    // The grid is body-centred: two samples per cell. One cell of margin keeps the surface off the grid's edge.
    if (o.bounds === undefined) box.expandByScalar(edge);
    const b = box.getSize(new THREE.Vector3()), samples = (2 * b.x * b.y * b.z) / edge ** 3;
    if (samples > SDF_SAMPLES_MAX) fail(`sdf: the shape is too large for edge ${+edge.toPrecision(3)} m; give a larger edge or smaller bounds (these bounds, ${[b.x, b.y, b.z].map(v => +v.toPrecision(2)).join(' by ')} m, fit an edge of ${+(Math.cbrt((2 * b.x * b.y * b.z) / SDF_SAMPLES_MAX) * 1.005).toPrecision(2)} m or more)`);
    const min = box.min.toArray(), max = box.max.toArray();
    // Half a pixel of silhouette error in the view the segment counts assume: the part from one and a half of its length away.
    const error = most * SIMPLIFY_SHARE;
    const { bytes } = cachedSync('geo.sdf', { shape, min, max, edge, error }, () => pack(simplified(levelSet('geo.sdf', compile(shape), min, max, edge), error).mesh));
    const a = unpack(bytes);
    if (a.index.length / 3 > MAX_TRIANGLES) fail(`geo.sdf: the mesh has ${a.index.length / 3} triangles; the limit is ${MAX_TRIANGLES}. Give a larger edge`);
    return stamp(fromArrays(a.positions, a.index, o.smooth === false ? 'weighted' : 'smooth'), 'sdf', { edge, min, max, smooth: o.smooth !== false }, seed);
  };
  // In the harness an exact round runs in the geo worker under a time limit; an export has no worker to load and runs it in line.
  const runner: RoundExactRunner | null = embedded ? null : roundExactInWorker;
  return {
    ...primitives(seed), ...solids(seed, runner), ...deformers(seed), ...finisher(), ...forms(seed, note), ...buildings(seed), ...sheets(seed),
    /** What grows on a skin: fur or feathers that follow the body, in the skin's own colours (coat.ts). */
    coat: (target: THREE.BufferGeometry | THREE.Mesh, kind: CoatKind = 'fur', opts: CoatOptions = {}) => { const w = 'geo.coat', on = (target as THREE.Mesh)?.isMesh ? (() => { const m = target as THREE.Mesh; m.updateWorldMatrix(true, false); return m.geometry.clone().applyMatrix4(m.matrixWorld); })() : geometry(w, 'the skin', target); return stamp(coat(on, oneOf(w, 'the kind', kind, ['fur', 'feathers'] as const), opts, seed), 'coat', { kind, painted: true }, seed); },
    /** geo.sdf(shape) meshes a shape; geo.sdf.sphere and the rest build one (also arm.sdk.sdf). */
    sdf: Object.assign(mesh, shapes),
    /** What a geometry measures: size, triangles, whether it is a closed solid, volume, the radius of its tightest
     * rounded edges, creases (listed with { creases: true }), and its UVs' range and overlap. */
    measure: (g: THREE.BufferGeometry, opts?: { creases?: boolean }) => measure(g instanceof THREE.BufferGeometry && g.getAttribute('position') ? geometry('geo.measure', 'the shape', g) : fail('geo.measure: give a geometry'), options<{ creases?: boolean }>('geo.measure', opts, ['creases'])),
  };
}
