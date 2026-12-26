// The sense against scenes with known answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useBrowser } from './helpers.ts';

const env = useBrowser();
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

const HEAD = `import * as THREE from 'three';
const box = (name, w, h, d, x, y, z, color = 0x888888) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color })); m.name = name; m.position.set(x, y, z); return m; };
const light = arm => { arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5)); };
const camera = (arm, p, t = [0, 0.5, 0]) => { const c = new THREE.PerspectiveCamera(45, 1, 0.1, 100); c.position.set(...p); c.lookAt(...t); arm.camera('hero', c); };
`;

async function factsOf(name: string, body: string) {
  const run = await env.open();
  const r = await run.call('load', env.program(name, HEAD + body), 1);
  assert.equal(r.ok, true, r.error);
  const f = await run.call('facts');
  await run.close();
  return f;
}
const obj = (f: Awaited<ReturnType<typeof factsOf>>, id: string) => { const o = f.objects.find(x => x.id === id); assert.ok(o, `no object ${id}`); return o!; };

test('size, centre, facing and support of objects on a table', async () => {
  const f = await factsOf('table', `export default function (arm) {
    arm.scene.add(box('table', 1.2, 0.05, 0.7, 0, 0.725, 0));
    arm.scene.add(box('legs', 1.0, 0.7, 0.5, 0, 0.35, 0));
    arm.scene.add(box('book', 0.2, 0.04, 0.3, -0.3, 0.77, 0));
    const mug = box('mug', 0.08, 0.1, 0.08, 0.3, 0.75 + 0.05 + 0.05, 0); arm.scene.add(mug);   // 5 cm above the top
    const sign = box('sign', 0.3, 0.2, 0.02, 0, 1.2, -0.1); sign.rotation.y = Math.PI / 2; arm.scene.add(sign);
    light(arm); camera(arm, [1.5, 1.5, 2]);
  }`);
  const book = obj(f, 'book'), mug = obj(f, 'mug'), table = obj(f, 'table'), sign = obj(f, 'sign');
  assert.deepEqual(book.size, [0.2, 0.04, 0.3]);
  assert.deepEqual(book.centre, [-0.3, 0.77, 0]);
  assert.deepEqual(book.restsOn, ['table']); assert.equal(book.gap, 0); assert.equal(book.support, 'below');
  assert.deepEqual(mug.restsOn, []); near(mug.gap!, 0.05, 1e-6, 'mug gap'); assert.equal(mug.support, 'none');
  assert.ok(table.restsOn.includes('legs'));
  assert.equal(sign.facing.axis, '+X'); assert.equal(sign.facing.offDeg, 0);
});

test('penetration depth and direction', async () => {
  const f = await factsOf('pen', `export default function (arm) {
    arm.scene.add(box('a', 1, 1, 1, 0, 0.5, 0)); arm.scene.add(box('b', 1, 1, 1, 0.97, 0.5, 0));
    light(arm); camera(arm, [2, 2, 3]);
  }`);
  assert.equal(f.penetrations.length, 1);
  near(f.penetrations[0].depth!, 0.03, 1e-4, 'depth');
  assert.match(f.penetrations[0].direction!, /^[+-]X$/);
});

test('contacts are reported without counting as penetration', async () => {
  const f = await factsOf('contact', `export default function (arm) {
    arm.scene.add(box('a', 1, 1, 1, 0, 0.5, 0)); arm.scene.add(box('b', 1, 1, 1, 1.0, 0.5, 0));
    light(arm); camera(arm, [2, 2, 3]);
  }`);
  assert.equal(f.penetrations.length, 0);
  assert.equal(f.contacts.length, 1);
});

test('visibility: an object hidden behind a wall is occluded by the wall', async () => {
  const f = await factsOf('vis', `export default function (arm) {
    arm.scene.add(box('wall', 4, 2, 0.1, 0, 1, 0));
    arm.scene.add(box('crate', 0.5, 0.5, 0.5, 0, 0.25, -1));
    arm.scene.add(box('ball', 0.3, 0.3, 0.3, 0.8, 0.15, 1));   // in frame, right of centre
    light(arm); camera(arm, [0, 1, 4], [0, 0.8, 0]);
  }`);
  const v = f.views[0];
  const crate = v.objects.find(o => o.id === 'crate')!, wall = v.objects.find(o => o.id === 'wall')!, ball = v.objects.find(o => o.id === 'ball')!;
  assert.equal(crate.unoccluded, 0); assert.equal(crate.occluders[0]?.id, 'wall'); assert.equal(crate.position, 'not visible');
  assert.ok(wall.unoccluded > 0.95 && wall.unoccluded < 1, `wall unoccluded ${wall.unoccluded}`); assert.equal(wall.occluders[0]?.id, 'ball'); assert.ok(wall.frameShare > 0.1);
  assert.equal(ball.unoccluded, 1); assert.ok(ball.inFrame > 0.95, `in frame ${ball.inFrame}`); assert.match(ball.position, /right/);
  assert.deepEqual(v.depthOrder, ['ball', 'wall']);
  const out = await factsOf('vis-out', `export default function (arm) { arm.scene.add(box('ball', 0.3, 0.3, 0.3, 1.5, 0.15, 1)); light(arm); camera(arm, [0, 1, 4], [0, 0.8, 0]); }`);
  assert.equal(out.views[0].objects[0].inFrame, 0, 'an object just outside the frame reads 0 in frame');
  assert.ok(v.exposure.meanLuminance > 0 && v.exposure.meanLuminance < 1);
});

