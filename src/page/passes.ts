// Render passes and readback. Every pass renders into a render target and is read back
// with readRenderTargetPixels; nothing is screenshotted. r187 applies tone mapping and the
// output colour space only when rendering to the screen, so the beauty pass goes HDR
// target -> OutputPass -> 8-bit target.
import * as THREE from 'three';
import { gradePixels, ungrade, type Grade } from './grade.ts';
import { Creases } from './creases.ts';
import { Output } from './output.ts';
import { Darkroom, type Develop } from './darkroom.ts';

export interface Frame { width: number; height: number; rgba: Uint8Array } // rows top-down

export class Passes {
  readonly renderer: THREE.WebGLRenderer;
  private output = new Output();
  private targets = new Map<string, THREE.WebGLRenderTarget>();
  private idMaterials = new Map<string, THREE.ShaderMaterial>();
  private clay = new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.85, metalness: 0 });
  private wireClay = new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  private wireLines = new THREE.MeshBasicMaterial({ color: 0x101820, wireframe: true });
  private depthMaterial = new THREE.ShaderMaterial({
    vertexShader: 'varying float vViewZ; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewZ = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vViewZ; void main(){ gl_FragColor = vec4(vViewZ, 0.0, 0.0, 1.0); }',
    blending: THREE.NoBlending,
  });

  /** Set once a scene is ready (assist.ts): every picture of it is graded. Null leaves pictures as the film curve gives them. */
  grade: Grade | null = null;
  /** How strong the darkening where things meet is (creases.ts); 0 leaves it out. */
  creases = 0; private darken: Creases | null = null;
  constructor(renderer: THREE.WebGLRenderer) { this.renderer = renderer; }

  private target(key: string, w: number, h: number, opts: THREE.RenderTargetOptions): THREE.WebGLRenderTarget {
    const k = `${key}:${w}x${h}`;
    let t = this.targets.get(k);
    if (!t) { t = new THREE.WebGLRenderTarget(w, h, opts); this.targets.set(k, t); }
    return t;
  }

  /** Final image: tone mapped, in the output colour space, 4x MSAA. */
  /** Look v2 installs its composer here: given the scene, a camera and a
   * target, it draws the finished linear image into the target. Null means a plain render. */
  pipeline: ((scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget) => void) | null = null;

  /** The one place the scene is drawn for a picture: the exposure solver, the light
   * measures, the sheets and the critic's views all come through here, so they see the same image. */
  renderBeauty(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w): THREE.WebGLRenderTarget {
    const hdr = this.target('hdr', w, h, { type: THREE.HalfFloatType, samples: 4 });
    if (this.pipeline) this.pipeline(scene, camera, hdr);
    else { this.renderer.setRenderTarget(hdr); this.renderer.render(scene, camera); }
    return hdr;
  }

  private room: Darkroom | null = null;
  /** The picture that is handed over: many looks at the scene through a lens, by lights that have a size and a sky that things keep out (darkroom.ts). A look of our own `beauty` is one of them; the measures go by that one. */
  develop(scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, how: Develop): Frame {
    if (how.samples < 2 || this.pipeline || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera || !this.renderer.extensions.has('EXT_color_buffer_float') || !this.renderer.extensions.has('EXT_float_blend')) return this.beauty(scene, camera, w, h);
    return this.beauty(scene, camera, w, h, how);
  }

  beauty(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w, how?: Develop): Frame {
    // A plain background is shown in the colour it was given, as a browser shows an exported scene: put through the
    // exposure and the film curve with the rest, a yellow asked for came out olive.
    const plain = (scene.background as THREE.Color | null)?.isColor ? (scene.background as THREE.Color) : null, clear = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha();
    if (plain) { scene.background = null; scene.userData.armaturePlain = plain; this.renderer.setClearColor(0x000000, 0); }
    let hdr: THREE.WebGLRenderTarget, gain = 1; try { if (how) { const made = (this.room ??= new Darkroom(this.renderer)).develop(scene, camera as THREE.PerspectiveCamera, w, h, how); hdr = made.light; gain = made.gain; } else hdr = this.renderBeauty(scene, camera, w, h); } finally { if (plain) { scene.background = plain; delete scene.userData.armaturePlain; this.renderer.setClearColor(clear, alpha); } }
    const ldr = this.target('ldr', w, h, { type: THREE.UnsignedByteType });
    // The plain colour goes in before the grade, as the colour that comes out of it as asked for: the order an exported page has (player.ts).
    this.output.under(plain ? (this.grade ? ungrade(plain.getHex(THREE.SRGBColorSpace), this.grade) : plain.getHex(THREE.SRGBColorSpace)) : null, this.renderer, !!scene.background, scene.userData.armatureSweep ? w / h : 0); const shutter = this.renderer.toneMappingExposure; this.renderer.toneMappingExposure = shutter * gain; try { this.output.render(this.renderer, ldr, hdr, 0, false); } finally { this.renderer.toneMappingExposure = shutter; }
    // Where the sky's light was held off by what stands in its way, only the finest seams are left to be darkened.
    if (this.creases && !scene.overrideMaterial) (this.darken ??= new Creases(this.renderer)).draw(scene, camera as THREE.PerspectiveCamera, ldr, w, h, this.creases * (how ? 0.35 : 1));
    this.renderer.setRenderTarget(null);
    const rgba = flipRows(readU8(this.renderer, ldr), w, h);
    if (this.grade) gradePixels(rgba, this.grade);
    return { width: w, height: h, rgba };
  }

  /** Object-ID pass: each mesh's id written exactly into an 8-bit, non-multisampled target.
   * Depth-related material settings are copied from the real material. */
  ids(scene: THREE.Scene, camera: THREE.Camera, idOf: Map<THREE.Object3D, number>, w: number, h = w, order?: 'forward' | 'reverse'): Uint32Array {
    const t = this.target('id', w, h, { type: THREE.UnsignedByteType, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const meshes = [...idOf.keys()];
    const saved = meshes.map(m => [m, (m as THREE.Mesh).material, m.renderOrder] as const);
    meshes.forEach((m, i) => {
      const mesh = m as THREE.Mesh;
      mesh.material = this.idMaterial(idOf.get(m)!, mesh.material);
      if (order) mesh.renderOrder = order === 'forward' ? i : meshes.length - i;
    });
    const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
    const clear = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha();
    try {
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setRenderTarget(t); this.renderer.clear(); this.renderer.render(scene, camera); this.renderer.setRenderTarget(null);
    } finally {
      for (const [m, mat, ro] of saved) { (m as THREE.Mesh).material = mat; m.renderOrder = ro; }
      scene.background = bg; scene.fog = fog; this.renderer.setClearColor(clear, alpha);
    }
    const px = flipRows(readU8(this.renderer, t), w, h), out = new Uint32Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = (px[4 * i] << 16) | (px[4 * i + 1] << 8) | px[4 * i + 2];
    return out;
  }

  // Ids are 24-bit. An InstancedMesh owns a block of ids starting at its base id; each
  // instance writes base + gl_InstanceID. Skinning and morph targets are applied, so the
  // pass sees the posed mesh.
  private idMaterial(baseId: number, src: THREE.Material | THREE.Material[]): THREE.ShaderMaterial {
    const m = Array.isArray(src) ? src[0] : src;
    const own = m as THREE.MeshStandardMaterial, cut = own.map && own.alphaTest > 0 ? own.map : null;
    const key = `${baseId}:${cut ? `${cut.id}/${own.alphaTest}` : ''}:${m.side}:${m.polygonOffset}:${m.polygonOffsetFactor}:${m.polygonOffsetUnits}:${m.depthTest}:${m.depthWrite}`;
    let mat = this.idMaterials.get(key);
    if (!mat) {
      mat = new THREE.ShaderMaterial({
        uniforms: { baseId: { value: baseId }, ...(cut ? { cut: { value: cut }, cutAt: { value: own.alphaTest } } : {}) }, defines: cut ? { CUT: '' } : {},
        vertexShader: '#include <common>\n#include <skinning_pars_vertex>\n#include <morphtarget_pars_vertex>\nvarying float vInst; varying vec2 vCut;\nvoid main(){ vCut = uv;\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <morphtarget_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\n#ifdef USE_INSTANCING\n vInst = float(gl_InstanceID);\n#else\n vInst = 0.0;\n#endif\n}',
        fragmentShader: 'uniform float baseId; varying float vInst; varying vec2 vCut;\n#ifdef CUT\nuniform sampler2D cut; uniform float cutAt;\n#endif\nvoid main(){\n#ifdef CUT\n if (texture2D(cut, vCut).a < cutAt) discard;\n#endif\n float id = baseId + floor(vInst + 0.5); gl_FragColor = vec4(floor(id / 65536.0), mod(floor(id / 256.0), 256.0), mod(id, 256.0), 255.0) / 255.0; }',
        blending: THREE.NoBlending, side: m.side,
        polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
        depthTest: m.depthTest, depthWrite: m.depthWrite,
      });
      this.idMaterials.set(key, mat);
    }
    return mat;
  }

  /** View-space depth in metres (0 where nothing was drawn). */
  depth(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w): Float32Array {
    const t = this.target('depth', w, h, { type: THREE.FloatType, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const prev = scene.overrideMaterial, bg = scene.background;
    scene.overrideMaterial = this.depthMaterial; scene.background = null;
    try { this.renderer.setClearColor(0x000000, 0); this.renderer.setRenderTarget(t); this.renderer.clear(); this.renderer.render(scene, camera); this.renderer.setRenderTarget(null); }
    finally { scene.overrideMaterial = prev; scene.background = bg; }
    const f = readFloat(this.renderer, t), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = f[4 * ((h - 1 - y) * w + x)];
    return out;
  }

  /** Linear radiance before tone mapping (half float, rows top-down), for light ratios. */
  linear(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w): Float32Array {
    const t = this.target('linear', w, h, { type: THREE.HalfFloatType, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.renderer.setRenderTarget(t); this.renderer.render(scene, camera); this.renderer.setRenderTarget(null);
    const f = readHalf(this.renderer, t), out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) out.set(f.subarray(4 * (h - 1 - y) * w, 4 * (h - y) * w), 4 * y * w);
    return out;
  }

  /** Wireframe over clay: every triangle edge drawn on the shaded form, to judge topology.
   * The clay is pushed back a little so the lines do not fight it. */
  wireFrame(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w): Frame {
    const hdr = this.target('hdr', w, h, { type: THREE.HalfFloatType, samples: 4 });
    const ldr = this.target('ldr', w, h, { type: THREE.UnsignedByteType });
    const prev = scene.overrideMaterial, bg = scene.background, auto = this.renderer.autoClear;
    try {
      // Clay and lines are a plain render, never the look pipeline: this sheet is about triangles, not the look.
      scene.overrideMaterial = this.wireClay;
      this.renderer.setRenderTarget(hdr); this.renderer.render(scene, camera);
      // The lines go over the clay already drawn: nothing is cleared, and no background is drawn again.
      scene.overrideMaterial = this.wireLines; scene.background = null; this.renderer.autoClear = false;
      this.renderer.render(scene, camera);
    } finally { scene.overrideMaterial = prev; scene.background = bg; this.renderer.autoClear = auto; }
    this.output.under(null, this.renderer); this.output.render(this.renderer, ldr, hdr, 0, false);
    this.renderer.setRenderTarget(null);
    return { width: w, height: h, rgba: flipRows(readU8(this.renderer, ldr), w, h) };
  }

  /** Clay: every surface in one neutral material, same lights and camera. */
  clayFrame(scene: THREE.Scene, camera: THREE.Camera, w: number, h = w): Frame {
    const prev = scene.overrideMaterial, grade = this.grade; scene.overrideMaterial = this.clay; this.grade = null;
    try { return this.beauty(scene, camera, w, h); } finally { scene.overrideMaterial = prev; this.grade = grade; }
  }
}

export function readU8(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): Uint8Array {
  const buf = new Uint8Array(rt.width * rt.height * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf);
  return buf;
}
export function readFloat(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): Float32Array {
  if (rt.texture.type === THREE.HalfFloatType) return readHalf(renderer, rt);
  const buf = new Float32Array(rt.width * rt.height * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, buf);
  return buf;
}
/** Half-float targets must be read into a Uint16Array; WebGL rejects a Float32Array. */
export function readHalf(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget): Float32Array {
  const raw = new Uint16Array(rt.width * rt.height * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, raw);
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = THREE.DataUtils.fromHalfFloat(raw[i]);
  return out;
}
export function flipRows(buf: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(buf.length), row = w * 4;
  for (let y = 0; y < h; y++) out.set(buf.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
  return out;
}
