// A picture as a lens, the sun and the sky make it. One look at a scene has a sun without a size, whose shadows are cut with a knife; light from
// the sky that reaches under a car as if nothing stood over it; and everything as sharp as everything else, from the whiskers to the horizon. Here the
// scene is looked at many times, each time from another place in the lens and in the pixel, with every light at another place in its own breadth,
// and with the sky held off from a few more sides; the mean of it all is the picture. Nothing in the scene is changed, and the same scene gives
// the same picture.
import * as THREE from 'three';
import { OPEN, lay } from './openness.ts';

export interface Lens { /** How wide the opening is, in metres, and how far off what is sharp. */ aperture: number; focus: number }
export interface Develop { samples: number; lens?: Lens | null; /** What the picture is of: the sky's light is worked out finest round it. */ about?: THREE.Box3 | null; /** The room all this stands in: its walls send light and keep none out. */ room?: { box: THREE.Box3; shell: THREE.Object3D } | null }

/** How many looks the picture that is handed over is made of. */
export const LOOKS = 40;
const pass = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', K = 4, SIDE = 24, rad = THREE.MathUtils.degToRad, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** How much of the light from all round comes in at each pixel, by the few sides looked from this time. A side is counted by how squarely it is met; what is
 * hidden from it gets a little from what hides it, the more the further off that is. Shared out by what an open place facing the same way would get, so that it is 1 there. */
const OPENING = `precision highp float; precision highp int; varying vec2 vUv;
uniform sampler2D depth, whole, m0, m1, m2, m3; uniform mat4 inv, to[${K}]; uniform vec4 dir[${K}], how[${K}]; uniform vec3 eye; uniform vec4 fine; uniform vec2 px; uniform float levels;
vec3 at(vec2 u){ vec4 p = inv * vec4(vec3(u, texture2D(depth, u).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float side(sampler2D m, mat4 M, vec4 d, vec4 h, vec3 p, vec3 n){
  float g = dot(n, d.xyz); if (g <= 0.0) return 0.0;
  float slant = sqrt(max(0.0, 1.0 - g * g)) / max(g, 0.08); vec3 s = (M * vec4(p + n * h.z * (0.8 + 0.9 * min(slant, 3.0)), 1.0)).xyz * 0.5 + 0.5;
  if (s.x < 0.002 || s.y < 0.002 || s.x > 0.998 || s.y > 0.998 || s.z > 1.0) return g * d.w;
  float t = (s.z - texture2D(m, s.xy).r) * h.w; return g * d.w * (t < h.z * 0.6 ? 1.0 : h.x * smoothstep(0.0, h.y, t));
}
vec2 oct(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 q = n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0); return q * 0.5 + 0.5; }
void main(){
  float z = texture2D(depth, vUv).r; if (z >= 0.9999999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = at(vUv), l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - p;
  vec3 n = cross(dot(l, l) < dot(r, r) ? l : r, dot(b, b) < dot(t, t) ? b : t); float k = length(n); if (k < 1e-20) { gl_FragColor = vec4(1.0); return; } n /= k; if (dot(n, eye - p) < 0.0) n = -n;
  float a = side(m0, to[0], dir[0], how[0], p, n) + side(m2, to[2], dir[2], how[2], p, n), c = side(m1, to[1], dir[1], how[1], p, n) + side(m3, to[3], dir[3], how[3], p, n);
  // The finer pair is about the subject only: beyond that the wide pair speaks for both.
  float near = levels > 1.5 ? smoothstep(fine.w, fine.w * 0.8, distance(p, fine.xyz)) : 1.0, sum = mix(2.0 * c, a + c, near);
  gl_FragColor = vec4(vec3(sum / ${K}.0 / max(1e-3, texture2D(whole, oct(n)).r)), 1.0);
}`;
const van = (i: number, b: number): number => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

