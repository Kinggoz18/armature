// A film of somebody who walks past, for tests of whatever reads a movement from a clip, and a stand-in for the model that reads it. Every pixel of the film's ground says in its colour which picture it belongs to
// and where it lies, so whoever answers can tell from the parts they are sent where each joint is, without seeing anything; how closely they point is up to the test.
import { deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { decodePng } from '../../src/eval/png.ts';
import { launchBrowser } from '../../src/host/browser.ts';
import { KNOWN } from '../../src/host/eye.ts';
import type { TwoJoint } from '../../src/shared/clip/movement.ts';

/** Two seconds of a walk of one second a round, to the right, 120 pixels tall and with strides of 66. */
export const FILM = { width: 250, height: 170, fps: 24, count: 49, tall: 120, stride: 66, round: 1, stands: 0.6 };
const { tall: H, stride: L, stands: D } = FILM, GROUND = 158, SIDES = ['right', 'left'] as const;
type P = [number, number, number];
/** Where every joint is at a time, in pixels from the left and from the top, and how much nearer than the hips. They go to the right and show their right side. */
export function jointsAt(t: number): Record<TwoJoint, P> {
  const out = {} as Record<TwoJoint, P>, x = 52 + (L * t) / FILM.round, up = (h: number): number => GROUND - h * H, bob = 0.008 * Math.cos(4 * Math.PI * t), hipY = 0.485 + bob; out.top = [x + 1, up(1 + bob), 0]; out.neck = [x, up(0.85 + bob), 0]; out.nose = [x + 0.06 * H, up(0.92 + bob), 0];
  SIDES.forEach((s, i) => {
    const z = i ? -1 : 1, p = (((t / FILM.round + (i ? 0.5 : 0)) % 1) + 1) % 1, stands = p < D, f = stands ? 0 : (p - D) / (1 - D), rel = stands ? (D / 2 - p) * L : (-D / 2 + D * (f * f * (3 - 2 * f)) ) * L, lift = stands ? 0 : 0.09 * Math.sin(Math.PI * f), hip: P = [x, up(hipY), 0.05 * H * z], ankle: P = [x + rel, up(0.04 + lift), 0.05 * H * z], dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], d = Math.min(0.499 * H, Math.hypot(dx, dy)), out2 = Math.sqrt(Math.max(0, (0.25 * H) ** 2 - (d / 2) ** 2));
    out[`hip-${s}`] = hip; out[`knee-${s}`] = [hip[0] + dx / 2 + (dy / d) * out2, hip[1] + dy / 2 - (dx / d) * out2, hip[2]]; out[`ankle-${s}`] = ankle; out[`toe-${s}`] = [ankle[0] + 0.12 * H, ankle[1] + 0.03 * H - (stands ? 0 : 0.03 * H * Math.sin(Math.PI * f)), hip[2]];
    const a = -0.42 * Math.cos(2 * Math.PI * p - 0.5), sh: P = [x, up(0.81 + bob), 0.1 * H * z], el: P = [sh[0] + 0.17 * H * Math.sin(a), sh[1] + 0.17 * H * Math.cos(a), sh[2]]; out[`shoulder-${s}`] = sh; out[`elbow-${s}`] = el; out[`wrist-${s}`] = [el[0] + 0.15 * H * Math.sin(a + 0.35), el[1] + 0.15 * H * Math.cos(a + 0.35), sh[2]];
  }); return out;
}
const LIMBS: [TwoJoint[], number, number][] = [[['shoulder-left', 'elbow-left', 'wrist-left'], 4, 60], [['hip-left', 'knee-left', 'ankle-left', 'toe-left'], 5, 60], [['neck', 'hip-right'], 9, 130], [['top', 'neck'], 7, 200], [['hip-right', 'knee-right', 'ankle-right', 'toe-right'], 5, 250], [['shoulder-right', 'elbow-right', 'wrist-right'], 4, 250]];

const chunk = (type: string, body: Buffer): Buffer => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length, 0); b.write(type, 4, 'ascii'); body.copy(b, 8); let c = ~0; for (let i = 4; i < 8 + body.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } b.writeUInt32BE(~c >>> 0, 8 + body.length); return b; };
export function pngOf(width: number, height: number, rgb: Uint8Array): Buffer { const raw = Buffer.alloc((3 * width + 1) * height), h = Buffer.alloc(13); for (let y = 0; y < height; y++) Buffer.from(rgb.buffer, rgb.byteOffset + 3 * width * y, 3 * width).copy(raw, y * (3 * width + 1) + 1); h.writeUInt32BE(width, 0); h.writeUInt32BE(height, 4); h[8] = 8; h[9] = 2; return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]); }
/** The film as a folder of pictures. */
export function filmTo(dir: string): string {
  mkdirSync(dir, { recursive: true }); const { width: W, height: T } = FILM; for (let k = 0; k < FILM.count; k++) {
    const px = new Uint8Array(3 * W * T), at = jointsAt(k / FILM.fps); for (let y = 0; y < T; y++) for (let x = 0; x < W; x++) { const o = 3 * (y * W + x); px[o] = 5 * k; px[o + 1] = x; px[o + 2] = y; }
    for (const [js, thick, tone] of LIMBS) for (let i = 1; i < js.length; i++) { const a = at[js[i - 1]], b = at[js[i]], dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy || 1; for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - thick)); y <= Math.min(T - 1, Math.max(a[1], b[1]) + thick); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - thick)); x <= Math.min(W - 1, Math.max(a[0], b[0]) + thick); x++) { const f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / n)); if (Math.hypot(x - a[0] - f * dx, y - a[1] - f * dy) > thick) continue; const o = 3 * (y * W + x); px[o] = px[o + 1] = px[o + 2] = tone; } }
    writeFileSync(path.join(dir, `${k + 1}.png`), pngOf(W, T, px));
  } return dir;
}

