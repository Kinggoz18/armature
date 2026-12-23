// Import-map aliases resolved in the page (see src/host/server.ts).
declare module 'rapier' {
  export * from '@dimforge/rapier3d-deterministic-compat';
}
// Manifold is vendored (vendor/manifold-3d-3.5.5), not installed: the page reaches it by this name.
declare module 'manifold-3d' {
  const Module: (config?: Record<string, unknown>) => Promise<import('../../vendor/manifold-3d-3.5.5/manifold.js').ManifoldToplevel>;
  export default Module;
}
// three ships this module without types.
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean; ready: Promise<void>;
    getScale(positions: Float32Array, stride: number): number;
    compactMesh(indices: Uint32Array): [Uint32Array, number];
    simplify(indices: Uint32Array, positions: Float32Array, stride: number, targetIndexCount: number, targetError: number, flags?: string[]): [Uint32Array, number];
    simplifyWithAttributes(indices: Uint32Array, positions: Float32Array, stride: number, attributes: Float32Array, attributeStride: number, weights: number[], lock: Uint8Array | null, targetIndexCount: number, targetError: number, flags?: string[]): [Uint32Array, number];
  };
}
