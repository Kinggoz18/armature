// Models and pictures somebody brought in, kept by name for every scene or with one of them. A model is read once, in a page without a network and apart from every scene,
// and written anew (src/page/intake.ts): what is kept is that new file, never the one that came.
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ASSET_NAME, plainName, type AssetInfo } from '../shared/asset.ts';
import type { Harness } from './harness.ts';
import { openRunPage } from './page.ts';
import { validateGlb } from './validate.ts';

export const MODELS = ['glb', 'gltf', 'fbx', 'obj', 'stl', 'ply'], PICTURES = ['png', 'jpg', 'jpeg'], MOST_BYTES = 96 * 2 ** 20, /** As it is kept: an exported page carries it whole. */ MOST_WRITTEN = 46 * 2 ** 20;
const clean = (t: unknown, n: number): string | null => { const s = String(t ?? '').replace(/[^\x20-\x7e\u00a0-\u024f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); return s || null; };

/** A record as we write them: one that came with somebody's scene may say anything, and its names are read by models. */
const sound = (a: AssetInfo): boolean => ['model', 'picture'].includes(a.kind) && [a.parts, a.bones, a.clips, a.size].every(Array.isArray) && [...a.parts, ...a.bones, ...a.clips].every(x => x && typeof x.name === 'string' && ASSET_NAME.test(x.name)) && a.size.every(Number.isFinite) && a.parts.every(p => [p.size, p.centre].every(l => Array.isArray(l) && l.every(Number.isFinite))) && a.bones.every(b => b.parent === null || ASSET_NAME.test(String(b.parent))) && a.clips.every(c => Number.isFinite(c.seconds)) && Number.isFinite(a.triangles);
/** What is kept in a folder, by name; a record without its file is passed over. */
export function readAssets(dir: string): Record<string, AssetInfo> {
  const out: Record<string, AssetInfo> = {}; if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter(n => /^[a-z0-9-]{1,40}\.json$/.test(n)).sort().slice(0, 400)) try { const a = JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as AssetInfo; if (a.name === f.slice(0, -5) && ASSET_NAME.test(a.name) && sound(a) && existsSync(path.join(dir, fileOf(a)))) out[a.name] = { ...a, licence: clean(a.licence, 120), author: clean(a.author, 120), source: clean(a.source, 300), notes: [] }; } catch { /* no record of ours */ }
  return out;
}
export const fileOf = (a: AssetInfo): string => `${a.name}.${a.kind === 'model' ? 'glb' : a.from === 'png' ? 'png' : 'jpg'}`;
/** A name nobody has in that folder: the one that was wished for, or that with a number. Two that come at once do not get the same. */
const coming = new Set<string>();
function free(dir: string, wish: string): string { const had = readAssets(dir), base = wish.slice(0, 36).replace(/-+$/, ''); let n = wish; for (let i = 2; had[n] || coming.has(path.join(dir, n)); i++) n = `${base}-${i}`; return n; }
/** Puts one that is kept for every scene with one of them too, so that the scene is whole by itself, and says what it is called there: another of the same name stays what it is. */
export function copyAsset(from: string, to: string, a: AssetInfo): string {
  const own = readAssets(to), had = Object.values(own).find(x => x.sha256 === a.sha256 && (x.name === a.name || x.name.startsWith(`${a.name.slice(0, 36)}-`))); if (had) return had.name; mkdirSync(to, { recursive: true }); const name = free(to, a.name);
  for (const f of new Set([fileOf(a), ...(a.kind === 'model' ? [`${a.name}.png`] : [])])) if (existsSync(path.join(from, f))) copyFileSync(path.join(from, f), path.join(to, `${name}${path.extname(f)}`)); writeFileSync(path.join(to, `${name}.json`), `${JSON.stringify({ ...a, name }, null, 1)}\n`); return name;
}

