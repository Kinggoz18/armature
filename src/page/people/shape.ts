// What a thing offers to a pair of hands, read off its own shape: the line it is long on, which end of that works and which is held, how thick it
// is wherever a hand might close on it, and which way its blade lies. A program says "with: peel"; it need not know how a peel is taken.
import * as THREE from 'three';
import { add3, clamp, cross3, dot3, len3, sub3, unit3, type V3 } from './field.ts';

/** A cut across the long line: its middle, and how far it goes each way across, along the thing's broad and thin ways. */
export interface Cut { at: V3; wide: number; thin: number }
export interface Shape {
  /** The long line, from the end that is held to the end that works; the broad way and the thin way of the end that works. */
  way: V3; broad: V3; thin: V3;
  /** Any point of that line. */ on: V3;
  /** Where the held end and the working end are along it, measured from `on`. */ tail: number; head: number; long: number;
  /** The whole thing's size along the three ways. */ size: V3; mid: V3;
  /** Whether one end is plainly the one that works, and whether it is a shaft with something on it rather than a box. */ sure: boolean; shaft: boolean;
  /** How far from the working end the shaft begins: the length of the blade, the bristles, the bowl. */ blade: number;
  /** Where its handle is, when it says so: its middle, the way it runs and how thick it is. */ handles: { at: V3; way: V3; long: number; r: number }[];
  cut(s: number): Cut | null; box: THREE.Box3; tri: Float64Array;
}

