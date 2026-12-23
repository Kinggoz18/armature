// Pre-production: facts from research checked on the live scene, and the brief's target
// profile setting the budget. The facts are about a fictional tower.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Harness } from '../src/host/harness.ts';
import { research } from '../src/host/research.ts';
import { emptyBrief, setFields } from '../src/shared/brief.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-pre-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

const tower = (height: number, lamps: number, lantern = 0.6) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, shapes, mat, assembly, attach, shot, light, solve } = arm.sdk;
  part('floor', shapes.box(8, 0.1, 8), mat.preset('concrete'), { at: [0, -0.05, 0], fixed: true });
  const body = part('tower-body', shapes.cylinder(0.4, ${height} - 0.4), mat.preset('plaster'), { at: [0, (${height} - 0.4) / 2, 0] });
  const lantern = part('tower-lantern', shapes.cylinder(${lantern} / 2, 0.4), mat.preset('glass'));
  attach(lantern, 'bottom').to(body, 'top');
  const lamps = [];
  for (let i = 0; i < ${lamps}; i++) { const l = part('tower-lamp-' + (i + 1), shapes.sphere(0.04), mat.pbr({ color: '#fff4d0', emissive: '#ffcc66' })); attach(l, 'bottom').to(body, 'top'); l.position.x += (i - (${lamps} - 1) / 2) * 0.1; lamps.push(l); }
  assembly('tower', [body, lantern, ...lamps]);
  shot('hero', { subject: 'tower' }); light.rig('key-fill');
  await solve();
}`;

test('facts two sites agree on are checked on the scene; single-source ones are notes', async () => {
  const s = h.session('facts');
  s.saveBrief(setFields(emptyBrief('a small lighthouse'), { subjects: [{ id: 'light', kind: 'building', object: 'tower' }] }));
  mkdirSync(s.referencesDir(), { recursive: true });
  writeFileSync(path.join(s.referencesDir(), 'one.txt'), 'The light is 3 m tall and holds three lamps. Its lantern has a diameter of 0.6 m.');
  // Two independent sources: a page the harness fetches itself and a file of the user's.
  const site = http.createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<table><tr><th>Height</th><td>300 cm</td></tr><tr><th>Lamps</th><td>3</td></tr></table>'); });
  await new Promise<void>(r => site.listen(0, '127.0.0.1', r));
  s.savePack(await research({
    plan: [{ subject: 'light', slots: [{ slot: 'light.overall.height', unit: 'm', range: [1, 50] }, { slot: 'light.lamp.count' }, { slot: 'light.lantern.diameter', unit: 'm', range: [0.1, 5] }] }],
    sources: [{ file: 'one.txt' }, { url: `http://127.0.0.1:${(site.address() as { port: number }).port}/two` }],
  }, s.referencesDir(), { allowPrivate: true }));
  await new Promise<void>(r => site.close(() => r()));
  const good = await s.run(tower(3, 3));
  assert.ok(good.gates.find(g => g.gate === 'facts')!.ok, good.digest);
  assert.match(good.digest, /facts: 3 compared with the scene from the reference pack \(2 blocking\)/);
  const tall = await s.run(tower(3.5, 2, 0.9));
  const g = tall.gates.find(x => x.gate === 'facts')!;
  assert.equal(g.ok, false);
  assert.match(g.message!, /light\.overall\.height: tower measures 3\.500 m, the facts say 3\.000 m \(two-sources, within 5%\)\. Shrink it 0\.500 m in height \(Y\)/);
  assert.match(g.message!, /light\.lamp\.count: the scene has 2 lamp parts \(named tower-lamp, tower-lamp-1, tower-lamp-2 \.\.\. or instances of tower-lamp\), the facts say 3\. Add 1\./);
  // The lantern's diameter had one source: a note, not a failure.
  assert.match(tall.digest, /facts \(single-source, not blocking\): light\.lantern\.diameter: tower-lantern measures 0\.900 m/);
  await s.close();
});

test("the brief's profile sets the budget a run is checked against", async () => {
  const many = `import * as THREE from 'three';
export default function (arm) {
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(6, 6, 6); cam.lookAt(0, 0, 0); arm.camera('main', cam);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 12), new THREE.MeshStandardMaterial()); floor.name = 'floor'; floor.position.y = -0.05; arm.scene.add(floor);
  for (let i = 0; i < 150; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial()); m.name = 'b' + i; m.position.set((i % 15) * 0.6 - 4.2, 0.1, Math.floor(i / 15) * 0.6 - 2.7); arm.scene.add(m); }
}`;
  const phone = h.session('phone');
  phone.saveBrief(setFields(emptyBrief(), { profile: 'mobile-web' }));
  const r = await phone.run(many);
  assert.match(r.gates.find(g => g.gate === 'budget')!.message ?? '', /draw calls/);
  await phone.close();
  const desk = h.session('desk');
  desk.saveBrief(setFields(emptyBrief(), { profile: 'desktop-web' }));
  assert.ok((await desk.run(many)).gates.find(g => g.gate === 'budget')!.ok);
  await desk.close();
});

