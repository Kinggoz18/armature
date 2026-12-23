// The plan of a street, as plan.ts is that of a room. Whoever puts a cart, a person or a stall into a street cannot know where its houses
// stand, nor which way it runs: what would stand in a house goes to the nearest free place on the road or the pavement, a vehicle into a
// lane and along the road, and it is said. With `in` a thing is given its place by the street itself: how far along it, how far across.
import * as THREE from 'three';
import type { V3 } from './bench.ts';
import { spot, held, type Say } from './words.ts';
import { mended, nearest } from '../mend.ts';
import type { Foot, Plan } from './plan.ts';

/** A street in its own frame: x runs along it, z across it; houses stand at negative z, and at positive z too where it has two sides. */
export interface Street {
  name: string; M: THREE.Matrix4; I: THREE.Matrix4; /** Degrees its frame is turned. */ deg: number; half: number; wide: number; pave: number; /** How far from its middle its houses reach. */ deep: number; sides: number; /** It runs away from the viewer, its near end at -half. */ away: boolean;
  /** What a tram runs on, once it is laid. */ rails: { gauge: number; z: number } | null; lay(gauge?: number): { gauge: number; z: number }; /** Where the viewer stands along it, when they stand in it. */ eye: number | null; /** A line from house to house across it, or along its one side. */ across(along: number, y?: number): [V3, V3]; tall: number; /** The names of its houses. */ houses: string[]; /** There is water between its quays, and no road. */ wet?: boolean; /** Made out from houses somebody set down facing each other, and looked at again when there are more. */ guessed?: number;
}
export interface Asked { kind: string; name: string; where: string; size: V3 }
export interface Sited { at: V3; facing?: number }

const DEG = Math.PI / 180, turned = (a: number): number => ((a % 360) + 540) % 360 - 180, round = (v: number): string => (Math.round(v * 100) / 100).toString();
/** What moves along a road, and what keeps to the pavement when it may choose. */
const WHEELED = /^(vehicle|boat)$/, FURNITURE = /^(seat|table|shelf|lamp|potted|basin|bed|thing)$/;

