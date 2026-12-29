// The scene as a binary glTF file. Motion is sampled at fixed steps through
// renderAt(t), so the file plays what the harness measured: timelines, animate() functions and
// baked physics alike become keyframe tracks on position, rotation and scale.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Arm } from './arm.ts';
import type { MotionSystem } from './motion.ts';
import { clipsOf } from './clips.ts';

export interface GlbResult { base64: string; bytes: number; animated: number; seconds: number; notes: string[] }

/** glTF holds no colour above one, and the kit lightens a picture by a factor that is: such a factor goes into the picture itself, and colours of corners stop at one. What was changed is put back afterwards. */
function within(scene: THREE.Object3D, back: (() => void)[]): void {
  const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055), done = new Map<string, THREE.Texture | null>(), seen = new Set<unknown>();
  const lightened = (t: THREE.Texture, k: THREE.Color): THREE.Texture | null => {
    const key = `${t.uuid} ${k.r.toFixed(3)} ${k.g.toFixed(3)} ${k.b.toFixed(3)}`; if (done.has(key)) return done.get(key)!; const i = t.image as { width: number; height: number; data?: Uint8Array } | null; if (!i?.width || (i.data && !(i.data instanceof Uint8Array || (i.data as unknown) instanceof Uint8ClampedArray))) { done.set(key, null); return null; }
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; if (i.data) g.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); else g.drawImage(i as unknown as CanvasImageSource, 0, 0);
    const plain = t.colorSpace !== THREE.SRGBColorSpace, p = g.getImageData(0, 0, c.width, c.height), lut = [k.r, k.g, k.b].map(f => Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * (plain ? Math.min(1, (v / 255) * f) : srgb(Math.min(1, lin(v / 255) * f))))); for (let j = 0; j < p.data.length; j += 4) for (let q = 0; q < 3; q++) p.data[j + q] = lut[q][p.data[j + q]]; g.putImageData(p, 0, 0);
    const out = new THREE.CanvasTexture(c); out.wrapS = t.wrapS; out.wrapT = t.wrapT; out.flipY = t.flipY; out.colorSpace = t.colorSpace; out.channel = t.channel; out.repeat.copy(t.repeat); out.offset.copy(t.offset); out.center.copy(t.center); out.rotation = t.rotation; done.set(key, out); return out;
  };
  scene.traverse(o => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    for (const m of [mesh.material].flat() as THREE.MeshStandardMaterial[]) { if (!m?.color || seen.has(m) || Math.max(m.color.r, m.color.g, m.color.b) <= 1) continue; seen.add(m); const was = m.color.clone(), map = m.map, t = map ? lightened(map, was) : null; m.color.setRGB(...(t ? [1, 1, 1] : [Math.min(1, was.r), Math.min(1, was.g), Math.min(1, was.b)]) as [number, number, number], THREE.LinearSRGBColorSpace); if (t) m.map = t; back.push(() => { m.color.copy(was); m.map = map; }); }
    const a = mesh.geometry?.attributes.color as THREE.BufferAttribute | undefined; if (!a?.array || (a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || seen.has(a)) return; seen.add(a); let over = false; for (let i = 0; i < a.array.length && !over; i++) over = a.array[i] > 1 || a.array[i] < 0; if (!over) return;
    const kept = a.array; a.array = Float32Array.from(kept, v => Math.min(1, Math.max(0, v))); back.push(() => { a.array = kept; });
  });
}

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
  within(arm.scene, back);
  // Which bone a skin hangs from may be left out, and what the exporter names is the first bone, which is not the root of all of them.
  const exporter = new GLTFExporter(); exporter.register(w => ({ writer: w, afterParse: () => { for (const s of (w as unknown as { json: { skins?: { skeleton?: number }[] } }).json.skins ?? []) delete s.skeleton; } }) as never);
  // Each movement by itself, beside the one that plays the scene. Whoever stands still gets a skeleton for it here, for as long as the file is written.
  const own = clipsOf(arm, motion, fps, maxSeconds); back.push(own.back); animations.push(...own.animations);
  if (own.animations.length) notes.push(`scene.glb: ${own.animations.length} movement${own.animations.length > 1 ? 's' : ''} as a clip of ${own.animations.length > 1 ? 'their' : 'its'} own: ${own.animations.map(a => a.name).join(', ')}`);
  let buffer: ArrayBuffer; try { buffer = await exporter.parseAsync(arm.scene, { binary: true, animations, onlyVisible: false }) as ArrayBuffer; } finally { back.forEach(f => f()); }
  const b = new Uint8Array(buffer);
  let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { base64: btoa(s), bytes: b.length, animated, seconds, notes };
}
