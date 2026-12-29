// Separate clips for a GLB file. The clip "motion" plays the scene as it is; a game needs each movement by itself, on the skeleton and on the spot.
// Who is described keeps what it takes to give it a skeleton and to pose that with another movement, and nothing of this runs until a file is asked for.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { MotionSystem, Motion } from './motion.ts';

/** One movement of a figure: `at` puts its bones where they are at a time; what it returns turns all of them together, for who spins. */
export interface Clip { name: string; seconds: number; loop: boolean; at(t: number): THREE.Matrix4 | void }
export interface Bound { bones: THREE.Bone[]; skeleton: THREE.Skeleton; clips: Clip[] }
/** A piece of a figure as the skeleton takes it: its name without the figure's, and its shape in the figure's own frame. */
export interface Part { name: string; geometry: THREE.BufferGeometry }
export interface Figure { id: string; /** From the figure's own frame to the group's. */ turn: THREE.Matrix4; /** Its movement in the scene, which these clips stand for. */ own: Motion | null; /** With no parts: the skeleton it already hangs on. With parts: they are given one, and each its bones and weights. */ bind(parts: Part[] | null): Bound; /** For who was made in the middle of a movement: the same made once more standing, with its skeleton, and each piece with its bones and weights. */ rest?(): { pieces: Part[]; bound: Bound } }

export const FIGURES = new WeakMap<THREE.Object3D, Figure>();

interface Made { owner: string | null; kind: string; seconds: number; tracks: THREE.KeyframeTrack[] }
type Still = [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3];
const keep = (l: THREE.Object3D[]): Still[] => l.map(o => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]), put = (l: Still[]) => { for (const [o, p, q, s] of l) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); } };

