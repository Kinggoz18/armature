// A program that does not parse is told where.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syntaxAt } from '../src/host/syntax.ts';
import { createHost, type Host } from '../src/host/tools.ts';

let host: Host, work: string;
before(() => { work = mkdtempSync(path.join(os.tmpdir(), 'armature-syn-')); host = createHost({ workDir: work }); });
after(async () => { await host.stop(); rmSync(work, { recursive: true, force: true }); });

// A bracket too many closes the call early; the browser says only that "mat" has already been declared.
const STRAY = "export default async function (arm) {\n  const { part, geo, mat } = arm.sdk;\n  part('a', geo.box(1, 1, 1)), mat.pbr({ color: 1 }), { fixed: true });\n}";
test('the line of a mistake is given, and a program that parses has none', async () => {
  assert.equal(await syntaxAt('export default async function (arm) { const a = 1; await arm; }'), '');
  assert.match(await syntaxAt(STRAY), /^line 3 \(part\('a'.*\): /);
  assert.match(await syntaxAt('const a = 1;\nconst a = 2;'), /^line 2 \(const a = 2;\): .*already been declared; first at line 1 \(const a = 1;\)$/);
});
test('the report of a run says it, and common slips name what was meant', async () => {
  const s = (await host.harness()).session('syn'), run = async (body: string) => (await s.run(`export default async function (arm) {\n  const { part, geo, mat, shot, picture } = arm.sdk;\n  ${body}\n}`)).digest;
  assert.match((await s.run(STRAY)).digest, /FAIL runs +the program failed: SyntaxError: .*\. line 3 \(part\('a'/);
  // Each is built as it was meant, and the report says what was put right.
  const there = "part('x', geo.box(1, 1, 1), mat.pbr(), { at: [0, 0.5, 0], fixed: true }); ";
  assert.match(await run(`${there}mat.surface('rubber');`), /put right: mat\.surface: "rubber" has no pattern; it is a preset, mat\.preset\('rubber'\), which is used/);
  assert.match(await run(`${there}geo.form([{ at: [0, 0, 0], size: [1, 1, 1], detail: { amplitude: 0.01, scale: 5 } }]);`), /put right: geo\.form mass 1: detail belongs to the whole form/);
  assert.match(await run(`${there}picture('hero', { horizon: 0.3 }); shot('hero', { subject: 'x' });`), /put right: shot "hero": a camera with that name was made before, by shot\(\), picture\(\) or arm\.camera\(\); this one takes its place/);
});