/** The files a model in text names beside itself, from its own folder and nowhere else. */
function beside(file: string, ext: string): { as: string; from: string }[] {
  const dir = realpathSync(path.dirname(file)), out: { as: string; from: string }[] = [], take = (uri: string, flat = false): void => { if (/^data:/i.test(uri)) return; let p = uri; try { p = decodeURIComponent(uri); } catch { /* as it is written */ } if (/^[a-z]+:/i.test(p) && !/^[a-z]:[\\/]/i.test(p)) throw new Error(`it asks for a file elsewhere (${plainName(path.posix.basename(uri), 'no name')}); only files beside it are read`); const at = path.resolve(dir, flat || path.isAbsolute(p) || /^[a-z]:/i.test(p) ? path.basename(p.replace(/\\/g, '/')) : p.replace(/\\/g, '/')); if (!existsSync(at)) return; const real = realpathSync(at); if (!real.startsWith(dir + path.sep) || !statSync(real).isFile()) throw new Error(`it asks for a file outside its folder (${plainName(path.posix.basename(uri), 'no name')})`); if (!/\.(bin|png|jpe?g|mtl|webp|bmp|tga|gif)$/i.test(real)) return; out.push({ as: flat ? path.basename(p.replace(/\\/g, '/')) : path.relative(dir, real), from: real }); };
  if (ext === 'gltf') { const g = JSON.parse(readFileSync(file, 'utf8')) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] }; for (const b of [...(g.buffers ?? []), ...(g.images ?? [])]) if (typeof b.uri === 'string') take(b.uri); }
  if (ext === 'obj') {
    const mtl = file.replace(/\.obj$/i, '.mtl'); if (existsSync(mtl)) {
      const real = realpathSync(mtl); if (!real.startsWith(dir + path.sep) || !statSync(real).isFile()) throw new Error('its .mtl lies outside its folder'); if (statSync(real).size > 2 ** 20) throw new Error('its .mtl is larger than 1 MB'); out.push({ as: 'model.mtl', from: real }); let n = 0;
      // A line is a kind of map, then options with a word or up to three numbers each, then the file, which may have spaces in its name.
      for (const line of readFileSync(real, 'utf8').split(/\r?\n/)) { const w = line.trim().split(/\s+/, 40); if (!/^(?:map_\w+|bump|norm|disp|refl)$/i.test(w[0] ?? '')) continue; if (++n > 400) break; let i = 1; while (i < w.length - 1 && /^-[a-z]+$/i.test(w[i])) { const many = /^-(?:o|s|t)$/i.test(w[i]) ? 3 : /^-mm$/i.test(w[i]) ? 2 : 1; i++; for (let k = 0; k < many && i < w.length - 1 && (many === 1 || Number.isFinite(Number(w[i]))); k++) i++; } take(w.slice(i).join(' ')); }
    }
  }
  if (ext === 'fbx') for (const f of readdirSync(dir).filter(n => /\.(png|jpe?g)$/i.test(n)).slice(0, 60)) take(f, true);
  return out;
}

