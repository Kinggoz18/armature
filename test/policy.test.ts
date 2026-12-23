// The dependency policy (AGENTS.md): every version is pinned exactly, the lockfile agrees with the
// manifest, and `npm run audit` fails on a vulnerability of any severity. The audit itself asks the
// npm registry, so it is a command (`npm run audit`, and part of `npm run check`), not a test:
// tests run with no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/host/server.ts';

const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string>; optionalDependencies?: unknown; peerDependencies?: unknown };
const lock = JSON.parse(readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')) as { lockfileVersion: number; packages: Record<string, { version?: string; resolved?: string; integrity?: string; link?: boolean; hasInstallScript?: boolean }> };

test('every dependency is pinned to one exact version, and the lockfile holds that version', () => {
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  assert.ok(Object.keys(all).length >= 10);
  for (const [name, version] of Object.entries(all)) {
    // No ranges, tags, addresses or git references: 1.2.3 or 1.2.3-pre.4 only.
    assert.match(version, /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/, `${name} is "${version}", not an exact version`);
    assert.equal(lock.packages[`node_modules/${name}`]?.version, version, `${name}: the lockfile does not hold ${version}`);
  }
  assert.equal(pkg.optionalDependencies, undefined); assert.equal(pkg.peerDependencies, undefined);
});

test('everything in the lockfile comes from the npm registry with an integrity hash', () => {
  assert.ok(lock.lockfileVersion >= 3);
  for (const [where, p] of Object.entries(lock.packages)) {
    if (!where || p.link) continue;
    assert.match(p.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, `${where} is resolved from ${p.resolved}`);
    assert.match(p.integrity ?? '', /^sha512-/, `${where} has no sha512 integrity`);
  }
});

test('the audit command fails on a vulnerability of any severity, and the check command runs it', () => {
  assert.equal(pkg.scripts.audit, 'npm audit --audit-level=low');
  assert.match(pkg.scripts.check, /npm run typecheck && npm run hygiene && npm test && npm run audit$/);
});

test('node_modules is a real folder, never a link (one was once checked out over it)', () => {
  assert.equal(lstatSync(path.join(ROOT, 'node_modules')).isSymbolicLink(), false);
  assert.match(readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^\/node_modules$/m);
});
