// Parameters and objectives (level 3). The program declares free
// parameters with ranges and an apply(value) function, and what to minimise, maximise or hit; the
// harness searches. Hard gates stay on during the search and every term is reported.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Arm } from './arm.ts';
import { Meter, meshesUnder } from './meter.ts';
import { minimizeBox } from '../shared/optim.ts';
import { distance, overlaps, penetration, isBackdropMesh, normaliseId, shown, CONTACT, type Body } from './sense.ts';
import { fingerprint } from './motion.ts';
import { resolveObjects } from './shot.ts';

export interface Param { name: string; min: number; max: number; init: number; value: number; apply: (v: number) => void }
export type MetricName = 'occlusion' | 'frameShare' | 'distance' | 'height' | 'custom';
export interface MetricSpec { metric: MetricName; of?: THREE.Object3D | string; from?: string; a?: THREE.Object3D | string; b?: THREE.Object3D | string; fn?: () => number; label?: string }
export interface Objective extends MetricSpec { kind: 'minimize' | 'maximize' | 'target'; value?: number; weight: number; text: string }
const PX = 96;
const fmt = (v: number) => (Number.isFinite(v) ? (Math.abs(v) >= 100 ? v.toFixed(0) : v.toPrecision(3)) : String(v));

export function metricText(m: MetricSpec): string {
  const n = (o: THREE.Object3D | string | undefined) => (o === undefined ? '?' : typeof o === 'string' ? normaliseId(o) : o.name || o.type);
  switch (m.metric) {
    case 'occlusion': case 'frameShare': return `${m.metric} of ${n(m.of)} from "${m.from}"`;
    case 'distance': return `distance(${n(m.a)}, ${n(m.b)})`;
    case 'height': return `height of ${n(m.of)}`;
    default: return m.label ?? 'custom';
  }
}

/** BVHs kept for the length of one search, rebuilt when a geometry or its positions change. */
class Geometry {
  private bvh = new Map<THREE.BufferGeometry, { v: number; bvh: MeshBVH }>();
  of(g: THREE.BufferGeometry): MeshBVH {
    const v = (g.attributes.position as THREE.BufferAttribute).version ?? 0, hit = this.bvh.get(g);
    if (hit && hit.v === v) return hit.bvh;
    const bvh = new MeshBVH(g); this.bvh.set(g, { v, bvh }); return bvh;
  }
  body(m: THREE.Mesh): Body | null {
    const pos = m.geometry?.attributes.position;
    if (!pos || pos.count < 3 || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return null;
    m.updateMatrixWorld(true);
    const matrix = m.matrixWorld.clone();
    if (!matrix.elements.every(Number.isFinite)) return { id: m.name, assembly: m.name, mesh: m, instance: -1, geometry: m.geometry, bvh: null as never, matrix, box: new THREE.Box3(), tris: 0, finite: false, backdrop: false };
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox!.clone().applyMatrix4(matrix);
    const tris = (m.geometry.index ? m.geometry.index.count : pos.count) / 3;
    return { id: m.name, assembly: m.name, mesh: m, instance: -1, geometry: m.geometry, bvh: this.of(m.geometry), matrix, box, tris, finite: true, backdrop: false };
  }
}

/** Occlusion (share hidden) or frameShare (unoccluded share of the frame) of some meshes from a
 * camera: the one definition, for parameter searches and for shots steered by an objective. */
export function viewMetric(meter: Meter, camera: THREE.Camera, meshes: Set<THREE.Object3D>, metric: 'occlusion' | 'frameShare', px: number): number {
  const v = meter.view(camera, meshes, px);
  return metric === 'occlusion' ? v.occlusion : v.coverage;
}

/** Measures a metric on the live scene. */
export function measureMetric(arm: Arm, meter: Meter, geo: Geometry, m: MetricSpec): number {
  switch (m.metric) {
    case 'occlusion': case 'frameShare': {
      const cam = arm.cameras.get(String(m.from))?.camera; if (!cam) throw new Error(`objective ${metricText(m)}: no camera named "${m.from}"`);
      return viewMetric(meter, cam, meshesUnder(resolveObjects(arm, [m.of!], `objective ${metricText(m)}`)), m.metric, PX);
    }
    case 'distance': {
      const [A, B] = [m.a!, m.b!].map(o => [...meshesUnder(resolveObjects(arm, [o], `objective ${metricText(m)}`))].map(x => geo.body(x as THREE.Mesh)).filter((x): x is Body => !!x && x.finite));
      let best = Infinity; for (const a of A) for (const b of B) { if (boxGap(a.box, b.box) >= best) continue; best = Math.min(best, overlaps(a, b) ? 0 : distance(a, b)); }
      return best;
    }
    case 'height': { const box = new THREE.Box3(); for (const x of meshesUnder(resolveObjects(arm, [m.of!], `objective ${metricText(m)}`))) box.expandByObject(x, true); return box.max.y; }
    case 'custom': { const v = m.fn!(); if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`objective ${metricText(m)}: fn() returned ${String(v)}, not a finite number`); return v; }
  }
}
/** Gap between two boxes (0 when they touch or overlap). */
const boxGap = (a: THREE.Box3, b: THREE.Box3) => Math.hypot(Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x), Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y), Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z));
/** A mesh's key across rebuilds: its name, or its object id when it has none. */
const keyOf = (m: THREE.Object3D) => (m.name ? `n:${m.name}` : `i:${m.id}`);
const pairKey = (a: THREE.Object3D, b: THREE.Object3D) => { const x = keyOf(a), y = keyOf(b); return x < y ? `${x}|${y}` : `${y}|${x}`; };
const termCost = (o: Objective, v: number) => o.weight * (o.kind === 'minimize' ? v : o.kind === 'maximize' ? -v : Math.abs(v - o.value!));

