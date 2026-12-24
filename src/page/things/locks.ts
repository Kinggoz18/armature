// What a door is locked with: a key with its bow, its shank and its bit, or a flat one with teeth; several of them that hang from a ring, each as it swings;
// and the hole it goes into, in its plate.
import * as THREE from 'three';
import type { Job } from './job.ts';
import type { Bench } from './joined.ts';
import { madeOf } from './joined.ts';
import type { Maker } from './maker.ts';
import type { Stuff } from './stuff.ts';
import { at, circle, clamp, drum, mix, moved, OUT, rect, ring, slab, turn, turnAt, type V2, type V3 } from './mesh.ts';

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** One key that hangs down from the top of its bow, L long, its bit to the right. */
function key(m: Maker, M: THREE.Matrix4, L: number, old: boolean, s: Stuff, n: number): void {
  const tint = s.color.clone().multiplyScalar(0.82 + 0.3 * Math.abs(Math.sin(n * 2.7))), put = (p: Parameters<Maker['lay']>[0], X?: THREE.Matrix4): void => m.lay(p, s, X ? M.clone().multiply(X) : M, tint);
  if (old) { const r = 0.115 * L, w = 0.021 * L; put(ring(r, w, 26, 9, 0.8), at(0, -r - w, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1.12, 1, 0.94))); const y0 = -2 * r - 1.6 * w; put(turn([[0, 0], [w * 1.2, 0], [w * 1.9, 0.02 * L], [w * 1.1, 0.045 * L], [w * 1.75, 0.07 * L], [w * 1.05, 0.09 * L], [w, L + y0], [0, L + y0]].map(([a, b]) => [a, b] as V2), 14), at(0, y0, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI)));
    const b = 0.16 * L, h = 0.17 * L, k = n % 3, bit: V2[] = [[0, 0], [b * 0.42, 0], [b * 0.42, h * 0.16], [b * 0.62, h * 0.16], [b * 0.62, 0], [b, 0], [b, h * (0.34 + 0.06 * k)], [b * 0.7, h * (0.34 + 0.06 * k)], [b * 0.7, h * (0.56 + 0.05 * k)], [b, h * (0.56 + 0.05 * k)], [b, h], [0, h]]; put(moved(slab(bit, 0.042 * L, 0.004 * L, { both: true }), at(w * 0.6, -L + 0.03 * L, -0.021 * L))); return; }
  const r = 0.17 * L, t = 0.03 * L, head: V2[] = circle(r, 26).map(([x, y]) => [x * 1.04, y * 0.92 - r * 0.92] as V2); put(moved(slab(head, t, t * 0.2, { both: true, holes: [circle(r * 0.26, 14).map(([x, y]) => [x, y - r * 0.42] as V2)] }), at(0, 0, -t / 2)));
  const w = 0.062 * L, y0 = -1.72 * r, teeth: V2[] = [[-w, y0]], N = 7; for (let i = 0; i < N; i++) { const y = mix(y0 - 0.06 * L, -L * 0.95, i / (N - 1)), d = w * (0.35 + 0.62 * Math.abs(Math.sin((i + 1) * 2.1 + n * 1.7))); teeth.push([-w * 0.2 - d * 0.8, y + 0.022 * L], [-w * 0.2 - d * 0.35, y - 0.012 * L]); } teeth.push([-w * 0.2, -L], [w * 0.35, -L], [w, -L * 0.95], [w, y0]); put(moved(slab(teeth.reverse(), t * 0.66, t * 0.1, { both: true }), at(0, 0, -t * 0.33)));
}
/** { long, style: 'old' or 'flat' }: it lies along its own height, its bow up. */
export function doorkey(b: Bench): void { const { q, m, M, id } = b, S = [q.raw('size')].flat().filter(num).map(Math.abs), L = q.num('long', 0.005, 5, S.length ? Math.max(...S) : num(q.raw('height')) ? Math.abs(Number(q.raw('height'))) : m.size * 0.8), old = q.word('style', ['old', 'flat'], 'old') === 'old', s = madeOf(b, old ? 'iron' : 'brass'); for (const x of ['height', 'width', 'depth', 'thick', 'shape']) q.has(x); const c = m.carrier(id, M, false, () => key(m, at(0, L, 0), L, old, s, 1)); c.stuff = s; m.spot(id, new THREE.Vector3(0, L * 0.5, 0).applyMatrix4(M)); m.spot('handle', new THREE.Vector3(0, L * 0.88, 0).applyMatrix4(M)); m.spot('tip', new THREE.Vector3(0, 0, 0).applyMatrix4(M)); }
/** { width: of the ring, count, long: the keys, style }: the ring hangs, and the keys hang from its lowest part, turned this way and that. */
export function keyring(b: Bench): void {
  const { q, m, M, id } = b, S = [q.raw('size')].flat().filter(num).map(Math.abs), W = q.num('width', 0.005, 5, q.has('diameter') ? q.num('diameter', 0.005, 5, 0.05) : S[0] ?? m.size * 0.5), n = Math.round(q.num('count', 1, 40, 5)), L = q.num('long', 0.005, 5, W * 0.9), old = q.word('style', ['old', 'flat'], 'old') === 'old', wire = clamp(q.num('thick', 0.0003, 0.2, W * 0.05), W * 0.012, W * 0.12) / 2, s = madeOf(b, 'iron'), ks = q.has('keys') ? m.stuff(q.stuff('keys'), old ? 'iron' : 'brass') : s, R = W / 2 - wire, cy = L * 0.97 + R; for (const x of ['height', 'depth', 'shape', 'section', 'profile', 'wide']) q.has(x);
  const c = m.carrier(id, M, false, () => { m.lay(moved(ring(R, wire, 64, 12), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, cy, 0)), s, M); for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) - 0.5 : 0, f = u * Math.min(2.2, 0.24 * n), l = L * (0.8 + 0.2 * Math.abs(Math.sin(i * 1.9 + 1))), p: V3 = [Math.sin(f) * R, cy - Math.cos(f) * R + wire * 1.4 + 0.03 * l, 0.5 * wire * Math.sin(i * 2.4)]; key(m, M.clone().multiply(at(p[0], p[1], p[2])).multiply(turnAt(9 * Math.sin(i * 2.3), 66 * Math.sin(i * 1.7 + 0.6), (f * 180 * 0.22) / Math.PI + 6 * Math.sin(i * 3.1))), l, old, ks, i); } });
  c.stuff = s; m.spot(id, new THREE.Vector3(0, cy, 0).applyMatrix4(M)); m.spot('handle', new THREE.Vector3(0, cy + R, 0).applyMatrix4(M)); m.spot('tip', new THREE.Vector3(0, 0, 0).applyMatrix4(M));
}
/** The hole a key goes into, a round with a skirt, dark, in a plate that is screwed on; its size is that of the plate. */
export const keyhole = (j: Job): void => {
  const { m } = j, h = Math.max(j.w, j.h) * (j.w >= j.h ? 1.5 : 1), w = h * 0.56, s = j.fit('material', 'brass'), t = h * 0.045, dark = m.stuff('matt #0c0a09', 'matt'), r = h * 0.1, y = h * 0.07; j.out(slab(rect(w, h, w * 0.42), t, t * 0.4), s); j.out(moved(slab(circle(r, 26), t * 0.12, 0), at(0, y, t)), dark); j.out(moved(slab([[-r * 0.36, 0], [-r * 0.78, -h * 0.27], [r * 0.78, -h * 0.27], [r * 0.36, 0]].reverse() as V2[], t * 0.12, 0), at(0, y, t)), dark);
  for (const e of [1, -1]) j.out(moved(drum(h * 0.035, t * 0.3, t * 0.1, 14), OUT.clone().setPosition(0, e * h * 0.4, t)), s); m.spot('keyhole', new THREE.Vector3(0, y, t).applyMatrix4(j.s.m)); m.spot('lock', new THREE.Vector3(0, y, t).applyMatrix4(j.s.m));
};