export function townOf(plan: Plan, level: (x: number, z: number) => number) {
  const streets: Street[] = []; let asked = 0;
  /** The street somebody means by a name: with one street, any name that is nothing else. */
  const meant = (x: unknown): Street | null => { if (x === undefined || x === null || x === false) return null; const q = String(typeof x === 'object' && 'name' in (x as object) ? (x as { name: unknown }).name : x).trim(); return streets.find(s => s.name === q) ?? streets.find(s => s.name === nearest(q, streets.map(e => e.name))) ?? null; };
  const local = (s: Street, p: V3): THREE.Vector3 => new THREE.Vector3(p[0], 0, p[2]).applyMatrix4(s.I), world = (s: Street, x: number, z: number): V3 => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(s.M); return [v.x, 0, v.z]; };
  const covers = (s: Street, p: V3, pad = 2): boolean => { const q = local(s, p); return Math.abs(q.x) < s.half + pad && q.z > -s.deep - 0.5 && q.z < (s.sides === 2 ? s.deep + 0.5 : s.wide / 2 + s.pave + 1.5); };
  const foot = (p: Asked, at: V3, facing: number, pad = 0): Foot => ({ name: p.name, kind: p.kind, x: at[0], z: at[2], hw: p.size[0] / 2 + pad, hd: p.size[2] / 2 + pad, yaw: facing * DEG, y0: at[1], y1: at[1] + p.size[1] });
  const hit = (f: Foot): string | null => plan.feet.find(q => q.name !== f.name && q.kind !== 'canal' && !plan.apart(f, q))?.name ?? null;

  /** Where a thing goes that is put into a street, or was put where one of its houses stands. Null when it is nothing to do with one. */
  const sited = (p: Asked, g: Say): Sited | null => {
    const S0 = meant(g.in ?? g.street) ?? (typeof g.on === 'string' ? meant(g.on) : null), given = g.at ?? g.position, placed = given !== undefined && given !== null, { at, high } = spot(`${p.where} at`, given), [W, H, D] = p.size;
    // In the air, or on top of something: not the street's to say. Half its own height is where its middle is.
    if (!S0 && high && at[1] > 0.35 && Math.abs(at[1] - H / 2) > 0.22 * H) return null;
    const S = S0 ?? streets.find(s => covers(s, at)) ?? null, turn = g.facing ?? g.yaw ?? g.rotation, face = typeof turn === 'number' && Number.isFinite(turn) ? turn : undefined; if (!S) return null;
    const q = local(S, at), edge = S.wide / 2, side = held(`${p.where} side`, g.side, -1, 1, 0), wheels = WHEELED.test(p.kind), own = placed && !(S0 && g.along !== undefined), n = asked++, long = wheels ? D : Math.max(W, D);
    let x = own ? q.x : held(`${p.where} along`, g.along, -1, 1, Math.max(-0.7, wheels ? -0.12 + 0.34 * (n % 3) : -0.5 + 0.22 * (n % 5))) * (S.half - long / 2 - 0.4), z = q.z;
    const near = S.eye === null ? -S.half : Math.min(S.eye + (wheels ? 4.5 : 2.2) + long / 2, S.half - long), end = Math.max(near, S.half - long / 2 - 0.2), held0 = (v: number) => Math.max(near, Math.min(end, v)), put = (X: number, Z: number): V3 => { const w = world(S, X, Z); w[1] = p.kind === 'boat' ? at[1] : level(w[0], w[2]); return w; };
    let facing = face, best: { x: number; z: number } | null = null, least = Infinity, why = '';
    if (wheels) {
      // Along the road, whichever end it was nearer to looking at; a little askew is how things are parked.
      const ends = [S.deg - 90, S.deg + 90], want = face ?? (S.away ? ends[0] : ends[1]), way = Math.abs(turned(want - ends[0])) <= Math.abs(turned(want - ends[1])) ? ends[0] : ends[1], askew = turned(want - way); facing = Math.abs(askew) <= 14 ? want : turned(way);
      const room = Math.max(0, edge - W / 2 - 0.14), rail = p.kind === 'vehicle' && S.rails ? S.rails.z : null, lanes = g.side !== undefined && (S0 || !placed) ? [side * room] : S.wide > 2 * W + 0.8 ? [-S.wide / 4, S.wide / 4, 0] : [0], first = own ? z : lanes[0]; const inRoad = own && Math.abs(z) + W / 2 < edge + 0.05 && Math.abs(askew) <= 14 && !(rail !== null && g.rails === true);
      const try1 = (X: number, Z: number, more: number) => { if (X < near - 1e-6 || X > end + 1e-6) return; const cost = Math.abs(X - x) + 1.4 * Math.abs(Z - first) + more; if (cost < least && !hit(foot(p, put(X, Z), facing!, 0.06))) { least = cost; best = { x: X, z: Z }; } };
      if (inRoad) try1(held0(x), z, -9); if (!best) for (const l of g.rails === true && rail !== null ? [rail] : lanes) for (let k = 0; k * 0.25 <= 2 * S.half; k++) for (const e of k ? [1, -1] : [1]) try1(held0(x) + e * k * 0.25, l, l === 0 && lanes.length > 1 ? 0.4 : 0);
      if (own) why = Math.abs(askew) > 14 && face !== undefined ? 'it lay across the road' : '';
    } else {
      // On its feet: anywhere on the road or the pavement, and before a single row anywhere in front of it.
      const lo = -(edge + S.pave), hi = S.sides === 2 ? edge + S.pave : Math.max(edge + S.pave, own ? q.z : 0) + 0.01, a = (facing ?? 0) - S.deg, hw = (Math.abs(Math.cos(a * DEG)) * W + Math.abs(Math.sin(a * DEG)) * D) / 2, hd = (Math.abs(Math.sin(a * DEG)) * W + Math.abs(Math.cos(a * DEG)) * D) / 2; if (!own) z = g.side !== undefined ? (side < 0 ? side * -(lo + hd + 0.12) : side * (hi - hd - 0.12)) : (n % 2 || S.sides === 1 ? 1 : -1) * (edge + S.pave * 0.45 - (S.pave ? 0 : hd + 0.3)) * (S.sides === 1 ? -1 : 1);
      const kerb = FURNITURE.test(p.kind) && H < 1.8 /* a stall under its canvas is set up on the road */ && S.pave >= 1 && g.side === undefined; for (let r = 0; r < 60 && r * 0.2 < least; r++) for (let k = 0; k < (r ? 16 : 1); k++) { const t = (k / 16) * 2 * Math.PI, X = x + Math.sin(t) * r * 0.2, Z = z + Math.cos(t) * r * 0.2; if (X < near - 1e-6 || X > end || Z < lo + hd - 0.02 || Z > hi - hd + 0.02 || (S.wet && Math.abs(Z) < edge + 0.42 + hd)) continue; if (X + hw > S.half + 0.4) continue; const cost = r * 0.2 + (kerb && Math.abs(Z) < edge ? 1.1 : 0); if (cost < least && !hit(foot(p, put(X, Z), facing ?? S.deg, 0.03))) { least = cost; best = { x: X, z: Z }; } }
      // What has a front and was not told where to look has its back to the houses.
      if (facing === undefined && FURNITURE.test(p.kind) && best) facing = turned((best as { z: number }).z <= 0 ? S.deg : S.deg + 180);
    }
    const w0 = put(x, z), met = own ? hit(foot(p, w0, facing ?? 0)) : null, B = best as { x: number; z: number } | null; if (!B) { mended(`${p.where}: there is no free place for it in ${S.name}`); const f: Sited = { at: w0, ...(facing === undefined ? {} : { facing }) }; plan.feet.push(foot(p, w0, facing ?? 0)); return f; }
    const to = put(B.x, B.z), far = Math.hypot(to[0] - at[0], to[2] - at[2]); if (own && (far > 0.3 || why)) mended(`${p.where} at [${round(at[0])}, ${round(at[2])}] ${met ? `stood in ${met}` : why || `was not on the road of ${S.name}`}; it is put on the ${Math.abs(B.z) <= edge ? 'road' : 'pavement'} at [${round(to[0])}, ${round(to[2])}]${wheels ? ', along it' : ''}`);
    plan.feet.push(foot(p, to, facing ?? 0)); return { at: to, ...(facing === undefined ? {} : { facing }) };
  };

  /** A building put into a street: a stall goes where there is room for it, a house that meets the others closes the street at its far end or stands behind it. */
  const housed = (p: Asked, g: Say): Sited | null => {
    const S = meant(g.in ?? g.street) ?? (g.at !== undefined ? streets.find(s => covers(s, spot('', g.at).at)) : null) ?? null; if (!S) return null; const [W, , D] = p.size; if (Math.max(W, D) < Math.min(5.2, S.wide + S.pave * 2)) { const s = sited({ ...p, kind: 'thing', size: [W, p.size[1], D] }, g); plan.feet.pop(); return s; }
    const { at } = spot('', g.at), face = typeof g.facing === 'number' ? g.facing : undefined, met = g.at === undefined ? S.name : hit(foot(p, at, face ?? 0)); if (!met) return null; const far = world(S, S.half + D / 2 + 1.2, 0), to: V3 = [far[0], at[1], far[2]], facing = turned(S.deg - 90); if (hit(foot(p, to, facing))) return null; mended(`${p.where} ${g.at === undefined ? 'has no place of its own' : `stood in ${met}`}; it closes ${S.name} at its far end, at [${round(to[0])}, ${round(to[2])}]`); return { at: to, facing };
  };

  /** A line laid through the houses of a street is cut off where it meets them: the longest stretch outside them is kept. */
  const clear = (where: string, pts: V3[]): V3[] | null => {
    if (!streets.length || pts.length < 2) return null; const row = plan.feet.filter(f => f.kind === 'building' && streets.some(s => s.houses.includes(f.name))), within = (x: number, z: number): Foot | undefined => row.find(f => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw); return Math.abs(dx * c - dz * s) < f.hw - 0.05 && Math.abs(dx * s + dz * c) < f.hd - 0.05; });
    const runs: { p: V3[]; l: number }[] = []; let run: V3[] = [], l = 0, met = ''; const close = () => { if (run.length > 1) runs.push({ p: run, l }); run = []; l = 0; };
    for (let i = 0; i + 1 < pts.length; i++) { const A = pts[i], C = pts[i + 1], L = Math.hypot(C[0] - A[0], C[2] - A[2]), n = Math.max(1, Math.ceil(L / 0.25)); let last: V3 | null = null; for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, p: V3 = [A[0] + (C[0] - A[0]) * t, A[1] + (C[1] - A[1]) * t, A[2] + (C[2] - A[2]) * t], f = within(p[0], p[2]); if (f) { met ||= f.name; if (last && run.length && run[run.length - 1] !== last) run.push(last); close(); last = null; continue; } if (!run.length) run.push(p); else l += L / n; last = p; } if (last && run.length && run[run.length - 1] !== last) run.push(last); }
    close(); if (!met) return null; const keep = runs.sort((a, b) => b.l - a.l)[0]; if (!keep || keep.l < 0.8) { mended(`${where} runs through ${met} from end to end; it is left where it is`); return null; } mended(`${where} ran through ${met}; it ends where it meets the houses`); return keep.p;
  };
  /** Two rows of houses that face each other make a street, whoever set them down one by one: the way between their fronts, as long as they are. */
  const guess = (): void => {
    const own = streets.findIndex(s => s.guessed !== undefined), all = plan.feet.filter(f => f.kind === 'building' && Math.max(f.hw, f.hd) > 1.8); if ((streets.length && own < 0) || all.length < 4 || (own >= 0 && streets[own].guessed === all.length)) return; let best: { yaw: number; f: Foot[]; b: Foot[]; mid: number; wide: number } | null = null;
    for (const o of all) { const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw), face = (f: Foot) => f.x * nx + f.z * nz, alike = (f: Foot, a: number) => Math.cos(f.yaw - o.yaw - a) > 0.96, a = all.filter(f => alike(f, 0) && Math.abs(face(f) + f.hd - face(o) - o.hd) < 1.6), front = Math.max(...a.map(f => face(f) + f.hd)), b = all.filter(f => alike(f, Math.PI) && face(f) - f.hd - front > 1.6 && face(f) - f.hd - front < 16), back = Math.min(...b.map(f => face(f) - f.hd)), same = b.filter(f => face(f) - f.hd - back < 1.6); if (a.length < 2 || same.length < 2) continue; if (!best || a.length + same.length > best.f.length + best.b.length) best = { yaw: o.yaw, f: a, b: same, mid: (front + back) / 2, wide: back - front }; }
    if (!best) return; const B = best as { yaw: number; f: Foot[]; b: Foot[]; mid: number; wide: number }, tx = Math.cos(B.yaw), tz = -Math.sin(B.yaw), run = [...B.f, ...B.b].flatMap(f => { const m = f.x * tx + f.z * tz; return [m - f.hw, m + f.hw]; }), lo = Math.min(...run), hi = Math.max(...run), c = (lo + hi) / 2, half = (hi - lo) / 2 + 2, nx = Math.sin(B.yaw), nz = Math.cos(B.yaw), O = [tx * c + nx * B.mid, tz * c + nz * B.mid];
    // Its near end is the one towards the viewer, at +z, or on the left where it runs across.
    const flip = tz > 0.3 || (Math.abs(tz) <= 0.3 && tx < 0), yaw = B.yaw + (flip ? Math.PI : 0), M = new THREE.Matrix4().makeRotationY(yaw).setPosition(O[0], 0, O[1]), away = Math.abs(tz) > 0.7, top = Math.min(...[...B.f, ...B.b].map(f => f.y1 - Math.max(0, f.y0 + 3))), at = (x: number, z: number, y: number): V3 => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z]; };
    const S: Street = { name: 'the street', M, I: M.clone().invert(), deg: (yaw * 180) / Math.PI, half, wide: Math.max(1.6, B.wide - 0.5), pave: 0.2, deep: B.wide / 2 + 2 * Math.max(...[...B.f, ...B.b].map(f => f.hd)), sides: 2, away, rails: null, lay: () => (S.rails ??= { gauge: 1.2, z: 0 }), eye: null, tall: top, houses: [...B.f, ...B.b].map(f => f.name), guessed: all.length, across: (along, y) => { const x = along * (half - 3), Y = y ?? Math.min(top - 1, 5); return [at(x, -B.wide / 2, Y), at(x, B.wide / 2, Y)]; } }; if (own >= 0) streets.splice(own, 1); streets.push(S);
  };
  return { streets, meant, covers, sited, housed, clear, local, world, guess };
}
export type Town = ReturnType<typeof townOf>;
