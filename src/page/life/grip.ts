// What does not stand on the ground but holds on: under a branch with its belly up, up a trunk with its belly to it, down from its hind feet with its head below. It is built as it stands, over a
// rod that runs along under it, with each foot laid round that rod; then the whole is turned over or stood up, so that the rod in the picture is the one it was given. On something narrow it
// only sets its feet in one line.
import * as THREE from 'three';
import type { Mass } from '../geo/form.ts';
import type { Bones, Leg, V3 } from './bones.ts';

/** What it holds on to, in the world: a point of its middle, which way it runs, how thick it is from there. A wall is a rod as thick as a house. */
export interface Rod { at: THREE.Vector3; way: THREE.Vector3; r: number; /** Out of a wall, to the side it is climbed on. */ wall?: THREE.Vector3 }
export const HOLDINGS = ['hang', 'cling'] as const;
export type Holding = 'hang' | 'cling' | 'feet';
/** Where the toes go: round a middle, from one angle to the next, `near` the way to the body and `side` the way out. */
export interface Hook { o: THREE.Vector3; near: THREE.Vector3; side: THREE.Vector3; along: THREE.Vector3; r: number; from: number; to: number; /** How far along the rod it goes as it goes round. */ climb: number }
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
const on = (h: Hook, a: number, up = 0, off = 0): THREE.Vector3 => h.o.clone().addScaledVector(h.near, Math.cos(a) * (h.r + up)).addScaledVector(h.side, Math.sin(a) * (h.r + up)).addScaledVector(h.along, off + h.climb * smooth(h.from, h.to, a));

/** The joint between two bones that lies towards `pole`. */
function joint(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): THREE.Vector3 {
  const d = end.clone().sub(root), D = Math.max(1e-6, d.length()), k = D > 0.995 * (a + b) ? D / (0.995 * (a + b)) : 1, p = a * k, q = b * k, n = d.divideScalar(D), x = Math.max(-p, Math.min(p, (p * p - q * q + D * D) / (2 * D))), y = Math.sqrt(Math.max(0, p * p - x * x)), out = pole.clone().addScaledVector(n, -pole.dot(n)); if (out.lengthSq() < 1e-8) out.set(1, 0, 0).addScaledVector(n, -n.x); return root.clone().addScaledVector(n, x).addScaledVector(out.normalize(), y);
}

