// A GLB file holds each movement as a clip of its own, on the skeleton, beside the one that plays the scene (src/page/clips.ts). No test calls a model.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, copyFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Harness } from '../src/host/harness.ts';
import { exportRevision } from '../src/host/export.ts';

const work = mkdtempSync(path.join(os.tmpdir(), 'armature-clips-'));
let harness: Harness | null = null;
after(async () => { await harness?.stop(); rmSync(work, { recursive: true, force: true }); });

const SCENE = `export default async function (arm) {
  const { body, human, thing, look, part, shapes, mat } = arm.sdk;
  look.preset('studio-soft');
  part('floor', shapes.box(14, 0.1, 14), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  body('dog', { height: 0.6, at: [-1.6, 0, 0], facing: 40 });
  human('ann', { at: [0, 0, 0], facing: 0 });
  human('ben', { at: [1.2, 0, 0], move: 'wave' });
  human('cy', { at: [-3.2, 0, 0], move: 'clap' });
  part('bench', shapes.box(0.6, 0.45, 0.45), mat.preset('oak'), { at: [4.2, 0.225, -0.1], fixed: true });
  human('dee', { at: [4.2, 0, 0], pose: 'sit', move: 'wave' });
  thing('robot', { at: [2.8, 0, 0], parts: [
    { part: 'box', id: 'body', size: [0.4, 0.5, 0.25], at: [0, 0.65, 0], material: 'steel' },
    { part: 'box', id: 'head', size: [0.25, 0.2, 0.2], at: [0, 1.02, 0], material: 'steel' },
    { part: 'box', id: 'left-arm', size: [0.1, 0.45, 0.1], at: [0.27, 0.65, 0], material: 'steel' },
    { part: 'cylinder', id: 'wheel', size: [0.2, 0.1], at: [0, 0.2, 0.2], turn: [90, 0, 0], material: 'rubber' } ],
    move: { head: { swing: 30, every: 2 }, wheel: 30 } });
}`;

/** The file's JSON and binary chunk, without the pictures, which three.js can't decode outside a browser. */
function bare(glb: Buffer): ArrayBuffer {
  const length = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + length).toString());
  delete json.images; delete json.textures; delete json.materials; delete json.samplers; for (const m of json.meshes) for (const p of m.primitives) delete p.material;
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.alloc(20), pad = Buffer.alloc((4 - (text.length % 4)) % 4, ' '), rest = glb.subarray(20 + length);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + pad.length + rest.length, 8); head.writeUInt32LE(text.length + pad.length, 12); head.write('JSON', 16);
  const all = Buffer.concat([head, text, pad, rest]); return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer;
}

test('an animal, a person and a robot of parts have each movement as a clip that moves their own bones', async () => {
  harness = await Harness.start({ workDir: work });
  const s = harness.session('clips'), ran = await s.run(SCENE);
  assert.ok(ran.ok, ran.digest);
  const made = await exportRevision(s, { formats: ['glb'], allowFailing: true }), file = path.join(made.dir, 'scene.glb');
  assert.ok(made.notes.some(n => /^scene\.glb: valid glTF .*: 0 errors/.test(n)), made.notes.join('\n'));
  if (process.env.KEEP_GLB) copyFileSync(file, process.env.KEEP_GLB);
  const gltf = await new GLTFLoader().parseAsync(bare(readFileSync(file)), ''), clips = new Map(gltf.animations.map(a => [a.name, a]));
  const names = [...clips.keys()];
  for (const name of ['motion', 'dog:idle', 'dog:walk', 'dog:trot', 'dog:gallop', 'ann:idle', 'ann:walk', 'ann:run', 'ben:idle', 'ben:walk', 'ben:run', 'ben:wave', 'cy:walk', 'cy:clap', 'dee:idle', 'dee:wave', 'robot:head+wheel']) assert.ok(clips.has(name), `no clip ${name}: ${names.join(', ')}`);
  gltf.scene.updateMatrixWorld(true);
  // Who is sitting has no gait, and every skeleton goes by its figure's name.
  assert.ok(!clips.has('dee:walk'), 'who sits walks');
  for (const id of ['dog', 'ann', 'ben', 'cy', 'dee']) assert.ok(gltf.scene.getObjectByName(`${id}-skeleton`), `no ${id}-skeleton`);
  // A coat goes with the whole of the body, and not all of it with one bone.
  const coat = gltf.scene.getObjectByName('dog-body-coat') as THREE.SkinnedMesh, J = coat.geometry.getAttribute('skinIndex'), used = new Set<number>(); for (let i = 0; i < J.count; i++) used.add(J.getX(i));
  assert.ok(used.size > 8, `the coat hangs on ${used.size} bones`);
  const under = (o: THREE.Object3D, name: string): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === name) return true; return false; };
  const bones: THREE.Object3D[] = []; gltf.scene.traverse(o => { if ((o as THREE.Bone).isBone) bones.push(o); });
  for (const [name, clip] of clips) {
    if (name === 'motion') continue;
    const id = name.split(':')[0], mixer = new THREE.AnimationMixer(gltf.scene), mine = clip.tracks.map(t => THREE.PropertyBinding.findNode(gltf.scene, THREE.PropertyBinding.parseTrackName(t.name).nodeName) as THREE.Object3D | null);
    assert.ok(clip.tracks.length > 0 && mine.every(Boolean), `${name}: a track binds nothing`);
    assert.ok(mine.every(o => under(o!, id)), `${name}: a track moves another figure`);
    if (id !== 'robot') assert.ok(mine.every(o => (o as THREE.Bone).isBone), `${name}: a track moves what is no bone`);
    const moved = id === 'robot' ? [...new Set(mine as THREE.Object3D[])] : bones.filter(o => under(o, id)), was = moved.map(o => o.matrix.clone().compose(o.position, o.quaternion, o.scale));
    mixer.clipAction(clip).play(); let far = 0;
    for (const at of [0.23, 0.52, 0.71]) { mixer.setTime(clip.duration * at); moved.forEach((o, i) => { const now = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale); for (let k = 0; k < 16; k++) far = Math.max(far, Math.abs(now.elements[k] - was[i].elements[k])); }); }
    assert.ok(far > 1e-3, `${name}: nothing moves`);
    // A gait is made on the spot: the figure itself stays.
    if (/:(walk|trot|gallop|run)$/.test(name)) assert.ok(mine.every(o => o!.name !== id), `${name}: it travels`);
    mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
  }
});
