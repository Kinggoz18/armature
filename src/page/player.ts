// The player: what an export runs instead of the harness. It gives a program
// the same `arm` it had in the harness, replays the values the harness solved (cameras, lights,
// exposure, parameters) and plays motion on the real clock through the same renderAt(t). It
// measures nothing and checks nothing: the harness did that before exporting.
import * as THREE from 'three';
import { lensAt } from './picture.ts';
import './tone.ts';
import { Output } from './output.ts';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Arm } from './arm.ts';
import { poseCamera, type Frozen } from './sdk.ts';
import { prepareGeo } from './geo/index.ts';
import { describing } from './describing.ts';
import { cacheOff } from './cache.ts';
import { at as placeAt, shift } from './replay.ts';
import { thinAs } from './thin.ts';
import { batchStatic } from './batch.ts';
import { ungrade } from './grade.ts';
import { Creases } from './creases.ts';
import { Darkroom, LOOKS, type Developing } from './darkroom.ts';

export interface MountOptions { camera?: string; autoplay?: boolean; loop?: boolean; pixelRatio?: number;
  /** Let the viewer turn, zoom and move any camera freely, about the middle of the scene. The app's own view of a scene
   * asks for this (scene.html#explore); a delivered scene keeps each camera to the orbit its program declared, if any. */
  explore?: boolean;
  /** false: show each frame as one look, and never the picture made of many (darkroom.ts). */
  develop?: boolean }
export interface Mounted {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; cameras: string[]; duration: number;
  /** Show the scene at time t (seconds). Stops playback. */
  renderAt(t: number): void;
  play(): void; pause(): void; setCamera(name: string): void; dispose(): void;
}

