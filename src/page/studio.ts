// A photographer's studio for one thing on a plain ground (look.studio): soft boxes that show as shapes in chrome and lacquer, dark cards
// between them so that a bright edge has something to stand against, and the soft shadow that ties a thing to what it stands on. Lit by
// lamps alone, chrome and brass came out black, black leather a hole, and everything hung in the air.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { options } from './geo/check.ts';
import { mended } from './mend.ts';
import { castShadows, sceneBox } from './outdoor.ts';
import { isBackdropMesh } from './sense.ts';
import { HORIZON } from './marks.ts';
import { lightOf } from './output.ts';

export interface StudioOptions { /** The colour of the ground and of all that is behind. */ background?: THREE.ColorRepresentation; /** soft: large boxes all round; hard: one lamp and long shadows; low: a dark room with bright edges. */ light?: 'soft' | 'hard' | 'low'; /** Where the main light stands: degrees from the camera, minus to its left. */ from?: number; /** How dark the shadow on the ground is, 0 to 1. */ shadow?: number }
export interface Studio { light: 'soft' | 'hard' | 'low'; from: number; shadow: number; key: THREE.DirectionalLight; rim: THREE.DirectionalLight; ground: THREE.Mesh | null; /** Under what goes somewhere: its shadow is drawn anew with every picture. */ moving: THREE.Mesh | null; env: THREE.Texture | null; envOf: string; active: boolean; /** Laid by look.preset: a light rig takes its place, as it does a preset's lamps. */ preset?: boolean }
/** How far the exposure goes above a grey card's: white icing and porcelain came out at three quarters of white, and looked grey before a ground that is as light as it was asked to be. */
const LIT = { soft: 1.34, hard: 1.16, low: 1 } as const;
const rad = THREE.MathUtils.degToRad, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The room, as a picture of the light that comes from every side: walls in the ground's colour, boxes of light, dark cards. Angles from the camera. */
function room(light: Studio['light'], from: number, wall: THREE.Color): THREE.DataTexture {
  const W = 1024, H = 512, data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, side = from < 0 ? -1 : 1, one = half(1);
  const box = (f: number, t: number, f0: number, t0: number, w: number, h: number, s = 3.5) => { let d = f - f0; d -= 360 * Math.round(d / 360); const x = Math.abs(d) * Math.cos(rad(t)) / Math.max(0.35, Math.cos(rad(t0))), y = Math.abs(t - t0); return ease(w / 2 + s, w / 2 - s, x) * ease(h / 2 + s, h / 2 - s, y); };
  const hard = light === 'hard', low = light === 'low', K = hard ? 18 : low ? 11 : 12;
  for (let j = 0; j < H; j++) { const t = ((j + 0.5) / H - 0.5) * 180; for (let i = 0; i < W; i++) {
    const f = 90 - ((i + 0.5) / W - 0.5) * 360;   // from +Z round towards +X, as three.js lays such a picture
    // The wall, darker behind the camera, where a room is; the ground falls off under the thing.
    const back = ease(135, 62, Math.abs(f - 360 * Math.round(f / 360))) * ease(75, 30, Math.abs(t - 8)), w = (low ? 0.4 : 1) * (1 - 0.82 * back) * (t < 0 ? (1 - 0.5 * ease(-2, -26, t)) * (1 - 0.4 * ease(-35, -88, t)) : 1 - (hard ? 0.72 : 0.62) * ease(8, 58, t)) * (1 - 0.14 * ease(6, 1, Math.abs(t)));
    const flag = Math.max(box(f, t, side * 92, 22, 13, 78, 4), box(f, t, -side * 56, 24, 9, 84, 4), 0.8 * box(f, t, 180, 60, 90, 9, 4)), key = box(f, t, from, 42, hard ? 16 : 36, hard ? 15 : 30, 2.5) * (0.6 + 0.4 * clamp((t - 27) / 30, 0, 1)), strip = box(f, t, -side * 82, 26, 7, 68, 1.6), top = ease(68, 73, t) * (hard ? 0.25 : low ? 0.5 : 1), rims = Math.max(box(f, t, side * 152, 28, 18, 56, 3), box(f, t, -side * 143, 28, 14, 60, 3));
    const l = Math.max(key * K, strip * (hard ? 3 : 5.5), top * 4, rims * (low ? 7 : 3.6)), k = w * (1 - 0.95 * flag) * (1 - Math.min(1, l / 3)), q = 4 * (j * W + i); data[q] = half(wall.r * k + l * 1.0); data[q + 1] = half(wall.g * k + l * 0.985); data[q + 2] = half(wall.b * k + l * 0.955); data[q + 3] = one;
  } }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.mapping = THREE.EquirectangularReflectionMapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true; return tex;
}
export function makeStudio(arm: Arm, given: StudioOptions): Studio {
  const o = options<StudioOptions>('look.studio', given ?? {}, ['background', 'light', 'from', 'shadow']); let light = o.light ?? 'soft'; if (!['soft', 'hard', 'low'].includes(light)) { mended(`look.studio: light is soft, hard or low; "${String(o.light).slice(0, 20)}" is taken as soft`); light = 'soft'; }
  for (const x of [...arm.scene.children]) if (x.userData.armatureLook || x.userData.armatureOutdoor || x.userData.armatureStudio) arm.scene.remove(x);
  let bg = new THREE.Color(light === 'low' ? '#26272a' : '#d9d8d4'); if (o.background !== undefined) { try { const c = new THREE.Color(o.background); if ([c.r, c.g, c.b].every(Number.isFinite)) bg = c; } catch { mended('look.studio: background is a colour, such as \'#d9d8d4\''); } }
  const plain = arm.described && !arm.reference; arm.scene.userData.armatureSweep = plain; arm.scene.background = bg; arm.scene.fog = null; arm.renderer.toneMapping = THREE.AgXToneMapping; arm.renderer.toneMappingExposure = plain ? LIT[light] : 1;
  const lamp = (name: string, c: number, k: number) => { const l = new THREE.DirectionalLight(c, k); l.name = name; l.target.name = `${name}-target`; for (const x of [l, l.target]) { x.userData.armatureStudio = true; arm.scene.add(x); } return l; };
  return { light, from: typeof o.from === 'number' && Number.isFinite(o.from) ? clamp(o.from, -120, 120) : -50, shadow: typeof o.shadow === 'number' && Number.isFinite(o.shadow) ? clamp(o.shadow, 0, 1) : 0.9, key: lamp('studio-key', 0xfff6ea, light === 'hard' ? 2.6 : light === 'low' ? 0.8 : 0.9), rim: lamp('studio-rim', 0xeaf1ff, light === 'low' ? 1.2 : 0.4), ground: null, moving: null, env: null, envOf: '', active: true };
}
export function removeStudio(arm: Arm, s: Studio): void { s.active = false; arm.scene.userData.armatureSweep = false; for (const x of [...arm.scene.children]) if (x.userData.armatureStudio) arm.scene.remove(x); if (arm.scene.environment === s.env) arm.scene.environment = null; }

