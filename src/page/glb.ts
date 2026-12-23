// The scene as a binary glTF file. Motion is sampled at fixed steps through
// renderAt(t), so the file plays what the harness measured: timelines, animate() functions and
// baked physics alike become keyframe tracks on position, rotation and scale.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Arm } from './arm.ts';
import type { MotionSystem } from './motion.ts';

export interface GlbResult { base64: string; bytes: number; animated: number; seconds: number; notes: string[] }

export async function exportGlb(arm: Arm, motion: MotionSystem | null, fps: number, maxSeconds: number): Promise<GlbResult> {
  const notes: string[] = [];
  const duration = motion ? motion.duration() : 0, seconds = Math.min(duration, maxSeconds);
  if (duration > maxSeconds) notes.push(`the motion runs ${duration.toFixed(1)} s; the file holds the first ${maxSeconds} s`);
  const animations: THREE.AnimationClip[] = [];
  let animated = 0;
  if (motion && seconds > 0) {
    const objects: THREE.Object3D[] = []; arm.scene.traverse(o => { if (o !== arm.scene) objects.push(o); });
    const n = Math.max(2, Math.round(seconds * fps) + 1), times = Float32Array.from({ length: n }, (_, k) => (seconds * k) / (n - 1));
    const P = objects.map(() => new Float32Array(n * 3)), Q = objects.map(() => new Float32Array(n * 4)), S = objects.map(() => new Float32Array(n * 3));
    let hidden = 0;
    for (let k = 0; k < n; k++) {
      motion.renderAt(times[k]);
      objects.forEach((o, i) => { o.position.toArray(P[i], k * 3); o.quaternion.toArray(Q[i], k * 4); o.scale.toArray(S[i], k * 3); if (k > 0 && o.visible !== (motion.baseOf(o)?.visible ?? o.visible)) hidden++; });
    }
    motion.renderAt(0);
    if (hidden) notes.push('some objects are shown or hidden over time; glTF has no visibility track, so the file keeps them as they are at t = 0');
    const moves = (a: Float32Array, size: number) => { for (let k = size; k < a.length; k++) if (Math.abs(a[k] - a[k % size]) > 1e-6) return true; return false; };
    const tracks: THREE.KeyframeTrack[] = [];
    objects.forEach((o, i) => {
      const before = tracks.length;
      if (moves(P[i], 3)) tracks.push(new THREE.VectorKeyframeTrack(`${o.uuid}.position`, times, P[i]));
      if (moves(Q[i], 4)) tracks.push(new THREE.QuaternionKeyframeTrack(`${o.uuid}.quaternion`, times, Q[i]));
      if (moves(S[i], 3)) tracks.push(new THREE.VectorKeyframeTrack(`${o.uuid}.scale`, times, S[i]));
      if (tracks.length > before) animated++;
    });
    if (tracks.length) animations.push(new THREE.AnimationClip('motion', seconds, tracks));
  }
  let hemis = 0; arm.scene.traverse(o => { if ((o as THREE.HemisphereLight).isHemisphereLight) hemis++; });
  if (hemis) notes.push(`${hemis} hemisphere light${hemis > 1 ? 's are' : ' is'} left out: glTF carries directional, point and spot lights only`);
  // The exporter turns a normal map round on a canvas, which takes no raw numbers: those maps go in as pictures. A sun over a wide land has two
  // shadow maps, which it does not know: the ordinary sun stands in for it.
  const back: (() => void)[] = [], drawn = new Map<THREE.Texture, THREE.Texture>(), pictured = (t: THREE.DataTexture): THREE.Texture => { let c = drawn.get(t); if (!c) { const { data, width, height } = t.image as { data: Uint8Array; width: number; height: number }, el = document.createElement('canvas'); el.width = width; el.height = height; el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0); c = new THREE.CanvasTexture(el); c.wrapS = t.wrapS; c.wrapT = t.wrapT; c.flipY = t.flipY; c.repeat.copy(t.repeat); drawn.set(t, c); } return c; };
  arm.scene.traverse(o => { for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) { const n = m?.normalMap as THREE.DataTexture | null | undefined; if (n?.isDataTexture && (n.image as { data?: unknown })?.data instanceof Uint8Array) { m.normalMap = pictured(n); back.push(() => { m.normalMap = n; }); } } }); const wide = arm.scene.getObjectByName('look-sun-wide') as THREE.Light | undefined, sun = arm.scene.getObjectByName('look-sun') as THREE.Light | undefined; if (wide && sun && !sun.intensity) { sun.intensity = wide.intensity; back.push(() => { sun.intensity = 0; }); }
  let buffer: ArrayBuffer; try { buffer = await new GLTFExporter().parseAsync(arm.scene, { binary: true, animations, onlyVisible: false }) as ArrayBuffer; } finally { back.forEach(f => f()); }
  const b = new Uint8Array(buffer);
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { base64: btoa(s), bytes: b.length, animated, seconds, notes };
}
