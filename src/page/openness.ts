// How much of the sky a place sees. three.js lets the light that surrounds a scene reach every surface as if nothing else stood there, so
// the ground under a car is as light as the road beside it. A picture that is developed (darkroom.ts) works out for every pixel how open it is
// and lays that map before the materials here: what they take from all round is held back by it, what a lamp or the sun sends straight at them is not.
import * as THREE from 'three';

/** The map and the size of one of its pixels; z is 1 while a picture is being developed. */
export const OPEN = { map: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector3() } };
const chunks = THREE.ShaderChunk as unknown as Record<string, string>, LIT = ['standard', 'physical', 'lambert', 'phong', 'toon', 'basic'];
if (!chunks.aomap_fragment.includes('armOpen')) {
  chunks.aomap_pars_fragment += '\nuniform sampler2D armOpen; uniform vec3 armOpenPx;\n';
  chunks.aomap_fragment += `
if ( armOpenPx.z > 0.5 ) {
	float armO = texture2D( armOpen, gl_FragCoord.xy * armOpenPx.xy ).r;
	reflectedLight.indirectDiffuse *= armO;
	#ifdef STANDARD
		reflectedLight.indirectSpecular *= mix( 1.0, armO, 0.35 + 0.6 * material.roughness );
	#endif
	#if defined( USE_CLEARCOAT )
		clearcoatSpecularIndirect *= mix( 1.0, armO, 0.4 );
	#endif
	#if defined( USE_SHEEN )
		sheenSpecularIndirect *= armO;
	#endif
}
`;
  // Inside a grid of probes (a room: places/roomlight.ts) what falls on a surface from all round is what was measured there, and not what one place in the middle saw.
  chunks.lights_fragment_maps = chunks.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal );\n#if NUM_LIGHT_PROBE_GRIDS > 0\n if ( probeGrid >= 0 ) iblIrradiance = vec3( 0.0 );\n#endif\n');
  for (const k of LIT) Object.assign((THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, unknown> }>)[k].uniforms, { armOpen: { value: null }, armOpenPx: { value: new THREE.Vector3() } });
}

/** Lay the map before every lit material of the scene. three.js gives each material uniforms of its own when it is first drawn, so this is done again before each look. */
export function lay(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  const had = new Set<THREE.Material>(), of = renderer.properties as unknown as { get(m: THREE.Material): { uniforms?: Record<string, unknown> } };
  scene.traverse(o => { const l = (o as THREE.Mesh).material; for (const m of Array.isArray(l) ? l : l ? [l] : []) { if (had.has(m)) continue; had.add(m); const k = m as THREE.MeshStandardMaterial & THREE.MeshLambertMaterial & THREE.MeshPhongMaterial & THREE.MeshToonMaterial; if (!k.isMeshStandardMaterial && !k.isMeshLambertMaterial && !k.isMeshPhongMaterial && !k.isMeshToonMaterial) continue; const u = of.get(m).uniforms; if (u && u.armOpen !== OPEN.map) { u.armOpen = OPEN.map; u.armOpenPx = OPEN.px; } } });
}
/** A look from somewhere else in the middle of a look (a mirror, water): the map is of what the camera sees, and does not hold there. */
export function apart<T>(draw: () => T): T { const was = OPEN.px.value.z; OPEN.px.value.z = 0; within++; try { return draw(); } finally { within--; OPEN.px.value.z = was; } }
let within = 0;
/** Whether such a look is being taken just now. A mirror seen in a mirror shows what it showed last: twelve of them, each drawing the scene with the other eleven in it, drew it more than a hundred times. */
export const inMirror = (): boolean => within > 0;
