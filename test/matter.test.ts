// What things are made of and where they are, for the words that move them. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tumble, swing } from '../src/page/things/tumbles.ts';
import { matterOf, pullIn, pullOf } from '../src/page/matter.ts';

const box = [-0.1, 0.1].flatMap(x => [0, 0.2].flatMap(y => [-0.1, 0.1].map(z => new THREE.Vector3(x, y, z)))), none = () => null;
const gone = (w: ReturnType<typeof tumble>): number => new THREE.Vector3().applyMatrix4(w!.at(w!.seconds, new THREE.Matrix4())).x;

test('what it is made of and where it is', () => {
  assert.deepEqual(['a rubber ball', 'ice-block', 'polished brass', 'oak', 'red'].map(w => matterOf(w)?.name ?? null), ['rubber', 'ice', 'steel', 'wood', null]);
  assert.equal(pullIn('A ball bounces on the moon.'), 1.62); assert.equal(pullIn('A ball bounces in a moonlit garden.'), 9.81); assert.equal(pullOf('mars'), 3.72);
});
test('the same push takes ice further than wood, v²/2μg', () => {
  const slide = (of: string) => gone(tumble('b', { kind: 'slides', speed: 1, far: undefined, towards: 'right' }, box, none, 9.81, matterOf(of)));
  assert.ok(slide('ice') > 3 * slide('wood'), `${slide('ice')} against ${slide('wood')}`);
  const far = tumble('b', { kind: 'slides', far: 2, towards: 'right' }, box, none, 9.81, matterOf('ice'))!; assert.ok(Math.abs(far.seconds - 0.4 - 1.6 - Math.sqrt((2 * 2) / (0.03 * 9.81))) < 0.01);
});
test('rubber bounces higher than wood and comes to rest; a fall is slower on the Moon', () => {
  const highest = (of: string) => { const w = tumble('b', { kind: 'bounces', high: 1, after: 0 }, box, none, 9.81, matterOf(of))!; assert.equal(w.loop, false); const T0 = Math.sqrt(2 / 9.81); let m = 0; for (let t = T0 + 0.01; t < 2.6 * T0; t += 0.005) m = Math.max(m, new THREE.Vector3().applyMatrix4(w.at(t, new THREE.Matrix4())).y); return m; };
  assert.ok(Math.abs(highest('rubber') - 0.64) < 0.02); assert.ok(Math.abs(highest('wood') - 0.16) < 0.02);
  const fall = (g: number) => tumble('b', { kind: 'falls', from: 1, after: 0, bounce: 0 }, box, none, g)!.seconds - 1.6;
  assert.ok(Math.abs(fall(1.62) - Math.sqrt(2 / 1.62)) < 0.01);
  assert.ok(Math.abs(swing({ swing: 5 }, new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 1, 0)).seconds - 2 * Math.PI * Math.sqrt(1 / 9.81)) < 0.01);
});
