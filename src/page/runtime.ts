// Page runtime: loads one program into a fresh scene and answers the host's calls.
// Exposed as window.__armature; every return value is plain data.
import * as THREE from 'three';
import { mended, onMend, mendedAgain } from './mend.ts';
import { lensAt } from './picture.ts';
import { LOOKS } from './darkroom.ts';
import { pictured, standing, sizes } from './pictured.ts';
import './tone.ts';
import { Arm, PROFILES } from './arm.ts';
import { freezeState, type Frozen } from './sdk.ts';
import { rapierUsed } from './support.ts';
import { exportGlb } from './glb.ts';
import { saved } from './making/saved.ts';
import type { AssetAt } from '../shared/asset.ts';
import { stirs, toldOf } from './stirs.ts';
import { Passes } from './passes.ts';
import { copyOf, measure, groundBodies, isBackdropMesh, offLevel, pinLods, stepOf, type Facts } from './sense.ts';
import { respond as respondClaim } from './claims.ts';
import { labelled, fingerprint } from './motion.ts';
import { tellingMoments } from './moments.ts';
import { check, type GateResult } from './gates.ts';
import { sheet, closer, framed, type Sheet } from './views.ts';
import { subjectMask } from '../shared/mask.ts';
import { looseMask, measureLimbs, outsideIn, type Limb } from '../shared/limbs.ts';
import { assist, toneOf, type AssistOptions, type Taken, type Tone } from './assist.ts';
import { fitCamera, hueOf, outlines, places, shown, partSheet, type PartQuery } from './parts.ts';
import { runProbe, type Probe } from './probes.ts';
import type { Body } from './sense.ts';
import { measureShot, defaultPose, subjectOf, aimedAtFill, solveShot } from './shot.ts';
import { meshesUnder } from './meter.ts';
import type { MetricSpec } from './params.ts';

export interface LoadResult {
  ok: boolean; error?: string; ms: number;
  objects: number; cameras: string[]; autoCamera: boolean;
}

interface State { arm: Arm; passes: Passes; idOf: Map<THREE.Object3D, number>; byId: Map<number, { mesh: THREE.Object3D; instance: number }>; autoCamera: boolean; frozen: Frozen; last?: { facts: Facts; bodies: Body[] } }
let state: State | null = null;
import { cached, cacheStats, takeProduced } from './cache.ts';
import { forgotten, wrongNames } from './guard.ts';
import { inWorker } from './worker.ts';
import { loadReference } from './reference.ts';
import { prepareGeo } from './geo/index.ts';
import { describing } from './describing.ts';
import { aside, unused } from './used.ts';
import { isMovement, type Movement } from '../shared/clip/movement.ts';
/** How long a scene that was modelled freely is measured before what is left of it is left out: some are made of thousands of separate pieces. */
const FREE_MS = 18_000;
const realNow = (): number => (window as unknown as { __armatureRealNow: () => number }).__armatureRealNow();

function gpuInfo(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    three: THREE.REVISION, webgl: gl.getParameter(gl.VERSION) as string,
    vendor: (dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)) as string,
    renderer: (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) as string,
    floatRenderTarget: !!gl.getExtension('EXT_color_buffer_float'), clipControl: !!gl.getExtension('EXT_clip_control'),
    maxSamples: gl.getParameter((gl as WebGL2RenderingContext).MAX_SAMPLES) as number,
  };
}

function makeRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: false, powerPreference: 'high-performance' });
  // The evaluation's capture of a page's own render calls leaves the harness's renderer out.
  (renderer as unknown as { __armatureOwn: boolean }).__armatureOwn = true;
  renderer.setPixelRatio(1);
  renderer.setSize(64, 64, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/** Name every mesh that has no name, keep names unique, and assign 24-bit ids. */
function register(scene: THREE.Scene) {
  const idOf = new Map<THREE.Object3D, number>(), byId = new Map<number, { mesh: THREE.Object3D; instance: number }>();
  const used = new Set<string>(), dupes = new Set<string>();
  let next = 1;
  pinLods(scene);
  // Name every unnamed group that holds anything, so assemblies have ids.
  let g = 1;
  // Group names are normalised like mesh names, so arm.allow and arm.assembly ids match them.
  scene.traverse(o => { if (o !== scene && !(o as THREE.Mesh).isMesh && o.children.length) o.name = (o.name ?? '').trim() ? o.name.trim().toLowerCase().replace(/\s+/g, '-') : `group-${g++}`; });
  scene.traverse(o => {
    if (!(o as THREE.Mesh).isMesh || offLevel(o)) return;
    let name = (o.name || '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!name) name = o.parent && o.parent !== scene && o.parent.name ? `${o.parent.name}/${o.parent.children.indexOf(o)}` : `mesh-${next}`;
    let unique = name, k = 2; while (used.has(unique)) unique = `${name}~${k++}`;
    if (unique !== name) dupes.add(name);
    used.add(unique); o.name = unique;
    idOf.set(o, next);
    const n = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
    for (let i = 0; i < n; i++) byId.set(next + i, { mesh: o, instance: (o as THREE.InstancedMesh).isInstancedMesh ? i : -1 });
    next += n;
  });
  return { idOf, byId, dupes };
}

/** Says which crowds of copies are measured by a sample of them. */
function crowded(arm: Arm, idOf: Map<THREE.Object3D, number>): void {
  const l = [...idOf.keys()].map(m => ({ m, step: stepOf(m), n: (m as THREE.InstancedMesh).count })).filter(x => x.step > 1); if (l.length) arm.notes.push(`${l.slice(0, 4).map(x => `${x.m.name}: ${x.n} copies, of which ${Math.ceil(x.n / x.step)}, spread evenly over them, are measured`).join('; ')}${l.length > 4 ? `; and ${l.length - 4} more such crowds` : ''}`);
}

/** A three-quarter view that frames the whole scene, used when a program registers no camera. */
function autoCamera(scene: THREE.Scene): THREE.PerspectiveCamera {
  const box = new THREE.Box3(); scene.traverse(o => { if ((o as THREE.Mesh).isMesh && !isBackdropMesh(o) && !offLevel(o)) box.expandByObject(o, false); });
  if (box.isEmpty()) box.setFromObject(scene);
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.1);
  const cam = new THREE.PerspectiveCamera(40, 1, Math.max(r / 100, 0.01), r * 20);
  const d = r / Math.sin(THREE.MathUtils.degToRad(20));
  cam.position.copy(c).add(new THREE.Vector3(1, 0.7, 1.2).normalize().multiplyScalar(d));
  cam.lookAt(c); cam.updateMatrixWorld();
  return cam;
}

/** `hands: false` makes the solver's calls errors; `after` is code run with `arm` once the program
 * has returned (the evaluation's hidden claims, written by the owner, never by a model). */
export interface LoadOptions { hands?: boolean; after?: string;
  /** The brief's asset tier and the scene ids of its subjects: each subject is held to the tier's budget. */
  tier?: string; subjects?: string[];
  /** The brief's delivery cameras, by name. */
  delivery?: string[];
  /** True only in acceptance runs of the calibration set: arm.loadReference exists. */
  calibration?: boolean;
  /** The size of the user's reference picture, if there is one: picture() takes its shape from it. */
  reference?: { width: number; height: number } | null;
  /** Width over height of the picture that will be shown, when that is known: photo() fills that shape. */
  shape?: number | null;
  /** A described build: the program says what is there, and the kit knows by itself what may hang or meet; a program has no exceptions of its own to give. */
  described?: boolean;
  /** Modelled freely (src/host/free.ts): what is measured is told and kept, and only what makes a scene unusable is held against it. */
  free?: boolean;
  /** What was asked for, where the scene is to move. */
  goes?: string | null;
  /** Movements that were read from clips, by name. */
  movements?: Record<string, Movement>;
  /** Models and pictures that were brought in, and where each lies. */
  assets?: AssetAt[];
  /** The one that came with the request, where the program does not name it. */
  mover?: string | null;
  /** A guided build: what the harness puts right itself after the program has run (assist.ts). Kept with the revision. */
  assist?: AssistOptions | null }
const runAfter = async (arm: Arm, code: string) => { await (new Function('arm', `return (async () => { ${code}\n})();`) as (a: Arm) => Promise<void>)(arm); };

async function load(url: string, seed: number, profile: string | null = null, opts: LoadOptions = {}): Promise<LoadResult> {
  const t0 = realNow();
  const renderer = makeRenderer();
  unused(); const arm = new Arm(renderer, seed);
  onMend(t => arm.notes.push(`put right: ${t}`));
  // Fixed for the run: a program cannot switch the solver back on.
  if (typeof opts.goes === 'string') arm.goes = opts.goes;
  arm.described = !!opts.described; arm.free = !!opts.free;
  for (const [n, m] of Object.entries(opts.movements ?? {})) if (isMovement(m)) arm.movements.set(n, m);
  if (opts.mover && arm.movements.has(opts.mover)) arm.mover = opts.mover;
  for (const a of opts.assets ?? []) arm.brought.set(a.name, a);
  if (opts.hands === false) Object.defineProperty(arm, 'hands', { value: false, writable: false, configurable: false });
  // The brief's target profile sets the default budget; arm.stage({ budget }) overrides it.
  if (profile && PROFILES[profile]) { arm.stageOptions = { ...arm.stageOptions, budget: { ...PROFILES[profile] } }; arm.profile = profile; arm.budgetFrom = 'profile'; }
  if (opts.calibration) Object.defineProperty(arm, 'loadReference', { value: (id: string) => loadReference(id), writable: false, enumerable: false });
  if (opts.reference) arm.reference = opts.reference;
  const shape = opts.shape ?? (opts.reference ? opts.reference.width / opts.reference.height : null); if (shape && Number.isFinite(shape)) arm.shape = Math.min(4, Math.max(0.25, shape));
  if (opts.delivery?.length) arm.delivery = opts.delivery.map(String);
  if (opts.tier) { arm.tier = opts.tier; arm.tierSubjects = (opts.subjects ?? []).map(String); }
  // The geometry helpers are ordinary calls, so what they need (the solid kernel, the simplifier) starts before the program does.
  try { await prepareGeo(); } catch (e) { arm.notes.push(`geo: the solid kernel or the simplifier did not start (${String((e as Error)?.message ?? e).slice(0, 120)}); helpers that need them will say so`); }
  try {
    const mod = await import(url) as { default?: (arm: Arm) => unknown };
    if (typeof mod.default !== 'function') throw new Error('the program must export a default function: export default async function (arm) { ... }');
    await mod.default(opts.described ? describing(arm) : arm);
    try { for (const f of forgotten(await (await fetch(url, { cache: 'no-store' })).text())) mended(f); } catch { /* said if it can be */ }
    if (opts.after) await runAfter(arm, opts.after);
  } catch (e) {
    const err = e as Error;
    state = null;
    // The program stopped at its first mistake. The other names it uses that do not exist are found in its
    // text and reported with it, so the next run fixes them all, not one per run.
    let also = '';
    try { const names = wrongNames(await (await fetch(url, { cache: 'no-store' })).text(), (arm.sdk, arm.usedKit()!)).filter(n => !String(err?.message ?? '').includes(n.split(' does not exist')[0])); if (names.length) also = `\nALSO WRONG in this program (fix these in the same edit):\n${names.map(n => ` ${n}`).join('\n')}`; } catch { /* the report is extra; the error itself stands */ }
    const stack = String(err && err.stack || err), head = String(err?.name && err?.message !== undefined ? `${err.name}: ${err.message}` : stack.split('\n')[0]);
    return { ok: false, error: `${head}${also}\n${stack.split('\n').filter(l => /^\s+at /.test(l) && !/\/runtime\//.test(l)).slice(0, 3).join('\n')}`.slice(0, 4000), ms: realNow() - t0, objects: 0, cameras: [], autoCamera: false };
  }
  if (!arm.cameras.size) arm.usedKit()?.photoIfNone();
  arm.scene.updateMatrixWorld(true);
  const { idOf, byId, dupes } = register(arm.scene);
  for (const m of mendedAgain().slice(0, 3)) { const i = arm.notes.findIndex(n => n.replace(/^put right: /, '').replace(/-?\d+(\.\d+)?(e-?\d+)?/g, '#').startsWith(m.kind)); if (i >= 0) arm.notes[i] += ` (${m.times} times in all)`; }
  crowded(arm, idOf);
  if (dupes.size) arm.notes.push(`several meshes share the name ${[...dupes].slice(0, 5).join(', ')}; they are listed as name, name~2, name~3. Give each a unique name.`);
  let auto = false;
  if (arm.cameras.size === 0) { arm.camera('auto', autoCamera(arm.scene)); auto = true; }
  // Shots, rigs, exposure and parameters that no solve() covered are solved now, so a
  // camera never stays at its starting guess unnoticed.
  const level3 = arm.usedKit(); level3?.settleDown();
  if (level3) {
    try {
      // Attachments the plan names and nothing has made yet.
      level3.applyPlan();
      const done = level3.solveLevelThree(true);
      if (done.length) arm.notes.push(`${done.join(', ')} ${done.length > 1 ? 'were' : 'was'} declared after the last solve() and solved when the program returned. The results are in the SOLVE lines and arm_solve; to use them in the program (a camera's position and aim, the exposure), call await solve() at the end and read its levelThree field.`);
    } catch (e) {
      state = null;
      return { ok: false, error: String((e as Error)?.stack || e).slice(0, 2000), ms: realNow() - t0, objects: 0, cameras: [], autoCamera: false };
    }
    arm.scene.updateMatrixWorld(true);
  }
  for (const { camera } of arm.cameras.values()) { camera.updateMatrixWorld(); (camera as THREE.PerspectiveCamera).updateProjectionMatrix?.(); }
  // Motion: every object's transform now is the starting state; the scene is measured at t = 0.
  const kit = arm.usedKit(); if (kit) { kit.motion.freeze(); kit.motion.renderAt(0); }
  // Taken now, before any measuring: whether the program itself used physics, and every solved value.
  state = { arm, passes: new Passes(renderer), idOf, byId, autoCamera: auto, frozen: freezeState(arm, rapierUsed()) };
  state.passes.grade = kit?.graded ?? null;
  return { ok: true, ms: realNow() - t0, objects: idOf.size, cameras: [...arm.cameras.keys()], autoCamera: auto };
}

/** The scene a page drew itself (the evaluation's conditions A and B), noted by the capture copy of
 * three.js, becomes the measured scene: the same sense and gates then apply to it. */
function adopt(seed: number): LoadResult {
  const t0 = realNow(), cap = (window as unknown as { __armatureCaptured?: { best: { scene: THREE.Scene; camera: THREE.Camera; renderer: THREE.WebGLRenderer } | null } }).__armatureCaptured?.best;
  if (!cap) return { ok: false, error: 'the page drew no three.js scene', ms: 0, objects: 0, cameras: [], autoCamera: false };
  const renderer = makeRenderer();
  // The page's own tone settings, so pictures of it look as the page does.
  renderer.toneMapping = cap.renderer.toneMapping; renderer.toneMappingExposure = cap.renderer.toneMappingExposure; renderer.outputColorSpace = cap.renderer.outputColorSpace;
  const arm = new Arm(renderer, seed, cap.scene);
  arm.scene.updateMatrixWorld(true);
  const { idOf, byId, dupes } = register(arm.scene);
  crowded(arm, idOf);
  if (dupes.size) arm.notes.push(`several meshes share the name ${[...dupes].slice(0, 5).join(', ')}`);
  arm.camera('page', cap.camera); cap.camera.updateMatrixWorld();
  // State the page exposes on window.state is what state claims read.
  const kit = arm.sdk, exposed = (window as unknown as { state?: unknown }).state;
  if (exposed && typeof exposed === 'object') kit.ledger.state = exposed as Record<string, unknown>;
  state = { arm, passes: new Passes(renderer), idOf, byId, autoCamera: false, frozen: freezeState(arm, false) };
  return { ok: true, ms: realNow() - t0, objects: idOf.size, cameras: ['page'], autoCamera: false };
}
/** Let a page's own frame loop run on for `seconds`, a sixtieth of a second at a time. */
function advance(seconds: number): number {
  const w = window as unknown as { __armatureSetClock(ms: number): void; __armatureStepFrame(): number; __armaturePageTime?: number };
  let t = w.__armaturePageTime ?? 700; const end = t + Math.max(0, seconds) * 1000;
  for (let k = 0; t < end && k < 3600; k++) { t += 1000 / 60; w.__armatureSetClock(t); w.__armatureStepFrame(); }
  w.__armaturePageTime = t; if (state) { state.arm.scene.updateMatrixWorld(true); state.last = undefined; }
  return t / 1000;
}

function need(): State { if (!state) throw new Error('no program is loaded'); return state; }
const cam0 = (): THREE.Camera => need().arm.cameras.values().next().value!.camera;
function cam(name?: string): THREE.Camera {
  const s = need(), entry = name ? s.arm.cameras.get(name) : s.arm.cameras.values().next().value;
  if (!entry) throw new Error(`unknown camera: ${name}`);
  return entry.camera;
}

/** A picture at show by sh with a ruler of tenths along its edges. */
async function ruled(src: ImageBitmap | ImageData, show: number, sh: number): Promise<string> {
  const cv = new OffscreenCanvas(show, sh), g = cv.getContext('2d')!; if (src instanceof ImageData) g.putImageData(src, 0, 0); else { g.fillStyle = '#fff'; g.fillRect(0, 0, show, sh); g.drawImage(src, 0, 0, show, sh); }
  g.font = '10px sans-serif'; g.lineWidth = 1;
  for (let k = 1; k < 10; k++) { const x = Math.round((show * k) / 10) + 0.5, y = Math.round((sh * k) / 10) + 0.5; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, sh); g.moveTo(0, y); g.lineTo(show, y); g.stroke(); for (const [t, a, b] of [[`.${k}`, x - 5, 1], [`.${k}`, 1, y - 6]] as const) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(a, b, 13, 12); g.fillStyle = '#fff'; g.fillText(t, a + 1, b + 10); } }
  return canvasUrl(cv);
}
async function canvasUrl(c: OffscreenCanvas): Promise<string> {
  const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return 'data:image/png;base64,' + btoa(s);
}
async function pngDataUrl(rgba: Uint8Array, w: number, h: number): Promise<string> {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return 'data:image/png;base64,' + btoa(s);
}
async function sha256(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('');
}