/** Everything put to the scene as it now stands: the room turned to the camera, the lamps, the shadow on the ground. */
export function fitStudio(arm: Arm, s: Studio): void {
  if (!s.active) return; const box = sceneBox(arm); if (box.isEmpty()) return; const c = box.getCenter(new THREE.Vector3()), r = Math.max(0.01, box.getSize(new THREE.Vector3()).length() / 2), eye = arm.cameras.values().next().value?.camera.getWorldPosition(new THREE.Vector3()), head = eye ? Math.atan2(eye.x - c.x, eye.z - c.z) : 0;
  const bg = (arm.scene.background as THREE.Color | null)?.isColor ? arm.scene.background as THREE.Color : new THREE.Color('#d9d8d4'), of = `${bg.getHexString()}|${s.light}|${s.from}`;
  if (s.envOf !== of) {
    // The walls give back what the ground is seen as, so that chrome shows the ground it stands on and glass what is behind it.
    const l = bg.clone().convertLinearToSRGB(), top = Math.max(l.r, l.g, l.b, 0.02), k = (0.8 / arm.renderer.toneMappingExposure) * Math.min(2.3, lightOf(Math.min(0.9, top))), wall = new THREE.Color(...([bg.r, bg.g, bg.b].map(x => (k * x) / Math.max(bg.r, bg.g, bg.b, 1e-4)) as [number, number, number]));
    s.env?.dispose(); s.env = room(s.light, s.from, wall); s.envOf = of; arm.scene.environment = s.env;
  }
  // Paint, enamel and varnish under so many bright walls are seen through a milky veil: a photographer puts a filter before the lens that takes half of
  // what they throw back, and leaves metal, glass and the lamps themselves as they are.
  arm.scene.traverse(o => { const l = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).material : null; for (const m of Array.isArray(l) ? l : l ? [l] : []) { const p = m as THREE.MeshPhysicalMaterial; if (!p.isMeshPhysicalMaterial || p.userData.armatureFiltered || p.metalness > 0.5 || p.transmission > 0 || (p.transparent && p.opacity < 0.9)) continue; p.userData.armatureFiltered = true; p.specularIntensity *= 0.42; if (p.clearcoat > 0.01) p.clearcoat *= 0.6; } });
  arm.scene.environmentIntensity = 1; arm.scene.environmentRotation.set(0, head, 0);
  const put = (l: THREE.DirectionalLight, az: number, el: number) => { const a = head + rad(az), e = rad(el); l.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(r * 3 + 0.2).add(c); l.target.position.copy(c); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); };
  s.key.userData.armatureSize = s.light === 'hard' ? 1.2 : 11; put(s.key, s.from, 44); put(s.rim, s.from < 0 ? 148 : -148, 34); { const all = box.clone(); for (const o of goers(arm)) for (const p of o.userData.armatureWay as THREE.Vector3[]) all.expandByPoint(p); castShadows(arm, s.key, all); under(arm, s, all); } s.key.shadow.radius = s.light === 'hard' ? 2 : 6;
  // A blur six texels wide looks six texels to the side, and draws stripes on whatever slants away unless it is lifted off by as much.
  s.key.shadow.normalBias = Math.min(0.12, s.key.shadow.normalBias * (1 + 0.6 * s.key.shadow.radius));
  if (s.shadow > 0) ground(arm, s, box, head);
}
/** What goes somewhere, falls over or rolls away. The soft shadow on the ground is drawn once: it would stay where they stood. */
const goers = (arm: Arm): THREE.Object3D[] => arm.scene.children.filter(o => o.visible && Array.isArray(o.userData.armatureWay));
/** So they throw one that goes with them, from the main lamp alone. */
function under(arm: Arm, s: Studio, box: THREE.Box3): void {
  if (!goers(arm).length || s.shadow <= 0) { s.moving?.removeFromParent(); s.moving = null; return; }
  if (!s.moving) { s.moving = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.moving.name = 'studio-ground-moving'; s.moving.userData.armatureBackdrop = s.moving.userData.armatureStudio = true; HORIZON.add(s.moving); s.moving.renderOrder = -9; s.moving.castShadow = false; }
  /* glass throws one as well: without it a bottle hung in the air */ for (const o of goers(arm)) o.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && !m.castShadow && !m.userData.armatureAir && !isBackdropMesh(m)) m.castShadow = true; });
  if (s.moving.parent !== arm.scene) arm.scene.add(s.moving); s.moving.receiveShadow = true; (s.moving.material as THREE.ShadowMaterial).opacity = (s.light === 'hard' ? 0.62 : 0.4) * s.shadow; const c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), wide = 1.6 * Math.max(z.x, z.z) + 3 * z.y; s.moving.scale.set(wide, 1, wide); s.moving.position.set(c.x, Math.min(0, box.min.y) - 0.5 * r0(0.5 * wide), c.z); s.moving.updateMatrixWorld(true);
}
const SHEAR = { vertex: 'uniform vec2 lean; varying float low; void main(){ vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; low = p.y; p.xz -= max(p.y, 0.0) * lean; gl_Position = projectionMatrix * viewMatrix * p; }', fragment: 'uniform float level; varying float low; void main(){ if (low < -0.002) discard; gl_FragColor = vec4(level); }' };
/** The shadow a thing throws on the ground under boxes and walls of light, not under a point: it is drawn once from each of many places that light comes
 * from, and the drawings are laid over each other. Black where nothing gets in under the thing, soft further off. */