/** A picture on its way: another look at each call, until there is none left to take. */
/** Which look at the picture this is, for whoever feels for something at a few places only and should feel elsewhere the next time. */
export const TURN = { value: 0 };
/** How many looks the picture that is being developed is made of; 0 where one look is all there is. */
export const MANY = { value: 0 };
export interface Developing { look(): boolean; done(): number; light(plain?: THREE.Texture, much?: number): THREE.WebGLRenderTarget; gain(): number; end(): void }
interface Swap { mesh: THREE.Mesh; own: THREE.Material | THREE.Material[]; plain: THREE.Material }
export class Darkroom {
  private readonly renderer: THREE.WebGLRenderer; private readonly page = new THREE.Scene(); private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly quad: THREE.Mesh;
  private readonly solid = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); private readonly cuts = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
  private readonly opening = new THREE.ShaderMaterial({ vertexShader: pass, fragmentShader: OPENING, depthTest: false, depthWrite: false, uniforms: { depth: { value: null }, whole: { value: null }, m0: { value: null }, m1: { value: null }, m2: { value: null }, m3: { value: null }, inv: { value: new THREE.Matrix4() }, to: { value: Array.from({ length: K }, () => new THREE.Matrix4()) }, dir: { value: Array.from({ length: K }, () => new THREE.Vector4()) }, how: { value: Array.from({ length: K }, () => new THREE.Vector4()) }, eye: { value: new THREE.Vector3() }, fine: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, levels: { value: 2 } } });
  /** One look added to those before it. A spark a hundred times as bright as white would be left as a hard dot by the few looks that have it. */
  private readonly add = new THREE.ShaderMaterial({ vertexShader: pass, fragmentShader: 'precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float w, most; void main(){ vec4 c = texture2D(t, vUv); float l = max(c.r, max(c.g, c.b)); if (!(l < 1e9)) c = vec4(0.0, 0.0, 0.0, 1.0); else c.rgb *= min(1.0, most / max(l, 1e-6)); gl_FragColor = c * w; }', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: { t: { value: null }, w: { value: 1 }, most: { value: 1e9 } } });
  private size = ''; private look: THREE.WebGLRenderTarget | null = null; private depths: THREE.WebGLRenderTarget | null = null; private open: THREE.WebGLRenderTarget | null = null; private sum: THREE.WebGLRenderTarget | null = null; private few: THREE.WebGLRenderTarget | null = null; private maps: THREE.WebGLRenderTarget[] = [];
  constructor(renderer: THREE.WebGLRenderer) { this.renderer = renderer; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.opening); this.quad.frustumCulled = false; this.page.add(this.quad); }

  private cut(map: THREE.Texture, at: number): THREE.MeshBasicMaterial { let m = this.cuts.get(map); if (!m) { m = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, map, alphaTest: at }); this.cuts.set(map, m); } m.alphaTest = at; return m; }
  private put(material: THREE.ShaderMaterial, into: THREE.WebGLRenderTarget | null, clear: boolean): void { const r = this.renderer, was = r.autoClear; this.quad.material = material; r.autoClear = false; r.setRenderTarget(into); if (clear) r.clear(); r.render(this.page, this.flat); r.autoClear = was; }
  private sized(w: number, h: number): void {
    if (this.size === `${w}x${h}`) return; this.dispose(); this.size = `${w}x${h}`; const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, deep = (a: number, b: number, type: THREE.TextureDataType) => { const d = new THREE.DepthTexture(a, b, type); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.look = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, ...near }); this.sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, ...near }); this.open = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...near }); this.few = new THREE.WebGLRenderTarget(96, 64, { type: THREE.FloatType, depthBuffer: false, ...near });
    this.depths = new THREE.WebGLRenderTarget(w, h, { depthTexture: deep(w, h, THREE.UnsignedIntType), ...near }); this.maps = Array.from({ length: K }, () => new THREE.WebGLRenderTarget(1280, 1280, { depthTexture: deep(1280, 1280, THREE.UnsignedIntType), ...near }));
  }

  /** The middle of how bright what is drawn is, by its logarithm: the sky and a bare background left out by the depth they do not have. */
  private middle(t: THREE.Texture, w: number, most: number): number[] {
    const r = this.renderer, u = this.add.uniforms; u.t.value = t; u.w.value = w; u.most.value = most; this.put(this.add, this.few!, true); const px = new Float32Array(96 * 64 * 4), l: number[] = []; r.readRenderTargetPixels(this.few!, 0, 0, 96, 64, px); for (let i = 0; i < px.length; i += 4) l.push(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]); return l;
  }

  /** The scene as it is seen from the camera, w by h, as light: into what is handed back, which holds until the next picture. */
  develop(scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, o: Develop): { light: THREE.WebGLRenderTarget; gain: number } {
    const d = this.begin(scene, camera, w, h, o); try { while (d.look()); return { light: d.light(), gain: d.gain() }; } finally { d.end(); }
  }
  /** The same, a look at a time, for a page that goes on showing what it has meanwhile (player.ts). Between looks the scene is as it was found; if the camera or anything
   * in the scene has moved since, this one is of no more use. */
  begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, o: Develop): Developing {
    const r = this.renderer, N = Math.max(1, Math.round(o.samples)), M = N * K; this.sized(w, h);
    const was = { target: r.getRenderTarget(), auto: r.autoClear, shadows: r.shadowMap.autoUpdate, clear: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), back: scene.background, over: scene.overrideMaterial, moves: scene.matrixWorldAutoUpdate, own: camera.matrixWorldAutoUpdate, world: null as THREE.Matrix4 | null, P: camera.projectionMatrix.clone() };
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true); was.world = camera.matrixWorld.clone(); const eye = new THREE.Vector3().setFromMatrixPosition(was.world), way = new THREE.Vector3(0, 0, -1).transformDirection(was.world);
    // A lower level of detail is chosen once, for the eye, and is the same for the sun and the sky.
    const lods: THREE.LOD[] = []; scene.traverse(q => { const l = q as THREE.LOD; if (l.isLOD && l.autoUpdate) { l.update(camera); l.autoUpdate = false; lods.push(l); } });

    // ---------- what keeps light out, and what takes it ----------
    const hidden: THREE.Object3D[] = [], swaps: Swap[] = [], shell = new Set<THREE.Object3D>(); o.room?.shell.traverse(q => shell.add(q));
    scene.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh && !(q as THREE.Points).isPoints && !(q as THREE.Line).isLine) return; const k = Array.isArray(m.material) ? m.material[0] : m.material, unlit = (k as THREE.MeshBasicMaterial | undefined)?.isMeshBasicMaterial && !m.receiveShadow && !m.castShadow; if (!m.isMesh || !k || k.transparent || !k.depthWrite || k.side === THREE.BackSide || (k as THREE.ShaderMaterial).isShaderMaterial || q.userData.armatureFlat || unlit) hidden.push(q); else { const s = k as THREE.MeshStandardMaterial; swaps.push({ mesh: m, own: m.material, plain: s.map && s.alphaTest > 0 ? this.cut(s.map, s.alphaTest) : this.solid }); } });
    const masks = hidden.map(q => q.layers.mask), walls = swaps.filter(s => shell.has(s.mesh) || s.mesh.userData.armatureShell).map(s => [s.mesh, s.mesh.layers.mask] as const);
    const bare = (on: boolean): void => { for (const s of swaps) s.mesh.material = on ? s.plain : s.own; hidden.forEach((q, i) => { q.layers.mask = on ? 0 : masks[i]; }); }, unwalled = (on: boolean): void => { for (const [m, k] of walls) m.layers.mask = on ? 0 : k; };

    // ---------- the lights, each as broad as it is ----------
    const lamps: { l: THREE.Light; at: THREE.Vector3; aim: THREE.Object3D | null; size: number | [THREE.Vector3, THREE.Vector3]; blur: number }[] = [];
    scene.traverse(q => { const l = q as THREE.DirectionalLight; if (!(q as THREE.Light).isLight || !l.castShadow || !(l.intensity > 0) || !l.visible) return; const far = (l as unknown as { isDirectionalLight?: boolean; isSunLight?: boolean }), sun = !!(far.isDirectionalLight || far.isSunLight), given = q.userData.armatureSize as number | [THREE.Vector3, THREE.Vector3] | undefined; lamps.push({ l, at: l.position.clone(), aim: l.target ?? null, size: given ?? (sun ? 0.7 : 0.05), blur: l.shadow.radius }); });
    const lights = (i: number): void => lamps.forEach((q, k) => {
      const a = (van(i, 2) + 0.381966 * k) % 1, b = (van(i, 3) + 0.618034 * k) % 1, sun = !!((q.l as THREE.DirectionalLight).isDirectionalLight || (q.l as unknown as { isSunLight?: boolean }).isSunLight);
      if (Array.isArray(q.size)) q.l.position.copy(q.at).addScaledVector(q.size[0], 2 * a - 1).addScaledVector(q.size[1], 2 * b - 1);
      else if (sun) { const from = q.at.clone().sub(q.aim?.position ?? new THREE.Vector3()), far = from.length() || 1, d = from.clone().divideScalar(far), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), s = Math.tan(rad(q.size)) * Math.sqrt(a), t = 2 * Math.PI * b; q.l.position.copy(q.at).addScaledVector(u, far * s * Math.cos(t)).addScaledVector(v, far * s * Math.sin(t)); }
      else { const y = 2 * a - 1, s = Math.sqrt(Math.max(0, 1 - y * y)), t = 2 * Math.PI * b; q.l.position.copy(q.at).add(new THREE.Vector3(s * Math.cos(t), y, s * Math.sin(t)).multiplyScalar(q.size)); }
      q.l.updateMatrixWorld(true);
    });

    // ---------- the sides the sky's light comes from ----------
    // Out of doors most of it comes from above, and what comes from below is what the ground throws back; in a room it comes from every wall.
    const indoors = !!o.room, up = indoors ? 0.5 : 0.76, sides = Array.from({ length: M }, (_, j) => { const high = (j + 0.5) / M < up, n = high ? (j + 0.5) / (M * up) : (j + 0.5 - M * up) / (M * (1 - up)), y = high ? 1 - n * 0.985 : -0.02 - n * 0.98, s = Math.sqrt(Math.max(0, 1 - y * y)), t = j * 2.399963; return { d: new THREE.Vector3(s * Math.cos(t), y, s * Math.sin(t)), w: high ? (indoors ? 1 : 1 / up) : indoors ? 1 : 0.42 / (1 - up) }; });
    // Neighbours in the list are neighbours in the sky: they are dealt out so that each look has sides far apart, and so has each pair of maps.
    const deal = (() => { let step = Math.max(1, Math.round(M * 0.618034)); const g = (a: number, b: number): number => (b ? g(b, a % b) : a); while (g(step, M) !== 1) step++; return (j: number) => sides[(j * step) % M]; })();
    const whole = new Float32Array(SIDE * SIDE * 4); for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { let a = ((x + 0.5) / SIDE) * 2 - 1, b = ((y + 0.5) / SIDE) * 2 - 1; const c = 1 - Math.abs(a) - Math.abs(b); if (c < 0) { const q = a; a = (1 - Math.abs(b)) * (q >= 0 ? 1 : -1); b = (1 - Math.abs(q)) * (b >= 0 ? 1 : -1); } const n = new THREE.Vector3(a, c, b).normalize(); let s = 0; for (const q of sides) s += q.w * Math.max(0, n.dot(q.d)); whole.fill(s / M, 4 * (y * SIDE + x), 4 * (y * SIDE + x) + 4); }
    const share = new THREE.DataTexture(whole, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); share.minFilter = share.magFilter = THREE.NearestFilter; share.needsUpdate = true;
    // Where it is worked out: finely about the subject, and coarsely over what lies before the camera.
    const about = o.about && !o.about.isEmpty() ? o.about : null, mid = about ? about.getCenter(new THREE.Vector3()) : eye.clone().addScaledVector(way, 4), reach = about ? about.getSize(new THREE.Vector3()).length() / 2 : 3, off = mid.distanceTo(eye), tan = Math.max(1 / was.P.elements[0], 1 / was.P.elements[5]);
    const deepest = clamp(Math.max(off * 5, reach * 8), 6, 160), wide = o.room ? { c: o.room.box.getCenter(new THREE.Vector3()), r: o.room.box.getSize(new THREE.Vector3()).length() / 2 + 0.3 } : { c: eye.clone().addScaledVector(way, deepest * 0.52), r: deepest * Math.max(0.56, 0.62 * tan) }, close = { c: mid, r: Math.min(wide.r * 0.6, Math.max(reach * 1.9, 0.05)) }, levels = o.room ? 1 : 2;
    const side = new THREE.OrthographicCamera(), scale = reach * 2, u = this.opening.uniforms, all = [u.m0, u.m1, u.m2, u.m3];
    const skylight = (i: number): void => {
      bare(true); if (indoors) unwalled(true); r.shadowMap.autoUpdate = false; r.autoClear = true;
      for (let k = 0; k < K; k++) {
        const { d, w: much } = deal(i * K + k), z = levels > 1 && k % 2 === 0 ? close : wide, over = indoors ? 0 : clamp(z.r * 2, 6, 120), long = 2 * z.r + over + z.r * 0.4, texel = (2 * z.r) / 1280, spin = 2 * Math.PI * van(i * K + k, 5);
        side.left = side.bottom = -z.r; side.right = side.top = z.r; side.near = 0; side.far = long; side.position.copy(z.c).addScaledVector(d, z.r + over); side.up.set(Math.cos(spin), 0.01, Math.sin(spin)); side.lookAt(z.c); side.updateProjectionMatrix(); side.updateMatrixWorld(true);
        r.setRenderTarget(this.maps[k]); r.render(scene, side); all[k].value = this.maps[k].depthTexture; (u.to.value as THREE.Matrix4[])[k].copy(side.projectionMatrix).multiply(side.matrixWorldInverse); (u.dir.value as THREE.Vector4[])[k].set(d.x, d.y, d.z, much);
        // What a place cannot see past throws some light of its own on it: half as much as the sky from a good way off, none where the two touch. The ground does so by itself.
        (u.how.value as THREE.Vector4[])[k].set(indoors ? 0.4 : d.y < 0 ? 1 : 0.32, indoors ? 1.8 : d.y < 0 ? Math.max(0.05, scale * 0.5) : Math.max(0.1, scale * 2), texel, long);
      }
      if (indoors) unwalled(false);
    };

    // ---------- look after look ----------
    let done = 0;
    const lens = o.lens && o.lens.aperture > 0 && o.lens.focus > 0 ? o.lens : null, shift = new THREE.Matrix4(), P = camera.projectionMatrix.elements, one = { most: 14 / Math.max(1e-4, r.toneMappingExposure) };
    const back = (): void => {
      bare(false); if (indoors) unwalled(false); for (const q of lamps) { q.l.position.copy(q.at); q.l.updateMatrixWorld(true); (q.l as THREE.DirectionalLight).shadow.radius = q.blur; } for (const l of lods) l.autoUpdate = true;
      camera.matrixWorld.copy(was.world!); camera.matrixWorldInverse.copy(was.world!).invert(); camera.projectionMatrix.copy(was.P); camera.projectionMatrixInverse.copy(was.P).invert(); camera.matrixWorldAutoUpdate = was.own; scene.matrixWorldAutoUpdate = was.moves;
      scene.background = was.back; scene.overrideMaterial = was.over; r.autoClear = was.auto; r.shadowMap.autoUpdate = was.shadows; r.setClearColor(was.clear, was.alpha); r.setRenderTarget(was.target); OPEN.map.value = null; TURN.value = 0; MANY.value = 0;
    };
    /** Still while it is looked at: nothing is worked out again that has not moved, and the softness of a shadow comes from the light's size. */
    const held = (): void => { scene.matrixWorldAutoUpdate = false; camera.matrixWorldAutoUpdate = false; for (const l of lods) l.autoUpdate = false; for (const q of lamps) (q.l as THREE.DirectionalLight).shadow.radius = Math.min(q.blur, 1.4); };
    let before: number[]; try { held(); r.autoClear = true; r.setRenderTarget(this.look); r.render(scene, camera); before = this.middle(this.look!.texture, 1, one.most); r.setRenderTarget(this.sum); r.setClearColor(0x000000, 0); r.clear(); } finally { back(); }
    const look = (): boolean => {
      if (done >= N) return false; const i = done++, back0 = scene.background; r.getClearColor(was.clear); was.alpha = r.getClearAlpha(); was.back = back0; was.target = r.getRenderTarget(); was.auto = r.autoClear;
      // What a click has changed in between stays changed.
      for (const s of swaps) s.own = s.mesh.material; hidden.forEach((q, k) => { masks[k] = q.layers.mask; }); for (const q of lamps) q.at.copy(q.l.position);
      try {
        held(); TURN.value = i; MANY.value = N;
        // Where in the pixel, a bell and not a box; and where in the lens.
        const s = Math.sqrt(-2 * Math.log(1 - 0.985 * van(i, 2))) * 0.42, t = 2 * Math.PI * van(i, 3), /* All over the disc of the lens: how far out and which way must not follow from one another, or the disc is a curl and all that is out of focus is hatched. */ q = lens ? (lens.aperture / 2) * Math.sqrt((0.5 + i * 0.7548776662) % 1) : 0, a = 2 * Math.PI * ((0.5 + i * 0.569840291) % 1), ax = q * Math.cos(a), ay = q * Math.sin(a);
        camera.projectionMatrix.copy(was.P); if (lens) { P[8] -= (P[0] * ax) / lens.focus; P[9] -= (P[5] * ay) / lens.focus; } P[8] -= (2 * s * Math.cos(t)) / w; P[9] -= (2 * s * Math.sin(t)) / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        camera.matrixWorld.copy(was.world!).multiply(shift.makeTranslation(ax, ay, 0)); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        lights(i); skylight(i); scene.background = null; r.setRenderTarget(this.depths); r.render(scene, camera); scene.background = was.back; bare(false);
        u.depth.value = this.depths!.depthTexture; u.whole.value = share; (u.inv.value as THREE.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); (u.eye.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld); (u.fine.value as THREE.Vector4).set(close.c.x, close.c.y, close.c.z, close.r); (u.px.value as THREE.Vector2).set(1 / w, 1 / h); u.levels.value = levels; this.put(this.opening, this.open, false);
        OPEN.map.value = this.open!.texture; OPEN.px.value.set(1 / w, 1 / h, 1); lay(r, scene); r.shadowMap.autoUpdate = was.shadows; r.autoClear = true; r.setRenderTarget(this.look); try { r.render(scene, camera); } finally { OPEN.px.value.z = 0; }
        const v = this.add.uniforms; v.t.value = this.look!.texture; v.w.value = 1; v.most.value = one.most; this.put(this.add, this.sum, false);
      } finally { back(); }
      return done < N;
    };
    return {
      look, done: () => done, end: () => { share.dispose(); },
      // What has been seen so far, shared out; for the first few looks mixed with the plain picture, which it takes over from by and by.
      light: (plain, much = 1) => { const v = this.add.uniforms, t0 = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0x000000, 0); v.t.value = this.sum!.texture; v.most.value = 1e12; v.w.value = much / Math.max(1, done); this.put(this.add, this.look, true); if (plain && much < 1) { v.t.value = plain; v.w.value = 1 - much; this.put(this.add, this.look, false); } r.setClearColor(c, a); r.setRenderTarget(t0); return this.look!; },
      // How much longer the shutter stays open, since a place that sees half the sky is darker than it was when the light was measured.
      gain: () => { const t0 = r.getRenderTarget(), after = this.middle(this.sum!.texture, 1 / Math.max(1, done), 1e12); r.setRenderTarget(t0); let s = 0, n = 0; before.forEach((b, i) => { const c = after[i]; if (b > 1e-4 && c > 1e-5) { s += Math.log(b / c); n++; } }); return n > 20 ? clamp(Math.exp((s / n) * 0.5), 0.95, 1.3) : 1; },
    };
  }
  dispose(): void { for (const t of [this.look, this.depths, this.open, this.sum, this.few, ...this.maps]) { t?.depthTexture?.dispose(); t?.dispose(); } this.look = this.depths = this.open = this.sum = this.few = null; this.maps = []; this.size = ''; }
}
