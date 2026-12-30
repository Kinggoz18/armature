// What makes a picture read as a place: surfaces sized in metres, a sky, shadows, and the advice that asks for them.
// A real run passed nine of fourteen checks with a scene of flat colours, no shadows and a black sky, and
// nothing in the harness said so.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { Harness } from '../src/host/harness.ts';
import { exportRevision } from '../src/host/export.ts';
import { validateGlb } from '../src/host/validate.ts';
import { lookAdvice } from '../src/shared/quality.ts';
import { DOCS } from '../src/shared/docs.ts';
import { emptyBrief, setFields } from '../src/shared/brief.ts';
import { fileURLToPath } from 'node:url';
import { UP_FRONT } from '../src/host/driver.ts';
import { compare, colourName, comparisonLines } from '../src/host/reference.ts';
import { createHost, createTools, callTool } from '../src/host/tools.ts';

let h: Harness, work: string;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-look-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

const scene = (materials: string, light: string, extra = '') => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, light, shot, solve, assembly } = arm.sdk;
  ${materials}
  part('ground', geo.box(12, 0.2, 12, { radius: 0 }), ground, { at: [0, -0.1, 0], fixed: true });
  const walls = part('hut-walls', geo.box(4, 2, 3), wall, { at: [0, 1, 0], fixed: true });
  const roof = part('hut-roof', geo.cylinder(2.6, 0.5, { segments: 24 }), top, { at: [0, 2.25, 0], fixed: true });
  const hut = assembly('hut', [walls, roof]);
  shot('hero', { subject: hut, framing: 'three-quarter', fill: 0.5 });
  ${light}
  await solve();
  ${extra}
}`;
const FLAT = "const ground = mat.pbr({ color: 0x6c9647 }), wall = mat.pbr({ color: 0xe6d6b4 }), top = mat.pbr({ color: 0xb5583a });";
const MADE = "const ground = mat.surface('grass'), wall = mat.surface('plaster', { color: 0xe6d6b4 }), top = mat.surface('roof-tiles', { color: 0xb5583a });";
const value = (ms: { id: string; value: unknown }[], id: string) => ms.find(m => m.id === id)?.value;
const failing = (r: { gates: { gate: string; ok: boolean; message?: string }[] }) => r.gates.filter(g => !g.ok).map(g => `${g.gate}: ${g.message}`);

test('a scene of flat colours with no shadow and nothing behind it passes its checks, and is told what it lacks', async () => {
  const s = h.session('flat'), r = await s.run(scene(FLAT, "light.rig('key-fill-rim', { mood: 'warm' });"));
  assert.deepEqual(failing(r), []);
  const ms = s.measures(r.revision);
  assert.deepEqual([value(ms, 'look.shadows'), value(ms, 'look.background'), value(ms, 'look.flat-share')], [0, 0, 1]);
  const advice = lookAdvice(ms);
  assert.equal(advice.length, 3);
  assert.match(advice[0], /^Nothing casts a shadow.*look\.outdoor\(\{ time: 'day' \}\).*light\.rig\(kind, \{ shadows: true \}\)/);
  assert.match(advice[1], /^There is nothing behind the scene/); assert.match(advice[2], /^100% of the surface is one flat colour each.*mat\.surface\('roof-tiles', \{ color: 0xb5583a \}\)/);
  // The digest carries it, after the gates and before the notes, marked as not blocking.
  const at = r.digest.indexOf('LOOK (every check passes; these would most improve the picture)'); assert.ok(at > 0, r.digest.slice(0, 400));
  assert.match(r.digest.slice(at), /\n Nothing casts a shadow/);
  // While a check fails the digest keeps to that: the advice waits.
  const broken = await h.session('flat-broken').run(scene(FLAT, "light.rig('key-fill-rim');", "part('floater', geo.box(0.5, 0.5, 0.5), wall, { at: [3, 2, 3], fixed: true });"));
  assert.ok(failing(broken).length > 0); assert.doesNotMatch(broken.digest, /\nLOOK /);
  // None of it can fail a scene, and a revision that did not run has no advice.
  assert.ok(ms.filter(m => m.id.startsWith('look.')).every(m => m.gating === false && m.ok === undefined));
  assert.deepEqual(lookAdvice([]), []);
});

test('surfaces, a sky and a sun: the same scene has shadows, something behind it and no flat surfaces, and still passes', async () => {
  const s = h.session('made');
  const r = await s.run(scene(MADE, "look.outdoor({ time: 'day', sun: { azimuth: -45, elevation: 40 } });", `
  const uv = walls.geometry.getAttribute('uv'); let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let i = 0; i < uv.count; i++) { lo = [Math.min(lo[0], uv.getX(i)), Math.min(lo[1], uv.getY(i))]; hi = [Math.max(hi[0], uv.getX(i)), Math.max(hi[1], uv.getY(i))]; }
  const sun = arm.scene.getObjectByName('look-sun');
  arm.notes.push('SEEN ' + JSON.stringify({ span: [hi[0] - lo[0], hi[1] - lo[1]].map(v => +v.toFixed(2)), repeat: +wall.map.repeat.x.toFixed(3), sameImage: wall.map.image === mat.surface('plaster', { color: 0xe6d6b4 }).map.image, bump: !!wall.bumpMap,
    shadowMap: arm.renderer.shadowMap.enabled, sunCasts: sun.castShadow, groundReceives: arm.scene.getObjectByName('ground').receiveShadow, wallsCast: walls.castShadow, sky: !!arm.scene.background.isTexture, env: !!arm.scene.environment && arm.scene.environment !== arm.scene.background, fog: !!arm.scene.fog,
    kinds: mat.surfaces().length, times: look.times() }));`));
  assert.deepEqual(failing(r), []);
  const seen = JSON.parse(r.notes.find(n => n.startsWith('SEEN '))!.slice(5));
  // A 4 by 2 by 3 m box: its UVs span the box in metres, and the plaster's pattern repeats every 2.5 m on any part.
  assert.ok(Math.abs(seen.span[0] - 4) < 0.03 && Math.abs(seen.span[1] - 3) < 0.03, JSON.stringify(seen.span)); assert.equal(seen.repeat, 0.4); assert.equal(seen.sameImage, true); assert.equal(seen.bump, true);
  assert.deepEqual([seen.shadowMap, seen.sunCasts, seen.groundReceives, seen.wallsCast, seen.sky, seen.env, seen.fog], [true, true, true, true, true, true, true]);
  assert.equal(seen.kinds, 24); assert.deepEqual(seen.times, ['day', 'morning', 'golden', 'overcast', 'dusk', 'night', 'space']);
  const ms = s.measures(r.revision);
  assert.deepEqual([value(ms, 'look.shadows'), value(ms, 'look.background'), value(ms, 'look.flat-share')], [1, 2, 0]);
  // Its ground is a small square seen from near by, so the one thing left to say is that the world has an edge.
  assert.deepEqual(lookAdvice(ms).map(a => a.slice(0, 26)), ['The ground stops in view a']);
  // Exposure was solved without being asked for, and the same program gives the same result twice.
  assert.match(r.digest, /SOLVE exposure/);
  const again = await h.session('made-again').run(s.program(r.revision));
  assert.equal(again.digest.replace(/^REV.*\n/, ''), r.digest.replace(/^REV.*\n/, ''));

  // The shadow is in the picture: the same scene without it differs, and only where the shadow falls is darker.
  const lit = await s.sheetOf(r.revision, 'overview', 256);
  const s2 = h.session('unshadowed'), r2 = await s2.run(scene(MADE, "look.outdoor({ time: 'day', sun: { azimuth: -45, elevation: 40 }, shadows: false });"));
  assert.equal(value(s2.measures(r2.revision), 'look.shadows'), 0); assert.notEqual((await s2.sheetOf(r2.revision, 'overview', 256)).png, lit.png);

  // It leaves the harness whole: the page opens offline with its sky and shadows, and the model file is valid.
  const made = await exportRevision(s, { formats: ['html', 'glb'] });
  const b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const page = await (await b.newContext({ viewport: { width: 256, height: 256 }, offline: true })).newPage(); const errors: string[] = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto('file://' + path.join(made.dir, 'scene.html'));
    await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 30000 });
    const got = await page.evaluate(() => { const w = window as unknown as { armatureError?: string; armature: { scene: { background: { isTexture?: boolean }; getObjectByName(n: string): { castShadow: boolean; shadow: { camera: { right: number } } } }; renderer: { shadowMap: { enabled: boolean } } } }; if (w.armatureError) return { error: w.armatureError }; const sun = w.armature.scene.getObjectByName('look-sun'); return { sky: !!w.armature.scene.background.isTexture, shadows: w.armature.renderer.shadowMap.enabled && sun.castShadow, half: sun.shadow.camera.right }; });
    assert.deepEqual(errors, []); assert.equal((got as { error?: string }).error, undefined);
    const g = got as { sky: boolean; shadows: boolean; half: number }; assert.equal(g.sky, true); assert.equal(g.shadows, true); assert.ok(g.half > 6 && g.half < 12, String(g.half));
  } finally { await b.close(); }
  const report = await validateGlb(readFileSync(path.join(made.dir, 'scene.glb')));
  assert.equal(report.errors, 0, JSON.stringify(report).slice(0, 400));
});

test('a light rig can cast shadows, and wrong arguments say what is allowed', async () => {
  const s = h.session('rig');
  const r = await s.run(scene(MADE, "look.preset('studio-soft'); light.rig('key-fill-rim', { shadows: true });", "arm.notes.push('KEY ' + arm.scene.getObjectByName('rig-key').castShadow + ' ' + arm.scene.getObjectByName('hut-roof').castShadow);"));
  assert.deepEqual(failing(r), []); assert.ok(r.notes.includes('KEY true true'), r.notes.join(' | '));
  const ms = s.measures(r.revision); assert.deepEqual([value(ms, 'look.shadows'), value(ms, 'look.background')], [1, 1]); assert.deepEqual(lookAdvice(ms), []);
  const fails = async (code: string) => { const x = await h.session().run(`export default function (arm) { const { mat, look, light } = arm.sdk; ${code} }`); return x.gates.find(g => g.gate === 'runs')!.message ?? ''; };
  assert.match(await fails("mat.surface('xylophone');"), /mat\.surface: unknown kind "xylophone"; use one of roof-tiles, shingles, brick, blocks, planks, paving/);
  // What is plainly meant is done, and the report says what was put right.
  const says = async (code: string) => { const x = await h.session().run(`export default function (arm) { const { part, geo, mat, look, light } = arm.sdk; part('a', geo.box(1, 1, 1), mat.pbr()); ${code} }`); assert.ok(x.facts, x.digest); return x.notes.filter(n => n.startsWith('put right: ')).join('\n'); };
  assert.match(await says("mat.surface('velvet');"), /there is no kind "velvet"; "cloth" is used/);
  assert.match(await says("mat.surface('brick', { colour: 1 });"), /mat\.surface: it has no option "colour", left out; it has color, scale, roughness, relief, seed/);
  assert.match(await says("mat.surface('brick', { scale: 0 });"), /mat\.surface: scale 0 is outside 0\.05 to 50; 0\.05 is used/);
  assert.match(await says("look.outdoor({ time: 'noon' });"), /there is no time "noon"; "day" is used/);
  assert.match(await says("look.outdoor({ sun: { elevation: 120 } });"), /look\.outdoor: sun\.elevation 120 is outside 2 to 90; 90 is used/);
  assert.match(await fails("look.sky();"), /look\.outdoor\(\{ time: 'day' \}\)/);
  assert.match(await fails("mat.texture('brick');"), /mat\.surface\(kind, \{ color \}\)/);
  assert.match(await fails("light.rig('key-fill', { shadows: 1 });"), /light\.rig: shadows is true or false/);
});

test('real runs, 2026-12-20: arm.claim is the SDK\'s claim, and a budget failure names the heaviest objects', async () => {
  const r = await h.session('claim').run(scene(MADE, "look.outdoor();", "arm.claim.visible('hut-walls', { camera: 'hero' });"));
  assert.deepEqual(failing(r), []); assert.match(r.digest, /CLAIMS 1 pass/);
  const heavy = await h.session('heavy').run(`import * as THREE from 'three';
