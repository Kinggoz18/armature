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
  kind: 'day' | 'overcast' | 'low' | 'night' | 'storm' | 'space'; seed: number;
  /** What else there is to be seen up there, where the viewer looks (towards -z). */ shows?: Shows;
}
/** Northern lights, the Milky Way, a rainbow, lightning, shooting stars, and the moon as it was asked for. */
export interface Shows { /** The moon before the sun, and the sun's corona about it. */ eclipse?: number; aurora?: number; /** Its colour low down and high up. */ auroraTint?: [string, string]; milky?: number; rainbow?: number; bolts?: number; meteors?: number; /** Clouds of glowing gas among the stars, in a colour. */ nebula?: string; moon?: { /** Beside its size as everybody remembers it. */ size?: number; /** 0 new, 0.5 half, 1 full. */ full?: number; azimuth?: number; elevation?: number; /** The subject stands before it: against the moon, past the moon. */ behind?: boolean };
  /** How the picture looks out, when that is known: degrees to the right of straight ahead (-z), degrees up, and half of what it takes in, across and up. What is to be seen in the sky is put where it is seen. */ view?: { turn: number; up: number; half: [number, number] } }

/** Random numbers in a square, laid so that one look between two of them gives two layers of a solid: the usual way to have noise in three dimensions for the price of two. */
function grain(seed: number): THREE.DataTexture {
  const N = 256, d = new Uint8Array(N * N * 4); let x = (seed * 2654435761 + 12345) >>> 0 || 1; const R = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; R[i] = x >>> 24; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; d[4 * k] = R[k]; d[4 * k + 1] = R[((j - 239 + N * 2) % N) * N + ((i - 37 + N) % N)]; d[4 * k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const fragment = `precision highp float; precision highp sampler2D; varying vec2 vUv;
uniform sampler2D grain; uniform vec3 zenith, horizon, ground, sunColour, toSun, shift, mid; uniform float hasMid; uniform float cover; uniform int kind; uniform float aurora, milky, rainbow, eclipse; uniform vec3 auroraLow, auroraHigh, milkyN, moonTo; uniform vec2 moonHow; uniform int lines; uniform vec4 line[64]; uniform vec3 lineHow[64]; uniform vec2 turned; uniform float drawn; uniform vec3 nebula; uniform float hasNebula;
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
/** The same direction as the viewer has it, who looks along -z. */
vec3 facing(vec3 d){ return vec3(d.x * turned.x + d.z * turned.y, d.y, d.z * turned.x - d.x * turned.y); }
/** And with its height drawn out, so that what hangs high comes down into a picture that takes in little of the sky. */
vec3 lowered(vec3 d){ vec3 v = facing(d); float e = min(1.5, asin(clamp(v.y, -1.0, 1.0)) * drawn); return vec3(normalize(v.xz + 1e-6) * cos(e), sin(e)).xzy; }
/** Curtains of light: thin winding sheets that stand upright, sharp at the foot, drawn out in rays and gone high up. */
vec3 curtains(vec3 d){ vec3 sum = vec3(0.0); const int N = 40; for (int i = 0; i < N; i++) { float h = (float(i) + 0.5) / float(N), t = (1.0 + 1.35 * h) / (d.y + 0.09); vec2 p = d.xz * t, w = p * 0.30 + shift.xy; float bend = solid(vec3(w * 0.8, 2.0)), f = heaped(vec3(w + vec2(1.5, 0.7) * bend, 5.0), 3), sheet = exp(-pow((f - 0.5) * 15.0, 2.0)), rays = 0.45 + 0.75 * solid(vec3(p * 4.6 + shift.yz, 8.0)), up = exp(-h * 2.5) * smoothstep(0.0, 0.06, h);
    sum += mix(auroraLow, auroraHigh, smoothstep(0.22, 0.95, h)) * sheet * rays * up; } return sum * smoothstep(0.015, 0.14, d.y) * (0.55 + 0.9 * solid(vec3(d.xz * 1.3 + shift.zx, 3.0))); }
/** The colours of a rainbow over its breadth, violet inside (0), red outside (1). */
vec3 bow(float x){ return clamp(vec3(smoothstep(0.42, 0.86, x) + 0.45 * smoothstep(0.24, 0.0, x), smoothstep(0.14, 0.46, x) * smoothstep(0.96, 0.62, x), smoothstep(0.52, 0.22, x)), 0.0, 1.0) * smoothstep(0.0, 0.16, x) * smoothstep(1.0, 0.86, x); }
/** Lightning and shooting stars: lines across the sky, by how far they are to the right of straight ahead and how high. */
vec3 struck(vec3 c, vec3 d0){ if (lines < 1 || d0.y < 0.0) return c; vec3 d = facing(d0); vec2 q = vec2(atan(d.x, -d.z), asin(d.y)); float core = 0.0, glow = 0.0; for (int i = 0; i < 64; i++) { if (i >= lines) break; vec4 s = line[i]; vec3 how = lineHow[i]; vec2 pa = q - s.xy, ba = s.zw - s.xy; float h = clamp(dot(pa, ba) / max(1e-9, dot(ba, ba)), 0.0, 1.0), r = length(pa - ba * h), b = how.y * mix(1.0, h * h, how.z); core = max(core, b * exp(-pow(r / how.x, 2.0))); glow = max(glow, b * exp(-r / (how.x * 11.0))); }
  return c + vec3(1.0, 0.98, 1.0) * 1.5 * core + vec3(0.52, 0.56, 1.0) * 0.55 * glow; }
/** Stars: few bright ones and many faint, none smaller than the picture can show, thicker in a band across the sky. */
vec3 stars(vec3 d, float band, float above){ vec3 col = vec3(0.0);
    for (int l = 0; l < 2; l++) { float many = l == 0 ? 92.0 : 190.0; vec3 q = d * many, c = floor(q), o = vec3(hash(c), hash(c + 7.1), hash(c + 13.7)); float r = length(fract(q) - 0.28 - 0.44 * o) / many, lit = step(l == 0 ? 0.985 - 0.02 * milky * band : 0.965 - (0.05 + 0.3 * milky) * band, hash(c + 21.3)), big = hash(c + 3.3); big = big * big * big; vec3 hue = mix(vec3(1.0, 0.86, 0.7), vec3(0.78, 0.88, 1.0), hash(c + 5.9));
      col += hue * lit * exp(-pow(r / (0.00085 + 0.0007 * big), 2.0)) * (l == 0 ? 0.35 + 1.1 * big : 0.12 + 0.35 * big) * above; }
  return col; }
/** The heart of the band: an uneven river of stars too small to be told apart, warm in the middle, with lanes of dust along it. */
vec3 river(vec3 d){ float across = dot(d, milkyN), inner = exp(-pow(across * 7.5, 2.0)), wide = exp(-pow(across * 3.4, 2.0)), lumps = heaped(d * 6.0 + shift, 6), dust = smoothstep(0.44, 0.62, heaped(d * 9.0 + shift.zxy + 3.0 * across, 6)) * exp(-pow((across + 0.02) * 9.0, 2.0)); return mix(vec3(0.42, 0.52, 0.78), vec3(1.0, 0.82, 0.62), inner * lumps) * (0.16 * wide * lumps * lumps + 0.34 * inner * lumps * lumps) * (1.0 - 0.85 * dust); }
void main(){
  float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  if (kind == 5) {
    // Out in space: no air and no ground, black all round, the stars as they are, and the sun a small thing too bright to look at.
    float s0 = max(dot(d, toSun), 0.0), off = acos(clamp(dot(d, toSun), -1.0, 1.0)), band = exp(-pow(dot(d, milkyN) * 4.2, 2.0)); vec3 c = stars(d, band, 1.0) + max(0.35, milky) * river(d) * 0.8;
    if (hasNebula > 0.5) { float n1 = heaped(d * 1.9 + shift, 6), n2 = heaped(d * 3.7 + shift.zxy + 1.9 * n1, 6), fog = smoothstep(0.42, 0.78, n1 * 0.6 + n2 * 0.5), lane = smoothstep(0.5, 0.66, heaped(d * 5.0 + shift.yzx + 2.0 * n2, 5)); c += mix(nebula, nebula.zxy * 0.8 + 0.12, smoothstep(0.35, 0.68, n2)) * fog * (0.5 - 0.36 * lane); }
    c += vec3(1.0, 0.98, 0.94) * (2.6 * smoothstep(0.0062, 0.0048, off) + 0.42 * exp(-off * 95.0) + 0.05 * exp(-off * 14.0)); gl_FragColor = vec4(struck(c, d), 1.0); return; }
  if (d.y < -0.004) { gl_FragColor = vec4(mix(horizon, ground, smoothstep(0.25, 1.0, -e / 1.570796)), 1.0); return; }
  float s = max(dot(d, toSun), 0.0), low = float(kind == 2), dark = float(kind == 3), grey = float(kind == 1 || kind == 4); vec3 col = air(d.y);
  // The glow about the sun: wide and faint, narrow and strong, and the disc itself.
  col += sunColour * (1.0 - eclipse) * (1.0 - grey) * (0.10 * pow(s, 6.0) + 0.22 * pow(s, 40.0) * (1.0 + low) + 0.9 * pow(s, 700.0)) * (1.0 - 0.6 * dark);
  col = mix(col, vec3(1.0, 0.98, 0.93) * 1.6, (1.0 - eclipse) * (1.0 - grey) * (1.0 - dark) * smoothstep(0.99992, 0.99996, s));
  if (dark > 0.5) {
    // Stars: few bright ones and many faint, none smaller than the picture can show; a band of them across the sky.
    float band = exp(-pow(dot(d, milky > 0.0 ? milkyN : normalize(vec3(0.42, 0.55, -0.72))) * (milky > 0.0 ? 4.2 : 3.1), 2.0));
    col += stars(d, band, smoothstep(0.03, 0.25, d.y));
    col += vec3(0.5, 0.58, 0.75) * 0.045 * band * heaped(d * 7.0 + shift, 5) * smoothstep(0.05, 0.4, d.y);
    if (milky > 0.0) col += milky * river(d) * smoothstep(0.01, 0.25, d.y);
    // The moon: a little larger than it is, as everybody remembers it, with its seas, and the air lit about it.
    float R = 0.0125 * moonHow.x, m = acos(clamp(dot(d, moonTo), -1.0, 1.0)); if (m < R * 1.06) { vec3 u = normalize(cross(moonTo, vec3(0.0, 1.0, 0.0))), v = cross(u, moonTo); vec2 q = vec2(dot(d, u), dot(d, v)) / R; float seas = smoothstep(0.42, 0.62, heaped(vec3(q * 1.7 + 4.0, 2.0), 4)), limb = sqrt(max(0.0, 1.0 - dot(q, q))); col = mix(col, vec3(1.0, 0.975, 0.92) * (0.72 + 0.42 * limb) * (1.0 - 0.32 * seas) * mix(0.05, 1.0, smoothstep(-0.05, 0.05, q.x * 0.94 + q.y * 0.34 - (1.0 - 2.0 * moonHow.y) * sqrt(max(0.0, 1.0 - pow(q.x * -0.34 + q.y * 0.94, 2.0))))), smoothstep(R * 1.02, R * 0.985, m)); }
    col += vec3(0.62, 0.72, 0.95) * (0.16 * exp(-m * 16.0) + 0.05 * exp(-m * 4.5)) * (0.25 + 0.75 * moonHow.y);
  }
  if (aurora > 0.0) col += aurora * curtains(lowered(d)) * (0.30 + 0.05 * dark);
  // The moon before the sun: a black disc, the corona streaming out from behind it, a red rim, and one bead of light where its edge has a valley.
  if (eclipse > 0.0) { float R = 0.0125 * moonHow.x, m = acos(clamp(dot(d, moonTo), -1.0, 1.0)); if (m < R * 14.0) { vec3 u = normalize(cross(moonTo, vec3(0.0, 1.0, 0.0))), v = cross(u, moonTo); vec2 q = vec2(dot(d, u), dot(d, v)) / R, w = q / max(length(q), 1e-4); float l = length(q), o = max(0.0, l - 1.0), ray = 0.62 * heaped(vec3(w * 2.3, 3.0 + 0.12 * o), 4) + 0.38 * heaped(vec3(w * 7.5 + 5.0, 1.0 + 0.2 * o), 4), far1 = mix(0.35, 2.7, smoothstep(0.38, 0.66, ray)) * (0.75 + 0.6 * abs(w.x));
    col += eclipse * (vec3(0.92, 0.95, 1.0) * (1.35 * exp(-o * 8.0) + 0.8 * exp(-o * 2.0 / far1) + 0.05 * exp(-o * 0.5)) + vec3(1.0, 0.24, 0.2) * 0.8 * exp(-o * 55.0)) * smoothstep(0.985, 1.02, l) * smoothstep(14.0, 5.0, l); col = mix(col, vec3(0.004, 0.005, 0.009), eclipse * smoothstep(1.015, 0.985, l)); vec2 b = q - vec2(0.72, 0.69); col += eclipse * vec3(1.0, 0.98, 0.94) * (4.0 * exp(-dot(b, b) * 160.0) + 0.6 * exp(-dot(b, b) * 14.0) * smoothstep(0.985, 1.01, l)); } }
  // A rainbow stands round the point that lies opposite the sun: a bright bow, a faint one outside it the other way about, and the sky lighter within.
  if (rainbow > 0.0) { float off = acos(clamp(dot(d, -toSun), -1.0, 1.0)) * 57.29578, near = smoothstep(0.0, 0.05, d.y); vec3 b = bow((off - 40.2) / 2.5) + 0.32 * bow((53.8 - off) / 3.2); col = mix(col, col * 0.86 + 0.62 * b, rainbow * near * max(max(b.r, b.g), b.b) * 0.8); col += rainbow * near * vec3(0.055) * smoothstep(41.0, 30.0, off); }
  vec3 top = kind == 2 ? mix(vec3(1.0), sunColour, 0.7) * 1.08 : kind == 3 ? vec3(0.075, 0.095, 0.145) : vec3(1.06, 1.04, 1.01), under = mix(mix(zenith, horizon, 0.5), vec3(0.50, 0.55, 0.62) * (kind == 3 ? 0.12 : 0.85), 0.55);
  if (kind == 1) { // Covered all over: a deck of cloud from below, grey where it is thick, pale where it is thin or turns to the light, one pale band low down.
    vec2 sunward = normalize(toSun.xz + 1e-5), p = d.xz / (d.y + 0.24) * 2.6; float h = rolls(p), lit = clamp((h - rolls(p + sunward * 0.2)) * 4.6 + 0.5, 0.0, 1.0), thick = smoothstep(0.40, 0.60, h);
    col = mix(horizon, mix(horizon * 1.12, mix(zenith, horizon, 0.35) * 0.78, thick) * (0.9 + 0.26 * lit), 0.95 * smoothstep(0.01, 0.16, d.y)); gl_FragColor = vec4(struck(col, d), 1.0); return; }
  if (kind == 4) { // Before a storm: a low deck of heavy cloud in rolls, the sides of them that look to where the light still comes in paler than the rest; rain hangs from it far off, and low down the sky is open.
    vec2 flat2 = normalize(d.xz + 1e-5), sunward = normalize(toSun.xz + 1e-5), p = d.xz / (d.y + 0.26); float side = 0.5 + 0.5 * dot(flat2, sunward), h = rolls(p), lit = clamp((h - rolls(p + sunward * 0.14)) * 4.6 + 0.40, 0.0, 1.0), thick = smoothstep(0.36, 0.60, h), low1 = smoothstep(0.62, 0.05, d.y);
    vec3 c = mix(mix(zenith, horizon, 0.46), zenith * 0.9, thick); c = mix(c * 0.74, c * 1.16 + horizon * 0.07, lit); c += (sunColour * 0.09 + horizon * 0.05) * lit * side * side * low1;
    float gap = smoothstep(0.015, 0.15, d.y + 0.24 * (h - 0.47) * smoothstep(0.0, 0.08, d.y)), veil = smoothstep(0.45, 0.64, heaped(vec3(flat2 * 2.6 + vec2(0.9, 0.3) * d.y * 1.6 + shift.xz, 6.0), 4)) * smoothstep(0.22, 0.02, d.y); vec3 open = horizon * (0.84 + 0.34 * side * side) + sunColour * 0.10 * pow(side, 6.0);
    col = mix(open, c, gap); col = mix(col, mix(horizon, zenith, 0.66), 0.6 * veil); gl_FragColor = vec4(struck(col, d), 1.0); return; }
  // While the sun is hidden the clouds are dark, and none of them is before it.
  float open1 = 1.0; if (eclipse > 0.0) { top *= mix(1.0, 0.2, eclipse); under *= mix(1.0, 0.3, eclipse); open1 = 1.0 - eclipse * smoothstep(0.0125 * moonHow.x * 9.0, 0.0125 * moonHow.x * 2.6, acos(clamp(dot(d, moonTo), -1.0, 1.0))); }
  // High ice, drawn out by the wind.
  { vec2 p = d.xz / (d.y + 0.12); float n = heaped(vec3(p * vec2(0.34, 1.35) + shift.zx, 9.0), 6), v = smoothstep(0.52, 0.86, n + 0.10 * cover) * smoothstep(0.03, 0.3, d.y) * (0.20 + 0.35 * cover) * open1; col = mix(col, mix(top, col, 0.25), v); }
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
    col = mix(col, got + through * col, far * open1);
  }
  gl_FragColor = vec4(struck(col, d), 1.0);
}`;

/** Lines for the sky: bolts that run down in jags and branch, and shooting stars that draw a tail behind them. */
function linesOf(s: Shows, seed: number): { at: THREE.Vector4[]; how: THREE.Vector3[] } {
  const at: THREE.Vector4[] = [], how: THREE.Vector3[] = []; let x = (seed * 7919 + 13) >>> 0 || 1; const rnd = (): number => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296, put = (a: number, e: number, b: number, f: number, w: number, k: number, tail: number): void => { if (at.length < 64) { at.push(new THREE.Vector4(a, e, b, f)); how.push(new THREE.Vector3(w, k, tail)); } };
  // Within the picture, where it is known: from above its upper edge down to the land, to one side of what it is of.
  const R = THREE.MathUtils.degToRad, V = s.view, wx = V ? R(V.half[0]) : 0.45, top = V ? Math.max(0.06, R(V.up + V.half[1])) : 0.5, fine = Math.min(1, top / 0.42);
  const bolts = Math.min(3, Math.round(s.bolts ?? 0)), steps = bolts > 1 ? 13 : 20; for (let b = 0; b < bolts; b++) {
    let a = wx * (bolts > 1 ? (b - (bolts - 1) / 2) * 1.05 + (rnd() - 0.5) * 0.3 : (rnd() < 0.5 ? -1 : 1) * (0.36 + 0.24 * rnd())), e = top * (1.04 + 0.1 * rnd()); const lean = (rnd() - 0.5) * 0.02 * fine, fall = e / steps; for (let i = 0; i < steps; i++) { const a2 = a + lean + (rnd() - 0.5) * 0.055 * fine, e2 = i === steps - 1 ? 0 : e - fall * (0.7 + 0.6 * rnd()); put(a, e, a2, Math.max(0, e2), 0.0021 * fine, 1, 0);
      if (i > 2 && i < steps - 4 && rnd() < 0.3) { let p = a2, q = Math.max(0, e2); const side = rnd() < 0.5 ? -1 : 1, n = 3 + Math.floor(3 * rnd()); for (let k = 0; k < n; k++) { const p2 = p + side * (0.012 + 0.03 * rnd()) * fine, q2 = Math.max(0.01, q - (0.014 + 0.022 * rnd()) * fine); put(p, q, p2, q2, 0.0013 * fine, 0.5 * (1 - k / (n + 1)), 0); p = p2; q = q2; } }
      a = a2; e = Math.max(0, e2); if (e <= 0) break; } }
  for (let i = 0; i < Math.min(9, Math.round(s.meteors ?? 0)); i++) { const a = (rnd() * 1.7 - 0.95) * wx, e = top * (0.55 + 0.4 * rnd()), l = (0.26 + 0.3 * rnd()) * Math.min(top, wx), w = -0.55 - 0.35 * rnd(); put(a, e, a + l * Math.cos(w), Math.max(0.03, e + l * Math.sin(w)), 0.0016 * fine, 0.65 + 0.35 * rnd(), 1); }
  return { at, how };
}
/** Straight ahead of the viewer: by degrees to the right of there and up. */
const ahead = (right: number, up: number): THREE.Vector3 => { const a = THREE.MathUtils.degToRad(180 - right), e = THREE.MathUtils.degToRad(up); return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };

const made = new Map<string, THREE.Texture>();
/** The picture of a sky, `wide` points round. The same sky is not drawn twice in a run. */
export function drawSky(renderer: THREE.WebGLRenderer, o: SkyLook, wide = 4096): THREE.Texture {
  const key = JSON.stringify([o.zenith, o.horizon, o.ground, o.mid ?? '', o.sun, o.to.toArray().map(v => +v.toFixed(4)), o.clouds, o.kind, o.seed, wide, o.shows ?? null]), had = made.get(key); if (had) return had;
  const target = new THREE.WebGLRenderTarget(wide, wide / 2, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace }), noise = grain(o.seed), r = (k: number) => { const s = Math.sin(o.seed * 91.17 + k * 47.3) * 9241.7; return (s - Math.floor(s)) * 60; }, sun = new THREE.Color(o.sun), most = Math.max(sun.r, sun.g, sun.b); sun.multiplyScalar(1 / most);
  const S = o.shows ?? {}, L = linesOf(S, o.seed), four = (l: THREE.Vector4[]) => Array.from({ length: 64 }, (_, i) => l[i] ?? new THREE.Vector4(9, 9, 9, 9.01)), three = (l: THREE.Vector3[]) => Array.from({ length: 64 }, (_, i) => l[i] ?? new THREE.Vector3(0.001, 0, 0)), linear = (c: string) => new THREE.Color(c), M = S.moon ?? {}, V = S.view, turn = V?.turn ?? 0, moonSize = S.eclipse ? (V ? Math.max(3.2, (0.17 * V.half[1]) / 0.72) : 3.2) : M.behind && V ? Math.max(M.size ?? 1, (0.52 * V.half[1]) / 0.72) : M.size ?? 1, across = moonSize * 0.72;
  // The moon is where it was said to be, if that is in the picture; else to one side and high in it, or behind what stands before it.
  const lost = (r: number, u: number): boolean => !!V && (Math.abs(r) > V.half[0] - 0.5 * across || u > V.up + V.half[1] - 0.6 * across || u < V.up - V.half[1]), said: [number, number] | null = M.azimuth !== undefined || M.elevation !== undefined ? [180 - (M.azimuth ?? 180) - turn, M.elevation ?? 20] : null, spot: [number, number] = said && !lost(((said[0] + 540) % 360) - 180, said[1]) && !M.behind ? said : V ? (M.behind ? [0, V.up + 0.22 * V.half[1]] : [(S.eclipse ? 0.1 : 0.46) * V.half[0], Math.max(1.2 * across, V.up + Math.min(0.62 * V.half[1], V.half[1] - 0.8 * across))]) : [14, 24], moon = S.moon || S.eclipse ? ahead(spot[0] + turn, spot[1]) : o.to.clone().normalize();
  const over = ahead(turn, V ? V.up + 0.42 * V.half[1] : 34), side = ahead(turn + 90, 0), tilt = THREE.MathUtils.degToRad(38), river = side.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(new THREE.Vector3().crossVectors(side, over).normalize(), Math.sin(tilt)).normalize();
  const material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: fragment, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { grain: { value: noise }, zenith: { value: new THREE.Color(o.zenith) }, horizon: { value: new THREE.Color(o.horizon) }, ground: { value: new THREE.Color(o.ground) }, mid: { value: new THREE.Color(o.mid ?? o.horizon) }, hasMid: { value: o.mid ? 1 : 0 }, sunColour: { value: sun }, toSun: { value: o.to.clone().normalize() }, shift: { value: new THREE.Vector3(r(1), r(2), r(3)) }, cover: { value: Math.max(0, Math.min(1, o.clouds)) }, kind: { value: { day: 0, overcast: 1, low: 2, night: 3, storm: 4, space: 5 }[o.kind] }, aurora: { value: S.aurora ?? 0 }, milky: { value: S.milky ?? 0 }, rainbow: { value: S.rainbow ?? 0 }, eclipse: { value: S.eclipse ?? 0 }, auroraLow: { value: linear(S.auroraTint?.[0] ?? '#5dffa0') }, auroraHigh: { value: linear(S.auroraTint?.[1] ?? '#a35cff') }, milkyN: { value: river }, moonTo: { value: moon }, moonHow: { value: new THREE.Vector2(moonSize, M.full ?? 1) }, turned: { value: new THREE.Vector2(Math.cos(THREE.MathUtils.degToRad(turn)), Math.sin(THREE.MathUtils.degToRad(turn))) }, drawn: { value: V ? Math.max(1, Math.min(3.4, 40 / Math.max(6, V.up + V.half[1]))) : 1 }, nebula: { value: linear(S.nebula ?? '#5a3a9a') }, hasNebula: { value: S.nebula ? 1 : 0 }, lines: { value: L.at.length }, line: { value: four(L.at) }, lineHow: { value: three(L.how) } } });
  const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; scene.add(quad);
  // In bands: one long draw of a heavy shader is stopped by some drivers as a hung one.
  const was = renderer.getRenderTarget(), auto = renderer.autoClear, tone = renderer.toneMapping, BANDS = 8; renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(target);
  try { target.scissorTest = true; for (let b = 0; b < BANDS; b++) { target.scissor.set(0, Math.floor((b * wide) / 2 / BANDS), wide, Math.ceil(wide / 2 / BANDS) + 1); renderer.setRenderTarget(target); renderer.render(scene, camera); } } finally { target.scissorTest = false; renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.toneMapping = tone; }
  material.dispose(); noise.dispose(); quad.geometry.dispose(); target.texture.mapping = THREE.EquirectangularReflectionMapping; target.texture.name = 'sky'; made.set(key, target.texture); return target.texture;
}
