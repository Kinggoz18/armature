// The book of animals, built: every line of docs-book-animals.txt runs in a page without anything being put right, what stands has its feet on what is under it, and none is so
// finely made that a scene has no room for others. One scene to a heading, so that a heading can be tested by itself: node --test --test-name-pattern=farm test/book-animals.test.ts
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness } from '../src/host/harness.ts';
import { openRunPage } from '../src/host/page.ts';

const MOST = 150_000;
/** In the air, or in the water: nothing is under it. */
const ALOFT = /pose:'(leap|gallop|trot|swim|flying|soaring|hovering|diving|gliding)|\bfish\(|swim|\bfl(y|ies|ying)\b|hover/;
interface Line { name: string; code: string }
const groups = new Map<string, Line[]>(); { let under = ''; for (const l of readFileSync(new URL('../docs-book-animals.txt', import.meta.url), 'utf8').split('\n')) { const m = /^ {2}(\S.*?): ((?:const |body|bird|fish|insect).*)$/.exec(l); if (m) (groups.get(under) ?? groups.set(under, []).get(under)!).push({ name: m[1], code: m[2] }); else if (/^[A-Z]/.test(l)) under = l.trim().toLowerCase(); } }

let h: Harness, work: string, n = 0;
before(async () => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-book-animals-')); h = await Harness.start({ workDir: work }); });
after(async () => { await h.stop(); rmSync(work, { recursive: true, force: true }); });

interface Built { name: string; triangles: number; low: number; tall: number; told: string[] }
async function built(lines: Line[]): Promise<{ out: Built[]; error?: string }> {
  const url = `/programs/book-animals-${++n}.js`; h.server.put(url, `import * as THREE from 'three';
export default async function (arm) {
  const { body, bird, fish, insect, part, geo, mat, branch, flower } = arm.sdk, out = [];
  const read = async (name, make) => { const had = new Set(arm.scene.children), told = arm.notes.length; make(); arm.scene.updateMatrixWorld(true); const own = arm.scene.children.filter(o => !had.has(o)); let triangles = 0; const box = new THREE.Box3();
    for (const o of own) o.traverse(m => { if (!m.isMesh || !m.geometry.index) return; triangles += m.geometry.index.count / 3 * (m.isInstancedMesh ? m.count : 1); if (!/coat|hair|whiskers|quills|wood|bough|leaves/.test(m.name)) box.union(new THREE.Box3().setFromObject(m)); });
    out.push({ name, triangles, low: box.min.y, tall: box.max.y - box.min.y, told: arm.notes.slice(told).filter(t => /^put right/.test(t)) }); for (const o of own) { o.removeFromParent(); o.traverse(m => m.geometry?.dispose()); } };
  ${lines.map(l => `await read(${JSON.stringify(l.name)}, () => { ${l.code}; });`).join('\n  ')}
  globalThis.__out = out; const floor = part('floor', geo.box(1, 0.1, 1), mat.pbr({ color: 0x888888 }), { at: [0, -0.05, 0] }); void floor;
}`);
  const page = await openRunPage(h.launched.browser, h.server.origin, { seed: 1 }), load = await page.call('load', url, 1, null), out = (await page.page.evaluate(() => (globalThis as unknown as { __out?: Built[] }).__out)) ?? []; await page.close(); return { out, error: load.error };
}
for (const [heading, lines] of groups) test(`the book, ${heading}: each is built as it is written, stands and is not too fine`, async () => {
  const q = await built(lines); assert.equal(q.error, undefined); assert.equal(q.out.length, lines.length);
  const bad = q.out.flatMap((b, i) => [...(b.triangles > MOST ? [`${b.name}: ${Math.round(b.triangles / 1000)} thousand triangles`] : []), ...b.told.map(t => `${b.name}: ${t}`), ...(!ALOFT.test(lines[i].code) && !/\bon:/.test(lines[i].code) && Math.abs(b.low) > 0.012 + 0.03 * b.tall ? [`${b.name}: its lowest point is ${b.low.toFixed(3)} m up, of ${b.tall.toFixed(2)}`] : [])]);
  assert.deepEqual(bad, []);
});
