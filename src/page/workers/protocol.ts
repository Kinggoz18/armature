// What the page and its worker say to each other. Messages are
// data only: an operation's name from a fixed table, plain JSON and typed arrays. There is no way
// to send a function or a string of code, so a program cannot use the worker to run code.
export const WORKER_OPS = ['checksum'] as const;
export type WorkerOp = (typeof WORKER_OPS)[number];
export interface WorkerRequest { id: number; op: WorkerOp; payload: unknown }
export type WorkerReply = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
