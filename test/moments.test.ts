// Which moments of what moves are shown to whoever judges it (src/page/moments.ts). Plain Node: the scene is a few joints and a clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { roundIn, tellingMoments } from '../src/page/moments.ts';

/** Two legs that swing with a round of so many seconds, on a body that goes on ahead. */
function goer(round: number, seconds: number, once = false): { scene: THREE.Scene; clock: { renderAt(t: number): void; duration(): number }; legs: THREE.Object3D[] } {
  const scene = new THREE.Scene(), body = new THREE.Group(), legs = [0, 1, 2, 3].map(i => { const b = new THREE.Bone(); b.name = `leg-${i}`; body.add(b); return b; }); body.name = 'body'; scene.add(body);
  return { scene, legs, clock: { duration: () => seconds, renderAt(t) { body.position.z = t; legs.forEach((b, i) => { b.rotation.x = once ? 1.2 * Math.min(1, Math.max(0, (t - i * 0.1) / seconds)) : 0.6 * Math.sin(2 * Math.PI * (t / round + i / 4)) + 0.2 * Math.sin(4 * Math.PI * (t / round + i / 4)); }); } } };
}
test('a stride is found whatever way it goes, and its moments follow one another through the whole of it', () => {
  for (const [round, seconds] of [[1.5, 9], [0.31, 6], [1.79, 12], [1, 6]] as const) {
    const g = goer(round, seconds), found = roundIn(g.scene, g.clock, Math.min(9, seconds)); assert.ok(found && Math.abs(found / round - 1) < 0.06, `${found} s and not ${round}`); const at = tellingMoments(g.scene, g.clock, 6, 9); assert.equal(at.length, 6); assert.equal(at[0], 0); assert.ok(at[5] <= Math.min(9, seconds), `${at}`);
    // Spread evenly over nine seconds, a stride of one and a half was shown six times at the same moment.
    const phase = at.map(t => (((t / round) % 1) + 1) % 1); phase.forEach((p, i) => assert.ok(Math.abs(p - i / 6) < 0.09 || (i === 0 && p > 0.95), `${round} s: moment ${i} is ${p.toFixed(2)} of a round on`)); if (seconds / round > 7) assert.ok(at[5] > 0.55 * Math.min(9, seconds), `the way is to be seen too: ${at}`);
  }
});
test('what is done once, or too seldom to be seen twice, is shown in even steps; what stands still is left alone', () => {
  const once = goer(1, 4, true); assert.equal(roundIn(once.scene, once.clock, 4), null); assert.deepEqual(tellingMoments(once.scene, once.clock, 4, 9), [0, 1, 2, 3]); const slow = goer(7, 9); assert.deepEqual(tellingMoments(slow.scene, slow.clock, 3, 9), [0, 3, 6]); const still = goer(1, 0); assert.deepEqual(tellingMoments(still.scene, still.clock, 3, 9), [0, 0, 0]);
});
