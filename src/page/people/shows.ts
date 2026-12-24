// What a deed leaves to be seen: a cord round what is being tied, ink on what is being written on. A small model tells of both in its sentences and makes neither, and without them
// nobody can say what the hands are doing.
import * as THREE from 'three';
import type { V3 } from './field.ts';
import { waistOf } from './work.ts';

type Make = (spec: Record<string, unknown>) => THREE.Object3D | null;
const boxOf = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o);
/** What was made from places in the scene is put back to them, wherever its maker stood it, and belongs to what it is on. */
function keep(o: THREE.Object3D | null, on: THREE.Object3D, paths: number[][][]): THREE.Object3D | null {
  if (!o) return null; o.updateMatrixWorld(true); const want = new THREE.Box3(), have = boxOf(o), v = new THREE.Vector3(); for (const p of paths.flat()) want.expandByPoint(v.set(p[0], p[1], p[2])); const d = want.getCenter(new THREE.Vector3()).sub(have.getCenter(new THREE.Vector3())); o.position.add(d); o.updateMatrixWorld(true); o.userData.armaturePlain = true; o.userData.armatureOn = [on]; return o;
}

/** A cord tied round a thing: three turns where a bunch is slender, or a turn here and there along what lies, with one lengthwise. Null where it has one of its own that goes round it. */
export function cordOn(target: THREE.Object3D, make: Make, what: string): THREE.Object3D | null {
  target.updateMatrixWorld(true); const b = boxOf(target), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); if (b.isEmpty() || Math.max(s.x, s.y, s.z) > 1.6 || Math.max(s.x, s.y, s.z) < 0.05) return null;
  let own = false; target.traverse(q => { if (!(q as THREE.Mesh).isMesh || !/twine|string|cord|rope|ribbon|strap|band\b/i.test(q.name)) return; const z = boxOf(q).getSize(new THREE.Vector3()); if (z.y > 0.55 * s.y && Math.max(z.x, z.z) > 0.55 * Math.min(s.x, s.z)) own = true; }); if (own) return null;
  const upright = s.y > 1.15 * Math.max(s.x, s.z), along = upright ? 1 : s.x >= s.z ? 0 : 2, u = [(along + 1) % 3, (along + 2) % 3], ray = new THREE.Raycaster(), far = s.length(), gift = /ribbon|gift|present|\bbow\b/i.test(`${what} ${target.name}`), thick = Math.min(0.011, Math.max(0.0035, 0.016 * Math.max(s.x, s.y, s.z))) * (gift ? 1.7 : 1);
  // Round it in the plane across the way it lies, as near as its own surface lets a cord come.
  const round = (axis: number, at: number, mid: THREE.Vector3): V3[] => { const [p, q] = [(axis + 1) % 3, (axis + 2) % 3], out: V3[] = [], n = 28; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, d = new THREE.Vector3(); d.setComponent(p, Math.cos(a)); d.setComponent(q, Math.sin(a)); const m = mid.clone().setComponent(axis, at); ray.set(m.clone().addScaledVector(d, far), d.clone().negate()); ray.near = 0; ray.far = far; const h = ray.intersectObject(target, true)[0]; const r = h ? far - h.distance : 0; out.push(m.addScaledVector(d, r + 0.35 * thick).toArray() as V3); } /* a cord goes straight over a hollow */ const rs = out.map(v => Math.hypot(v[p] - mid.getComponent(p), v[q] - mid.getComponent(q))), big = Math.max(...rs); return rs.some(r => r > 0) && big > 0.01 ? out.map((v, i) => { const near = Math.max(rs[i], 0.5 * (rs[(i + n - 1) % n] + rs[(i + 1) % n])), k = rs[i] > 1e-6 ? near / rs[i] : 1; return v.map((x, j) => (j === p || j === q ? mid.getComponent(j) + (x - mid.getComponent(j)) * k : x)) as V3; }) : []; }; void u;
  const loops: V3[][] = []; if (upright) { const w = waistOf(target), m = w.getCenter(new THREE.Vector3()); for (const k of [-1, 0, 1]) loops.push(round(1, m.y + k * 1.1 * thick, m)); } else { const L = s.getComponent(along); for (const k of [-0.27, 0, 0.27]) loops.push(round(along, c.getComponent(along) + k * L, c)); const side = along === 0 ? 2 : 0; loops.push(round(side, c.getComponent(side), c)); }
  const good = loops.filter(l => l.length > 6); if (!good.length) return null;
  // The knot, with its two ends, on the side that is seen.
  const top = good[Math.min(1, good.length - 1)].reduce((x, y) => ((upright ? y[2] > x[2] : y[1] > x[1]) ? y : x)), e = 0.12 * Math.min(0.5, Math.max(s.x, s.y, s.z)) + 0.02, ends: V3[][] = [-1, 1].map(k => [top, [top[0] + k * 0.5 * e, top[1] + 0.25 * e, top[2] + 0.35 * e], [top[0] + k * e, top[1] - 0.25 * e, top[2] + 0.5 * e]] as V3[]);
  const paths = [...good.map(l => [...l, l[0]]), ...ends]; return keep(make({ material: gift ? 'satin' : 'jute twine', color: gift ? '#b3262b' : '#c9a66b', parts: paths.map(path => ({ part: 'cast', path, thick })) }), target, paths);
}

