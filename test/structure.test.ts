// How a raw three.js scene is read as objects: containers, declared assemblies, backdrops, side
// support and balance. Each test comes from a finding of a review.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-structure-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

const run = async (name: string, body: string) => {
  const s = h.session(name);
  const r = await s.run(`import * as THREE from 'three';
const box = (n, w, hh, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshStandardMaterial()); m.name = n; m.position.set(x, y, z); return m; };
export default function (arm) {
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 200); cam.position.set(6, 4, 7); cam.lookAt(0, 1, 0); arm.camera('main', cam);
  ${body}
}`);
  await s.close();
  return r;
};
const gate = (r: Awaited<ReturnType<typeof run>>, g: string) => r.gates.find(x => x.gate === g)!;
const HOUSE = `const g = new THREE.Group(); g.name = 'House';
  g.add(box('slab', 4.2, 0.15, 4.2, 0, 0.075, 0));
  g.add(box('wall-n', 4, 2.4, 0.2, 0, 1.35, -2)); g.add(box('wall-s', 4, 2.4, 0.2, 0, 1.35, 2));
  g.add(box('wall-e', 0.2, 2.2, 4, 2, 1.25, 0)); g.add(box('wall-w', 0.2, 2.2, 4, -2, 1.25, 0));
  g.add(box('roof', 4.6, 0.15, 4.6, 0, 2.625, 0)); arm.scene.add(g);`;

test('a group holding its own base is checked part by part; arm.assembly needs a reason', async () => {
  const r = await run('house', HOUSE);
  assert.equal(gate(r, 'no-overlap').ok, false);
  // The advice is a note about the group, not a line on every overlap (it would excuse a sunk mug).
  assert.doesNotMatch(gate(r, 'no-overlap').message!, /arm\.assembly/);
  assert.ok(r.notes.some(n => /group house was checked part by part because it holds the ground\. Only if its parts are joined by design .* declare arm\.assembly\(house, reason\); an object sunk into another is a fault either way\./.test(n)), JSON.stringify(r.notes));
  const bare = await run('house-no-reason', `${HOUSE} arm.assembly('House');`);
  assert.match(gate(bare, 'runs').message ?? '', /arm\.assembly: a reason is required/);
  const fixed = await run('house-declared', `${HOUSE} arm.assembly('House', 'the walls meet at the corners by design');`);
  assert.equal(fixed.ok, true, fixed.digest);
  assert.match(fixed.digest, /DECLARED\n assembly\(house\): "the walls meet at the corners by design"/);
});

test('wrappers inside wrappers are looked through, so a sunk monitor is found', async () => {
  const r = await run('nested', `const root = new THREE.Group(), world = new THREE.Group(); root.add(world); arm.scene.add(root);
  world.add(box('desk-top', 1.4, 0.04, 0.7, 0, 0.73, 0));
  for (const [x, z] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]]) world.add(box('leg' + x + z, 0.05, 0.71, 0.05, x, 0.355, z));
  world.add(box('monitor', 0.5, 0.3, 0.03, 0, 0.85, 0));`);
  assert.match(gate(r, 'no-overlap').message ?? '', /desk-top x monitor|monitor x desk-top/);
});

test('a sky sphere or a shell around the scene is a backdrop, not an object', async () => {
  const table = `arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0)); arm.scene.add(box('table', 1.2, 0.75, 0.6, 0, 0.375, 0));`;
  const sky = await run('sky', `${table} const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide })); sky.name = 'sky'; arm.scene.add(sky);`);
  assert.equal(sky.ok, true, sky.digest);
  assert.match(sky.digest, /sky +[\d.x]+ +[-\d.,]+ +\S+ +\(backdrop\)/);
  assert.ok(sky.notes.some(n => /sky is a backdrop/.test(n)), JSON.stringify(sky.notes));
  // Drawn from both sides, so only its size tells: it holds every object and the camera.
  const shell = await run('shell', `${table} const s = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); s.name = 'shell'; arm.scene.add(s);`);
  assert.equal(shell.ok, true, shell.digest);
});

test('a tilted picture hangs on a wall; a panel hanging only on another hanging panel floats', async () => {
  const room = `arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0)); arm.scene.add(box('wall', 6, 3, 0.2, 0, 1.5, -1.1));`;
  const th = 20 * Math.PI / 180;
  const tilted = await run('tilted', `${room} const f = box('picture', 0.6, 0.8, 0.03, 0, 0, 0); f.rotation.x = ${th}; f.position.set(0, ${2 - 0.4 * Math.cos(th)}, ${-1 + 0.4 * Math.sin(th) + 0.015 * Math.cos(th)}); arm.scene.add(f);`);
  assert.equal(gate(tilted, 'supported').ok, true, tilted.digest);
  const chain = await run('chain', `${room} arm.scene.add(box('panel-a', 0.03, 0.6, 0.6, 2, 2, 1)); arm.scene.add(box('panel-b', 0.6, 0.6, 0.03, 2.315, 2, 1.315));`);
  assert.match(gate(chain, 'supported').message ?? '', /hangs only on panel-[ab], which is not held up from below either/);
});

test('a cube balanced on an edge fails after a slight push', async () => {
  const r = await run('edge', `arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0)); const c = box('cube', 0.5, 0.5, 0.5, 0, 0.25 * Math.SQRT2, 0); c.rotation.z = Math.PI / 4; arm.scene.add(c);`);
  assert.match(gate(r, 'supported').message ?? '', /cube: balanced on an edge or a point\. It stays put at rest, but a slight push tips it/);
});

