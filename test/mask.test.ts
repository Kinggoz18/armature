// The subject's outline in a picture with a plain background: found where it can be, and refused where it cannot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subjectMask } from '../src/shared/mask.ts';

const W = 100, H = 80;
const picture = (at: (x: number, y: number) => number[]) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([...at(x, y), 255], 4 * (y * W + x)); return d; };
const grey = [196, 195, 195], inside = (x: number, y: number) => Math.hypot(x - 50, y - 40) < 20;
test('a dark thing on a plain ground is its own shape, and what it closes in is ground', () => {
  const m = subjectMask(picture((x, y) => (inside(x, y) && Math.hypot(x - 50, y - 40) > 12 ? [40, 30, 30] : grey)), W, H)!;
  assert.equal(m[40 * W + 34], 1); assert.equal(m[40 * W + 50], 0); assert.equal(m[2 * W + 2], 0);
  assert.ok(Math.abs(m.reduce((s, v) => s + v, 0) - Math.PI * (400 - 144)) < 60);
});
test('no outline is given for a scene, or where a pale subject runs into the ground', () => {
  assert.equal(subjectMask(picture((x, y) => [x * 2, y * 3, 90]), W, H), null);
  assert.equal(subjectMask(picture(() => grey), W, H), null);
  assert.equal(subjectMask(picture((x, y) => (inside(x, y) ? [196 + (x - 50), 195 + (x - 50), 195 + (x - 50)] : grey)), W, H), null);
});
