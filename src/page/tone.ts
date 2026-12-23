// The harness's film curve. three.js ships AgX without the "look" step its authors expect to follow it, and bare AgX is
// flat and grey by design: every benchmark picture came out dull and slightly dusty, whatever its colours.
// This puts a mild look where the shader leaves the place for one: a little more contrast and saturation. It is
// applied to the shader source before anything is compiled, in the harness and in an exported scene alike, so what
// is measured is what is delivered.
import * as THREE from 'three';
const MARK = '// Apply AgX look', LOOK = `${MARK}\n\t{ float agxL = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ); color = pow( max( color, vec3( 0.0 ) ), vec3( 1.16 ) ); agxL = pow( max( agxL, 0.0 ), 1.16 ); color = agxL + 1.24 * ( color - agxL ); }`;
export function setTone(): void {
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>, at = 'tonemapping_pars_fragment';
  if (chunk[at].includes(MARK) && !chunk[at].includes('agxL')) chunk[at] = chunk[at].replace(MARK, LOOK);
}
setTone();
