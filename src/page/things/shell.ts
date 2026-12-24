// A thin curved piece of any outline, for all that is neither turned, nor a box, nor cloth: the valve of a mussel, a petal, a leaf, a feather, the bowl of
// a spoon, a shield, a visor, a fin, a roof tile, the back of a beetle made of tin. It is said by its outline, how deep it bulges and what runs over it, and
// stands on its foot with its face to the front, as a page does; tilt, turn and lay put it any other way.
import * as THREE from 'three';
import { madeOf, type Bench } from './joined.ts';
import { clamp, ease, grid, mix, type V2, type V3 } from './mesh.ts';
import { pair } from './maker.ts';

const TAU = Math.PI * 2;
/** How far each outline reaches to the left and the right of its middle, at a share of its height: from its foot to its tip. */
const WIDE: Record<string, (t: number) => number> = {
  oval: t => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)),
  // From a narrow hinge out to a broad round edge.
  fan: t => (t < 0.62 ? mix(0.2, 1, Math.sin((Math.PI / 2) * (t / 0.62)) ** 1.15) : Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2.3))),
  leaf: t => clamp(Math.sin(Math.PI * t ** 0.72), 0, 1) ** 0.92,
  petal: t => (t < 0.66 ? mix(0.14, 1, ease(0, 0.66, t)) : Math.sqrt(Math.max(0, 1 - ((t - 0.66) / 0.34) ** 2))),
  drop: t => (t < 0.36 ? Math.sqrt(Math.max(0, 1 - ((0.36 - t) / 0.36) ** 2)) : Math.cos((Math.PI / 2) * ((t - 0.36) / 0.64)) ** 1.25),
  shield: t => (t > 0.5 ? mix(1, 0.94, ease(0.5, 1, t)) : Math.sin((Math.PI / 2) * (t / 0.5)) ** 0.8),
  square: () => 1,
  feather: t => clamp(Math.sin(Math.PI * t ** 0.5), 0, 1) ** 0.7,
  kite: t => (t < 0.64 ? t / 0.64 : (1 - t) / 0.36),
};
WIDE.round = WIDE.oval; WIDE.spoon = WIDE.oval; WIDE.scallop = WIDE.fan; WIDE.teardrop = WIDE.drop; WIDE.blade = WIDE.leaf; WIDE.rect = WIDE.square; WIDE.tile = WIDE.square;

/** Left and right of an outline given by its points, at each height; both as shares of half its width. */
function sides(line: V2[]): { of: (t: number) => V2; w: number; h: number } {
  const x0 = Math.min(...line.map(p => p[0])), x1 = Math.max(...line.map(p => p[0])), y0 = Math.min(...line.map(p => p[1])), y1 = Math.max(...line.map(p => p[1])), mid = (x0 + x1) / 2, half = (x1 - x0) / 2 || 1, H = y1 - y0 || 1;
  return { w: x1 - x0, h: H, of: t => { const y = y0 + clamp(t, 0.002, 0.998) * H, cuts: number[] = []; for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length]; if (a[1] === b[1] || (a[1] - y) * (b[1] - y) > 0) continue; cuts.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); } if (cuts.length < 2) return [0, 0]; return [(Math.min(...cuts) - mid) / half, (Math.max(...cuts) - mid) / half]; } };
}

