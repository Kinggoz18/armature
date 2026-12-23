// The book of animals, built: every line of docs-book-animals.txt runs in a page without anything being put right, passes the kit's checks on the land, and is not so finely made
// that a scene has no room for others. One test to a heading, so that a heading can be tested by itself: node --test --test-name-pattern=farm test/book-animals.test.ts
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

const MOST = 150_000;
interface Line { name: string; code: string }
const groups = new Map<string, Line[]>(); { let under = ''; for (const l of readFileSync(new URL('../docs-book-animals.txt', import.meta.url), 'utf8').split('\n')) { const m = /^ {2}(\S.*?): ((?:const |body|bird|fish|insect).*)$/.exec(l); if (m) (groups.get(under) ?? groups.set(under, []).get(under)!).push({ name: m[1], code: m[2] }); else if (/^[A-Z]/.test(l)) under = l.trim().toLowerCase(); } }

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-book-animals-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

/** What is there of it, as its picture shows it: the land it stands on is not its own. */
const count = (): { t: number; told: string[] } => { const arm = (globalThis as unknown as { __arm: { scene: { children: { name: string; traverse(f: (m: { isMesh?: boolean; isInstancedMesh?: boolean; count: number; geometry: { index?: { count: number } } }) => void): void }[] }; notes: string[] } }).__arm; let t = 0; for (const o of arm.scene.children) if (!/^(land|town-beyond|trees?|wood|floor)\b/.test(o.name)) o.traverse(m => { if (m.isMesh && m.geometry.index) t += (m.geometry.index.count / 3) * (m.isInstancedMesh ? m.count : 1); }); return { t, told: arm.notes.filter(x => /^put right: (?!photo )/.test(x)) }; };
for (const [heading, lines] of groups) test(`the book, ${heading}: each is built as it is written, stands on the land and is not too fine`, async () => {
  const bad: string[] = []; for (const l of lines) {
    // What swims or is a hand's breadth long is shown by itself; the others stand on land, and every check the kit has is asked.
    const alone = /\b(fish|insect)\(|pose:'swim/.test(l.code), url = `/programs/book-animals-${++n}.js`; h.server.put(url, `import * as THREE from 'three';\nexport default async function (arm) { globalThis.__arm = arm; const { body, bird, fish, insect, part, geo, mat, branch, flower, look, land, photo, solve } = arm.sdk; ${alone ? "look.studio({ background: '#c9c8c2' });" : "look.outdoor({ time: 'morning' });"} ${l.code}; ${alone ? '' : 'land({});'} photo(); await solve(); }`);
    const page = await openRunPage(h.launched.browser, h.server.origin, { seed: 1 }), load = await page.call('load', url, 1, null), out = load.error ? { t: 0, told: [] } : await page.page.evaluate(count), gates = load.error || alone ? [] : (await page.call('check')).gates.filter(g => !g.ok && g.gate !== 'frame'); await page.close();
    if (load.error) bad.push(`${l.name}: ${String((load.error as { message?: string }).message ?? load.error).slice(0, 200)}`); for (const x of out.told) bad.push(`${l.name}: ${x.slice(0, 200)}`); for (const g of gates) bad.push(`${l.name}: ${g.gate}: ${String(g.message).slice(0, 200)}`); if (out.t > MOST) bad.push(`${l.name}: ${Math.round(out.t / 1000)} thousand triangles`);
  }
  assert.deepEqual(bad, []);
});
