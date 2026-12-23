// Wind for what grows by the ten thousand: it is bent where it is drawn, by a function of the moment alone that comes round once in twelve seconds. Every point
// says how high over its root it is, how tall all of it is, how far it gives and how much it flutters; whoever draws it (the picture, its shadow, the
// darkening in its corners) bends it the same way. Without wind nothing of this is there.
import * as THREE from 'three';

export const ROUND = 12;
/** The moment: a place on a circle gone round once in a round (x, y), the share of the round that is over (z), whether anything moves at all (w). The wind: which way it goes (x, y for x and z), how strong it is (z). */
export const WIND = { time: { value: new THREE.Vector4(1, 0, 0, 0) }, way: { value: new THREE.Vector4(1, 0, 0, 0) } };
export function setMoment(t: number): void { const u = (((t / ROUND) % 1) + 1) % 1; WIND.time.value.set(Math.cos(2 * Math.PI * u), Math.sin(2 * Math.PI * u), u, 1); GOES[2] = u; }
/** Still air and no movement, as a scene begins. */
export function calm(): void { WIND.time.value.set(1, 0, 0, 0); WIND.way.value.set(1, 0, 0, 0); GOES.fill(0); }
/** What was said of the wind: a strength from 0 to 1 or a word for one; null where nothing was said that can be read. */
export function windOf(said: unknown): number | null {
  if (said === undefined || said === null) return null; if (typeof said === 'boolean') return said ? 0.3 : 0; if (typeof said === 'number') return Number.isFinite(said) ? Math.max(0, Math.min(1, said > 1 ? said / 12 : said)) : null; if (typeof said === 'object') { const o = said as Record<string, unknown>; return windOf(o.power ?? o.strength ?? o.speed ?? o.force ?? o.amount ?? true); }
  const s = String(said); return /none|no\b|still|calm/i.test(s) ? 0 : /storm|gale|hurric|wild/i.test(s) ? 1 : /strong|hard|high|stiff/i.test(s) ? 0.7 : /fresh|moderate|medium|gust/i.test(s) ? 0.45 : /light|soft|gentl|slight|low/i.test(s) ? 0.18 : 0.3;
}

/** The clouds in the picture of the sky go over with the wind: which way and how far they get in a round, in heights of the layer they lie in (x, y), the share of the round that is
 * over (z), whether they go at all (w); and which way the sun is, which stays where it is. three takes such lists as they are when it makes what it draws the background with. */
const GOES = new Float32Array(4), STAYS = new Float32Array([0, 1, 0, 0]), back = THREE.ShaderLib.backgroundCube as unknown as { uniforms: Record<string, THREE.IUniform>; fragmentShader: string };
if (!back.uniforms.skyGoes) {
  back.uniforms.skyGoes = { value: GOES }; back.uniforms.skyStays = { value: STAYS }; const plain = 'textureCube( envMap, backgroundRotation * vWorldDirection )';
  back.fragmentShader = back.fragmentShader.replace('void main() {', `uniform vec4 skyGoes, skyStays;
/** What is overhead goes fast, what is far off hardly moves. */
vec4 skyAt( vec3 d, float s ) { return textureCube( envMap, backgroundRotation * ( d - vec3( skyGoes.x, 0.0, skyGoes.y ) * ( s - 0.5 ) * max( d.y, 0.0 ) * smoothstep( 0.996, 0.92, dot( d, skyStays.xyz ) ) ) ); }
void main() {`).replace(`vec4 texColor = ${plain};`, `vec4 texColor; if ( skyGoes.w > 0.5 ) { vec3 d = normalize( vWorldDirection ); texColor = mix( skyAt( d, skyGoes.z ), skyAt( d, fract( skyGoes.z + 0.5 ) ), abs( 2.0 * skyGoes.z - 1.0 ) ); } else texColor = ${plain};`);
}
export function cloudsGo(x: number, z: number, power: number, sun: THREE.Vector3): void { const far = Math.min(0.2, 0.35 * power); GOES[0] = x * far; GOES[1] = z * far; GOES[3] = 1; STAYS.set([sun.x, sun.y, sun.z]); }
/** Where they are now: a number for who looks whether anything has moved. */
export const cloudsAt = (): number => (GOES[3] ? GOES[2] : 0);

