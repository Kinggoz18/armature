// The sky that is seen: air that deepens towards the zenith, a sun or a moon with its glow, stars, high streaks, and clouds with a flat foot
// and a bright top. Clouds were smudges on a canvas, and every scene out of doors had cotton wool behind it. Here they are what they are: a
// layer of air with water in it. Each point of the picture looks through that layer in small steps, and at every step looks back towards the
// sun to see how much light is left. It is drawn once, on the graphics card, into the picture the scene keeps as its background.
import * as THREE from 'three';

export interface SkyLook {
  /** Colours as they are seen: overhead, at the edge of the sky, the ground under it. */
  zenith: string; horizon: string; ground: string; sun: number;
  /** Half way up, where a low sun leaves the sky pale and neither blue nor gold: mixed straight from one to the other it came out purple. */ mid?: string;
  /** Towards the sun. */ to: THREE.Vector3;
  /** 0 a clear sky, 1 all covered. */ clouds: number;
  kind: 'day' | 'overcast' | 'low' | 'night' | 'storm'; seed: number;
}

/** Random numbers in a square, laid so that one look between two of them gives two layers of a solid: the usual way to have noise in three dimensions for the price of two. */
function grain(seed: number): THREE.DataTexture {
  const N = 256, d = new Uint8Array(N * N * 4); let x = (seed * 2654435761 + 12345) >>> 0 || 1; const R = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; R[i] = x >>> 24; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; d[4 * k] = R[k]; d[4 * k + 1] = R[((j - 239 + N * 2) % N) * N + ((i - 37 + N) % N)]; d[4 * k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const fragment = `precision highp float; precision highp sampler2D; varying vec2 vUv;
uniform sampler2D grain; uniform vec3 zenith, horizon, ground, sunColour, toSun, shift, mid; uniform float hasMid; uniform float cover; uniform int kind;
const float FOOT = 1.0, TOP = 1.95;
float solid(vec3 x){ vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 g = textureLod(grain, (p.xy + vec2(37.0, 239.0) * p.z + f.xy + 0.5) / 256.0, 0.0).yx; return mix(g.x, g.y, f.z); }
const mat3 TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float heaped(vec3 p, int n){ float s = 0.0, a = 0.5, w = 0.0; for (int i = 0; i < 6; i++) { if (i >= n) break; s += a * solid(p); w += a; p = TURN * p * 2.03 + 1.7; a *= 0.5; } return s / w; }
/** How much water is in the air at a place. */
float water(vec3 p, int n){
  float h = (p.y - FOOT) / (TOP - FOOT); if (h < 0.0 || h > 1.0) return 0.0;
  float herd = solid(vec3(p.xz * 0.23 + shift.xy, 3.0)), body = heaped(p * vec3(0.92, 1.15, 0.92) + shift, n);
  float limit = mix(0.70, 0.36, cover) - 0.2 * (herd - 0.5) + 0.2 * h * h + 0.05 * h;
  return smoothstep(limit, limit + 0.09, body) * smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.82, h);
}
vec3 air(float up){ float t = 1.0 - clamp(asin(clamp(up, 0.0, 1.0)) / 1.570796, 0.0, 1.0); vec3 a = mix(zenith, horizon, 0.35), b = mix(zenith, horizon, 0.62); a = mix(a, mix(zenith, mid, 0.42), hasMid); b = mix(b, mix(mid, horizon, 0.18), hasMid); return t < 0.62 ? mix(zenith, a, t / 0.62) : t < 0.84 ? mix(a, b, (t - 0.62) / 0.22) : mix(b, horizon, smoothstep(0.84, 0.985, t)); }
/** The underside of a deck of cloud: broad masses, and rolls folded into them. */
float rolls(vec2 p){ float big = heaped(vec3(p * 0.42 + shift.xy, 1.0), 4), fold = heaped(vec3(p * 0.95 + vec2(1.6, 2.2) * big + shift.yz, 4.0), 6); return 0.52 * fold + 0.48 * big; }
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  if (d.y < -0.004) { gl_FragColor = vec4(mix(horizon, ground, smoothstep(0.25, 1.0, -e / 1.570796)), 1.0); return; }
  float s = max(dot(d, toSun), 0.0), low = float(kind == 2), dark = float(kind == 3), grey = float(kind == 1 || kind == 4); vec3 col = air(d.y);
  // The glow about the sun: wide and faint, narrow and strong, and the disc itself.
  col += sunColour * (1.0 - grey) * (0.10 * pow(s, 6.0) + 0.22 * pow(s, 40.0) * (1.0 + low) + 0.9 * pow(s, 700.0)) * (1.0 - 0.6 * dark);
  col = mix(col, vec3(1.0, 0.98, 0.93) * 1.6, (1.0 - grey) * (1.0 - dark) * smoothstep(0.99992, 0.99996, s));
  if (dark > 0.5) {
    // Stars: few bright ones and many faint, none smaller than the picture can show; a band of them across the sky.
    float band = exp(-pow(dot(d, normalize(vec3(0.42, 0.55, -0.72))) * 3.1, 2.0));
    for (int l = 0; l < 2; l++) { float many = l == 0 ? 92.0 : 190.0; vec3 q = d * many, c = floor(q), o = vec3(hash(c), hash(c + 7.1), hash(c + 13.7)); float r = length(fract(q) - 0.28 - 0.44 * o) / many, lit = step(l == 0 ? 0.985 : 0.965 - 0.05 * band, hash(c + 21.3)), big = hash(c + 3.3); big = big * big * big; vec3 hue = mix(vec3(1.0, 0.86, 0.7), vec3(0.78, 0.88, 1.0), hash(c + 5.9));
      col += hue * lit * exp(-pow(r / (0.00085 + 0.0007 * big), 2.0)) * (l == 0 ? 0.35 + 1.1 * big : 0.12 + 0.35 * big) * smoothstep(0.03, 0.25, d.y); }
    col += vec3(0.5, 0.58, 0.75) * 0.045 * band * heaped(d * 7.0 + shift, 5) * smoothstep(0.05, 0.4, d.y);
    // The moon: a little larger than it is, as everybody remembers it, with its seas, and the air lit about it.
    float R = 0.0125, m = acos(clamp(dot(d, toSun), -1.0, 1.0)); if (m < R * 1.06) { vec3 u = normalize(cross(toSun, vec3(0.0, 1.0, 0.0))), v = cross(u, toSun); vec2 q = vec2(dot(d, u), dot(d, v)) / R; float seas = smoothstep(0.42, 0.62, heaped(vec3(q * 1.7 + 4.0, 2.0), 4)), limb = sqrt(max(0.0, 1.0 - dot(q, q))); col = mix(col, vec3(1.0, 0.975, 0.92) * (0.72 + 0.42 * limb) * (1.0 - 0.32 * seas), smoothstep(R * 1.02, R * 0.985, m)); }
    col += vec3(0.62, 0.72, 0.95) * (0.16 * exp(-m * 16.0) + 0.05 * exp(-m * 4.5));
  }
  vec3 top = kind == 2 ? mix(vec3(1.0), sunColour, 0.7) * 1.08 : kind == 3 ? vec3(0.075, 0.095, 0.145) : vec3(1.06, 1.04, 1.01), under = mix(mix(zenith, horizon, 0.5), vec3(0.50, 0.55, 0.62) * (kind == 3 ? 0.12 : 0.85), 0.55);
  if (kind == 1) { // Covered all over: a deck of cloud from below, grey where it is thick, pale where it is thin or turns to the light, one pale band low down.
    vec2 sunward = normalize(toSun.xz + 1e-5), p = d.xz / (d.y + 0.24) * 2.6; float h = rolls(p), lit = clamp((h - rolls(p + sunward * 0.2)) * 4.6 + 0.5, 0.0, 1.0), thick = smoothstep(0.40, 0.60, h);
    col = mix(horizon, mix(horizon * 1.12, mix(zenith, horizon, 0.35) * 0.78, thick) * (0.9 + 0.26 * lit), 0.95 * smoothstep(0.01, 0.16, d.y)); gl_FragColor = vec4(col, 1.0); return; }
  if (kind == 4) { // Before a storm: a low deck of heavy cloud in rolls, the sides of them that look to where the light still comes in paler than the rest; rain hangs from it far off, and low down the sky is open.
    vec2 flat2 = normalize(d.xz + 1e-5), sunward = normalize(toSun.xz + 1e-5), p = d.xz / (d.y + 0.26); float side = 0.5 + 0.5 * dot(flat2, sunward), h = rolls(p), lit = clamp((h - rolls(p + sunward * 0.14)) * 4.6 + 0.40, 0.0, 1.0), thick = smoothstep(0.36, 0.60, h), low1 = smoothstep(0.62, 0.05, d.y);
    vec3 c = mix(mix(zenith, horizon, 0.46), zenith * 0.9, thick); c = mix(c * 0.74, c * 1.16 + horizon * 0.07, lit); c += (sunColour * 0.09 + horizon * 0.05) * lit * side * side * low1;
    float gap = smoothstep(0.015, 0.15, d.y + 0.24 * (h - 0.47) * smoothstep(0.0, 0.08, d.y)), veil = smoothstep(0.45, 0.64, heaped(vec3(flat2 * 2.6 + vec2(0.9, 0.3) * d.y * 1.6 + shift.xz, 6.0), 4)) * smoothstep(0.22, 0.02, d.y); vec3 open = horizon * (0.84 + 0.34 * side * side) + sunColour * 0.10 * pow(side, 6.0);
    col = mix(open, c, gap); col = mix(col, mix(horizon, zenith, 0.66), 0.6 * veil); gl_FragColor = vec4(col, 1.0); return; }
  // High ice, drawn out by the wind.
  { vec2 p = d.xz / (d.y + 0.12); float n = heaped(vec3(p * vec2(0.34, 1.35) + shift.zx, 9.0), 6), v = smoothstep(0.52, 0.86, n + 0.10 * cover) * smoothstep(0.03, 0.3, d.y) * (0.20 + 0.35 * cover); col = mix(col, mix(top, col, 0.25), v); }
  if (cover > 0.01) {
    float rise = d.y + 0.045, from = FOOT / rise, to = TOP / rise, far = smoothstep(0.012, 0.10, d.y), through = 1.0; vec3 got = vec3(0.0);
    // Far off the layer is seen along its length: the steps grow, and what is there is small.
    const int N = 44; float step1 = (to - from) / float(N), t = from + step1 * hash(vec3(vUv * 913.0, 1.0)); float edge = pow(s, 9.0);
    for (int i = 0; i < N; i++) {
      vec3 p = vec3(d.x * t, rise * t, d.z * t); float w = water(p, 6);
      if (w > 0.004) {
        float shade = 0.0, l = 0.055; vec3 q = p; for (int k = 0; k < 5; k++) { q += toSun * l; shade += water(q, 3) * l; l *= 1.55; }
        float h = clamp((p.y - FOOT) / (TOP - FOOT), 0.0, 1.0), light = exp(-shade * 6.5) * (0.72 + 0.28 * (1.0 - exp(-w * 5.0))), thick = 1.0 - exp(-w * min(step1, 0.16) * 21.0);
        vec3 c = mix(under * (0.72 + 0.42 * h), top, light) + sunColour * edge * 0.32 * light * (1.0 - dark);
        c = mix(horizon, c, exp(-t * 0.052)); got += through * thick * c; through *= 1.0 - thick; if (through < 0.015) break;
      }
      t += step1;
    }
    col = mix(col, got + through * col, far);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const made = new Map<string, THREE.Texture>();
/** The picture of a sky, `wide` points round. The same sky is not drawn twice in a run. */
export function drawSky(renderer: THREE.WebGLRenderer, o: SkyLook, wide = 4096): THREE.Texture {
  const key = JSON.stringify([o.zenith, o.horizon, o.ground, o.mid ?? '', o.sun, o.to.toArray().map(v => +v.toFixed(4)), o.clouds, o.kind, o.seed, wide]), had = made.get(key); if (had) return had;
  const target = new THREE.WebGLRenderTarget(wide, wide / 2, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace }), noise = grain(o.seed), r = (k: number) => { const s = Math.sin(o.seed * 91.17 + k * 47.3) * 9241.7; return (s - Math.floor(s)) * 60; }, sun = new THREE.Color(o.sun), most = Math.max(sun.r, sun.g, sun.b); sun.multiplyScalar(1 / most);
  const material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fragment, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { grain: { value: noise }, zenith: { value: new THREE.Color(o.zenith) }, horizon: { value: new THREE.Color(o.horizon) }, ground: { value: new THREE.Color(o.ground) }, mid: { value: new THREE.Color(o.mid ?? o.horizon) }, hasMid: { value: o.mid ? 1 : 0 }, sunColour: { value: sun }, toSun: { value: o.to.clone().normalize() }, shift: { value: new THREE.Vector3(r(1), r(2), r(3)) }, cover: { value: Math.max(0, Math.min(1, o.clouds)) }, kind: { value: { day: 0, overcast: 1, low: 2, night: 3, storm: 4 }[o.kind] } } });
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scene.add(quad);
  // In bands: one long draw of a heavy shader is stopped by some drivers as a hung one.
  const was = renderer.getRenderTarget(), auto = renderer.autoClear, tone = renderer.toneMapping, BANDS = 8; renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(target);
  try { target.scissorTest = true; for (let b = 0; b < BANDS; b++) { target.scissor.set(0, Math.floor((b * wide) / 2 / BANDS), wide, Math.ceil(wide / 2 / BANDS) + 1); renderer.setRenderTarget(target); renderer.render(scene, camera); } } finally { target.scissorTest = false; renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.toneMapping = tone; }
  material.dispose(); noise.dispose(); quad.geometry.dispose(); target.texture.mapping = THREE.EquirectangularReflectionMapping; target.texture.name = 'sky'; made.set(key, target.texture); return target.texture;
}
