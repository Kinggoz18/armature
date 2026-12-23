// A house up in a tree. The trunk is measured as it was grown, so that the floor is cut round it and the props meet it: boards on beams that hold the trunk between
// them, props from the foot of the trunk to the far edge, a rail of sticks, a ladder that hangs from the edge. And the tree makes room: leaves and twigs go where the
// house stands and where one looks at it, larger boughs stay and go through it.
import * as THREE from 'three';
import { mix, rgb, type Bench, type Paint, type V2, type V3 } from './bench.ts';
import type { Paints } from './openings.ts';

/** A trunk above its foot: its middle and how thick it is at a height, and how high its first large bough leaves it. */
export interface Trunk { at: (y: number) => { x: number; z: number; r: number }; fork: number }
/** Which piece each corner of a mesh belongs to: a tree is many pieces in one mesh, none of them joined to another. */
function pieces(g: THREE.BufferGeometry): Int32Array {
  const n = g.attributes.position.count, up = new Int32Array(n), ix = g.index; for (let i = 0; i < n; i++) up[i] = i;
  const find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  if (ix) for (let i = 0; i + 2 < ix.count; i += 3) { const a = find(ix.getX(i)); up[find(ix.getX(i + 1))] = a; up[find(ix.getX(i + 2))] = a; } for (let i = 0; i < n; i++) up[i] = find(i); return up;
}
/** The trunk of a tree from the mesh of its wood, about the foot it was grown from. */
export function trunkOf(wood: THREE.Mesh): Trunk | null {
  const p = wood.geometry.attributes.position, of = pieces(wood.geometry), all = new Map<number, { n: number; low: number; high: number; near: number; at: number; wide: number }>(); if (!p) return null;
  for (let i = 0; i < p.count; i++) { const k = of[i], q = all.get(k) ?? { n: 0, low: Infinity, high: -Infinity, near: Infinity, at: 0, wide: 0 }, y = p.getY(i), d = Math.hypot(p.getX(i), p.getZ(i)); q.n++; q.low = Math.min(q.low, y); q.high = Math.max(q.high, y); q.wide = Math.max(q.wide, d); if (d < q.near) { q.near = d; q.at = y; } all.set(k, q); }
  let stem = -1; for (const [k, q] of all) if (q.low < 0.6 && (stem < 0 || q.n > all.get(stem)!.n)) stem = k; if (stem < 0) return null;
  const S = all.get(stem)!, step = 0.25, m = Math.max(1, Math.ceil((S.high - Math.min(0, S.low)) / step)), y0 = Math.min(0, S.low), bin = Array.from({ length: m + 1 }, () => ({ x: 0, z: 0, n: 0, r: 0 })), which = (y: number) => Math.max(0, Math.min(m, Math.floor((y - y0) / step)));
  for (let i = 0; i < p.count; i++) if (of[i] === stem) { const e = bin[which(p.getY(i))]; e.x += p.getX(i); e.z += p.getZ(i); e.n++; } for (const e of bin) if (e.n) { e.x /= e.n; e.z /= e.n; }
  for (let i = 0; i < p.count; i++) if (of[i] === stem) { const e = bin[which(p.getY(i))]; e.r += Math.hypot(p.getX(i) - e.x, p.getZ(i) - e.z) / e.n; }
  const full = bin.map((e, i) => ({ ...e, y: y0 + (i + 0.5) * step })).filter(e => e.n > 3), at = (y: number) => { let a = full[0], c = full[full.length - 1]; for (const e of full) { if (e.y <= y) a = e; if (e.y >= y) { c = e; break; } } const t = c.y > a.y ? Math.max(0, Math.min(1, (y - a.y) / (c.y - a.y))) : 0; return { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, r: a.r + (c.r - a.r) * t }; };
  let fork = S.high * 0.6; for (const [k, q] of all) if (k !== stem && q.near < 1.4 && q.wide > 1.8 && q.at > 1) fork = Math.min(fork, q.at); return full.length ? { at, fork } : null;
}
/** Takes out of a mesh the pieces of which more than `share` is where `gone` says, unless they are longer than `large`: a leaf goes whole, a bough that only passes stays. */
export function pruned(mesh: THREE.Mesh, gone: (x: number, y: number, z: number) => boolean, share: number, large = Infinity): number {
  const g = mesh.geometry, p = g.attributes.position, ix = g.index; if (!p || !ix) return 0; mesh.updateMatrixWorld(true); const of = pieces(g), v = new THREE.Vector3(), n = new Map<number, [number, number, number, number, number, number, number, number]>();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); const q = n.get(of[i]) ?? [0, 0, Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; q[0]++; if (gone(v.x, v.y, v.z)) q[1]++; q[2] = Math.min(q[2], v.x); q[3] = Math.min(q[3], v.y); q[4] = Math.min(q[4], v.z); q[5] = Math.max(q[5], v.x); q[6] = Math.max(q[6], v.y); q[7] = Math.max(q[7], v.z); n.set(of[i], q); }
  const out = new Set<number>(); for (const [k, q] of n) if (q[1] / q[0] > share && Math.hypot(q[5] - q[2], q[6] - q[3], q[7] - q[4]) < large) out.add(k); if (!out.size) return 0;
  const kept: number[] = []; for (let i = 0; i + 2 < ix.count; i += 3) { const a = ix.getX(i); if (!out.has(of[a])) kept.push(a, ix.getX(i + 1), ix.getX(i + 2)); } g.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(kept, 1) : new THREE.Uint16BufferAttribute(kept, 1)); return out.size;
}

