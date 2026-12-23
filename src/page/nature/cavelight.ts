// The light in a cave. No lamp is put where there is none: what lights it is the sky seen through its openings, the sun where that falls in, what walls and
// floor throw back of both, and whatever lamps and fires stand in it. All of that is measured at a grid of places (as in a room: places/roomlight.ts), so that it is
// bright under the hole in the roof and dim in the far corner because it is so, and not because somebody painted it.
import * as THREE from 'three';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';
import '../openness.ts';
import { clamp, type V2, type V3 } from './tools.ts';
import type { Cave, Shaft } from './cave.ts';
import type { Outdoor } from '../outdoor.ts';
import { NIGHT } from '../output.ts';

export interface CaveScene { cave: Cave; /** A place of the viewer's in the world, and the other way. */ at(a: number, b: number): V2; seen(x: number, z: number): V2; focus: V3; outdoor: Outdoor; sun: THREE.Light; /** What throws back nothing anybody would miss: left out while the light is measured. */ small(): THREE.Object3D[] }

/** How much of what is outside a place could see, for all that stands between: the openings as large as they look from there. */
function seen(c: Cave, p: V3): number {
  let sum = 0;
  for (const s of c.shafts) { const n = s.slit ? 5 : 1; for (let i = 0; i < n; i++) { const z = s.slit * ((i + 0.5) / n - 0.5), q: V3 = [s.from[0], s.from[1], s.from[2] + z]; const d2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; sum += (Math.PI * s.r * s.r + (s.slit * 2 * s.r) / n) / d2; } }
  for (const b of [...(c.opens.includes('end') ? [c.deep] : []), ...(c.opens.includes('front') ? [-c.back] : [])]) { const [hw, hh] = c.bore(b); sum += (1.5 * hw * hh) / Math.max(4, (b - p[2]) ** 2); } return sum;
}
export class CaveLight {
  private readonly scene: THREE.Scene; private readonly renderer: THREE.WebGLRenderer; private inner: LightProbeGridWebGL | null = null; private outer: LightProbeGridWebGL | null = null; private env: THREE.Texture | null = null; private readonly beams = new THREE.Group(); /** What was held back: how bright the sky and the sun were, and how bright they were left. */ private held: { sky: V2; sun: V2 } | null = null; private had = '';
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) { this.scene = scene; this.renderer = renderer; this.beams.name = 'look-cave-beams'; this.beams.userData.armatureOutdoor = true; }
  /** Whether nothing at all gives light in there. */
  dark(c: Cave): boolean { if (c.opens.length) return false; let lamp = false; this.scene.traverse(o => { const l = o as THREE.PointLight & THREE.SpotLight, m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if ((l.isPointLight || l.isSpotLight) && l.intensity > 0) lamp = true; if (m && !Array.isArray(m) && m.emissiveIntensity > 0 && m.emissive?.getHex()) lamp = true; }); return !lamp; }
  set(o: CaveScene): void {
    const { cave: c } = o, { scene, renderer } = this, soft = scene.getObjectByName('look-sky') as THREE.HemisphereLight | undefined; if (soft) soft.intensity = 0;
    const { a0, a1, top } = c.extent(), H = top + 0.8, corner = [[a0, -c.back - 1.5], [a1, -c.back - 1.5], [a0, c.deep + 1.5], [a1, c.deep + 1.5]].map(([a, b]) => o.at(a, b)), x0 = Math.min(...corner.map(p => p[0])), x1 = Math.max(...corner.map(p => p[0])), z0 = Math.min(...corner.map(p => p[1])), z1 = Math.max(...corner.map(p => p[1]));
    const h = this.held; if (h && Math.abs(o.sun.intensity - h.sun[1]) < 1e-6) o.sun.intensity = h.sun[0]; if (h && Math.abs(scene.backgroundIntensity - h.sky[1]) < 1e-6) scene.backgroundIntensity = h.sky[0]; const back = (): void => { if (!this.held) return; o.sun.intensity = this.held.sun[1]; scene.backgroundIntensity = this.held.sky[1]; };
    let now = `${o.outdoor.time}|${o.outdoor.azimuth}|${o.outdoor.elevation}|${o.outdoor.clouds}|${o.sun.intensity.toFixed(3)}|${c.back.toFixed(2)}|${o.focus.map(v => v.toFixed(2)).join()}`; scene.traverse(q => { const m = q as THREE.Mesh, l = q as THREE.PointLight; if (l.isLight && !(l as unknown as { isLightProbeGrid?: boolean }).isLightProbeGrid) now += `|${l.name}${l.intensity.toFixed(2)}`; else if (m.isMesh && m.visible) now += `|${m.id}:${m.matrixWorld.elements[12].toFixed(1)},${m.matrixWorld.elements[14].toFixed(1)}`; });
    if (now === this.had && this.inner) { back(); this.apply(); return; } this.had = now; for (const g of [this.inner, this.outer]) if (g) { scene.remove(g); g.dispose(); } this.env?.dispose(); this.env = null;
    // As many places as can be looked from in a second or two, closer together in what is small.
    const size: V3 = [x1 - x0, H, z1 - z0], most = 150, s = clamp(Math.cbrt((size[0] * size[1] * size[2]) / most), 1.1, 9), n = size.map((v, i) => clamp(Math.round(v / (i === 1 ? s * 0.9 : s)), i === 1 ? 2 : 3, 12)) as V3, inner = new LightProbeGridWebGL(size[0], size[1], size[2], n[0], n[1], n[2]); inner.position.set((x0 + x1) / 2, H / 2 - 0.8, (z0 + z1) / 2); inner.name = 'look-cave-light'; inner.priority = 2; inner.userData.armatureOutdoor = true; scene.add(inner); this.inner = inner;
    // A place that lies in the rock would see out over the country through it: it is felt for at the nearest one in the open.
    let more = 1;
    const sky = scene.backgroundIntensity, /* An eye that has been in there a while sees by a tenth of the light: the less of the sky is seen from a place, the more what comes from there counts. */ eyes = (p: V3): number => clamp((1.05 / Math.max(0.004, seen(c, p))) ** 0.72, 1, 14) * more, plain = inner.getProbePosition.bind(inner), deep = c.stone === 'basalt' ? 0.75 : 0.4; inner.getProbePosition = (ix: number, iy: number, iz: number, t: THREE.Vector3): THREE.Vector3 => { plain(ix, iy, iz, t); const [a, b] = o.seen(t.x, t.z), b1 = clamp(b, -c.back + 1.2, c.deep - (c.opens.includes('end') ? -0.5 : 1.2)), low = (x: number, z: number): number => c.floor(x, z) + 0.45, m = c.mid(b1), hh = c.bore(b1)[1]; for (let i = 0; i <= 12; i++) { const k = i / 12, x = a + (m - a) * k, z = b + (b1 - b) * k, y = Math.max(low(x, z), t.y + (Math.min(t.y, 0.5 * hh) - t.y) * k); if (i < 12 && c.air(x, y, z, true) > -deep) continue; const [X, Z] = o.at(x, z); scene.backgroundIntensity = sky * eyes([x, y, z]); return t.set(X, y, Z); } return t; }; (inner as unknown as { _ensureTextures(): void })._ensureTextures();
    // The open country beyond its far end has the sky over it, as anywhere: one place, high up, tells what that sends down.
    if (c.opens.includes('end')) { const m = o.at(0, c.deep + 1500), g = new LightProbeGridWebGL(6000, 400, 6000, 1, 1, 1); g.position.set(m[0], 150, m[1]); g.name = 'look-cave-out'; g.userData.armatureOutdoor = true; scene.add(g); this.outer = g; (g as unknown as { _ensureTextures(): void })._ensureTextures(); }
    const hid = o.small().filter(m => m.visible), sun = o.sun.intensity, envWas = scene.environmentIntensity, gain = c.opens.length ? eyes([o.focus[0], Math.max(0.9, o.focus[1]), o.focus[2]]) : 1; hid.forEach(m => { m.visible = false; }); this.beams.visible = false; scene.environmentIntensity = 0;
    const lamps: [THREE.Light, number][] = []; if (!c.opens.length) { NIGHT.value = 0; /* By a fire nothing is blue. */ scene.traverse(q => { const l = q as THREE.PointLight & THREE.SpotLight, u = l.userData; if (!l.isPointLight && !l.isSpotLight) return; if (l.intensity !== u.armatureCave) { l.intensity *= 2.2; if (typeof u.placeNow === 'number') u.placeNow *= 2.2; u.armatureCave = l.intensity; } l.distance = l.distance ? Math.max(l.distance, 1.2 * c.wide + 6) : 0; lamps.push([l, l.intensity]); }); }
    // What shines in there, wet rock and water, shines with what is in there: a look all round from where one looks.
    const N = 64, cube = new THREE.WebGLCubeRenderTarget(N, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), probe = new THREE.CubeCamera(0.08, 400, cube), p = o.at(o.focus[0], o.focus[2]), pm = new THREE.PMREMGenerator(renderer), px = new Uint16Array(4 * N * N); probe.position.set(p[0], Math.min(1.6 + o.focus[1], 0.55 * c.high), p[1]); let mean = 0.08;
    const plain0 = (): void => { scene.backgroundIntensity = sky; o.sun.intensity = sun; for (const [l, k] of lamps) l.intensity = k; };
    try {
      if (this.outer) { inner.visible = false; scene.backgroundIntensity = 0.75 * sky; this.outer.bake(renderer, scene, { cubemapSize: 16, near: 0.5, far: 6000, bounces: 0 }); scene.backgroundIntensity = sky; inner.visible = true; }
      // Where it is still night in there after the first time, it is measured once more, for an eye that has waited longer.
      for (let k = 0; k < 2; k++) {
        o.sun.intensity = sun * Math.sqrt(gain * more); for (const [l, q] of lamps) l.intensity = 2.6 * q; inner.bake(renderer, scene, { cubemapSize: 12, near: 0.05, far: 400, bounces: 1 }); this.even(inner); plain0(); probe.update(renderer, scene); const all: number[] = []; for (let f = 0; f < 6; f++) { renderer.readRenderTargetPixels(cube, 0, 0, N, N, px, f); for (let i = 0; i < px.length; i += 28) all.push(0.21 * THREE.DataUtils.fromHalfFloat(px[i]) + 0.72 * THREE.DataUtils.fromHalfFloat(px[i + 1]) + 0.07 * THREE.DataUtils.fromHalfFloat(px[i + 2])); } all.sort((a, b) => a - b); mean = Math.max(1e-3, all[all.length >> 1]); if (!c.opens.length || mean > 0.055) break; more = clamp(0.08 / mean, 1.4, 9); }
      this.env = pm.fromCubemap(cube.texture).texture;
    } finally { plain0(); hid.forEach(m => { m.visible = true; }); scene.environmentIntensity = envWas; pm.dispose(); cube.dispose(); }
    // The spot the sun makes is the brightest thing in there, and is still to have a form; the country outside is held back, as a photographer holds back a window.
    const only = c.opens.length > 0 && c.opens.every(q => q === 'above'); o.sun.intensity = only ? Math.min(sun, 95 * mean) : c.opens.length ? 0.6 * sun : sun; if (this.outer) scene.backgroundIntensity = 0.75 * sky; this.held = { sky: [sky, scene.backgroundIntensity], sun: [sun, o.sun.intensity] };
    this.beams.clear(); for (const q of c.shafts) { const b = beam(o, q, mean); if (b) this.beams.add(b); } if (this.beams.children.length && !this.beams.parent) scene.add(this.beams); this.apply();
  }
  /** What the probes saw is kept as nine numbers each, and those swing below nothing on the side away from a strong light: all that faced away from the hole was black. The swing is taken out, and the light is added that was thrown to and fro so often that it comes from everywhere. */
  private even(g: LightProbeGridWebGL): void {
    const { renderer } = this, rt = (g as unknown as { _renderTarget: THREE.WebGL3DRenderTarget })._renderTarget, { x: nx, y: ny, z: nz } = g.resolution, D = 7 * (nz + 2), n = 4 * nx * ny, d = new Float32Array(n * D), was = renderer.getRenderTarget(); for (let k = 0; k < D; k++) { renderer.setRenderTarget(rt, k); renderer.readRenderTargetPixels(rt, 0, 0, nx, ny, d.subarray(k * n, (k + 1) * n)); } renderer.setRenderTarget(was);
    // The first of the nine is what comes from all sides together: what the middle half of all places has of it, for their share in what is everywhere.
    const all: V3[] = []; for (let k = 1; k <= nz; k++) for (let i = 0; i < n; i += 4) all.push([d[k * n + i], d[k * n + i + 1], d[k * n + i + 2]]); all.sort((a, b) => a[1] - b[1]); const some = all.slice(all.length >> 2, Math.max((all.length >> 2) + 1, (3 * all.length) >> 2)), mid = [0, 1, 2].map(c => some.reduce((q, v) => q + v[c], 0) / some.length);
    for (let k = 0; k < D; k++) { const part = Math.floor(k / (nz + 2)); for (let i = 0; i < n; i++) { const c = 4 * part + (i & 3), q = k * n + i; d[q] = c < 3 ? 1.1 * d[q] + 0.32 * mid[c] : c < 12 ? 0.8 * d[q] : 0.5 * d[q]; } }
    const t = new THREE.Data3DTexture(d, nx, ny, D); t.format = THREE.RGBAFormat; t.type = THREE.FloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.eased?.dispose(); this.eased = t; g.texture = t;
  }
  private eased: THREE.Data3DTexture | null = null;
  private apply(): void { this.beams.visible = true; if (this.env) { this.scene.environment = this.env; this.scene.environmentIntensity = 0.55; } }
  get shafts(): THREE.Mesh[] { return this.beams.children as THREE.Mesh[]; }
}
/** The sun coming in through a hole, seen in the dust or the mist that hangs in the air: as bright as there is air to shine through, in slow swathes, and over where it meets the floor. */
function beam(o: CaveScene, s: Shaft, /** How bright it is in there, on the whole. */ mean: number): THREE.Mesh | null {
  const dir = o.sun.position.clone().normalize(), sun = o.sun as THREE.DirectionalLight; if (sun.intensity <= 0.02 || dir.y < 0.3 || o.outdoor.time === 'overcast' || s.kind !== 'above' || s.slit > 0) return null; const F = o.at(s.from[0], s.from[2]), T = o.at(s.to[0], s.to[2]), from = new THREE.Vector3(F[0], s.from[1], F[1]), axis = new THREE.Vector3(T[0], s.to[1], T[1]).sub(from), L = axis.length(), R = s.r * 0.95;
  const down = from.y / dir.y, long = down + L, mid = from.clone().addScaledVector(dir, (L - down) / 2), g = new THREE.CylinderGeometry(1, 1, 1, 28, 1), wide = s.slit ? s.slit / 2 + R : R; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tint: { value: new THREE.Color(sun.color) }, much: { value: 1.35 * mean * (0.5 + 1.3 * o.outdoor.haze) }, size: { value: new THREE.Vector3(R, long, wide) } },
    vertexShader: 'varying vec3 vAt, vEye, vWorld; void main() { vAt = position; vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec3 vAt, vEye, vWorld; uniform vec3 tint, size; uniform float much;