/** The hard terms during a search: no new overlap (deeper than 2 mm) between objects that did not overlap at the start
 * (parts of one assembly, attached pairs and declared overlaps excepted), no object newly outside
 * the stage bounds or below the ground, and nothing non-finite. The meshes are collected afresh at
 * every evaluation, so a mesh that apply() builds is checked too (a board rebuilt by
 * apply grew through a wall while the report said "HARD none"). Meshes are keyed by name, so a
 * rebuilt mesh with the same name keeps its start exemption; an unnamed one is new each time. */
class HardTerms {
  private start = new Set<string>();
  private outStart = new Set<string>();
  private arm: Arm; private geo: Geometry; private joints: { child: THREE.Object3D; parent: THREE.Object3D }[];
  constructor(arm: Arm, geo: Geometry, joints: { child: THREE.Object3D; parent: THREE.Object3D }[]) {
    this.arm = arm; this.geo = geo; this.joints = joints;
    for (const [k, depth] of this.measure().pairs) if (depth > CONTACT) this.start.add(k);
    for (const o of this.outside()) if (o.by > 0.002) this.outStart.add(keyOf(o.mesh));
  }
  private meshes(): THREE.Mesh[] { const out: THREE.Mesh[] = []; this.arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && shown(o) && !isBackdropMesh(o)) out.push(o as THREE.Mesh); }); return out; }
  private bodies(): Body[] { return this.meshes().map(m => this.geo.body(m)).filter((b): b is Body => !!b); }
  private measure(): { pairs: Map<string, number>; names: Map<string, string>; nonFinite: string[] } {
    const arm = this.arm, all = this.bodies(), pairs = new Map<string, number>(), names = new Map<string, string>(), nonFinite = all.filter(b => !b.finite).map(b => b.id || 'a mesh');
    const declared = new Set<THREE.Object3D | string>(arm.assemblies.keys());
    const rootOf = (m: THREE.Object3D) => { let root = m; for (let p = m.parent; p && p !== arm.scene; p = p.parent) if (p.userData.armatureAssembly || declared.has(p) || declared.has(p.name)) root = p; return root; };
    const exempt = new Set<string>();
    for (const j of this.joints) for (const a of meshesUnder([j.child])) for (const b of meshesUnder([j.parent])) exempt.add(pairKey(a, b));
    for (const e of arm.exceptions) if (e.gate === 'no-overlap') {
      try { const [a, b] = e.targets.map(t => meshesUnder(resolveObjects(arm, [t], 'allow.overlap'))); for (const x of a) for (const y of b) exempt.add(pairKey(x, y)); } catch { /* an id not built yet */ }
    }
    const live = all.filter(b => b.finite);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (!a.box.intersectsBox(b.box) || rootOf(a.mesh) === rootOf(b.mesh)) continue;
      const k = pairKey(a.mesh, b.mesh);
      if (exempt.has(k) || this.start.has(k)) continue;
      // Touching is not overlapping: only penetration past the contact tolerance is a violation,
      // measured as the no-overlap gate measures it. Any penetration costs, so the search aims for
      // contact rather than the gate's tolerance (a touching pair once exempted at the start let a
      // ball be pushed into a cube).
      if (!overlaps(a, b)) continue;
      const i2 = a.box.clone().intersect(b.box), s = i2.getSize(new THREE.Vector3());
      if (Math.min(s.x, s.y, s.z) <= 1e-5) continue;
      const depth = penetration(a, b, 1e-4).depth;
      if (depth > 1e-5) { pairs.set(k, depth); names.set(k, `${a.mesh.name || 'a mesh'} overlaps ${b.mesh.name || 'a mesh'}`); }
    }
    return { pairs, names, nonFinite };
  }
  private outside(): { mesh: THREE.Object3D; by: number }[] {
    const B = this.arm.stageOptions.bounds, ground = this.arm.stageOptions.ground !== false, out: { mesh: THREE.Object3D; by: number }[] = [];
    for (const b of this.bodies()) {
      if (!b.finite) continue;
      let by = 0;
      if (B) by = Math.max(by, b.box.max.x - B[0] / 2, -B[0] / 2 - b.box.min.x, b.box.max.z - B[2] / 2, -B[2] / 2 - b.box.min.z, b.box.max.y - B[1]);
      if (ground) by = Math.max(by, -b.box.min.y);
      if (by > 0) out.push({ mesh: b.mesh, by });
    }
    return out;
  }
  /** 0 when every hard term holds; otherwise a penalty that grows continuously with the depth or
   * distance of each violation, and the violations in words. */
  now(): { cost: number; list: string[] } {
    const m = this.measure(), list: string[] = [];
    let cost = 0;
    for (const [k, depth] of m.pairs) {
      cost += 10 * depth + 100 * Math.max(0, depth - CONTACT);
      if (depth > CONTACT) list.push(`${m.names.get(k)} by ${(depth * 1000).toFixed(1)} mm`);
    }
    for (const o of this.outside()) if (!this.outStart.has(keyOf(o.mesh))) { cost += 50 * o.by; if (o.by > 0.002) list.push(`${o.mesh.name || 'a mesh'} is ${o.by.toFixed(3)} m outside the stage`); }
    for (const id of m.nonFinite) { cost += 100; list.push(`${id} is non-finite`); }
    return { cost, list };
  }
}

