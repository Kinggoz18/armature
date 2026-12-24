// What a word said of the air means: nothing a program may write for it comes to nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { film, ofBubble } from '../src/page/film.ts';
import { flutter, fluttered } from '../src/page/flutter.ts';
import { fallsDown, froth, pool, strand, wetly } from '../src/page/froth.ts';
import { spray, sprayed } from '../src/page/spray.ts';

test('froth and what runs down are known by their kind, or by their name where the kind is only the nearest word there was', () => {
  assert.equal(wetly('foam', 'top'), 'froth'); assert.equal(wetly('steam', 'milk-foam'), 'froth'); assert.equal(wetly('steam', 'trickle'), 'run'); assert.equal(wetly('splash', 'overflow'), 'run'); assert.equal(wetly('drip', 'tap'), 'run');
  assert.equal(wetly('steam', 'kettle-steam'), null); assert.equal(wetly('smoke', 'chimney'), null); assert.equal(wetly('foam', 'wake'), null, 'the foam of a boat is on the sea'); assert.equal(wetly('splash', 'spray-left'), null); assert.equal(wetly('mist', 'flood'), 'pool'); assert.equal(wetly('splash', 'puddle'), 'pool');
});
test('one bubble is one, and bubbles are many', () => {
  assert.ok(ofBubble('bubble', 'soap')); assert.ok(ofBubble(undefined, 'soap-bubble')); assert.ok(!ofBubble('bubbles', 'bubbles')); assert.ok(!ofBubble('steam', 'kettle')); const b = film('x', { width: 1.2, height: 1.1 }, 4); b.geometry.computeBoundingBox(); const s = b.geometry.boundingBox!.getSize(new THREE.Vector3()); assert.ok(s.x > 1.1 && s.x < 1.35 && s.y > 1 && s.y < 1.25, `${s.x.toFixed(2)} by ${s.y.toFixed(2)}`);
});
test('what is poured, drips or ends lower than it began falls, and what a wheel throws up does not', () => {
  assert.ok(fallsDown('sand', 'sand-fall', [0, 0.6, 0], null)); assert.ok(fallsDown('splash', 'water', [0, 2.4, 0], [0, 0.9, 0])); assert.ok(!fallsDown('sand', 'spray', [0, 0.1, 0], null)); assert.ok(!fallsDown('snow', 'powder', [0, 0, 0], [2, 0, 0]));
  const f = spray('x', 'sand', { at: [0, 0.6, 0], width: 0.08, height: 0.35, thick: 0.5, falls: true }, 3), M = new THREE.Matrix4(), p = new THREE.Vector3(); let top = -9, low = 9; for (let i = 0; i < f.mesh.count; i++) { f.mesh.getMatrixAt(i, M); p.setFromMatrixPosition(M); top = Math.max(top, p.y); low = Math.min(low, p.y); } assert.ok(top < 0.05 && low < -0.3 && low > -0.45, `from ${top.toFixed(2)} to ${low.toFixed(2)}`);
});
test('the wind takes what flutters, and splinters, crumbs and flakes are what they are called', () => {
  assert.equal(sprayed('splinters'), 'earth'); assert.equal(sprayed('sawdust'), 'earth'); assert.equal(fluttered('leaves'), 'leaves'); const mean = (drift: number): number => { const f = flutter('x', 'leaves', { at: [0, 4, 0], width: 1, drift }, 5), M = new THREE.Matrix4(), p = new THREE.Vector3(); let x = 0; for (let i = 0; i < f.mesh.count; i++) { f.mesh.getMatrixAt(i, M); x += p.setFromMatrixPosition(M).x / f.mesh.count; } return x; }; assert.ok(mean(3) > mean(0) + 1, 'they are off to the right');
});
test('froth stands as high and as wide as was said, a strand ends in a drop and a pool lies flat', () => {
  const g = froth(0.28, 0.12, new THREE.Color('#fff'), 3); g.computeBoundingBox(); const s = g.boundingBox!.getSize(new THREE.Vector3()); assert.ok(s.x > 0.24 && s.x < 0.4 && s.y > 0.08 && s.y < 0.18, `${s.x.toFixed(2)} by ${s.y.toFixed(2)}`); assert.ok(g.index!.count / 3 < 45_000);
  const P: number[] = [], N: number[] = [], I: number[] = []; strand(P, N, I, Array.from({ length: 40 }, (_, i) => ({ p: [0, 0.4 - 0.01 * i, 0], n: [0, 0, 1] })), 0.02, 2); const at = (y: number): number => { let w = 0; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < 0.006) w = Math.max(w, Math.abs(P[i])); return w; }; assert.ok(at(0.025) > 1.2 * at(0.2), 'broader where the drop is'); assert.ok(P.every(Number.isFinite) && N.every(Number.isFinite)); const n = P.length; pool(P, N, I, [0, 0, 0], 0.3, 4); for (let i = n; i < P.length; i += 3) assert.ok(P[i + 1] >= 0 && P[i + 1] < 0.01);
});

test('smoke that is called rings is hoops, one beyond the other and wider', async () => {
  const { ofRings, smokeRings } = await import('../src/page/puffs.ts'); assert.ok(ofRings('smoke', 'smoke-rings') && ofRings('rings', 'puff') && !ofRings('smoke', 'pipe-smoke') && !ofRings('splash', 'ringPool'));
  const P = smokeRings({ at: [0, 0, 0], width: 0.4, height: 0.5, drift: 0.6 }, 3).getAttribute('position'), n = P.count / 4, of = (i: number): THREE.Box3 => { const b = new THREE.Box3(); for (let k = i * n; k < (i + 1) * n; k++) b.expandByPoint(new THREE.Vector3(P.getX(k), P.getY(k), P.getZ(k))); return b; }, first = of(0), last = of(3); assert.ok(last.min.y > first.max.y - 0.05 && last.getSize(new THREE.Vector3()).length() > 1.6 * first.getSize(new THREE.Vector3()).length());
});

test('what runs down is wound so that it is seen from outside, and draws together where it falls free', async () => {
  const { strand } = await import('../src/page/froth.ts'), P: number[] = [], N: number[] = [], I: number[] = [], line = Array.from({ length: 40 }, (_, i) => ({ p: [0, 1 - i * 0.02, 0] as [number, number, number], n: [0, 0, 1] as [number, number, number], ...(i > 15 && i < 34 ? { free: true } : {}) })); strand(P, N, I, line, 0.05, 4);
  const v = (i: number): THREE.Vector3 => new THREE.Vector3(P[3 * i], P[3 * i + 1], P[3 * i + 2]); let out = 0, all = 0; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]].map(v), n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.length() < 1e-9) continue; all++; if (n.dot(new THREE.Vector3(N[3 * I[k]], N[3 * I[k] + 1], N[3 * I[k] + 2])) > 0) out++; } assert.ok(out > 0.97 * all, `${out} of ${all}`);
  const wide = (i: number): number => Math.abs(P[3 * (i * 9 + 8)] - P[3 * i * 9]); assert.ok(wide(26) < 0.6 * wide(8), `${wide(26)} against ${wide(8)}`);
});