const HOLD = /handle|grip|haft|hilt|shaft|stock|stick|pole|ear\b|bail|bar$|knob|strap/i, WORKS = /blade|head|brist|tine|prong|teeth|bowl|tip$|point|nib|hair|paddle|scoop|spout|edge|bit$|jaw|broom|mop|loaf|board/i;
/** Every triangle of a thing in its own frame, or where it is in the scene, with the name of the part it belongs to. */
function gather(thing: unknown, there: boolean): { tri: Float64Array; parts: { name: string; from: number; to: number }[] } {
  const g = thing as THREE.BufferGeometry & THREE.Object3D, out: number[] = [], parts: { name: string; from: number; to: number }[] = [], v = new THREE.Vector3();
  const take = (q: THREE.BufferGeometry, m: THREE.Matrix4 | null, name: string) => { const P = q.getAttribute('position'); if (!P) return; const from = out.length / 9, I = q.index?.array, n = I ? I.length : P.count, step = 3 * Math.max(1, Math.floor(n / 3 / 24000)); for (let i = 0; i + 2 < n; i += step) for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P as THREE.BufferAttribute, I ? I[i + k] : i + k); if (m) v.applyMatrix4(m); out.push(v.x, v.y, v.z); } parts.push({ name, from, to: out.length / 9 }); };
  if (g?.isBufferGeometry) take(g, null, ''); else if (g?.isObject3D) { g.updateMatrixWorld(true); const back = there ? new THREE.Matrix4() : g.matrixWorld.clone().invert(); g.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh && !(q as unknown as THREE.InstancedMesh).isInstancedMesh) take(q.geometry, back.clone().multiply(q.matrixWorld), q.name.slice(g.name && q.name.startsWith(g.name) ? g.name.length + 1 : 0)); }); }
  return { tri: Float64Array.from(out), parts };
}
/** The three ways of a heap of triangles, longest first, by how its surface is spread. */
function waysOf(tri: Float64Array, from = 0, to = tri.length / 9): { ways: [V3, V3, V3]; mid: V3; spread: V3 } {
  let A = 0; const m: V3 = [0, 0, 0], C = [0, 0, 0, 0, 0, 0]; const each = (f: (p: V3, a: number) => void) => { for (let t = from; t < to; t++) { const o = 9 * t, a: V3 = [tri[o], tri[o + 1], tri[o + 2]], b: V3 = [tri[o + 3], tri[o + 4], tri[o + 5]], c: V3 = [tri[o + 6], tri[o + 7], tri[o + 8]], s = len3(cross3(sub3(b, a), sub3(c, a))) / 2; if (s > 0) for (const p of [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [(c[0] + b[0]) / 2, (c[1] + b[1]) / 2, (c[2] + b[2]) / 2], [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]] as V3[]) f(p, s / 3); } };
  each((p, a) => { A += a; for (let i = 0; i < 3; i++) m[i] += a * p[i]; }); if (!A) return { ways: [[0, 1, 0], [1, 0, 0], [0, 0, 1]], mid: [0, 0, 0], spread: [1, 0, 0] }; for (let i = 0; i < 3; i++) m[i] /= A;
  each((p, a) => { const x = p[0] - m[0], y = p[1] - m[1], z = p[2] - m[2]; C[0] += a * x * x; C[1] += a * y * y; C[2] += a * z * z; C[3] += a * x * y; C[4] += a * x * z; C[5] += a * y * z; }); for (let i = 0; i < 6; i++) C[i] /= A;
  // Jacobi's turns, until nothing is left beside the diagonal.
  const a = [[C[0], C[3], C[4]], [C[3], C[1], C[5]], [C[4], C[5], C[2]]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let n = 0; n < 24; n++) { let p = 0, q = 1; if (Math.abs(a[0][2]) > Math.abs(a[p][q])) q = 2; if (Math.abs(a[1][2]) > Math.abs(a[p][q])) { p = 1; q = 2; } if (Math.abs(a[p][q]) < 1e-14) break; const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c; for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; } for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; } for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; } }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]), col = (i: number): V3 => unit3([V[0][i], V[1][i], V[2][i]]), l = col(order[0]), b = col(order[1]); return { ways: [l, b, cross3(l, b)], mid: m, spread: [Math.sqrt(a[order[0]][order[0]]), Math.sqrt(Math.max(0, a[order[1]][order[1]])), Math.sqrt(Math.max(0, a[order[2]][order[2]]))] };
}
/** Where a plane square to a way cuts the triangles. */
function slice(tri: Float64Array, way: V3, s: number, from = 0, to = tri.length / 9): V3[] {
  const out: V3[] = []; for (let t = from; t < to; t++) { const o = 9 * t; for (let k = 0; k < 3; k++) { const a = o + 3 * k, b = o + 3 * ((k + 1) % 3), ya = tri[a] * way[0] + tri[a + 1] * way[1] + tri[a + 2] * way[2] - s, yb = tri[b] * way[0] + tri[b + 1] * way[1] + tri[b + 2] * way[2] - s; if (ya < 0 === yb < 0) continue; const f = ya / (ya - yb); out.push([tri[a] + (tri[b] - tri[a]) * f, tri[a + 1] + (tri[b + 1] - tri[a + 1]) * f, tri[a + 2] + (tri[b + 2] - tri[a + 2]) * f]); } } return out;
}
const spanOf = (pts: ArrayLike<V3>, w: V3): [number, number] => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < pts.length; i++) { const d = dot3(pts[i], w); if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };

/** `near`: a point in the thing's own frame that its working end is likely to be the nearer to, for a stick that is the same at both ends. `places`: what it says of itself. `there`: as it stands in the scene, for what stays where it is. */
export function shapeOf(thing: unknown, near: V3 | null = null, places: Record<string, number[]> | null = null, there = false): Shape {
  const { tri, parts } = gather(thing, there), n = tri.length / 9, box = new THREE.Box3(); for (let i = 0; i < tri.length; i += 3) box.expandByPoint(new THREE.Vector3(tri[i], tri[i + 1], tri[i + 2])); if (box.isEmpty()) box.set(new THREE.Vector3(-0.01, -0.01, -0.01), new THREE.Vector3(0.01, 0.01, 0.01));
  const all: V3[] = []; for (let i = 0; i < tri.length; i += 3) all.push([tri[i], tri[i + 1], tri[i + 2]]); const W = waysOf(tri); let way = W.ways[0], [lo, hi] = all.length ? spanOf(all, way) : [-0.01, 0.01];
  // The line of the shaft itself, through the middles of its thinnest cuts: an axe's head to one side of it does not turn it.
  const N = 24, cuts = (w: V3, a: number, b: number) => Array.from({ length: N }, (_, i) => { const s = a + ((i + 0.5) / N) * (b - a), p = slice(tri, w, s); if (p.length < 3) return null; const u = Math.abs(w[1]) < 0.9 ? unit3(cross3(w, [0, 1, 0])) : unit3(cross3(w, [1, 0, 0])), v = cross3(w, u), [a0, a1] = spanOf(p, u), [b0, b1] = spanOf(p, v); return { s, c: add3(add3([w[0] * s, w[1] * s, w[2] * s], u, (a0 + a1) / 2), v, (b0 + b1) / 2), r: Math.hypot(a1 - a0, b1 - b0) / 2 }; }).filter((q): q is { s: number; c: V3; r: number } => !!q);
  let C = cuts(way, lo, hi), on: V3 = W.mid; for (let k = 0; k < 2 && C.length > 6; k++) { const thin = [...C].sort((a, b) => a.r - b.r).slice(0, Math.max(5, Math.floor(C.length * 0.55))), least = thin[0].r, use = thin.filter(q => q.r < 2.2 * least + 0.004); if (use.length < 4 || Math.max(...use.map(q => q.s)) - Math.min(...use.map(q => q.s)) < 0.3 * (hi - lo)) break; const m = use.reduce((a, q) => add3(a, q.c, 1 / use.length), [0, 0, 0] as V3); let t: V3 = [0, 0, 0]; for (const q of use) t = add3(t, sub3(q.c, m), q.s - use.reduce((a, x) => a + x.s, 0) / use.length); if (len3(t) < 1e-9) break; way = unit3(t); if (dot3(way, W.ways[0]) < 0) way = [-way[0], -way[1], -way[2]]; on = m; [lo, hi] = spanOf(all, way); C = cuts(way, lo, hi); }
  const o0 = dot3(on, way), long = hi - lo, ways2 = (w: V3): number => { const [a, b] = spanOf(all, w); return b - a; }, perp = (w: V3): V3 => { const q = add3(w, way, -dot3(w, way)); return len3(q) > 1e-6 ? unit3(q) : unit3(cross3(way, [0.3, 0.5, 0.8])); };
  // Which end works: the broader one; else the one that is called so; else the one towards the work, or the one its own up goes to.
  const wideAt = (a: number, b: number): number => { const q = C.filter(x => x.s >= a && x.s <= b); return q.length ? Math.max(...q.map(x => x.r)) : 0; }, low = wideAt(lo, lo + 0.22 * long), high = wideAt(hi - 0.22 * long, hi), named = (re: RegExp, not?: RegExp): number | null => { let s = 0, k = 0; for (const p of parts) if (re.test(p.name) && !(not && not.test(p.name))) for (let t = p.from; t < p.to; t++) { s += tri[9 * t] * way[0] + tri[9 * t + 1] * way[1] + tri[9 * t + 2] * way[2]; k++; } for (const [q, v] of Object.entries(places ?? {})) if (re.test(q) && !(not && not.test(q)) && v.length === 3) { s += dot3(v as V3, way) * 40; k += 40; } return k ? s / k : null; };
  const worksAt = named(WORKS, HOLD), heldAt = named(HOLD, WORKS), middle = (lo + hi) / 2; let flip = false, sure = true;
  if (worksAt !== null && heldAt !== null && Math.abs(worksAt - heldAt) > 0.12 * long) flip = worksAt < heldAt; else if (Math.max(low, high) > 1.3 * Math.min(low, high) + 0.003) flip = low > high; else if (worksAt !== null && Math.abs(worksAt - middle) > 0.12 * long) flip = worksAt < middle; else if (heldAt !== null && Math.abs(heldAt - middle) > 0.12 * long) flip = heldAt > middle; else { sure = false; flip = near ? dot3(near, way) < middle : way[1] < -0.05; }
  if (flip) { way = [-way[0], -way[1], -way[2]]; [lo, hi] = [-hi, -lo]; C = C.map(q => ({ ...q, s: -q.s })).sort((a, b) => a.s - b.s); } const zero = flip ? -o0 : o0;
  // How long the part that works is, from its end to where the shaft is as thin as a shaft.
  const shaftR = [...C].sort((a, b) => a.r - b.r)[Math.floor(C.length * 0.25)]?.r ?? 0.01; let blade = 0; for (let i = C.length - 1; i >= 0 && C[i].r > 1.45 * shaftR + 0.003; i--) blade = hi - C[i].s + long / N / 2;
  // The ways of the working end: broad and thin, of what is really there and not of the shaft.
  const endPts: V3[] = []; for (let i = 0; i < C.length; i++) if (C[i].s > hi - Math.max(blade, 0.16 * long)) endPts.push(...slice(tri, way, C[i].s)); let broad = perp(W.ways[1]), thin = cross3(way, broad); if (endPts.length > 5) { let best = Infinity; for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI, w = add3([broad[0] * Math.cos(a), broad[1] * Math.cos(a), broad[2] * Math.cos(a)], cross3(way, broad), Math.sin(a)), [x, y] = spanOf(endPts, w); if (y - x < best) { best = y - x; thin = w; } } thin = perp(thin); broad = cross3(thin, way); }
  const second = Math.max(ways2(broad), ways2(thin)), shaft = long > 2.6 * second || (long > 1.9 * second && shaftR < 0.2 * second);
  // A handle that is called one, each piece of it by itself.
  const handles: Shape['handles'] = []; for (const p of parts) if (/handle|grip|bail|^ear|bar$|knob/i.test(p.name) && p.to > p.from) for (const [a, b] of apart(tri, p.from, p.to)) { const h = waysOf(a), pts: V3[] = []; for (let i = 0; i < a.length; i += 3) pts.push([a[i], a[i + 1], a[i + 2]]); const [x, y] = spanOf(pts, h.ways[0]), mid = add3(h.mid, h.ways[0], (x + y) / 2 - dot3(h.mid, h.ways[0])), c = slice(a, h.ways[0], dot3(mid, h.ways[0])), r = c.length > 2 ? Math.min(...[h.ways[1], h.ways[2]].map(w => { const [l, k] = spanOf(c, w); return (k - l) / 2; })) : 0.012; void b; handles.push({ at: mid, way: h.ways[0], long: y - x, r: clamp(r, 0.003, 0.06) }); }
  const mid: V3 = [0, 1, 2].map(i => (box.min.getComponent(i) + box.max.getComponent(i)) / 2) as V3; void n;
  return { way, broad, thin, on, tail: lo - zero, head: hi - zero, long, size: [long, ways2(broad), ways2(thin)], mid, sure, shaft, blade, handles, box, tri, cut: s => { const p = slice(tri, way, s + zero); if (p.length < 3) return null; const [a0, a1] = spanOf(p, broad), [b0, b1] = spanOf(p, thin); const base: V3 = [way[0] * (s + zero), way[1] * (s + zero), way[2] * (s + zero)]; return { at: add3(add3(base, broad, (a0 + a1) / 2), thin, (b0 + b1) / 2), wide: (a1 - a0) / 2, thin: (b1 - b0) / 2 }; } };
}
/** The pieces of one part that do not touch each other: two handles of a barrow made as one part are two handles. */
function apart(tri: Float64Array, from: number, to: number): [Float64Array, number][] {
  const n = to - from, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map<string, number>(), find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const o = 9 * (from + t) + 3 * k, key = `${Math.round(tri[o] * 5000)},${Math.round(tri[o + 1] * 5000)},${Math.round(tri[o + 2] * 5000)}`, had = at.get(key); if (had === undefined) at.set(key, t); else up[find(t)] = find(had); }
  const heaps = new Map<number, number[]>(); for (let t = 0; t < n; t++) { const r = find(t); (heaps.get(r) ?? heaps.set(r, []).get(r)!).push(t); } const big = [...heaps.values()].filter(h => h.length > 0.12 * n); if (big.length < 2 || big.length > 4) return [[tri.slice(9 * from, 9 * to), n]];
  return big.map(h => { const a = new Float64Array(9 * h.length); h.forEach((t, i) => a.set(tri.subarray(9 * (from + t), 9 * (from + t) + 9), 9 * i)); return [a, h.length]; });
}