export default function (arm) {
  arm.stage({ budget: { triangles: 20000, drawCalls: 300, textureMB: 64 } });
  const add = (name, g, y) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x888888 })); m.name = name; m.position.y = y; arm.scene.add(m); };
  add('floor', new THREE.BoxGeometry(8, 0.1, 8), -0.05); add('ball', new THREE.SphereGeometry(1, 128, 96), 1); add('crate', new THREE.BoxGeometry(1, 1, 1), 2.5);
  arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(5, 4, 7); cam.lookAt(0, 1, 0); arm.camera('hero', cam);
}`);
  assert.match(heavy.gates.find(g => g.gate === 'budget')!.message!, /^\d+ triangles drawn, over the limit of 20000 \(the program's arm\.stage\(\{ budget \}\)\)\. The heaviest: ball 24\d\d\d, floor 12, crate 12\. Give those fewer segments or less subdivision, use levels of detail, or instancing\.$/);
});

test('the method and the new vocabulary are in the reference a model is given', () => {
  assert.equal(UP_FRONT[0], 'method');
  for (const step of ['1 Study', '2 Masses', '3 Form', '4 What it is known by', '5 Surfaces', '6 Light and setting', '7 Look and compare']) assert.ok(DOCS.method.includes(step), step);
  assert.match(DOCS.materials, /mat\.surface\(kind, \{ color, scale, relief \}\)/); assert.match(DOCS.materials, /look\.outdoor\(\{ time: 'day' \}\)/);
  assert.match(DOCS.surfaces, /kinds: roof-tiles, shingles, thatch \(roofs\)/); assert.match(DOCS.outdoor, /sun\.azimuth: degrees round from \+Z/); assert.match(DOCS.light, /shadows: true makes the key light cast shadows/);
});

// ---------- the reference picture ----------
/** A picture of flat bands, top to bottom, each [r, g, b]; `busy` adds fine stripes to a band. */
const bands = (w: number, h: number, colours: number[][], busy: number[] = []) => {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = Math.min(colours.length - 1, Math.floor((y * colours.length) / h)), stripe = busy.includes(k) && x % 2 ? 60 : 0, i = (y * w + x) * 4; data[i] = Math.max(0, colours[k][0] - stripe); data[i + 1] = Math.max(0, colours[k][1] - stripe); data[i + 2] = Math.max(0, colours[k][2] - stripe); data[i + 3] = 255; }
  return { width: w, height: h, channels: 4, data };
};
test('comparing a render with a reference: a score, and where the two differ in plain words', () => {
  const sky = [90, 150, 230], green = [70, 130, 60], grey = [128, 128, 128], sand = [214, 196, 142];
  const ref = bands(96, 192, [sky, green, sand, green], [1]);
  assert.deepEqual([compare(ref, ref).match, compare(ref, ref).lines.length], [100, 0]);
  // The same layout with a grey top and nothing fine in the second band.
  const mine = bands(64, 128, [grey, green, sand, green]), c = compare(ref, mine);
  assert.ok(c.match > 30 && c.match < 95, String(c.match)); assert.ok(c.colour < 90 && c.detail < 90);
  assert.deepEqual([c.cols, c.rows], [6, 12]);
  assert.ok(c.lines.some(l => /^top (left|centre|right): the reference is blue there, yours is grey$/.test(l)), c.lines.join(' | '));
  assert.ok(c.lines.some(l => /^the reference is busy with detail at the (upper|top) (left|centre|right).*where yours is plain/.test(l)), c.lines.join(' | '));
  assert.ok(c.lines.length <= 6);
  // Nearer is higher: fixing the top raises the score.
  assert.ok(compare(ref, bands(64, 128, [sky, green, sand, green])).match > c.match);
  // A wide reference is read on fewer rows; the names are plain.
  assert.equal(compare(bands(200, 100, [sky, green]), bands(200, 100, [sky, green])).rows, 4);
  assert.deepEqual([[53, 0, 0], [97, 0, 0], [8, 0, 0], [60, -40, 40], [50, 10, -50], [40, 20, 25], [85, 5, 20], [55, 60, 45]].map(l => colourName(l as [number, number, number])), ['grey', 'white', 'black', 'green', 'blue', 'brown', 'cream', 'red']);
  assert.match(comparisonLines(c, 2, 2)[0], /^REFERENCE match \d+ of 100 \(shape \d+, colour \d+, detail \d+\) against picture 2 of 2, from the first camera at the reference's shape\./);
});

test('a scene with a reference picture: every report says how near it is, and the look tool shows both pictures', async () => {
  const host = createHost({ workDir: path.join(work, 'tools') }), hh = await host.harness(), s = hh.session('ref');
  const first = await s.run(scene(MADE, "look.outdoor();"));
  assert.doesNotMatch(first.digest, /REFERENCE/); assert.equal(s.comparison(first.revision), null);
  const call = async (args: Record<string, unknown>) => { const t = await callTool(createTools(host), 'arm_look', { session: 'ref', ...args }); return { isError: !!t.isError, text: t.content.map(c => (c.type === 'text' ? c.text : '')).join(''), images: t.content.filter(c => c.type === 'image').length }; };
  assert.match((await call({ sheet: 'reference' })).text, /there is no reference picture for this scene/);
  // The reference is a picture of this very scene at dusk, tall: the day version differs from it mostly in the sky.
  const dusk = await hh.session('ref-source').run(scene(MADE, "look.outdoor({ time: 'dusk' });")); assert.deepEqual(failing(dusk), []);
  const page = await hh.session('ref-source').ensurePage(), tall = await page.call('beauty', undefined, 256, true);
  mkdirSync(path.join(s.dir, 'references'), { recursive: true }); writeFileSync(path.join(s.dir, 'references', '1.png'), Buffer.from(tall.png!.replace(/^data:image\/png;base64,/, ''), 'base64'));
  const r = await s.run(scene(MADE, "look.outdoor();"));
  assert.deepEqual(failing(r), []);
  const line = /\nREFERENCE match (\d+) of 100 \(shape \d+, colour (\d+), detail (\d+)\), from the first camera at the reference's shape\./.exec(r.digest); assert.ok(line, r.digest.slice(0, 600));
  const day = Number(line![1]); assert.ok(day > 40 && day < 100, String(day));
  const kept = s.comparison(r.revision)!; assert.equal(kept.match, day); assert.equal(kept.cols, 6); assert.ok(existsSync(path.join(s.revisionDir(r.revision), 'reference-view.png')));
  // The same light as the reference is nearer to it than daylight was.
  const r2 = await s.run(scene(MADE, "look.outdoor({ time: 'dusk' });"));
  assert.ok(s.comparison(r2.revision)!.match > day + 3, `${s.comparison(r2.revision)!.match} vs ${day}`);
  const shown = await call({ sheet: 'reference' });
  assert.equal(shown.isError, false); assert.equal(shown.images, 3);
  assert.match(shown.text, /^REFERENCE match \d+ of 100[\s\S]*Three pictures follow: first the reference, then the scene from camera hero at the reference's shape, both with a ruler of tenths, then the reference's lines in red over the scene\. Name the three largest differences/);
  // A reference that is not a picture is a note, never a failed run.
  writeFileSync(path.join(s.dir, 'references', '2.png'), 'not a picture');
  const r3 = await s.run(scene(MADE, "look.outdoor();"));
  assert.deepEqual(failing(r3), []); assert.ok(r3.notes.some(n => /^the reference picture could not be compared: the reference is not a PNG file/.test(n)), r3.notes.join(' | '));
  await host.stop();
});

test('scatter: copies stand clear of the parts and of each other, layers share their places, and a heavy shape is refused', async () => {
  const s = h.session('scatter');
  const r = await s.run(`import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, look, scatter, shot } = arm.sdk;
  part('ground', geo.box(40, 0.2, 40, { radius: 0 }), mat.surface('grass'), { at: [0, -0.1, 0], fixed: true });
  const hut = part('hut', geo.box(6, 3, 6), mat.surface('plaster'), { at: [0, 1.5, 0], fixed: true });
  part('path', geo.box(2, 0.1, 16), mat.surface('paving'), { at: [10, 0.05, 0], fixed: true });   // a low thing between the copies: the scatter is not dropped on it as one slab
  const trees = scatter('trees', [{ shape: geo.cylinder(0.2, 2, { segments: 8 }), material: mat.surface('bark') }, { shape: new THREE.IcosahedronGeometry(1.2, 1), material: mat.surface('foliage'), lift: 1.8 }], { count: 30, within: [-18, -18, 18, 18] });
  const rocks = scatter('rocks', new THREE.IcosahedronGeometry(0.4, 0), mat.surface('rock'), { count: 40, within: [-18, -18, 18, 18], scale: [0.5, 1.5] });
  look.outdoor(); shot('hero', { subject: hut, fill: 0.3 });
  const centres = g => { const p = g.getAttribute('position'), per = p.count / g.parent?.userData?.n, out = []; return out; };
  const boxOf = m => new THREE.Box3().setFromObject(m);
  const t1 = arm.scene.getObjectByName('trees-1'), t2 = arm.scene.getObjectByName('trees-2');
  arm.notes.push('SCATTER ' + JSON.stringify({ kind: trees.type, copies: [t1.userData.armatureScatter.copies, t2.userData.armatureScatter.copies, rocks.userData.armatureScatter.copies], trunkLow: +boxOf(t1).min.y.toFixed(2), crownLow: +(boxOf(t2).min.y).toFixed(1), calls: [t1.isMesh, t2.isMesh, rocks.isMesh] }));
}`);
  assert.deepEqual(failing(r), []);
  const seen = JSON.parse(r.notes.find(n => n.startsWith('SCATTER '))!.slice(8));
  assert.equal(seen.kind, 'Group'); assert.equal(seen.copies[0], seen.copies[1]); assert.ok(seen.copies[0] >= 20 && seen.copies[0] <= 30 && seen.copies[2] >= 30);
  assert.equal(seen.trunkLow, 0); assert.ok(seen.crownLow >= 1.3 && seen.crownLow <= 2.3, String(seen.crownLow)); assert.deepEqual(seen.calls, [true, true, true]);
  // Nothing passes through the hut or through another copy (the overlap check passed above), and the same seed gives the same places.
  assert.equal((await h.session('scatter-again').run(s.program(r.revision))).digest.replace(/^REV.*\n/, ''), r.digest.replace(/^REV.*\n/, ''));
  const fails = async (code: string) => { const x = await h.session().run(`import * as THREE from 'three';\nexport default function (arm) { const { part, geo, mat, scatter } = arm.sdk; ${code} }`); return x.gates.find(g => g.gate === 'runs')!.message ?? ''; };
  const says = async (code: string) => { const x = await h.session().run(`import * as THREE from 'three';\nexport default function (arm) { const { part, geo, mat, scatter } = arm.sdk; ${code} }`); assert.ok(x.facts, x.digest); return { notes: x.notes.filter(n => n.startsWith('put right: ')).join('\n'), ids: x.facts.objects.map(o => o.id) }; };
  assert.match((await says("scatter('a', new THREE.SphereGeometry(1, 64, 48), mat.pbr(), { count: 900, within: [-9, -9, 9, 9] });")).notes, /scatter "a": 900 copies of \d+ triangles is over the 400,000 one scatter may have; \d+ stand/);
  assert.match((await says("part('slab', geo.box(4, 1, 4), mat.pbr(), { at: [0, 0.5, 0], fixed: true }); scatter('a', new THREE.BoxGeometry(1, 1, 1), mat.pbr(), { count: 5 });")).notes, /scatter "a": within is the area on the ground, \[xMin, zMin, xMax, zMax\] in metres; without one it is taken as \[-4, -4, 4, 4\]/);
  assert.match((await says("scatter('a', new THREE.BoxGeometry(1, 1, 1), mat.pbr(), { count: 5, within: [0, 0, 4, 4], spacing: 1 });")).notes, /it has no option "spacing", left out/);
  const none = await says("part('slab', geo.box(4, 1, 4), mat.pbr(), { at: [0, 0.5, 0], fixed: true }); part('floor', geo.box(4.2, 0.1, 9, { radius: 0 }), mat.pbr(), { at: [0, -0.05, 0], fixed: true }); const a = scatter('a', new THREE.BoxGeometry(1, 1, 1), mat.pbr(), { count: 5, within: [-2, -2, 2, 2], avoid: ['slab'] }); arm.allow.overlap(a, 'slab', 'they may');");
  assert.match(none.notes, /scatter "a": no copy fits in the area clear of the other parts, so there are none/); assert.deepEqual(none.ids.sort(), ['floor', 'slab']);
  assert.match(await fails("arm.sdk.instances('a');"), /scatter\(id, shape, material, \{ count, within \}\)/);
});

test('a rig beside the outdoor light keeps the sun, a preset replaces it, an oversized reference is refused, and colours are named rightly', async () => {
  const s = h.session('both');
  const r = await s.run(scene(MADE, "look.outdoor(); light.rig('key-fill', { shadows: true });", "arm.notes.push('LIGHTS ' + ['look-sun', 'look-sky', 'rig-key'].map(n => !!arm.scene.getObjectByName(n)).join(' ') + ' ' + arm.scene.getObjectByName('look-sun').castShadow);"));
  assert.deepEqual(failing(r), []); assert.ok(r.notes.includes('LIGHTS true true true true'), r.notes.join(' | '));
  const p = await h.session('preset-after').run(scene(MADE, "look.outdoor(); look.preset('studio-soft');", "arm.notes.push('AFTER ' + [!!arm.scene.getObjectByName('look-sun'), !!arm.scene.fog, !!arm.scene.background.isTexture, arm.scene.environment === sky].join(' '));").replace("look.preset(", "const sky = arm.scene.environment; look.preset("));
  // The sky's light is gone; a studio preset has a room of its own to be mirrored in its place.
  assert.ok(p.notes.includes('AFTER false false false false'), p.notes.join(' | '));
  // A file that declares a picture of 30,000 pixels a side is never handed to the page.
  const big = h.session('big-ref'); mkdirSync(path.join(big.dir, 'references'), { recursive: true });
  const head = Buffer.alloc(33); head.writeUInt32BE(0x89504e47, 0); head.writeUInt32BE(0x0d0a1a0a, 4); head.writeUInt32BE(13, 8); head.write('IHDR', 12, 'ascii'); head.writeUInt32BE(30000, 16); head.writeUInt32BE(30000, 20);
  writeFileSync(path.join(big.dir, 'references', '1.png'), head);
  const rb = await big.run(scene(MADE, "look.outdoor();"));
  assert.deepEqual(failing(rb), []); assert.ok(rb.notes.some(n => n === 'the reference picture could not be compared: the reference is 30000 by 30000 pixels; at most 8192 on a side and 16 million in all are read'), rb.notes.join(' | '));
  // An evaluation's reports carry no advice on the look.
  const quiet = h.session('quiet'); quiet.advice = false;
  assert.doesNotMatch((await quiet.run(scene(FLAT, "light.rig('key-fill-rim');"))).digest, /\nLOOK /);
  // Pure blue is blue and orange is orange (Lab hues near 306 and 73 degrees).
  assert.deepEqual([[32, 79, -108], [75, 24, 79], [51, 36, 34], [79, -15, -21]].map(l => colourName(l as [number, number, number])), ['dark blue', 'light orange', 'red', 'light blue']);
});

test('a real run, 2026-12-20: with a brief, a heavy part away from the origin is framed where it stands (its lower levels of detail are not counted at the origin)', async () => {
  // With a brief a part over 5,000 triangles gets lower levels of detail. They were left visible at the origin until the
  // first render, so a shot solved before that framed the part and its ghosts: the camera stood far back, and the frame
  // check then measured the true subject at half the fill asked. The model changed fill nine times; none could pass.
  const program = `export default async function (arm) {
  const { part, geo, sdf, mat, shot, light, solve } = arm.sdk;
  part('floor', geo.box(12, 0.1, 12, { radius: 0 }), mat.surface('planks'), { at: [0, -0.05, 0], fixed: true });
  const bust = part('bust', geo.sdf(sdf.union(sdf.sphere(0.3), sdf.translate(sdf.sphere(0.2), [0, 0.35, 0]), { blend: 0.05 }), { edge: 0.0095 }), mat.surface('plaster'), { at: [4, 0.3, 3], fixed: true });
  shot('hero', { subject: bust, framing: 'three-quarter', fill: 0.7 }); light.rig('key-fill-rim', { shadows: true });
  arm.notes.push('LEVELS ' + JSON.stringify({ parent: bust.parent.type, levels: bust.parent.levels?.length ?? 0, hidden: (bust.parent.levels ?? []).slice(1).every(l => !l.object.visible && l.object.position.equals(bust.position)) }));
}`;
  const s = h.session('lod-shot'); s.saveBrief(setFields(emptyBrief('a bust'), { subjects: [{ id: 'bust', kind: 'object' }], profile: 'desktop-web' }));
  const r = await s.run(program);
  assert.equal(r.gates.find(g => g.gate === 'runs')!.ok, true, r.gates.find(g => g.gate === 'runs')!.message);
  const seen = JSON.parse(r.notes.find(n => n.startsWith('LEVELS '))!.slice(7));
  assert.equal(seen.parent, 'LOD'); assert.ok(seen.levels >= 2, JSON.stringify(seen)); assert.equal(seen.hidden, true);
  assert.equal(r.gates.find(g => g.gate === 'frame')!.ok, true, r.gates.find(g => g.gate === 'frame')!.message);
  assert.match(r.digest, /SOLVE shot "hero" \(three-quarter, fill 0\.70, 35 mm\) on bust: MET/); assert.match(r.digest, /fills 0\.7\d/);
  // Without a brief there are no levels, and the same shot stands in the same place.
  const plain = await h.session('lod-shot-plain').run(program);
  const at = (d: string) => / camera at ([-\d., ]+) aiming/.exec(d)![1].split(', ').map(Number);
  const a = at(r.digest), b = at(plain.digest); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.05, `${a} vs ${b}`);
  // The figure surfaces, and a shape too large to sculpt at the edge asked says what edge would do.
  const kinds = await h.session().run("export default function (arm) { const { mat, geo, sdf } = arm.sdk; for (const k of ['skin', 'leather', 'cloth', 'hair']) mat.surface(k, { color: 0x886655 }); geo.sdf(sdf.sphere(0.5), { edge: 0.003 }); }");
  assert.match(kinds.gates.find(g => g.gate === 'runs')!.message!, /sdf: the shape is too large for edge 0\.003 m; give a larger edge or smaller bounds \(these bounds, 1 by 1 by 1 m, fit an edge of 0\.01 m or more\)/);
});

test('a real run, 2026-12-20: a person is one call: posed, dressed, standing on the ground, with joints to hold things by', async () => {
  const program = (opts: string, extra = '') => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, figure, figurePoses, look, light, shot } = arm.sdk;
  part('floor', geo.box(6, 0.1, 6, { radius: 0 }), mat.surface('concrete'), { at: [0, -0.05, 0], fixed: true });
  const man = figure('man', ${opts});
  look.preset('studio-soft'); shot('hero', { subject: 'man', framing: 'three-quarter', fill: 0.8 }); light.rig('key-fill-rim', { shadows: true });
  const box = new THREE.Box3().setFromObject(man), names = []; man.traverse(o => { if (o.isMesh && o.name) names.push(o.name); });
  arm.notes.push('FIGURE ' + JSON.stringify({ low: +box.min.y.toFixed(2), high: +box.max.y.toFixed(2), names: names.sort(), hand: man.joints['hand-r'].map(v => +v.toFixed(2)), head: man.joints.head.map(v => +v.toFixed(2)), poses: figurePoses(), tris: names.reduce((t, n) => t + (g => (g.index ? g.index.count : g.getAttribute('position').count) / 3)(man.getObjectByName(n).geometry), 0) }));
  ${extra}
}`;
  const s = h.session('figure'), r = await s.run(program("{ height: 1.8, build: 'athletic', pose: 'raise-right', head: { turn: 20 }, stubble: true, top: { kind: 'jacket' } }", "part('man-prop', geo.box(0.03, 0.2, 0.05), mat.pbr({ color: 0x444444, metalness: 1 }), { at: man.joints['hand-r'], fixed: true }); arm.allow.overlap('man-prop', 'man', 'held in the hand'); arm.allow.floating('man-prop', 'held in the hand');"));
  assert.deepEqual(failing(r), []);
  const f = JSON.parse(r.notes.find(n => n.startsWith('FIGURE '))!.slice(7));
  // He stands on the ground and is as tall as asked; the raised hand is above the shoulder, on his right (-X).
  assert.ok(Math.abs(f.low) < 0.02, String(f.low)); assert.ok(f.high > 1.76 && f.high < 1.9, String(f.high));
  assert.ok(f.hand[0] < -0.25 && f.hand[1] > 1.55, JSON.stringify(f.hand)); assert.ok(f.head[1] > 1.6 && f.head[1] < 1.75);
  for (const n of ['man-head', 'man-hair', 'man-stubble', 'man-jacket', 'man-shirt', 'man-collar', 'man-trousers', 'man-hand-r', 'man-hand-l', 'man-shoe-r', 'man-eye-l', 'man-brow-r', 'man-lip-upper']) assert.ok(f.names.includes(n), n);
  assert.deepEqual(f.poses, ['stand', 'a-pose', 't-pose', 'walk', 'raise-right', 'hands-on-hips']);
  // Light enough to draw with shadows inside the budget, and surfaced: no advice on flat colours.
  assert.ok(f.tris < 320_000, String(f.tris)); assert.doesNotMatch(r.digest, /one flat colour each/);
  // The same call twice is the same figure; other clothes, a pose and a crop each run and pass.
  assert.equal((await h.session('figure-again').run(s.program(r.revision))).digest.replace(/^REV.*\n/, ''), r.digest.replace(/^REV.*\n/, ''));
  for (const o of ["{ pose: 'walk', top: { kind: 'tshirt', color: 0x9a3b34 }, bottom: { kind: 'shorts' }, hair: { style: 'bald' } }", "{ height: 1.62, build: 'slim', pose: 'hands-on-hips', top: { kind: 'shirt' }, arms: { left: { out: 20 } } }", "{ crop: 'bust', top: { kind: 'jacket' }, head: { turn: -25, nod: 5 } }"]) assert.deepEqual(failing(await h.session().run(program(o))), [], o);
  const fails = async (code: string) => { const x = await h.session().run(`export default function (arm) { const { figure } = arm.sdk; ${code} }`); return x.gates.find(g => g.gate === 'runs')!.message ?? ''; };
  assert.match(await fails("figure('a', { pose: 'jump' });"), /figure "a": pose is one of stand, a-pose, t-pose, walk, raise-right, hands-on-hips/);
  assert.match(await fails("figure('a', { size: 2 });"), /figure "a": unknown option "size"; use height, build, pose/);
  assert.match(await fails("figure('a', { height: 9 });"), /figure "a": height must be a number from 0\.5 to 2\.5/);
  assert.match(await fails("figure('a', { arms: { right: { bend: 400 } } });"), /figure "a": bend must be a number from 0 to 150/);
  // human() describes somebody and needs no more than a name; a name that means nothing is answered with what there is.
  assert.equal(await fails("arm.sdk.human('a');"), ''); assert.match(await fails("arm.sdk.mannequin('a');"), /geo\.form\(masses\)|figure\(id, \{ height, pose \}\)/);
  assert.match(DOCS.figure, /topic anatomy/); assert.match(DOCS.person, /topic anatomy/);
});

