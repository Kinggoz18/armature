// The geometry vocabulary: each test runs a short program in the page and
// asserts facts measured there, never the source.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage, type RunPage } from '../src/host/page.ts';
import { decodePng } from '../src/eval/png.ts';
import { DOCS } from '../src/shared/docs.ts';
import { sdfShapes, compile, boundsOf } from '../src/page/geo/sdf.ts';
import { sagittaPx } from '../src/page/geo/auto.ts';
import { sha256Sync } from '../src/shared/cache.ts';
import { exportRevision } from '../src/host/export.ts';
import { chromium } from 'playwright';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-geo-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

type Out = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let n = 0;
const source = (body: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { geo, sdf, part, shapes, mat, assembly, attach, plan, blockout, solve } = arm.sdk, out = {};
  const size = g => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()).toArray(); };
  const says = f => { try { f(); return 'no error'; } catch (e) { return String(e.message); } };
  ${body}
  globalThis.__out = out;
}`;
/** Run a program in a fresh page and hand back what it left in `out`. */
async function inPage(body: string, o: { seed?: number; profile?: string; keep?: boolean } = {}): Promise<{ out: Out; page: RunPage; ms: number; error?: string }> {
  const url = `/programs/geo-${++n}.js`; h.server.put(url, source(body));
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed: o.seed ?? 1 });
  const load = await page.call('load', url, o.seed ?? 1, o.profile ?? null);
  const out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Out }).__out)) ?? {};
  if (!o.keep) await page.close();
  return { out, page, ms: load.ms, error: load.error };
}
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('geo.box: the radius asked for is the radius measured, the box keeps its size, and it is closed', async () => {
  const { out, error } = await inPage(`const b = geo.box(1, 1, 1, { radius: 0.02 }); out.m = geo.measure(b); out.size = size(b); out.made = b.userData.armature;
    out.auto = geo.box(0.3, 0.05, 0.2).userData.armature.args; out.plain = geo.measure(geo.box(1, 1, 1, { radius: 0 }));`);
  assert.equal(error, undefined);
  near(out.m.edgeRadiusMin, 0.02, 0.002, 'edge radius');       // within 10%
  assert.deepEqual(out.size, [1, 1, 1]);                        // rounding stays inside the box
  assert.equal(out.m.boundaryEdges, 0); assert.equal(out.m.status, 'NoError'); assert.equal(out.m.sharpEdges, 0);
  assert.deepEqual(out.made, { op: 'box', args: { w: 1, h: 1, d: 1, radius: 0.02, segments: 3 }, seed: 1 });
  // The automatic bevel is 2% of the smallest side, within half a millimetre to a centimetre.
  assert.equal(out.auto.radius, 0.001);
  // A box with no radius has its twelve sharp edges and nothing rounded to measure.
  assert.equal(out.plain.maxTurn, 90); assert.equal(out.plain.edgeRadiusMin, null);
});

test('the edge-radius measure reads an analytic case: a cylinder of radius 0.05', async () => {
  // Rows along the side, so there are vertices that are not on the rim's crease.
  const { out } = await inPage(`out.m = geo.measure(geo.lathe([[0, 0], [0.05, 0], [0.05, 0.04], [0.05, 0.08], [0.05, 0.12], [0.05, 0.16], [0.05, 0.2], [0, 0.2]], { smooth: false }));`);
  near(out.m.edgeRadiusMin, 0.05, 0.0025, 'radius');           // within 5%
  assert.ok(out.m.sharpEdges > 0);                              // the two rims are creases and are left out
});

test('geo.cylinder: enough segments that the silhouette is within a pixel of a true circle', async () => {
  // Seen along its axis from 0.15 m off its end, 40 degrees, 1024 px: the view the bevels assume for a radius of 0.05.
  const { out, page } = await inPage(`const g = geo.cylinder(0.05, 0.2); out.made = g.userData.armature.args; out.m = geo.measure(g);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff })); mesh.name = 'cyl'; arm.scene.add(mesh); arm.scene.background = new THREE.Color(0x000000);
    const cam = new THREE.PerspectiveCamera(40, 1, 0.01, 10); cam.position.set(0, 0.1 + 0.15, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); arm.camera('end', cam);`, { keep: true });
  assert.ok(sagittaPx(0.05, out.made.segments, 0.15) <= 0.5, `computed sagitta ${sagittaPx(0.05, out.made.segments, 0.15)} px with ${out.made.segments} segments`);
  assert.equal(out.made.segments % 4, 0); assert.equal(out.m.status, 'NoError');
  near(out.m.edgeRadiusMin, out.made.edge, out.made.edge * 0.1, 'rim radius');
  const shot = await page.call('beauty', 'end', 1024, true); await page.close();
  const img = decodePng(Buffer.from(shot.png!.split(',')[1], 'base64')), W = img.width, on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < img.height && img.data[img.channels * (y * W + x)] > 127;
  let area = 0, sx = 0, sy = 0; for (let y = 0; y < img.height; y++) for (let x = 0; x < W; x++) if (on(x, y)) { area++; sx += x + 0.5; sy += y + 0.5; }
  const cx = sx / area, cy = sy / area, R = Math.sqrt(area / Math.PI); let worst = 0;
  // The contour runs between a covered pixel and an uncovered neighbour: each such crossing is a point on it.
  for (let y = 0; y < img.height; y++) for (let x = 0; x < W; x++) if (on(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on(x + dx, y + dy)) worst = Math.max(worst, Math.abs(Math.hypot(x + 0.5 + dx / 2 - cx, y + 0.5 + dy / 2 - cy) - R));
  assert.ok(R > 400 && R < 512, `the disc is ${R} px in radius`);
  assert.ok(worst <= 1, `the outline is ${worst.toFixed(2)} px from a circle at its worst`);
});

test('geo.extrude: no hidden bevel; a bevel given by hand grows the part by exactly that', async () => {
  const { out } = await inPage(`const L = [[0, 0], [0.3, 0], [0.3, 0.1], [0.1, 0.1], [0.1, 0.3], [0, 0.3]];
    const a = geo.extrude(L, 0.05); out.a = size(a); out.made = a.userData.armature.args; out.solid = geo.measure(a).status;
    out.b = size(geo.extrude(L, 0.05, { bevel: 0.002 })); out.none = size(geo.extrude(L, 0.05, { bevel: 0 }));
    out.holed = geo.measure(geo.extrude([[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], 0.02, { holes: [[[0.05, 0.05], [0.15, 0.05], [0.15, 0.15], [0.05, 0.15]]] }));`);
  // three's own default would add 0.1 m on each side; the automatic bevel is cut inwards instead.
  [0.3, 0.3, 0.05].forEach((v, i) => near(out.a[i], v, 1e-6, `size[${i}]`)); assert.equal(out.made.inset, true); assert.equal(out.made.bevel, 0.001);
  [0.304, 0.304, 0.054].forEach((v, i) => near(out.b[i], v, 1e-6, `bevelled size[${i}]`));
  [0.3, 0.3, 0.05].forEach((v, i) => near(out.none[i], v, 1e-6, `plain size[${i}]`));
  assert.equal(out.solid, 'NoError'); assert.equal(out.holed.status, 'NoError'); near(out.holed.volume, (0.04 - 0.01) * 0.02, 2e-5, 'volume with a hole');
});

test('lathe, sweep, loft, hull, mirror, array and offsetOutline give closed, measured shapes', async () => {
  const { out, error } = await inPage(`const sq = [[-0.01, -0.01], [0.01, -0.01], [0.01, 0.01], [-0.01, 0.01]];
    out.vase = geo.measure(geo.lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.12, 0.16], [0.08, 0.28], [0.05, 0.33], [0.06, 0.36]]));
    const sw = geo.sweep(sq, [[0, 0, 0], [0.2, 0.1, 0], [0.4, 0, 0.1]]); out.sweep = geo.measure(sw); out.straight = geo.measure(geo.sweep(sq, [[0, 0, 0], [0, 0.5, 0]]));
    out.ring = geo.measure(geo.sweep(sq, [[0.2, 0, 0], [0, 0, 0.2], [-0.2, 0, 0], [0, 0, -0.2]], { closed: true, twist: 90 }));
    out.loft = geo.measure(geo.loft([[[-0.1, 0, -0.1], [0.1, 0, -0.1], [0.1, 0, 0.1], [-0.1, 0, 0.1]], [[-0.05, 0.2, -0.05], [0.05, 0.2, -0.05], [0.05, 0.2, 0.05], [-0.05, 0.2, 0.05]]]));
    out.hull = geo.measure(geo.hull(geo.box(0.1, 0.1, 0.1), geo.cylinder(0.02, 0.3)));
    out.mirror = geo.measure(geo.mirror(sw, 'x')); out.array = geo.measure(geo.array(geo.box(0.1, 0.1, 0.1), { count: 6, radius: 0.5 }));
    out.row = size(geo.array(geo.box(0.1, 0.1, 0.1), { count: 3, offset: [0.2, 0, 0] }));
    out.grown = geo.offsetOutline([[0, 0], [1, 0], [1, 1], [0, 1]], 0.1); out.text = says(() => geo.text('hello'));`);
  assert.equal(error, undefined);
  assert.equal(out.vase.status, 'NotManifold'); assert.ok(out.vase.boundaryEdges > 0);   // an open vase is a surface, not a solid
  near(out.vase.size[1], 0.36, 1e-6, 'vase height');
  for (const k of ['sweep', 'straight', 'ring', 'loft', 'hull', 'mirror', 'array']) { assert.equal(out[k].status, 'NoError', k); assert.equal(out[k].boundaryEdges, 0, k); assert.ok(out[k].volume > 0, `${k} faces outwards`); }
  near(out.straight.volume, 0.02 * 0.02 * 0.5, 1e-7, 'a straight sweep is a prism');
  near(out.loft.volume, (0.2 / 3) * (0.04 + 0.01 + Math.sqrt(0.04 * 0.01)), 1e-6, 'the loft is a frustum');
  near(out.mirror.volume, out.sweep.volume, 1e-9, 'a mirror keeps the volume'); near(out.array.volume, 6 * 0.001, 1e-4, 'six copies');
  [0.5, 0.1, 0.1].forEach((v, i) => near(out.row[i], v, 1e-6, `row size[${i}]`));
  // A square grown by 0.1 with round joins: 1.2 across, and its corners are arcs.
  const xs = out.grown.map((p: number[]) => p[0]); near(Math.max(...xs) - Math.min(...xs), 1.2, 1e-3, 'offset width'); assert.ok(out.grown.length > 8);
  // No font ships with the pinned three, so text says so rather than guessing.
  assert.match(out.text, /geo\.text is not available yet/);
});

const BLOB = `sdf.union(sdf.sphere(0.1), sdf.capsule([0, 0, 0], [0.25, 0.1, 0], 0.04), { blend: 0.03 })`;
test('geo.sdf: a blended form is a closed solid of the right volume, and repeats exactly', async () => {
  const body = `const g = geo.sdf(${BLOB}); out.m = geo.measure(g); out.size = size(g); out.made = g.userData.armature;`;
  const a = await inPage(body), b = await inPage(body);
  assert.equal(a.error, undefined);
  assert.equal(a.out.m.status, 'NoError'); assert.equal(a.out.m.boundaryEdges, 0); assert.equal(a.out.m.sharpEdges, 0);
  // A dense numeric integration of the same shape, compiled here on the host from the same data.
  const s = sdfShapes(1), shape = s.union(s.sphere(0.1), s.capsule([0, 0, 0], [0.25, 0.1, 0], 0.04), { blend: 0.03 }), f = compile(shape), box = boundsOf(shape).expandByScalar(0.02);
  const N = 200, d = [0, 1, 2].map(i => (box.max.getComponent(i) - box.min.getComponent(i)) / N); let inside = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) if (f(box.min.x + (i + 0.5) * d[0], box.min.y + (j + 0.5) * d[1], box.min.z + (k + 0.5) * d[2]) < 0) inside++;
  const volume = inside * d[0] * d[1] * d[2];
  near(a.out.m.volume, volume, 0.05 * volume, 'volume');
  assert.ok(a.out.m.triangles < 20000, `${a.out.m.triangles} triangles after simplifying`);
  assert.deepEqual([b.out.size, b.out.m.volume, b.out.m.triangles], [a.out.size, a.out.m.volume, a.out.m.triangles]);
  assert.equal(a.out.made.op, 'sdf'); assert.equal(a.out.made.args.smooth, true);
});

test('geo.sdf: negative is inside (Manifold wants the opposite), and every operation meshes', async () => {
  const { out, error } = await inPage(`out.sphere = geo.measure(geo.sdf(sdf.sphere(0.1)));
    out.cut = geo.measure(geo.sdf(sdf.subtract(sdf.sphere(0.1), sdf.sphere(0.06), { blend: 0.01 }))).volume;
    out.both = geo.measure(geo.sdf(sdf.intersect(sdf.sphere(0.1), sdf.box(0.15, 0.15, 0.15)), { edge: 0.006 })).volume;
    out.torus = geo.measure(geo.sdf(sdf.torus(0.1, 0.03))).volume; out.cone = geo.measure(geo.sdf(sdf.cone(0.1, 0.3), { edge: 0.006 })).volume;
    const all = sdf.displace(sdf.twist(sdf.repeat(sdf.mirror(sdf.translate(sdf.rotate(sdf.scale(sdf.box(0.05, 0.2, 0.05, { radius: 0.01 }), 1.2), [0, 0, 20]), [0.06, 0, 0]), 'x'), [0, 0, 0.12], [1, 1, 2]), 90), { amplitude: 0.003, scale: 30 });
    out.all = geo.measure(geo.sdf(all, { edge: 0.006 })); out.bent = geo.measure(geo.sdf(sdf.bend(sdf.capsule([-0.2, 0, 0], [0.2, 0, 0], 0.03), 180))).status;
    out.same = geo.sdf.sphere === sdf.sphere;`);
  assert.equal(error, undefined);
  // The volume of the sphere, not of the box around it with the sphere taken out.
  near(out.sphere.volume, (4 / 3) * Math.PI * 1e-3, 0.02 * 4.19e-3, 'sphere volume'); assert.equal(out.sphere.status, 'NoError');
  assert.ok(out.cut < out.sphere.volume && out.cut > 0.7 * out.sphere.volume, `a sphere less a smaller one: ${out.cut}`);
  assert.ok(out.both < 0.15 ** 3 && out.both > 0.5 * 0.15 ** 3, `a sphere within a box: ${out.both}`);
  near(out.torus, 2 * Math.PI ** 2 * 0.1 * 0.03 ** 2, 0.02 * 1.78e-3, 'torus volume'); near(out.cone, (Math.PI * 0.01 * 0.3) / 3, 0.03 * 3.14e-3, 'cone volume');
  assert.equal(out.all.status, 'NoError'); assert.ok(out.all.volume > 0); assert.equal(out.bent, 'NoError'); assert.equal(out.same, true);
});

test('the work a program can ask for is bounded, and mistakes name the argument and its range', async () => {
  const { out, ms } = await inPage(`const t = __armatureRealNow(); out.sdf = says(() => geo.sdf(sdf.sphere(1), { edge: 0.004 })); out.ms = __armatureRealNow() - t;
    out.box = says(() => geo.box(-1, 1, 1)); out.radius = says(() => geo.box(1, 1, 1, { radius: -0.6 })); out.held = geo.box(1, 1, 0.4, { radius: 0.6 }).userData.armature.args.radius; out.option = says(() => geo.box(1, 1, 1, { bevel: 0.1 }));
    out.segments = says(() => geo.cylinder(0.1, 0.2, { segments: 2 })); out.raw = says(() => geo.sdf({ k: 'sphere', r: 1e9 })); out.open = says(() => geo.union(geo.box(1, 1, 1), geo.lathe([[0.1, 0], [0.2, 0.3]])));
    out.outline = says(() => geo.extrude([[0, 0], [1, 0]], 1)); out.nan = says(() => geo.lathe([[0, 0], [NaN, 1]])); out.apart = says(() => geo.intersect(geo.box(0.1, 0.1, 0.1), geo.box(0.1, 0.1, 0.1).translate(1, 0, 0)));
    out.many = says(() => geo.array(geo.sdf(sdf.sphere(0.1)), { count: 500, offset: [1, 0, 0] })); out.deep = says(() => { let s = sdf.sphere(0.1); for (let i = 0; i < 40; i++) s = sdf.translate(s, [0.01, 0, 0]); });
    const big = geo.sdf(sdf.box(0.3, 0.3, 0.3), { edge: 0.004 }); out.heavy = says(() => geo.hull(...Array.from({ length: 12 }, () => big))); out.bigTris = big.index.count / 3;
    out.finite = says(() => geo.bend(geo.box(1, 0.1, 0.1), { axis: 'w', angle: 90 }));`);
  assert.match(out.sdf, /^sdf: the shape is too large for edge 0\.004 m; give a larger edge or smaller bounds \(these bounds, .* m, fit an edge of [\d.]+ m or more\)$/);
  assert.ok(out.ms < 1000, `refused in ${out.ms} ms`); assert.ok(ms < 20000);
  // What is plainly meant is made all the same, and said: a size with a sign, a radius below nothing, an option there is not, too few segments.
  for (const k of ['box', 'radius', 'option', 'segments']) assert.equal(out[k], 'no error', k); assert.equal(out.held, 0.2);   // rounder than it can be is as round as it can be
  assert.match(out.raw, /the shape must come from sdf\.\*/);
  assert.match(out.open, /geo\.union: shape 2 is not a closed solid/); assert.match(out.outline, /outline must be a list of 3 to 2048/); assert.match(out.nan, /profile\[1\]\[0\] must be a number/);
  assert.match(out.apart, /geo\.intersect: nothing is left/); assert.match(out.many, /geo\.array: 500 copies of \d+ triangles is more than 400000/); assert.match(out.deep, /at most 256 operations, nested 24 deep/);
  assert.ok(out.bigTris > 34000 && out.bigTris <= 400000, `${out.bigTris} triangles`); assert.match(out.heavy, /geo\.hull: the shapes have \d+ triangles together; the limit is 400000/);
  assert.match(out.finite, /geo\.bend: axis must be one of x, y, z/);
});

test('booleans return closed solids with creases where the shapes meet', async () => {
  const { out, error } = await inPage(`const box = geo.box(0.3, 0.3, 0.3, { radius: 0 }), rod = geo.cylinder(0.05, 0.4, { edge: 0 });
    const cut = geo.subtract(box, rod); out.cut = geo.measure(cut); out.made = cut.userData.armature; out.join = geo.measure(geo.union(box, rod)).volume; out.both = geo.measure(geo.intersect(box, rod)).volume;`);
  assert.equal(error, undefined);
  const rodIn = Math.PI * 0.05 ** 2 * 0.3, rodAll = Math.PI * 0.05 ** 2 * 0.4, tol = 0.01 * rodAll; // 72 flat sides are a little less than a circle
  near(out.cut.volume, 0.027 - rodIn, tol, 'box less rod'); near(out.join, 0.027 + rodAll - rodIn, tol, 'box and rod'); near(out.both, rodIn, tol, 'what they share');
  assert.equal(out.cut.status, 'NoError'); assert.equal(out.cut.boundaryEdges, 0); assert.equal(out.cut.maxTurn, 90);
  assert.deepEqual([out.made.op, out.made.of], ['subtract', ['box', 'cylinder']]);
});

test('geo.round: a cube loses every crease; with a threshold, only edges that turn more than it keep theirs', async () => {
  const { out, error } = await inPage(`const r = geo.round(geo.box(0.1, 0.1, 0.1, { radius: 0 }), { radius: 0.003 }); out.cube = geo.measure(r); out.made = r.userData.armature;
    // A prism whose section has two 90 degree corners, two of 105 and a ridge of 150 (a 30 degree turn between its faces).
    const ridge = 0.1 + 0.1 * Math.tan(Math.PI / 12), house = geo.extrude([[0, 0], [0.2, 0], [0.2, 0.1], [0.1, ridge], [0, 0.1]], 0.3, { bevel: 0 });
    out.before = geo.measure(house, { creases: true }).creases.filter(c => c[6] < 35).length;
    out.house = geo.measure(geo.round(house, { radius: 0, sharpAngle: 60 }), { creases: true }); out.ridge = ridge - 0.5 * ridge;
    out.small = says(() => geo.round(geo.box(0.1, 0.1, 0.1), { radius: 0.0001 }));`);
  assert.equal(error, undefined);
  // Every edge of the cube is rounded: nothing turns more than 50 degrees any more.
  assert.equal(out.cube.sharpEdges, 0); assert.ok(out.cube.maxTurn < 50, `largest turn ${out.cube.maxTurn}`); assert.equal(out.cube.status, 'NoError');
  // The radius it reached is measured and reported, with how far the faces bulged (Manifold bulges a face of two triangles).
  assert.equal(out.made.measured.radius, out.cube.edgeRadiusMin); near(out.made.measured.radius, 0.003, 0.0006, 'the radius reached');   // within a fifth of what was asked (0.0033 measured)
  assert.ok(out.made.measured.grewX > 0); assert.equal(out.made.measured.creases, 0);
  // sharpAngle is the turn between an edge's faces, as Manifold takes it: at 60 the 90 and 75 degree
  // turns keep their crease and the ridge's 30 does not. (The spec words this with inside angles: 150 and 120.)
  const top = out.house.creases.filter((c: number[]) => c[1] > out.ridge - 0.002 && c[4] > out.ridge - 0.002 && Math.abs(c[0]) < 0.01 && Math.abs(c[3]) < 0.01 && Math.abs(c[2]) < 0.14 && Math.abs(c[5]) < 0.14); // along the ridge, not round the two end faces
  const base = out.house.creases.filter((c: number[]) => c[1] < -out.ridge + 0.002 && c[4] < -out.ridge + 0.002);
  assert.equal(out.before, 0);                                  // the ridge's 30 degree turn was never a crease by the measure's 50
  assert.equal(top.length, 0, `the ridge is blended: ${JSON.stringify(top.slice(0, 4).map((c: number[]) => c.map(v => +v.toFixed(3))))}`); assert.ok(base.length > 0, 'the square corners keep their crease');
  assert.ok(out.house.creases.every((c: number[]) => c[6] > 50));
  assert.equal(out.small, 'no error');   // a radius the part has no room for is brought to one it has, and said
});

test('the round table is what the calibration script measures with the measure as it is now', () => {
  assert.match(execFileSync(process.execPath, [path.join(import.meta.dirname, '../scripts/calibrate-round.ts'), '--check'], { encoding: 'utf8' }), /round-table\.json matches: 17 of 18 rows resolved/);
});

test('geo.roundExact: a constant radius inside the part, off the thread, and stopped when a step is too slow', async () => {
  const { out, error } = await inPage(`const g = await geo.roundExact(geo.box(0.3, 0.1, 0.2, { radius: 0 }), { radius: 0.01 }); out.m = geo.measure(g); out.size = size(g); out.made = g.userData.armature;
    const L = geo.subtract(geo.box(0.2, 0.2, 0.1, { radius: 0 }), geo.box(0.1, 0.1, 0.2, { radius: 0 }).translate(0.05, 0.05, 0));
    const t = __armatureRealNow(); try { await geo.roundExact(L, { radius: 0.01 }); out.slow = 'no error'; } catch (e) { out.slow = e.message; } out.ms = __armatureRealNow() - t;`);
  assert.equal(error, undefined);
  [0.3, 0.1, 0.2].forEach((v, i) => near(out.size[i], v, 1e-5, `size[${i}]`));          // opening never grows a part
  assert.equal(out.m.sharpEdges, 0); assert.equal(out.m.status, 'NoError');
  near(out.m.edgeRadiusMin, 0.01, 0.0025, 'radius'); assert.equal(out.made.measured.radius, out.m.edgeRadiusMin);
  // A concave part needs a convex decomposition, which takes minutes: the step is ended at 10 s.
  assert.equal(out.slow, 'roundExact: too slow for this part; use geo.round'); assert.ok(out.ms > 9000 && out.ms < 14000, `stopped after ${out.ms} ms`);
});

test('deformers: a bar bent 90 degrees ends on the arc; displace repeats with its seed', async () => {
  const body = (seed: string) => `const bar = geo.box(1, 0.05, 0.05), bent = geo.bend(bar, { axis: 'x', angle: 90 }), p = bent.getAttribute('position');
    let top = -9, lo = 9, hi = -9; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
    for (let i = 0; i < p.count; i++) if (p.getY(i) > top - 1e-5) { lo = Math.min(lo, p.getX(i)); hi = Math.max(hi, p.getX(i)); } out.tip = [(lo + hi) / 2, top]; out.bent = geo.measure(bent); out.made = bent.userData.armature;
    const d = geo.displace(geo.box(0.2, 0.2, 0.2), { amplitude: 0.01, scale: 20${seed} }), q = d.getAttribute('position'); let sum = 0; for (let i = 0; i < q.count; i++) sum += q.getX(i) * (i % 7) + q.getY(i) * (i % 3) + q.getZ(i);
    out.sum = sum; out.count = q.count; out.rough = geo.measure(d).status;
    out.twist = geo.measure(geo.twist(bar, { axis: 'x', angle: 180 })).status; out.taper = size(geo.taper(geo.box(1, 0.1, 0.1, { radius: 0 }), { axis: 'x', from: 1, to: 0.5 }));
    out.cage = size(geo.lattice(geo.box(0.2, 0.2, 0.2, { radius: 0 }), { cells: [1, 1, 1], moves: { 7: [0.1, 0.1, 0.1] } })); out.fat = size(geo.inflate(geo.sdf(sdf.sphere(0.1), { edge: 0.01 }), 0.01));
    out.relaxed = geo.measure(geo.relax(geo.sdf(sdf.sphere(0.1), { edge: 0.01 }), { iterations: 3 })).status;`;
  const a = await inPage(body('')), b = await inPage(body('')), c = await inPage(body(', seed: 2')), d = await inPage(body(''), { seed: 5 });
  assert.equal(a.error, undefined);
  // The centre line of a 1 m bar bent a quarter turn is an arc of radius 2 / pi starting at x = -0.5.
  const R = 2 / Math.PI; near(a.out.tip[0], -0.5 + R, 0.001, 'tip x'); near(a.out.tip[1], R, 0.001, 'tip y');
  assert.equal(a.out.bent.status, 'NoError'); assert.ok(a.out.bent.triangles > 1000, 'long edges were split so there is something to bend');
  assert.deepEqual([a.out.made.op, a.out.made.of], ['bend', ['box']]);
  assert.deepEqual([b.out.sum, b.out.count], [a.out.sum, a.out.count]);       // the same seed: the same surface
  assert.notEqual(c.out.sum, a.out.sum); assert.notEqual(d.out.sum, a.out.sum); // another seed, given or the run's: another
  assert.equal(a.out.rough, 'NoError'); assert.equal(a.out.twist, 'NoError'); assert.equal(a.out.relaxed, 'NoError');
  [1, 0.1, 0.1].forEach((v, i) => near(a.out.taper[i], v, 1e-6, `taper size[${i}]`));
  a.out.cage.forEach((v: number, i: number) => near(v, 0.3, 1e-6, `lattice size[${i}]`)); a.out.fat.forEach((v: number, i: number) => near(v, 0.22, 2e-3, `inflated size[${i}]`));
});

const CHECK = `const check = g => { const nrm = g.getAttribute('normal'), t = g.getAttribute('tangent'); let off = 0, w = 0;
    for (let i = 0; i < nrm.count; i++) off = Math.max(off, Math.abs(Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) - 1));
    if (t) for (let i = 0; i < t.count; i++) w = Math.max(w, Math.abs(Math.abs(t.getW(i)) - 1));
    return { off, w, tangents: t ? t.count : 0, vertices: nrm.count, indexed: !!g.index, m: geo.measure(g), fin: g.userData.armature.finished }; };`;
test('geo.finish: unit normals, tangents with a sign of one, UVs in the unit square, an atlas with no overlap', async () => {
  const { out, error } = await inPage(`${CHECK}
    const both = geo.union(geo.box(0.3, 0.1, 0.2), geo.cylinder(0.05, 0.3));
    out.atlas = check(geo.finish(both, { tangents: true })); out.box = check(geo.finish(geo.box(0.3, 0.1, 0.2), { tangents: true })); out.cyl = check(geo.finish(geo.cylinder(0.05, 0.2), { tangents: true }));
    out.creased = check(geo.finish(geo.box(0.3, 0.1, 0.2, { radius: 0 }), { normals: 'creased', uv: 'planar' })); out.smooth = check(geo.finish(geo.sdf(sdf.sphere(0.1), { edge: 0.01 })));
    out.none = check(geo.finish(both, { uv: false })); out.before = both.getAttribute('uv') ? 'uv' : 'no uv'; out.once = geo.finish(both, { tangents: true }) === geo.finish(both, { tangents: true });
    out.bad = says(() => geo.finish(both, { normals: 'flat' }));`);
  assert.equal(error, undefined);
  for (const k of ['atlas', 'box', 'cyl', 'creased', 'smooth', 'none']) { assert.ok(out[k].off < 1e-4, `${k}: a normal is ${out[k].off} off unit length`); assert.equal(out[k].indexed, true); assert.equal(out[k].m.boundaryEdges, 0, `${k} is still closed`); }
  for (const k of ['atlas', 'box', 'cyl']) { assert.ok(out[k].tangents === out[k].vertices && out[k].w < 1e-6, `${k}: tangents`); assert.equal(out[k].fin.tangents, true); }
  for (const k of ['atlas', 'box', 'cyl', 'creased', 'smooth']) assert.ok(out[k].m.uv.min >= 0 && out[k].m.uv.max <= 1, `${k}: UVs span ${out[k].m.uv.min} to ${out[k].m.uv.max}`);
  // A boolean of a box and a cylinder is unwrapped (unwrapUVs): every face is in a chart, and no two charts share atlas space.
  assert.deepEqual([out.atlas.fin.normals, out.atlas.fin.uv, out.atlas.fin.atlas.excludedFaces, out.atlas.fin.atlas.resolution], ['weighted', 'atlas', 0, 1024]);
  assert.ok(out.atlas.m.uv.overlap < 0.001, `${(out.atlas.m.uv.overlap * 100).toFixed(2)}% of the atlas is covered twice`);
  assert.deepEqual([out.box.fin.uv, out.cyl.fin.uv, out.creased.fin.uv, out.creased.fin.normals, out.smooth.fin.normals], ['box', 'cylinder', 'planar', 'creased', 'smooth']);
  assert.equal(out.none.m.uv, null); assert.equal(out.before, 'no uv'); assert.equal(out.once, true);
  assert.match(out.bad, /geo\.finish: normals must be one of auto, creased, smooth, weighted/);
});

test('weighted normals keep the flat faces of a bevelled box flat', async () => {
  const { out } = await inPage(`const flat = g => { const p = g.getAttribute('position'), nrm = g.getAttribute('normal'); let worst = 1, k = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - 0.05) < 1e-7 && Math.abs(p.getX(i)) < 0.1451 && Math.abs(p.getZ(i)) < 0.0951) { worst = Math.min(worst, nrm.getY(i)); k++; } return [worst, k]; };
    const b = geo.box(0.3, 0.1, 0.2, { radius: 0.005, segments: 1 }); out.weighted = flat(geo.finish(b, { normals: 'weighted', creaseAngle: 60 })); out.plain = flat(geo.finish(b, { normals: 'creased', creaseAngle: 60 }));`);
  // On the top face, right up to where the chamfer starts, the normal points straight up; averaged
  // without the faces' areas (three's toCreasedNormals) it leans towards the chamfer.
  assert.ok(out.weighted[1] >= 4 && out.plain[1] >= 4, 'the top face has its corners');
  assert.ok(out.weighted[0] > 0.999, `weighted: ${out.weighted[0]}`); assert.ok(out.plain[0] < 0.99, `unweighted: ${out.plain[0]}`);
});

const TORUS = `const base = geo.finish(geo.sdf(sdf.torus(0.1, 0.03)), { lod: true, uv: 'box' }), levels = geo.lods(base);`;
test('levels of detail: about 50, 25 and 10 per cent of the triangles, and the same outline where each switches in', async () => {
  const view = async (level: number) => {
    const r = await inPage(`${TORUS} out.total = base.index.count / 3; out.levels = levels.map(l => [l.triangles, l.share, l.error, l.distance]); out.fin = base.userData.armature.finished.lod;
      const g = ${level < 0 ? 'base' : `levels[${level}].geometry`}, mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); mesh.name = 'ring'; mesh.rotation.x = 0.9; arm.scene.add(mesh);
      const cam = new THREE.PerspectiveCamera(40, 1, 0.01, 100); cam.position.set(0, 0, levels[2].distance); cam.lookAt(0, 0, 0); arm.camera('far', cam);`, { keep: true });
    const cover = await r.page.call('coverage', 'far', 1024); await r.page.close();
    return { out: r.out, pixels: cover.counts.ring ?? 0 };
  };
  const full = await view(-1), coarse = await view(2), L = full.out.levels as number[][];
  [0.5, 0.25, 0.1].forEach((share, i) => near(L[i][1], share, 0.1 * share, `level ${i + 1} share`));
  assert.ok(L[0][3] < L[1][3] && L[1][3] < L[2][3], 'each level switches in further away than the one before');
  assert.equal(full.out.fin.length, 3); assert.equal(full.out.fin[2].triangles, L[2][0]);
  // At the distance the coarsest level switches in, it covers the same pixels as the full mesh to within 10%.
  assert.ok(full.pixels > 200, `the ring covers ${full.pixels} px`);
  assert.ok(Math.abs(coarse.pixels - full.pixels) / full.pixels < 0.1, `full ${full.pixels} px, coarsest ${coarse.pixels} px`);
});

test('part() finishes geo geometry, leaves shapes and raw geometry alone, and adds levels of detail in a scene with a profile', async () => {
  const body = `const a = geo.box(0.3, 0.1, 0.2), raw = new THREE.BoxGeometry(0.3, 0.1, 0.2), old = shapes.box(0.3, 0.1, 0.2), heavy = geo.sdf(sdf.torus(0.1, 0.03));
    const pa = part('a', a, mat.preset('oak'), { at: [0, 0.05, 0] }), pr = part('raw', raw, undefined, { at: [1, 0.05, 0] }), po = part('old', old, undefined, { at: [2, 0.05, 0] });
    const pn = part('skipped', geo.box(0.3, 0.1, 0.2), undefined, { at: [3, 0.05, 0], finish: false }), ph = part('ring', heavy, mat.preset('steel'), { at: [0, 0.03, 1] });
    const bumped = new THREE.MeshStandardMaterial({ normalMap: new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1) }), pt = part('bumped', geo.box(0.3, 0.1, 0.2), bumped, { at: [4, 0.05, 0] });
    assembly('pair', [ph, pa]);
    out.a = { same: pa.geometry === a, uv: !!pa.geometry.getAttribute('uv'), fin: pa.geometry.userData.armature.finished, tangent: !!pa.geometry.getAttribute('tangent') };
    out.raw = pr.geometry === raw && !raw.userData.armature; out.old = po.geometry === old && !old.userData.armature; out.skipped = !pn.geometry.userData.armature.finished;
    out.tangent = !!pt.geometry.getAttribute('tangent'); out.lod = { parent: ph.parent.type, name: ph.parent.name, levels: ph.parent.levels ? ph.parent.levels.length : 0, group: ph.parent.parent.name };
    out.unknown = says(() => part('x', geo.box(1, 1, 1), undefined, { finsh: false, at: [9, 0.5, 0] }));
    arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));`;
  const plain = await inPage(body), { out, page, error } = await inPage(body, { profile: 'desktop-web', keep: true });
  assert.equal(error, undefined);
  assert.deepEqual([out.a.same, out.a.uv, out.a.fin.normals, out.a.fin.uv, out.a.tangent], [false, true, 'weighted', 'box', false]);
  assert.equal(out.raw, true); assert.equal(out.old, true); assert.equal(out.skipped, true); assert.equal(out.tangent, true);   // tangents only where a normal map will use them
  assert.equal(out.unknown, 'no error');   // an option there is not is left out, and the report says so
  // With no profile and no tier a heavy part stays one mesh; with one it becomes the first level of a THREE.LOD inside its assembly.
  assert.deepEqual(plain.out.lod, { parent: 'Group', name: 'pair', levels: 0, group: '' });
  assert.deepEqual(out.lod, { parent: 'LOD', name: 'ring~lod', levels: 4, group: 'pair' });
  const checked = await page.call('check'); await page.close();
  // The harness measures the first level only: one object, which does not overlap its own other levels.
  assert.deepEqual(checked.facts.objects.map(o => o.id).sort(), ['a', 'bumped', 'old', 'raw', 'ring', 'skipped', 'x']);
  assert.equal(checked.gates.find(g => g.gate === 'no-overlap')!.ok, true, checked.gates.find(g => g.gate === 'no-overlap')!.message);
});

test('an expensive mesh is stored by its own data: the next page reads it and measures the same', async () => {
  const body = `const g = geo.sdf(${BLOB}, { edge: 0.008 }); out.m = geo.measure(g); part('blob', g, undefined, { at: [0, 0.2, 0] });`;
  const first = await inPage(body, { keep: true }), made = await first.page.call('produced'); await first.page.close();
  assert.equal(made.length, 1); assert.match(made[0].canonical, /^\{"inputs":\{"edge":0\.008,.*"op":"geo\.sdf","v":1\}$/);
  // The host stores it under the hash of that text; the page's own hash of the same text must be the same key.
  const stored = h.cache.put(made[0].canonical, Buffer.from(made[0].base64, 'base64'));
  assert.equal(stored.key, sha256Sync(made[0].canonical));
  const second = await inPage(body, { keep: true }), stats = await second.page.call('plumbing', 1), again = await second.page.call('produced'); await second.page.close();
  assert.equal(stats.hits, 1); assert.equal(again.filter(e => e.canonical.includes('geo.sdf')).length, 0);
  assert.deepEqual(second.out.m, first.out.m);
  assert.equal(sha256Sync('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

const LAMP = `plan({ parts: [{ id: 'lamp-base', size: [0.18, 0.025, 0.18], material: 'aluminium', finish: 'brushed', rounded: true },
      { id: 'lamp-arm', size: [0.012, 0.32, 0.012], attach: { to: 'lamp-base', at: 'top' } }, { id: 'lamp-shade', size: [0.16, 0.12, 0.16], attach: { to: 'lamp-arm', at: 'top' } }],
    symmetry: [{ parts: ['lamp-base', 'lamp-shade'], axis: 'y', kind: 'rotational' }] });`;
test('the part contract: a blockout stands in for planned parts, real parts take its place, and the plan is checked', async () => {
  const run = async (body: string) => { const s = h.session(`plan-${++n}`), r = await s.run(source(`part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });\n${body}\narm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));`)); await s.close(); return r; };
  const rel = (r: Awaited<ReturnType<typeof run>>) => r.gates.find(g => g.gate === 'relations')!, at = (r: Awaited<ReturnType<typeof run>>, id: string) => r.facts!.objects.find(o => o.id === id)!;
  // Stage 1: boxes of the planned sizes, stacked as the plan attaches them.
  const blocked = await run(`${LAMP} await blockout();`);
  assert.equal(rel(blocked).ok, true, rel(blocked).message);
  assert.deepEqual(at(blocked, 'lamp-arm').size.map(v => +v.toFixed(4)), [0.012, 0.32, 0.012]);
  near(at(blocked, 'lamp-base').min[1], 0, 1e-4, 'the base stands on the floor'); near(at(blocked, 'lamp-arm').min[1], 0.025, 1e-4, 'the arm stands on the base'); near(at(blocked, 'lamp-shade').min[1], 0.345, 1e-4, 'the shade sits on the arm');
  // Stage 2: real parts replace the boxes and keep their attachments, though their sizes differ a little.
  const built = await run(`${LAMP} await blockout();
    part('lamp-base', geo.cylinder(0.09, 0.027), mat.preset('steel')); part('lamp-shade', geo.cylinder(0.08, 0.12), mat.preset('brass')); await solve();`);
  assert.equal(rel(built).ok, true, rel(built).message); assert.equal(built.facts!.objects.length, 4);
  near(at(built, 'lamp-arm').min[1], 0.027, 1e-4, 'the arm follows the taller base'); near(at(built, 'lamp-shade').min[1], 0.347, 1e-4, 'and the shade the arm');
  // Without a blockout the plan's attachments are still made, and a missing or mis-sized part fails the relations gate by name.
  const direct = await run(`${LAMP} part('lamp-base', geo.cylinder(0.09, 0.025), undefined, { at: [0, 0.0125, 0] }); part('lamp-arm', geo.cylinder(0.006, 0.32)); part('lamp-shade', geo.cylinder(0.08, 0.12));`);
  assert.equal(rel(direct).ok, true, rel(direct).message); near(at(direct, 'lamp-shade').min[1], 0.345, 1e-4, 'attached when the program ended');
  const wrong = await run(`${LAMP} part('lamp-base', geo.cylinder(0.11, 0.025), undefined, { at: [0, 0.0125, 0] }); part('lamp-arm', geo.cylinder(0.006, 0.32));`);
  assert.equal(rel(wrong).ok, false);
  assert.match(rel(wrong).message!, /lamp-base is 0\.22 m wide; the plan says 0\.18 m \u00b1 10%/); assert.match(rel(wrong).message!, /lamp-shade is in the plan but was not built/);
  for (const [body, msg] of [[`${LAMP} plan({ parts: [{ id: 'a', size: [1, 1, 1] }] });`, /plan\(\) may be called once per program/], [`plan({ parts: [{ id: 'a', size: [1, 1] }] });`, /plan "a": size must be \[w, h, d\]/],
    [`plan({ parts: [{ id: 'a', size: [1, 1, 1], attach: { to: 'b', at: 'top' } }, { id: 'b', size: [1, 1, 1], attach: { to: 'a', at: 'top' } }] });`, /form a loop/], [`await blockout();`, /call plan\(\{ parts/]] as [string, RegExp][]) assert.match((await run(body)).load.error ?? '', msg);
});

test('an export of a geo scene carries the solid kernel and runs with no harness; one that never used geo carries neither', async () => {
  const scene = (shape: string, more = '') => source(`part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
    ${more} part('thing', ${shape}, mat.preset('oak'), { at: [0, 0.15, 0] }); arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
    const c = new THREE.PerspectiveCamera(40, 1, 0.01, 100); c.position.set(2, 1.5, 2); c.lookAt(0, 0.2, 0); arm.camera('main', c);`).replace('const { geo, sdf, part,', 'const { part,').replace('out = {};', `out = {}, geo = ${shape.includes('geo.') ? 'arm.sdk.geo' : 'null'}, sdf = geo && arm.sdk.sdf;`);
  const make = async (shape: string, more = '') => { const s = h.session(`export-${++n}`), r = await s.run(scene(shape, more)); assert.deepEqual(r.gates.filter(g => !g.ok).map(g => g.gate), [], r.digest); const e = await exportRevision(s, { formats: ['html'] }), facts = r.facts!.objects.find(o => o.id === 'thing')!; await s.close(); return { dir: e.dir, bytes: e.files[0].bytes, facts }; };
  const old = await make('shapes.box(0.3, 0.3, 0.3)'), solid = await make('geo.subtract(geo.box(0.3, 0.3, 0.3), geo.cylinder(0.05, 0.4))', `plan({ parts: [{ id: 'thing', size: [0.3, 0.3, 0.3] }] });`);
  // The kernel's binary is about 0.6 MB, more as base64; the helpers about 0.14 MB. A scene without geo has neither.
  assert.ok(solid.bytes - old.bytes > 600_000, `${old.bytes} and ${solid.bytes} bytes`); // three and the plain kit alone: surfaces, mirroring water and the picture camera are in it; the rules for described scenes, the search and the painted sky are not.
  assert.ok(old.bytes < 940_000, `an export without geo is ${old.bytes} bytes`);
  const b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    for (const made of [old, solid]) {
      const ctx = await b.newContext({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1, offline: true }), page = await ctx.newPage(), errors: string[] = []; page.on('pageerror', e => errors.push(String(e)));
      await page.goto('file://' + path.join(made.dir, 'scene.html'));
      await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 30000 });
      const got = await page.evaluate(() => { const w = window as unknown as { armatureError?: string; armature: { scene: { getObjectByName(n: string): { geometry: { computeBoundingBox(): void; index: { count: number }; boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } } } } } }; if (w.armatureError) return { error: w.armatureError };
        const g = w.armature.scene.getObjectByName('thing').geometry; g.computeBoundingBox(); const bb = g.boundingBox; return { triangles: g.index.count / 3, size: [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z] }; });
      assert.deepEqual(errors, []); assert.equal((got as { error?: string }).error, undefined);
      // The same part as the harness measured; the cut one has the triangles of a bored, bevelled box.
      const g = got as { triangles: number; size: number[] }; assert.ok(made === old ? g.triangles === 12 : g.triangles > 300, `${g.triangles} triangles`); g.size.forEach((v, i) => near(v, made.facts.size[i], 1e-5, `exported size[${i}]`));
      await ctx.close();
    }
  } finally { await b.close(); }
});

test('the sdk docs list the vocabulary, and say nothing of what is not built', () => {
  for (const name of ['geo.box', 'geo.cylinder', 'geo.lathe', 'geo.extrude', 'geo.sweep', 'geo.loft', 'geo.offsetOutline', 'geo.union', 'geo.subtract', 'geo.intersect', 'geo.round', 'geo.roundExact', 'geo.hull', 'geo.mirror', 'geo.array', 'geo.sdf', 'sdf.sphere', 'sdf.union', 'sdf.displace', 'geo.bend', 'geo.twist', 'geo.taper', 'geo.lattice', 'geo.displace', 'geo.inflate', 'geo.relax', 'geo.finish', 'geo.measure', 'plan(', 'blockout()'])
    assert.ok(Object.values(DOCS).some(t => t.includes(name)), `${name} is not in the docs`);
  assert.ok(DOCS.sdk.includes('geo'), 'the sdk topic points at the vocabulary');
  assert.ok(!Object.values(DOCS).some(t => t.includes('geo.text')), 'geo.text is not available and must not be advertised');
});

test('the primitive calibration scenes, ported to geo by script, pass every gate they passed before', async () => {
  const dir = path.join(import.meta.dirname, 'acceptance/fidelity'), files = readdirSync(path.join(dir, 'ported')).filter(f => f.endsWith('.js')).sort();
  assert.equal(files.length, 20); assert.deepEqual(files, readdirSync(path.join(dir, 'primitive')).filter(f => f.endsWith('.js')).sort());
  // The folder is exactly what the checked-in script writes: nobody edited a scene by hand.
  assert.match(execFileSync(process.execPath, [path.join(import.meta.dirname, '../scripts/port-primitive.ts'), '--check'], { encoding: 'utf8' }), /ported\/ matches: 20 scenes/);
  // The whole set runs in the fidelity acceptance run; here, three scenes that between them use every ported shape.
  for (const f of ['k06-vase-white.js', 'l05-kitchen-counter.js', 'l07-garden.js']) {
    const code = readFileSync(path.join(dir, 'ported', f), 'utf8'), was = readFileSync(path.join(dir, 'primitive', f), 'utf8');
    assert.match(code, /geo\./); assert.ok(!/\bshapes\b/.test(code), `${f} still uses a primitive shape`);
    const run = async (src: string) => { const s = h.session(`port-${++n}`), r = await s.run(src); await s.close(); return r; };
    const a = await run(was), b = await run(code);
    assert.deepEqual(b.gates.filter(g => !g.ok).map(g => g.gate), [], `${f}: ${b.digest}`);
    assert.deepEqual(b.facts!.objects.map(o => o.id).sort(), a.facts!.objects.map(o => o.id).sort());
    for (const o of a.facts!.objects) { const p = b.facts!.objects.find(x => x.id === o.id)!; o.size.forEach((v, i) => near(p.size[i], v, 1e-4, `${f} ${o.id} size[${i}]`)); }
  }
});

test('review, 2026-12-20: a measure and a refinement are bounded, and a box moved after it was made is not taken for its old box', async () => {
  // geo.measure holds its input to the triangle limit, and its UV check stops at a pixel budget whatever the triangles cover.
  const { out, ms } = await inPage(`
    out.big = says(() => geo.measure(new THREE.SphereGeometry(1, 700, 700)));
    const g = new THREE.BufferGeometry(), n = 30000, P = new Float32Array(n * 9), U = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { P.set([0, 0, i, 1, 0, i, 0, 1, i], i * 9); U.set([0, 0, 1, 0, 0, 1], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    const t0 = performance.now(); out.uv = geo.measure(g).uv; out.spent = performance.now() - t0;
    // A displacement of a coarse, large shape asks for a refinement: the result stays within the limit.
    const d = geo.displace(geo.box(4, 4, 4, { radius: 0 }), { amplitude: 0.001, scale: 0.002, seed: 1 });
    out.refined = (d.index ? d.index.count : d.getAttribute('position').count) / 3;
  `);
  assert.match(out.big, /geo\.measure: the shape has 9\d{5} triangles; the limit is 400000/);
  assert.ok(out.uv && out.uv.overlap > 0.9, JSON.stringify(out.uv)); assert.ok(ms < 20000, `${ms} ms`);
  assert.ok(out.refined > 0 && out.refined <= 400000, String(out.refined));
  // The settle test trusts a geo.box to be a box only while it still measures as the box it was made as.
  const s = h.session('moved-box');
  const r = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { geo, part, shapes, mat, look } = arm.sdk; look.preset('studio-soft');
  part('floor', shapes.box(4, 0.1, 4), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const g = geo.box(1, 1, 1); g.computeBoundingBox();
  // Shrunk to a tenth after its box was taken, and left with the old box cached: it now hangs 0.45 m above the floor.
  const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.1, p.getY(i) * 0.1, p.getZ(i) * 0.1); p.needsUpdate = true;
  part('crate', g, mat.preset('oak'), { at: [0, 0.5, 0] });
}`);
  assert.ok(r.gates.find(g => g.gate === 'supported' && !g.ok && /crate/.test(g.message ?? '')), r.digest.slice(0, 600));
});