const sceneFingerprint = (arm: Arm) => JSON.stringify(fingerprint(arm.scene, [...arm.cameras.values()].map(e => e.camera)).parts);

/** Search the parameters against the objectives. Keeps the best only if no hard term is violated
 * and the weighted total is no worse than at the start; checks that apply() is pure. */
export function solveParams(arm: Arm, meter: Meter, params: Param[], objectives: Objective[], joints: { child: THREE.Object3D; parent: THREE.Object3D }[], budget?: number): { lines: string[]; problems: string[] } {
  const names = params.map(p => `"${p.name}"`).join(', ');
  if (!objectives.length) throw new Error(`param ${names}: declare objectives (objective.minimize, maximize or target) for the search`);
  // No result is accepted on one metric. One term alone rewards
  // anything that moves it: maximising a vase's frameShare grew the vase 8 times.
  const quantities = new Set(objectives.map(o => (o.metric === 'custom' ? `custom:${o.label}` : metricText(o))));
  if (quantities.size < 2) throw new Error(`param ${names}: give at least two objectives on different quantities (no result is accepted on one metric). With only ${objectives[0].text}, the search rewards anything that moves it (maximising a vase's frameShare grew the vase 8 times). Add what must also hold, for example objective.target('height', 0.3, { of: vase }).`);
  if (objectives.every(o => o.metric === 'custom')) throw new Error(`param ${names}: at least one objective must be measured by the harness (occlusion, frameShare, distance or height); fn() terms are your own numbers and are not checked`);
  // Budget grows with the number of parameters (five box positions with four gap
  // targets made no progress in 200 evaluations), and the first steps are a tenth of each range.
  const evalsAllowed = budget ?? Math.max(200, 60 * params.length);
  const geo = new Geometry();
  const applyAll = (x: number[]) => { params.forEach((p, i) => { p.value = p.min + x[i] * (p.max - p.min); p.apply(p.value); }); arm.scene.updateMatrixWorld(true); meter.refresh(); };
  const x0 = params.map(p => (p.init - p.min) / (p.max - p.min));
  applyAll(x0);
  const hard = new HardTerms(arm, geo, joints);
  const terms = () => objectives.map(o => measureMetric(arm, meter, geo, o));
  const total = (v: number[], h: number) => v.reduce((s, x, i) => s + termCost(objectives[i], x), 0) + 100 * h;
  const v0 = terms(), h0 = hard.now(), t0 = total(v0, h0.cost);
  let evals = 0;
  const r = minimizeBox(x => { evals++; applyAll(x); return total(terms(), hard.now().cost); }, x0, { maxEvals: evalsAllowed, seed: arm.seed * 613 + params.length, sigma: 0.1, local: true });
  applyAll(r.x);
  let v1 = terms(), h1 = hard.now(), t1 = total(v1, h1.cost), kept = true;
  const problems: string[] = [];
  if (h1.list.length || t1 > t0 + 1e-12) {
    kept = false;
    problems.push(h1.list.length ? `every better setting found breaks a hard rule (${h1.list.slice(0, 3).join('; ')}); the starting values are kept` : 'no setting found beats the starting values; they are kept');
    applyAll(x0); v1 = terms(); h1 = hard.now(); t1 = total(v1, h1.cost);
  }
  // A target that ends off by more than its tolerance is unmet, as a relation would be.
  const tol = (o: Objective) => (o.metric === 'distance' || o.metric === 'height' ? 0.005 : o.metric === 'custom' ? Math.max(1e-3, 0.02 * Math.abs(o.value!)) : 0.02);
  objectives.forEach((o, i) => { if (o.kind === 'target' && Math.abs(v1[i] - o.value!) > tol(o)) problems.push(`${o.text} ends at ${fmt(v1[i])}, ${fmt(Math.abs(v1[i] - o.value!))} off; ${o.metric === 'custom' ? 'check your fn()' : 'widen a parameter\'s range, add a parameter, or change the target'}`); });
  // Purity: each parameter set to another value and back must leave the scene as it was.
  const final = params.map(p => (p.value - p.min) / (p.max - p.min)), fp = sceneFingerprint(arm);
  params.forEach((p, i) => {
    const other = final.slice(); other[i] = final[i] > 0.5 ? 0 : 1;
    applyAll(other); applyAll(final);
    if (sceneFingerprint(arm) !== fp) throw new Error(`param "${p.name}": apply(value) is not a pure function of the value; after setting ${fmt(p.min + other[i] * (p.max - p.min))} and then ${fmt(p.value)} again the scene differs. Set everything it changes from the value alone (for example scale from the value, not scale *= ...).`);
  });
  const custom = ' (your own measure, not checked by the harness)';
  const lines = [
    `SOLVE params: ${params.length} parameter${params.length > 1 ? 's' : ''}, ${objectives.length} terms and the hard rules · ${evals} of ${evalsAllowed} evaluations · ${kept ? 'kept the best' : 'kept the start'} (total ${fmt(t0)} -> ${fmt(t1)})${problems.length ? ' · UNMET' : ''}`,
    ...params.map(p => ` ${p.name.padEnd(20)} ${fmt(p.init)} -> ${fmt(p.value)} (range ${fmt(p.min)} to ${fmt(p.max)})`),
    ...objectives.map((o, i) => ` TERM ${o.text.padEnd(44)} ${fmt(v0[i])} -> ${fmt(v1[i])}${o.weight !== 1 ? ` (weight ${o.weight})` : ''}${termCost(o, v1[i]) > termCost(o, v0[i]) + 1e-9 ? ' (traded off)' : ''}${o.metric === 'custom' ? custom : ''}`),
    ` HARD ${h1.list.length ? h1.list.slice(0, 4).join('; ') : 'none: no new overlap, nothing newly outside, all finite'}`,
    ...problems.map(p => ` UNMET ${p}`),
  ];
  return { lines, problems };
}

