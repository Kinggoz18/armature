// The page's worker: heavy work off the main thread. The baker
// (7.5) and the layer evaluator add their operations to the table below. It answers only
// operations named in the table, with data in and data out.
import { WORKER_OPS, type WorkerOp, type WorkerReply, type WorkerRequest } from './protocol.ts';

const OPS: Record<WorkerOp, (payload: unknown) => { result: unknown; transfer?: Transferable[] }> = {
  // Proves the round trip: the sum and count of a typed array, and the array doubled.
  checksum(payload) {
    const data = (payload as { data?: unknown })?.data;
    if (!(data instanceof Float32Array)) throw new Error('checksum: data must be a Float32Array');
    const doubled = new Float32Array(data.length); let sum = 0;
    for (let i = 0; i < data.length; i++) { sum += data[i]; doubled[i] = data[i] * 2; }
    return { result: { count: data.length, sum, doubled }, transfer: [doubled.buffer] };
  },
};

const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage(message: unknown, transfer?: Transferable[]): void };
scope.onmessage = e => {
  const m = e.data as Partial<WorkerRequest> | null, id = typeof m?.id === 'number' ? m.id : -1;
  const reply = (r: WorkerReply, transfer: Transferable[] = []) => scope.postMessage(r, transfer);
  if (!m || typeof m.op !== 'string' || !(WORKER_OPS as readonly string[]).includes(m.op)) { reply({ id, ok: false, error: `no such operation: ${String(m?.op).slice(0, 40)}` }); return; }
  try { const { result, transfer } = OPS[m.op as WorkerOp](m.payload); reply({ id, ok: true, result }, transfer); }
  catch (err) { reply({ id, ok: false, error: String((err as Error)?.message ?? err).slice(0, 300) }); }
};
