// Page runtime: programs, passes and the safety net around them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { useBrowser } from './helpers.ts';
import { isSoftwareRenderer } from '../src/host/browser.ts';

const env = useBrowser();

const CUBE = `import * as THREE from 'three';
export default function (arm) {
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8899aa }));
  cube.name = 'cube'; arm.scene.add(cube);
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(2, 1.5, 3); cam.lookAt(0, 0, 0);
  arm.camera('hero', cam);
}`;

test('renders on the GPU, not a software fallback', async () => {
  const run = await env.open();
  const info = await run.call('info');
  assert.equal(isSoftwareRenderer(info.renderer), false, info.renderer);
  assert.ok(info.floatRenderTarget);
  await run.close();
});

test('loads a program and registers its objects and cameras', async () => {
  const run = await env.open();
  const r = await run.call('load', env.program('cube', CUBE), 1);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.objects, 1);
  assert.deepEqual(r.cameras, ['hero']);
  assert.deepEqual(await run.call('objects'), [{ id: 'cube', type: 'Mesh', instances: 1 }]);
  assert.deepEqual(run.errors(), []);
  await run.close();
});

test('reports a program error instead of throwing', async () => {
  const run = await env.open();
  const r = await run.call('load', env.program('throws', `export default function () { throw new Error('boom at line 1'); }`), 1);
  assert.equal(r.ok, false);
  assert.match(r.error!, /boom at line 1/);
  const r2 = await run.call('load', env.program('nodefault', `export const x = 1;`), 1);
  assert.match(r2.error!, /must export a default function/);
  await run.close();
});

test('adds a framing camera when the program registers none', async () => {
  const run = await env.open();
  const r = await run.call('load', env.program('nocam', CUBE.replace("arm.camera('hero', cam);", '')), 1);
  assert.equal(r.autoCamera, true);
  const cov = await run.call('coverage', undefined, 256);
  assert.ok((cov.counts.cube ?? 0) > 1000, JSON.stringify(cov));
  await run.close();
});

test('renders the same pixels in two fresh contexts', async () => {
  const hashes = [];
  for (let i = 0; i < 2; i++) {
    const run = await env.open();
    await run.call('load', env.program('cube', CUBE), 1);
    hashes.push((await run.call('beauty', 'hero', 512)).hash);
    await run.close();
  }
  assert.equal(hashes[0], hashes[1]);
});

test('ID coverage of a unit cube matches its projected area within 1%', async () => {
  const poses = [[0, 0, 0], [0, 45, 0], [35.264, 45, 0], [17, 63, 29]];
  for (const rot of poses) {
    const src = `import * as THREE from 'three';
export default function (arm) {
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  cube.name = 'cube'; cube.rotation.set(${rot.map(d => (d * Math.PI) / 180).join(',')}); arm.scene.add(cube);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(0, 0, 3); arm.camera('c', cam);
}`;
    const run = await env.open();
    await run.call('load', env.program(`pose-${rot.join('-')}`, src), 1);
    const cov = await run.call('coverage', 'c', 512);
    await run.close();
    // Analytic: convex hull of the eight projected corners.
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(0, 0, 3); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot.map(d => (d * Math.PI) / 180) as [number, number, number]));
    const pts: [number, number][] = [];
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(m).project(cam); pts.push([(v.x + 1) * 256, (v.y + 1) * 256]);
    }
    const area = hullArea(pts);
    assert.equal(cov.stray, 0);
    assert.ok(Math.abs(cov.counts.cube - area) / area < 0.01, `pose ${rot}: ${cov.counts.cube} px against ${area.toFixed(1)}`);
  }
});

test('an instanced mesh gets one id per instance', async () => {
  const src = `import * as THREE from 'three';
export default function (arm) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 24, 12), new THREE.MeshBasicMaterial(), 3);
  m.name = 'rocks';
  for (let i = 0; i < 3; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 1) * 0.9, 0, 0));
  arm.scene.add(m);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(0, 0, 4); arm.camera('c', cam);
}`;
  const run = await env.open();
  const r = await run.call('load', env.program('instanced', src), 1);
  assert.equal(r.ok, true, r.error);
  const cov = await run.call('coverage', 'c', 256);
  for (const k of ['rocks#0', 'rocks#1', 'rocks#2']) assert.ok((cov.counts[k] ?? 0) > 200, JSON.stringify(cov.counts));
  assert.equal(cov.stray, 0);
  await run.close();
});

test('a skinned mesh is drawn posed in the ID pass', async () => {
  const src = (dx: number) => `import * as THREE from 'three';
export default function (arm) {
  const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
  const bone = new THREE.Bone();
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.name = 'puppet'; mesh.add(bone); mesh.bind(new THREE.Skeleton([bone]));
  bone.position.x = ${dx};
  arm.scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 10); cam.position.set(0, 0, 5); arm.camera('c', cam);
}`;
  const centroidX = async (dx: number) => {
    const run = await env.open();
    await run.call('load', env.program(`skin-${dx}`, src(dx)), 1);
    const cov = await run.call('coverage', 'c', 200);
    await run.close();
    assert.ok((cov.counts.puppet ?? 0) > 300, JSON.stringify(cov.counts));
    return cov.centroids.puppet[0];
  };
  // 4 m across 200 px is 50 px per metre: moving the bone 1.5 m must move the drawn mesh 75 px.
  const shift = (await centroidX(1.5)) - (await centroidX(0));
  assert.ok(Math.abs(shift - 75) <= 2, `drawn mesh moved ${shift.toFixed(1)} px, expected 75`);
});

test('blocks network requests outside the local origin', async () => {
  const run = await env.open();
  await run.call('load', env.program('net', `export default async function () { try { await fetch('https://example.com/x.png'); } catch {} }`), 1);
  assert.ok(run.blocked.some(u => u.startsWith('https://example.com/')), JSON.stringify(run.blocked));
  await run.close();
});

test('captures WebGL errors that Chrome logs only as warnings', async () => {
  const run = await env.open();
  await run.call('load', env.program('badread', `import * as THREE from 'three';
export default function (arm) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  arm.renderer.setRenderTarget(rt); arm.renderer.render(arm.scene, new THREE.PerspectiveCamera()); arm.renderer.setRenderTarget(null);
  arm.renderer.readRenderTargetPixels(rt, 0, 0, 4, 4, new Float32Array(64));
}`), 1);
  assert.ok(run.webglProblems().length > 0, JSON.stringify(run.console));
  await run.close();
});

function hullArea(pts: [number, number][]): number {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const p of pts) { while (lo.length >= 2 && cross(lo.at(-2)!, lo.at(-1)!, p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.slice().reverse()) { while (hi.length >= 2 && cross(hi.at(-2)!, hi.at(-1)!, p) <= 0) hi.pop(); hi.push(p); }
  const h = lo.slice(0, -1).concat(hi.slice(0, -1));
  let a = 0; for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
