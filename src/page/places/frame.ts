// From where the places in a room are counted. Here the middle of its floor is [0, 0], the far wall is at -z and the viewer at +z. In a room of an everyday size
// nearly everybody keeps to that; in a great hall every second program counts from the wall behind the viewer, with everything at negative z as far as the hall is
// deep, or from the far wall where the stage is, or takes its length for its width. Half of what stood in it was then outside, and was pushed in a heap at the wall.
// It is told by what was put where: places that lie outside the walls as they are said, and all inside them once they are counted from there.
import type { V2 } from './bench.ts';

/** What brings a place as it was said to where it is in the room; or, for `quarter`, that the room itself lies the other way round. */
export interface Frame { quarter: boolean; dx: number; dz: number; /** What it was counted from. */ from: string }
/** How far something may stick out before anybody makes something of it. */
const OUT = 0.3;

/** One way of the room: its length, from where to where things were put along it, and how many of them lie outside. Null where no other way of counting brings them in. */
function along(L: number, lo: number, hi: number, out: number, n: number, far: string, near: string): { d: number; from: string } | null {
  const over = Math.max(-L / 2 - lo, hi - L / 2);
  // In a small room one or two places outside are slips of their own, and are brought in by themselves; in a hall one that is well outside tells enough.
  if (over < OUT || (L < 9 ? out < 2 || out < 0.3 * n || over < 0.2 * L : over < 0.12 * L)) return { d: 0, from: '' };
  if (hi <= 0.2 * L && lo >= -1.15 * L) return { d: Math.max(L / 2 - Math.max(0, hi), -L / 2 - lo), from: near }; if (lo >= -0.2 * L && hi <= 1.15 * L) return { d: Math.min(-L / 2 - Math.min(0, lo), L / 2 - hi), from: far };
  return hi - lo <= 1.05 * L ? { d: -(lo + hi) / 2, from: 'a place of its own' } : null;
}
/** The frame the places of a room were said in, W wide and D deep; null where they are said as they are here, or no way of counting puts them inside. */
export function frameOf(W: number, D: number, at: V2[]): Frame | null {
  if (!at.length) return null; const ends = (i: 0 | 1): [number, number] => [Math.min(...at.map(p => p[i])), Math.max(...at.map(p => p[i]))], [x0, x1] = ends(0), [z0, z1] = ends(1), outside = (i: 0 | 1, L: number): number => at.filter(p => Math.abs(p[i]) > L / 2 + OUT).length;
  const x = along(W, x0, x1, outside(0, W), at.length, 'the left wall', 'the right wall'), z = along(D, z0, z1, outside(1, D), at.length, 'the far wall', 'the wall behind the viewer'); if (x && z) return x.d || z.d ? { quarter: false, dx: x.d, dz: z.d, from: [x.from, z.from].filter(Boolean).join(' and ') } : null;
  // Its length was taken for its width: with the room the other way round everything is inside.
  return Math.abs(W - D) > 1.5 && Math.max(-z0, z1) <= W / 2 + OUT && Math.max(-x0, x1) <= D / 2 + OUT ? { quarter: true, dx: 0, dz: 0, from: '' } : null;
}