// The base bodies are a pack the owner fetches (CC0, 122 MB), not part of the repository: without it this is skipped.
const PACK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.armature', 'characters', 'universal-base');
test('a person from a base body: scaled, posed by its bones, dressed, measured like anything else, and whole in an export', { skip: existsSync(PACK) ? false : 'the base bodies are not installed' }, async t => {
  const program = (opts: string) => `import * as THREE from 'three';
export default async function (arm) {
  const { part, geo, mat, person, look, light, shot } = arm.sdk;
  part('floor', geo.box(6, 0.1, 6, { radius: 0 }), mat.surface('concrete'), { at: [0, -0.05, 0], fixed: true });
  const man = await person('man', ${opts});
  look.preset('studio-soft'); shot('hero', { subject: 'man', framing: 'three-quarter', fill: 0.8 }); light.rig('key-fill-rim', { shadows: true });
  const box = new THREE.Box3().setFromObject(man), names = []; man.traverse(o => { if (o.isMesh && o.name) names.push(o.name); });
  arm.notes.push('PERSON ' + JSON.stringify({ low: +box.min.y.toFixed(3), high: +box.max.y.toFixed(2), names: names.sort(), hand: man.joints['hand-r'].map(v => +v.toFixed(2)), left: man.joints['hand-l'].map(v => +v.toFixed(2)), skinned: names.some(n => man.getObjectByName(n).isSkinnedMesh), map: !!man.getObjectByName('man-body').material.map, assets: arm.assets.size }));
}`;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'armature-person-'));
  const h = await Harness.start({ workDir: dir, characters: path.dirname(PACK) }); t.after(async () => { await h.stop(); rmSync(dir, { recursive: true, force: true }); });
  const s = h.session('person'), r = await s.run(program("{ height: 1.8, pose: 'raise-right', head: { turn: 20 }, hair: { style: 'buzzed' }, beard: true, top: { kind: 'jacket' } }"));
  assert.deepEqual(failing(r), []);
  const p = JSON.parse(r.notes.find(n => n.startsWith('PERSON '))!.slice(7));
  // On the ground, as tall as asked (hair included), the right hand raised on the right (-X), the left hanging on the left.
  assert.ok(Math.abs(p.low) < 0.005, String(p.low)); assert.ok(p.high > 1.76 && p.high < 1.9, String(p.high));
  assert.ok(p.hand[0] < -0.25 && p.hand[1] > 1.45, JSON.stringify(p.hand)); assert.ok(p.left[0] > 0.15 && p.left[1] < 1.1, JSON.stringify(p.left));
  assert.deepEqual(p.names, ['man-beard', 'man-body', 'man-brows', 'man-eyes', 'man-hair', 'man-jacket', 'man-shoes', 'man-trousers']);
  // Baked: ordinary meshes with the body's own pictures, and the files it came from are recorded.
  assert.equal(p.skinned, false); assert.equal(p.map, true); assert.ok(p.assets >= 6, String(p.assets));
  // The exported page opens offline and holds the same person: the files travel inside it.
  const made = await exportRevision(s, { formats: ['html'] });
  const b = await chromium.launch({ headless: true, executablePath: h.launched.choice.executablePath, channel: h.launched.choice.channel });
  try {
    const page = await (await b.newContext({ viewport: { width: 256, height: 256 }, offline: true })).newPage(); const errors: string[] = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto('file://' + path.join(made.dir, 'scene.html'));
    await page.waitForFunction(() => (window as unknown as { armatureReady?: boolean; armatureError?: string }).armatureReady || (window as unknown as { armatureError?: string }).armatureError, null, { timeout: 60000 });
    const got = await page.evaluate(() => { const w = window as unknown as { armatureError?: string; armature: { scene: { getObjectByName(n: string): { geometry: { getAttribute(n: string): { count: number } }; material: { map: unknown } } | undefined } } }; if (w.armatureError) return { error: w.armatureError }; const body = w.armature.scene.getObjectByName('man-body'); return { body: body?.geometry.getAttribute('position').count ?? 0, map: !!body?.material.map }; });
    assert.deepEqual(errors, []); assert.equal((got as { error?: string }).error, undefined); assert.ok((got as { body: number }).body > 5000); assert.equal((got as { map: boolean }).map, true);
  } finally { await b.close(); }
  // Another body, other clothes and hair; and what is not allowed says what is.
  assert.deepEqual(failing(await h.session().run(program("{ base: 'female', height: 1.66, pose: 'hands-on-hips', hair: { style: 'long', color: 0x2a1a10 }, top: { kind: 'tshirt', color: 0x9a3b34 }, bottom: { kind: 'shorts' } }"))), []);
  const fails = async (code: string) => { const x = await h.session().run(`export default async function (arm) { const { person } = arm.sdk; ${code} }`); return x.gates.find(g => g.gate === 'runs')!.message ?? ''; };
  assert.match(await fails("await person('a', { base: 'child' });"), /person: base is male or female/);
  assert.match(await fails("await person('a', { hair: { style: 'mohawk' } });"), /person: hair\.style is one of buzzed, parted, long, buns, none/);
  assert.match(await fails("await person('a', { size: 2 });"), /person: unknown option "size"; use base, height, pose/);
  // A walking person stands on the ground with level feet; the light skin is another picture; odd values are refused by name.
  const walk = await h.session().run(program("{ pose: 'walk', skin: 'light', shoes: false, top: { kind: 'none' }, bottom: { kind: 'shorts' } }")); assert.deepEqual(failing(walk), []);
  assert.ok(Math.abs(JSON.parse(walk.notes.find(n => n.startsWith('PERSON '))!.slice(7)).low) < 0.005);
  assert.match(await fails("await person('a', { pose: 'constructor' });"), /person: pose is one of stand/); assert.match(await fails("await person('a', { height: '1.8' });"), /height must be a number/);
  // What the page says it loaded is not trusted by the export: junk, a folder and a path out of the folder are left out, and the export is still made.
  const odd = h.session('odd'); await odd.run(`export default function (arm) { const { part, geo, mat } = arm.sdk; part('a', geo.box(1, 1, 1), mat.pbr({ color: 0x808080 }), { at: [0, 0.5, 0], fixed: true }); for (const x of ['/characters/%', 42, '/characters/universal-base', '/characters/../../package.json', '/etc/hosts']) arm.assets.add(x); }`);
  const out = await exportRevision(odd, { formats: ['module'], allowFailing: true });
  assert.equal(out.notes.filter(n => /left out/.test(n)).length, 3); assert.doesNotMatch(readFileSync(path.join(out.dir, 'scene.mjs'), 'utf8'), /__armatureAssets\s*=\s*\{/);
  assert.match(DOCS.person, /Remember the await/); assert.match(DOCS.sdk, /geo\.form/);
});
