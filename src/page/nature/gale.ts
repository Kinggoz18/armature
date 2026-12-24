// What a strong wind does to a tree. Its trunk goes over the way the wind goes, stiff at its foot and limber at its top; the boughs that stood against the wind are pressed in and
// those behind are drawn out, so that the crown is a flag; and what hangs streams from where it hangs. How far all this goes follows from how strong the wind is and how slender
// the tree is, or from what was said of it. It is one bending of the whole space about the tree, so that wood, leaves and fruit stay together. The stirring of leaves is wind.ts.
import { clamp, lerp, smooth, type Heap, type V2, type V3 } from './tools.ts';

export interface Gale { /** Which way it goes over the ground, as long as one. */ way: V2; /** How far its top has gone over from upright, in radians. */ turn: number; /** 0 to 1: how far the boughs are swept and how level what hangs streams. */ stream: number; /** Long leaves on a mast are blown right over to the far side. */ over: boolean }
/** What hangs in a heap: which of its points, and the place they hang from. */
export interface Hang { from: number; to: number; at: V3 }

/** How a tree stands in a wind from 0 to 1; null where the wind only stirs it. `bend` is what was said of it: 1 bows its top to the ground. */
export function galeOf(way: V2, power: number, tree: { tall: number; thick: number; bend?: number; palm?: boolean }): Gale | null {
  if (power < 0.4) return null; const limber = clamp((0.034 * tree.tall) / Math.max(0.01, tree.thick), 0.2, tree.palm ? 1.9 : 1.5), own = (tree.palm ? 0.95 : 0.78) * power * power * limber, said = tree.bend === undefined ? 0 : 2.65 * clamp(tree.bend) * smooth(0.2, 0.65, power);
  return { way, turn: Math.min(2.6, Math.max(own, said)), stream: smooth(0.3, 1, power), over: !!tree.palm };
}
/** The middle line of a trunk that bends: how far over and how high it is at a share of its length, and how far it is turned there. */
const STEPS = 48; interface Rod { over: Float64Array; up: Float64Array; turn: (s: number) => number; tall: number }
export function rod(tall: number, turn: number): Rod { const over = new Float64Array(STEPS + 1), up = new Float64Array(STEPS + 1), at = (s: number): number => turn * Math.min(1.25, Math.max(0, s)) ** 1.35; for (let i = 1; i <= STEPS; i++) { const a = at((i - 0.5) / STEPS); over[i] = over[i - 1] + (Math.sin(a) * tall) / STEPS; up[i] = up[i - 1] + (Math.cos(a) * tall) / STEPS; } return { over, up, turn: at, tall }; }
function along(r: Rod, y: number): [number, number, number] { if (y <= 0) return [0, y, 0]; const s = y / r.tall, a = r.turn(s); if (s >= 1) { const l = y - r.tall; return [r.over[STEPS] + Math.sin(a) * l, r.up[STEPS] + Math.cos(a) * l, a]; } const f = s * STEPS, i = Math.floor(f), t = f - i; return [lerp(r.over[i], r.over[i + 1], t), lerp(r.up[i], r.up[i + 1], t), a]; }

/** A place about the foot of a tree, and which way something looks there, where the wind has put them. */
export function blownTo(p: V3, n: V3 | null, r: Rod, g: Gale, wide: number): void {
  const [wx, wz] = g.way; let u = p[0] * wx + p[2] * wz, v = p[2] * wx - p[0] * wz; const [X, Y, a] = along(r, p[1]), c = Math.cos(a), s = Math.sin(a), q = Math.hypot(u, v), free = g.stream * smooth(0.05, 0.3, q / Math.max(0.1, wide)) * smooth(0.02, 0.2, p[1] / r.tall);
  // Pressed in where it stands against the wind, drawn out behind; what is far out on its boughs gives the most.
  if (free > 0) { const to = g.over ? 0.95 * Math.sqrt(u * u + 0.01 * wide * wide) : u < 0 ? 0.52 * u : 1.22 * u; u = lerp(u, to, free) + 0.16 * free * q; v *= 1 - 0.24 * free; }
  let y = Y - u * s; const over = X + u * c, least = 0.05 * r.tall; if (p[1] > least && y < least) y = least * Math.exp((y - least) / least);
  p[0] = over * wx - v * wz; p[1] = y; p[2] = over * wz + v * wx; if (n) { const nu = n[0] * wx + n[2] * wz, nv = n[2] * wx - n[0] * wz, m = nu * c + n[1] * s; n[1] = n[1] * c - nu * s; n[0] = m * wx - nv * wz; n[2] = m * wz + nv * wx; }
}
/** All of a tree, or as much of a heap as is one, bent about its foot. */
export function sweep(h: Heap, foot: V3, tall: number, wide: number, g: Gale, hangs: Hang[] = [], from = 0, to = h.n): void {
  const r = rod(tall, g.turn), [wx, wz] = g.way, hung = new Uint8Array(Math.max(0, to - from)); for (const q of hangs) hung.fill(1, Math.max(0, q.from - from), Math.max(0, q.to - from));
  h.warp((p, n, i) => { if (hung[i - from]) return; p[0] -= foot[0]; p[1] -= foot[1]; p[2] -= foot[2]; blownTo(p, n, r, g, wide / 2); p[0] += foot[0]; p[1] += foot[1]; p[2] += foot[2]; }, from, to);
  // What hangs goes with the bough it hangs from, and streams: the lower along it, the more nearly level, and no two of them alike.
  for (const [k, q] of hangs.entries()) {
    const at: V3 = [q.at[0] - foot[0], q.at[1] - foot[1], q.at[2] - foot[2]], was: V3 = [...at]; blownTo(at, null, r, g, wide / 2); const own = Math.sin(k * 12.9898) * 0.5 + Math.sin(k * 4.137) * 0.5, most = (0.35 + 1.05 * g.stream) * (1 + 0.16 * own);
    h.warp((p, n) => { const x = p[0] - foot[0] - was[0], y = p[1] - foot[1] - was[1], z = p[2] - foot[2] - was[2], down = Math.max(0, -y), t = down / Math.max(0.3, 0.45 * tall), a = Math.min(1.72, most * (0.72 + 0.42 * smooth(0, 1, t)) + 0.1 * Math.sin(5 * t + k)), s = Math.sin(a), c = Math.cos(a), u = x * wx + z * wz, v = z * wx - x * wz, U = u * c + down * s, Y = Math.max(0, y) - down * c + u * s * 0.4, V = v * 0.8 + 0.05 * down * Math.sin(3 * t + 2.1 * k);
      p[0] = foot[0] + at[0] + U * wx - V * wz; p[1] = Math.max(foot[1] + 0.03 * tall, foot[1] + at[1] + Y); p[2] = foot[2] + at[2] + U * wz + V * wx; const nu = n[0] * wx + n[2] * wz, nv = n[2] * wx - n[0] * wz, m = nu * c - n[1] * s; n[1] = Math.max(-0.2, n[1] * c + nu * s); n[0] = m * wx - nv * wz; n[2] = m * wz + nv * wx; }, q.from, q.to);
  }
}
