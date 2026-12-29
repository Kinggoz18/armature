// A move is said in the space the thing is placed in, and two corrections of one stack do not undo each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { type Advice, changes, frameFor, frameNote, lowestFirst, moveWords, positionWords, restack, restackNote, riderNote, riders } from '../src/page/frames.ts';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const parent = (set: (g: THREE.Group) => void) => { const g = new THREE.Group(); set(g); g.updateMatrixWorld(true); return g.matrixWorld; };

test('a parent that is only moved needs nothing said', () => {
  assert.equal(changes(parent(g => g.position.set(3, 1, -2))), null);
});

test('a scaled parent: the change of position is smaller by the scale', () => {
  const m = parent(g => g.scale.set(2, 0.5, 1));
  assert.equal(changes(m), 'scaled');
  assert.equal(positionWords(m, v(0, -0.0051, 0)), 'position.y -= 10.2 mm');
});

test('a turned parent gives several axes', () => {
  const m = parent(g => { g.rotation.y = Math.PI / 4; });
  assert.equal(changes(m), 'turned');
  assert.equal(positionWords(m, v(0.01, 0, 0)), 'position.x += 7.1 mm, position.z += 7.1 mm');
  assert.equal(positionWords(m, v(0, 0.005, 0)), 'position.y += 5.0 mm');
});

test('turned and scaled together', () => {
  const m = parent(g => { g.rotation.z = Math.PI / 2; g.scale.setScalar(2); });
  assert.equal(changes(m), 'turned and scaled');
  assert.equal(positionWords(m, v(0, -0.005, 0)), 'position.x -= 2.5 mm');
});

test('a space scaled up a great deal keeps enough figures', () => {
  assert.equal(positionWords(parent(g => g.scale.setScalar(100)), v(0, 1.234, 0)), 'position.y += 12.34 mm');
});

test('nested parents multiply, and the one that turns or scales is named', () => {
  const scene = new THREE.Scene(), outer = new THREE.Group(), inner = new THREE.Group(), lamp = new THREE.Object3D();
  outer.name = 'shelf unit'; outer.scale.setScalar(2); outer.rotation.y = Math.PI / 2; inner.name = 'row'; inner.scale.setScalar(5); lamp.name = 'lamp';
  scene.add(outer); outer.add(inner); inner.add(lamp); scene.updateMatrixWorld(true);
  assert.equal(frameNote(frameFor(scene, 'lamp'), v(0, -0.05, 0)), ' (in world space; inside "row", which is turned and scaled, that is position.y -= 5.0 mm)');
  inner.scale.setScalar(1); scene.updateMatrixWorld(true);
  assert.equal(frameNote(frameFor(scene, 'lamp'), v(0, -0.05, 0)), ' (in world space; inside "shelf unit", which is turned and scaled, that is position.y -= 25.0 mm)');
  assert.equal(frameNote(frameFor(scene, 'shelf unit'), v(0, -0.05, 0)), '');
});

const advice = (key: string, gate: string, move: THREE.Vector3, on?: string): Advice => ({ key, id: key, gate, move, on, msg: key });

test('a lamp over a sunk table: the two moves that are right after the table has been lifted', () => {
  const s = restack([advice('lamp', 'supported', v(0, -0.0051, 0), 'table'), advice('table', 'in-bounds', v(0, 0.02, 0))], () => []);
  assert.equal(s.length, 1);
  assert.equal(moveWords(s[0].after), '+Y 14.9 mm');
  assert.equal(restackNote(s[0], null), 'It stands over table, which is to move +Y 20.0 mm (see in-bounds); after that, lamp needs +Y 14.9 mm if it is placed by its own numbers, or -Y 5.1 mm if its place is worked out from table\'s.');
});

test('moves add up a stack, through what has nothing to be told', () => {
  const list = [advice('cup', 'supported', v(0, -0.003, 0), 'book'), advice('tray', 'no-overlap', v(0, 0.004, 0), 'table'), advice('table', 'in-bounds', v(0, 0.02, 0))];
  const under: Record<string, string[]> = { book: ['tray'], tray: ['table'] };
  const s = restack(list, k => under[k] ?? []), by = new Map(s.map(x => [x.id, x]));
  assert.equal(moveWords(by.get('tray')!.after), '+Y 24.0 mm');
  assert.equal(by.get('cup')!.below.id, 'tray');
  assert.equal(moveWords(by.get('cup')!.below.move), '+Y 24.0 mm');
  assert.equal(moveWords(by.get('cup')!.after), '+Y 21.0 mm');
  assert.equal(by.has('table'), false);
});

test('a move measured against the stage is not added to, and two things over each other end', () => {
  assert.equal(restack([advice('lamp', 'in-bounds', v(-0.1, 0, 0)), advice('table', 'in-bounds', v(-0.1, 0, 0))], () => ['table']).length, 0);
  const s = restack([advice('a', 'supported', v(0, -0.01, 0), 'b'), advice('b', 'supported', v(0, -0.02, 0), 'a')], () => []);
  assert.equal(s.length, 2);
});

