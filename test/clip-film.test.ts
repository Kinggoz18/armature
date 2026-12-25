// A film taken apart in the browser, and a movement read from it by a stand-in that knows where the joints are (support/walker.ts): no model is asked, and nothing leaves this machine.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchBrowser, type Launched } from '../src/host/browser.ts';
import { Clip } from '../src/host/clip.ts';
import { Eyes } from '../src/host/eye.ts';
import { readMovement, type ReadOptions } from '../src/host/movement.ts';
import { decodePng } from '../src/eval/png.ts';
import type { ModelClient } from '../src/host/models.ts';
import { FILM, filmTo, pngOf, reads } from './support/walker.ts';

let dir: string, folder: string, launched: Launched;
before(async () => { dir = mkdtempSync(path.join(os.tmpdir(), 'armature-film-')); folder = filmTo(path.join(dir, 'walk')); launched = await launchBrowser(); });
after(async () => { await launched.browser.close(); rmSync(dir, { recursive: true, force: true }); });
const first = (png: string): number[] => { const i = decodePng(Buffer.from(png, 'base64')); return [...i.data.subarray(0, 3)]; }, open = (file: string, o?: { fps?: number }): Promise<Clip> => Clip.open(launched.browser, file, o);
/** A GIF of plain pictures, each a colour and a time in hundredths of a second, written without packing. */
function gifOf(w: number, h: number, frames: [[number, number, number], number][]): Buffer {
  const u16 = (v: number): number[] => [v & 255, v >> 8], out: number[] = [...Buffer.from('GIF89a'), ...u16(w), ...u16(h), 0xf6, 0, 0], table = Array.from({ length: 128 }, (_, i) => frames[i]?.[0] ?? [0, 0, 0]).flat(); out.push(...table);
  frames.forEach(([, wait], k) => { out.push(0x21, 0xf9, 4, 0, ...u16(wait), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(w), ...u16(h), 0, 7); const bits: number[] = [], put = (c: number): void => { for (let i = 0; i < 8; i++) bits.push((c >> i) & 1); }; for (let i = 0; i < w * h; i++) { if (i % 100 === 0) put(128); put(k); } put(129); while (bits.length % 8) bits.push(0); const bytes = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(8 * i, 8 * i + 8).reduce((a, b, j) => a | (b << j), 0)); for (let i = 0; i < bytes.length; i += 255) { const part = bytes.slice(i, i + 255); out.push(part.length, ...part); } out.push(0); }); return Buffer.from([...out, 0x3b]);
}
const client = (off: number, seen: string[] = []): ModelClient => ({ spec: { api: 'anthropic', model: 'stand-in' }, toolImages: true, async chat(req) { const parts = req.messages.flatMap(m => (m.role === 'user' ? m.parts : [])).map(p => (p.type === 'text' ? { text: p.text } : { png: p.png })), text = reads(parts, off) ?? 'what?'; seen.push(parts.map(p => ('text' in p ? p.text : '')).join('\n')); return { text, calls: [], stop: 'end', usage: { input: 100, output: 10 } }; } });
const read = (o: Partial<ReadOptions> & { client: ModelClient }): ReturnType<typeof readMovement> => readMovement({ browser: launched.browser, file: folder, fps: FILM.fps, waits: [1], ...o });

test('a folder of pictures is a film: any moment of it, all of it on a sheet, and a part of it large', async () => {
  const c = await open(folder, { fps: FILM.fps }); try {
    assert.deepEqual([c.info.seconds, c.info.width, c.info.height], [2, FILM.width, FILM.height]); const [a, b] = await c.crops([{ t: 0.5, box: [20, 30, 120, 160] }, { t: 1, box: [0, 0, 250, 170] }]); assert.deepEqual(first(a.png), [60, 20, 30], 'the picture of that moment, cut where it was to be cut'); assert.deepEqual([a.t, a.crop.x, a.crop.y, a.crop.scale], [0.5, 20, 30, 4]); assert.deepEqual(a.size, [400, 520]); assert.deepEqual(first(b.png), [120, 0, 0]);
    const s = await c.sheet([0, 1, 2]), i = decodePng(Buffer.from(s.png, 'base64')); assert.ok(i.width > 1300 && s.times.length === 3);
    const strip = decodePng(Buffer.from(await c.laid([0, 1].map(t => ({ t, box: [0, 0, 250, 170], lines: [{ colour: '#ff0000', points: [[10, 10], [100, 100], null, [200, 20]] }] }))), 'base64')); assert.equal(strip.height, 260); assert.equal((await c.stir([0, 0.5, 1], [0, 0, 250, 170])).length, 2);
  } finally { await c.close(); }
});

