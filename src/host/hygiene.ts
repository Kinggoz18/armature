// The `hygiene` gate: rejects three.js APIs that are removed or deprecated in r187.
// Scans the program source with comments removed.
export const STALE: [RegExp, string, string][] = [
  [/\boutputEncoding\b/, 'outputEncoding', 'use renderer.outputColorSpace'],
  [/\bsRGBEncoding\b/, 'sRGBEncoding', 'use THREE.SRGBColorSpace'],
  [/\bphysicallyCorrectLights\b/, 'physicallyCorrectLights', 'removed; physical light units are the default'],
  [/\buseLegacyLights\b/, 'useLegacyLights', 'removed'],
  [/\bRGBELoader\b/, 'RGBELoader', 'use HDRLoader'],
  [/three\.min\.js/, 'three.min.js', 'import the pinned module build instead'],
  [/\bWebGLMultipleRenderTargets\b/, 'WebGLMultipleRenderTargets', 'use WebGLRenderTarget with count'],
  [/\bmergeBufferGeometries\b/, 'mergeBufferGeometries', 'use mergeGeometries'],
  [/\b(THREE\.)?Clock\s*\(/, 'THREE.Clock', 'deprecated since r183; the harness owns the clock'],
  [/\bPCFSoftShadowMap\b/, 'PCFSoftShadowMap', 'use PCFShadowMap'],
  [/\brenderAsync\b/, 'renderAsync', 'removed from WebGLRenderer'],
];

export function staleApis(source: string): { token: string; line: number; fix: string }[] {
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  const lines = noComments.split('\n'), out: { token: string; line: number; fix: string }[] = [];
  lines.forEach((l, i) => { for (const [re, token, fix] of STALE) if (re.test(l)) out.push({ token, line: i + 1, fix }); });
  return out;
}
