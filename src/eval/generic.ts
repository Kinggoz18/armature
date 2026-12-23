// The evaluation's baselines and its oracle for pages the harness did not build (docs/evaluation.md).
// Conditions A and B give a model no Armature at all: it writes one HTML file with its own three.js
// scene. To judge such a page by the same measures as everything else (M1, M8, the voting views),
// the page is opened in the harness's sandbox with a copy of three.js that notes which scene and
// camera the page renders; the sense then measures that live scene, as it would a program's.
import { randomBytes } from 'node:crypto';
import type { Harness } from '../host/harness.ts';
import { openRunPage, type RunPage } from '../host/page.ts';
import type { LoadResult } from '../page/runtime.ts';

/** What a model in conditions A and B is told about the page it must write. */
export const PAGE_RULES = `Write one complete HTML file that shows the scene with three.js r187.
- three.js is already available: import * as THREE from 'three'; addons from 'three/addons/...' (for example 'three/addons/controls/OrbitControls.js'). An import map is provided: add none, and load nothing from the network (it is blocked).
- Put the code in one <script type="module">. Create a WebGLRenderer, a scene and a PerspectiveCamera, and render in a requestAnimationFrame loop.
- Units are metres and +Y is up. Give every mesh or group the name the brief asks for (object.name).
- For animation, compute everything from elapsed time. For interaction, handle clicks on the canvas with a Raycaster.`;

const CAPTURE = `import { WebGLRenderer as Base } from '/vendor/three/build/three.module.js';
export * from '/vendor/three/build/three.module.js';
// Notes the scene the page draws: the render call with the most meshes (a post-processing pass
// draws a one-mesh quad; the real scene has more). three.js defines render on each renderer, not on
// the prototype, so the page gets a renderer that wraps its own. The harness's renderer is left out.
const seen = (window.__armatureCaptured ??= { frames: 0, best: null });
export class WebGLRenderer extends Base {
  constructor(...args) {
    super(...args);
    const render = this.render;
    this.render = (scene, camera) => {
      try {
        if (!this.__armatureOwn && scene && scene.isScene && camera && camera.isCamera) {
          let meshes = 0; scene.traverse(o => { if (o.isMesh) meshes++; });
          seen.frames++;
          if (!seen.best || meshes >= seen.best.meshes) seen.best = { scene, camera, meshes, renderer: this };
        }
      } catch { /* measuring must never break the page */ }
      return render.call(this, scene, camera);
    };
  }
}
`;
const HEAD = `<script type="importmap">${JSON.stringify({ imports: { three: '/eval/three-capture.js', 'three/addons/': '/vendor/three/examples/jsm/', rapier: '/vendor/rapier/rapier.mjs', 'manifold-3d': '/vendor/manifold/manifold.js' } })}</script>
<script type="module">import('/runtime/runtime.js').catch(e => { window.__armatureError = String(e && e.stack || e); });</script>`;

export interface PageRun { page: RunPage | null; load: LoadResult; errors: string[]; blocked: string[] }

/** Open a model's HTML page in the sandbox, let it draw a few frames, and adopt the scene it drew. */
export async function openHtml(harness: Harness, html: string, seed = 1): Promise<PageRun> {
  harness.server.put('/eval/three-capture.js', CAPTURE);
  const dir = `/e/${randomBytes(12).toString('hex')}`, file = `${dir}/index.html`;
  // The import map and the runtime go first in the document, before any script of the page's own.
  const at = /<head[^>]*>/i.exec(html), injected = at ? html.slice(0, at.index + at[0].length) + HEAD + html.slice(at.index + at[0].length) : HEAD + html;
  harness.server.put(file, injected, 'text/html; charset=utf-8');
  let page: RunPage | null = null;
  const failed = (error: string): PageRun => ({ page, load: { ok: false, error, ms: 0, objects: 0, cameras: [], autoCamera: false }, errors: page ? page.errors() : [], blocked: page ? page.blocked : [] });
  try {
    page = await openRunPage(harness.launched.browser, harness.server.origin, { seed, path: file });
    // The page's own frame loop runs only when the harness steps it; step until it has drawn a scene.
    const drew = await page.page.evaluate(async () => {
      const w = window as unknown as { __armatureSetClock(ms: number): void; __armatureStepFrame(): number; __armatureCaptured?: { best: unknown } };
      for (let i = 1; i <= 40; i++) {
        w.__armatureSetClock(i * 16.7); w.__armatureStepFrame();
        if (w.__armatureCaptured?.best && i >= 4) return true;
        await new Promise(r => setTimeout(r, 50));
      }
      return !!w.__armatureCaptured?.best;
    });
    if (!drew) return failed(page.errors()[0] ? `the page failed: ${page.errors()[0].split('\n')[0].slice(0, 300)}` : 'the page drew no three.js scene (nothing called renderer.render with a scene and a camera)');
    const load = await page.timed(20_000, 'adopt', seed);
    return { page, load, errors: page.errors(), blocked: page.blocked };
  } catch (e) { return failed(`the page could not be opened: ${String((e as Error).message ?? e).split('\n')[0].slice(0, 300)}`); }
  finally { harness.server.drop(file); }
}

/** The first complete HTML document in a model's reply (models wrap it in prose or a code fence). */
export function firstHtml(text: string): string | null {
  const fenced = /```(?:html)?\s*\n([\s\S]*?)```/i.exec(text);
  const body = fenced && /<html|<!doctype|<script/i.test(fenced[1]) ? fenced[1] : text;
  const start = body.search(/<!doctype html|<html/i);
  if (start < 0) return /<script[\s>]/i.test(body) ? body.trim() : null;
  const end = body.toLowerCase().lastIndexOf('</html>');
  return (end > start ? body.slice(start, end + 7) : body.slice(start)).trim();
}
