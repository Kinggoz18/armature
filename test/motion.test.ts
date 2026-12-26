// Motion and claims: pure-time sampling, easing, loops, clips, baking and the ledger.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-motion-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

let n = 0;
const program = (body: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, look, pose, timeline, animate, clip, bake, mover, claim, onClick, feature, state, duration } = arm.sdk;
  look.preset('studio-soft');
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 60); cam.position.set(2.5, 2, 3.5); cam.lookAt(0, 0.5, 0); arm.camera('hero', cam);
  part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  ${body}
}`;
const run = async (body: string) => { const s = h.session(`motion-${++n}`); const r = await s.run(program(body)); return { r, s }; };
const gate = (r: Awaited<ReturnType<typeof run>>['r'], g: string) => r.gates.find(x => x.gate === g)!;

test('a timeline is a pure function of time: renderAt gives the eased value whatever came before', async () => {
  const { r, s } = await run(`part('box', shapes.box(0.5, 0.5, 0.5), undefined, { at: [0, 0.25, 0] });
  pose('a', { box: { x: 0 } }); pose('b', { box: { x: 2 } }); timeline('slide').between('a', 'b', { dur: 2, ease: 'smooth' }).loop('pingpong');`);
  assert.equal(r.ok, true, r.digest);
  const page = await s.ensurePage(), x = async (t: number) => { await page.call('renderAt', t); return (await page.call('check')).facts.objects.find(o => o.id === 'box')!.centre[0]; };
  const at1 = await x(1), at3 = await x(3), again1 = await x(1);
  assert.equal(at1, 1); assert.equal(at3, 1); assert.equal(again1, at1); // smoothstep(0.5) = 0.5; pingpong mirrors t = 3 to 1
  assert.equal(await x(0.5), +(2 * (0.25 * 0.25 * (3 - 2 * 0.25))).toFixed(4));
  await s.close();
});

test('motion mistakes are loud', async () => {
  const cases: [string, RegExp][] = [
    [`part('box', shapes.box(1, 1, 1)); pose('a', { box: { rotation: 30 } });`, /pose "a": unknown channel "rotation" on box; use x, y, z, rotX, rotY, rotZ, scale/],
    [`part('box', shapes.box(1, 1, 1)); pose('a', { crate: { x: 1 } });`, /pose "a": no object named crate/],
    [`part('box', shapes.box(1, 1, 1)); pose('a', { box: { x: 0 } }); pose('b', { box: { x: 1 } }); timeline('t').between('a', 'b', { dur: 1, ease: 'bounce' });`, /unknown ease "bounce"; use linear, in, out, inOut, smooth, step/],
    [`part('box', shapes.box(1, 1, 1)); pose('a', { box: { x: 0 } }); timeline('t').between('a', 'c', { dur: 1 });`, /no pose named c/],
    [`claim.animates('box', { axis: 'y' });`, /claim\.animates: unknown option "axis"/],
  ];
  for (const [body, msg] of cases) assert.match((await run(body)).r.load.error ?? '', msg);
});

test('the wheels of a train are looked into once, not at every step; a jump is still found, and what nobody sees neither jumps nor counts', async () => {
  // Four cars of eight wheels with ten spokes each, 360 named parts that turn 40 degrees between two pictures: looked at one by one, at every step, that took minutes.
  const train = (o: { hides?: boolean; back?: boolean; slips?: boolean }) => `const m = new THREE.MeshStandardMaterial(), train = new THREE.Group(), wheels = [], puffs = []; train.name = 'train'; arm.scene.add(train);
  const add = (to, name, geo, x, y, z) => { const q = new THREE.Mesh(geo, m); q.name = name; q.position.set(x, y, z); to.add(q); return q; }, box = new THREE.BoxGeometry(5, 1, 1.2), rim = new THREE.TorusGeometry(0.4, 0.05, 6, 20), spoke = new THREE.BoxGeometry(0.04, 0.72, 0.04);
  for (let c = 0; c < 4; c++) { add(train, 'car-' + c, box, 6 * c, 1.4, 0); for (let k = 0; k < 8; k++) { const w = new THREE.Group(); w.name = 'wheel-' + c + '-' + k; w.position.set(6 * c - 2 + 1.3 * (k % 4), 0.45, k < 4 ? 0.9 : -0.9); train.add(w); wheels.push(w); add(w, w.name + '-rim', rim, 0, 0, 0); for (let s = 0; s < 10; s++) add(w, w.name + '-spoke-' + s, spoke, 0, 0, 0).rotation.z = s * Math.PI / 10; } }
  for (let k = 0; k < 6; k++) puffs.push(add(arm.scene, 'puff-' + k, new THREE.SphereGeometry(0.2, 8, 6), 0, 6, -3));
  animate('goes', t => { const x = ((t * 15 + ${o.back ? 30 : 0}) % 60) - 30; train.position.x = x; ${o.hides ? 'train.visible = Math.abs(x) < 29;' : ''} for (const w of wheels) w.rotation.z = -(t * 1200 + (${!!o.slips} && w.name === 'wheel-2-3' && t > 1.01 ? 100 : 0)) * Math.PI / 180;
    puffs.forEach((q, k) => { const age = t - k * 0.5; q.visible = age > 0 && age < 1; if (q.visible) q.position.y = 6 + age; }); }, { duration: 4, loop: 'repeat' });`;
  const motion = async (o: Parameters<typeof train>[0]) => { const t0 = Date.now(), { r, s } = await run(train(o)); assert.ok(r.load.ok, r.load.error); await s.close(); return { ...gate(r, 'motion'), seconds: (Date.now() - t0) / 1000 }; };
  const goes = await motion({ hides: true, back: true }); assert.equal(goes.ok, true, goes.message); assert.ok(goes.seconds < 40, `it took ${goes.seconds.toFixed(0)} s`);
  const seen = await motion({ back: true }); assert.equal(seen.ok, false); assert.match(seen.message ?? '', /train jumps 59\.\d+ m between t = 1\.97 and 2\.00 s/);
  // It drove 0.8 m a picture for a second, and stands: a jump of just that size is still one.
  const bus = await run(`const bus = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 2), new THREE.MeshStandardMaterial()); bus.name = 'bus'; bus.position.y = 1; arm.scene.add(bus); animate('drives', t => { bus.position.x = -12 + 24 * Math.min(t, 1) + (t > 2.01 ? 0.8 : 0); }, { duration: 3, loop: 'once' });`);
  assert.match(gate(bus.r, 'motion').message ?? '', /bus jumps 0\.8\d+ m between t = 2\.00 and 2\.03 s/); await bus.s.close();
  const slips = await motion({ hides: true, back: true, slips: true }); assert.equal(slips.ok, false); assert.match(slips.message ?? '', /wheel-2-3 snaps \d+ deg between t = 1\.00 and 1\.03 s/);
});

test('an AnimationClip is evaluated through its interpolants, so out-of-order sampling matches', async () => {
  const { r } = await run(`const d = part('drone', shapes.box(0.4, 0.1, 0.4), undefined, { at: [0, 1, 0] });
  clip(d, new THREE.AnimationClip('hover', 2, [new THREE.VectorKeyframeTrack('.position', [0, 1, 2], [0, 1, 0, 1, 1.5, 0, 0, 1, 0])]), { loop: 'once' });
  claim.animates('drone', { channel: 'position.x', minRange: 0.9 });`);
  assert.equal(gate(r, 'motion').ok, true, r.digest);
  assert.equal(gate(r, 'claims').ok, true, r.digest);
});

test('baked physics replays to the same snapshot in another run', async () => {
  const body = `const c = [0, 1].map(i => part('crate-' + i, shapes.box(0.3, 0.3, 0.3), undefined, { at: [i * 0.2, 1 + i * 0.5, 0] }));
  await bake.physics({ bodies: c, duration: 1.5 });`;
  const a = (await run(body)).r, b = (await run(body)).r;
  const hash = (r: typeof a) => (gate(r, 'motion').details as { motions: { hash?: string }[] }).motions[0].hash;
  assert.equal(gate(a, 'motion').ok, true, a.digest);
  assert.ok(hash(a)); assert.equal(hash(a), hash(b));
});

test('a mover blocked by an obstacle is an error that says where', async () => {
  const { r } = await run(`const bot = part('robot', shapes.box(0.4, 0.8, 0.4), undefined, { at: [-2, 0.4, 0] });
  part('wall', shapes.box(0.3, 1.5, 3), undefined, { at: [0, 0.75, 0], fixed: true });
  await mover(bot, { path: [[-2, 0], [2, 0]] });`);
  assert.match(r.load.error ?? '', /mover robot: blocked near \(-0\.[0-9]+, 0\.00\) on the way to point 1/);
});

test('claims appear in the digest, failures first, and fail the gate', async () => {
  const { r } = await run(`const s = state.define({ on: false });
  const lamp = part('lamp', shapes.sphere(0.2), mat.pbr({ color: 0x555555 }), { at: [0, 0.2, 0] });
  onClick(lamp, () => { s.on = true; });
  claim.present('lamp'); claim.responds({ click: 'lamp' }, { state: 'on', becomes: true });`);
  assert.equal(gate(r, 'claims').ok, false);
  assert.match(r.digest, /CLAIMS 1 pass · 1 fail\n FAIL responds\(click lamp -> on becomes true\): on became true, but no pixel of lamp changed on screen \(stale view[^\n]*\n PASS present\(lamp\)/);
});

test('baked bodies follow Earth physics: a 5 m fall lands on time, a pulled box slides upright', async () => {
  const { s } = await run(`const ball = part('ball', shapes.sphere(0.1), mat.preset('rubber'), { at: [0, 5.1, 0] });
  const box = part('crate', shapes.box(0.3, 0.3, 0.3), mat.preset('pine'), { at: [-1, 0.15, 1] });
  await bake.physics({ bodies: [ball, { object: box, mode: 'pulled', target: t => ({ position: [-1 + t, 0.15, 1] }) }], duration: 2 });
  globalThis.__t = { ball, box };`);
  const p = await s.ensurePage();
  const rows = await p.page.evaluate(() => [0.9, 1.5, 0.25, 0.5, 1, 1.25, 1.75, 2].map(t => {
    (window as unknown as { __armature: { renderAt(t: number): void } }).__armature.renderAt(t);
    const o = (globalThis as unknown as { __t: Record<string, { matrixWorld: { elements: number[] } }> }).__t, b = o.box.matrixWorld.elements;
    return { t, ball: o.ball.matrixWorld.elements[13], x: b[12], y: b[13], tilt: Math.acos(Math.min(1, Math.abs(b[5]) / Math.hypot(b[4], b[5], b[6]))) * 180 / Math.PI };
  }));
  // Free fall from 5.0 m reaches the floor at 1.01 s; with the settle test's damping the ball was
  // still 1.36 m up at 1 s. A pulled box used to roll over along the floor.
  assert.ok(Math.abs(rows[0].ball - (5.1 - 0.5 * 9.81 * 0.81)) < 0.1, `ball at 0.9 s: ${rows[0].ball}`);
  assert.ok(Math.abs(rows[1].ball - 0.1) < 0.01, `ball at rest: ${rows[1].ball}`);
  for (const r of rows.slice(1)) assert.ok(r.tilt < 10 && r.y < 0.2, `pulled box at ${r.t} s: y ${r.y.toFixed(3)}, tilt ${r.tilt.toFixed(1)} deg`);
  assert.ok(Math.abs(rows[7].x - 1) < 0.15, `pulled box ends near its target: x ${rows[7].x}`);
});