test('a camera that goes along is told from one that stands still, also where the light changes', async () => {
  // A wall of patches: in one film it stands still and grows lighter, in the other it goes by to the left.
  const W = 160, T = 100, wall = (x: number, y: number): number => 40 + ((Math.floor(x / 9) * 7919 + Math.floor(y / 7) * 104729) % 97), film = (name: string, goes: number, light: number): string => { const d = path.join(dir, name); mkdirSync(d); for (let k = 0; k < 5; k++) { const px = new Uint8Array(3 * W * T); for (let y = 0; y < T; y++) for (let x = 0; x < W; x++) px.fill(wall(x + 200 + goes * k, y) + light * k, 3 * (y * W + x), 3 * (y * W + x) + 3); writeFileSync(path.join(d, `${k}.png`), pngOf(W, T, px)); } return d; };
  for (const [name, goes, light] of [['still', 0, 22], ['along', 10, 6]] as const) { const c = await open(film(name, goes, light), { fps: 4 }); try { const d = (await c.drift([0, 0.25, 0.5, 0.75, 1].map(t => ({ t, box: null })))).slice(1); assert.ok(d.every(q => q.sure && Math.abs(q.x + goes / W) < 0.008 && Math.abs(q.y) < 0.008), `${name}: ${JSON.stringify(d)}`); } finally { await c.close(); } }
});

test('an animated picture and a film of the browser itself are read too, and what is none is refused with a word about it', async () => {
  const gif = path.join(dir, 'plain.gif'); writeFileSync(gif, gifOf(40, 30, [[[250, 0, 0], 10], [[0, 250, 0], 20], [[0, 0, 250], 30], [[250, 250, 0], 10]])); const g = await open(gif); try { assert.ok(Math.abs(g.info.seconds - 0.6) < 0.011, `${g.info.seconds}`); const at = async (t: number): Promise<number[]> => first((await g.crops([{ t, box: [0, 0, 40, 30] }]))[0].png); assert.deepEqual([await at(0.05), await at(0.15), await at(0.45), await at(0.6)], [[250, 0, 0], [0, 250, 0], [0, 0, 250], [250, 250, 0]], 'each picture for as long as it stands'); } finally { await g.close(); }
  const page = await launched.browser.newPage(), film = path.join(dir, 'film.webm'), bytes = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 160; c.height = 120; document.body.append(c); const g = c.getContext('2d')!, r = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 2e6 }), parts: Blob[] = []; r.ondataavailable = e => { parts.push(e.data); }; const done = new Promise<void>(k => { r.onstop = () => k(); }), t0 = performance.now(); r.start(); await new Promise<void>(k => { const draw = (): void => { const t = (performance.now() - t0) / 1000; g.fillStyle = t < 0.6 ? '#ff0000' : '#0000ff'; g.fillRect(0, 0, 160, 120); if (t > 1.2) k(); else requestAnimationFrame(draw); }; draw(); }); r.stop(); await done; return [...new Uint8Array(await new Blob(parts).arrayBuffer())]; }); await page.close(); writeFileSync(film, Buffer.from(bytes));
  const v = await open(film); try { assert.ok(v.info.seconds > 0.9 && v.info.seconds < 2.5, `its length is found though it does not say it: ${v.info.seconds}`); const [a, b] = await v.crops([{ t: 0.15, box: [0, 0, 160, 120] }, { t: v.info.seconds - 0.1, box: [0, 0, 160, 120] }]), p = first(a.png), q = first(b.png); assert.ok(p[0] > 180 && p[2] < 80, `red first: ${p}`); assert.ok(q[2] > 180 && q[0] < 80, `blue last: ${q}`); } finally { await v.close(); }
  const one = path.join(dir, 'one.png'); writeFileSync(one, pngOf(4, 4, new Uint8Array(48))); await assert.rejects(open(one), /single picture, and a movement takes several/); const text = path.join(dir, 'notes.txt'); writeFileSync(text, 'no film'); await assert.rejects(open(text), /notes\.txt: that is no film/); await assert.rejects(open(path.join(dir, 'gone.mp4')), /there is no file/); const torn = path.join(dir, 'torn.gif'); writeFileSync(torn, 'GIF89a and nothing more'); await assert.rejects(open(torn), /torn\.gif could not be read/); const few = path.join(dir, 'few'); filmTo(few); for (let k = 4; k <= FILM.count; k++) rmSync(path.join(few, `${k}.png`)); await assert.rejects(open(few), /a movement takes four pictures at least, and there are 3/);
});