/** The same as one file, as a browser records it. Colours come out a little otherwise, so the ground says which picture it is in steps that are wide enough. */
export async function asFilm(folder: string, to: string): Promise<Buffer> {
  const { browser } = await launchBrowser(); try {
    const page = await browser.newPage(), pics = Array.from({ length: FILM.count }, (_, k) => readFileSync(path.join(folder, `${k + 1}.png`)).toString('base64')), bytes = await page.evaluate(async ({ pics: l, fps }) => {
      const all = await Promise.all(l.map(async b => createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()))), c = document.createElement('canvas'); c.width = all[0].width; c.height = all[0].height; document.body.append(c); const g = c.getContext('2d')!, stream = c.captureStream(0), track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame(): void }, r = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 2e7 }), parts: Blob[] = []; r.ondataavailable = e => { parts.push(e.data); }; const done = new Promise<void>(k => { r.onstop = () => k(); }); r.start(); const t0 = performance.now();
      for (let k = 0; k < all.length; k++) { while (performance.now() - t0 < (1000 * k) / fps) await new Promise(q => setTimeout(q, 1)); g.drawImage(all[k], 0, 0); track.requestFrame(); } await new Promise(q => setTimeout(q, 60)); r.stop(); await done; return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
    }, { pics, fps: FILM.fps }); writeFileSync(to, Buffer.from(bytes)); return Buffer.from(bytes);
  } finally { await browser.close(); }
}

export interface Sent { text?: string; png?: string }
/** What somebody answers who points `off` hundredths of the height beside each joint: about the pictures of the film, and about those by which the eye of a model is measured. Null where it is asked something else. */
export function reads(sent: Sent[], off = 0): string | null {
  const said = sent.map(p => p.text ?? '').join('\n'), sheet = /shows (\d+) moments of one clip, numbered in order, at (.*?)\.\n/.exec(said), wide = off / 100, turn = (k: number): [number, number] => [Math.cos(2.4 * k), Math.sin(2.4 * k)];
  if (sheet) { const boxes = [...sheet[2].matchAll(/(\d+): ([\d.]+) s/g)].map(([, n, t]) => { const l = Object.values(jointsAt(Number(t))), x = l.map(p => p[0]), y = l.map(p => p[1]), at = (v: number, all: number): string => ((100 * v) / all).toFixed(0); return `${n}: ${at(Math.min(...x) - 6, FILM.width)} ${at(Math.min(...y) - 3, FILM.height)} ${at(Math.max(...x) + 6, FILM.width)} ${at(Math.max(...y) + 6, FILM.height)}`; }); return `who: a person in grey\nlegs: two\ndoes: walks to the right\nagain: yes\nfrom: 1\nto: ${sheet[1]}\nseen from: their right side\ncamera: still\nheight: 1.7\n${boxes.join('\n')}`; }
  if (!/five lines/.test(said)) return null; const eye = /560 wide and 640 high/.test(said) && !/a person in grey/.test(said), shown = sent.filter(p => p.png); return shown.map((p, k) => {
    let at: (j: TwoJoint) => P; if (eye) { const order: TwoJoint[] = SIDES.flatMap(s => [`shoulder-${s}`, `elbow-${s}`, `wrist-${s}`] as TwoJoint[]).concat(SIDES.flatMap(s => [`hip-${s}`, `knee-${s}`, `ankle-${s}`] as TwoJoint[])); at = j => { const i = order.indexOf(j), [a, b] = turn(i); return i < 0 ? [280, 40, 0] : [KNOWN[k][2 * i] + a * wide * 560, KNOWN[k][2 * i + 1] + b * wide * 560, 0]; }; }
    else { const img = decodePng(Buffer.from(p.png!, 'base64')), N = 12, C = (N - 1) / 2, patch = (x: number, y: number): number[] => { const sum = [0, 0, 0]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = ((y + j) * img.width + x + i) * img.channels; for (let c = 0; c < 3; c++) sum[c] += img.data[o + c] / (N * N); } return sum; }, p0 = patch(0, 0), p1 = patch(img.width - N, img.height - N), scale = (img.width - 1 - 2 * C) / Math.max(1, p1[1] - p0[1]), a = [p0[0], p0[1] - C / scale, p0[2] - C / scale], all = jointsAt(Math.round(a[0] / 5) / FILM.fps), names = Object.keys(all); at = j => { const v = all[j], [c, s] = turn(names.indexOf(j)); return [(v[0] - a[1] + c * wide * H) * scale, (v[1] - a[2] + s * wide * H) * scale, v[2] * scale]; }; }
    const line = (g: string, js: TwoJoint[]): string => `${g}: ${js.map(j => `${j.replace(/-(?:right|left)$/, '')} ${at(j).map(v => v.toFixed(1)).join(' ')}`).join(', ')}`; return [`picture ${k + 1}`, line('head', ['top', 'nose', 'neck']), ...SIDES.map(s => line(`${s} arm`, [`shoulder-${s}`, `elbow-${s}`, `wrist-${s}`])), ...SIDES.map(s => line(`${s} leg`, [`hip-${s}`, `knee-${s}`, `ankle-${s}`, `toe-${s}`]))].join('\n');
  }).join('\n');
}