/** Probe: the metrics at each value of one parameter, then the parameter restored. */
export function sweep(arm: Arm, meter: Meter, params: Param[], name: string, values: number[], metrics: MetricSpec[]): { rows: { value: number; metrics: number[] }[]; text: string } {
  const p = params.find(q => q.name === name);
  if (!p) throw new Error(`sweep: no parameter named "${name}"${params.length ? `; declared: ${params.map(q => q.name).join(', ')}` : ''}`);
  if (!Array.isArray(values) || !values.length || values.length > 50) throw new Error('sweep: give 1 to 50 values');
  if (!Array.isArray(metrics) || !metrics.length) throw new Error('sweep: give at least one metric, such as { metric: "occlusion", of: "lamp", from: "hero" }');
  const geo = new Geometry(), keep = p.value, rows: { value: number; metrics: number[] }[] = [];
  try {
    for (const v of values) {
      if (typeof v !== 'number' || v < p.min || v > p.max) throw new Error(`sweep: ${v} is outside ${p.name}'s range ${p.min} to ${p.max}`);
      p.apply(v); arm.scene.updateMatrixWorld(true); meter.refresh();
      rows.push({ value: v, metrics: metrics.map(m => measureMetric(arm, meter, geo, m)) });
    }
  } finally { p.apply(keep); p.value = keep; arm.scene.updateMatrixWorld(true); }
  const head = `sweep ${p.name}: ${metrics.map(metricText).join(' | ')}`;
  return { rows, text: [head, ...rows.map(r => ` ${fmt(r.value).padStart(8)}  ${r.metrics.map(fmt).join(' | ')}`)].join('\n') };
}