test('a walk is read from a film from the sheet to the movement, and what was read is laid over its moments', async () => {
  const seen: string[] = [], log: string[] = [], r = await read({ client: client(0.6, seen), name: 'Past the gate', log: e => { if (e.event === 'part') log.push(String(e.name)); } }), m = r.movement; assert.equal(m.name, 'past-the-gate'); assert.ok(m.loops && Math.abs(m.seconds - FILM.round) < 0.03, `once round in ${m.seconds} s`); assert.equal(m.body, 'two'); assert.ok(m.read.moments >= 20 && m.read.off < 2, JSON.stringify(m.read)); assert.equal(m.read.by, 'stand-in');
  const goes = m.hips![3 * (m.moments - 1) + 2]; assert.ok(Math.abs(goes - FILM.stride / FILM.tall) < 0.09, `a stride of ${goes.toFixed(2)} heights, and it was ${(FILM.stride / FILM.tall).toFixed(2)}`); for (const s of ['right', 'left'] as const) { assert.equal(m.stands![s].length, 1); const [a, b] = m.stands![s][0]; assert.ok(Math.abs(b - a - FILM.stands) < 0.14, `it stands ${(b - a).toFixed(2)} of the time`); }
  assert.ok(seen.length >= 7 && seen.length <= 10); assert.match(seen[0], /moments of one clip/); assert.match(seen[1], /Marked is a person in grey/); assert.ok(['clip', 'round', 'joints', 'movement'].every(n => log.includes(n))); assert.equal(r.usage.turns, seen.length); assert.ok(decodePng(Buffer.from(r.strip, 'base64')).width > 600); assert.deepEqual(r.told, []);
});

test('who cannot point at joints is told so before the film is paid for, and what makes no movement is not made one', async () => {
  const eyes = new Eyes(path.join(dir, 'eyes.json')), seen: string[] = []; await assert.rejects(read({ client: client(9, seen), eyes }), /stand-in cannot point at joints closely enough to read a movement: on pictures whose joints are known it was off by 9 hundredths of the height, and 3\.4 is the most that works\. Read the clip with a model that sees better/); assert.equal(seen.length, 1, 'one request, and the film was not sent'); await assert.rejects(read({ client: client(9, seen), eyes }), /cannot point/); assert.equal(seen.length, 1, 'it is not asked twice');
  const good = new Eyes(null), r = await read({ client: client(0.5), eyes: good, moments: 18 }); assert.ok(good.get('stand-in')! < 1); assert.ok(r.movement.loops); const blind: ModelClient = { ...client(0), async chat() { return { text: 'I see nobody.', calls: [], stop: 'end', usage: { input: 1, output: 1 } }; } }; await assert.rejects(read({ client: blind }), /did not say who moves/); await assert.rejects(read({ client: client(0), from: 1.95, to: 2 }), /there is no movement to see: the clip is 2\.0 s long/); let asked = 0; await assert.rejects(read({ client: client(0), shouldStop: () => ++asked > 2 }), /stopped/);
});