/** The harness seeds Math.random the same way (src/host/page.ts), so a seeded layout repeats. */
function seedRandom(seed: number): void {
  let s = seed >>> 0;
  Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function mount(program: (arm: Arm) => unknown, frozen: Frozen, container: HTMLElement, opts: MountOptions = {}): Promise<Mounted> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  container.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(opts.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const arm = new Arm(renderer, frozen.seed);
  const realRandom = Math.random; seedRandom(frozen.seed);
  try {
    // No harness is behind an export: nothing is read from its cache, and the solid kernel starts only if the program used it.
    cacheOff(); await prepareGeo(!!frozen.solids);
    arm.sdk.frozen = frozen; arm.reference = frozen.reference ?? null; arm.goes = frozen.goes ?? null; arm.described = !!frozen.described; for (const [n, m] of Object.entries(frozen.movements ?? {})) arm.movements.set(n, m); arm.mover = frozen.mover ?? null; for (const a of frozen.brought ?? []) arm.brought.set(a.name, a); if (frozen.shape && Number.isFinite(frozen.shape)) arm.shape = frozen.shape;
    await program(arm.described ? describing(arm) : arm);
    // Then what the harness does when a program has returned, in its order (load in runtime.ts): a scene without a camera is photographed, or seen as a whole; what is still
    // where it was first put goes to its place, by the light and from the camera there is; and what was put right afterwards was measured on the scene as it stood then.
    const kit = arm.usedKit()!; if (!arm.cameras.size) kit.photoIfNone(); arm.scene.updateMatrixWorld(true);
    if (!arm.cameras.size) { const c = new THREE.PerspectiveCamera(40, 1, 0.01, 1000); if (frozen.cameras.auto) poseCamera(c, frozen.cameras.auto); arm.camera('auto', c); }
    kit.settleDown(); kit.applyPlan(); kit.solveLevelThree(true);
  } finally { Math.random = realRandom; }
  arm.scene.updateMatrixWorld(true); const kit = arm.usedKit()!;
  // What the harness put right after the program had run.
  const moves = (frozen.moved ?? []).map(m => ({ o: placeAt(arm.scene, m.path), by: new THREE.Vector3(...m.by) })); for (const m of moves) if (m.o) shift(m.o, m.by);
  for (const p of frozen.unshadowed ?? []) { const o = placeAt(arm.scene, p); if (o) o.castShadow = false; }
  if (frozen.thinned?.length) await thinAs(arm.scene, frozen.thinned);
  // The last word: every camera, light and tone setting as the harness left them.
  const placed = frozen.refit ? arm.cameras.get(frozen.refit.camera) : undefined; if (placed) { delete placed.camera.userData.picture; if (frozen.refit!.orbit) placed.orbit = frozen.refit!.orbit; }
  for (const [name, e] of arm.cameras) if (frozen.cameras[name]) poseCamera(e.camera, frozen.cameras[name]);
  const lights: THREE.Light[] = []; arm.scene.traverse(o => { if ((o as THREE.Light).isLight) lights.push(o as THREE.Light); });
  if (lights.length === frozen.lights.length) lights.forEach((l, i) => {
    const f = frozen.lights[i], d = l as THREE.DirectionalLight, h = l as THREE.HemisphereLight;
    l.intensity = f.intensity; l.color.setHex(f.color); l.position.fromArray(f.position);
    if (f.target && d.target) { d.target.position.fromArray(f.target); d.target.updateMatrixWorld(true); }
    if (f.ground !== undefined && h.groundColor) h.groundColor.setHex(f.ground);
  });
  renderer.toneMapping = frozen.renderer.toneMapping as THREE.ToneMapping; renderer.toneMappingExposure = frozen.renderer.exposure;
  if (frozen.background) arm.scene.background = new THREE.Color(frozen.background);
  if (frozen.grade) { const gain = frozen.grade.gain; let balance = '';
    if (gain) { const id = `armature-balance-${Math.round(gain[0] * 1000)}-${Math.round(gain[2] * 1000)}`; if (!document.getElementById(id)) { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), f = document.createElementNS(NS, 'filter'), m = document.createElementNS(NS, 'feColorMatrix'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute'; f.id = id; f.setAttribute('color-interpolation-filters', 'sRGB'); m.setAttribute('type', 'matrix'); m.setAttribute('values', `${gain[0]} 0 0 0 0 0 ${gain[1]} 0 0 0 0 0 ${gain[2]} 0 0 0 0 0 1 0`); f.append(m); svg.append(f); document.body.append(svg); } balance = `url(#${id}) `; }
    canvas.style.filter = `${balance}saturate(${frozen.grade.saturation}) contrast(${frozen.grade.contrast})`; const bg = arm.scene.background as THREE.Color | null; if (bg?.isColor) arm.scene.background = new THREE.Color().setHex(ungrade(bg.getHex(THREE.SRGBColorSpace), frozen.grade), THREE.SRGBColorSpace); }
  const creases = frozen.creases ? new Creases(renderer) : null, light = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? new Output() : null; let frameOf: THREE.WebGLRenderTarget | null = null; if (light) light.renderToScreen = true;
  // While nothing moves, the scene is looked at again and again and the mean of it shown (darkroom.ts): within a second or two the page shows the picture that was judged.
  const room = light && opts.develop !== false && renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('EXT_float_blend') ? new Darkroom(renderer) : null; let taking: Developing | null = null, stood = '', still = 0, tired = false, last = 0, open = 1;
  const again = () => { taking?.end(); taking = null; still = 0; stood = ''; open = 1; };
  arm.scene.updateMatrixWorld(true);
  if (frozen.batch) batchStatic(arm);

  const names = [...arm.cameras.keys()];
  let active = opts.camera && arm.cameras.has(opts.camera) ? opts.camera : names[0];
  let controls: OrbitControls | null = null, gone: THREE.Vector3 | null = null, begunOnce = false;
  const fovOf = new Map<THREE.Camera, number>();
  for (const e of arm.cameras.values()) if ((e.camera as THREE.PerspectiveCamera).isPerspectiveCamera) fovOf.set(e.camera, (e.camera as THREE.PerspectiveCamera).fov);
  const deg = THREE.MathUtils.degToRad;
  const useCamera = (name: string) => {
    const e = arm.cameras.get(name); if (!e) throw new Error(`no camera named ${name}; cameras: ${names.join(', ')}`);
    // Back to the start before anything is taken as the start: a camera changed in the middle of a movement took where things were just then for where they begin.
    if (controls && gone) { arm.cameras.get(active)!.camera.position.sub(gone); } gone = null; if (begunOnce) kit.motion.rest(); begunOnce = true;
    active = name; controls?.dispose(); controls = null;
    // A camera with a declared orbit range can be turned within it; others stay where they were solved,
    // unless the viewer is exploring, when any camera turns about the middle of what the scene holds.
    if (!e.orbit && opts.explore) {
      const box = new THREE.Box3(); arm.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && o.visible && !o.userData.armatureHorizon && !(Array.isArray(m.material) ? m.material : [m.material]).some(x => x?.side === THREE.BackSide)) box.expandByObject(o, false); });  // a sky drawn from inside is not what the scene holds
      // Read before the controls are made: they turn the camera to the world's middle as soon as they have it.
      const dir = e.camera.getWorldDirection(new THREE.Vector3());
      controls = new OrbitControls(e.camera, canvas);
      if (!box.isEmpty()) {
        // Turn about the point on the camera's own line of sight nearest the middle of the scene, so the view starts exactly as it was solved.
        const c = box.getCenter(new THREE.Vector3()), along = Math.max(0.05, c.sub(e.camera.position).dot(dir));
        controls.target.copy(e.camera.position).addScaledVector(dir, along);
        const r = box.getSize(new THREE.Vector3()).length() / 2; controls.minDistance = Math.max(0.02, Math.min(r * 0.05, along * 0.2)); /* a wide land round it does not push the viewer away from what the picture is about */ controls.maxDistance = Math.max(1, r * 12, along * 4);
      }
      controls.update();
    }
    if (e.orbit) {
      const o = e.orbit; controls = new OrbitControls(e.camera, canvas);
      if (o.target) controls.target.set(...o.target);
      if (o.minDistance !== undefined) controls.minDistance = o.minDistance; if (o.maxDistance !== undefined) controls.maxDistance = o.maxDistance;
      if (o.minPolarAngle !== undefined) controls.minPolarAngle = deg(o.minPolarAngle); if (o.maxPolarAngle !== undefined) controls.maxPolarAngle = deg(o.maxPolarAngle);
      if (o.minAzimuthAngle !== undefined) controls.minAzimuthAngle = deg(o.minAzimuthAngle); if (o.maxAzimuthAngle !== undefined) controls.maxAzimuthAngle = deg(o.maxAzimuthAngle);
      controls.update();
    }
    // Motion restores every camera each frame; one the viewer is turning is left to them.
    kit.motion.cameras = () => [...arm.cameras.values()].filter(c => !(c.name === active && (c.orbit || opts.explore))).map(c => c.camera);
    kit.motion.freeze();
    resize();
  };
  // Shots are solved for a square frame: a wide window shows more at the sides, and a tall one
  // widens the lens so the square still fits.
  const fit = () => {
    const c = arm.cameras.get(active)!.camera as THREE.PerspectiveCamera; if (!c.isPerspectiveCamera) return;
    const base = fovOf.get(c) ?? c.fov, aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    c.aspect = aspect; c.fov = lensAt(c, base, aspect);
    c.updateProjectionMatrix();
  };
  const resize = () => { renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false); fit(); };

  const duration = kit.motion.duration(), hasMotion = kit.motion.motions.length > 0;
  // What loops goes on for ever, each motion in its own time: starting the clock again at a fixed second broke a walk in the middle of a
  // step. Only a scene with something that ends (a timeline played once, baked physics) starts again, a second after the end, behind a
  // short dip to nothing, since its last moment and its first are not the same.
  const ends = opts.loop !== false && hasMotion && Number.isFinite(duration) && kit.motion.motions.some(m => m.loop === 'once' && (Number.isFinite(m.duration) || kit.motion.declared)) ? duration + 1 : Infinity, DIP = 0.28;
  let playing = opts.autoplay !== false, started = performance.now(), at = 0, raf = 0, disposed = false;
  const begun = started;
  const draw = (t: number) => {
    const c = arm.cameras.get(active)!.camera as THREE.PerspectiveCamera;
    // Motion sets every animated value from t, the lens included; the window's shape is applied after.
    if (hasMotion) { kit.motion.renderAt(t); if (c.isPerspectiveCamera && !controls) fovOf.set(c, c.fov); fit(); }
    // A camera the viewer turns goes along with what travels too: it and the point it turns about are moved by as much.
    if (controls) { const d = kit.motion.gone(c); if (d) { const by = d.clone().sub(gone ?? new THREE.Vector3()); c.position.add(by); controls.target.add(by); gone = d.clone(); } }
    controls?.update();
    const seen = arm.cameras.get(active)!.camera, size = renderer.getDrawingBufferSize(new THREE.Vector2()); let dark = 0;
    // Drawn as the harness draws (passes.ts): the whole frame as light, then the exposure and the film curve once over all of it. Straight to the screen, three.js
    // leaves a painted sky out of them and lays the haze over what has been through them, and both came out brighter than in the picture that was judged.
    if (light) {
      if (!frameOf || frameOf.width !== size.x || frameOf.height !== size.y) { frameOf?.dispose(); frameOf = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }); }
      // A plain background is the colour it was given, under the picture and not in it.
      const plain = (arm.scene.background as THREE.Color | null)?.isColor ? arm.scene.background as THREE.Color : null, under = plain ? `#${plain.getHexString(THREE.SRGBColorSpace)}` : ''; if (canvas.style.backgroundColor !== under) canvas.style.backgroundColor = under;
      if (plain) { arm.scene.background = null; arm.scene.userData.armaturePlain = plain; }
      renderer.setClearColor(0x000000, plain ? 0 : 1);   // no background at all is black, as the harness has it, and not the page behind the canvas
      const p = seen as THREE.PerspectiveCamera; p.updateMatrixWorld(); const now = room && !tired && p.isPerspectiveCamera && !(hasMotion && playing) ? `${p.matrixWorld.elements.map(v => v.toFixed(5)).join()}|${p.projectionMatrix.elements.map(v => v.toFixed(5)).join()}|${size.x}x${size.y}|${hasMotion ? t : 0}` : '';
      if (now !== stood || !now) { again(); stood = now; } else still++;
      try {
        if (!taking || taking.done() < 20) { renderer.setRenderTarget(frameOf); renderer.render(arm.scene, seen); }
        if (still > 2) { taking ??= room!.begin(arm.scene, p, size.x, size.y, { samples: LOOKS, ...kit.developing(p) }); taking.look(); }
      } finally { renderer.setRenderTarget(null); if (plain) { arm.scene.background = plain; delete arm.scene.userData.armaturePlain; } }
      const much = taking ? THREE.MathUtils.smoothstep(taking.done(), 3, 20) : 0, shutter = renderer.toneMappingExposure, shows = much ? taking!.light(frameOf.texture, much) : frameOf; dark = much; if (much) { if ([4, 9, 16, 26, LOOKS].includes(taking!.done())) open = taking!.gain(); renderer.toneMappingExposure = shutter * open ** much; }
      light.under(plain ? plain.getHex(THREE.SRGBColorSpace) : null, renderer, !plain, arm.scene.userData.armatureSweep ? canvas.width / Math.max(1, canvas.height) : 0); try { light.render(renderer, frameOf, shows, 0, false); } finally { renderer.toneMappingExposure = shutter; }
    } else { renderer.setClearColor(0x000000, 1); renderer.render(arm.scene, seen); }
    if (creases) { creases.draw(arm.scene, seen as THREE.PerspectiveCamera, null, size.x, size.y, frozen.creases! * (1 - 0.65 * dark)); }
  };
  /** Whether the camera and the window are as they were when the picture was finished. */
  const resting = (): boolean => { controls?.update(); const p = arm.cameras.get(active)!.camera as THREE.PerspectiveCamera, size = renderer.getDrawingBufferSize(new THREE.Vector2()); p.updateMatrixWorld(); return `${p.matrixWorld.elements.map(v => v.toFixed(5)).join()}|${p.projectionMatrix.elements.map(v => v.toFixed(5)).join()}|${size.x}x${size.y}|${hasMotion ? at : 0}` === stood; };
  const frame = () => {
    if (disposed) return;
    if (playing) { at = (performance.now() - started) / 1000; if (at > ends) { started = performance.now(); at = 0; } if (ends < Infinity) { const o = at > ends - DIP ? (ends - at) / DIP : started > begun && at < DIP ? at / DIP : 1; if (canvas.style.opacity !== String(o)) canvas.style.opacity = String(o); } }
    // Nothing more to see, and nothing moves: the picture stays as it is and the machine rests. One that takes long over a look goes without.
    const t1 = performance.now(); if (taking && taking.done() > 2 && taking.done() < LOOKS && t1 - last > 600) { tired = true; again(); } last = t1; if (!(taking && taking.done() >= LOOKS && resting())) draw(at);
    raf = requestAnimationFrame(frame);
  };

  // Clicks go to the nearest onClick on what is under the pointer, as in the harness's click test.
  const ray = new THREE.Raycaster();
  const click = (ev: PointerEvent) => {
    if (!kit.ledger.clicks.size) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1)), arm.cameras.get(active)!.camera);
    const hit = ray.intersectObjects(arm.scene.children, true).find(h => h.object.visible);
    for (let p: THREE.Object3D | null = hit?.object ?? null; p; p = p.parent) { const fn = kit.ledger.clicks.get(p); if (fn) { void Promise.resolve(fn({ object: hit!.object, point: hit!.point })).finally(again); return; } }
  };
  let down: [number, number] | null = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) click(e); down = null; });
  const onResize = () => resize();
  window.addEventListener('resize', onResize);
  const onKey = (e: KeyboardEvent) => { const i = Number(e.key) - 1; if (Number.isInteger(i) && names[i]) useCamera(names[i]); else if (e.key === ' ') { if (playing) api.pause(); else api.play(); } };
  window.addEventListener('keydown', onKey);

  const api: Mounted = {
    scene: arm.scene, renderer, cameras: names, duration,
    renderAt(t: number) { playing = false; at = t; draw(t); },
    play() { if (!playing) { playing = true; started = performance.now() - at * 1000; } },
    pause() { playing = false; },
    setCamera: useCamera,
    dispose() { disposed = true; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); controls?.dispose(); frameOf?.dispose(); light?.dispose(); creases?.dispose(); again(); room?.dispose(); renderer.dispose(); canvas.remove(); },
  };
  useCamera(active);
  draw(0);
  raf = requestAnimationFrame(frame);
  return api;
}
