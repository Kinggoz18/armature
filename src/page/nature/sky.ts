// The sky over a wide land: half of most pictures of one. Clouds are looked for along each line of sight through a layer of air, with the sun's
// light let into them, once, onto the six sides of a box round the scene; after that they cost what a picture costs. Heaps with flat feet and
// lit heads on a fair day, a low grey sheet on a dull one, thin high streaks over both, stars at night.
import * as THREE from 'three';

export interface SkyLook { zenith: THREE.Color; horizon: THREE.Color; sun: THREE.Vector3; light: THREE.Color; /** 0 none, 1 covered. */ clouds: number; sheet: boolean; night: boolean; /** How low the sun is, 0 high to 1 at the horizon. */ low: number; seed: number }
const SHADER = `precision highp float; precision highp int; varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uSun, uLight; uniform vec4 uHow; uniform float uSeed, uLow;
float h3( ivec3 p ) { uint h = uint( p.x ) * 374761393u + uint( p.y ) * 668265263u + uint( p.z ) * 2246822519u + uint( uSeed ) * 3266489917u; h = ( h ^ ( h >> 13u ) ) * 1274126177u; return float( ( h ^ ( h >> 16u ) ) & 65535u ) / 65535.0; }
float n3( vec3 p ) { vec3 f = floor( p ), u = p - f; ivec3 i = ivec3( f ); u = u * u * ( 3.0 - 2.0 * u ); return mix( mix( mix( h3( i ), h3( i + ivec3( 1, 0, 0 ) ), u.x ), mix( h3( i + ivec3( 0, 1, 0 ) ), h3( i + ivec3( 1, 1, 0 ) ), u.x ), u.y ), mix( mix( h3( i + ivec3( 0, 0, 1 ) ), h3( i + ivec3( 1, 0, 1 ) ), u.x ), mix( h3( i + ivec3( 0, 1, 1 ) ), h3( i + ivec3( 1, 1, 1 ) ), u.x ), u.y ), u.z ); }
float f3( vec3 p ) { return n3( p ) * 0.5 + n3( p * 2.03 + 5.1 ) * 0.27 + n3( p * 4.1 + 9.7 ) * 0.15 + n3( p * 8.3 + 2.3 ) * 0.08; }
const float LOW = 1.15, TALL = 1.5, R = 6371.0;
/** How thick the cloud is at a place, in kilometres, the finest of it only where it is asked for. */
float cloud( vec3 p, float h, float fine ) {
  float where = n3( vec3( p.xz * 0.21, 3.0 ) ) * 0.62 + n3( vec3( p.xz * 0.55 + 7.0, 1.0 ) ) * 0.38, k = smoothstep( 0.86 - uHow.x * 0.72, 1.16 - uHow.x * 0.62, where ); if ( k <= 0.0 ) return 0.0;
  float top = 0.16 + 0.84 * k, body = smoothstep( 0.0, 0.06, h ) * smoothstep( top, top * 0.35, h ), shape = f3( vec3( p.x, p.y * 1.25, p.z ) * 1.35 ), d = shape - ( 1.0 - 0.62 * body * ( 0.55 + 0.6 * k ) ) + 0.12; if ( d <= 0.0 ) return 0.0;
  if ( fine > 0.0 ) d -= ( n3( p * 11.0 ) * 0.6 + n3( p * 23.0 ) * 0.4 ) * 0.12 * ( 1.0 - smoothstep( 0.0, 0.25, d ) ); return max( 0.0, d ) * 9.0;
}
float reach( float s, float h ) { return R * ( - s + sqrt( s * s + 2.0 * h / R ) ); }
void main() {
  vec3 d = normalize( vDir ); float e = max( d.y, 0.0 ), up = clamp( 1.0 - 1.04 * sqrt( e ), 0.0, 1.0 ), toSun = max( dot( d, uSun ), 0.0 ); vec3 sky = mix( uZenith, uHorizon, d.y < 0.0 ? 1.0 : up );
  sky += uLight * ( 0.10 * pow( toSun, 6.0 ) + 0.16 * pow( toSun, 60.0 ) + 0.5 * pow( toSun, 900.0 ) ) * ( 1.0 - uHow.y ) * ( 1.0 - 0.8 * uHow.z ); float veil = 0.0;
  if ( uHow.z > 0.5 && d.y > 0.0 ) { vec3 q = d * 190.0; ivec3 c = ivec3( floor( q ) ); float s = h3( c ); if ( s > 0.985 ) { vec3 o = fract( q ) - 0.5; sky += vec3( 0.9, 0.95, 1.1 ) * smoothstep( 0.24, 0.0, length( o ) ) * ( s - 0.985 ) * 50.0 * smoothstep( 0.0, 0.25, d.y ); } }
  if ( d.y > 0.004 && uHow.y > 0.5 ) { // One low sheet, seen from under it: soft folds, darker where it is thick.
    vec2 p = d.xz * reach( d.y, 0.9 ); float a = f3( vec3( p * 0.5, 1.0 ) ), b = f3( vec3( p * 1.7 + a * 2.0, 4.0 ) ), k = smoothstep( 0.25, 0.75, a * 0.62 + b * 0.38 ); vec3 c = mix( mix( uZenith, uHorizon, 0.3 ) * 0.72, uHorizon * 1.06, k ); sky = mix( sky, c, smoothstep( 0.0, 0.16, d.y ) * 0.95 );
  }
  if ( d.y > 0.002 && uHow.y < 0.5 ) {
    // High and thin, drawn out by the wind.
    vec2 p = d.xz * reach( d.y, 8.5 ) * 0.055; p = mat2( 0.82, 0.57, - 0.57, 0.82 ) * p; float w = f3( vec3( p.x * 0.5, p.y * 0.5, 7.0 ) ), s = f3( vec3( p.x * 0.55 + w * 1.6, p.y * 3.6 + w * 2.2, 2.0 ) ); veil = smoothstep( 0.46, 0.86, s ) * smoothstep( 0.4, 0.62, w ) * 0.5 * min( 1.0, uHow.x * 2.4 ) * smoothstep( 0.02, 0.2, d.y ); sky = mix( sky, mix( uHorizon, uLight, 0.6 ) * 1.02, veil );
    if ( uHow.x > 0.01 ) {
      float t0 = reach( d.y, LOW ), t1 = min( reach( d.y, LOW + TALL ), t0 + 34.0 ), n = 60.0, dt = ( t1 - t0 ) / n, jit = h3( ivec3( gl_FragCoord.xy, 5 ) ), T = 1.0, far = 0.0; vec3 sum = vec3( 0.0 ); vec3 bright = uLight * 1.1, dull = mix( mix( uZenith, uHorizon, 0.55 ), vec3( dot( mix( uZenith, uHorizon, 0.5 ), vec3( 0.33 ) ) ), 0.35 ) * mix( 0.8, 0.72, uLow );
      for ( float i = 0.0; i < 60.0; i ++ ) {
        float t = t0 + dt * ( i + jit ); vec3 p = d * t; float y = p.y + t * t / ( 2.0 * R ), h = ( y - LOW ) / TALL; p.y = y; if ( h < 0.0 || h > 1.0 ) continue; float k = cloud( p, h, 1.0 ); if ( k <= 0.0 ) continue;
        float shade = 0.0; for ( float j = 0.0; j < 4.0; j ++ ) { float l = 0.07 * exp2( j ); vec3 q = p + uSun * l; float hq = h + uSun.y * l / TALL; if ( hq < 1.0 && hq > 0.0 ) shade += cloud( q, hq, 0.0 ) * 0.07 * exp2( j ); }
        float lit = exp( - shade * 1.5 ) * 0.72 + exp( - shade * 0.35 ) * 0.28, silver = 1.0 + 1.1 * pow( toSun, 9.0 ); vec3 c = dull * ( 0.66 + 0.5 * h ) + bright * lit * 0.8 * silver * ( 0.8 + 0.2 * h ); float a = 1.0 - exp( - k * dt * 3.2 ); if ( far == 0.0 ) far = t; sum += T * a * c; T *= 1.0 - a; if ( T < 0.02 ) break;
      }
      float air = exp( - far / 30.0 ); vec3 c = sum + sky * T; sky = mix( sky, c, mix( 0.25, 1.0, air ) * smoothstep( 0.0, 0.03, d.y ) );
    }
  }
  gl_FragColor = vec4( max( sky, vec3( 0.0 ) ), 1.0 );
}`;
/** The sky as six pictures. On a machine that draws without a graphics card it is made small. */
export function paintedSky(renderer: THREE.WebGLRenderer, o: SkyLook): THREE.CubeTexture {
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), slow = /swiftshader|software|llvmpipe|basic render/i.test(String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')), target = new THREE.WebGLCubeRenderTarget(slow ? 256 : 1536, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); }', fragmentShader: SHADER, uniforms: { uZenith: { value: o.zenith }, uHorizon: { value: o.horizon }, uSun: { value: o.sun.clone().normalize() }, uLight: { value: o.light }, uHow: { value: new THREE.Vector4(o.clouds, o.sheet ? 1 : 0, o.night ? 1 : 0, 0) }, uSeed: { value: Math.floor(o.seed) % 100_000 }, uLow: { value: o.low } } }), box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m), scene = new THREE.Scene(), cam = new THREE.CubeCamera(0.1, 10, target), was = { target: renderer.getRenderTarget(), auto: renderer.shadowMap.autoUpdate, clear: renderer.autoClear, tone: renderer.toneMapping };
  box.frustumCulled = false; scene.add(box); try { renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.toneMapping = THREE.NoToneMapping; cam.update(renderer, scene); } finally { renderer.setRenderTarget(was.target); renderer.shadowMap.autoUpdate = was.auto; renderer.autoClear = was.clear; renderer.toneMapping = was.tone; box.geometry.dispose(); m.dispose(); } return target.texture as unknown as THREE.CubeTexture;
}
