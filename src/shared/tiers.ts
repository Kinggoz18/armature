// Asset tiers: the budget of one item, which differs by two orders of
// magnitude between targets. A tier limits each subject of the brief; the device profile
// still limits the whole scene. A limit a source does not give is left out and not checked.
export const TIERS = ['web-item', 'web-desktop-item', 'web-planning-item', 'banner', 'game-prop', 'showcase-item'] as const;
export type Tier = (typeof TIERS)[number];
export interface TierLimits { triangles: number; drawCalls?: number; texture: number; fileKB?: number; lods?: number; what: string; source: string }
const KHRONOS = 'Khronos 3D Commerce asset guidelines 1.0, publishing targets';
export const TIER_LIMITS: Record<Tier, TierLimits> = {
  'web-item': { triangles: 150_000, drawCalls: 500, texture: 2048, fileKB: 3072, what: 'one item for mobile AR or a web catalogue', source: KHRONOS },
  'web-desktop-item': { triangles: 250_000, drawCalls: 800, texture: 2048, fileKB: 3072, what: 'one item for a desktop web page', source: KHRONOS },
  'web-planning-item': { triangles: 40_000, drawCalls: 50, texture: 1024, fileKB: 1024, what: 'one of several items in a web planning tool', source: KHRONOS },
  banner: { triangles: 30_000, drawCalls: 100, texture: 512, fileKB: 500, what: 'an item in a banner advertisement', source: KHRONOS },
  'game-prop': { triangles: 9_000, texture: 2048, lods: 3, what: 'a game prop (three levels of detail, each about half the one before)', source: 'Fortnite: best practices for assets' },
  'showcase-item': { triangles: 1_000_000, texture: 4096, what: 'a showcase piece', source: 'Sketchfab staff picks guidance' },
};
/** No mesh may hold more vertices than a 16-bit index can address (Android's geometry guidance). */
export const MAX_VERTICES = 65_535;
