// Bundles the page runtime into dist/page/runtime.js, and the page's workers into dist/page/bake.worker.js and geo.worker.js. three and its addons, Rapier and
// Manifold stay external and are resolved by the page's import map, so the runtime and
// the model's program share one copy of three. The patched three-mesh-bvh files
// (vendor/three-mesh-bvh-0.10.0-patch) replace the package's own,
// and the build fails if the package's originals have changed.
import { build } from 'esbuild';
import path from 'node:path';
import { bvhPatch } from '../src/host/bundle.ts';
import { doorsNoted } from '../src/host/doors.ts';
import { ROOT } from '../src/host/server.ts';

const patch = bvhPatch();
await build({
  entryPoints: [path.join(ROOT, 'src/page/runtime.ts')],
  outfile: path.join(ROOT, 'dist/page/runtime.js'),
  bundle: true, format: 'esm', platform: 'browser', target: 'chrome120',
  external: ['three', 'three/addons/*', 'rapier', 'manifold-3d'],
  sourcemap: 'linked', logLevel: 'warning',
  plugins: [patch.plugin, doorsNoted],
});
// The page's worker: a file of its own, with nothing external, since a worker has no import map.
await build({
  entryPoints: [path.join(ROOT, 'src/page/workers/bake.worker.ts')],
  outfile: path.join(ROOT, 'dist/page/bake.worker.js'),
  bundle: true, format: 'esm', platform: 'browser', target: 'chrome120',
  sourcemap: 'linked', logLevel: 'warning',
});
// The geo worker: Manifold is loaded by address at run time, so nothing is external here either.
await build({
  entryPoints: [path.join(ROOT, 'src/page/workers/geo.worker.ts')],
  outfile: path.join(ROOT, 'dist/page/geo.worker.js'),
  bundle: true, format: 'esm', platform: 'browser', target: 'chrome120',
  sourcemap: 'linked', logLevel: 'warning',
});
patch.verify();
