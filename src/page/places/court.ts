// The lines on the floor of a hall where people play: of one game, laid out in its real measures and made smaller only where the hall is. The length of the field
// runs from the viewer to the far wall, or across where the hall is wider than it is deep. They are paint, and lie on the boards without a thickness.
import * as THREE from 'three';
import { type Bench, type Paint, type RGB, type V2 } from './bench.ts';
import { own } from './skins.ts';

export const GAMES = ['basketball', 'badminton', 'volleyball', 'handball', 'tennis'] as const; export type Game = (typeof GAMES)[number];
export const GAMES_LIKE: Record<string, Game> = { court: 'basketball', markings: 'basketball', sport: 'basketball', sports: 'basketball', gym: 'basketball', netball: 'basketball', true: 'basketball', futsal: 'handball', football: 'handball', soccer: 'handball', 'five-a-side': 'handball', squash: 'badminton' };
/** Length and width of the field, and how much is kept free round it. */
const SIZE: Record<Game, [number, number, number]> = { basketball: [28, 15, 1], badminton: [13.4, 6.1, 1], volleyball: [18, 9, 1.4], handball: [40, 20, 1], tennis: [23.77, 10.97, 1.6] };
/** Paint on a floor: a skin of no thickness that is drawn over what it lies on. */
export const LINES = (): string => own('court-line', () => new THREE.MeshStandardMaterial({ roughness: 0.42, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

/** The field in a hall w wide and d deep. Where its hoops or goals stand: how far from the middle along its length, and whether it runs across. */
export function court(b: Bench, game: Game, w: number, d: number, c: RGB): { end: number; across: boolean; k: number } {
  const [L, B, keep] = SIZE[game], across = w > d * 1.15, long = (across ? w : d) - 2 * keep * 0.8, broad = (across ? d : w) - 2 * keep * 0.8, k = Math.min(1, long / L, broad / B), wide = Math.max(0.035, 0.05 * Math.sqrt(k)), P: Paint = { skin: LINES(), c, vary: 0 }, y = 0.0012;
  // Along its length is s, across it t.
  const at = (s: number, t: number): [number, number, number] => (across ? [s * k, y, t * k] : [t * k, y, s * k]), strip = (a: V2, e: V2, h = wide): void => { const [ax, , az] = at(...a), [ex, , ez] = at(...e), l = Math.hypot(ex - ax, ez - az) || 1, nx = (-(ez - az) / l) * h * 0.5, nz = ((ex - ax) / l) * h * 0.5, tx = ((ex - ax) / l) * h * 0.5, tz = ((ez - az) / l) * h * 0.5; b.quad(P, [ax - tx + nx, y, az - tz + nz], [ex + tx + nx, y, ez + tz + nz], [ex + tx - nx, y, ez + tz - nz], [ax - tx - nx, y, az - tz - nz], undefined, { n: [0, 1, 0] }); }, box = (s0: number, s1: number, t0: number, t1: number): void => { strip([s0, t0], [s1, t0]); strip([s1, t0], [s1, t1]); strip([s1, t1], [s0, t1]); strip([s0, t1], [s0, t0]); };
  const arc = (s: number, t: number, r: number, a0: number, a1: number): void => { const n = Math.max(8, Math.round(Math.abs(a1 - a0) * r * 1.6)); for (let i = 0; i < n; i++) { const p = (q: number): V2 => { const a = a0 + ((a1 - a0) * q) / n; return [s + Math.cos(a) * r, t + Math.sin(a) * r]; }; strip(p(i), p(i + 1), wide * 0.98); } };
  box(-L / 2, L / 2, -B / 2, B / 2); if (game === 'tennis') { box(-L / 2, L / 2, -4.115, 4.115); for (const e of [-1, 1]) strip([e * 6.4, -4.115], [e * 6.4, 4.115]); strip([-6.4, 0], [6.4, 0]); }
  else if (game === 'badminton') { for (const e of [-1, 1]) { strip([e * 1.98, -B / 2], [e * 1.98, B / 2]); strip([e * 5.94, -B / 2], [e * 5.94, B / 2]); strip([e * 1.98, 0], [(e * L) / 2, 0]); strip([-L / 2, e * 2.59], [L / 2, e * 2.59]); } }
  else { strip([0, -B / 2], [0, B / 2]); if (game === 'volleyball') for (const e of [-1, 1]) strip([e * 3, -B / 2], [e * 3, B / 2]); }
  if (game === 'basketball') { arc(0, 0, 1.8, 0, 2 * Math.PI); for (const e of [-1, 1]) { const s = (e * L) / 2, hoopAt = e * (L / 2 - 1.575), t0 = 6.6, r = 6.75, a = Math.asin(t0 / r), m = e > 0 ? Math.PI : 0; box(s, s - e * 5.8, -2.45, 2.45); arc(s - e * 5.8, 0, 1.8, m - Math.PI / 2, m + Math.PI / 2); for (const q of [-1, 1]) strip([s, q * t0], [hoopAt - e * Math.cos(a) * r, q * t0]); arc(hoopAt, 0, r, m - a, m + a); } }
  if (game === 'handball') { arc(0, 0, 1.5, 0, 2 * Math.PI); for (const e of [-1, 1]) { const s = (e * L) / 2, m = e > 0 ? Math.PI : 0; for (const q of [-1, 1]) arc(s, q * 1.5, 6, m, m - q * e * (Math.PI / 2)); strip([s - e * 6, -1.5], [s - e * 6, 1.5]); strip([s - e * 7, -0.5], [s - e * 7, 0.5]); } }
  return { end: (L / 2) * k, across, k };
}