test('what stands on a thing that is told to rise, and is right where it is, is told to go with it', () => {
  const under: Record<string, string[]> = { lamp: ['table'], shade: ['lamp'] }, on = (k: string) => under[k] ?? [];
  const r = riders([advice('table', 'in-bounds', v(0, 0.02, 0))], on, ['table', 'lamp']);
  assert.equal(riderNote(r[0], () => null), "lamp stands on it: unless its place is worked out from table's, move lamp +Y 20.0 mm with it.");
  const scaled = frameFor((() => { const g = new THREE.Group(), o = new THREE.Object3D(); g.name = 'rig'; g.scale.setScalar(2); o.name = 'lamp'; g.add(o); g.updateMatrixWorld(true); return g; })(), 'lamp');
  assert.match(riderNote(r[0], () => scaled), /move lamp \+Y 20\.0 mm \(in world space; inside "rig", which is scaled, that is position\.y \+= 10\.0 mm\) with it\./);
  assert.match(riderNote(riders([advice('table', 'in-bounds', v(0, 0.02, 0))], on, ['lamp', 'shade', 'table'])[0], () => null), /^lamp and shade stand on it: .*move them \+Y 20\.0 mm with it\.$/);
  assert.equal(riders([advice('table', 'in-bounds', v(0.02, 0, 0))], on, ['lamp']).length, 0);
  assert.equal(riders([advice('table', 'in-bounds', v(0, 0.02, 0)), advice('lamp', 'supported', v(0, -0.005, 0), 'table')], on, ['lamp', 'table']).length, 0);
});

test('the lowest of what is to move is said first', () => {
  assert.deepEqual(lowestFirst<{ n: string; y?: number }>([{ n: 'high', y: 2 }, { n: 'other' }, { n: 'low', y: 0 }]).map(i => i.n), ['low', 'other', 'high']);
});

test('the advised moves, made to the program\'s own numbers, leave the checks passing', { skip: process.env.ARMATURE_BROWSER_TESTS !== '1' }, async t => {
  const { Harness } = await import('../src/host/harness.ts');
  const work = mkdtempSync(path.join(os.tmpdir(), 'armature-frames-')), h = await Harness.start({ workDir: work });
  t.after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });
  // The lamp sits in a group inside a rig that is turned a quarter over and scaled by two: height in the world is x in the rig.
  const program = (tableY: number, lampX: string) => `import * as THREE from 'three';
export default function (arm) {
  const box = (name, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x888888 })); m.name = name; return m; };
  const tableY = ${tableY};
  const table = box('table', 1, 0.5, 0.6); table.position.set(0, tableY, 0); arm.scene.add(table);
  const rig = new THREE.Group(); rig.name = 'rig'; rig.rotation.z = Math.PI / 2; rig.scale.setScalar(2); arm.scene.add(rig);
  const lamp = new THREE.Group(); lamp.name = 'lamp'; rig.add(lamp); lamp.add(box('shade', 0.15, 0.1, 0.1));
  lamp.position.x = ${lampX};
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5));
  const c = new THREE.PerspectiveCamera(45, 1, 0.1, 100); c.position.set(1.5, 1.5, 2); c.lookAt(0, 0.4, 0); arm.camera('hero', c);
}`;
  let n = 0;
  const run = async (source: string) => {
    const s = h.session(`frames-${++n}`), r = await s.run(source); await s.close(); assert.ok(r.facts, r.digest.slice(0, 900));
    return Object.fromEntries(r.gates.map(g => [g.gate, g])) as Record<string, { ok: boolean; message?: string }>;
  };
  const checks = ['no-overlap', 'supported', 'connected', 'in-bounds'];
  // Once with the lamp placed by its own number, once worked out from the table's.
  const own = '0.3175', derived = '(tableY + 0.25 + 0.005 + 0.15) / 2';
  const before = await run(program(0.23, own));
  const bounds = before['in-bounds'].message ?? '', supported = before.supported.message ?? '';
  const lift = Number(/table: sinks .*?Move it \+Y ([\d.]+) m\./.exec(bounds)?.[1]);
  assert.ok(Math.abs(lift - 0.02) < 1e-9, bounds);
  assert.match(supported, /lamp: 5\.0 mm above table directly below\. Move it -Y 5\.0 mm \(in world space; inside "rig", which is turned and scaled, that is position\.x -= 2\.5 mm\)/);
  const told = /if it is placed by its own numbers/.test(supported) ? /lamp needs .*?position\.x \+= ([\d.]+) mm\) if it is placed by its own numbers, or .*?position\.x -= ([\d.]+) mm\)/.exec(supported) : null;
  assert.ok(told, supported);
  for (const source of [program(0.23 + lift, `${own} + ${Number(told[1]) / 1000}`), program(0.23 + lift, `${derived} - ${Number(told[2]) / 1000}`)]) {
    const gates = await run(source);
    for (const c of checks) assert.ok(gates[c].ok, `${c}: ${gates[c].message}`);
  }
});
