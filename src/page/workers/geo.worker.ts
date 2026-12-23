// The geo worker: one exact round per worker, ended by the page if a step
// takes too long. It accepts one message of numbers and typed arrays and runs no code it is sent.
// Manifold is loaded from the harness's own server by address: a worker has no import map.
import { initManifold, roundExact, type Factory } from '../geo/manifold.ts';

const scope = self as unknown as { location: { origin: string }; postMessage(m: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };
scope.onmessage = async e => {
  try {
    const d = e.data as { positions?: unknown; index?: unknown; radius?: unknown; segments?: unknown };
    if (!(d?.positions instanceof Float32Array) || !(d.index instanceof Uint32Array) || typeof d.radius !== 'number' || !(d.radius > 0) || !Number.isInteger(d.segments)) throw new Error('geo worker: the message is not a round job');
    // A variable, so the bundler leaves the import for the browser to resolve.
    const address = `${scope.location.origin}/vendor/manifold/manifold.js`;
    await initManifold(((await import(address)) as { default: Factory }).default);
    const out = roundExact({ positions: d.positions, index: d.index }, d.radius, d.segments as number, step => scope.postMessage({ step }));
    scope.postMessage({ ok: true, positions: out.positions, index: out.index }, [out.positions.buffer as ArrayBuffer, out.index.buffer as ArrayBuffer]);
  } catch (err) { scope.postMessage({ ok: false, error: String((err as Error)?.message ?? err).slice(0, 300) }); }
};
