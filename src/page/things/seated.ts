// A cylinder stands upright as three.js makes it, so a porthole, a dial or a knob meant for a front lies level and half cut into it, like a shelf. Rings, glasses and drums set at one
// depth on a face hide one another, and a button placed just behind a face is seen by nobody. Where it is plain what was meant, the part is turned to face out, set in front of the larger
// one behind it, or brought out to the face.
import * as THREE from 'three';
import { mended } from '../mend.ts';

interface One { o: THREE.Mesh; name: string; m: THREE.Material | undefined; words: string; pts: THREE.Vector3[]; own: THREE.Box3; solid: 'box' | 'ball' | 'drum' | 'capsule' | null; opaque: boolean }
/** A face of a body: which way it looks, where it lies that way, the two ways across it and how far it reaches along them. */
interface Face { b: One; n: THREE.Vector3; at: number; t: THREE.Vector3[]; lo: number[]; hi: number[] }
const word = (list: string): RegExp => new RegExp(`(?:^| )(?:${list.replace(/ /g, '|')})s?(?= |$)`, 'i');
const LEVEL = word('shelf shelves ledge tray seat step table top lid brim shade base saucer'), WITHIN = word('inner inside interior lining core seed filling water liquid wine beer juice milk coffee tea wick filament flesh pulp pith spine skeleton support axle mechanism');
const THROUGH = /\b(?:glass\w*|water|clear|crystal|mesh|grilles?|net|netting)\b/i, ROUND = Math.PI * 2 - 0.05;
const spaced = (n: string): string => n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^a-zA-Z]+/g, ' ');

