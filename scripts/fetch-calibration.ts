// Fetches the reference group of the fidelity calibration set into
// .armature/calibration/<id>/. Run by the owner: it downloads about 38 MB of CC0 models from Poly
// Haven. Every file's size and MD5 are checked against the checked-in manifest (the values Poly
// Haven publishes), and a SHA-256 of what was written is recorded in lock.json.
//   node scripts/fetch-calibration.ts            fetch what is missing
//   node scripts/fetch-calibration.ts --check    verify what is on disk against lock.json; no network
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/host/server.ts';

interface Entry { id: string; files: { path: string; url: string; md5: string; bytes: number }[] }
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'test/acceptance/fidelity/manifest.json'), 'utf8')) as { host: string; items: Entry[] };
const dir = path.resolve(process.env.ARMATURE_CALIBRATION_DIR ?? path.join(ROOT, '.armature/calibration')), lockFile = path.join(dir, 'lock.json');
const check = process.argv.includes('--check');
const hash = (algo: string, b: Buffer) => createHash(algo).update(b).digest('hex');
/** A manifest path may only name a file inside its item's folder. */
const safe = (id: string, p: string) => /^[a-z0-9-]{1,60}$/.test(id) && /^[A-Za-z0-9_.\-/]{1,160}$/.test(p) && !p.split('/').some(s => s === '' || s === '.' || s === '..') && /\.(gltf|bin|jpg|png)$/.test(p);

const lock: Record<string, string> = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : {};
let fetched = 0, kept = 0, bad = 0, bytes = 0;
for (const item of manifest.items) for (const f of item.files) {
  const key = `${item.id}/${f.path}`;
  if (!safe(item.id, f.path)) { console.log(`REFUSED ${key}: not a safe path`); bad++; continue; }
  const to = path.join(dir, item.id, f.path);
  if (existsSync(to)) {
    const b = readFileSync(to), ok = b.length === f.bytes && hash('md5', b) === f.md5 && (!lock[key] || lock[key] === hash('sha256', b));
    if (ok) { lock[key] ??= hash('sha256', b); kept++; continue; }
    if (check) { console.log(`CHANGED ${key}`); bad++; continue; }
  } else if (check) { console.log(`MISSING ${key}`); bad++; continue; }
  const url = new URL(f.url);
  if (url.protocol !== 'https:' || url.hostname !== manifest.host) { console.log(`REFUSED ${key}: ${url.hostname} is not ${manifest.host}`); bad++; continue; }
  const r = await fetch(url, { headers: { 'user-agent': 'calibration-fetch/1.0' }, redirect: 'error' });
  if (!r.ok) { console.log(`FAILED ${key}: HTTP ${r.status}`); bad++; continue; }
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length !== f.bytes || hash('md5', b) !== f.md5) { console.log(`REFUSED ${key}: the download does not match the manifest (${b.length} bytes)`); bad++; continue; }
  mkdirSync(path.dirname(to), { recursive: true });
  const tmp = `${to}.part`; writeFileSync(tmp, b); renameSync(tmp, to);
  lock[key] = hash('sha256', b); fetched++; bytes += b.length;
  console.log(`fetched ${key} (${(b.length / 1024).toFixed(0)} kB)`);
}
if (!check || !bad) { mkdirSync(dir, { recursive: true }); writeFileSync(lockFile, JSON.stringify(Object.fromEntries(Object.entries(lock).sort()), null, 1)); }
else rmSync(`${lockFile}.part`, { force: true });
console.log(`\n${manifest.items.length} models · ${fetched} files fetched (${(bytes / 2 ** 20).toFixed(1)} MB) · ${kept} already there · ${bad} problems\n${dir}`);
process.exitCode = bad ? 1 : 0;
