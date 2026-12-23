// A reference picture as it arrives from outside: a whole PNG of a size the harness reads (harness.ts, readReference), or a reason why not.
const HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const MOST_PNG = 4 * 2 ** 20;
/** The header chunk first, with a sane size, and the end chunk last: a cut-off file would be refused by every model it is later sent to. */
export function wholePng(b: Buffer): boolean {
  if (b.length < 67 || b.length > MOST_PNG || !b.subarray(0, 8).equals(HEAD) || b.toString('latin1', 12, 16) !== 'IHDR' || b.readUInt32BE(8) !== 13 || b.toString('latin1', b.length - 8, b.length - 4) !== 'IEND') return false;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20); return w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 16e6;
}