/** The bones of one that stands, made to hold on. `r`: how thick the rod is; what comes back with them is where the rod runs under it as it is built. */
export function holding(b: Bones, how: Holding, r: number, o: { H: number; D: number; W: number; L: number; t: number; pad: number; /** How long its forelegs are, where that is told, in metres. */ arms?: number }): { bones: Bones; rod: THREE.Vector3 } {
  const { H, D, W, L, t, pad } = o, long = (l: Leg): { a: number; b: number; c: number; k: number } => { const a = l.root.distanceTo(l.bend), e = l.bend.distanceTo(l.ankle), c = l.ankle.distanceTo(l.foot), told = o.arms && o.arms > 0 && o.arms < 8 ? Math.max(0.7, Math.min(3.2, o.arms / (a + e + c))) : 0, /* what hangs by its feet has long arms and legs for its size */ /* legs that come out sideways were measured round the corner */ flat = 1 / (1 + 0.9 * (b.build.legs.sprawl || 0)), k = flat * (how === 'hang' ? Math.max(1, told ? (l.fore ? told : 0.8 * told) : 1.3) : told && how === 'cling' ? Math.min(1.6, l.fore ? told : 0.85 * told) : 1); return { a: a * k, b: e * k, c: c * (1 + 0.35 * (k / flat - 1)), k: Math.sqrt(k / flat) }; }, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), ring = r + 0.62 * t;
  const legs = b.legs.filter(l => how !== 'feet' || !l.fore), wrap = (c: number): number => Math.min(2.5, (1.35 * c) / ring), at: { l: Leg; z: number; from: number; to: number }[] = [];
  if (how === 'feet') {
    // Straight up from the hips, the toes over the rod; the forelegs are folded on the breast, or carry wings.
    const z = Math.min(...legs.map(l => l.root.z - 0.93 * (long(l).a + long(l).b))) - 0.2 * ring, rod = V(0, b.hip.y, z), out: Leg[] = b.legs.map(l => {
      const q = long(l); if (l.fore) { const e = l.root.clone().add(V(l.side * 0.16 * W, -0.35 * q.a, -0.86 * q.a)), a = e.clone().add(V(-l.side * 0.1 * W, -0.3 * q.b, 0.9 * q.b)), f = a.clone().add(V(-l.side * 0.05 * W, -0.35 * q.c, 0.85 * q.c)); return { ...l, free: true, bend: e, ankle: a, ball: a.clone().lerp(f, 0.55), foot: f, tip: undefined }; }
      const h: Hook = { o: V(l.root.x * 0.9, rod.y, rod.z), near: Z.clone(), side: Y.clone().negate(), along: X.clone(), r: ring, from: 0.75, to: 0.75 + wrap(q.c), climb: 0 }, ankle = on(h, h.from), foot = on(h, h.to); return { ...l, free: false, bend: joint(l.root, ankle, q.a, q.b, V(l.side * 0.2, -1, 0)), ankle, ball: on(h, (h.from + h.to) / 2), foot, tip: undefined, hook: h }; }); return { bones: { ...b, legs: out, haunch: false }, rod };
  }
  const mid = how === 'hang' ? 2.05 : 0; b.legs.forEach((l, i) => { const q = long(l), w = wrap(q.c), lead = i % 2 ? -1 : 1, z = how === 'hang' ? l.root.z + (l.fore ? 0.16 + 0.17 * lead : 0.02 - 0.14 * lead) * (q.a + q.b) : l.root.z + (l.fore ? 0.42 + 0.2 * lead : 0.02 - 0.16 * lead) * (q.a + q.b); if (how === 'hang') at.push({ l, z, from: Math.max(0.95, mid - w / 2), to: Math.min(3.45, Math.max(0.95, mid - w / 2) + w) }); else { const wide = 0.5 * W + (l.fore ? 0.34 : 0.4) * (q.a + q.b), a = Math.min(2.2, wide < 0.9 * ring ? Math.asin(wide / ring) : wide / ring); at.push({ l, z, from: Math.max(0.12, a - 0.35 * w), to: a + 0.35 * w }); } });
  // Hanging, it is as far under the branch as its shortest pair of legs lets it, nearly stretched; climbing, its belly lies on the bark.
  const y = how === 'cling' ? H - D - pad - r : Math.max(...at.map(({ l, z, from }) => { const q = long(l), s = 0.92 * (q.a + q.b), dx = l.side * ring * Math.sin(from) - l.root.x, dz = z - l.root.z; return l.root.y - ring * Math.cos(from) - Math.sqrt(Math.max((0.3 * s) ** 2, s * s - dx * dx - dz * dz)); }));
  const out = at.map(({ l, z, from, to }): Leg => {
    const q = long(l), h: Hook = { o: V(0, y, z), near: Y.clone(), side: X.clone().multiplyScalar(l.side), along: Z.clone(), r: ring, from, to, climb: how === 'cling' ? 0.55 * q.c : 0.1 * q.c * (l.fore ? 1 : -1) }; let ankle = on(h, from); const most = 0.97 * (q.a + q.b); if (ankle.distanceTo(l.root) > most) { const by = ankle.clone().sub(l.root).setLength(most).add(l.root).sub(ankle); by.x = 0; h.o.z += by.z; ankle = on(h, from); }
    const pole = how === 'hang' ? V(l.side * 0.75, 0, l.fore ? -0.65 : 0.65) : V(l.side * 0.8, 0.62, l.fore ? -0.35 : 0.4), foot = on(h, to); return { ...l, k: l.k * q.k, free: false, bend: joint(l.root, ankle, q.a, q.b, pole), ankle, ball: on(h, (from + to) / 2), foot, tip: undefined, hook: h };
  }), rod = V(0, y, out.reduce((s, l) => s + (l.hook as Hook).o.z, 0) / Math.max(1, out.length)); void L;
  return { bones: { ...b, legs: out, haunch: false }, rod };
}