function ground(arm: Arm, s: Studio, box: THREE.Box3, head: number): void {
  const R = arm.renderer, N = 768, c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), half = Math.max(z.x, z.z) * 0.72 + z.y * 1.15 + 1e-3, cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.001, 10 * half + z.y * 4); cam.position.set(c.x, 5 * half + z.y * 2, c.z); cam.up.set(0, 0, -1); cam.lookAt(c.x, 0, c.z); cam.updateMatrixWorld(true);
  const solid: THREE.Object3D[] = [], clear: THREE.Object3D[] = [], masks: [THREE.Object3D, number][] = [], gone = new Set(goers(arm)); arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return; masks.push([o, o.layers.mask]); if (!m.isMesh || isBackdropMesh(m) || HORIZON.has(m)) return; let seen = true; for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible || gone.has(p)) seen = false; if (!seen) return; const k = (Array.isArray(m.material) ? m.material[0] : m.material); (k?.transparent && k.opacity < 0.9 ? clear : solid).push(o); });
  if (!solid.length && !clear.length && !gone.size) return;
  const mask = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false }), sum = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false }), last = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const shear = new THREE.ShaderMaterial({ vertexShader: SHEAR.vertex, fragmentShader: SHEAR.fragment, uniforms: { lean: { value: new THREE.Vector2() }, level: { value: 1 } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), page = new THREE.Scene(); quad.frustumCulled = false; page.add(quad);
  const pass = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', add = new THREE.ShaderMaterial({ vertexShader: pass, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float w; void main(){ gl_FragColor = vec4(texture2D(t, vUv).r * w); }', uniforms: { t: { value: mask.texture }, w: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const end = new THREE.ShaderMaterial({ vertexShader: pass, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float dark; void main(){ float o = 0., k = 0.; for (int i = -4; i <= 4; i++) for (int j = -4; j <= 4; j++) { float w = exp(-float(i * i + j * j) / 9.); o += w * texture2D(t, vUv + vec2(float(i), float(j)) * ${(1.25 / N).toFixed(7)}).r; k += w; } o /= k; vec2 q = abs(vUv - .5) * 2.; o *= smoothstep(1., .72, max(q.x, q.y)); gl_FragColor = vec4(1. - pow(max(0., 1. - o * dark), 2.1)); }`, uniforms: { t: { value: sum.texture }, dark: { value: s.shadow } }, depthTest: false, depthWrite: false });
  // Where light comes from: the main box, and the whole of the room above, more from overhead.
  const dirs: { x: number; z: number; w: number }[] = [], from = (az: number, el: number, w: number) => { const a = head + rad(az), t = 1 / Math.tan(rad(Math.max(9, el))); dirs.push({ x: Math.sin(a) * t, z: Math.cos(a) * t, w }); }, key = s.light === 'hard' ? 0.66 : s.light === 'low' ? 0.5 : 0.46, spread = s.light === 'hard' ? 5 : 17, nk = 44, nd = 76;
  for (let i = 0; i < nk; i++) { const u = (i + 0.5) / nk, g = (i * 0.754877666) % 1; from(s.from + (u - 0.5) * 2 * spread, 42 + (g - 0.5) * 2 * spread * 0.8, key / nk); } for (let i = 0; i < nd; i++) { const u = ((i + 0.5) / nd) * 0.88; from(i * 137.508, 90 - (Math.asin(Math.sqrt(u)) * 180) / Math.PI, (1 - key) / nd); }
  const was = { target: R.getRenderTarget(), auto: R.autoClear, shadow: R.shadowMap.autoUpdate, back: arm.scene.background, over: arm.scene.overrideMaterial, env: arm.scene.environment, clear: R.getClearColor(new THREE.Color()), alpha: R.getClearAlpha() };
  try {
    R.shadowMap.autoUpdate = false; R.autoClear = false; R.setClearColor(0x000000, 0); arm.scene.background = null; arm.scene.environment = null; arm.scene.overrideMaterial = shear; R.setRenderTarget(sum); R.clear();
    const show = (list: THREE.Object3D[]) => { for (const [o] of masks) o.layers.mask = 0; for (const o of list) o.layers.mask = 1; }; let now: THREE.Object3D[] | null = null;
    for (const d of dirs) { shear.uniforms.lean.value.set(d.x, d.z); R.setRenderTarget(mask); R.clear(); for (const [list, level] of [[solid, 1], [clear, 0.34]] as const) { if (!list.length) continue; if (now !== list) { show(list as THREE.Object3D[]); now = list as THREE.Object3D[]; } shear.uniforms.level.value = level; R.render(arm.scene, cam); } quad.material = add; add.uniforms.w.value = d.w; R.setRenderTarget(sum); R.render(page, flat); }
    quad.material = end; R.setRenderTarget(last); R.clear(); R.render(page, flat);
  } finally { for (const [o, k] of masks) o.layers.mask = k; arm.scene.background = was.back; arm.scene.overrideMaterial = was.over; arm.scene.environment = was.env; R.shadowMap.autoUpdate = was.shadow; R.autoClear = was.auto; R.setClearColor(was.clear, was.alpha); R.setRenderTarget(was.target); mask.dispose(); sum.dispose(); shear.dispose(); add.dispose(); end.dispose(); quad.geometry.dispose(); }
  const y = Math.min(0, box.min.y) - r0(half), old = s.ground?.material as THREE.MeshBasicMaterial | undefined; if (!s.ground) { s.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.ground.name = 'studio-ground'; s.ground.userData.armatureBackdrop = s.ground.userData.armatureStudio = true; HORIZON.add(s.ground); s.ground.renderOrder = -10; s.ground.castShadow = s.ground.receiveShadow = false; arm.scene.add(s.ground); }
  const m = s.ground.material as THREE.MeshBasicMaterial; old?.alphaMap?.dispose(); m.alphaMap = last.texture; m.needsUpdate = true; s.ground.scale.set(2 * half, 1, 2 * half); s.ground.position.set(c.x, y, c.z); s.ground.updateMatrixWorld(true);
}
const r0 = (half: number) => half * 0.0004;
