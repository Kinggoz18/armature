// The context a program receives:
//   export default async function (arm) { arm.scene.add(...); arm.camera('hero', camera); }
// The harness owns the renderer, the clock and the scene root, so everything a program
// builds can be measured and replayed.
import * as THREE from 'three';
import { itself, mended } from './mend.ts';
import { Kit } from './rules/index.ts';
import type { Movement } from '../shared/clip/movement.ts';

import { guardKit } from './guard.ts';
export interface OrbitRange {
  target?: [number, number, number];
  minDistance?: number; maxDistance?: number;
  minPolarAngle?: number; maxPolarAngle?: number;     // degrees from +Y
  minAzimuthAngle?: number; maxAzimuthAngle?: number; // degrees around +Y
}
export interface CameraEntry { name: string; camera: THREE.Camera; orbit?: OrbitRange }
export interface Exception { gate: string; targets: (THREE.Object3D | string)[]; reason: string }
export interface Budget { triangles?: number; drawCalls?: number; textureMB?: number }
export interface StageOptions { bounds?: [number, number, number]; ground?: boolean; budget?: Budget }
/** Placeholder limits (guesses until measured). */
export const PROFILES: Record<string, Required<Budget>> = {
  'mobile-web': { triangles: 200_000, drawCalls: 100, textureMB: 64 },
  'desktop-web': { triangles: 1_000_000, drawCalls: 300, textureMB: 256 },
  showcase: { triangles: 3_000_000, drawCalls: 600, textureMB: 512 },
};

export class Arm {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly seed: number;
  /** Width over height of the picture that will be shown (1 when nobody said). */
  shape = 1;
  readonly cameras = new Map<string, CameraEntry>();
  readonly exceptions: Exception[] = [];
  readonly decals = new Set<THREE.Object3D>();
  /** Groups declared as one object, never unwrapped as containers. */
  readonly assemblies = new Map<THREE.Object3D | string, string>();
  /** Meshes declared as backdrops: left out of overlap, support, bounds and framing. */
  readonly backdrops = new Set<THREE.Object3D | string>();
  /** Problems with how the program used this context, shown in the digest as notes. */
  readonly notes: string[] = [];
  /** Parts that are to be made, as they were measured, in millimetres (making/index.ts). */
  readonly made = new Map<string, import('./making/index.ts').Part>();
  /** Movements that were read from clips, by name (shared/clip), and those the program put on something: an export carries them. */
  readonly movements = new Map<string, Movement>(); readonly likened = new Set<string>();
  /** The one that came with the request, where the program puts it on nothing: the first body it fits moves so. */
  mover: string | null = null;
  /** Files the program loaded from the harness's own folders (a base body's mesh and pictures): an export carries them. */
  readonly assets = new Set<string>();
  /** Models and pictures somebody brought in, by name (asset.ts). */
  readonly brought = new Map<string, import('../shared/asset.ts').AssetAt>();
  /** The size of the user's reference picture, if any (picture() takes its shape from it). */
  reference: { width: number; height: number } | null = null;
  stageOptions: StageOptions = { ground: true };
  /** Land lies under all there is, as measured last: then the land bears things, and the stage's own plane at height 0 bears nothing. */
  landed = false;
  /** Whether the stage's own plane at height 0 bears what stands on it. */
  get onStage(): boolean { return this.stageOptions.ground !== false && !this.landed; }
  /** The brief's device profile, if any, and where the budget in force came from. */
  profile: string | null = null;
  budgetFrom: 'default' | 'profile' | 'program' = 'default';
  /** The brief's asset tier, if any, and the scene ids of the subjects it limits. */
  tier: string | null = null;
  tierSubjects: string[] = [];
  /** The brief's delivery cameras: screen-space quality measures are taken from these. Empty means every camera. */
  delivery: string[] = [];