const api = {
  ready: true,
  /** Results computed in this page that the host should store in the content cache. */
  produced: () => takeProduced(),
  /** Proves the cache and the worker end to end: a table of n values, computed in the worker on a miss. */
  async plumbing(n: number) {
    const size = Math.max(1, Math.min(1_000_000, Math.floor(n)));
    const { bytes, hit } = await cached('smoke.table', { n: size }, async () => {
      const data = new Float32Array(size); for (let i = 0; i < size; i++) data[i] = Math.sin(i * 0.37) * 0.5;
      const r = await inWorker<{ doubled: Float32Array }>('checksum', { data }, [data.buffer]);
      return new Uint8Array(r.doubled.buffer);
    });
    const table = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4); let sum = 0; for (const v of table) sum += v;
    return { hit, count: table.length, sum, ...cacheStats };
  },
  load,
  /** A part's colour beside its place in the reference picture (PNG, base64). */
  async hueOf(q: PartQuery, reference: string, box: [number, number, number, number]) { const s = need(), pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })); try { return hueOf(s.arm, s.passes, s.idOf, q, pic, box); } finally { pic.close(); } },
  /** Put right what the harness can by itself (assist.ts): what was done, in words, and what a later change has to keep. */
  assist(o: AssistOptions): { lines: string[]; taken: Taken } {
    const s = need(), physics = s.frozen.physics, mended = s.arm.usedKit()?.motion.mending(); s.arm.batch = true; const r = assist(s.arm, s.passes, s.idOf, s.byId, o); s.last = undefined;
    if (mended) mended(); else s.arm.usedKit()?.motion.freeze(); s.frozen = { ...freezeState(s.arm, physics), moved: r.moved, grade: r.grade, unshadowed: r.unshadowed, thinned: r.thinned, creases: r.creases, ...(r.background ? { background: r.background } : {}), ...(r.refit ? { refit: r.refit } : {}), batch: true }; return { lines: r.lines, taken: r.taken };
  },
  /** What the light and colour of a picture (PNG, base64) are like, a plain background left out. Needs no scene. */
  async tone(reference: string, plain: string | null): Promise<Tone | null> {
    const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })), w = 384, h = Math.max(16, Math.round((w * pic.height) / pic.width)), cv = new OffscreenCanvas(w, h), g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(pic, 0, 0, w, h); pic.close();
    const d = g.getImageData(0, 0, w, h).data, c = plain ? new THREE.Color(plain).getHex(THREE.SRGBColorSpace) : 0, b = [(c >> 16) & 255, (c >> 8) & 255, c & 255]; 
    // The subject by its outline: porcelain is as grey as the wall behind it, and told by colour alone only its shadows would be left.
    const mask = plain ? outsideIn(d, w, h) : null, share = mask ? mask.reduce((n, v) => n + v, 0) / mask.length : 0; if (mask && share > 0.03 && share < 0.75) return toneOf(d, i => !!mask[i]);
    return toneOf(d, i => !plain || Math.hypot(d[4 * i] - b[0], d[4 * i + 1] - b[1], d[4 * i + 2] - b[2]) > 40);
  },
  info: () => gpuInfo(state ? state.arm.renderer : makeRenderer()),
  objects: () => [...need().idOf.keys()].map(o => ({ id: o.name, type: o.type, instances: (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1 })),
  exceptions: () => need().arm.resolvedExceptions(),
  async beauty(camera: string | undefined, size: number, png = false) {
    const s = need(), f = s.passes.beauty(s.arm.scene, cam(camera), size);
    return { hash: await sha256(f.rgba), png: png ? await pngDataUrl(f.rgba, f.width, f.height) : undefined };
  },
  /** The first camera's picture (or that of a camera by its name) at w by h, and a reference picture (PNG, base64) scaled to the same size, both as raw
   * RGBA for the host to compare. The browser reads the PNG, whatever kind it is. A tall frame widens the lens so
   * what a square frame shows across still fits, as an exported scene does in a tall window. */
  async referenceFrame(reference: string, w: number, h: number, show: number, looks = LOOKS, camera?: string) {
    const s = need(), entry = (camera ? s.arm.cameras.get(camera) : undefined) ?? s.arm.cameras.values().next().value; if (!entry) throw new Error('no camera is registered');
    const c = entry.camera as THREE.PerspectiveCamera, was = { aspect: c.aspect, fov: c.fov };
    // Twice: small for the score, and `show` pixels wide for a model to look at beside the reference at the same size.
    const sh = Math.round((show * h) / w);
    let f: ReturnType<typeof s.passes.beauty>, big: ReturnType<typeof s.passes.beauty>;
    try {
      if (c.isPerspectiveCamera) { const aspect = w / h; c.aspect = aspect; c.fov = lensAt(c, was.fov, aspect); c.updateProjectionMatrix(); }
      f = s.passes.beauty(s.arm.scene, c, w, h); big = s.passes.develop(s.arm.scene, c, show, sh, { samples: looks, ...s.arm.usedKit()?.developing(c) });
    } finally { if (c.isPerspectiveCamera) { c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); } }
    const bytes = Uint8Array.from(atob(reference), ch => ch.charCodeAt(0)), first = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    // On white: a reference with clear areas would otherwise read as black there.
    const draw = (cw: number, ch: number, bitmap = first) => { const cv = new OffscreenCanvas(cw, ch), g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(bitmap, 0, 0, cw, ch); return g.getImageData(0, 0, cw, ch).data; };
    const small = draw(w, h), shownRef = await pngDataUrl(new Uint8Array(draw(show, sh).buffer), show, sh); first.close();
    const b64 = (u: Uint8Array | Uint8ClampedArray) => { let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t); };
    // For looking: both with the same ruler along their edges, and the reference's lines in red over a pale render, so
    // what sits where in one can be read off against the other.
    const rgbaRef = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const bigData = new ImageData(new Uint8ClampedArray(big.rgba), show, sh), over = new ImageData(show, sh), rp = draw(show, sh, rgbaRef), lum = (i: number) => 0.3 * rp[4 * i] + 0.59 * rp[4 * i + 1] + 0.11 * rp[4 * i + 2];
    for (let y = 0; y < sh; y++) for (let x = 0; x < show; x++) { const i = y * show + x, v = 150 + (0.3 * big.rgba[4 * i] + 0.59 * big.rgba[4 * i + 1] + 0.11 * big.rgba[4 * i + 2]) * 0.41; let e = 0; if (x > 1 && y > 1 && x < show - 2 && y < sh - 2) e = Math.min(1, Math.max(0, Math.hypot(lum(i + 2) - lum(i - 2), lum(i + 2 * show) - lum(i - 2 * show)) / 70 - 0.25)); over.data.set([v + (225 - v) * e, v * (1 - e), v * (1 - e), 255], 4 * i); }
    const out = { camera: entry.name, render: b64(f.rgba), reference: b64(small), png: await pngDataUrl(big.rgba, big.width, big.height), shownReference: shownRef, ruled: await ruled(bigData, show, sh), ruledReference: await ruled(rgbaRef, show, sh), over: await ruled(over, show, sh) }; rgbaRef.close(); return out;
  },
  /** What is seen to move, over the first seconds of it. */
  stirs(shape: number) { const s = need(), kit = s.arm.usedKit(), q = stirs(s.arm, s.passes, kit?.motion ?? null, kit?.photographed() ?? [], shape); s.last = undefined; return { ...q, ...toldOf(q) }; },
  /** The scene from another side: the camera it has, gone round what the picture is of by so many degrees, and a little higher. */
  async round(turn: number, w: number, h: number): Promise<string | null> {
    const s = need(), kit = s.arm.usedKit(), c0 = s.arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined; if (!c0?.isPerspectiveCamera) return null; const b = new THREE.Box3(), of = kit?.photographed() ?? []; s.arm.scene.updateMatrixWorld(true); if (of.length) for (const o of of) b.expandByObject(o); else for (const m of s.idOf.keys()) if (!isBackdropMesh(m) && m.visible) { const q = new THREE.Box3().setFromObject(m), z = q.getSize(new THREE.Vector3()); if (z.y > 0.02 * Math.max(z.x, z.z)) b.union(q); } if (b.isEmpty()) return null;
    const mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()), c = c0.clone(), at = c0.getWorldPosition(new THREE.Vector3()).sub(mid).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(turn)); at.y = Math.max(at.y, 0.18 * at.length()) + 0.15 * size.y; const need1 = (0.62 * size.length()) / Math.sin(THREE.MathUtils.degToRad(Math.min(c.fov, 60)) / 2); if (at.length() > 2.2 * need1) at.setLength(need1); c.position.copy(mid).add(at); c.lookAt(mid); c.aspect = w / h; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    const f = s.passes.develop(s.arm.scene, c, w, h, { samples: 4, ...(kit?.developing(c) ?? {}) }); return pngDataUrl(f.rgba, f.width, f.height);
  },
  /** Small pictures of the scene from other places round what the photograph is of (Kit.views), the first from where it is taken now. */
  async views(turns: { round: number; high?: boolean }[], w: number, h: number): Promise<{ side: number; high: boolean; png: string }[]> {
    const s = need(), kit = s.arm.usedKit(), l = kit?.views(turns) ?? [], out: { side: number; high: boolean; png: string }[] = []; if (!kit || l.length < 2) return [];
    for (const v of l) { const c = v.camera, was = { aspect: c.aspect, fov: c.fov }; try { c.aspect = w / h; c.fov = lensAt(c, was.fov, w / h); c.updateProjectionMatrix(); const f = s.passes.develop(s.arm.scene, c, w, h, { samples: 4, ...kit.developing(c) }); out.push({ side: v.side, high: v.high, png: await pngDataUrl(f.rgba, f.width, f.height) }); } finally { c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); } }
    return out;
  },
  /** Measured facts about the live scene, from the named cameras (all registered cameras by default). */
  facts(cameras?: string[]): Facts {
    const s = need();
    return measure(s.arm, s.passes, s.idOf, s.byId, cameras ?? [...s.arm.cameras.keys()]).facts;
  },
  /** Measure the scene and run the page-side gates in one pass. */
  /** The scene at time t (motion is a pure function of t). */
  renderAt(t: number) { const s = need(), kit = s.arm.usedKit(); if (kit) kit.motion.renderAt(t); s.last = undefined; return { t, duration: kit ? kit.motion.duration() : 0, moves: !!kit && kit.motion.motions.length > 0 }; },
  /** The moments that show best how it moves, and none where nothing does (moments.ts). */
  moments(n: number, most: number): number[] { const s = need(), kit = s.arm.usedKit(); if (!kit?.motion.motions.length || !(kit.motion.duration() > 0)) return []; const l = tellingMoments(s.arm.scene, kit.motion, n, most); s.last = undefined; return l; },
  /** Fingerprints of the scene at the given times, sampled in the given order (the host compares
   * them with the measured page's, taken in another order, in a page of its own). */
  motionFingerprints(times: number[]) {
    const s = need(), kit = s.arm.usedKit(); if (!kit) return [];
    const cams = [...s.arm.cameras.values()].map(e => e.camera);
    const out = times.map(t => { kit.motion.renderAt(t); return { t, parts: fingerprint(s.arm.scene, cams, true).parts }; });
    kit.motion.renderAt(0); return out;
  },
  /** What a named object is like at a time, by the names of its properties; without a name, the background, the fog and the cameras. */
  motionLabels(at: number, names: string[]): Record<string, Record<string, string>> { const s = need(); s.arm.usedKit()?.motion.renderAt(at); const out = Object.fromEntries(names.map(n => [n, labelled(s.arm.scene, n)])); s.arm.usedKit()?.motion.renderAt(0); return out; },
  /** Run one responds claim (by its index among responds claims); the host calls this in a fresh page. */
  async respond(i: number) { const s = need(), kit = s.arm.usedKit(); if (!kit) return { text: 'responds', ok: false, detail: 'no claims' }; return respondClaim({ arm: s.arm, passes: s.passes, idOf: s.idOf, byId: s.byId, motion: kit.motion, ledger: kit.ledger }, i); },
  async check(): Promise<{ facts: Facts; gates: GateResult[]; notes: string[]; declared: string[]; solve: string[]; claims: import('./claims.ts').ClaimResult[]; responds: number; measures: import('../shared/quality.ts').Measure[] }> {
    const s = need(), t0 = realNow();
    const { facts, bodies } = measure(s.arm, s.passes, s.idOf, s.byId, [...s.arm.cameras.keys()]);
    s.last = { facts, bodies };
    const { gates, notes, declared, solve, claims, responds, measures } = await check({ arm: s.arm, passes: s.passes, idOf: s.idOf, byId: s.byId, facts, bodies, ...(s.arm.free ? { late: () => realNow() - t0 > FREE_MS } : {}) });
    return { facts, gates, notes, declared, solve, claims, responds, measures };
  },
  /** Run probes against the live scene; each answer or error is returned in order. */
  sense(queries: Probe[]) {
    const s = need();
    s.last ??= measure(s.arm, s.passes, s.idOf, s.byId, [...s.arm.cameras.keys()]);
    return queries.map(q => {
      try {
        if (q.probe === 'sweep') {
          const kit = s.arm.usedKit();
          if (!kit) throw new Error('sweep: the program declares no parameters (arm.sdk.param)');
          const r = aside(() => kit.sweep(q.param, q.values, q.metrics as MetricSpec[])); s.last = undefined; return { ...r, sentence: r.text };
        }
        return runProbe(q, s.last!.bodies, s.last!.facts);
      } catch (e) { return { error: String((e as Error).message ?? e) }; }
    });
  },
  /** Each shot's subject coverage and occlusion from the solved camera and from the comparison
   * cameras: the fixed default (the auto camera a program gets with
   * none), the aimed rule (subject's bounding sphere fitted), the aimed rule at the asked fill, and
   * a random search with as many evaluations as the solver. Exposure on the subject and on all
   * objects in view. With png, renders from the comparison cameras too. */
  async shots(png = false) {
    const s = need(), kit = s.arm.usedKit(); if (!kit) return [];
    const out = [];
    for (const spec of kit.shots) {
      const solved = measureShot(s.arm, kit.meter, spec), objs = subjectOf(s.arm, spec);
      const fixedCam = autoCamera(s.arm.scene), aimedCam = new THREE.PerspectiveCamera(), fillCam = new THREE.PerspectiveCamera(), randomCam = new THREE.PerspectiveCamera();
      defaultPose(aimedCam, objs, spec.lens); aimedAtFill(fillCam, objs, spec.lens, spec.fill);
      const random = solveShot(s.arm, kit.meter, { ...spec, camera: randomCam, solved: undefined }, kit.shotTerms(spec), spec.solved?.evaluations ?? 240, 'random');
      const view = (c: THREE.Camera) => { const m = measureShot(s.arm, kit.meter, spec, c); return { coverage: m.coverage, occlusion: m.occlusion, fill: m.fill }; };
      const subject = kit.meter.exposureOn(spec.camera, 256, meshesUnder(objs)), all = kit.meter.exposureOn(spec.camera, 256, null);
      const pic = async (c: THREE.Camera) => { const f = s.passes.beauty(s.arm.scene, c, 256); return pngDataUrl(f.rgba, f.width, f.height); };
      out.push({
        name: spec.name, framing: spec.framing, fill: spec.fill, subject: solved.subject,
        solved: { coverage: solved.coverage, occlusion: solved.occlusion, fill: solved.fill, cost: spec.solved?.cost ?? null },
        fixed: view(fixedCam), aimed: view(aimedCam), aimedFill: view(fillCam), random: { ...view(randomCam), cost: random.cost },
        exposure: subject, exposureCard: kit.meter.cardOn(spec.camera, 256, meshesUnder(objs)), exposureAll: all, report: spec.solved?.lines ?? [],
        png: png ? { fixed: await pic(fixedCam), aimed: await pic(aimedCam), aimedFill: await pic(fillCam) } : undefined,
      });
    }
    return out;
  },
  adopt, advance,
  /** Run the owner's code against the loaded scene (hidden claims on an adopted page). */
  async after(code: string) { await runAfter(need().arm, code); },
  /** Where the named objects are now: position, the angle turned from the identity, and size. */
  poses(ids: string[]) {
    const s = need();
    return ids.map(id => { const o = s.arm.scene.getObjectByName(id); if (!o) return null; const p = o.getWorldPosition(new THREE.Vector3()), q = o.getWorldQuaternion(new THREE.Quaternion()), sc = o.getWorldScale(new THREE.Vector3()); return { position: [p.x, p.y, p.z] as [number, number, number], turned: 2 * Math.acos(Math.min(1, Math.abs(q.w))), q: [q.x, q.y, q.z, q.w], scale: (sc.x + sc.y + sc.z) / 3 }; });
  },
  /** Click a page's own canvas where the named object shows, as a visitor would, and read window.state. */
  async clickPage(id: string, statePath: string) {
    const s = need(), cam = cam0(), o = s.arm.scene.getObjectByName(id);
    const read = () => statePath.split('.').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), (window as unknown as { state?: unknown }).state);
    if (!o) return { ok: false, detail: `no object named ${id}`, before: undefined, after: undefined };
    const canvas = (window as unknown as { __armatureCaptured?: { best: { renderer: THREE.WebGLRenderer } | null } }).__armatureCaptured?.best?.renderer.domElement;
    if (!canvas) return { ok: false, detail: 'the page has no canvas to click', before: undefined, after: undefined };
    // The point of the object that shows most, from the ID pass; its place on the page's canvas follows from the same camera.
    const SIZE = 128, ids = s.passes.ids(s.arm.scene, cam, s.idOf, SIZE), mine = new Set<number>(); o.traverse(x => { const v = s.idOf.get(x); if (v) mine.add(v); });
    let sx = 0, sy = 0, n = 0; for (let i = 0; i < ids.length; i++) if (mine.has(ids[i])) { sx += (i % SIZE) + 0.5; sy += Math.floor(i / SIZE) + 0.5; n++; }
    if (!n) return { ok: false, detail: `${id} shows no pixel from the page's camera, so it cannot be clicked`, before: read(), after: read() };
    let bx = sx / n, by = sy / n, best = Infinity;
    for (let i = 0; i < ids.length; i++) if (mine.has(ids[i])) { const d = ((i % SIZE) + 0.5 - sx / n) ** 2 + (Math.floor(i / SIZE) + 0.5 - sy / n) ** 2; if (d < best) { best = d; bx = (i % SIZE) + 0.5; by = Math.floor(i / SIZE) + 0.5; } }
    const r = canvas.getBoundingClientRect(), clientX = r.left + (bx / SIZE) * r.width, clientY = r.top + (by / SIZE) * r.height, before = read();
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) canvas.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0, view: window }));
    await new Promise(res => setTimeout(res, 250)); advance(0.5);
    return { ok: true, detail: '', before: before === undefined ? null : JSON.parse(JSON.stringify(before)), after: read() === undefined ? null : JSON.parse(JSON.stringify(read())) };
  },
  /** What an export replays instead of solving again. */
  frozen: (): Frozen => need().frozen,
  /** What is to be made of the scene, printed or milled, as closed bodies in millimetres: the parts described so, or what the picture is of. */
  saved(o: { of?: string; longest?: number } = {}) { const s = need(); return saved(s.arm, s.arm.usedKit()?.photographed() ?? [], o); },
  /** The scene as a binary glTF file (base64), with its motion sampled to keyframes. */
  async glb(fps = 30, maxSeconds = 60) { const s = need(), kit = s.arm.usedKit(); const r = await exportGlb(s.arm, kit?.motion ?? null, fps, maxSeconds); s.last = undefined; return r; },
  /** A composed sheet of views with a caption. */
  look(kind: Sheet, size = 384) { const s = need(); return sheet(kind, s.arm, s.passes, s.idOf, s.byId, size); },
  /** One camera's picture, large: what the user will see. */
  async shotView(camera: string | undefined, size = 768) {
    const s = need(), entry = camera ? s.arm.cameras.get(camera) : s.arm.cameras.values().next().value; if (!entry) throw new Error(`no camera named "${camera}"; cameras: ${[...s.arm.cameras.keys()].join(', ')}`);
    const f = framed(s.arm, entry.camera, size, (c, w, h) => s.passes.beauty(s.arm.scene, c, w, h)); return { png: await pngDataUrl(f.rgba, f.width, f.height), caption: `Camera "${entry.name}", as the user will see it.` };
  },
  /** What a run hands back to a model that sees: the first camera's picture, large, with three small clay views round the subject under it. */
  report(size = 640) { const s = need(); return sheet('report', s.arm, s.passes, s.idOf, s.byId, size); },
  /** A closer view of one object, for an examiner's re-ask. */
  closer(id: string, size = 384) { const s = need(); return closer(id, s.arm, s.passes, size); },
  /** Where each part of a plan shows in the first camera's picture, at the reference's shape. */
  places(parts: PartQuery[]) { return places(need().arm, parts); },
  /** The camera from which the parts would show nearest to where the reference has them. */
  fitCamera(parts: (PartQuery & { box: [number, number, number, number] })[]) { return fitCamera(need().arm, parts); },
  /** How much of each part shows, and what covers it. */
  shown(parts: PartQuery[]) { const s = need(); return shown(s.arm, s.passes, s.idOf, s.byId, parts); },
  /** How each part's place in the reference is covered by the scene; null when the reference has no plain background. */
  async outlines(parts: { name: string; box: [number, number, number, number] }[], reference: string) {
    const s = need(), pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' }));
    // A floor or a wall behind is not the subject, though the reference may show one in the background's colour.
    s.last ??= measure(s.arm, s.passes, s.idOf, s.byId, [...s.arm.cameras.keys()]); const ground = new Set([...groundBodies(s.last.bodies, s.arm)].map(b => b.mesh));
    try { return outlines(s.arm, s.passes, s.idOf, o => ground.has(o as THREE.Mesh) || isBackdropMesh(o as THREE.Mesh), pic, parts); } finally { pic.close(); }
  },
  /** One part large: beside the same place in the reference (PNG, base64) when there is one, and by itself. */
  async partSheet(q: PartQuery, reference: string | null, box: [number, number, number, number] | null, size = 384) {
    const s = need(), pic = reference ? await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })) : null;
    try { return await partSheet(s.arm, s.passes, q, pic, box, size); } finally { pic?.close(); }
  },
  /** A picture with a ruler of tenths along its edges, for reading places off it. Needs no scene. */
  async ruler(reference: string, width = 768) {
    const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })), h = Math.round((width * pic.height) / pic.width);
    try { return (await ruled(pic, width, h)).replace(/^data:image\/png;base64,/, ''); } finally { pic.close(); }
  },
  /** A picture with a ruler, the boxes read off it (named) and the limbs (joint to joint, as thick as they were read). Needs no scene. */
  async marked(reference: string, boxes: { name: string; box: [number, number, number, number] }[], limbs: Limb[], width = 768) {
    const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })), h = Math.round((width * pic.height) / pic.width), cv = new OffscreenCanvas(width, h), g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, width, h); g.globalAlpha = 0.8; g.drawImage(pic, 0, 0, width, h); g.globalAlpha = 1; pic.close(); const hues = ['#e6194b', '#0a7d2c', '#4363d8', '#d2600a', '#911eb4', '#007c89', '#c4168f', '#6b5a00', '#8a3c12', '#1b1b8f'];
    const tag = (t: string, x: number, y: number, c: string) => { g.font = 'bold 11px sans-serif'; const w = g.measureText(t).width + 6; x = Math.max(0, Math.min(width - w, x)); y = Math.max(0, Math.min(h - 14, y)); g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(x, y, w, 14); g.fillStyle = c; g.fillText(t, x + 3, y + 11); };
    boxes.forEach((b, i) => { const c = hues[i % hues.length], [x0, y0, x1, y1] = b.box; g.strokeStyle = c; g.lineWidth = 2; g.setLineDash(limbs.length ? [6, 5] : []); g.strokeRect(x0 * width, y0 * h, (x1 - x0) * width, (y1 - y0) * h); g.setLineDash([]); });
    limbs.forEach((l, i) => { const c = hues[(i * 3 + 1) % hues.length], p = l.points.map(q => [q.at[0] * width, q.at[1] * h]); g.lineCap = 'round'; for (let k = 1; k < p.length; k++) { g.strokeStyle = c; g.globalAlpha = 0.25; g.lineWidth = Math.max(3, ((l.points[k - 1].thick + l.points[k].thick) / 2) * width); g.beginPath(); g.moveTo(p[k - 1][0], p[k - 1][1]); g.lineTo(p[k][0], p[k][1]); g.stroke(); g.globalAlpha = 1; g.lineWidth = 2; g.stroke(); } l.points.forEach(q => { if (!q.ends) return; g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(q.ends[0][0] * width, q.ends[0][1] * h); g.lineTo(q.ends[1][0] * width, q.ends[1][1] * h); g.stroke(); for (const e of q.ends) { g.fillStyle = c; g.beginPath(); g.arc(e[0] * width, e[1] * h, 3.5, 0, 7); g.fill(); } }); p.forEach(q => { g.fillStyle = c; g.beginPath(); g.arc(q[0], q[1], 4, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }); });
    boxes.forEach((b, i) => tag(b.name, b.box[0] * width + 2, b.box[1] * h + 2, hues[i % hues.length])); limbs.forEach((l, i) => l.points.forEach(q => tag(q.name, q.at[0] * width + 6, q.at[1] * h - 7, hues[(i * 3 + 1) % hues.length])));
    const out = await ruled(g.getImageData(0, 0, width, h), width, h); return out.replace(/^data:image\/png;base64,/, '');
  },
  /** Limbs read off a picture, measured on it: null where its subject cannot be told from its background. Needs no scene. */
  async limbs(reference: string, limbs: Limb[]): Promise<Limb[] | null> {
    const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })), W = 640, H = Math.round((W * pic.height) / pic.width), cv = new OffscreenCanvas(W, H), g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(pic, 0, 0, W, H); pic.close();
    const px = g.getImageData(0, 0, W, H).data, mask = subjectMask(px, W, H) ?? looseMask(px, W, H, limbs); return mask ? measureLimbs(limbs, mask, W, H) : null;
  },
  /** The one colour a picture has along its top and sides ('#rrggbb'), or null when it has none. Needs no scene. */
  async plainBackground(reference: string): Promise<string | null> {
    const pic = await createImageBitmap(new Blob([Uint8Array.from(atob(reference), ch => ch.charCodeAt(0))], { type: 'image/png' })), n = 96, cv = new OffscreenCanvas(n, n), g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(pic, 0, 0, n, n); pic.close();
    const d = g.getImageData(0, 0, n, n).data, at: number[] = []; for (let y = 0; y < n * 0.6; y++) for (let x = 0; x < n; x++) if (y < 5 || x < 3 || x >= n - 3) at.push(4 * (y * n + x));
    // The middle colour, not the mean: lettering or a building at the edge does not change what the ground is.
    const mid = [0, 1, 2].map(k => at.map(i => d[i + k]).sort((a, b) => a - b)[at.length >> 1]), off = at.filter(i => [0, 1, 2].some(k => Math.abs(d[i + k] - mid[k]) > 24)).length / at.length;
    return off > 0.3 ? null : `#${mid.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  },
  /** Reads a file somebody brought in, in a page that holds no scene (intake.ts). */
  async takeAsset(url: string, kind: string) { return (await import('./intake.ts')).takeAsset(url, kind); },
  /** What is where in the delivered picture, in words (pictured.ts). */
  pictured(shape: number) { const s = need(), kit = s.arm.usedKit(), seen = pictured(s.arm, s.passes, s.idOf, kit?.photographed() ?? [], shape); return { ...seen, lines: [...(kit?.unmet() ?? []), ...seen.lines], sizes: sizes(kit?.photographed() ?? []), stands: standing(s.arm, seen.things) }; },
  /** Pixel count and pixel centroid per object from one camera; instances keyed name#i. */
  coverage(camera: string | undefined, size: number) {
    const s = need(), ids = s.passes.ids(s.arm.scene, cam(camera), s.idOf, size);
    const counts: Record<string, number> = {}, sx: Record<string, number> = {}, sy: Record<string, number> = {};
    let stray = 0;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]; if (!id) continue;
      const hit = s.byId.get(id); if (!hit) { stray++; continue; }
      const k = copyOf(hit.mesh, hit.instance);
      counts[k] = (counts[k] ?? 0) + 1; sx[k] = (sx[k] ?? 0) + (i % size) + 0.5; sy[k] = (sy[k] ?? 0) + Math.floor(i / size) + 0.5;
    }
    const centroids: Record<string, [number, number]> = {};
    for (const k of Object.keys(counts)) centroids[k] = [sx[k] / counts[k], sy[k] / counts[k]];
    return { counts, centroids, stray, pixels: size * size };
  },
};
// Frozen and non-writable: a program cannot replace the harness's interface (review finding F8).
Object.defineProperty(window, '__armature', { value: Object.freeze(api), writable: false, configurable: false, enumerable: false });
export type RuntimeApi = typeof api;

