// What is seen to move. A scene can have all its movement where nobody sees it, or so little that nobody would: a clock whose hands stood still, a swing that hung, and both passed as
// scenes that move, since something in the program went on. So it is looked at as it goes: how much of the picture changes, and which things go how far across it.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Passes } from './passes.ts';
import type { MotionSystem } from './motion.ts';
import { lensAt } from './picture.ts';
import { wholeOf } from './marks.ts';
import { isBackdropMesh, shown } from './sense.ts';

export interface Stirs { /** The share of the picture that is ever another than at the start. */ share: number; /** What goes somewhere or bends, and how far across the picture its quickest place goes, as a share of its width. */ moves: { name: string; far: number }[]; /** What was described as what the picture is of, or as part of what happens, and stays as it is. */ still: string[] }

/** Places of a thing that show how it moves: its bones, and the corners of what it is made of. */
function placesOf(m: THREE.Mesh, out: (() => THREE.Vector3)[]): void {
  const bones = (m as THREE.SkinnedMesh).isSkinnedMesh ? (m as THREE.SkinnedMesh).skeleton?.bones : undefined; if (bones?.length) { for (const b of bones) out.push(() => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)); return; }
  const g = m.geometry; if (!g?.getAttribute('position')) return; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!; if (b.isEmpty()) return; /* read when asked: what waves or fills reshapes its box as it goes */ for (let i = 0; i < 8; i++) out.push(() => new THREE.Vector3((i & 4 ? b.max : b.min).x, (i & 2 ? b.max : b.min).y, (i & 1 ? b.max : b.min).z).applyMatrix4(m.matrixWorld));
}
export function stirs(arm: Arm, passes: Passes, motion: MotionSystem | null, subject: THREE.Object3D[], shape: number, n = 9): Stirs {
  const entry = arm.cameras.values().next().value, c = entry?.camera as THREE.PerspectiveCamera | undefined, long = motion ? Math.min(motion.duration(), 9) : 0; if (!c?.isPerspectiveCamera || !motion || !motion.motions.length || !(long > 0)) return { share: 0, moves: [], still: subject.map(o => o.name).filter(Boolean) };
  const w = shape >= 1 ? 200 : Math.max(60, Math.round(200 * shape)), h = Math.max(50, Math.round(w / shape)), was = { aspect: c.aspect, fov: c.fov }; c.aspect = w / h; c.fov = lensAt(c, was.fov, w / h); c.updateProjectionMatrix();
  try {
    const top = (m: THREE.Object3D): THREE.Object3D => { const own = wholeOf(m); if (own) return own; let p = m; while (p.parent && p.parent !== arm.scene) p = p.parent; return p; }, things = new Map<THREE.Object3D, (() => THREE.Vector3)[]>(); arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !shown(m) || isBackdropMesh(m)) return; const t = top(m), l = things.get(t) ?? []; if (l.length < 260) placesOf(m, l); things.set(t, l); });
    const first = new Map<THREE.Object3D, THREE.Vector3[]>(), far = new Map<THREE.Object3D, number>(), changed = new Uint8Array(w * h), v = new THREE.Vector3(); let start: Uint8Array | null = null;
    for (let k = 0; k < n; k++) {
      motion.renderAt((long * (k + (k % 2 ? 0.37 : 0))) / n); arm.scene.updateMatrixWorld(true); c.updateMatrixWorld(true); const px = passes.beauty(arm.scene, c, w, h).rgba.slice(); if (!start) start = px; else for (let i = 0; i < changed.length; i++) if (!changed[i] && Math.max(Math.abs(px[4 * i] - start[4 * i]), Math.abs(px[4 * i + 1] - start[4 * i + 1]), Math.abs(px[4 * i + 2] - start[4 * i + 2])) > 12) changed[i] = 1;
      for (const [t, l] of things) { const at = l.map(f => f().project(c).clone()); if (!k) { first.set(t, at); continue; } const p0 = first.get(t)!; let d = far.get(t) ?? 0; for (let i = 0; i < at.length; i++) { const p = at[i], q = p0[i]; if (p.z > 1 || q.z > 1 || Math.max(Math.abs(p.x), Math.abs(p.y)) > 1.15 && Math.max(Math.abs(q.x), Math.abs(q.y)) > 1.15) continue; d = Math.max(d, Math.hypot(v.x = (p.x - q.x) / 2, (v.y = p.y - q.y) / 2 / shape)); } far.set(t, d); }
    }
    let sum = 0; for (const x of changed) sum += x; const moves = [...far].filter(([t, d]) => t.name && d > 0.004).map(([t, d]) => ({ name: t.name, far: d })).sort((a, b) => b.far - a.far).slice(0, 10), names = new Set(moves.map(m => m.name));
    return { share: sum / changed.length, moves, still: [...new Set([...subject.map(o => top(o)), ...[...things.keys()].filter(t => t.userData.armatureDescribed === 'subject')])].map(o => o.name).filter(x => x && !names.has(x)).slice(0, 8) };
  } finally { motion.renderAt(0); c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); }
}
/** The same in words: what goes, what does not, and whether anybody would see it. */
export function toldOf(s: Stirs): { fault: string | null; line: string } {
  const pc = (x: number): string => (x >= 0.01 ? `${Math.round(100 * x)}%` : `${(100 * x).toFixed(1)}%`), goes = s.moves.length ? `these go somewhere or bend, with how far across the picture: ${s.moves.map(m => `${m.name} ${pc(m.far)}`).join(', ')}` : 'nothing goes anywhere', line = `As it runs ${pc(s.share)} of the picture changes; ${goes}${s.still.length ? `; these never move: ${s.still.join(', ')}` : ''}`;
  return { fault: s.share < 0.0025 ? `it is to move, and nobody sees it move: in nine seconds ${pc(s.share)} of the picture changes${s.moves.length ? ` (${s.moves[0].name} goes ${pc(s.moves[0].far)} of its width)` : ''}. Let what was asked for go further or faster, where it is seen` : null, line };
}
