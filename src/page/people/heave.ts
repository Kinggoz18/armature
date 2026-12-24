// Something low that is pulled out or up with both hands: a root, a stake, a weed, a peg. It stays where it is stuck; the arms are nearly straight to it, the hips
// go back behind the feet and the knees bend, by as much as its height asks for on their own bones.
import * as THREE from 'three';
import { bonesOf, type PoseSpec, type Size } from './bones.ts';
import { type V3 } from './field.ts';

/** How somebody stands to it: how far the back and the knees bend, how far the hips go back, and how far before them it is, the lengths in heights. */
export interface Heave { bend: number; knee: number; back: number; ahead: number; cost: number }
const over = (x: number, by: number): number => (Math.max(0, x) / by) ** 2, FEET: PoseSpec['feet'] = [{ z: 0.03, x: 0.1, out: 18 }, { z: -0.03, x: 0.1, out: 18 }];
export const heaveSpec = (h: Pick<Heave, 'bend' | 'knee' | 'back'>, H: number): PoseSpec => ({ name: 'stand', spine: { bend: h.bend }, head: { turn: 0, nod: -10, tilt: 0 }, arms: [{}, {}], legs: [{}, {}], knee: h.knee, feet: FEET, hips: [0, h.back * H] });
/** The way to stand that takes the least, for hands that have to be at a height over the ground, in the measure of the body. */
export function heaveTo(size: Size, high: number): Heave | null {
  const H = size.height, arm = 0.95 * (size.upper + size.fore) + 0.3 * size.hand; let best: Heave | null = null;
  for (let knee = 8; knee <= 92; knee += 7) for (let bend = 6; bend <= 84; bend += 6) for (const back of [-0.02, -0.07, -0.12, -0.17, -0.22]) {
    const b = bonesOf(size, heaveSpec({ bend, knee, back }, H), 0); if (b.legs.some(l => l.bend < 2)) continue; const y = (b.arms[0].shoulder[1] + b.arms[1].shoulder[1]) / 2, z = (b.arms[0].shoulder[2] + b.arms[1].shoulder[2]) / 2, half = Math.abs(b.arms[1].shoulder[0] - b.arms[0].shoulder[0]) / 2, down = y - high, flat = Math.sqrt(Math.max(0, arm * arm - half * half * 0.55)), left = flat * flat - down * down; if (left < 0) continue;
    // It is before the feet, and not between them; the weight hangs back from it.
    const ahead = z + Math.sqrt(left); if (ahead < 0.17 * H || ahead > 0.52 * H) continue; const weight = 0.55 * b.pelvis.at[2] + 0.45 * b.chest.at[2], cost = 0.5 * over(bend - 34, 34) + 0.3 * over(18 - bend, 18) + 0.4 * over(knee - 44, 34) + 0.35 * over(26 - knee, 20) + 0.6 * over(weight + 0.03 * H, 0.09 * H) + 0.5 * over(-weight - 0.13 * H, 0.07 * H) + 0.4 * over(ahead / H - 0.36, 0.1); if (!best || cost < best.cost) best = { bend, knee, back, ahead: ahead / H, cost };
  } return best;
}
/** What is pulled out by its words, and what stands where a point is. */
export const PULLS = /\b(?:pull|tug|heav|yank|wrench|haul|prise|pry|draw|lift|eas|work)\w*\b.*\b(?:out|up|free|loose|from the (?:soil|ground|earth|mud|stone|bed|sand|snow))\b|\buproot|\b(?:pull|tug|heav|yank)\w*\b.*\b(?:weeds?|roots?|stakes?|pegs?|carrots?|turnips?|parsnips?|beets?|radish\w*|leeks?|tent.?pegs?|stump)\b/i;
export function slenderAt(o: THREE.Object3D, y: number): { at: V3; r: number } {
  const b = new THREE.Box3().setFromObject(o), v = new THREE.Vector3(), near: V3[] = [], h = Math.max(0.02, 0.12 * (b.max.y - b.min.y)); o.updateMatrixWorld(true); o.traverse(q => { const m = q as THREE.Mesh, P = m.isMesh ? m.geometry.getAttribute('position') : null; if (P) for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.y - y) < h) near.push(v.toArray() as V3); } }); const c = b.getCenter(new THREE.Vector3()); if (near.length < 4) return { at: [c.x, y, c.z], r: Math.min(0.045, (b.max.x - b.min.x) / 2) };
  const x = near.reduce((a, q) => a + q[0], 0) / near.length, z = near.reduce((a, q) => a + q[2], 0) / near.length, far = near.map(q => Math.hypot(q[0] - x, q[2] - z)).sort((a, q) => a - q); return { at: [x, y, z], r: Math.min(0.05, Math.max(0.008, far[Math.floor(0.6 * far.length)])) };
}