// ---------- the facts gate on correct scenes ----------
import { factsGate, copiesOf } from '../src/host/factcheck.ts';
import { plan, type Pack, type Fact } from '../src/host/research.ts';
import type { Facts } from '../src/page/sense.ts';

/** Measured facts for boxes given as [id, assembly, long, short, height]; no scene is needed to test the comparison. */
const measured = (rows: [string, string, number, number, number][]): Facts => {
  const spans: Record<string, [number, number, number]> = {};
  for (const [id, assembly, long, short, height] of rows) { spans[id] = [long, short, height]; if (!spans[assembly]) spans[assembly] = [long, short, height]; }
  return { objects: rows.map(([id, assembly, long, short, height]) => ({ id, assembly, min: [0, 0, 0], max: [long, height, short] })) as unknown as Facts['objects'], contacts: [], penetrations: [], views: [], stage: { ground: true }, spans };
};
const packOf = (slots: Record<string, unknown>[], facts: [string, number, Fact['agreement']?][]): Pack => {
  const p = plan([{ subject: 'rover', slots }]);
  return { plan: p, pages: [], records: [], rejected: [], facts: facts.map(([slot, value, agreement]) => ({ slot, value, unit: p.find(s => s.slot === slot)!.unit, agreement: agreement ?? 'two-sources', sources: [], values: [value] })), gaps: [], retrieved: '', extractor: 'deterministic', notes: [] };
};
const gate = (f: Facts, p: Pack) => factsGate(f, p, null);

test('correct scenes pass the facts gate, and its advice can be followed', () => {
  // 1. Any spelling of a unit the plan accepts is compared in metres (it printed NaN).
  for (const unit of ['m', 'meters', 'Metres', 'feet', 'ft', 'cm']) {
    const want = unit.toLowerCase().startsWith('f') ? 42 / 0.3048 : unit === 'cm' ? 4200 : 42;
    const r = gate(measured([['rover', 'rover', 10, 5, 42]]), packOf([{ slot: 'rover.overall.height', unit }], [['rover.overall.height', want]]));
    assert.equal(r.gate.ok, true, `${unit}: ${r.gate.message}`);
  }
  assert.doesNotMatch(gate(measured([['rover', 'rover', 10, 5, 30]]), packOf([{ slot: 'rover.overall.height', unit: 'meters' }], [['rover.overall.height', 42]])).gate.message!, /NaN/);
  // 2. Width and depth may each be either side in plan: a 60 by 30 hall satisfies width 60 and depth 30, or the reverse.
  const hall = measured([['rover', 'rover', 60, 30, 8]]);
  for (const [w, d] of [[60, 30], [30, 60]]) assert.equal(gate(hall, packOf([{ slot: 'rover.overall.width', unit: 'm' }, { slot: 'rover.overall.depth', unit: 'm' }], [['rover.overall.width', w], ['rover.overall.depth', d]])).gate.ok, true);
  assert.match(gate(hall, packOf([{ slot: 'rover.overall.width', unit: 'm' }], [['rover.overall.width', 45]])).gate.message!, /rover measures (30|60)\.000 m, the facts say 45\.000 m .* across \(its sides in plan are 60\.000 m and 30\.000 m\)/);
  // 3. Six wheels named rover-wheel-1 to -6 satisfy both the count and the wheel's diameter; so do instances.
  const wheels = (n: number, d = 0.6, name = (i: number) => `rover-wheel-${i + 1}`) => measured([['rover-body', 'rover', 3, 2, 1], ...Array.from({ length: n }, (_, i): [string, string, number, number, number] => [name(i), 'rover', d, 0.2, d])]);
  const wheelPack = packOf([{ slot: 'rover.wheel.count' }, { slot: 'rover.wheel.diameter', unit: 'm' }], [['rover.wheel.count', 6], ['rover.wheel.diameter', 0.6]]);
  assert.equal(gate(wheels(6), wheelPack).gate.ok, true, gate(wheels(6), wheelPack).gate.message);
  assert.equal(gate(wheels(6, 0.6, i => `rover-wheel#${i}`), wheelPack).gate.ok, true);
  assert.equal(gate(measured([['rover-wheel', 'rover', 0.6, 0.2, 0.6], ...[2, 3, 4, 5, 6].map((i): [string, string, number, number, number] => [`rover-wheel-${i}`, 'rover', 0.6, 0.2, 0.6])]), wheelPack).gate.ok, true);
  // A group named rover-wheel that holds the six numbered wheels is the set, not a seventh wheel.
  assert.deepEqual(copiesOf(measured([1, 2, 3].map((i): [string, string, number, number, number] => [`rover-wheel-${i}`, 'rover-wheel', 0.6, 0.2, 0.6])), 'rover-wheel'), ['rover-wheel-1', 'rover-wheel-2', 'rover-wheel-3']);
  // One wheel of the wrong size is named in the message.
  const odd = wheels(6); odd.spans!['rover-wheel-4'] = [0.9, 0.2, 0.9];
  assert.match(gate(odd, wheelPack).gate.message!, /rover\.wheel\.diameter: rover-wheel-4 measures 0\.900 m, the facts say 0\.600 m .* Shrink it 0\.300 m across/);
  // 4. A name that only begins the same is not a copy: a wheelbase and wheel hubs are not wheels.
  const more = wheels(4); more.objects.push(...measured([['rover-wheelbase', 'rover', 2, 0.1, 0.1], ['rover-wheel-hub-1', 'rover', 0.2, 0.1, 0.2], ['rover-wheel-hub-2', 'rover', 0.2, 0.1, 0.2]]).objects);
  assert.equal(gate(more, packOf([{ slot: 'rover.wheel.count' }], [['rover.wheel.count', 4]])).gate.ok, true);
  assert.match(gate(wheels(5), packOf([{ slot: 'rover.wheel.count' }], [['rover.wheel.count', 6]])).gate.message!, /the scene has 5 wheel parts .* the facts say 6\. Add 1\./);
  assert.match(gate(measured([['rover-body', 'rover', 3, 2, 1]]), wheelPack).gate.message!, /rover\.wheel\.diameter: nothing is named rover-wheel\. Name the part rover-wheel, or its copies rover-wheel-1, rover-wheel-2 and so on\./);
  // Kinds the gate does not compare are notes, and never called checks.
  const mass = gate(measured([['rover', 'rover', 3, 2, 1]]), packOf([{ slot: 'rover.overall.mass', unit: 'kg' }, { slot: 'rover.overall.span', unit: 'm' }], [['rover.overall.mass', 900], ['rover.overall.span', 3]]));
  assert.equal(mass.gate.ok, true); assert.match(mass.notes.join('\n'), /rover\.overall\.mass is not checked on the scene/); assert.match(mass.notes.join('\n'), /1 compared with the scene from the reference pack \(1 blocking\)/);
});

