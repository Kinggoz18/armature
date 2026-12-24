// What somebody writes, draws or paints in lies under the hand: on its back, its face up and its far end a little raised. A book is often put on its edge,
// since that is how it looks on a shelf, and nobody can write in one that stands before their knees.
import * as THREE from 'three';
import { type V3 } from './field.ts';

const Y = new THREE.Vector3(0, 1, 0);
/** The thin way of a flat thing in the world, and how large it is, the largest first: a book, a sheet, a pad, a slate. Null for what is not flat, or as large as a board on a wall. */
export function flatness(o: THREE.Object3D): { thin: THREE.Vector3; size: V3 } | null {
  o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), k = o.getWorldScale(new THREE.Vector3()), b = new THREE.Box3(), v = new THREE.Vector3(); o.traverse(q => { const m = q as THREE.Mesh, P = m.isMesh && !m.userData.armatureAir ? m.geometry.getAttribute('position') : null; if (P) for (let i = 0; i < P.count; i++) b.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); }); if (b.isEmpty()) return null;
  const s = b.getSize(new THREE.Vector3()).multiply(k), all = [s.x, s.y, s.z], i = all.indexOf(Math.min(...all)), size = [...all].sort((x, y) => y - x) as V3; if (size[0] > 0.95 || size[1] < 0.06 || size[2] > 0.36 * size[1]) return null;
  return { thin: new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).transformDirection(o.matrixWorld), size };
}
/** Laid on its back where it is, its lower edge to whoever is at `from`, its far end raised by so many degrees; false where it lies already or leans on something. */
export function layBack(o: THREE.Object3D, from: V3, tilt = 9): boolean {
  const f = flatness(o); if (!f || Math.abs(f.thin.y) > 0.3) return false; const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), to = new THREE.Vector3(from[0] - c.x, 0, from[2] - c.z), n = f.thin.clone().setY(0).normalize(); if (to.lengthSq() < 1e-6) to.set(0, 0, 1); to.normalize();
  // The face that looks to them comes up; what was its top is its far end.
  if (n.dot(to) < 0) n.negate(); const a = THREE.MathUtils.degToRad(tilt), away = to.clone().negate(), face = Y.clone().multiplyScalar(Math.cos(a)).addScaledVector(away, -Math.sin(a)), far = away.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a)), was = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, n), Y, n), is = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(far, face), far, face), turn = new THREE.Quaternion().setFromRotationMatrix(is.multiply(was.transpose()));
  shifted(o, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))); shifted(o, new THREE.Matrix4().makeTranslation(0, b.min.y - new THREE.Box3().setFromObject(o).min.y, 0)); return true;
}
/** A thing moved or turned as a whole, with the places on it that are named. */
export function shifted(o: THREE.Object3D, M: THREE.Matrix4): void {
  const v = new THREE.Vector3(); o.applyMatrix4(M); o.updateMatrixWorld(true); for (const p of new Set([...Object.values((o as { places?: Record<string, unknown> }).places ?? {}), ...((o.userData.armatureRests as unknown[] | undefined) ?? [])])) if (Array.isArray(p) && p.length === 3) v.fromArray(p as number[]).applyMatrix4(M).toArray(p as number[]); (o.userData.armatureRest as THREE.Matrix4 | undefined)?.premultiply(M);
}
/** What is done on a sheet or in a book: written, drawn, sketched, signed. */
export const WRITES = /\b(?:writ(?:e|es|ing|ten)|draw(?:s|ing)?\b(?!\s+(?:water|a bow|the bow|back|near|up|out|curtain|the curtain))|sketch\w*|scribbl\w*|scrawl\w*|doodl\w*|jot\w*|not(?:es|ing) down|tak(?:es|ing) (?:down )?notes|calligraph\w*|illuminat(?:es|ing) (?:a |the )?(?:manuscript|letter|book|page|initial)|illustrat\w*|sign(?:s|ing)\b|colou?r(?:s|ing) in|do(?:es|ing) (?:his |her |their )?(?:homework|a crossword))/i;