float h3( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n3( vec3 x ) { vec3 i = floor( x ), f = x - i; f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
void main() { vec3 d = vAt - vEye; float a = dot( d.xz, d.xz ), b = dot( vEye.xz, d.xz ), c = dot( vEye.xz, vEye.xz ) - 1.0, q = b * b - a * c; if ( q <= 0.0 ) discard; q = sqrt( q ); float t0 = max( 0.0, ( - b - q ) / a ), t1 = ( - b + q ) / a; if ( abs( d.y ) > 1e-5 ) { float u = ( -0.5 - vEye.y ) / d.y, v = ( 0.5 - vEye.y ) / d.y; t0 = max( t0, min( u, v ) ); t1 = min( t1, max( u, v ) ); } if ( t1 <= t0 ) discard;
  float sum = 0.0, way = length( d * size ) * ( t1 - t0 ); for ( float i = 0.0; i < 9.0; i ++ ) { vec3 p = vEye + d * mix( t0, t1, ( i + 0.5 ) / 9.0 ), w = p * size; float r = length( p.xz ); sum += smoothstep( 1.0, 0.3, r ) * ( 0.45 + 1.1 * n3( w * vec3( 1.1, 0.35, 1.1 ) + 3.0 ) * n3( w * vec3( 3.1, 1.1, 3.1 ) ) * 2.0 ) * smoothstep( -0.5, -0.42, p.y ); }
  gl_FragColor = vec4( tint * much * ( sum / 9.0 ) * min( way / ( 2.0 * size.x ), 1.4 ), 1.0 ); }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'look-cave-beam'; mesh.position.copy(mid); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); mesh.scale.set(R, long, wide); mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.userData.armatureOutdoor = true; mesh.userData.armatureLight = true; return mesh;
}
