// Bundling with esbuild: the page runtime (scripts/build-page.ts) and exports (src/host/export.ts)
// share the three-mesh-bvh patch (vendor/three-mesh-bvh-0.10.0-patch). The
// patched files replace the package's own, and a build fails if the originals have changed.
import type { Plugin } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './server.ts';

export function bvhPatch(): { plugin: Plugin; verify(): void } {
  const patchDir = path.join(ROOT, 'vendor/three-mesh-bvh-0.10.0-patch');
  const expected = new Map(readFileSync(path.join(patchDir, 'ORIGINAL-SHA256SUMS'), 'utf8').trim().split('\n')
    .map(line => { const [hash, file] = line.split(/\s+/); return [file, hash] as const; }));
  const patched = new Set<string>();
  const plugin: Plugin = {
    name: 'three-mesh-bvh-patch',
    setup(b) {
      b.onLoad({ filter: /three-mesh-bvh[\\/]src[\\/]core[\\/]cast[\\/]closestPointToGeometry(_indirect)?\.generated\.js$/ }, args => {
        const name = path.basename(args.path);
        const actual = createHash('sha256').update(readFileSync(args.path)).digest('hex');
        if (actual !== expected.get(name)) throw new Error(`three-mesh-bvh changed: ${name} no longer matches ORIGINAL-SHA256SUMS; review the patch before building`);
        patched.add(name);
        return { contents: readFileSync(path.join(patchDir, name), 'utf8'), loader: 'js', resolveDir: path.dirname(args.path) };
      });
    },
  };
  return { plugin, verify() { if (patched.size !== expected.size) throw new Error(`expected to patch ${expected.size} three-mesh-bvh files, patched ${patched.size}`); } };
}
