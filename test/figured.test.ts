// Anything alive as a carver or a founder makes it: the same words, one stuff.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import * as THREE from 'three';
import { figured, isFigure } from '../src/page/figured.ts'; import { Harness } from '../src/host/harness.ts';
let host: Harness | null = null, work = ''; after(async () => { await host?.stop(); if (work) rmSync(work, { recursive: true, force: true }); });

test('a stuff makes a figure of what lives, flesh and fur do not; paint keeps the colours, bronze takes them away', () => {
  assert.ok(isFigure('white marble')); assert.ok(isFigure({ material: 'oak' })); for (const m of ['flesh', 'fur', '', undefined, 3, new THREE.MeshStandardMaterial()]) assert.ok(!isFigure(m), String(m));
  const make = () => { const g = new THREE.SphereGeometry(0.4, 24, 16), n = g.getAttribute('position').count, c = new Float32Array(3 * n).map((_, i) => (i % 3 === 0 ? 0.8 : 0.1)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true })), group = new THREE.Group(); group.add(m); group.updateMatrixWorld(true); return { group, m }; };
  const a = make(), b = make(); assert.deepEqual(figured('a', a.group, 'worn bronze', 1), { name: 'bronze', painted: false }); assert.ok(figured('b', b.group, 'painted wood', 1).painted);
  const red = (m: THREE.Mesh) => m.geometry.getAttribute('color').getX(0) / m.geometry.getAttribute('color').getZ(0); assert.ok(red(a.m) < 6, 'bronze all over'); assert.ok(red(b.m) > 7.9, 'its red stays'); for (const { m } of [a, b]) assert.equal(m.geometry.getAttribute('skin').itemSize, 4);
});
test('in a scene: a lion on a pole, a bird on a plinth and somebody of marble stand where they were put, whole and by themselves', async () => {
  work = mkdtempSync(path.join(os.tmpdir(), 'arm-figured-')); host = await Harness.start({ workDir: work }); const s = host.session('a'); s.assist = true; (s as { described?: boolean }).described = true;
  const r = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { body, bird, human, look, photo, solve } = arm.sdk; look.studio();
  const lion = body('lion', { at: [-1.6, 0, 0], height: 1, pose: 'walk', made: 'painted wood', color: '#e2b04a', stand: 'pole' }), goose = bird('goose', { at: [0, 0, 0.6], length: 0.8, made: 'grey stone', stand: 'plinth' }), queen = human('queen', { at: [1.6, 0, 0], sex: 'female', height: 1.7, wear: ['gown'], made: 'white marble', stand: { kind: 'plinth', height: 0.5 } });
  photo({ of: [lion, goose, queen], fill: 0.8, shows: ['queen raises her right arm'] }); await solve(); const box = o => new THREE.Box3().setFromObject(o), kinds = o => { const l = new Set(); o.traverse(m => { if (m.isMesh) l.add(m.material.name); }); return [...l]; };
  arm.notes.push('OUT ' + JSON.stringify({ lion: box(lion).min.y, queen: box(arm.scene.getObjectByName('queen')).min.y, of: kinds(arm.scene.getObjectByName('queen')), arm: arm.scene.getObjectByName('queen').places['right-hand'][1], stands: arm.scene.children.filter(o => /^queen-stand/.test(o.name)).length, pole: box(arm.scene.getObjectByName('lion-pole')).max.y - box(lion).max.y, goose: box(goose).min.y - box(arm.scene.getObjectByName('goose-stand')).max.y }));
}`);
  assert.deepEqual(r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`), []); const o = JSON.parse(r.notes.find(n => n.startsWith('OUT '))!.slice(4)) as { lion: number; queen: number; of: string[]; pole: number; goose: number; arm: number; stands: number };
  assert.ok(o.lion > 0.3 && o.lion < 0.7, `the lion hangs ${o.lion} m up`); assert.ok(o.pole > 0.2); assert.ok(Math.abs(o.queen - 0.5) < 0.02, `${o.queen}`); assert.ok(Math.abs(o.goose) < 0.01, `${o.goose}`); assert.ok(o.of.every(n => n === 'stuff-marble'), `${o.of}`);
  // What the picture tells of her is done, and she is of marble still, on the one plinth she had.
  assert.ok(o.arm > 1.8, `her hand is ${o.arm} m up`); assert.equal(o.stands, 1);
});
