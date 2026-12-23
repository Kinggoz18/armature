// The page's side of the geo worker. A Minkowski sum cannot be
// interrupted once it starts, and a concave part can take minutes, so an exact round runs in a
// worker of its own that is ended when a step takes too long. Only data crosses, as with the bake worker.
import type { Arrays } from './manifold.ts';
import type { RoundExactJob } from './solids.ts';

// Taken before any program runs, so a program that replaces them changes nothing here.
// (Outside a page, where the host imports the SDK for its types and tables, there is no Worker and none is asked for.)
const RealWorker = typeof window !== 'undefined' ? window.Worker : undefined, later = globalThis.setTimeout.bind(globalThis) as unknown as (f: () => void, ms: number) => number, cancel = globalThis.clearTimeout.bind(globalThis) as unknown as (t: number) => void;
/** Each of the four Minkowski steps may take this long. */
export const STEP_MS = 10_000;

/** One exact round at a time, and a limit on how many a program may ask for: each starts a worker that loads the kernel. */
export const ROUNDS_MAX = 24;
let asked = 0, line: Promise<unknown> = Promise.resolve();
export function roundExactInWorker(job: RoundExactJob): Promise<Arrays> {
  if (++asked > ROUNDS_MAX) return Promise.reject(new Error(`geo.roundExact: a program may round ${ROUNDS_MAX} parts exactly; use geo.round or a bevelled geo.box for the rest`));
  const next = line.then(() => roundOne(job), () => roundOne(job)); line = next.catch(() => undefined); return next;
}
function roundOne(job: RoundExactJob): Promise<Arrays> {
  return new Promise((resolve, reject) => {
    if (!RealWorker) { reject(new Error('geo.roundExact: this page cannot start a worker')); return; }
    const w = new RealWorker('/runtime/geo.worker.js', { type: 'module', name: 'armature-geo' });
    let timer = 0;
    const stop = () => { cancel(timer); w.terminate(); };
    const wait = () => { cancel(timer); timer = later(() => { stop(); reject(new Error('roundExact: too slow for this part; use geo.round')); }, STEP_MS); };
    w.onmessage = e => {
      const m = e.data as { step?: number; ok?: boolean; error?: string; positions?: Float32Array; index?: Uint32Array };
      if (m.step) { wait(); return; }
      stop();
      if (m.ok && m.positions instanceof Float32Array && m.index instanceof Uint32Array) resolve({ positions: m.positions, index: m.index });
      else reject(new Error(String(m.error ?? 'geo.roundExact: the worker gave no result').slice(0, 300)));
    };
    w.onerror = e => { stop(); reject(new Error(`geo.roundExact: the worker failed: ${e.message || 'it could not start'}`)); };
    wait(); w.postMessage(job);
  });
}
