// A film, an animated picture or a row of pictures, looked at moment by moment. The harness's own browser decodes it, in a page of its own that reaches no network, so no package is needed for it. What that
// browser cannot read, such as what a telephone writes by default, is turned into something it can by a program that is on the machine already, if there is one.
import type { Browser, BrowserContext, Page } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Crop } from '../shared/clip/asks.ts';

export type Box = [number, number, number, number];
export interface ClipInfo { seconds: number; width: number; height: number; /** How many pictures a second, where they are pictures. */ fps: number | null }
export interface Shown { t: number; png: string; crop: Crop; size: [number, number] }
export interface Line { points: ([number, number] | null)[]; colour: string; width?: number }
const FILM = /\.(mp4|m4v|mov|webm|mkv|ogv|avi)$/i, MOVING = /\.(gif|webp|apng|avif)$/i, PICTURE = /\.(png|jpe?g|webp)$/i, HOME = 'https://clip.invalid/';
/** Whether a file is one a movement can be read from, by its name. */
export const isClip = (file: string): boolean => FILM.test(file) || /\.(gif|apng)$/i.test(file);
const most = 1024 * 1024 * 1024;

/** Runs a program of the machine without a shell, for two minutes at the most. */
const ran = (command: string, args: string[]): Promise<boolean> => new Promise(done => { const p = spawn(command, args, { stdio: 'ignore' }), stop = setTimeout(() => p.kill('SIGKILL'), 120_000); p.on('error', () => { clearTimeout(stop); done(false); }); p.on('exit', code => { clearTimeout(stop); done(code === 0); }); });

/** What runs in the page: one source of pictures, whatever kind of file it came from. */
function inPage(): void {
  interface Source { seconds: number; width: number; height: number; fps: number | null; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> }
  const w = window as unknown as { source?: Source; open(fps: number): Promise<{ seconds: number; width: number; height: number; fps: number | null }> };
  w.open = async fps => {
    const files = [...(document.querySelector('input') as HTMLInputElement).files!], first = files[0]; if (!first) throw new Error('no file');
    if (files.length > 1) { const all = await Promise.all(files.map(f => createImageBitmap(f))); w.source = { seconds: (all.length - 1) / fps, width: Math.max(...all.map(b => b.width)), height: Math.max(...all.map(b => b.height)), fps, at: async t => { const i = Math.max(0, Math.min(all.length - 1, Math.round(t * fps))); return { picture: all[i], t: i / fps }; } }; }
    else if (/\.(gif|webp|apng|avif|png)$/i.test(first.name)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const D = (globalThis as any).ImageDecoder; if (!D) throw new Error('this browser cannot take such a picture apart'); const type = /gif$/i.test(first.name) ? 'image/gif' : /webp$/i.test(first.name) ? 'image/webp' : /avif$/i.test(first.name) ? 'image/avif' : 'image/png', d = new D({ data: await first.arrayBuffer(), type }); await d.tracks.ready; await d.completed; const n = d.tracks.selectedTrack.frameCount, at: number[] = [], all: ImageBitmap[] = []; let t = 0; for (let i = 0; i < Math.min(n, 900); i++) { const { image } = await d.decode({ frameIndex: i }); at.push(t); t += (image.duration ?? 100_000) / 1e6; all.push(await createImageBitmap(image)); image.close(); } if (all.length < 2) throw new Error('it is a single picture, and a movement takes several');
      w.source = { seconds: at[at.length - 1], width: all[0].width, height: all[0].height, fps: null, at: async s => { let i = 0; while (i + 1 < at.length && at[i + 1] <= s + 1e-4) i++; return { picture: all[i], t: at[i] }; } };
    } else {
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = URL.createObjectURL(new Blob([first], { type: /\.mov$/i.test(first.name) ? 'video/mp4' : first.type || 'video/mp4' })); document.body.append(v);
      await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error(`unreadable: ${v.error?.message ?? ''}`)); setTimeout(() => no(new Error('unreadable: it did not open in half a minute')), 30_000); });
      const seek = async (t: number): Promise<void> => { const seen = new Promise<void>(r => { let done = false; const f = (): void => { if (!done) { done = true; r(); } }; v.requestVideoFrameCallback?.(() => f()); setTimeout(f, 160); }); await new Promise<void>(r => { const f = (): void => { v.removeEventListener('seeked', f); r(); }; v.addEventListener('seeked', f); v.currentTime = t; setTimeout(f, 8000); }); await seen; };
      // What a browser recorded itself does not say how long it is until its end has been looked for.
      if (!Number.isFinite(v.duration)) await seek(1e9); const seconds = Number.isFinite(v.duration) ? v.duration : v.currentTime; if (!v.videoWidth) throw new Error('unreadable: there is no picture in it');
      w.source = { seconds, width: v.videoWidth, height: v.videoHeight, fps: null, at: async t => { const s = Math.max(0, Math.min(seconds - 1e-3, t)); await seek(s); return { picture: v, t: s }; } };
    }
    const { seconds, width, height, fps: f } = w.source!; return { seconds, width, height, fps: f };
  };
}

