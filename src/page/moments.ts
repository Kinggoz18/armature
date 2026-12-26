// Which moments of a scene to show somebody who is to say whether it moves as it should. Moments that are evenly spread can all fall on the same point of a stride: then a dog at full gallop looks like a toy that is
// pushed along, and was judged so. Where what moves comes round, each moment is a little further on in its round than the one before, and some rounds later, so that both are to be seen: the legs in their order, and the way.
import * as THREE from 'three';

interface Clock { renderAt(t: number): void; duration(): number }
/** How long the parts of a scene take to be turned again as they were, or null where they do not come round. Wherever something goes as a whole does not count: a stride is a stride at every place of the street. */
export function roundIn(scene: THREE.Scene, clock: Clock, long: number): number | null {
  const parts: THREE.Object3D[] = []; scene.traverse(o => { if (parts.length < 900 && ((o as THREE.Bone).isBone || o.name)) parts.push(o); }); const M = Math.max(48, Math.min(220, Math.round(long * 24))), dt = long / M, Q = Array.from({ length: M }, () => new Float32Array(4 * parts.length));
  const began = performance.now(); for (let i = 0; i < M; i++) { if (i === 8 && (performance.now() - began) * (M / 8) > 9000) { clock.renderAt(0); return null; } /* too heavy to be looked through */ clock.renderAt(i * dt); parts.forEach((o, k) => { const q = o.quaternion; Q[i].set([q.x, q.y, q.z, q.w], 4 * k); }); } clock.renderAt(0);
  const apart = (i: number, j: number, k: number): number => 2 * (1 - Math.min(1, Math.abs(Q[i][k] * Q[j][k] + Q[i][k + 1] * Q[j][k + 1] + Q[i][k + 2] * Q[j][k + 2] + Q[i][k + 3] * Q[j][k + 3]))), turning = parts.map((_, k) => 4 * k).filter(k => { let most = 0; for (let i = 1; i < M; i += 2) most = Math.max(most, apart(0, i, k)); return most > 4e-4; }).slice(0, 240); if (!turning.length) return null;
  const far: number[] = [0]; for (let L = 1; L <= Math.floor(M / 2); L++) { let sum = 0, n = 0; for (let i = 0; i + L < M; i += 2) { let d = 0; for (const k of turning) d += apart(i, i + L, k); sum += Math.sqrt(d / turning.length); n++; } far.push(sum / n); }
  const most = Math.max(...far), low = (L: number): number => { const a = far[L - 1], b = far[L], c = far[L + 1], bend = a - 2 * b + c; return L + (bend > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0); }; let away = false; for (let L = 2; L < far.length - 1; L++) { if (far[L] > 0.6 * most) away = true; if (!away || far[L] > 0.36 * most || far[L] > far[L - 1] || far[L] > far[L + 1]) continue;
    // The further apart two rounds are, the closer they tell how long one is.
    let one = low(L); for (let m = 2; ; m *= 2) { const near = Math.round(m * one); if (near + 2 >= far.length) return dt * one; let best = near; for (const k of [near - 1, near + 1]) if (far[k] < far[best]) best = k; one = low(best) / m; } }
  return null;
}
/** `n` moments of the first `most` seconds, in their order. */
export function tellingMoments(scene: THREE.Scene, clock: Clock, n: number, most: number): number[] {
  const long = Math.min(clock.duration(), most), evenly = Array.from({ length: n }, (_, i) => (long * i) / n); if (!(long > 0) || n < 3) return evenly; const round = roundIn(scene, clock, long); if (!round || round > 0.62 * long) return evenly;
  const on = round / n, rounds = Math.max(0, Math.floor((0.97 * long - (n - 1) * on) / ((n - 1) * round))); return Array.from({ length: n }, (_, i) => i * (rounds * round + on));
}