const PARS = `attribute vec4 sway; uniform vec4 bTime, bWind;
vec3 gBlow( vec3 at, vec4 s ) {
  if ( s.x <= 0.0 || bWind.z <= 0.0 || ( s.z == 0.0 && s.w == 0.0 ) ) return vec3( 0.0 ); float T = 6.283185 * bTime.z, a = dot( at.xz, bWind.xy ), b = dot( at.xz, vec2( - bWind.y, bWind.x ) ), k = min( s.x / max( s.y, 1e-3 ), 1.3 );
  // In water: slow, to and fro with the swell, and never up or down.
  if ( s.z < 0.0 ) { float g = sin( a * 0.7 + b * 0.3 - 2.0 * T ) * 0.6 + sin( b * 1.1 - a * 0.4 + 3.0 * T ) * 0.4; return vec3( bWind.x, 0.0, bWind.y ) * g * k * - s.z * s.x * 0.5 + vec3( - bWind.y, 0.0, bWind.x ) * sin( a * 1.3 + 3.0 * T ) * k * - s.z * s.x * 0.2; }
  // Gusts go over the land one behind the other, each with a ragged front; every plant has a shiver of its own besides.
  float gust = 0.5 + 0.31 * sin( a * 0.33 + 1.3 * sin( b * 0.16 + T ) - 4.0 * T ) + 0.19 * sin( a * 0.83 + 1.1 * sin( b * 0.41 - T ) - 9.0 * T ), own = 0.6 * sin( a * 5.1 + b * 4.3 - 23.0 * T ) + 0.4 * sin( a * 11.7 - b * 9.1 + 37.0 * T );
  float lean = s.z * bWind.z * ( 0.22 + 1.25 * gust * gust * ( 3.0 - 2.0 * gust ) + ( 0.1 + 0.22 * gust ) * own ); lean = 1.3 * lean / ( 1.3 + abs( lean ) ) * 1.5 * k;
  vec3 d = vec3( bWind.x * sin( lean ), cos( lean ) - 1.0, bWind.y * sin( lean ) ) * s.x; float f = s.w * bWind.z * ( 0.4 + 1.2 * gust );
  return d + f * vec3( sin( 31.0 * T + at.x * 9.1 + at.y * 5.3 ), 0.7 * sin( 27.0 * T + at.z * 11.3 + at.x * 3.7 ), sin( 29.0 * T + at.y * 7.9 + at.z * 8.3 ) );
}`;
const done = new WeakMap<THREE.Material, unknown>();
/** A material that bends what it is on. What it does to its shader already is done first and stays. */
export function blown(m: THREE.Material): void {
  if (done.get(m) === m.onBeforeCompile) return; const had = m.onBeforeCompile, key = m.customProgramCacheKey, plain = key === THREE.Material.prototype.customProgramCacheKey, then: typeof had = (s, r) => {
    had.call(m, s, r); if (!s.vertexShader.includes('#include <begin_vertex>') || s.vertexShader.includes('vec3 gBlow(')) return; /* once is enough, however often it has been wrapped since */
    Object.assign(s.uniforms, { bTime: WIND.time, bWind: WIND.way });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += gBlow( ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, sway );'); };
  m.onBeforeCompile = then; done.set(m, then); m.customProgramCacheKey = () => `${plain ? had.toString() : key.call(m)}|blown`; m.needsUpdate = true;
}
const depths = new WeakMap<object, THREE.MeshDepthMaterial>(), PLAIN = {};
/** Its shadow bends with it. */
export function blownShadow(mesh: THREE.Mesh): void {
  const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial, of = m.map && m.alphaTest > 0 ? m.map : PLAIN; let d = depths.get(of); if (!d) { d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, ...(of === PLAIN ? {} : { map: m.map, alphaTest: m.alphaTest }) }); blown(d); depths.set(of, d); } mesh.customDepthMaterial = d;
}