  /** Objects taken as one thing though the program made no group of them (assist.ts): the pieces of one section that touch each other. */
  readonly together = new Map<THREE.Object3D, string>();
  /** The sections of a guided build's program, longest name first: how deep two pieces of one section sit in each other is nobody's question. */
  sections: string[] = [];
  /** The sections that are the thing asked for, not its setting; empty for a place, a room, or when nobody said (assist.ts). */
  subject: string[] = [];
  /** Parts that share a material are drawn together where this scene is delivered (batch.ts), and counted so by the budget check. */
  batch = false;
  /** False in the evaluation's conditions without the hands: the solver's calls are errors (docs/evaluation.md). */
  hands = true;
  /** What was asked for, in a scene that is to move; null for one that stands still. */
  goes: string | null = null;
  /** The program describes its scene and gives no exceptions of its own (describing.ts). */
  described = false;
  /** Modelled freely: what is measured is told and not held against it, so the measuring may be cut short where there is too much of it. */
  free = false;
  /** `scene` adopts one a page built itself (the evaluation's oracle); a program gets a new one. */
  constructor(renderer: THREE.WebGLRenderer, seed: number, scene?: THREE.Scene) { this.renderer = renderer; this.seed = seed; this.scene = scene ?? new THREE.Scene(); this.forward(); }

