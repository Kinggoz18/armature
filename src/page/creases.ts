// The soft darkening where things meet: under eaves, in folds, round the feet of what stands. Lights and one
// shadow leave these as bright as an open wall, and things then look pasted together. It is read off the depth of the finished
// picture and multiplied over it, in the harness's pictures and in an exported page by the same code, so both show the same.
import * as THREE from 'three';
import { WIND, blown } from './wind.ts';

const vertex = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** How open each point is, from the depths round it: 20 places in a spiral, near ones and far ones, so that a seam and an eave both count. Scale-free: it looks as far as a share of the picture's height, whatever the picture is of. */
const measure = `precision highp float; varying vec2 vUv; uniform sampler2D depth; uniform vec2 px; uniform mat4 inv; uniform float reach, near, far, haze; 
float raw(vec2 u){ return texture2D(depth, u).r; }
vec3 at(vec2 u){ vec4 p = inv * vec4(vec3(u, raw(u)) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main(){
  float d = raw(vUv); if (d >= 0.999999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = at(vUv), l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float turn = mod(gl_FragCoord.x, 4.0) * 0.392699 + mod(gl_FragCoord.y, 4.0) * 1.570796, size = reach * -p.z, sum = 0.0, part = 0.0;
  for (int i = 0; i < 20; i++) {
    float f = (float(i) + 0.5) / 20.0, a = float(i) * 2.399963 + turn, w = 1.0 - 0.6 * f; vec2 u = vUv + vec2(cos(a), sin(a)) * f * f * vec2(px.x / px.y, 1.0) * RADIUS;
    if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) continue;
    vec3 v = at(u) - p; float m = length(v), up = dot(v, n) / max(m, 1e-6); part += w;
    sum += w * max(0.0, up - 0.12) * smoothstep(1.6, 0.5, m / size);
  }
  float open = 1.0 - clamp(1.9 * sum / max(part, 1e-3), 0.0, 1.0); gl_FragColor = vec4(vec3(mix(open, 1.0, clamp(-p.z / haze, 0.0, 1.0))), 1.0);
}`;
/** The spiral's pattern taken out over its own 4 by 4 cell, not across an edge. Each look is at the middle of a pixel: half way between two, either may be read, and stripes of the pattern stay. */
const smooth = `precision highp float; varying vec2 vUv; uniform sampler2D shade, depth; uniform vec2 px; uniform float strength, near, far;
float line(vec2 u){ float z = texture2D(depth, u).r * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
void main(){ float z = line(vUv), s = 0.0, w = 0.0; for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 u = vUv + vec2(float(i), float(j)) * px; float k = exp(-abs(line(u) - z) / (0.02 * z)) + 1e-4; s += k * texture2D(shade, u).r; w += k; }
  gl_FragColor = vec4(vec3(1.0 - strength * (1.0 - s / w)), 1.0); }`;

export class Creases {
  private readonly renderer: THREE.WebGLRenderer; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly quad: THREE.Mesh;
  private readonly flat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  /** The same for what is cut out of a card by its picture (leaves, grass): the card itself is not there. */
  private readonly cuts = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();
  private cut(map: THREE.Texture, at: number): THREE.MeshBasicMaterial { let m = this.cuts.get(map); if (!m) { m = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, map, alphaTest: at }); this.cuts.set(map, m); } m.alphaTest = at; return m; }
  private readonly first = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: measure.replace('RADIUS', '0.055'), depthTest: false, depthWrite: false, uniforms: { depth: { value: null }, px: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, reach: { value: 0 }, near: { value: 0 }, far: { value: 0 }, haze: { value: 1e9 } } });
  private readonly second = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: smooth, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { shade: { value: null }, depth: { value: null }, px: { value: new THREE.Vector2() }, strength: { value: 0.75 }, near: { value: 0 }, far: { value: 0 } } });
  private depths: THREE.WebGLRenderTarget | null = null; private shade: THREE.WebGLRenderTarget | null = null;
  constructor(renderer: THREE.WebGLRenderer) { this.renderer = renderer; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.first); this.quad.frustumCulled = false; this.scene.add(this.quad); }
  /** Multiply the darkening over what is in `into` (null: the canvas), w by h pixels. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, into: THREE.WebGLRenderTarget | null, w: number, h: number, strength: number): void {
    if (!camera.isPerspectiveCamera) return; const r = this.renderer;
    if (!this.depths || this.depths.width !== w || this.depths.height !== h) { this.dispose(); this.depths = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shade = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    // The depth of what is solid. Glass, water and what is seen from inside (a sky) take no part, nor does what lies flat on a skin and
    // is meant to be one with it: every hair of a short coat had a dark line round it.
    const hidden: THREE.Object3D[] = [], own: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []; scene.traverse(o => { const m = o as THREE.Mesh; if (!o.visible || (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine)) return; const mat = Array.isArray(m.material) ? m.material[0] : m.material; if (!m.isMesh || !mat || mat.transparent || !mat.depthWrite || mat.side === THREE.BackSide || (mat as THREE.ShaderMaterial).isShaderMaterial || o.userData.armatureHorizon || o.userData.armatureFlat) hidden.push(o); else { own.push([m, m.material]); const s = mat as THREE.MeshStandardMaterial, k = s.map && s.alphaTest > 0 ? this.cut(s.map, s.alphaTest) : this.flat; if (WIND.way.value.z > 0) blown(k); m.material = k; } });
    const layers = hidden.map(o => o.layers.mask), was = { target: r.getRenderTarget(), override: scene.overrideMaterial, back: scene.background, auto: r.shadowMap.autoUpdate, clear: r.autoClear }; hidden.forEach(o => { o.layers.mask = 0; });
    try {
      scene.overrideMaterial = null; scene.background = null; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setRenderTarget(this.depths); r.render(scene, camera);
    } finally { hidden.forEach((o, i) => { o.layers.mask = layers[i]; }); for (const [m, mat] of own) m.material = mat; scene.overrideMaterial = was.override; scene.background = was.back; r.shadowMap.autoUpdate = was.auto; }
    const fog = scene.fog as (THREE.Fog & THREE.FogExp2) | null, haze = !fog ? 1e9 : fog.isFogExp2 ? 1.2 / fog.density : fog.far, a = this.first.uniforms, b = this.second.uniforms, px = new THREE.Vector2(1 / w, 1 / h), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    a.depth.value = b.depth.value = this.depths!.depthTexture; a.px.value.copy(px); b.px.value.copy(px); a.inv.value.copy(camera.projectionMatrixInverse); a.reach.value = 0.055 * 2 * tan; a.near.value = b.near.value = camera.near; a.far.value = b.far.value = camera.far; a.haze.value = haze; b.shade.value = this.shade!.texture; b.strength.value = strength;
    this.quad.material = this.first; r.setRenderTarget(this.shade); r.render(this.scene, this.camera);
    this.quad.material = this.second; r.autoClear = false; r.setRenderTarget(into); r.render(this.scene, this.camera);
    r.autoClear = was.clear; r.setRenderTarget(was.target);
  }
  dispose(): void { this.depths?.depthTexture?.dispose(); this.depths?.dispose(); this.shade?.dispose(); this.depths = this.shade = null; }
}
