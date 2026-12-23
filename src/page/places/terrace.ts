// A room without walls or a ceiling: a roof terrace, a balcony, a patio. Its floor of boards or slabs, laid piece by piece and finished with an edge; at three of
// its sides a railing, or the low wall a flat roof ends in.
import { mix, rgb, type Bench, type Paint, type V3 } from './bench.ts';
import { railing } from './building.ts';
import type { Paints } from './openings.ts';

export type Side1 = 'iron' | 'wood' | 'glass' | 'stone' | 'parapet' | 'none';
export function terrace(b: Bench, W: number, D: number, o: { floor: 'boards' | 'slabs' | 'tiles'; color: ReturnType<typeof rgb>; side: Side1; /** How far down the house goes under it, for one that is high up. */ down: number; wall: Paint; S: Paints }): void {
  const F: Paint = { skin: o.floor === 'boards' ? 'bare' : o.floor === 'tiles' ? 'clay' : 'dressed', c: o.color, vary: 0.12, grime: 0.12 };
  if (o.floor === 'boards') { const n = Math.round(D / 0.142), w = D / n, lens = Math.max(1, Math.round(W / 3.6)); for (let i = 0; i < n; i++) { let x = -W / 2; const cut = (i % 2 ? 0.5 : 1) * (W / lens); while (x < W / 2 - 0.01) { const l = Math.min(W / 2 - x, x === -W / 2 ? cut : W / lens); b.box(F, x + l / 2, -0.014 + b.any(-0.0008, 0.0008), (i + 0.5) * w - D / 2, l - 0.004, 0.028, w - 0.007, { r: 0.003, grain: 0 }); x += l; } } b.box({ ...F, c: mix(o.color, rgb('#000000'), 0.55), vary: 0 }, 0, -0.05, 0, W - 0.02, 0.03, D - 0.02, {}); }
  else { const s = o.floor === 'tiles' ? 0.3 : 0.6, nx = Math.max(1, Math.round(W / s)), nz = Math.max(1, Math.round(D / s)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) b.box(F, ((i + 0.5) / nx - 0.5) * W, -0.02 + b.any(-0.001, 0.001), ((k + 0.5) / nz - 0.5) * D, W / nx - 0.007, 0.04, D / nz - 0.007, { r: 0.004 }); b.box({ skin: 'concrete', c: rgb('#77746c'), vary: 0 }, 0, -0.045, 0, W, 0.05, D, {}); }
  const E = o.side === 'parapet' ? 0.24 : 0.12, x = W / 2, z = D / 2, up = o.side === 'parapet' ? 0.98 : 0.03, cap: Paint = { skin: 'dressed', c: rgb('#b6ae9d'), vary: 0.04, grime: 0.25 };
  // The edge all round, and what it stands on.
  for (const [cx, cz, w, d] of [[0, -z - E / 2, W + 2 * E, E], [-x - E / 2, 0, E, D], [x + E / 2, 0, E, D], [0, z + E / 2, W + 2 * E, E]] as [number, number, number, number][]) { const h = cz > z ? 0.03 : up; b.box(o.wall, cx, h / 2 - 0.15, cz, w, h + 0.3, d, { r: 0.004 }); if (h > 0.2) b.box(cap, cx, h + 0.028, cz, w + 0.07, 0.056, d + 0.07, { r: 0.012 }); } if (o.down > 1) b.box({ ...o.wall, vary: 0.01 }, 0, -o.down / 2 - 0.2, 0, W + 2 * E, o.down, D + 2 * E, {});
  if (o.side !== 'parapet' && o.side !== 'none') { const e = 0.05, line: V3[] = [[-x + e, 0, z - 0.02], [-x + e, 0, -z + e], [x - e, 0, -z + e], [x - e, 0, z - 0.02]]; railing(b, line, o.side, o.S, 1.04); }
}
