// The page's side of the content cache. An expensive operation
// asks for its result by the hash of its inputs; on a miss it computes, and the result waits here
// until the host collects it through the page API and stores it. The page cannot write the cache.
import { canonical, sha256Sync, CACHE_MAX_BYTES } from '../shared/cache.ts';

// Taken before any program runs, so a program that replaces the globals does not change what is read or hashed.
// (An export served over plain http has no SubtleCrypto; it never hashes, so the lack is found only if something asks.)
// The host imports the SDK's types and tables too (src/host reads src/page/sdk.ts), where there is no window: nothing here runs there.
const inPage = typeof window !== 'undefined';
const realFetch = inPage ? window.fetch.bind(window) : fetch, subtle = globalThis.crypto?.subtle, RealXHR = inPage ? window.XMLHttpRequest : undefined;
const digest: SubtleCrypto['digest'] = subtle ? subtle.digest.bind(subtle) : () => Promise.reject(new Error('this page has no SubtleCrypto'));
const waiting = new Map<string, { canonical: string; bytes: Uint8Array }>();
const WAITING_MAX = 256 * 2 ** 20;
let waitingBytes = 0;
export const cacheStats = { hits: 0, misses: 0 };

async function sha256(text: string): Promise<string> {
  const d = new Uint8Array(await digest('SHA-256', new TextEncoder().encode(text)));
  let s = ''; for (const b of d) s += b.toString(16).padStart(2, '0'); return s;
}

/** The result of `op` on `inputs`: read from the cache, or computed and left for the host to store. */
export async function cached(op: string, inputs: unknown, compute: () => Uint8Array | Promise<Uint8Array>): Promise<{ bytes: Uint8Array; hit: boolean }> {
  const text = canonical(op, inputs), key = await sha256(text);
  const held = waiting.get(key); if (held) { cacheStats.hits++; return { bytes: held.bytes, hit: true }; }
  try {
    const r = await realFetch(`/cache/${key}`, { cache: 'no-store' });
    if (r.ok) { const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.byteLength) { cacheStats.hits++; return { bytes, hit: true }; } }
  } catch { /* a miss */ }
  const bytes = await compute();
  cacheStats.misses++;
  if (bytes.byteLength && bytes.byteLength <= CACHE_MAX_BYTES && waitingBytes + bytes.byteLength <= WAITING_MAX) { waiting.set(key, { canonical: text, bytes }); waitingBytes += bytes.byteLength; }
  return { bytes, hit: false };
}

// ---------- the same, for callers that cannot wait ----------
// The geometry helpers return their result at once (geo.sdf(...) is an ordinary call), so they
// cannot await a fetch or SubtleCrypto. This path hashes in JavaScript (shared/cache.ts) and reads with a
// synchronous request to the same read-only address; it gives the same keys as cached().
let reading = true;
/** An export has no harness behind it: nothing is read, and nothing waits to be collected. */
export function cacheOff(): void { reading = false; waiting.clear(); waitingBytes = 0; }
export function cachedSync(op: string, inputs: unknown, compute: () => Uint8Array): { bytes: Uint8Array; hit: boolean } {
  if (!reading || !RealXHR) return { bytes: compute(), hit: false };
  const text = canonical(op, inputs), key = sha256Sync(text);
  const held = waiting.get(key); if (held) { cacheStats.hits++; return { bytes: held.bytes, hit: true }; }
  try {
    const x = new RealXHR(); x.open('GET', `/cache/${key}`, false);
    // A synchronous request may not ask for an ArrayBuffer: read the bytes as one character each.
    x.overrideMimeType('text/plain; charset=x-user-defined'); x.send();
    if (x.status === 200 && x.responseText.length) { const t = x.responseText, bytes = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) bytes[i] = t.charCodeAt(i) & 0xff; cacheStats.hits++; return { bytes, hit: true }; }
  } catch { /* a miss */ }
  const bytes = compute();
  cacheStats.misses++;
  if (bytes.byteLength && bytes.byteLength <= CACHE_MAX_BYTES && waitingBytes + bytes.byteLength <= WAITING_MAX) { waiting.set(key, { canonical: text, bytes }); waitingBytes += bytes.byteLength; }
  return { bytes, hit: false };
}

/** Hand the waiting results to the host (as base64) and forget them. */
export function takeProduced(): { canonical: string; base64: string }[] {
  const out = [...waiting.values()].map(e => {
    let s = ''; for (let i = 0; i < e.bytes.length; i += 0x8000) s += String.fromCharCode(...e.bytes.subarray(i, i + 0x8000));
    return { canonical: e.canonical, base64: btoa(s) };
  });
  waiting.clear(); waitingBytes = 0;
  return out;
}