test('a leaning tower passes box by box but fails as a pile', async () => {
  const r = await run('tower', `arm.scene.add(box('floor', 20, 0.1, 20, 0, -0.05, 0)); for (let i = 0; i < 6; i++) arm.scene.add(box('b' + i, 0.5, 0.2, 0.5, i * 0.2, 0.1 + i * 0.2, 0));`);
  assert.match(gate(r, 'supported').message ?? '', /^the pile b0, b1, b2, b3, b4, b5: each piece is supported alone, but the centre of mass of b0 and everything on it is 0\.250 m beyond what holds b0 up/);
  const straight = await run('straight', `arm.scene.add(box('floor', 20, 0.1, 20, 0, -0.05, 0)); for (let i = 0; i < 6; i++) arm.scene.add(box('b' + i, 0.5, 0.2, 0.5, i * 0.02, 0.1 + i * 0.2, 0));`);
  assert.equal(gate(straight, 'supported').ok, true, straight.digest);
});

test('a 3 m boulder on a floor passes the push test', async () => {
  const r = await run('boulder', `arm.scene.add(box('floor', 20, 0.1, 20, 0, -0.05, 0)); const b = new THREE.Mesh(new THREE.SphereGeometry(3, 64, 48), new THREE.MeshStandardMaterial()); b.name = 'boulder'; b.position.y = 3; arm.scene.add(b);`);
  assert.equal(gate(r, 'supported').ok, true, r.digest);
});

test('small upright pieces on a board are supported; at that scale a cube on its edge and a piece off the edge still fail', async () => {
  // Before Rapier's lengthUnit was sized to the body, a 16 by 90 mm cylinder on a 20 mm board slid
  // 38 mm and tipped 16 degrees, and on a 25 mm board fell over.
  const pieces = `const cyl = (n, r, hh, x, y, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, 32), new THREE.MeshStandardMaterial()); m.name = n; m.position.set(x, y, z); return m; };
  arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0));`;
  for (const t of [0.02, 0.025]) {
    const r = await run(`board-${t * 1000}`, `${pieces}
    arm.scene.add(box('board', 0.4, ${t}, 0.4, 0, ${t / 2}, 0));
    arm.scene.add(cyl('piece-1', 0.016, 0.09, 0.06, ${t} + 0.045, 0.07), cyl('piece-2', 0.016, 0.06, -0.1, ${t} + 0.03, -0.05), cyl('piece-3', 0.014, 0.05, 0, ${t} + 0.025, 0));`);
    assert.equal(gate(r, 'supported').ok, true, r.digest);
  }
  const edge = await run('small-edge', `${pieces}
  arm.scene.add(box('board', 0.4, 0.02, 0.4, 0, 0.01, 0));
  const c = box('cube', 0.03, 0.03, 0.03, 0, 0.02 + 0.015 * Math.SQRT2, 0); c.rotation.z = Math.PI / 4; arm.scene.add(c);`);
  assert.match(gate(edge, 'supported').message ?? '', /cube: balanced on an edge or a point/);
  const off = await run('small-off', `${pieces}
  arm.scene.add(box('board', 0.4, 0.02, 0.4, 0, 0.01, 0));
  arm.scene.add(cyl('piece', 0.016, 0.09, 0.21, 0.065, 0));`);
  assert.equal(gate(off, 'supported').ok, false, off.digest);
});

test('flat things on a table are supported and judged in plan; one past the edge fails; a ceiling on four walls is no pile', async () => {
  // From the review: a coin fell through a 4 cm tabletop in the settle test, and a
  // 2.4 cm ring's simulations disagreed between pages with identical inputs.
  const table = `arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0), box('table', 1.6, 0.04, 0.9, 0, 0.74, 0), box('legs', 1.5, 0.72, 0.8, 0, 0.36, 0));
  const disc = (n, r, t, x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 32), new THREE.MeshStandardMaterial()); m.name = n; m.position.set(x, 0.76 + t / 2, z); return m; };
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 16, 48), new THREE.MeshStandardMaterial()); ring.name = 'ring'; ring.rotation.x = Math.PI / 2; ring.position.set(0.1, 0.7635, 0.05);`;
  const flat = await run('flat-things', `${table}
  arm.scene.add(ring, disc('coin', 0.012, 0.002, -0.2, 0.1), disc('plate', 0.12, 0.004, 0.4, -0.1));`);
  assert.equal(gate(flat, 'supported').ok, true, flat.digest);
  const off = await run('flat-off-edge', `${table}
  arm.scene.add(disc('coin', 0.012, 0.002, 0.805, 0));`);
  assert.match(gate(off, 'supported').message ?? '', /coin/);
  const room = await run('lidded-room', `arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0));
  arm.scene.add(box('wall-n', 3, 2.4, 0.1, 0, 1.2, -1.55), box('wall-s', 3, 2.4, 0.1, 0, 1.2, 1.55), box('wall-w', 0.1, 2.4, 3, -1.55, 1.2, 0), box('wall-e', 0.1, 2.4, 3, 1.55, 1.2, 0));
  arm.scene.add(box('ceiling', 3.2, 0.1, 3.2, 0, 2.45, 0));`);
  assert.doesNotMatch(gate(room, 'supported').message ?? '', /pile/, room.digest);
});