test('instances are measured one by one', async () => {
  const f = await factsOf('inst', `export default function (arm) {
    arm.scene.add(box('floor', 4, 0.1, 4, 0, -0.05, 0));
    const rocks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial(), 2);
    rocks.name = 'rocks';
    rocks.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-0.5, 0.1, 0));   // on the floor
    rocks.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0.5, 0.4, 0));    // 30 cm up
    arm.scene.add(rocks); light(arm); camera(arm, [0, 1.5, 3], [0, 0.2, 0]);
  }`);
  const r0 = obj(f, 'rocks#0'), r1 = obj(f, 'rocks#1');
  assert.deepEqual(r0.restsOn, ['floor']); near(r1.gap!, 0.3, 1e-6, 'rock 1 gap');
});

test('a skinned mesh is measured in its posed position', async () => {
  const f = await factsOf('skin', `export default function (arm) {
    const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4); const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    const bone = new THREE.Bone(); const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    mesh.name = 'puppet'; mesh.add(bone); mesh.bind(new THREE.Skeleton([bone])); bone.position.set(1, 0.2, 0);
    arm.scene.add(mesh); light(arm); camera(arm, [1, 1, 3], [1, 0.2, 0]);
  }`);
  const p = obj(f, 'puppet');
  near(p.min[0], 0.8, 1e-4, 'posed min x'); near(p.max[0], 1.2, 1e-4, 'posed max x'); near(p.min[1], 0, 1e-4, 'posed min y');
});

test('non-finite transforms are reported, not measured', async () => {
  const f = await factsOf('nan', `export default function (arm) {
    const b = box('broken', 1, 1, 1, NaN, 0.5, 0); arm.scene.add(b); arm.scene.add(box('ok', 1, 1, 1, 2, 0.5, 0));
    light(arm); camera(arm, [3, 2, 4]);
  }`);
  assert.equal(obj(f, 'broken').finite, false);
  assert.equal(obj(f, 'ok').finite, true);
});

test('what stands on the floor of a room made in one piece only touches it, and what is sunk into that floor is as deep in it as it is sunk', async () => {
  const room = `const g = new THREE.BufferGeometry(), P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d), W = 2, H = 2.4; q([-W, 0, W], [W, 0, W], [W, 0, -W], [-W, 0, -W]); q([-W, 0, -W], [W, 0, -W], [W, H, -W], [-W, H, -W]); q([-W, 0, W], [-W, 0, -W], [-W, H, -W], [-W, H, W]); q([W, 0, -W], [W, 0, W], [W, H, W], [W, H, -W]); q([-W, H, -W], [W, H, -W], [W, H, W], [-W, H, W]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })); m.name = 'room'; arm.scene.add(m);`;
  for (const [sunk, least, most] of [[0, 0, 0.002], [0.05, 0.045, 0.055]]) {
    const f = await factsOf(`one-piece-${sunk * 100}`, `export default function (arm) { ${room} arm.scene.add(box('bed', 1, 0.6, 1.9, -0.8, ${0.3 - sunk}, -0.9)); light(arm); camera(arm, [1.8, 1.5, 1.8]); }`);
    const p = f.penetrations.find(x => [x.a, x.b].sort().join() === 'bed,room'), depth = p?.depth ?? 0; assert.ok(depth >= least && depth <= most, `sunk ${sunk} m, it is said to be ${depth} m deep in the room`);
  }
});

test('a meadow of a hundred thousand blades is measured by a sample of them, and what stands in it as before', async () => {
  const run = await env.open(), t0 = Date.now(), r = await run.call('load', env.program('meadow', HEAD + `export default function (arm) {
    arm.scene.add(box('floor', 40, 0.1, 40, 0, -0.05, 0)); arm.scene.add(box('stool', 0.4, 0.5, 0.4, 0, 0.25, 0)); arm.scene.add(box('lamp', 0.2, 0.2, 0.2, 1, 0.62, 0));
    const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(0.01, 0.2, 0.002), new THREE.MeshStandardMaterial({ color: 0x4a7a3a }), 100000), m = new THREE.Matrix4(); blades.name = 'blades'; let s = 7; const u = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 100000; i++) blades.setMatrixAt(i, m.makeTranslation(38 * (u() - 0.5), 0.1003 + 0.0004 * u(), 38 * (u() - 0.5))); arm.scene.add(blades); light(arm); camera(arm, [3, 2, 6]);
  }`), 1); assert.equal(r.ok, true, r.error); const f = await run.call('facts'), c = await run.call('check'), took = (Date.now() - t0) / 1000; await run.close();
  const some = f.objects.filter(o => o.id.startsWith('blades#')); assert.equal(some.length, 200, 'two hundred of them stand for all'); assert.ok(c.notes.some(n => /blades: 100000 copies, of which 200, spread evenly over them, are measured/.test(n)), JSON.stringify(c.notes));
  assert.deepEqual(obj(f, 'stool').restsOn, ['floor']); near(obj(f, 'lamp').gap!, 0.52, 0.03, 'the lamp hangs over the floor, or a blade of grass'); assert.ok(c.gates.some(g => g.gate === 'supported' && !g.ok && /lamp/.test(g.message ?? '')), 'and the lamp in mid-air is found'); assert.ok(took < 60, `${took.toFixed(0)} s`);
});