/** Every object's place at so many moments, and tracks for what is to be kept of it: all of a skeleton, or only what moves. */
function sampled(objects: THREE.Object3D[], seconds: number, fps: number, pose: (t: number, k: number, n: number) => void, all: boolean): THREE.KeyframeTrack[] {
  const n = Math.max(2, Math.round(seconds * fps) + 1), times = Float32Array.from({ length: n }, (_, k) => (seconds * k) / (n - 1)), of = [['position', 3], ['quaternion', 4], ['scale', 3]] as const, data = objects.map(() => of.map(([, size]) => new Float32Array(n * size)));
  for (let k = 0; k < n; k++) { pose(times[k], k, n); objects.forEach((o, i) => { o.position.toArray(data[i][0], 3 * k); o.quaternion.toArray(data[i][1], 4 * k); o.scale.toArray(data[i][2], 3 * k); }); }
  const tracks: THREE.KeyframeTrack[] = [];
  objects.forEach((o, i) => of.forEach(([what, size], j) => { const a = data[i][j]; let moves = false; for (let k = size; k < a.length && !moves; k++) moves = Math.abs(a[k] - a[k % size]) > 1e-6; if (moves || (all && what !== 'scale')) tracks.push(new (what === 'quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(`${o.uuid}.${what}`, times, a)); }));
  return tracks;
}

/** The meshes of a still figure are given bones: for as long as the file is written, and taken away again. */
function skinned(group: THREE.Object3D, f: Figure, meshes: THREE.Mesh[], back: (() => void)[]): Bound {
  const holder = new THREE.Group(); holder.name = `${group.name}-skeleton`; f.turn.decompose(holder.position, holder.quaternion, holder.scale); group.add(holder); back.push(() => { holder.removeFromParent(); }); group.updateMatrixWorld(true);
  const own = holder.matrixWorld.clone().invert(), parts = meshes.map(m => { const geometry = m.geometry.clone().applyMatrix4(own.clone().multiply(m.matrixWorld)); if (!geometry.index) geometry.setIndex([...Array(geometry.getAttribute('position').count).keys()]); return { name: m.name.slice(group.name.length + 1), geometry }; });
  const b = f.bind(parts); for (const o of b.bones) holder.add(o); holder.updateMatrixWorld(true);
  meshes.forEach((m, i) => {
    const s = new THREE.SkinnedMesh(parts[i].geometry, m.material); s.name = m.name; s.uuid = m.uuid; s.userData = m.userData; s.castShadow = m.castShadow; s.receiveShadow = m.receiveShadow; s.visible = m.visible; s.bind(b.skeleton, new THREE.Matrix4());
    const at = group.children.indexOf(m); group.children[at] = s; s.parent = group; back.push(() => { group.children[at] = m; s.geometry.dispose(); });
  });
  return b;
}

/** Who moves already hangs on bones: those are gathered under one node, which is what an editor calls the skeleton. One made once more standing takes the
 * scene's place for as long as the file is written: its bones are put as the scene's are and known as them, so that "motion" moves them as before. */
function rigged(group: THREE.Object3D, f: Figure, meshes: THREE.SkinnedMesh[], back: (() => void)[]): Bound {
  const children = [...group.children], old = meshes[0].skeleton.bones, holder = new THREE.Group(); holder.name = `${group.name}-skeleton`;
  back.push(() => { group.children.length = 0; group.children.push(...children); for (const c of children) c.parent = group; });
  const again = f.rest?.(), b = again?.bound ?? f.bind(null); group.add(holder);
  if (again) {
    for (const o of b.bones) { const was = old.find(q => q.name === o.name); if (was) { o.uuid = was.uuid; o.position.copy(was.position); o.quaternion.copy(was.quaternion); o.scale.copy(was.scale); } }
    for (const o of old) o.removeFromParent();
    for (const m of meshes) {
      const piece = again.pieces.find(p => p.name === m.name.slice(group.name.length + 1)), s = new THREE.SkinnedMesh(piece?.geometry ?? m.geometry, m.material);
      s.name = m.name; s.uuid = m.uuid; s.userData = m.userData; s.castShadow = m.castShadow; s.receiveShadow = m.receiveShadow; s.visible = m.visible; s.bind(b.skeleton, new THREE.Matrix4());
      group.children[group.children.indexOf(m)] = s; s.parent = group;
    }
  }
  for (const o of b.bones) holder.add(o);
  return b;
}

/** What is in a hand or in the mouth goes with the bone it is nearest to. */
function held(arm: Arm, group: THREE.Object3D, bones: THREE.Bone[]): { o: THREE.Object3D; bone: THREE.Bone; rel: THREE.Matrix4 }[] {
  const hands = bones.filter(b => /^(hand-(right|left)|head|chest)$/.test(b.name)), at = new THREE.Vector3(), p = new THREE.Vector3();
  if (!hands.length) return [];
  return arm.scene.children.filter(o => o.userData.armatureHeldBy === group).map(o => { new THREE.Box3().setFromObject(o).getCenter(at); const far = (b: THREE.Bone) => b.getWorldPosition(p).distanceTo(at), bone = hands.reduce((a, b) => (far(b) < far(a) ? b : a)); o.updateWorldMatrix(true, false); return { o, bone, rel: bone.matrixWorld.clone().invert().multiply(o.matrixWorld) }; });
}

/** The clips beside "motion". `back` puts the scene as it was, and is run after the file is written. */
export function clipsOf(arm: Arm, motion: MotionSystem | null, fps: number, maxSeconds: number): { animations: THREE.AnimationClip[]; back(): void } {
  const made: Made[] = [], back: (() => void)[] = [], covered = new Set<Motion>(), groups: THREE.Object3D[] = [];
  motion?.renderAt(0); arm.scene.updateMatrixWorld(true); arm.scene.traverse(o => { if (FIGURES.has(o)) groups.push(o); });
  for (const group of groups) {
    const f = FIGURES.get(group)!, meshes = group.children.filter((c): c is THREE.Mesh => !!(c as THREE.Mesh).isMesh && c.name.startsWith(`${group.name}-`)), bones = meshes.filter(m => (m as THREE.SkinnedMesh).isSkinnedMesh).length;
    if (!meshes.length || (bones && bones !== meshes.length)) continue;
    const b = bones ? rigged(group, f, meshes as THREE.SkinnedMesh[], back) : skinned(group, f, meshes, back); if (f.own) covered.add(f.own); arm.scene.updateMatrixWorld(true);
    const carried = held(arm, group, b.bones), objects = [...b.bones, ...carried.map(h => h.o)], was = keep(objects), size = new THREE.Vector3(), m = new THREE.Matrix4();
    for (const c of b.clips) {
      const seconds = Math.min(c.seconds, maxSeconds);
      made.push({ owner: f.id, kind: c.name, seconds, tracks: sampled(objects, seconds, fps, (t, k, n) => {
        // What goes round ends exactly where it began.
        const turn = c.at(c.loop && k === n - 1 ? 0 : t); if (turn) for (const o of b.bones) m.compose(o.position, o.quaternion, o.scale).premultiply(turn).decompose(o.position, o.quaternion, o.scale);
        if (carried.length) b.bones[0].parent!.updateMatrixWorld(true);
        for (const h of carried) { h.bone.updateWorldMatrix(true, false); m.copy(h.bone.matrixWorld).multiply(h.rel); if (h.o.parent) m.premultiply(h.o.parent.matrixWorld.clone().invert()); m.decompose(h.o.position, h.o.quaternion, size); }
      }, true) });
      put(was);
    }
    put(was);
  }
  if (motion) {
    const objects: THREE.Object3D[] = []; arm.scene.traverse(o => { if (o !== arm.scene) objects.push(o); });
    for (const one of motion.motions) {
      if (covered.has(one)) continue;
      const d = one.loop === 'pingpong' ? 2 * one.duration : one.duration, seconds = Math.min(Number.isFinite(d) && d > 0 ? d : motion.duration(), maxSeconds), tracks = sampled(objects, seconds, fps, t => motion.renderAt(t, one), false);
      if (tracks.length) made.push({ owner: one.owner ?? null, kind: one.label ?? one.name, seconds, tracks });
    }
    motion.renderAt(0);
  }
  // With one figure in the file its movements go by their own names.
  const several = new Set(made.map(c => c.owner).filter(Boolean)).size > 1, taken = new Set(['motion']);
  const animations = made.map(c => { const base = c.owner && several ? `${c.owner}:${c.kind}` : c.kind; let name = base; for (let i = 2; taken.has(name); i++) name = `${base}-${i}`; taken.add(name); return new THREE.AnimationClip(name, c.seconds, c.tracks); });
  return { animations, back: () => { for (let i = back.length - 1; i >= 0; i--) back[i](); arm.scene.updateMatrixWorld(true); } };
}