export function shell(bench: Bench): void {
  // Three numbers of a thing so thin say as well how thick it is and how it lies: the one that is least.
  const { q, m, id } = bench, z3 = (Array.isArray(q.raw('size')) ? q.raw('size') as unknown[] : []).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).map(Math.abs), least = z3.length > 2 ? z3.indexOf(Math.min(...z3)) : -1, s = madeOf(bench, { leaf: 'leaf', petal: 'matt #df8aa8', feather: 'matt #d9d2c4', shield: 'steel', spoon: 'steel' }[String(q.raw('shape') ?? '')] ?? 'shell'), given = q.points('outline', 2) as V2[], own = given.length > 2 ? sides(given) : null, S = least === 1 ? [z3[0], z3[2]] : least === 0 ? [z3[2], z3[1]] : pair(q.raw('size') ?? q.raw('width'), [m.size * 0.5, m.size * 0.5]), W = Math.abs(q.num('width', 0.0003, 60, S[0])), H = Math.abs(q.num('height', 0.0003, 60, own && !Array.isArray(q.raw('size')) ? (W * own.h) / own.w : S[1])), word = q.word('shape', Object.keys(WIDE), 'oval'), wide = WIDE[word] ?? WIDE.oval;
  // Hollow to the front, or standing out to it: the same number with another sign.
  const share = (k: string): number => { const v = q.raw(k); return v === true ? 0.3 : typeof v === 'number' && Number.isFinite(v) ? (Math.abs(v) <= 1.5 && Math.abs(v) * Math.min(W, H) > 1e-6 ? clamp(v, -1.5, 1.5) : 0.3) : 0; }, D = (share('bulge') - share('deep')) * Math.min(W, H), full = q.num('full', 0.2, 2, 0.6);
  const ribs = q.num('ribs', 0, 80, 0), rings = q.num('rings', 0, 60, 0), rough = q.num('relief', 0, 1, 0.5), curl = (q.num('curl', -400, 400, 0) * Math.PI) / 180, fold = Math.tan((q.num('fold', -80, 80, 0) * Math.PI) / 180), edge = q.word('edge', ['plain', 'wavy', 'scalloped', 'toothed', 'torn'], ribs > 3 && (word === 'fan' || word === 'scallop') ? 'scalloped' : 'plain'), twist = (q.num('twist', -360, 360, 0) * Math.PI) / 180, t0 = q.num('thick', 0.00002, 1, least >= 0 ? clamp(z3[least], 0.00005, 0.3 * Math.min(W, H)) : clamp(Math.min(W, H) * 0.018, 0.0003, 0.02)), seed = m.rnd() * 9;
  // One of many is made of fewer pieces: sixteen feathers of twenty thousand each are no feathers any more.
  const each = ['around', 'row', 'rows', 'copies'].reduce((a, k) => a * (typeof q.o[k] === 'number' ? Math.max(1, q.o[k] as number) : 1), 1), fine = each > 40 ? 0.34 : each > 9 ? 0.5 : 1;
  const R = Math.round(Math.max(26, rings ? Math.min(120, Math.round(rings * 6)) : 0, curl ? 40 : 0) * fine), C = Math.round(Math.max(24, Math.min(180, Math.round(Math.max(ribs * (fine < 1 ? 4 : 6), edge === 'plain' ? 0 : 72)))) * (ribs && fine < 1 ? 1 : fine)), deepRib = (0.028 * Math.min(W, H) * rough * 2 * 9) / Math.max(9, ribs, 1), deepRing = (0.012 * Math.min(W, H) * rough * 2 * 8) / Math.max(8, rings);
  // Its spine from the foot to the tip, bent by its curl; and across it from edge to edge.
  const spine: { y: number; z: number; a: number }[] = []; { let y = 0, z = 0; const n = 200; for (let i = 0; i <= n; i++) { const a = curl * (i / n) ** 1.6; spine.push({ y, z, a }); y += (Math.cos(a) * H) / n; z += (Math.sin(a) * H) / n; } }
  const point = (t: number, u: number): V3 => {
    // Near the edge what runs along it moves it out and in.
    const [l, r] = own ? own.of(t) : [-wide(clamp(t, 0.0005, 0.9995)), wide(clamp(t, 0.0005, 0.9995))], x0 = mix(l, r, (u + 1) / 2), rim = Math.max(Math.abs(u), Math.abs(2 * t - 1)), out = ease(0.72, 1, rim), along = u * (ribs || 9) * 0.5, k = edge === 'scalloped' ? 0.028 * Math.cos(TAU * along) : edge === 'toothed' ? 0.03 * (2 * Math.abs(((along * 2 + t * 14 + 100) % 1) - 0.5) - 0.5) : edge === 'torn' ? 0.03 * Math.sin(u * 23 + seed) * Math.sin(t * 31 + seed) + 0.02 * Math.sin(u * 51 + t * 67) : 0, x = (x0 * (1 + k * out) * W) / 2, tt = t + (edge === 'scalloped' || edge === 'torn' ? k * out * ease(0.4, 1, t) : 0);
    const hill = (1 - u * u) ** full * Math.max(0, Math.sin(Math.PI * clamp(own || word === 'fan' ? t ** 0.8 : t, 0, 1))) ** (full * 0.9), wave = edge === 'wavy' ? 0.05 * Math.min(W, H) * out * Math.sin(u * 9 + t * 15 + seed) : 0, rib = ribs ? deepRib * Math.cos(TAU * along) * ease(0, 0.35, t) * (1 - 0.5 * ease(0.93, 1, Math.abs(u))) : 0, grow = rings ? deepRing * Math.cos(TAU * rings * Math.hypot(u * wide(clamp(t, 0.01, 0.99)) * 0.5, t)) : 0;
    const z = D * hill + (D < 0 ? -1 : 1) * (rib + grow) + wave + Math.abs(x) * fold, f = clamp(tt, 0, 1.06) * 200, i = Math.min(199, Math.floor(f)), a = spine[i], b = spine[Math.min(200, i + 1)], y1 = mix(a.y, b.y, f - i), z1 = mix(a.z, b.z, f - i), n = mix(a.a, b.a, f - i), tw = twist * t, xx = x * Math.cos(tw) - z * Math.sin(tw), zz = x * Math.sin(tw) + z * Math.cos(tw);
    return [xx, y1 - Math.sin(n) * zz, z1 + Math.cos(n) * zz];
  };
  const rows = Array.from({ length: R + 1 }, (_, i) => { const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / R); return Array.from({ length: C + 1 }, (_, j) => point(t, Math.sin((Math.PI / 2) * (2 * (j / C) - 1) * 0.94) / Math.sin((Math.PI / 2) * 0.94))); });
  const low = Math.min(...rows.flat().map(p => p[2])) - Math.min(t0, 0.3 * Math.min(W, H));
  // Flat, it lies with its back on what it is on, its foot down on a wall and to the front on a table: a shield that hangs, a leaf that has fallen.
  const M = q.yes('flat', least === 1) ? bench.M.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -H / 2, -low)) : least === 0 ? bench.M.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)) : bench.M;
  const body = m.carrier(id, M, false, () => m.lay(grid(rows, { thick: Math.min(t0, 0.3 * Math.min(W, H)), flip: false }), s, M)); body.stuff = s;
  m.spot(id, new THREE.Vector3(...point(0.5, 0)).applyMatrix4(M));
}