/** Toes laid round what is held: each a finger that goes round with it. */
export const toesRound = (l: Leg, t: number, broad: boolean): Mass[] => { const h = l.hook as Hook, w = h.to - h.from, p = (a: number, k: number, up: number): V3 => { const q = on(h, a, up, k); return [q.x, q.y, q.z]; }; return [{ path: [p(h.from, 0, 0.1 * t), p(h.from + 0.45 * w, 0, 0)], r: [[0.9 * t, 0.62 * t], [1.12 * t, 0.56 * t]], up: ((q: THREE.Vector3): V3 => [q.x, q.y, q.z])(h.near.clone().multiplyScalar(Math.cos(h.from + 0.2 * w)).addScaledVector(h.side, Math.sin(h.from + 0.2 * w))), blend: 0.35 * t }, ...(broad ? [-0.86, -0.29, 0.29, 0.86] : [-0.72, 0, 0.72]).map((k): Mass => ({ path: [p(h.from + 0.38 * w, 0.8 * k * t, 0), p(h.from + 0.7 * w, k * t, 0.04 * t), p(h.to, 1.08 * k * t, -0.12 * t)], r: [0.44 * t, 0.38 * t, 0.28 * t], blend: 0.12 * t }))]; };
/** The claws on them, long where they carry its weight. */
export const clawsRound = (l: Leg, t: number, broad: boolean, color: number): { path: V3[]; r: number[]; color: number }[] => { const h = l.hook as Hook, w = h.to - h.from, long = Math.min(0.9, (1.5 * t) / h.r), p = (a: number, k: number, up: number): V3 => { const q = on(h, a, up, k); return [q.x, q.y, q.z]; }; void w; return (broad ? [-0.86, -0.29, 0.29, 0.86] : [-0.72, 0, 0.72]).map(k => ({ path: [p(h.to - 0.3 * long, 1.08 * k * t, 0.0), p(h.to + 0.5 * long, 1.1 * k * t, 0.02 * t), p(h.to + long, 1.1 * k * t, -0.5 * t)], r: [0.2 * t, 0.15 * t, 0.02 * t], color })); };

/** How it is turned from how it was built to how it holds on, about the middle of the rod. `way`: the rod's own way in its own frame, whose +z it faces. */
export function turned(how: Holding, rod: THREE.Vector3, way: THREE.Vector3, /** It climbs, whichever way its head is. */ climbs = how === 'cling'): THREE.Matrix4 {
  const m = how === 'hang' ? new THREE.Matrix4().makeRotationZ(Math.PI) : how === 'cling' ? new THREE.Matrix4().makeRotationX(-Math.PI / 2) : new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), from = how === 'hang' ? new THREE.Vector3(0, 0, 1) : climbs ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), to = way.clone(); if (to.dot(from) < 0) to.negate();
  return new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(from, to.normalize())).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-rod.x, -rod.y, -rod.z));
}

