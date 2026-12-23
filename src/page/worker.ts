// Runs a named operation in the page's worker. One worker per
// page, started on first use. Only data crosses: see workers/protocol.ts.
import { WORKER_OPS, type WorkerOp, type WorkerReply } from './workers/protocol.ts';

// Taken before any program runs.
const RealWorker = window.Worker;
let worker: Worker | null = null, next = 1;
const pending = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();

function start(): Worker {
  const w = new RealWorker('/runtime/bake.worker.js', { type: 'module', name: 'armature-bake' });
  w.onmessage = e => { const r = e.data as WorkerReply, p = pending.get(r.id); if (!p) return; pending.delete(r.id); if (r.ok) p.resolve(r.result); else p.reject(new Error(r.error)); };
  w.onerror = e => { for (const p of pending.values()) p.reject(new Error(`the worker failed: ${e.message || 'it could not start'}`)); pending.clear(); worker = null; };
  return w;
}

export function inWorker<T>(op: WorkerOp, payload: unknown, transfer: Transferable[] = []): Promise<T> {
  if (!(WORKER_OPS as readonly string[]).includes(op)) return Promise.reject(new Error(`no such worker operation: ${String(op).slice(0, 40)}`));
  worker ??= start();
  const id = next++;
  return new Promise<T>((resolve, reject) => { pending.set(id, { resolve: resolve as (v: unknown) => void, reject }); worker!.postMessage({ id, op, payload }, transfer); });
}
