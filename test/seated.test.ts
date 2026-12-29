import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { onMend } from '../src/page/mend.ts';
import { seated } from '../src/page/things/seated.ts';

const mat = (words: string): THREE.Material => { const m = new THREE.MeshStandardMaterial(); m.userData.words = words; if (/glass/.test(words)) m.transparent = true; return m; };
const said = (m: THREE.Material): string => String(m.userData.words ?? '');
function put(g: THREE.Group, name: string, geo: THREE.BufferGeometry, words: string, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(geo, mat(words)); o.name = name; o.position.set(x, y, z); g.add(o); return o;
}
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z), drum = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 32);
const bounds = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);
const axis = (o: THREE.Object3D) => new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
const run = (g: THREE.Group): { n: number; notes: string[] } => { const notes: string[] = []; onMend(t => notes.push(t)); try { return { n: seated(g, 'thing', said), notes }; } finally { onMend(null); } };

test('level discs on a front are turned out, the smaller in front', () => {
  const g = new THREE.Group(); put(g, 'body', box(0.68, 0.76, 0.58), 'white enamel', 0, 0.42, 0);
  const frame = put(g, 'frame', drum(0.21, 0.08), 'chrome', 0, 0.42, 0.29), glass = put(g, 'glass', drum(0.198, 0.02), 'glass', 0, 0.42, 0.295), dark = put(g, 'drum', drum(0.19, 0.01), 'black steel', 0, 0.42, 0.28);
  const { n, notes } = run(g);
  assert.equal(n, 3);
  for (const o of [frame, glass, dark]) { assert.ok(axis(o).z > 0.99); assert.ok(bounds(o).max.z > 0.29); }
  assert.ok(bounds(glass).max.z > bounds(frame).max.z && bounds(dark).max.z > bounds(glass).max.z);
  assert.match(notes[0], /frame, glass, drum stood level and cut into body/);
});

test('a shelf stays level', () => {
  const g = new THREE.Group(); put(g, 'body', box(0.68, 0.76, 0.58), 'oak', 0, 0.42, 0);
  const shelf = put(g, 'shelf', drum(0.2, 0.03), 'brass', 0, 0.4, 0.29);
  assert.equal(run(g).n, 0); assert.ok(axis(shelf).y > 0.99); assert.equal(shelf.position.z, 0.29);
});

test('what is buried just behind a face is brought out, what belongs inside is not', () => {
  const g = new THREE.Group(); put(g, 'body', box(1, 1, 1), 'white paint', 0, 0, 0);
  const knob = put(g, 'knob', box(0.08, 0.08, 0.08), 'black', -0.2, 0, 0.4), core = put(g, 'core', box(0.08, 0.08, 0.08), 'black', 0, 0, 0.4), same = put(g, 'plug', box(0.08, 0.08, 0.08), 'white paint', 0.2, 0, 0.4);
  const { n, notes } = run(g);
  assert.equal(n, 1); assert.ok(Math.abs(bounds(knob).max.z - 0.501) < 1e-6); assert.equal(core.position.z, 0.4); assert.equal(same.position.z, 0.4);
  assert.match(notes[0], /knob buried inside body/);
});

test('what is nearest the underside is not pushed out below', () => {
  const g = new THREE.Group(); put(g, 'body', box(1, 1, 1), 'white paint', 0, 0, 0);
  const foot = put(g, 'foot', box(0.08, 0.08, 0.08), 'black', 0.3, -0.45, 0.3);
  assert.equal(run(g).n, 0); assert.equal(foot.position.y, -0.45);
});

test('what is in a glass bottle is left there', () => {
  const g = new THREE.Group(); put(g, 'bottle', drum(0.2, 0.6), 'clear glass', 0, 0, 0);
  const ship = put(g, 'ship', box(0.05, 0.05, 0.05), 'oak', 0, 0, 0.14);
  assert.equal(run(g).n, 0); assert.equal(ship.position.z, 0.14);
});

test('wheels standing upright at the sides of a car get an axle across it', () => {
  const g = new THREE.Group(); put(g, 'body', box(1.6, 0.8, 3), 'red paint', 0, 0.6, 0);
  const wheels = [[-0.8, 1], [0.8, 1], [-0.8, -1], [0.8, -1]].map(([x, z]) => put(g, 'wheel', drum(0.3, 0.15), 'rubber', x, 0.35, z));
  assert.equal(run(g).n, 4);
  for (const w of wheels) { assert.ok(Math.abs(axis(w).x) > 0.99); assert.ok(Math.abs(w.position.x) > 0.875); }
});
