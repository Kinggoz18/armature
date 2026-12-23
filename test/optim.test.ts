// The in-house optimisers, held to a fixed pass line: the sphere and
// Rosenbrock minima within 1e-6, from seeded random starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cmaes, nelderMead, minimizeBox, bisect, crossing, rng, sphere, rosenbrock } from '../src/shared/optim.ts';

const starts = (n: number, seed: number) => { const r = rng(seed); return Array.from({ length: 5 }, () => Array.from({ length: n }, () => 4 * r() - 2)); };

test('CMA-ES reaches the sphere and Rosenbrock minima within 1e-6 at n = 2, 5 and 10', () => {
  for (const [name, f] of [['sphere', sphere], ['rosenbrock', rosenbrock]] as const)
    for (const n of [2, 5, 10]) starts(n, 7 * n).forEach((x0, k) => {
      const r = cmaes(f, x0, { sigma: 1, maxEvals: 200_000, target: 1e-6, seed: 100 + k });
      assert.ok(r.best <= 1e-6, `${name} n=${n} start ${k}: ${r.best} after ${r.evals}`);
    });
});

test('Nelder-Mead reaches the sphere and Rosenbrock minima within 1e-6 at n = 2 and 5', () => {
  for (const [name, f] of [['sphere', sphere], ['rosenbrock', rosenbrock]] as const)
    for (const n of [2, 5]) starts(n, 11 * n).forEach((x0, k) => {
      const r = nelderMead(f, x0, { maxEvals: 200_000, target: 1e-6 });
      assert.ok(r.best <= 1e-6, `${name} n=${n} start ${k}: ${r.best}`);
    });
});

test('the same seed gives the same search', () => {
  const a = cmaes(rosenbrock, [-1.2, 1, 0.5], { maxEvals: 3000, seed: 3, stopAtTarget: false });
  const b = cmaes(rosenbrock, [-1.2, 1, 0.5], { maxEvals: 3000, seed: 3, stopAtTarget: false });
  assert.deepEqual(a, b);
  const c = cmaes(rosenbrock, [-1.2, 1, 0.5], { maxEvals: 3000, seed: 4, stopAtTarget: false });
  assert.notDeepEqual(a.x, c.x);
});

test('the box search never evaluates outside [0, 1] and finds a minimum on the boundary', () => {
  let outside = 0;
  // Unconstrained minimum at (1.4, -0.3); in the box it is (1, 0).
  const f = (x: number[]) => { if (x.some(v => v < 0 || v > 1)) outside++; return (x[0] - 1.4) ** 2 + (x[1] + 0.3) ** 2; };
  const r = minimizeBox(f, [0.5, 0.5], { maxEvals: 400, seed: 1 });
  assert.equal(outside, 0);
  assert.ok(Math.abs(r.x[0] - 1) < 1e-3 && Math.abs(r.x[1]) < 1e-3, `x = ${r.x}`);
  assert.ok(r.evals <= 400);
});

test('the box search stops at its budget and at its target', () => {
  const f = (x: number[]) => rosenbrock(x.map(v => 4 * v - 2));
  const r = minimizeBox(f, [0.1, 0.9, 0.2], { maxEvals: 150, seed: 2 });
  assert.ok(r.evals <= 150, `${r.evals}`);
  const t = minimizeBox(x => (x[0] - 0.3) ** 2, [0.9], { maxEvals: 500, seed: 2, target: 1e-4 });
  assert.ok(t.best <= 1e-4 && t.evals < 500, `${t.best} after ${t.evals}`);
});

test('bisection finds the value of a monotonic function', () => {
  assert.ok(Math.abs(bisect(x => x * x, 2, 0, 4, true) - Math.SQRT2) < 1e-6);
  assert.ok(Math.abs(bisect(x => 1 / x, 0.25, 0.1, 10, false) - 4) < 1e-6);
});

test('where a rising measure is dear to take, a few places find what twenty halvings find, and what is out of reach is an end', () => {
  for (const f of [(x: number) => 1 / (1 + Math.exp(-(x - 3) * 0.9)), (x: number) => 1 / (1 + Math.exp(-(x + 7) * 3))]) {
    let n = 0; const had: [number, number][] = [], g = (x: number) => { n++; return f(x); }, found = [0.5, 0.25, 0.75].map(w => crossing(g, w, -12, 12, had)), want = [0.5, 0.25, 0.75].map(w => bisect(f, w, -12, 12, true, 20));
    found.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 0.02, `${x} for ${want[i]}`)); assert.ok(n <= 20, `${n} places for three`);
  }
  assert.equal(crossing(() => 0.2, 0.5, -12, 12), 12); assert.equal(crossing(() => 0.9, 0.5, -12, 12), -12);
});
