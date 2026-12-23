// The last pass over a picture: exposure, the film curve and the screen's colours. Over a plain background three.js's own pass leaves the
// picture's edges by themselves and the background is laid under them afterwards; but half of a bright edge through the film curve is far more
// than half as bright, so everything light had a white, ragged outline, and clear glass came out as chalk. Here the background goes in as
// light before the curve, as an eye would see it, and where nothing covers it it is still exactly the colour it was given.
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** What the film curve (tone.ts) makes of a grey of this much light, as the screen shows it, 0 to 1. */
export function shown(x: number): number { const t = Math.max(0, Math.min(1, (Math.log2(Math.max(1e-10, x)) + 12.47393) / 16.5)), s = 15.5 * t ** 6 - 40.14 * t ** 5 + 31.96 * t ** 4 - 6.868 * t ** 3 + 0.4298 * t * t + 0.1191 * t - 0.00232, l = Math.max(0, s) ** (1.16 * 2.2); return l < 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055; }
/** How much light it takes to be seen as bright as this. */
export function lightOf(level: number): number { let a = 1e-4, b = 12; for (let i = 0; i < 40; i++) { const m = Math.sqrt(a * b); if (shown(m) < level) a = m; else b = m; } return a; }

/** How much of a night it is, 0 to 1: by moonlight an eye sees shapes and hardly any colour. */
export const NIGHT = { value: 0 };
const chain = ['LINEAR_TONE_MAPPING LinearToneMapping', 'REINHARD_TONE_MAPPING ReinhardToneMapping', 'CINEON_TONE_MAPPING CineonToneMapping', 'ACES_FILMIC_TONE_MAPPING ACESFilmicToneMapping', 'AGX_TONE_MAPPING AgXToneMapping', 'NEUTRAL_TONE_MAPPING NeutralToneMapping', 'CUSTOM_TONE_MAPPING CustomToneMapping'].map((l, i) => { const [d, f] = l.split(' '); return `#${i ? 'elif' : 'if'} defined( ${d} )\n c = ${f}( c );`; }).join('\n');
const fragment = `precision highp float;
uniform sampler2D tDiffuse; uniform vec3 armUnder, armPlain; uniform float armOn, armSolid, armNight;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
vec3 armShown( vec3 c ) {
${chain}
#endif
#ifdef SRGB_TRANSFER
 c = sRGBTransferOETF( vec4( c, 1.0 ) ).rgb;
#endif
 return c;
}
void main() {
 gl_FragColor = texture2D( tDiffuse, vUv ); float bare = armOn * ( 1.0 - clamp( gl_FragColor.a, 0.0, 1.0 ) );
 // What is dim goes towards a cold grey; what a lamp or a window lights keeps the colour it has.
 if ( armNight > 0.0 ) { float l = max( 0.0, dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, l * vec3( 0.76, 0.95, 1.36 ), 0.7 * armNight * smoothstep( 0.42, 0.05, l * toneMappingExposure ) ); }
 gl_FragColor.rgb = armShown( gl_FragColor.rgb + bare * armUnder );
 if ( bare > 0.0 ) gl_FragColor.rgb = clamp( gl_FragColor.rgb + bare * ( armPlain - armShown( armUnder ) ), 0.0, 1.0 );
 if ( armOn > 0.5 || armSolid > 0.5 ) gl_FragColor.a = 1.0;
}`;
export class Output extends OutputPass {
  private readonly own = { armUnder: { value: new THREE.Vector3() }, armPlain: { value: new THREE.Vector3() }, armOn: { value: 0 }, armSolid: { value: 0 }, armNight: NIGHT };
  constructor() { super(); const m = (this as unknown as { material: THREE.RawShaderMaterial }).material; m.fragmentShader = fragment; Object.assign(m.uniforms, this.own); m.needsUpdate = true; }
  /** The plain colour under the picture, as the screen is to show it (a hex number), or null for none. `solid`: something is behind everything, so that nothing
   * is clear, whatever the edge of a leaf left in the fourth channel: a page showed through there in specks. */
  under(hex: number | null, r: THREE.WebGLRenderer, solid = false): void { this.own.armSolid.value = solid ? 1 : 0; this.own.armOn.value = hex === null ? 0 : 1; if (hex === null) return; const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(x => x / 255), e = Math.max(1e-4, r.toneMappingExposure), film = r.toneMapping === THREE.AgXToneMapping; this.own.armPlain.value.set(c[0], c[1], c[2]); this.own.armUnder.value.set(...(c.map(x => (film ? lightOf(x) : x ** 2.2) / (r.toneMapping === THREE.NoToneMapping ? 1 : e)) as [number, number, number])); }
}
