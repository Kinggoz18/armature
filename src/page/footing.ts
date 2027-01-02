// What is put on something stands flat there. A place is said by eye, "at the front of the bed", and half of a crate's foot is then over the edge of what
// closes the bed off: it would stand on that edge, up in the air. The nearest place where all of its foot is on one level is what was meant.
import * as THREE from 'three';
import { feeler, treeOf } from './feel.ts';

/** How far, along [x, y, z], a thing is moved to stand flat on what it was put on; null when it does already, does not stand on it at all, or nothing flat is near. */
export function flatPlace(made: THREE.Object3D, on: THREE.Object3D, level: number): THREE.Vector3 | null {
  made.updateMatrixWorld(true); on.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(made), box = new THREE.Box3().setFromObject(on); if (b.isEmpty() || box.isEmpty() || Math.abs(b.min.y - level) > 0.03) return null;
  const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), room = box.getSize(new THREE.Vector3()), foot = Math.max(s.x, s.z); if (s.x > room.x * 1.05 || s.z > room.z * 1.05 || foot < 0.04) return null;
  const list: THREE.Mesh[] = []; on.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && m.geometry?.getAttribute('position')) list.push(m); }); const ask = feeler(list), flat = Math.max(0.012, Math.min(0.03, 0.05 * foot));
  /** The levels under its foot at a place, as seen from above; far below where there is nothing, as between two planks of a deck. */
  const under = (x: number, z: number, part = 1.04, N = 11): number[] => { const l: number[] = []; for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) l.push(Math.max(-1e3, ...ask(x + ((i / (N - 1)) - 0.5) * part * s.x, z + ((k / (N - 1)) - 0.5) * part * s.z, box.max.y + 0.5, -1, room.y + 1).filter(f => f.up > 0.5).map(f => f.y))); return l; };
  /** Whether something of it goes through the thing where it stands: a side wall, higher than the thing or lower, thick or a mere sheet. A board above it does not. */
  const own = list.map(m => ({ m, box: new THREE.Box3().setFromObject(m), inv: m.matrixWorld.clone().invert() })), here = new THREE.Box3(), rises = (x: number, z: number, y: number): boolean => { here.min.set(x - 0.49 * s.x, y + 0.006, z - 0.49 * s.z); here.max.set(x + 0.49 * s.x, y + Math.max(2 * flat, s.y - 0.01), z + 0.49 * s.z); return own.some(k => k.box.intersectsBox(here) && !!treeOf(k.m.geometry)?.intersectsBox(here, k.inv)); };
  const now = under(c.x, c.z, 0.98), all = now.length, through = rises(c.x, c.z, level); if ((!through && now.filter(y => Math.abs(y - level) < flat).length >= 0.45 * all) || now.filter(y => y > level + s.y).length > 0.6 * all) return null;   // on it already, and nothing comes up through it; or on a shelf in it, with a board above
  for (let r = foot / 8; r <= 1.7 * foot; r += foot / 8) { let best: { d: THREE.Vector3; far: number } | null = null; for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI, x = c.x + r * Math.cos(a), z = c.z + r * Math.sin(a), l = under(x, z), top = Math.max(...l); if (top <= -1e3 /* nothing at all is level too, and nobody stands on it */ || l.filter(y => top - y < flat).length < 0.75 * l.length || rises(x, z, top)) continue; const far = Math.abs(top - level); if (!best || far < best.far - 0.02) best = { d: new THREE.Vector3(x - c.x, top - b.min.y, z - c.z), far }; } if (best) return best.d; }
  return null;
}
