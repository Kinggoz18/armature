// The Khronos glTF Validator: is an exported or
// imported GLB a valid file? It says nothing about mesh quality, UVs, materials or budgets, so it
// is one check among several.
import { createRequire } from 'node:module';

export interface GlbIssue { code: string; severity: number; pointer: string; message: string }
export interface GlbReport { validator: string; errors: number; warnings: number; infos: number; hints: number; issues: GlbIssue[]; truncated: boolean }
interface Raw { validatorVersion: string; issues: { numErrors: number; numWarnings: number; numInfos: number; numHints: number; truncated: boolean; messages: { code: string; severity: number; pointer?: string; message: string }[] } }

// The package is CommonJS; it is loaded on first use so that nothing pays for it otherwise.
let lib: { validateBytes(data: Uint8Array, options?: { maxIssues?: number; uri?: string }): Promise<Raw> } | null = null;

/** Validate a GLB or glTF held in memory. Severity 0 is an error. Text from the file is cut short: it is untrusted. */
export async function validateGlb(bytes: Uint8Array, name = 'scene.glb'): Promise<GlbReport> {
  lib ??= createRequire(import.meta.url)('gltf-validator');
  const clean = (t: unknown, n: number) => String(t ?? '').replace(/[^\x20-\x7e]/g, ' ').slice(0, n);
  let r: Raw;
  // Bytes that are not glTF at all make the validator throw: that is one error, not a crash.
  try { r = await lib!.validateBytes(bytes, { maxIssues: 200, uri: name }); }
  catch (e) { return { validator: 'gltf-validator', errors: 1, warnings: 0, infos: 0, hints: 0, truncated: false, issues: [{ code: 'NOT_GLTF', severity: 0, pointer: '', message: clean(String(e), 240) }] }; }
  return {
    validator: r.validatorVersion, errors: r.issues.numErrors, warnings: r.issues.numWarnings, infos: r.issues.numInfos, hints: r.issues.numHints, truncated: r.issues.truncated,
    issues: r.issues.messages.slice(0, 200).map(m => ({ code: clean(m.code, 60), severity: m.severity, pointer: clean(m.pointer, 120), message: clean(m.message, 240) })),
  };
}
