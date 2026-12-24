// Many of one kind in the air: a swarm, a cloud, a flock. A few of them are made, each at another moment of its beat and coarser than one that is looked at by itself, and the rest are
// those again: each in a place of its own, a little larger or smaller, and turned a little its own way. What they are is not known here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { brief, mended } from '../mend.ts';
import { coarser } from '../thin.ts';

export interface Bit { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }
/** How many there are, and how far they are spread, in metres: across the way they go, up and down, and along it. */
export interface Many { count: number; spread: [number, number, number] }
const WORDS: Record<string, number> = { few: 8, some: 12, several: 8, dozen: 12, dozens: 40, scores: 60, many: 80, hundred: 100, hundreds: 200, thousands: 400, countless: 400, large: 200, huge: 400, small: 30, dense: 250 }, MOST = 400;
/** What was said of them: a number, a word, true, or { count, spread }; null for one that is alone. */
export function manySaid(what: string, x: unknown, long: number, usual: number): Many | null {
  if (x === undefined || x === null || x === false || (typeof x === 'string' && /^(none|no)$/i.test(x))) return null; const o = (typeof x === 'object' && !Array.isArray(x) ? x : { count: x }) as Record<string, unknown>, said = o.count ?? o.number ?? o.many ?? o.n ?? o.size, word = typeof said === 'string' ? said.toLowerCase().split(/[^a-z]+/).map(w => WORDS[w]).find(n => n !== undefined) : undefined;
  let n = typeof said === 'number' && Number.isFinite(said) ? said : typeof said === 'string' && Number.isFinite(Number(said)) ? Number(said) : word ?? usual; if (n > MOST) { mended(`${what}: ${brief(n)} of them; ${MOST} are made, which looks no different`); n = MOST; } n = Math.max(2, Math.round(n)); const w = long * 2.7 * n ** (1 / 3), s = o.spread ?? o.wide ?? o.width, own = Array.isArray(s) ? s.map(Number) : typeof s === 'number' ? [s, 0.5 * s, s] : [1.25 * w, 0.62 * w, w];
  return { count: n, spread: [0, 1, 2].map(i => Math.max(2 * long, Math.min(600, Number.isFinite(own[i]) ? own[i] : w))) as [number, number, number] };
}
const rnd = (i: number, salt: number): number => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
/** All of them, piece by piece, about the middle of the swarm, going to +Z. `long` is how large one is, wing tip to wing tip or nose to tail. */
export function swarmOf(makes: Bit[][], m: Many, long: number, seed: number, /** They stand about on the ground, which is so high at a place, each turned no further than so many degrees. */ stand?: { y: (x: number, z: number) => number; turn: number }): { bits: Bit[]; at: THREE.Vector3[] } {
  const at: THREE.Vector3[] = [], [X, Y, Z] = m.spread; if (stand) for (let t = 0; at.length < m.count && t < m.count * 70; t++) { const a = rnd(t, seed + 1) * 2 * Math.PI, r = Math.sqrt(rnd(t, seed + 2)) ** 1.2, p = new THREE.Vector3((Math.cos(a) * r * X) / 2, 0, (Math.sin(a) * r * Z) / 2); if (!at.some(q => q.distanceTo(p) < long * (t > m.count * 35 ? 0.5 : 0.85))) at.push(p.setY(stand.y(p.x, p.z))); } else for (let t = 0; at.length < m.count && t < m.count * 70; t++) {
    // Denser in the middle, thinning out to its edges, with a thread or two trailing.
    const d = new THREE.Vector3(rnd(t, seed + 1) * 2 - 1, rnd(t, seed + 2) * 2 - 1, rnd(t, seed + 3) * 2 - 1); if (d.lengthSq() > 1 || d.lengthSq() < 1e-6) continue; d.multiplyScalar(d.length() ** 0.35); const p = new THREE.Vector3(d.x * X / 2, d.y * Y / 2 + 0.16 * Y * Math.sin((d.z * 2.1 + seed) * 1.7), d.z * Z / 2); if (at.some(q => q.distanceTo(p) < long * (t > m.count * 35 ? 0.35 : 0.72))) continue; at.push(p);
  }
  const fine = Math.max(0.0025, Math.min(0.012, 0.0022 * Math.sqrt(m.count / 20))) * long, few = makes.map(l => l.map(q => { let g: THREE.BufferGeometry | null = null; try { g = coarser(q.geometry, fine); } catch { /* where the simplifier was not started they are as fine as one alone */ } return { ...q, geometry: g ?? q.geometry }; })), lists = new Map<string, { m: THREE.Material; l: THREE.BufferGeometry[] }>();
  at.forEach((p, i) => { const M = new THREE.Matrix4().compose(p, stand ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((rnd(i, 8) * 2 - 1) * stand.turn * Math.PI) / 180) : new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * (rnd(i, 7) - 0.5), 0.55 * (rnd(i, 8) - 0.5) + 0.3 * Math.sin(p.x / X * 2.2 + p.y / Y), 0.6 * (rnd(i, 9) - 0.5), 'YXZ')), new THREE.Vector3().setScalar(0.88 + 0.24 * rnd(i, 10))); for (const q of few[i % few.length]) { const e = lists.get(q.name) ?? lists.set(q.name, { m: q.material, l: [] }).get(q.name)!; const g = q.geometry.clone().applyMatrix4(M); e.l.push(g.index ? g : withIndex(g)); } });
  return { at, bits: [...lists].flatMap(([name, e]) => { const g = mergeGeometries(e.l); if (!g) return []; g.computeBoundingBox(); g.computeBoundingSphere(); return [{ name, geometry: g, material: e.m }]; }) };
}
const withIndex = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const n = g.getAttribute('position').count; g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); return g; };