  private kitInstance: Kit | null = null;
  /** The SDK: const { part, shapes, mat, assembly, attach, rel, solve, look } = arm.sdk. */
  get sdk(): Kit { return (this.guarded ??= guardKit(this.kitInstance ??= new Kit(this))); }
  /** Claims are part of the SDK (const { claim } = arm.sdk); a program that reaches for arm.claim gets the same thing
   * (a real run lost three revisions to "Cannot read properties of undefined (reading 'visible')", 2026-12-20). */
  get claim(): Kit['claim'] { return this.sdk.claim; }
  /** Everything else of the SDK is reached through arm too: a program that writes arm.part or arm.picture means arm.sdk.part. */
  forward(): void { for (const k of ['part', 'shapes', 'geo', 'sdf', 'mat', 'attach', 'socket', 'rel', 'solve', 'shot', 'photo', 'light', 'look', 'scatter', 'picture', 'param', 'objective', 'pose', 'timeline', 'animate', 'clip', 'bake', 'mover', 'plan', 'blockout', 'state', 'onClick', 'feature', 'duration', 'body', 'human', 'bird', 'fish', 'insect', 'land', 'trees', 'plants', 'rocks', 'building', 'monument', 'street', 'fence', 'way', 'stairs', 'basin', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted', 'vehicle', 'boat', 'aircraft', 'thing', 'solid']) if (!(k in this)) Object.defineProperty(this, k, { configurable: true, enumerable: false, get: () => (this.sdk as unknown as Record<string, unknown>)[k] }); }
  /** The kit as a program sees it: a wrong name or argument is answered with what exists (guard.ts). */
  private guarded: Kit | null = null;
  /** The SDK if the program used it, for the gates and the digest. */
  usedKit(): Kit | null { return this.kitInstance; }

  /** Register a camera by name. `orbit` states the range the scene's controls allow. */
  camera<C extends THREE.Camera>(name: string, camera: C, opts: { orbit?: OrbitRange } = {}): C {
    const extra = Object.keys(opts ?? {}).filter(k => k !== 'orbit');
    if (extra.length) this.notes.push(`arm.camera('${name}'): unknown option ${extra.join(', ')} was ignored. Orbit limits go inside { orbit: { target, minDistance, maxDistance, ... } }.`);
    const okOrbit = ['target', 'minDistance', 'maxDistance', 'minPolarAngle', 'maxPolarAngle', 'minAzimuthAngle', 'maxAzimuthAngle'];
    const badOrbit = Object.keys(opts?.orbit ?? {}).filter(k => !okOrbit.includes(k));
    if (badOrbit.length) this.notes.push(`arm.camera('${name}'): unknown orbit option ${badOrbit.join(', ')} was ignored.`);
    this.cameras.set(name, { name, camera, orbit: opts?.orbit });
    return camera;
  }

  /** Stage bounds in metres (width, height, depth, centred on the origin, floor at y = 0). */
  stage(opts: StageOptions): void {
    // A program that sets one limit keeps the others (the brief's profile, if there is one).
    const budget = opts?.budget ? { ...this.stageOptions.budget, ...opts.budget } : this.stageOptions.budget;
    this.stageOptions = { ...this.stageOptions, ...opts, budget };
    if (opts?.budget) this.budgetFrom = 'program';
  }

  /** Declared exceptions, each with a reason. Checked by the named gate. */
  readonly allow = {
    overlap: (a: THREE.Object3D | string, b: THREE.Object3D | string, reason: string) => this.except('no-overlap', [a, b], reason),
    floating: (a: THREE.Object3D | string, reason: string) => this.except('supported', [a], reason),
    outside: (a: THREE.Object3D | string, reason: string) => this.except('in-bounds', [a], reason),
    mirror: (a: THREE.Object3D | string, reason: string) => this.except('finite', [a], reason),
    detached: (a: THREE.Object3D | string, reason: string) => this.except('connected', [a], reason),
  };

  /** Declare a group one object, with a reason: its parts may overlap and are judged together, even
   * if it holds its own base or is the only group in the scene. Listed in the digest with the reason. */
  assembly(group: THREE.Object3D | string, reason: string): THREE.Object3D | string {
    if (!reason || !String(reason).trim()) throw new Error('arm.assembly: a reason is required');
    this.assemblies.set(group, String(reason)); return group;
  }

  /** Declare a mesh a backdrop (a sky dome, a distant wall of scenery). */
  backdrop(mesh: THREE.Object3D | string): THREE.Object3D | string {
    this.backdrops.add(mesh); if (typeof mesh === 'string') return mesh;
    mesh.userData.armatureBackdrop = true;
    // A shell around the scene (a sky sphere, a studio box) is meant to be seen from inside. Made with an ordinary
    // material it is invisible from inside and a wall from outside: a solved camera that ended up beyond it saw only the
    // shell, and the shot could not be met (a real run, 2026-12-20). It is drawn from inside instead; a flat wall is left alone.
    const m = mesh as THREE.Mesh, g = m.isMesh ? m.geometry : null;
    if (g && /^(Sphere|Box|Icosahedron|Octahedron|Dodecahedron|Cylinder|Capsule)Geometry$/.test(g.type)) {
      if (!g.boundingBox) g.computeBoundingBox();
      const size = g.boundingBox!.getSize(new THREE.Vector3()).multiply(m.scale), least = Math.min(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)), most = Math.max(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z));
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (least >= most * 0.5 && mats.some(x => x && x.side === THREE.FrontSide)) {
        const flipped = mats.map(x => { if (!x || x.side !== THREE.FrontSide) return x; const c = x.clone(); c.side = THREE.BackSide; return c; });
        m.material = Array.isArray(m.material) ? flipped : flipped[0];
        this.notes.push(`${String(m.name || 'the backdrop').replace(/[^\x20-\x7e]/g, '?').slice(0, 40)} is a backdrop around the scene, so it is drawn from inside (its material's side is now THREE.BackSide): a camera inside sees it, and one outside sees through it. The mesh has its own copy of the material: change mesh.material from here on`);
      }
    }
    return mesh;
  }

  /** Declare `mesh` a decal on `on`: sets polygon offset and draws it after its surface. */
  decal(mesh: THREE.Mesh, on: THREE.Object3D): THREE.Mesh {
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;
    }
    mesh.renderOrder = Math.max(mesh.renderOrder, on.renderOrder + 1);
    mesh.userData.armatureDecalOn = on;
    this.decals.add(mesh);
    return mesh;
  }

  private except(gate: string, objs: (THREE.Object3D | string)[], reason: string): void {
    // A list where one thing is meant stands for each of its things.
    const each = objs.map(o => (Array.isArray(o) ? (o as unknown[]).flat(3) : [o]).map(x => itself(x)).filter((x): x is THREE.Object3D | string => typeof x === 'string' || (x as THREE.Object3D | undefined)?.isObject3D === true));
    if (each.some(l => !l.length)) { mended(`arm.allow (${gate}): it takes parts, assemblies or their ids, and then a reason; one that names nothing is left out`); return; }
    if (typeof reason !== 'string' || !reason.trim()) throw new Error(`allow.${gate}: a reason is required`);
    for (const a of each[0].slice(0, 200)) if (each.length < 2) this.exceptions.push({ gate, targets: [a], reason }); else for (const b of each[1].slice(0, 200)) this.exceptions.push({ gate, targets: [a, b], reason });
  }

  /** Exceptions with their targets resolved to ids, after the runtime has named every object. */
  resolvedExceptions(): { gate: string; ids: string[]; reason: string }[] {
    return this.exceptions.map(e => ({ gate: e.gate, reason: e.reason, ids: e.targets.map(t => (typeof t === 'string' ? t : t.name)) }));
  }
}
