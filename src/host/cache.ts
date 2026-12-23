// The content cache on disk: `<work directory>/cache/<sha256>`.
// Only the host writes it. The page reads it with GET /cache/<hash> and hands a fresh result back
// through the page API; the host then names the entry itself, from the canonical text of the
// inputs, so a result can never be stored under a key the page chose.
//
// What this does not prove: the result is still computed in the page that ran the program, so a
// program that tampered with the harness's own code in its page could hand back a wrong result
// for its own inputs. Evaluation runs keep a work directory of their own, so that cannot cross runs.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { CACHE_MAX_BYTES, isCacheKey } from '../shared/cache.ts';

export const keyOf = (canonicalText: string) => createHash('sha256').update(canonicalText, 'utf8').digest('hex');
/** The canonical text is kept short enough to hash and log; inputs larger than this are not cached. */
const MAX_CANONICAL = 8 * 2 ** 20;
/** The whole folder may not grow past this. */
export const CACHE_DIR_BYTES = 2 * 2 ** 30;

export class ContentCache {
  readonly dir: string;
  /** Bytes held, counted once at the start and kept as entries are added. Nothing is evicted: a full cache refuses new entries. */
  private held = 0;
  readonly limit: number;
  constructor(dir: string, limit = CACHE_DIR_BYTES) {
    this.limit = limit; this.dir = path.resolve(dir); mkdirSync(this.dir, { recursive: true });
    for (const n of readdirSync(this.dir)) if (isCacheKey(n)) this.held += statSync(path.join(this.dir, n)).size;
  }
  private file(key: string): string { if (!isCacheKey(key)) throw new Error('not a cache key'); return path.join(this.dir, key); }
  has(key: string): boolean { return isCacheKey(key) && existsSync(this.file(key)); }
  get(key: string): Buffer | null { return this.has(key) ? readFileSync(this.file(key)) : null; }
  /** Store a result under the key of its inputs. Returns the key, or null when it is refused (and why). */
  put(canonicalText: string, bytes: Uint8Array): { key: string | null; refused?: string } {
    if (typeof canonicalText !== 'string' || !canonicalText.startsWith('{"inputs":') || canonicalText.length > MAX_CANONICAL) return { key: null, refused: 'the inputs are not a cache key text, or are too long' };
    if (!bytes.byteLength || bytes.byteLength > CACHE_MAX_BYTES) return { key: null, refused: `the result is ${bytes.byteLength} bytes; an entry is 1 byte to ${CACHE_MAX_BYTES / 2 ** 20} MB` };
    const key = keyOf(canonicalText), file = this.file(key);
    // The first result for a key stays: a later run cannot replace what earlier runs already read.
    if (existsSync(file)) return { key };
    if (this.held + bytes.byteLength > this.limit) return { key: null, refused: `the cache is full (${Math.round(this.limit / 2 ** 20)} MB); delete ${this.dir} to start again` };
    const tmp = path.join(this.dir, `.tmp-${randomBytes(6).toString('hex')}`);
    try { writeFileSync(tmp, bytes, { flag: 'wx' }); renameSync(tmp, file); this.held += bytes.byteLength; } catch (e) { rmSync(tmp, { force: true }); throw e; }
    return { key };
  }
  bytes(key: string): number { return this.has(key) ? statSync(this.file(key)).size : 0; }
}