export interface Deck { /** Its edges: left, right, back, front. */ x0: number; x1: number; z0: number; z1: number; /** Where the ladder comes up: its middle along the front. */ gap: number }
/** Where the floor of a house w by d in a tree ends, whose trunk is at t: about it, and out to the front. */
export const deckOf = (w: number, d: number, front: number, t: { x: number; z: number; r: number }, door: number): Deck => { const x0 = Math.min(-w / 2 - 0.2, t.x - t.r - 0.5), x1 = Math.max(w / 2 + 0.2, t.x + t.r + 0.5); return { x0, x1, z0: Math.min(-d / 2 - 0.2, t.z - t.r - 0.5), z1: front, gap: Math.max(x0 + 0.7, Math.min(x1 - 0.7, door)) }; };
const woods = (S: Paints): { W: Paint; board: Paint; stick: Paint; rope: Paint } => { const W: Paint = { skin: 'bare', c: mix(S.timber.c, rgb('#85705a'), 0.55), vary: 0.14, grime: 0.12 }; return { W, board: { ...W, c: mix(W.c, rgb('#a8957a'), 0.4), vary: 0.24 }, stick: { ...W, c: mix(W.c, rgb('#6d5a45'), 0.5), vary: 0.22 }, rope: { skin: 'linen', c: rgb('#b39c74'), vary: 0.06 } }; };
/** The floor of a house in a tree, `up` above the ground, made about the middle of the house, which looks to +z. */
export function treeDeck(b: Bench, o: { w: number; d: number; up: number; deck: Deck; trunk: Trunk; S: Paints; ground: (x: number, z: number) => number }): void {
  const { up, trunk: T, deck: K } = o, { W, board, stick, rope } = woods(o.S), t = T.at(up), hole = t.r + 0.055, mid = (K.x0 + K.x1) / 2, wide = K.x1 - K.x0, cut = (d: number): number => (d < hole ? Math.sqrt(hole * hole - d * d) : 0);
  // Boards across, each a little longer or shorter than the next, cut where the trunk goes through.
  const n = Math.max(6, Math.round((K.z1 - K.z0) / 0.156)), p = (K.z1 - K.z0) / n, lay = (x0: number, x1: number, z: number): void => { if (x1 - x0 > 0.06) b.box(board, (x0 + x1) / 2, up - 0.031, z, x1 - x0, 0.034, p - 0.009, { r: 0.004, grain: 0 }); };
  for (let i = 0; i < n; i++) { const z = K.z0 + (i + 0.5) * p, c = cut(Math.max(0, Math.abs(z - t.z) - p / 2)), a = K.x0 - b.any(0, 0.05), e = K.x1 + b.any(0, 0.05); if (c) { lay(a, t.x - c, z); lay(t.x + c, e, z); } else lay(a, e, z); }
  // What carries them: joists, and beams across that hold the trunk between them.
  const m = Math.max(3, Math.ceil(wide / 0.6)); for (let i = 0; i <= m; i++) { const x = K.x0 + 0.07 + ((wide - 0.14) * i) / m, c = cut(Math.abs(x - t.x)), run = (z0: number, z1: number): void => { if (z1 - z0 > 0.1) b.box(W, x, up - 0.118, (z0 + z1) / 2, 0.05, 0.14, z1 - z0, { r: 0.004, grain: 2 }); }; if (c) { run(K.z0 + 0.03, t.z - c - 0.02); run(t.z + c + 0.02, K.z1 - 0.03); } else run(K.z0 + 0.03, K.z1 - 0.03); }
  const yb = up - 0.295, near = t.z + t.r + 0.035, behind = t.z - t.r - 0.035, far = K.z1 - 0.42, beams = [...(behind > K.z0 + 0.05 ? [behind] : []), near, ...(far - near > 2.6 ? [(near + far) / 2] : []), far]; for (const z of beams) b.box(W, mid, yb, z, wide + 0.18, 0.22, 0.11, { r: 0.008, grain: 0 });
  for (const [z, s] of [[near, 1], [behind, -1]]) if (z > K.z0) { b.box(o.S.iron, t.x, yb, z + s * 0.06, 0.3, 0.13, 0.012, { r: 0.003 }); for (const e of [-1, 1]) b.lathe(o.S.iron, [[0.017, 0], [0.017, 0.012], [0.011, 0.018], [0, 0.018]], { at: [t.x + e * 0.1, yb, z + s * 0.066], axis: [0, 0, s], seg: 6 }); }
  // Props from the trunk to the beams; where they would lie too flat, the far edge stands on two poles.
  const prop = (x: number, z: number, y: number, thick = 0.12): void => { const q = T.at(y), dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz) || 1; b.beam(W, [q.x + (dx / l) * q.r * 0.86, y, q.z + (dz / l) * q.r * 0.86], [x, yb - 0.07, z], thick, thick * 1.15, { r: 0.01 }); }, reach = Math.hypot(far - t.z, wide * 0.3), low = Math.max(0.55, up - 0.4 - reach * 0.7), flat = (up - 0.4 - low) / reach < 0.3, foot = (x: number, z: number) => Math.max(0.55, up - 0.4 - Math.hypot(x - t.x, z - t.z) * 0.95);
  for (const x of [K.x0 + 0.25, K.x1 - 0.25]) { if (Math.abs(x - t.x) > t.r + 0.5) prop(x, near, foot(x, near)); if (behind > K.z0 && Math.abs(x - t.x) > t.r + 0.5) prop(x, behind, foot(x, behind), 0.1); }
  for (const s of [-1, 1]) { const x = mid + s * wide * 0.32; if (!flat) prop(x, far, low, 0.13); else { const X = mid + s * (wide / 2 - 0.2), g = o.ground(X + s * 0.18, far + 0.12); b.tube(stick, [[X + s * 0.18, g - 0.12, far + 0.12], [X + s * 0.07, (g + yb) / 2, far + 0.03], [X, yb - 0.1, far]], [0.095, 0.085, 0.075], { sides: 11 }); b.box({ ...o.S.stone, vary: 0.1 }, X + s * 0.18, g + 0.03, far + 0.12, 0.42, 0.2, 0.38, { r: 0.05 }); } }
  // Rope wound round the trunk where the props leave it.
  for (const y of new Set([flat ? 0 : low + 0.12, foot(K.x1 - 0.25, near) + 0.1])) if (y > 0.3) for (let i = 0; i < 4; i++) { const q = T.at(y + i * 0.035), r = q.r * 1.03 + 0.012, k = 22; b.tube(rope, Array.from({ length: k }, (_, j): V3 => { const a = (j / k) * 2 * Math.PI; return [q.x + Math.sin(a) * r, y + i * 0.035 + 0.008 * Math.sin(a * 2 + i), q.z + Math.cos(a) * r]; }), 0.017, { sides: 6, closed: true, steps: k }); }
  // A rail of sticks, as they were cut, round what of it is not the house's wall.
  const H = 0.96, stood = new Set<string>(), post = (x: number, z: number): void => { const k = `${Math.round(x * 20)},${Math.round(z * 20)}`; if (stood.has(k)) return; stood.add(k); const h = H + b.any(0.03, 0.12); b.lathe(stick, [[0.047, -0.26], [0.044, h * 0.5], [0.041, h - 0.015], [0.03, h], [0, h + 0.006]], { at: [x, up, z], seg: 10 }); };
  const rail = (a: V2, c: V2): void => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.25) return; const k = Math.max(1, Math.round(L / 1.35)), at = (u: number, y: number, w = 0): V3 => [a[0] + (c[0] - a[0]) * u - ((c[1] - a[1]) / L) * w, up + y, a[1] + (c[1] - a[1]) * u + ((c[0] - a[0]) / L) * w], bent = (y: number, r: number): void => { const m1 = Math.max(2, Math.round(L / 0.5)); b.tube(stick, Array.from({ length: m1 + 1 }, (_, i) => at(i / m1, y + (i && i < m1 ? b.any(-0.018, 0.018) : 0), i && i < m1 ? b.any(-0.01, 0.01) : 0)), [r, r * 0.86], { sides: 8 }); }; for (let i = 0; i <= k; i++) { const q = at(i / k, 0); post(q[0], q[2]); } bent(H - 0.03, 0.033); bent(0.13, 0.026);
    const s = Math.max(2, Math.round(L / 0.15)); for (let i = 1; i < s; i++) { const u = (i + b.any(-0.16, 0.16)) / s; if (Array.from({ length: k + 1 }, (_, j) => Math.abs(j / k - u) * L).some(e => e < 0.075)) continue; const r = b.any(0.0105, 0.017), v = u + b.any(-0.03, 0.03) / L; b.tube(stick, [at(u, 0.12), at((u + v) / 2, H * 0.55, b.any(-0.014, 0.014)), at(v, H - 0.03)], [r, r * 0.8], { sides: 5 }); } };
  const zf = K.z1 - 0.07, wall = o.d / 2 + 0.06, back = -o.d / 2 - 0.05, l0 = K.x0 + 0.07, r0 = K.x1 - 0.07, besideL = t.x < -o.w / 2, besideR = t.x > o.w / 2, rear = K.z0 + 0.07, behindIt = K.z0 < -o.d / 2 - 0.3;
  rail([l0, zf], [K.gap - 0.36, zf]); rail([K.gap + 0.36, zf], [r0, zf]);
  for (const [x, side] of [[l0, besideL], [r0, besideR]] as [number, boolean][]) { if (side) rail([x, zf], [x, rear]); else { rail([x, zf], [x, wall]); if (behindIt) rail([x, back], [x, rear]); } }
  if (behindIt) rail([l0, rear], [r0, rear]); else { if (besideL) rail([l0, rear], [-o.w / 2 - 0.05, rear]); if (besideR) rail([r0, rear], [o.w / 2 + 0.05, rear]); }
}
/** A ladder of rope that hangs from an edge `up` above the ground: made about the edge's middle at the ground, one climbs it from +z. */
export function ropeLadder(b: Bench, S: Paints, up: number, ground: (x: number, z: number) => number): void {
  const { stick, rope } = woods(S), w = 0.19, g = ground(0, 0.3), H = up - g, sway = b.any(-0.05, 0.05), hang = (s: number, y: number): V3 => { const t = Math.max(0, Math.min(1, (up - 0.05 - y) / H)); return [s * w + sway * Math.sin(t * 2.6) * t, y, 0.05 + 0.2 * t * t + 0.025 * Math.sin(t * 6 + 1)]; };
  for (const s of [-1, 1]) { const low = g + 0.05, k = Math.max(6, Math.round(H / 0.2)); b.tube(rope, [[s * 0.36, up + 0.5, -0.07], [s * 0.3, up + 0.24, -0.02], [s * (w + 0.02), up + 0.01, 0.035], ...Array.from({ length: k + 1 }, (_, i) => hang(s, up - 0.06 + ((low - up + 0.06) * i) / k))], 0.0145, { sides: 7, steps: k * 2 + 8 });
    for (let i = 0; i < 3; i++) b.tube(rope, Array.from({ length: 12 }, (_, j): V3 => { const a = (j / 12) * 2 * Math.PI; return [s * 0.36 + Math.sin(a) * 0.056, up + 0.47 + i * 0.028, -0.07 + Math.cos(a) * 0.056]; }), 0.0135, { sides: 6, closed: true, steps: 12 });
    const e = hang(s, low); b.beam(stick, [e[0] + s * 0.015, g + 0.16, e[2] + 0.05], [e[0], g - 0.12, e[2] - 0.02], 0.045, 0.045, { r: 0.008 }); }
  const n = Math.max(2, Math.round((H - 0.35) / 0.29)); for (let i = 0; i < n; i++) { const y = up - 0.26 - ((H - 0.5) * i) / Math.max(1, n - 1), l = hang(-1, y + b.any(-0.008, 0.008)), r = hang(1, y + b.any(-0.008, 0.008)); b.tube(stick, [[l[0] - 0.055, l[1], l[2]], [r[0] + 0.055, r[1], r[2]]], [0.0185, 0.0165], { sides: 9 }); for (const q of [l, r]) b.lathe(rope, [[0, -0.03], [0.02, -0.022], [0.026, 0], [0.02, 0.022], [0, 0.03]], { at: q, seg: 8 }); }
}