test('a subject turned on the ground still measures its own length', async () => {
  const car = (yaw: number) => `import * as THREE from 'three';
export default function (arm) {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.1, 20), new THREE.MeshStandardMaterial()); floor.name = 'floor'; floor.position.y = -0.05; arm.scene.add(floor);
  const g = new THREE.Group(); g.name = 'car';
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 4.5), new THREE.MeshStandardMaterial({ color: 0x3355aa })); body.name = 'car-body'; body.position.y = 0.8; g.add(body);
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 24), new THREE.MeshStandardMaterial({ color: 0x111111 })); w.name = 'car-wheel-' + (i + 1); w.rotation.z = Math.PI / 2; w.position.set(i % 2 ? 0.85 : -0.85, 0.3, i < 2 ? 1.5 : -1.5); g.add(w); }
  g.rotation.y = ${yaw} * Math.PI / 180; arm.scene.add(g); arm.assembly(g, 'one car');
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const c = new THREE.PerspectiveCamera(40, 1, 0.1, 100); c.position.set(7, 4, 8); c.lookAt(0, 0.8, 0); arm.camera('hero', c);
}`;
  const s = h.session('yaw');
  const p = plan([{ subject: 'car', slots: [{ slot: 'car.overall.length', unit: 'm' }, { slot: 'car.overall.width', unit: 'm' }, { slot: 'car.wheel.count' }, { slot: 'car.wheel.diameter', unit: 'm' }] }]);
  s.savePack({ plan: p, pages: [], records: [], rejected: [], facts: [['car.overall.length', 4.5], ['car.overall.width', 1.9], ['car.wheel.count', 4], ['car.wheel.diameter', 0.6]].map(([slot, value]) => ({ slot: String(slot), value: Number(value), unit: p.find(x => x.slot === slot)!.unit, agreement: 'two-sources' as const, sources: [], values: [Number(value)] })), gaps: [], retrieved: '', extractor: 'deterministic', notes: [] });
  for (const yaw of [0, 15, 30, 45, 90]) {
    const r = await s.run(car(yaw)), g = r.gates.find(x => x.gate === 'facts')!;
    assert.equal(g.ok, true, `turned ${yaw} degrees: ${g.message}`);
    assert.ok(Math.abs(r.facts!.spans!.car[0] - 4.5) < 0.02 && Math.abs(r.facts!.spans!.car[1] - 1.9) < 0.02, JSON.stringify(r.facts!.spans!.car));
  }
  await s.close();
});