/** A trunk, a pole or a wall at a height, from what is there: where the meshes are cut by a level plane, the ring of points about the place, its middle and how far out it is; and the way it leans, from a second cut. */
export function postOf(o: THREE.Object3D, y: number, near: [number, number] | null, big: number, skip: (m: THREE.Mesh) => boolean): Rod | null {
  o.updateWorldMatrix(true, true); const cut = (h: number): [number, number, number, number][] => { const l: [number, number, number, number][] = []; o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.visible || skip(m) || (m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return; const g = m.geometry, P = g.getAttribute('position'), I = g.index, n = I ? I.count : P.count, e = m.matrixWorld.elements, v = (i: number): V3 => { const x = P.getX(i), yy = P.getY(i), z = P.getZ(i); return [e[0] * x + e[4] * yy + e[8] * z + e[12], e[1] * x + e[5] * yy + e[9] * z + e[13], e[2] * x + e[6] * yy + e[10] * z + e[14]]; }; for (let i = 0; i + 2 < n; i += 3) { const T = [0, 1, 2].map(k => v(I ? I.getX(i + k) : i + k)), hit: [number, number][] = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3]; if ((a[1] - h) * (b[1] - h) < 0) { const f = (h - a[1]) / (b[1] - a[1]); hit.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]); } } if (hit.length === 2) l.push([hit[0][0], hit[0][1], hit[1][0], hit[1][1]]); } }); return l; };
  const ringAt = (h: number, about: [number, number] | null): { c: [number, number]; r: number; wall?: THREE.Vector3 } | null => {
    const s = cut(h); if (!s.length) return null; const box = new THREE.Box3().setFromObject(o), mid = about ?? [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2]; let best = Infinity, first = 0; s.forEach(([a, b, c, d], i) => { const q = Math.hypot((a + c) / 2 - mid[0], (b + d) / 2 - mid[1]); if (q < best) { best = q; first = i; } });
    // Pieces that meet end to end are one ring.
    const got = new Set([first]), tol = 0.02 * big, ends: [number, number][] = [[s[first][0], s[first][1]], [s[first][2], s[first][3]]]; for (let k = 0; k < ends.length && got.size < 4000; k++) s.forEach((q, i) => { if (got.has(i)) return; if (Math.hypot(q[0] - ends[k][0], q[1] - ends[k][1]) < tol || Math.hypot(q[2] - ends[k][0], q[3] - ends[k][1]) < tol) { got.add(i); ends.push([q[0], q[1]], [q[2], q[3]]); } });
    const p = [...got].map(i => s[i]), lx = Math.min(...p.map(q => Math.min(q[0], q[2]))), hx = Math.max(...p.map(q => Math.max(q[0], q[2]))), lz = Math.min(...p.map(q => Math.min(q[1], q[3]))), hz = Math.max(...p.map(q => Math.max(q[1], q[3]))), c: [number, number] = [(lx + hx) / 2, (lz + hz) / 2];
    // Longer than it is thick by far, and broader than the animal: a wall, climbed on the side that is seen.
    if (Math.max(hx - lx, hz - lz) > 3.2 * big) { const q = s.map(([a, b, x, z]) => ({ m: [(a + x) / 2, (b + z) / 2] as [number, number], n: new THREE.Vector3(z - b, 0, a - x).normalize(), l: Math.hypot(a - x, b - z) })).filter(k => k.l > 1e-4); let far = -Infinity, w: (typeof q)[number] | null = null; for (const k of q) { if (k.n.z < 0) k.n.negate(); const v = k.n.z * 2 + k.m[1] * 0.4 - Math.abs(k.m[0] - (about?.[0] ?? c[0])) * 0.6; if (v > far) { far = v; w = k; } } if (w) return { c: [about?.[0] ?? w.m[0], w.m[1]], r: 0, wall: w.n }; }
    return { c, r: Math.max(0.004, p.reduce((t, q) => t + Math.hypot((q[0] + q[2]) / 2 - c[0], (q[1] + q[3]) / 2 - c[1]), 0) / p.length) };
  };
  const a = ringAt(y, near); if (!a) return null; if (a.wall) return { at: new THREE.Vector3(a.c[0], y, a.c[1]), way: new THREE.Vector3(0, 1, 0), r: 0, wall: a.wall };
  const b = ringAt(y + 0.5 * big, a.c), way = b && !b.wall && Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]) < 0.4 * big ? new THREE.Vector3(b.c[0] - a.c[0], 0.5 * big, b.c[1] - a.c[1]).normalize() : new THREE.Vector3(0, 1, 0); return { at: new THREE.Vector3(a.c[0], y, a.c[1]), way, r: a.r };
}