function read(o: THREE.Mesh, root: THREE.Object3D, said: (m: THREE.Material) => string): One | null {
  const P = o.geometry?.getAttribute('position'); if (!P || P.count < 4) return null;
  const pts: THREE.Vector3[] = []; for (let i = 0; i < P.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(P, i); if (!Number.isFinite(p.x + p.y + p.z)) return null; pts.push(p); }
  let name = ''; for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) if (q.name) { name = q.name; break; }
  const m = Array.isArray(o.material) ? o.material[0] : o.material, words = m ? said(m) : '', own = new THREE.Box3().setFromPoints(pts), S = own.getSize(new THREE.Vector3());
  const g = o.geometry.type, p = ((o.geometry as unknown as { parameters?: Record<string, number | boolean> }).parameters ?? {}) as Record<string, number> & { openEnded?: boolean };
  // A form that was turned or stretched after it was made is no longer what its numbers say: only its size tells.
  const fits = (x: number, y: number, z: number): boolean => Math.abs(S.x - x) <= 0.05 * x && Math.abs(S.y - y) <= 0.05 * y && Math.abs(S.z - z) <= 0.05 * z;
  let solid: One['solid'] = null;
  if (g === 'BoxGeometry') solid = 'box';
  else if (g === 'SphereGeometry' && (p.phiLength ?? Math.PI * 2) > ROUND && (p.thetaLength ?? Math.PI) > Math.PI - 0.05 && fits(2 * p.radius, 2 * p.radius, 2 * p.radius)) solid = 'ball';
  else if (g === 'CylinderGeometry' && !p.openEnded && (p.thetaLength ?? Math.PI * 2) > ROUND) { const d = 2 * Math.max(p.radiusTop ?? 1, p.radiusBottom ?? 1); if (fits(d, p.height ?? 1, d)) solid = 'drum'; }
  else if (g === 'CapsuleGeometry' && fits(2 * (p.radius ?? 1), (p.height ?? p.length ?? 1) + 2 * (p.radius ?? 1), 2 * (p.radius ?? 1))) solid = 'capsule';
  const opaque = !(Array.isArray(o.material) ? o.material : [o.material]).some(x => x?.transparent) && !THROUGH.test(words);
  return { o, name, m, words, pts, own, solid, opaque };
}
const half = (q: One): THREE.Vector3 => q.own.getSize(new THREE.Vector3()).multiplyScalar(0.5);
const scaleOf = (q: One): THREE.Vector3 => new THREE.Vector3().setFromMatrixScale(q.o.matrixWorld);
const volume = (q: One): number => { const s = half(q).multiply(scaleOf(q)).multiplyScalar(2); return Math.max(s.x, 1e-5) * Math.max(s.y, 1e-5) * Math.max(s.z, 1e-5); };
const middle = (q: One): THREE.Vector3 => q.own.getCenter(new THREE.Vector3()).applyMatrix4(q.o.matrixWorld);
const world = (q: One): THREE.Vector3[] => q.pts.map(p => p.clone().applyMatrix4(q.o.matrixWorld));
const reach = (w: THREE.Vector3[], d: THREE.Vector3): [number, number] => { let lo = Infinity, hi = -Infinity; for (const p of w) { const v = p.dot(d); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
/** Whether every point of one is inside the other, by the other's own form. */
function inside(q: One, b: One): boolean {
  const inv = b.o.matrixWorld.clone().invert(), c = b.own.getCenter(new THREE.Vector3()), H = half(b), p = (b.o.geometry as unknown as { parameters: Record<string, number> }).parameters, e = 1e-6;
  return world(q).every(w => {
    const v = w.applyMatrix4(inv).sub(c);
    if (b.solid === 'box') return Math.abs(v.x) <= H.x + e && Math.abs(v.y) <= H.y + e && Math.abs(v.z) <= H.z + e;
    if (b.solid === 'ball') return v.length() <= p.radius + e;
    if (b.solid === 'drum') return Math.abs(v.y) <= H.y + e && Math.hypot(v.x, v.z) <= THREE.MathUtils.lerp(p.radiusBottom ?? 1, p.radiusTop ?? 1, v.y / (2 * H.y) + 0.5) + e;
    const r = p.radius ?? 1, long = Math.max(0, H.y - r); return Math.hypot(v.x, v.y - THREE.MathUtils.clamp(v.y, -long, long), v.z) <= r + e;
  });
}
/** The flat faces of a body: the six of a box, the two ends of a cylinder. */
function faces(b: One): Face[] {
  const axes = [0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(b.o.matrixWorld, i).normalize()), w = world(b), out: Face[] = [];
  for (const k of b.solid === 'box' ? [0, 1, 2] : b.solid === 'drum' ? [1] : []) for (const s of [1, -1]) { const n = axes[k].clone().multiplyScalar(s), t = axes.filter((_, i) => i !== k), r = t.map(d => reach(w, d)); out.push({ b, n, at: reach(w, n)[1], t, lo: r.map(x => x[0]), hi: r.map(x => x[1]) }); }
  return out;
}
const over = (f: Face, c: THREE.Vector3): boolean => f.t.every((d, i) => { const v = c.dot(d); return v > f.lo[i] && v < f.hi[i]; });
/** Stands the mesh anew where `by` takes it from where it is. */
function move(o: THREE.Mesh, by: THREE.Matrix4): void {
  const local = by.multiply(o.matrixWorld); if (o.parent) local.premultiply(o.parent.matrixWorld.clone().invert());
  local.decompose(o.position, o.quaternion, o.scale); o.updateMatrix();
  // Under a parent that is stretched unevenly, place, turn and scale cannot say it all.
  if (o.matrix.elements.some((v, i) => Math.abs(v - local.elements[i]) > 1e-6)) { o.matrix.copy(local); o.matrixAutoUpdate = false; }
  o.updateMatrixWorld(true);
}
const shift = (q: One, n: THREE.Vector3, far: number): void => move(q.o, new THREE.Matrix4().makeTranslation(n.x * far, n.y * far, n.z * far));

/** Turns, layers and brings out what nobody could see as it was meant. `said` gives the words a material was asked for by. */
export function seated(root: THREE.Object3D, where: string, said: (m: THREE.Material) => string): number {
  root.updateMatrixWorld(true); const list: One[] = [];
  root.traverseVisible(o => { const q = o as THREE.Mesh; if (!q.isMesh || (q as THREE.InstancedMesh).isInstancedMesh) return; const one = read(q, root, said); if (one) list.push(one); });
  if (list.length < 2 || list.length > 700) return 0;
  const solids = list.filter(q => q.solid && q.opaque).sort((a, b) => volume(b) - volume(a)), label = (q: One): string => q.name || q.words.slice(0, 24) || 'a piece';
  const turned = new Map<One, One>(), layered = new Map<One, One>(), out = new Map<One, One>();

  // A disc lying level but cut into an upright face.
  for (const q of list) {
    if (q.solid !== 'drum' || LEVEL.test(spaced(q.name))) continue;
    const S = half(q).multiply(scaleOf(q)), R = Math.max(S.x, S.z), H = 2 * S.y, axis = new THREE.Vector3().setFromMatrixColumn(q.o.matrixWorld, 1).normalize(); if (H >= 0.6 * R || Math.abs(axis.y) <= 0.9) continue;
    const c = middle(q); let best: { f: Face; d: number } | null = null;
    for (const b of solids) {
      if (b === q || b.solid !== 'box' || volume(b) < 3 * volume(q) || Math.abs(new THREE.Vector3().setFromMatrixColumn(b.o.matrixWorld, 1).normalize().y) <= 0.9) continue;
      for (const f of faces(b)) { if (Math.abs(f.n.y) > 0.5 || !over(f, c)) continue; const d = c.dot(f.n) - f.at; if (Math.abs(d) <= H / 2 + 0.012 + 0.08 * R && d - R < 0 && (!best || Math.abs(d) < Math.abs(best.d))) best = { f, d }; }
    }
    if (!best) continue; const { f, d } = best, to = c.clone().addScaledVector(f.n, Math.max(d, H / 2 + 0.001) - d);
    move(q.o, new THREE.Matrix4().makeTranslation(to.x, to.y, to.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axis, f.n))).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))); turned.set(q, f.b);
  }

  // Flat parts on one face: the smaller one in front.
  const on = new Map<One, { f: Face; d: number }>(), all = solids.filter(b => !turned.has(b) && !(b.solid === 'drum' && half(b).y < 0.25 * Math.max(half(b).x, half(b).z))).flatMap(faces);   // a disc is no body for others to lie on
  for (const q of list) {
    const w = world(q), c = middle(q), V = volume(q);
    for (const f of all) {
      if (f.b === q || volume(f.b) < 3 * V || !over(f, c)) continue; const n = reach(w, f.n), deep = n[1] - n[0], d = Math.abs((n[0] + n[1]) / 2 - f.at);
      if (deep >= 0.25 * Math.min(...f.t.map(t => { const r = reach(w, t); return r[1] - r[0]; })) || d > deep / 2 + 0.02 || n[1] < f.at - 0.02) continue;
      if (!on.has(q) || d < on.get(q)!.d) on.set(q, { f, d });
    }
  }
  const groups = new Map<string, One[]>(); for (const [q, { f }] of on) { const key = `${f.b.o.id} ${f.n.toArray().map(v => v.toFixed(3))}`; (groups.get(key) ?? groups.set(key, []).get(key)!).push(q); }
  for (const g of groups.values()) {
    const f = on.get(g[0])!.f, at = (q: One) => { const w = world(q); return [f.n, ...f.t].map(d => reach(w, d)); }, area = (q: One): number => { const [, a, b] = at(q); return (a[1] - a[0]) * (b[1] - b[0]); };
    const meet = (a: One, b: One): boolean => { const A = at(a), B = at(b); return [1, 2].every(i => Math.min(A[i][1], B[i][1]) - Math.max(A[i][0], B[i][0]) > 1e-4); };
    g.sort((a, b) => area(b) - area(a));
    // Those that lie over one that was turned, directly or through others.
    const near = new Set(g.filter(q => turned.has(q))); for (let more = true; more;) { more = false; for (const q of g) if (!near.has(q) && [...near].some(r => meet(q, r))) { near.add(q); more = true; } }
    for (let i = 1; i < g.length; i++) {
      const q = g[i], larger = g.slice(0, i).filter(r => area(r) > area(q) * 1.02 && meet(q, r)); if (!larger.length) continue;
      if (!near.has(q) && !larger.some(r => r.solid && r.opaque && inside(q, r))) continue;
      const front = Math.max(...larger.map(r => at(r)[0][1])), far = front + 0.001 - at(q)[0][1]; if (far <= 1e-6) continue;
      shift(q, f.n, far); layered.set(q, larger[0]);
    }
  }

  // A small thing wholly inside a solid body, just behind one of its faces.
  for (const q of list) {
    if (turned.has(q) || layered.has(q) || WITHIN.test(spaced(q.name))) continue; const V = volume(q);
    for (const b of solids) {
      if (b === q || V >= volume(b) / 4) continue;
      const other = q.words !== b.words, a = (q.m as THREE.MeshStandardMaterial | undefined)?.color, z = (b.m as THREE.MeshStandardMaterial | undefined)?.color;
      if (!other && !(a && z && Math.hypot(a.r - z.r, a.g - z.g, a.b - z.b) > 0.08)) continue; if (!inside(q, b)) continue;
      // The nearest way out: a face of a box or an end of a cylinder, else straight out from the middle or the axis.
      const c = middle(q), v = c.clone().applyMatrix4(b.o.matrixWorld.clone().invert()).sub(b.own.getCenter(new THREE.Vector3())), H = half(b), S = scaleOf(b), ways: { n: THREE.Vector3; share: number; by: number }[] = [], axis = (i: number) => new THREE.Vector3().setFromMatrixColumn(b.o.matrixWorld, i).normalize();
      const w = world(q), out1 = (n: THREE.Vector3, surface: number, share: number): void => { ways.push({ n, share, by: surface + 0.001 - reach(w, n)[1] }); };
      for (const f of faces(b)) { const k = b.solid === 'drum' ? 1 : [0, 1, 2].reduce((m, i) => (Math.abs(axis(i).dot(f.n)) > Math.abs(axis(m).dot(f.n)) ? i : m), 0), h = H.getComponent(k); out1(f.n, f.at, (h - v.getComponent(k) * Math.sign(axis(k).dot(f.n))) / h); }
      if (b.solid !== 'box') { const u = v.clone(); if (b.solid !== 'ball') u.y = 0; const r = Math.max(H.x, H.z), len = u.length(); if (len > 1e-6) { const n = u.multiply(S).transformDirection(new THREE.Matrix4().extractRotation(b.o.matrixWorld)); const centre = b.own.getCenter(new THREE.Vector3()).applyMatrix4(b.o.matrixWorld); out1(n, centre.dot(n) + r * Math.max(S.x, S.z), 1 - len / r); } }
      // What is nearest to the underside is left: brought out there it hangs below the thing, where it is seen by nobody either.
      const best = ways.filter(x => x.share <= 0.3).sort((x, y) => x.share - y.share)[0]; if (!best || best.by <= 0 || best.n.y < -0.5) continue;
      shift(q, best.n, best.by); out.set(q, b); break;
    }
  }

  const tell = (map: Map<One, One>, what: (n: number, body: string) => string): void => {
    if (!map.size) return; const names = [...new Set([...map.keys()].map(label))], shown = names.slice(0, 4), more = map.size - shown.length;
    mended(`${where}: ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''} ${what(map.size, label([...map.values()][0]))}`);
  };
  tell(turned, (_, b) => `stood level and cut into ${b}: turned to face out of it`);
  tell(layered, (_, b) => `hidden behind or inside ${b}, where the smaller of two belongs in front: set in front of it`);
  tell(out, (n, b) => `buried inside ${b}, where nobody sees ${n > 1 ? 'them' : 'it'}: brought out to its face`);
  return new Set([...turned.keys(), ...layered.keys(), ...out.keys()]).size;
}
