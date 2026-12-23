// The SDK: parts, anchors, assemblies, relations, the solver and its report.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-sdk-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

let n = 0;
const run = async (body: string) => {
  const s = h.session(`sdk-${++n}`);
  const r = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, socket, rel, solve, look } = arm.sdk;
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60); cam.position.set(2.5, 2, 3.2); cam.lookAt(0, 0.6, 0); arm.camera('hero', cam);
  look.preset('studio-soft');
  part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  ${body}
}`);
  await s.close();
  return r;
};
const DESK = `const top = part('desk-top', shapes.box(1.4, 0.04, 0.7), mat.preset('oak'), { at: [0, 0.73, 0] });
  const legs = [1, 2, 3, 4].map(i => part('desk-leg-' + i, shapes.box(0.05, 0.71, 0.05), mat.preset('steel')));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(top, 'bottom-corner:' + c, { inset: 0.03 }));
  const desk = assembly('desk', [top, ...legs]);`;
const obj = (r: Awaited<ReturnType<typeof run>>, id: string) => r.facts!.objects.find(o => o.id === id)!;
const gate = (r: Awaited<ReturnType<typeof run>>, g: string) => r.gates.find(x => x.gate === g)!;

test('attach places anchors exactly, with inset and gap', async () => {
  const r = await run(`${DESK}
  const lamp = part('lamp', shapes.cylinder(0.08, 0.4), mat.preset('brass'));
  attach(lamp, 'bottom').to(top, 'top-corner:+x+z', { inset: 0.1, gap: 0 });
  const shelf = part('shelf', shapes.box(0.4, 0.02, 0.2), mat.preset('pine'));
  socket(top, 'hook', [-0.5, 0.02, 0]);
  attach(shelf, 'bottom').to(top, 'hook', { gap: 0.3 });`);
  const leg = obj(r, 'desk-leg-1'), lamp = obj(r, 'lamp');
  // inset moves the parent's point: the leg's top centre lands 3 cm in from both edges.
  assert.deepEqual(leg.centre.map(v => +v.toFixed(4)), [-0.67, 0.355, -0.32]);
  assert.deepEqual(lamp.centre.map(v => +v.toFixed(4)), [0.6, 0.95, 0.25]);
  assert.equal(+obj(r, 'shelf').min[1].toFixed(4), 0.75); // sockets have no face, so gap is ignored
  assert.equal(gate(r, 'connected').ok, true, r.digest);
});

test('mistakes are loud: missing frame, unknown preset or anchor', async () => {
  const cases: [string, RegExp][] = [
    [`const a = part('a', shapes.box(1, 1, 1)), b = part('b', shapes.box(1, 1, 1)); rel.leftOf(a, b);`, /rel\.leftOf needs a frame/],
    [`const a = part('a', shapes.box(1, 1, 1)), b = part('b', shapes.box(1, 1, 1)); rel.leftOf(a, b, { frame: 'screen' });`, /unknown frame "screen"/],
    [`part('a', shapes.box(1, 1, 1), mat.preset('xylophone'));`, /unknown material preset "xylophone"; use one of oak/],
    [`const a = part('a', shapes.box(1, 1, 1)), b = part('b', shapes.box(1, 1, 1)); attach(a, 'topside').to(b, 'top');`, /unknown anchor "topside" on a/],
  ];
  for (const [body, msg] of cases) assert.match((await run(body)).load.error ?? '', msg);
});

test('an id used twice is numbered and said, and builds', async () => {
  const r = await run(`part('a', shapes.box(1, 1, 1), undefined, { at: [0, 0.5, 0], fixed: true }); part('A', shapes.box(1, 1, 1), undefined, { at: [3, 0.5, 0], fixed: true });`);
  assert.equal(r.load.error, undefined); assert.ok(obj(r, 'a') && obj(r, 'a-2')); assert.match(r.digest, /id "a" was used twice: the later one is "a-2"/);
});

test('solve meets on, near, leftOf, facing and clear, and the digest shows the report', async () => {
  const r = await run(`${DESK}
  const lamp = part('lamp', shapes.cylinder(0.08, 0.4), mat.preset('brass'));
  const monitor = part('monitor', shapes.box(0.55, 0.34, 0.03), mat.preset('plastic-black'));
  const chair = part('chair', shapes.box(0.5, 0.9, 0.5), mat.preset('fabric-grey'), { at: [0, 0.45, 1.2] });
  rel.on(lamp, top); rel.on(monitor, top); rel.near(lamp, monitor, { max: 0.3 });
  rel.leftOf(lamp, monitor, { frame: 'camera:hero' }); rel.facing(chair, desk); rel.near(chair, desk, { max: 0.4 });
  const report = await solve();
  if (report.relations.some(x => !x.met)) throw new Error('unmet');`);
  assert.equal(r.ok, true, r.digest);
  assert.match(r.digest, /SOLVE layout: 6 of 6 relations met · 0 hard violations · \d+ evaluations\n MET   on\(lamp, desk-top\)/);
});

test('a contradiction fails the relations gate and names both sides', async () => {
  const r = await run(`${DESK}
  const a = part('lamp', shapes.cylinder(0.08, 0.4)), b = part('mug', shapes.cylinder(0.04, 0.1));
  rel.on(a, top); rel.on(b, top);
  rel.leftOf(a, b, { frame: 'world' }); rel.rightOf(a, b, { frame: 'world' });
  await solve();`);
  assert.match(gate(r, 'relations').message ?? '', /leftOf\(lamp, mug, frame world\): off by [\d.]+ m\. Conflicts with: rightOf\(lamp, mug, frame world\)/);
});

test('a relation broken after solve() fails on the live scene', async () => {
  const r = await run(`${DESK}
  const lamp = part('lamp', shapes.cylinder(0.08, 0.4)); rel.on(lamp, top); await solve(); lamp.position.x += 2;`);
  assert.match(gate(r, 'relations').message ?? '', /on\(lamp, desk-top\): off by [\d.]+ m\. It was met by solve\(\); something moved afterwards\./);
});

test('evenly, symmetric, far, against and aligned solve', async () => {
  const r = await run(`${DESK}
  const books = [1, 2, 3].map(i => part('book-' + i, shapes.box(0.04, 0.22, 0.15)));
  books.forEach(b => rel.on(b, top)); rel.evenly(books, { along: 'x' });
  const left = part('left-speaker', shapes.box(0.1, 0.18, 0.1)), right = part('right-speaker', shapes.box(0.1, 0.18, 0.1));
  rel.on(left, top); rel.on(right, top); rel.symmetric(left, right, { about: top, axis: 'x' }); rel.far(left, right, { min: 0.8 });
  const cab = part('cabinet', shapes.box(0.6, 1, 0.5), mat.preset('walnut'), { at: [2, 0.5, -2] });
  const crate = part('crate', shapes.box(0.4, 0.4, 0.4), mat.preset('pine'), { at: [-2, 0.2, 2] });
  rel.against(crate, cab); rel.aligned(crate, cab, { axis: 'z' });
  await solve();`);
  assert.equal(gate(r, 'relations').ok, true, r.digest);
  assert.equal(r.ok, true, r.digest);
});

test('an assembly with a detached part fails connected', async () => {
  const r = await run(`const seat = part('seat', shapes.box(0.45, 0.05, 0.45), undefined, { at: [0, 0.45, 0] });
  const back = part('back', shapes.box(0.45, 0.5, 0.05), undefined, { at: [0, 0.75, -0.6] });
  const legs = [1, 2, 3, 4].map(i => part('leg-' + i, shapes.box(0.04, 0.425, 0.04)));
  ['-x-z', '+x-z', '-x+z', '+x+z'].forEach((c, i) => attach(legs[i], 'top').to(seat, 'bottom-corner:' + c));
  assembly('chair', [seat, back, ...legs]);`);
  assert.match(gate(r, 'connected').message ?? '', /chair: back is not connected to the rest of chair/);
});

test('inside keeps an object within the box of another (the solver allows that overlap; the gates still judge it)', async () => {
  const r = await run(`const zone = part('zone', shapes.box(1, 1, 1), undefined, { fixed: true, at: [-2, 0.5, -2] });
  const cube = part('cube', shapes.box(0.2, 0.2, 0.2), undefined, { at: [1, 0.1, 1] });
  rel.inside(cube, zone); await solve();`);
  assert.equal(gate(r, 'relations').ok, true, r.digest);
  const c = obj(r, 'cube'), z = obj(r, 'zone');
  for (let k = 0; k < 3; k++) assert.ok(c.min[k] >= z.min[k] - 1e-3 && c.max[k] <= z.max[k] + 1e-3, r.digest);
  assert.equal(gate(r, 'no-overlap').ok, false);
});

test('the arm_docs example runs as written and passes every gate', async () => {
  const { DOCS } = await import('../src/shared/docs.ts');
  const code = /(import \* as THREE[\s\S]*?\n  \})\n/.exec(DOCS.sdk)![1].replace(/^ {2}/gm, '');
  const s = h.session('docs-example');
  const r = await s.run(code);
  await s.close();
  assert.equal(r.ok, true, r.digest);
});

test('a slip whose meaning is plain is put right and said; one that could mean anything is an error', async () => {
  const slips: [string, RegExp, [number, number, number]?][] = [
    [`part('c', shapes.box(0.3, 0.3, 0.3), { at: [1, 0.15, 0] });`, /part "c": the options were given where the material goes/, [1, 0.15, 0]],
    [`part('c', shapes.box(0.3, 0.3, 0.3), undefined, { position: [2, 0.5, 0], glow: 1 });`, /part "c": it has no option "glow", left out/, [2, 0.5, 0]],
    [`part('c', shapes.box(0.3, 0.3, 0.3), 0xff0000, { at: [0, 0.15, 0] });`, /part "c": the third argument is a material; one of that colour is made/],
    [`part('c', new THREE.Mesh(shapes.box(0.3, 0.3, 0.3), mat.preset('oak')), undefined, { at: [0, 0.15, 0], rotation: [0, 90, 0] });`, /part "c": a mesh was given; its shape and material are used/],
    [`const g = shapes.box(1, 1, 1), p = g.getAttribute('position'); p.setY(0, NaN); part('c', g, undefined, { at: [0, 0.5, 0] });`, /part "c": \d+ of its 12 triangles have points that are not numbers \(NaN\) and are left out/],
    [`const a = part('a', shapes.box(1, 1, 1), undefined, { at: [0, 0.5, 0] }), b = part('c', shapes.box(0.2, 0.2, 0.2)); attach(b, 'bottom').to(a, 'top', { insets: 0.03 });`, /attach\(\)\.to: it has no option "insets", left out; it has inset, gap/],
  ];
  for (const [body, msg, at] of slips) { const r = await run(body); assert.equal(r.load.error, undefined, body); assert.match(r.digest, msg); if (at) assert.deepEqual(obj(r, 'c').centre.map(v => +v.toFixed(3)), at); }
  const wrong: [string, RegExp][] = [
    [`const a = part('a', shapes.box(1, 1, 1)), b = part('b', shapes.box(1, 1, 1)); rel.leftOf(a, b, { frame: 'camera:nope' });`, /no camera named nope is registered/],
    [`const top = new THREE.PerspectiveCamera(); top.position.set(0, 6, 0); top.lookAt(0, 0, 0); arm.camera('top', top);
     const a = part('a', shapes.box(1, 1, 1)), b = part('b', shapes.box(1, 1, 1)); rel.leftOf(a, b, { frame: 'camera:top' });`, /camera top looks straight down/],
    [`part('c', undefined);`, /part "c": the shape must come from shapes\.\* or geo\.\*/],
  ];
  for (const [body, msg] of wrong) assert.match((await run(body)).load.error ?? '', msg);
});

test('on judges a turned or round support by its shape, and a fixed first object is named', async () => {
  const yawed = await run(`const top = part('desk-top', shapes.box(1.4, 0.75, 0.7), mat.preset('oak'), { at: [0, 0.375, 0], yaw: 45, fixed: true });
  const lamp = part('lamp', shapes.cylinder(0.07, 0.4), undefined, { at: [0.55, 1, 0.55] }); rel.on(lamp, top); await solve();`);
  assert.equal(gate(yawed, 'relations').ok, true, yawed.digest);
  assert.equal(gate(yawed, 'supported').ok, true, yawed.digest);
  const round = await run(`const t = part('table', shapes.cylinder(0.5, 0.75), mat.preset('oak'), { at: [0, 0.375, 0], fixed: true });
  const lamp = part('lamp', shapes.cylinder(0.07, 0.4), undefined, { at: [0.42, 1, 0.42] }); rel.on(lamp, t); await solve();`);
  assert.equal(gate(round, 'supported').ok, true, round.digest);
  const fixed = await run(`const wall = part('wall', shapes.box(4, 2, 0.1), undefined, { at: [0, 1, -2], fixed: true });
  const chair = part('chair', shapes.box(0.5, 0.9, 0.5), undefined, { at: [-1, 0.45, 0], fixed: true }); rel.rightOf(chair, wall, { frame: 'world' }); await solve();`);
  assert.match(gate(fixed, 'relations').message ?? '', /chair is fixed, so solve\(\) cannot move it/);
});
