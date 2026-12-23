// The content cache's key. A program runs at least twice per
// revision, so anything expensive it triggers is stored by what went into it. The key is the
// SHA-256 of this canonical text: the operation, its inputs and the cache version, with object
// keys sorted so the same inputs always give the same text. Pure: runs in the page and on the host.

/** Raise when a cached operation's result changes for the same inputs: every old entry is then a miss. */
export const CACHE_VERSION = 1;
/** One entry may not be larger than this. */
export const CACHE_MAX_BYTES = 64 * 2 ** 20;

function stable(v: unknown, depth = 0): string {
  if (depth > 32) throw new Error('cache key: the inputs are nested too deeply');
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('cache key: an input is not a finite number'); return Object.is(v, -0) ? '0' : String(v); }
  if (ArrayBuffer.isView(v)) return `{"$${v.constructor.name}":[${Array.from(v as unknown as ArrayLike<number>, x => stable(x)).join(',')}]}`;
  if (Array.isArray(v)) return `[${v.map(x => stable(x, depth + 1)).join(',')}]`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(o[k], depth + 1)}`).join(',')}}`;
  }
  throw new Error(`cache key: an input of type ${typeof v} cannot be part of a key`);
}
/** The text that is hashed. `op` is a name from the harness, never from a program. */
export function canonical(op: string, inputs: unknown): string {
  if (!/^[a-z][a-z0-9.-]{0,63}$/.test(op)) throw new Error('cache key: the operation must be a short lowercase name');
  return `{"inputs":${stable(inputs)},"op":${JSON.stringify(op)},"v":${CACHE_VERSION}}`;
}
export const isCacheKey = (s: string) => /^[0-9a-f]{64}$/.test(s);

// SHA-256 in JavaScript, for the callers in the page that cannot wait for SubtleCrypto (the geometry
// helpers return at once). It gives the same digest, so the same key, as the host's and SubtleCrypto's.
const K = new Uint32Array(64);
{ let n = 0; for (let c = 2; n < 64; c++) { let prime = true; for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; } if (prime) K[n++] = (Math.cbrt(c) % 1) * 2 ** 32; } }
export function sha256Sync(text: string): string {
  const data = new TextEncoder().encode(text), bits = data.length * 8, padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6), view = new DataView(padded.buffer), w = new Uint32Array(64);
  padded.set(data); padded[data.length] = 0x80; view.setUint32(padded.length - 8, Math.floor(bits / 2 ** 32)); view.setUint32(padded.length - 4, bits >>> 0);
  const h = Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19), rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < padded.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(o + 4 * i);
    for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10))) >>> 0;
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return Array.from(h, x => x.toString(16).padStart(8, '0')).join('');
}
