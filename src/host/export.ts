// Exports: the current revision as a single HTML file, an ES module and a
// binary glTF file. The HTML and the module hold the program, a player and three.js in one file and
// run with no harness and no network. They replay the cameras, lights, exposure and parameter
// values the harness solved, and play motion through the same renderAt(t).
import { build, transform, type Plugin } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './server.ts';
import { bvhPatch } from './bundle.ts';
import type { Session } from './harness.ts';

import { validateGlb } from './validate.ts';
export type ExportFormat = 'html' | 'module' | 'glb';
export interface ExportResult { revision: number; dir: string; files: { name: string; bytes: number }[]; notes: string[]; failing: string[] }

/** What src/page/geo/index.ts gives the SDK and the player, for an export whose program never used geo. */
/** The kit's describing calls by the folder that makes them (src/page). */
const FAMILIES: Record<string, string[]> = { life: ['body', 'bird', 'fish', /* a thing with a face, or with limbs */ 'face', 'expression', 'arms'], people: ['human'], wings: ['bird', 'fish', 'insect', 'body', 'underwater'], nature: ['land', 'trees', 'plants', 'rocks', 'branch', 'flower', 'outdoor', 'underwater', /* where nothing is said of the light, these bring the open air */ 'vehicle', 'boat', 'aircraft', 'building', 'street', 'body'], places: [/* who sits where nothing is gets a stool */ 'human', 'building', 'street', 'fence', 'way', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted'], things: ['thing', 'vehicle', 'boat', 'aircraft', 'body', /* a small one is a box */ 'building', /* what a statue stands on */ 'stand', 'plinth'] };
const NO_GEO = `export const READY = new Set();
export function makeGeo() { throw new Error('this export was made without the geometry helpers'); }
export const provenance = () => undefined, levelsOf = () => [], manifoldUsed = () => false, lighter = () => null;
export class PartLOD {}
export async function prepareGeo() {}
`;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A program as it is handed to the bundler, which would look for a file name put together in an import or a require on this machine's disk, and take in every
 * file that fits. Such a call is made through a function here: it does the same when the program runs, and the bundler does not look at it. */
async function unsearched(program: string): Promise<string> {
  const { code } = await transform(program, { loader: 'js', format: 'esm', legalComments: 'none', logLevel: 'silent' }), whole = `(?!\\s*(?:"[^"\\\\\\n]*"|'[^'\\\\\\n]*')\\s*[,)])`;
  // A word of its own, not a method of that name; three dots before it are a spread, not a method.
  const own = `(?<![\\w$]|(?<!\\.\\.)\\.)`;
  return code.replace(new RegExp(`${own}import\\s*\\(${whole}`, 'g'), '(x=>import(x))(').replace(new RegExp(`${own}(?<!function )require\\s*\\(${whole}`, 'g'), '(0,require)(');
}
/** The page is kept for the whole of it: bundling leaves it idle for seconds between two questions. */
export const exportRevision = (session: Session, opts: { formats?: ExportFormat[]; allowFailing?: boolean } = {}): Promise<ExportResult> => session.hold(() => exportNow(session, opts));

async function exportNow(session: Session, opts: { formats?: ExportFormat[]; allowFailing?: boolean }): Promise<ExportResult> {
  const formats = opts.formats?.length ? opts.formats : (['html', 'module', 'glb'] as ExportFormat[]);
  const revision = session.standing();
  if (!revision) throw new Error('no revision to export; call arm_run first');
  const record = session.record(revision), failing = record.gates.filter(g => !g.ok).map(g => g.gate);
  // Completion is blocked while a gate fails, and an export is a finished piece of work.
  if (failing.length && !opts.allowFailing) throw new Error(`revision ${revision} fails ${failing.join(', ')}, so it is not exported; fix them, or pass allowFailing: true to export it marked as failing`);
  const page = await session.ensurePage();
  const frozen = await page.call('frozen');
  const dir = path.join(session.dir, 'exports', String(revision).padStart(4, '0'));
  mkdirSync(dir, { recursive: true });
  const notes: string[] = [], files: ExportResult['files'] = [];
  const put = (name: string, body: string | Buffer) => { writeFileSync(path.join(dir, name), body); files.push({ name, bytes: Buffer.byteLength(body) }); };
  // Told in comments of the files, so on one line and in plain signs: a check's name is only what a scene's record says it is.
  const info = { revision, seed: frozen.seed, three: session.environment().three, gates: failing.length ? `${failing.length} failing: ${failing.join(', ')}`.replace(/[^\w .,:-]+/g, ' ').slice(0, 300) : 'all pass', exported: new Date().toISOString() };

  if (formats.includes('html') || formats.includes('module')) {
    // Files the scene loaded from the harness (a base body's mesh and pictures) go in as data, by their address: an
    // exported page has no server to ask. Only files inside the characters folder are read.
    const carried: Record<string, string> = {};
    const folder = session.charactersDir();
    // The list comes from the page, so nothing in it is trusted: only strings under /characters/, only real files whose
    // true path (links followed) is inside the folder, at most 64 of them and 48 MB in all.
    const real = folder && existsSync(folder) ? realpathSync(folder) : null; let bytes = 0;
    const asked = [...new Set((Array.isArray(frozen.assets) ? frozen.assets : []).filter((a): a is string => typeof a === 'string' && a.startsWith('/characters/') && a.length < 600))];
    for (const at of asked.slice(0, 64)) {
      let file = '';
      try { const f = path.resolve(real ?? '/nowhere', decodeURIComponent(at.slice('/characters/'.length))); if (real && existsSync(f) && statSync(f).isFile()) { const r = realpathSync(f); if (r.startsWith(real + path.sep)) file = r; } } catch { /* a malformed address: left out below */ }
      if (!file) { notes.push(`a file the scene loaded is not in the characters folder and was left out: ${at.slice(0, 120)}`); continue; }
      const size = statSync(file).size;
      if (bytes + size > 48 * 1024 * 1024) { notes.push(`the files the scene loaded pass 48 MB, so one was left out: ${at.slice(0, 120)}`); continue; }
      bytes += size;
      const type = /\.png$/i.test(file) ? 'image/png' : /\.jpe?g$/i.test(file) ? 'image/jpeg' : /\.gltf$/i.test(file) ? 'model/gltf+json' : 'application/octet-stream';
      carried[at] = `data:${type};base64,${readFileSync(file).toString('base64')}`;
    }
    const assets = Object.keys(carried).length ? `globalThis.__armatureAssets = ${JSON.stringify(carried)};\n` : '';
    const entry = `${assets}import program from 'armature-program';
import { mount as play } from ${JSON.stringify(path.join(ROOT, 'src/page/player.ts'))};
export const frozen = ${JSON.stringify(frozen)};
export const info = ${JSON.stringify(info)};
export function mount(container, options) { return play(program, frozen, container, options); }
`;
    // The program is somebody's code, and bundling happens outside its closed page: it gets what the page gives it (three.js, the physics engine and the solids, which the two below see to) and no other file of this machine.
    // Any other name it imports stays in the export as it is written, where there is nothing behind it.
    const program = await unsearched(readFileSync(path.join(session.revisionDir(revision), 'program.js'), 'utf8')).catch(e => { throw new Error(`the program could not be read for export: ${String((e as Error).message ?? e).split('\n').slice(0, 2).join(' ').slice(0, 300)}`); });
    const programOnly: Plugin = { name: 'armature-program', setup(b) {
      b.onResolve({ filter: /^armature-program$/ }, () => ({ path: 'program.js', namespace: 'armature-program' }));
      b.onLoad({ filter: /.*/, namespace: 'armature-program' }, () => ({ contents: program, loader: 'js' }));
      b.onResolve({ filter: /.*/, namespace: 'armature-program' }, a => (/^(?:rapier|manifold-3d)$/.test(a.path) ? undefined : /^three(?:\/addons\/[\w./-]+)?$/.test(a.path) && !a.path.includes('..') ? b.resolve(a.path, { kind: a.kind, resolveDir: ROOT }) : { path: a.path, external: true }));
    } };
    // The physics engine is two megabytes: it goes in only if the program itself baked physics.
    const physics: Plugin = { name: 'armature-physics', setup(b) {
      b.onResolve({ filter: /^rapier$/ }, () => (frozen.physics ? { path: path.join(ROOT, 'node_modules/@dimforge/rapier3d-deterministic-compat/dist/rapier.mjs') } : { path: 'rapier', namespace: 'armature-stub' }));
      b.onLoad({ filter: /.*/, namespace: 'armature-stub' }, () => ({ contents: "export async function init() { throw new Error('this export was made without the physics engine'); }", loader: 'js' }));
      // The model loader (45 KB) goes in only with a model to load.
      if (!Object.keys(carried).some(k => /\.gl(tf|b)$/i.test(k))) { b.onResolve({ filter: /loaders\/GLTFLoader\.js$/ }, () => ({ path: 'gltf', namespace: 'armature-no-gltf' })); b.onLoad({ filter: /.*/, namespace: 'armature-no-gltf' }, () => ({ contents: "export class GLTFLoader { constructor() { throw new Error('this export was made without the model loader'); } }", loader: 'js' })); }
    } };
    // The solid kernel (Manifold, vendored, about 0.6 MB) goes in only if the program used it: its
    // binary is carried as base64, since an export has no server to fetch it from.
    const kernelDir = path.join(ROOT, 'vendor/manifold-3d-3.5.5');
    const solids: Plugin = { name: 'armature-solids', setup(b) {
      b.onResolve({ filter: /^manifold-3d$/ }, () => (frozen.solids ? { path: path.join(kernelDir, 'manifold.js') } : { path: 'manifold-3d', namespace: 'armature-no-solids' }));
      b.onLoad({ filter: /.*/, namespace: 'armature-no-solids' }, () => ({ contents: "export default async function () { throw new Error('this export was made without the solid kernel'); }", loader: 'js' }));
      // The geometry helpers bring an unwrapper, a tangent generator and a simplifier (about 140 KB): a scene that never reached for geo is exported without them, as before they existed.
      if (!frozen.geo) b.onLoad({ filter: /[\\/]src[\\/]page[\\/]geo[\\/]index\.ts$/ }, () => ({ contents: NO_GEO, loader: 'js' }));
      // What is described rather than modelled (animals, people, places) goes in by families, those the program calls on and those the kit itself did when the scene was made.
      const calls = Array.isArray(frozen.calls) ? frozen.calls.filter((c): c is string => typeof c === 'string') : [];
      b.onLoad({ filter: /[\\/]src[\\/]page[\\/](?:life|people|wings|nature|places|things)[\\/]index\.ts$/ }, a => {
        const family = path.basename(path.dirname(a.path)); if ((FAMILIES[family] ?? []).some(n => calls.includes(n) || new RegExp(`\\b${n}\\b`).test(program))) return undefined;
        const source = readFileSync(a.path, 'utf8'), names = [...new Set([...[...source.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].split(',')).map(n => n.trim()).filter(n => n && !n.startsWith('type ')), ...[...source.matchAll(/^export (?:async )?(?:const|let|function|class) (\w+)/gm)].map(m => m[1])])];
        return { contents: `const no = Object.assign(() => { throw new Error('this export was made without the part of the kit that describes it'); }, { missing: true });\n${names.map(n => `export const ${n.split(/\s+as\s+/).pop()} = no;`).join('\n')}`, loader: 'js' };
      });
      if (frozen.solids) b.onLoad({ filter: /[\\/]src[\\/]page[\\/]geo[\\/]embedded\.ts$/ }, () => ({ contents: `export const MANIFOLD_WASM_BASE64 = ${JSON.stringify(readFileSync(path.join(kernelDir, 'manifold.wasm')).toString('base64'))};`, loader: 'js' }));
    } };
    const bundle = async (format: 'esm' | 'iife') => {
      const patch = bvhPatch();
      const r = await build({
        stdin: { contents: entry, resolveDir: ROOT, sourcefile: 'export-entry.js', loader: 'js' },
        bundle: true, format, globalName: format === 'iife' ? 'ArmatureScene' : undefined, platform: 'browser', target: 'es2022', minify: true, write: false, metafile: true, absWorkingDir: ROOT,
        nodePaths: [path.join(ROOT, 'node_modules')], legalComments: 'none', logLevel: 'silent', plugins: [programOnly, patch.plugin, physics, solids],
        // Manifold's loader names a Node module on a path a browser never takes.
        external: ['node:module'],
      }).catch(e => { throw new Error(`the program could not be bundled for export: ${String((e as Error).message ?? e).split('\n').slice(0, 3).join(' ').slice(0, 400)}`); });
      // And looked at once more when it is made: nothing in it may come from anywhere but Armature itself.
      const own = ['src', 'node_modules', 'vendor'].map(d => path.join(realpathSync(ROOT), d) + path.sep), stray = Object.keys(r.metafile.inputs).find(f => f !== 'export-entry.js' && !/^armature-[a-z-]+:/.test(f) && !own.some(d => path.resolve(realpathSync(ROOT), f).startsWith(d)));
      if (stray) throw new Error('the program asks for a file of this machine, so it is not exported');
      return r.outputFiles[0].text;
    };
    if (formats.includes('module')) put('scene.mjs', `// Exported by Armature: revision ${revision}, gates ${info.gates}. Usage: import { mount } from './scene.mjs'; const scene = await mount(element); scene.renderAt(1.5);\n${await bundle('esm')}`);
    if (formats.includes('html')) {
      const title = esc((session.brief()?.request || 'Armature scene').slice(0, 120));
      const js = (await bundle('iife')).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
      put('scene.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<!-- Exported by Armature: revision ${revision}, seed ${frozen.seed}, three r${esc(String(info.three))}, gates ${esc(info.gates)}. -->
<style>html,body{margin:0;height:100%;background:#111;overflow:hidden}#stage{position:fixed;inset:0}#fail{color:#eee;font:14px system-ui,sans-serif;padding:16px}</style>
</head><body><div id="stage"></div>
<script>${js}</script>
<script>ArmatureScene.mount(document.getElementById('stage'), { explore: location.hash === '#explore' }).then(function (s) { window.armature = s; window.armatureReady = true; }, function (e) { window.armatureError = String(e && e.stack || e); var d = document.createElement('div'); d.id = 'fail'; d.textContent = 'This scene could not start: ' + (e && e.message || e); document.body.appendChild(d); });</script>
</body></html>
`);
    }
    if (failing.length) notes.push(`exported with ${failing.length} failing gate${failing.length > 1 ? 's' : ''} (${failing.join(', ')}); the files say so`);
  }
  if (formats.includes('glb')) {
    const g = await page.call('glb');
    const glb = Buffer.from(g.base64, 'base64');
    put('scene.glb', glb);
    // Is the file valid glTF? Reported beside the export.
    try {
      const v = await validateGlb(glb);
      writeFileSync(path.join(dir, 'export-checks.json'), JSON.stringify(v, null, 2));
      notes.push(v.errors ? `scene.glb: the glTF Validator reports ${v.errors} error${v.errors > 1 ? 's' : ''} (${[...new Set(v.issues.filter(i => i.severity === 0).map(i => i.code))].slice(0, 4).join(', ')}); see export-checks.json` : `scene.glb: valid glTF (Validator ${v.validator}: 0 errors, ${v.warnings} warning${v.warnings === 1 ? '' : 's'})`);
    } catch (e) { notes.push(`scene.glb: the glTF Validator could not run (${String((e as Error).message ?? e).slice(0, 120)})`); }
    notes.push(...g.notes, g.animated ? `scene.glb: ${g.animated} animated object${g.animated > 1 ? 's' : ''} sampled at 30 frames a second over ${g.seconds.toFixed(1)} s` : 'scene.glb: a still scene (no motion)', 'scene.glb holds geometry, materials and keyframes; click handlers, features and the solved exposure are in the HTML and module exports only');
  }
  writeFileSync(path.join(dir, 'export.json'), JSON.stringify({ ...info, files, notes }, null, 2));
  return { revision, dir, files, notes, failing };
}