/** The strokes of the sign that whoever learns to write with a brush begins with, for all eight ways a brush moves are in it. */
const SIGN: [number, number, number][][] = [
  [[0.45, 0.95, 0.035], [0.51, 0.9, 0.07], [0.565, 0.84, 0.045]], [[0.33, 0.735, 0.05], [0.43, 0.75, 0.05], [0.535, 0.765, 0.075], [0.535, 0.55, 0.066], [0.53, 0.3, 0.066], [0.525, 0.11, 0.08], [0.41, 0.18, 0.02]], [[0.1, 0.53, 0.045], [0.24, 0.55, 0.045], [0.37, 0.57, 0.066], [0.31, 0.4, 0.055], [0.2, 0.26, 0.045], [0.06, 0.15, 0.018]],
  [[0.87, 0.71, 0.07], [0.75, 0.61, 0.052], [0.59, 0.51, 0.02]], [[0.56, 0.55, 0.026], [0.66, 0.38, 0.052], [0.8, 0.23, 0.088], [0.97, 0.13, 0.03]],
];
/** Ink on a sheet, a page, a scroll or a board: one large sign, or lines of handwriting as far as they have come. Null where something is on it already, or where nothing flat is. */
export function inkOn(target: THREE.Object3D, make: Make, words: string): THREE.Object3D | null {
  target.updateMatrixWorld(true); let marked = false; target.traverse(q => { if (/text|sticker|letter|writing|ink|character|sign\b|glyph|drawing|picture|painting|print|line/i.test(q.name.replace(target.name, ''))) marked = true; }); if (marked) return null; const b = boxOf(target), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), flat = s.y < 0.25 * Math.min(s.x, s.z); if (b.isEmpty() || (!flat && Math.min(s.x, s.z) > 0.35 * s.y)) return null;
  const f = typeof target.userData.armatureFacing === 'number' ? ((target.userData.armatureFacing as number) * Math.PI) / 180 : s.x >= s.z ? 0 : Math.PI / 2, n = flat ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), ray = new THREE.Raycaster(c.clone().addScaledVector(n, 0.6), n.clone().negate(), 0, 1.2), hit = ray.intersectObject(target, true)[0]; if (!hit) return null;
  const X = flat ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(Math.cos(f), 0, -Math.sin(f)), Yv = flat ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), W = flat ? s.x : Math.abs(X.x) * s.x + Math.abs(X.z) * s.z, H = flat ? s.z : s.y, o = hit.point.clone().addScaledVector(n, 0.0012), P = (u: number, v: number): V3 => o.clone().addScaledVector(X, u).addScaledVector(Yv, v).toArray() as V3, chalk = /chalk|blackboard|black ?board/i.test(`${words} ${target.name}`), black = chalk ? '#f2f1ec' : /\bred\b.*\b(ink|character|sign|letter)/i.test(words) ? '#a3231f' : /\bgold/i.test(words) ? '#c79a35' : /\bblue\b.*\b(ink|character)/i.test(words) ? '#26418a' : '#15130f';
  const paths: V3[][] = [], parts: Record<string, unknown>[] = [], put = (line: [number, number, number][], deep: number): void => { const p = line.map(q => P(q[0], q[1])); paths.push(p); parts.push({ part: 'cast', path: p, thick: line.map(q => (flat ? [q[2], deep] : [q[2], deep])), color: black }); };
  if (/character|kanji|hanzi|calligraph|symbol|glyph|\bsign\b|rune/i.test(words)) { const k = 0.74 * Math.min(W, H); for (const l of SIGN) put(l.map(([x, y, w]) => [(x - 0.5) * k, (y - 0.54) * k, w * k] as [number, number, number]), 0.002); }
  else { const rows = Math.min(9, Math.max(3, Math.floor((0.8 * H) / Math.max(0.022, 0.06 * H)))), done = Math.max(2, Math.ceil(0.6 * rows)), gap = (0.8 * H) / rows, t = Math.min(0.004, 0.09 * gap) * (chalk ? 1.6 : 1); for (let i = 0; i < done; i++) { const y = 0.4 * H - (i + 0.5) * gap, L = (i === done - 1 ? 0.45 : 0.78 + 0.05 * Math.sin(i * 2.3)) * W, m = 34; put(Array.from({ length: m }, (_, j) => [-0.4 * W + (j / (m - 1)) * L, y + 0.22 * gap * Math.sin(j * 1.9 + i) * (0.6 + 0.4 * Math.sin(j * 0.7 + 2 * i)), t] as [number, number, number]), Math.min(0.0015, t)); } }
  return keep(make({ material: chalk ? 'chalk' : 'ink', parts }), target, paths);
}