export interface Brought { /** What it is to be called: whatever had that name before is replaced. */ name?: string; /** What it may be called, if nothing else is. */ wish?: string; licence?: unknown; author?: unknown; source?: unknown }
/** Takes a file in under a name. The harness lends its browser; the page that reads it is closed again. */
export async function takeIn(h: Harness, file: string, dir: string, o: Brought = {}): Promise<{ info: AssetInfo; views: string[] }> {
  const ext = path.extname(file).slice(1).toLowerCase(); if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`there is no file ${file}`); if (!MODELS.includes(ext) && !PICTURES.includes(ext)) throw new Error(`a .${ext.slice(0, 12)} file cannot be read: models are ${MODELS.join(', ')}, pictures are png or jpg${ext === 'blend' ? '. Save it from Blender as glb' : ext === 'zip' ? '. Unpack it first' : ''}`);
  const bytes = readFileSync(file); if (bytes.length > MOST_BYTES) throw new Error(`it has ${Math.round(bytes.length / 2 ** 20)} MB; ${MOST_BYTES / 2 ** 20} MB is the most`); if (!bytes.length) throw new Error('the file is empty');
  const sha256 = createHash('sha256').update(bytes).digest('hex'), wish = o.wish ?? plainName(path.basename(file, path.extname(file)), 'asset'), name = o.name ?? (readAssets(dir)[wish]?.sha256 === sha256 ? wish : free(dir, wish)); if (!ASSET_NAME.test(name)) throw new Error('a name is small letters, digits and dashes, 40 at most'); mkdirSync(dir, { recursive: true });
  const info: AssetInfo = { name, kind: 'model', from: ext, size: [], triangles: 0, parts: [], bones: [], clips: [], licence: clean(o.licence, 120), author: clean(o.author, 120), source: clean(o.source, 300), sha256, added: new Date().toISOString(), notes: [] }; let views: string[] = [];
  const mine = path.join(dir, name); coming.add(mine); try {
  if (PICTURES.includes(ext)) {
    info.kind = 'picture'; info.from = ext === 'png' ? 'png' : 'jpg'; const size = ext === 'png' ? (bytes.readUInt32BE(0) === 0x89504e47 ? [bytes.readUInt32BE(16), bytes.readUInt32BE(20)] : null) : jpegSize(bytes); if (!size) throw new Error('it is no picture of that kind'); if (size[0] * size[1] > 8192 * 8192) throw new Error('it is larger than 8192 x 8192'); info.size = size; for (const e of ['glb', 'jpg', 'png']) rmSync(path.join(dir, `${name}.${e}`), { force: true }); writeFileSync(path.join(dir, fileOf(info)), bytes); views = ext === 'png' && bytes.length < 4e6 ? [bytes.toString('base64')] : [];
  } else {
    const room = mkdtempSync(path.join(os.tmpdir(), 'armature-intake-')), at = `/intake/${randomBytes(12).toString('hex')}/`;
    try {
      const more = beside(file, ext); if (more.reduce((n, m) => n + statSync(m.from).size, bytes.length) > 2 * MOST_BYTES) throw new Error(`with the files beside it, it is over ${2 * MOST_BYTES / 2 ** 20} MB`); writeFileSync(path.join(room, `model.${ext}`), bytes); for (const m of more) { const to = path.join(room, m.as); mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(m.from, to); }
      h.server.mount(at, room); const page = await openRunPage(await h.plainBrowser(), h.server.origin); try { const r = await page.timed(90_000, 'takeAsset', `${at}model.${ext}`, ext), glb = Buffer.from(r.glb, 'base64'), ok = await validateGlb(glb), bad = ok.issues.filter(i => i.severity === 0 && i.code !== 'SKIN_SKELETON_INVALID' /* which bone a skin names as the first is a hint, and nothing here goes by it */); if (bad.length || ok.truncated) throw new Error(`it could not be written as a sound file: ${bad.slice(0, 2).map(i => i.message).join('; ')}`); if (glb.length > MOST_WRITTEN) throw new Error(`unpacked it has ${Math.round(glb.length / 2 ** 20)} MB; ${MOST_WRITTEN / 2 ** 20} MB is the most a scene can carry. Simplify it, or make its pictures smaller, first`); for (const e of ['glb', 'jpg', 'png']) rmSync(path.join(dir, `${name}.${e}`), { force: true }); writeFileSync(path.join(dir, `${name}.glb`), glb); Object.assign(info, { size: r.size, triangles: r.triangles, parts: r.parts, bones: r.bones, clips: r.clips, notes: r.notes }); views = r.views; if (views[2]) writeFileSync(path.join(dir, `${name}.png`), Buffer.from(views[2], 'base64')); } finally { await page.close(); }
    } catch (e) { throw new Error(`"${path.basename(file).slice(0, 60)}" could not be taken in: ${String((e as Error).message ?? e).replace(/^page\.evaluate: (?:Error: )?/, '').split('\n')[0].slice(0, 300)}`); } finally { h.server.unmount(at); rmSync(room, { recursive: true, force: true }); }
  }
  writeFileSync(path.join(dir, `${name}.json`), `${JSON.stringify(info, null, 1)}\n`); return { info, views };
  } finally { coming.delete(mine); }
}
function jpegSize(b: Buffer): number[] | null { if (b.length < 12 || b.readUInt16BE(0) !== 0xffd8) return null; for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return null; }
/** Whose the things in a scene are, in words, for whoever gets the scene. */
export const credits = (l: AssetInfo[]): string => `Made by others and used in this scene:\n\n${l.map(a => `- ${a.name} (${a.kind}): ${a.author ?? 'author not given'}; licence: ${a.licence ?? 'not given, so find out before you share this scene'}${a.source ? `; ${a.source}` : ''}`).join('\n')}\n`;