export class Clip {
  readonly info: ClipInfo; private readonly context: BrowserContext; private readonly page: Page; private readonly made: string | null;
  private constructor(context: BrowserContext, page: Page, info: ClipInfo, made: string | null) { this.context = context; this.page = page; this.info = info; this.made = made; }

  /** Opens a film, an animated picture, a folder of pictures or several of them. `fps`: how many pictures of a folder make a second. */
  static async open(browser: Browser, file: string | string[], { fps = 12 }: { fps?: number } = {}): Promise<Clip> {
    let files = Array.isArray(file) ? file : [file]; const first = files[0]; if (!first || !existsSync(first)) throw new Error(`there is no file ${first ?? ''}`);
    if (files.length === 1 && statSync(first).isDirectory()) { files = readdirSync(first).filter(f => PICTURE.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).slice(0, 900).map(f => path.join(first, f)); if (files.length < 4) throw new Error(`${first}: a movement takes four pictures at least, and there are ${files.length} in this folder`); }
    else if (files.length === 1 && !FILM.test(first) && !MOVING.test(first) && !/\.png$/i.test(first)) throw new Error(`${path.basename(first)}: that is no film (mp4, mov, webm, gif, or a folder of pictures)`);
    if (files.reduce((a, f) => a + statSync(f).size, 0) > most) throw new Error(`${path.basename(first)} is larger than 1 GB: cut out the part that is meant`);
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 640, height: 480 } }); let made: string | null = null;
    try {
      await context.route('**/*', r => (r.request().url() === HOME ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><input type="file" multiple>' }) : /^(?:blob|data):/.test(r.request().url()) ? r.continue() : r.abort())); await context.routeWebSocket(/.*/, ws => { ws.close(); });
      const page = await context.newPage(), tried = async (f: string[]): Promise<ClipInfo> => { await page.goto(HOME); await page.evaluate(inPage); await page.setInputFiles('input', f); return page.evaluate((n: number) => (window as unknown as { open(n: number): Promise<ClipInfo> }).open(n), fps); };
      let info: ClipInfo; try { info = await tried(files); } catch (e) {
        if (files.length > 1 || !FILM.test(first)) throw new Error(`${path.basename(first)} could not be read: ${String((e as Error).message ?? e).split('\n')[0].replace(/^page\.evaluate: (?:Error: )?/, '').slice(0, 160)}`);
        made = mkdtempSync(path.join(os.tmpdir(), 'armature-clip-')); const to = path.join(made, 'clip.mp4'), src = path.resolve(first), ok = (await ran('ffmpeg', ['-v', 'error', '-y', '-i', src, '-an', '-vf', "scale='min(1920,iw)':-2", '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', to])) || (process.platform === 'darwin' && existsSync('/usr/bin/avconvert') && (await ran('/usr/bin/avconvert', ['--preset', 'Preset1280x720', '--source', src, '--output', to, '--replace'])));
        if (!ok || !existsSync(to)) throw new Error(`${path.basename(first)} is in a form this browser cannot read (such as HEVC, which telephones write): save it as MP4 with H.264 or as WebM, or install ffmpeg`); info = await tried([to]);
      }
      if (!(info.seconds > 0.05)) throw new Error(`${path.basename(first)} is too short to show a movement`); return new Clip(context, page, info, made);
    } catch (e) { await context.close().catch(() => undefined); if (made) rmSync(made, { recursive: true, force: true }); throw e; }
  }
  async close(): Promise<void> { await this.context.close().catch(() => undefined); if (this.made) rmSync(this.made, { recursive: true, force: true }); }

  /** Moments beside each other on one sheet, each with its number; `box` in shares of the picture: only that part of it. */
  sheet(times: number[], box: Box | null = null, wide = 1500): Promise<{ png: string; times: number[] }> {
    return this.page.evaluate(async ({ times: ts, box: b, wide: W }) => {
      const s = (window as unknown as { source: { width: number; height: number; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, [x0, y0, x1, y1] = b ?? [0, 0, 1, 1], sw = (x1 - x0) * s.width, sh = (y1 - y0) * s.height, shape = sw / sh, cols = Math.max(1, Math.min(ts.length, Math.round(Math.sqrt((ts.length * 1.35) / shape)))), w = Math.floor(W / cols), h = Math.round(w / shape), rows = Math.ceil(ts.length / cols), c = document.createElement('canvas'); c.width = cols * w; c.height = rows * h; const g = c.getContext('2d')!, at: number[] = []; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < ts.length; i++) { const q = await s.at(ts[i]), X = (i % cols) * w, Y = Math.floor(i / cols) * h; at.push(q.t); g.drawImage(q.picture, x0 * s.width, y0 * s.height, sw, sh, X, Y, w - 2, h - 2); const f = Math.max(15, Math.round(h * 0.11)); g.font = `bold ${f}px sans-serif`; const t = String(i + 1), m = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,0.72)'; g.fillRect(X, Y, m + f * 0.6, f * 1.25); g.fillStyle = '#ffe14d'; g.fillText(t, X + f * 0.3, Y + f); }
      return { png: c.toDataURL('image/png').split(',')[1], times: at };
    }, { times, box, wide });
  }
  /** One part of the picture at each moment, as large as is worth sending. Boxes in the clip's own pixels. */
  crops(list: { t: number; box: Box }[], pixels = 600_000): Promise<Shown[]> {
    return this.page.evaluate(async ({ list: l, pixels: n }) => {
      const s = (window as unknown as { source: { width: number; height: number; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, out: { t: number; png: string; crop: { x: number; y: number; scale: number }; size: [number, number] }[] = [];
      for (const { t, box } of l) { const q = await s.at(t), x = Math.max(0, Math.floor(box[0])), y = Math.max(0, Math.floor(box[1])), sw = Math.min(s.width, Math.ceil(box[2])) - x, sh = Math.min(s.height, Math.ceil(box[3])) - y, k = Math.min(4, Math.sqrt(n / (sw * sh)), 1500 / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(q.picture, x, y, sw, sh, 0, 0, c.width, c.height); out.push({ t: q.t, png: c.toDataURL('image/png').split(',')[1], crop: { x, y, scale: k }, size: [c.width, c.height] }); }
      return out;
    }, { list, pixels });
  }
  /** Whether the camera stands still between moments, told from what is not the body: how far that has gone aside and up, in shares of the picture's width, and whether it could be told. A picture that
   * is lighter than the one before has not moved, so the light they differ by as a whole is left out. */
  drift(list: { t: number; box: Box | null }[]): Promise<{ x: number; y: number; sure: boolean }[]> {
    return this.page.evaluate(async l => {
      const s = (window as unknown as { source: { width: number; height: number; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, W = 160, H = Math.max(24, Math.round((W * s.height) / s.width)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!, grey: { v: Float32Array; on: Uint8Array }[] = [];
      for (const { t, box } of l) { const q = await s.at(t); g.drawImage(q.picture, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, v = new Float32Array(W * H), on = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { v[i] = 0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]; const x = i % W, y = Math.floor(i / W); on[i] = box && x >= (box[0] / s.width) * W - 3 && x <= (box[2] / s.width) * W + 3 && y >= (box[1] / s.height) * H - 3 && y <= (box[3] / s.height) * H + 3 ? 0 : 1; } grey.push({ v, on }); }
      const out: { x: number; y: number; sure: boolean }[] = [{ x: 0, y: 0, sure: true }];
      for (let k = 1; k < grey.length; k++) { const a = grey[k - 1], b = grey[k], score = (dx: number, dy: number): number => { let e = 0, n = 0, light = 0; for (const last of [false, true]) { for (let y = Math.max(0, dy); y < Math.min(H, H + dy); y += 2) for (let x = Math.max(0, dx); x < Math.min(W, W + dx); x += 1) { const i = y * W + x, j = (y - dy) * W + x - dx; if (!b.on[i] || !a.on[j]) continue; if (last) e += Math.min(40, Math.abs(b.v[i] - a.v[j] - light)); else { light += b.v[i] - a.v[j]; n++; } } if (!n) return 1e9; if (!last) light /= n; } return n > 0.12 * W * H * 0.5 ? e / n : 1e9; };
        let best = [0, 0], least = score(0, 0); const zero = least; let sum = 0, n = 0; for (let dy = -10; dy <= 10; dy += 2) for (let dx = -44; dx <= 44; dx += 2) { const e = score(dx, dy); if (e > 1e8) continue; sum += e; n++; if (e < least - 1e-6) { least = e; best = [dx, dy]; } } for (let dy = best[1] - 1; dy <= best[1] + 1; dy++) for (let dx = best[0] - 1; dx <= best[0] + 1; dx++) { const e = score(dx, dy); if (e < least - 1e-6) { least = e; best = [dx, dy]; } } void zero; const mean = sum / Math.max(1, n); out.push({ x: best[0] / W, y: best[1] / W, sure: mean > 2 && least < 0.62 * mean }); }
      return out;
    }, list);
  }
  /** After about how long the body looks again as it did, told from the pictures alone; null where it never does. Two legs that take turns look alike after half a round, so it may be half of one. */
  async round(from: number, to: number, box: (t: number) => Box): Promise<number | null> {
    const long = Math.min(to - from, 5), mid = (from + to) / 2, n = Math.max(12, Math.min(110, Math.round(long * 24))), step = long / (n - 1), at = Array.from({ length: n }, (_, i) => mid - long / 2 + i * step), far = await this.page.evaluate(async l => {
      const s = (window as unknown as { source: { at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, c = document.createElement('canvas'); c.width = 40; c.height = 40; const g = c.getContext('2d', { willReadFrequently: true })!, all: Float32Array[] = []; for (const { t, box: b } of l) { const q = await s.at(t); g.drawImage(q.picture, b[0], b[1], b[2] - b[0], b[3] - b[1], 0, 0, 40, 40); const d = g.getImageData(0, 0, 40, 40).data, v = new Float32Array(1600); let m = 0; for (let i = 0; i < 1600; i++) { v[i] = 0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]; m += v[i] / 1600; } for (let i = 0; i < 1600; i++) v[i] -= m; all.push(v); }
      const out: number[] = []; for (let k = 1; k < all.length * 0.62; k++) { let e = 0; for (let i = 0; i + k < all.length; i++) { const a = all[i], b = all[i + k]; let q = 0; for (let j = 0; j < 1600; j++) q += Math.abs(a[j] - b[j]); e += q; } out.push(e / ((all.length - k) * 1600)); } return out;
    }, at.map(t => ({ t, box: box(t) })));
    const top = Math.max(...far); for (let k = 2; k < far.length - 1; k++) if (far[k] <= far[k - 1] && far[k] <= far[k + 1]) { const before = Math.max(...far.slice(0, k)); if (far[k] < 0.8 * before && before > 0.55 * top) return (k + 1) * step; } return null;
  }
  /** How much a part of the picture changes from each moment to the next. */
  stir(times: number[], box: Box): Promise<number[]> {
    return this.page.evaluate(async ({ times: ts, box: b }) => {
      const s = (window as unknown as { source: { width: number; height: number; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, c = document.createElement('canvas'); c.width = 48; c.height = 48; const g = c.getContext('2d', { willReadFrequently: true })!, out: number[] = []; let was: Uint8ClampedArray | null = null;
      for (const t of ts) { const q = await s.at(t); g.drawImage(q.picture, b[0], b[1], b[2] - b[0], b[3] - b[1], 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data; if (was) { let e = 0; for (let i = 0; i < d.length; i += 4) e += Math.abs(d[i] - was[i]) + Math.abs(d[i + 1] - was[i + 1]) + Math.abs(d[i + 2] - was[i + 2]); out.push(e / (3 * 48 * 48)); } was = d.slice(); }
      return out;
    }, { times, box });
  }
  /** Moments in a row with lines laid over them, such as the bones that were read; beside each other, `cols` to a row. */
  laid(list: { t: number; box: Box; lines: Line[] }[], { cols = 6, height = 260 }: { cols?: number; height?: number } = {}): Promise<string> {
    return this.page.evaluate(async ({ list: l, cols: n, height: h }) => {
      const s = (window as unknown as { source: { width: number; height: number; at(t: number): Promise<{ picture: CanvasImageSource; t: number }> } }).source, shape = Math.max(...l.map(q => (q.box[2] - q.box[0]) / (q.box[3] - q.box[1]))), w = Math.round(h * Math.max(0.5, Math.min(2.4, shape))), c = document.createElement('canvas'); c.width = Math.min(n, l.length) * w; c.height = Math.ceil(l.length / n) * h; const g = c.getContext('2d')!; g.fillStyle = '#10181a'; g.fillRect(0, 0, c.width, c.height); g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < l.length; i++) { const { t, box, lines } = l[i], q = await s.at(t), X = (i % n) * w, Y = Math.floor(i / n) * h, bw = box[2] - box[0], bh = box[3] - box[1], k = Math.min((w - 4) / bw, (h - 4) / bh), ox = X + (w - bw * k) / 2 - box[0] * k, oy = Y + (h - bh * k) / 2 - box[1] * k; g.save(); g.beginPath(); g.rect(X, Y, w - 3, h - 3); g.clip(); g.drawImage(q.picture, ox, oy, s.width * k, s.height * k); g.fillStyle = 'rgba(16,24,26,0.28)'; g.fillRect(X, Y, w, h);
        for (const { points, colour, width = 3 } of lines) { for (const [pw, col] of [[width + 2.5, 'rgba(0,0,0,0.55)'], [width, colour]] as [number, string][]) { g.strokeStyle = col; g.lineWidth = pw; g.beginPath(); let on = false; for (const p of points) { if (!p) { on = false; continue; } const x = ox + p[0] * k, y = oy + p[1] * k; if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); } g.fillStyle = colour; for (const p of points) if (p) { g.beginPath(); g.arc(ox + p[0] * k, oy + p[1] * k, width * 0.95, 0, 7); g.fill(); } }
        g.fillStyle = 'rgba(16,24,26,0.75)'; g.fillRect(X, Y, 58, 20); g.fillStyle = '#f6f9f7'; g.font = '13px sans-serif'; g.fillText(`${t.toFixed(2)} s`, X + 6, Y + 14); g.restore(); }
      return c.toDataURL('image/png').split(',')[1];
    }, { list, cols, height });
  }
}
