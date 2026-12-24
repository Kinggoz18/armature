// A boat of folded paper in the gutter, a tin car on the carpet: smaller than any such thing is in life, and still that thing. It is made as large as life, so
// that its planks, tyres and windows have their right proportions, and drawn together again when it is done.
import type { Spec } from './job.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), LONG = /^(length|width|height|depth|beam|draft|span|thick|sheer|diameter|size|clearance|wheelbase|track|long|wide|high|flying)$/;
const larger = (x: unknown, k: number): unknown => (num(x) ? x * k : Array.isArray(x) && x.every(num) ? x.map(y => (y as number) * k) : x);
/** How many times larger it is described to be made; 1 where it is no toy. Its measures are changed in `spec` itself. */
export function asLarge(spec: Spec, /** How long such a thing is in life. */ life: number, /** Below what share of that it is a toy. */ share = 0.25): number {
  const L = num(spec.length) ? Math.abs(spec.length) : num(spec.span) ? Math.abs(spec.span) : num(spec.beam) ? Math.abs(spec.beam) * 3 : num(spec.width) ? Math.abs(spec.width) * 2.5 : num(spec.height) ? Math.abs(spec.height) * 2.5 : 0; if (!(L > 0.002 && L < share * life)) return 1; const k = life / L;
  const up = (o: Spec, deep: number): void => { for (const [n, x] of Object.entries(o)) { if (n === 'at' || n === 'parts') continue; if (LONG.test(n)) o[n] = larger(x, k); else if (deep < 2 && x && typeof x === 'object') { if (Array.isArray(x)) o[n] = x.map(y => { if (!y || typeof y !== 'object' || Array.isArray(y)) return y; const c = { ...(y as Spec) }; up(c, deep + 1); return c; }); else { const c = { ...(x as Spec) }; up(c, deep + 1); o[n] = c; } } } };
  up(spec, 0); return k;
}
