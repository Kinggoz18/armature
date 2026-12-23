// Reading PNG files without a dependency, for the sameness measure (M6): the harness writes 8-bit
// RGBA or RGB, non-interlaced files, which is all this reads.
import { inflateSync } from 'node:zlib';

export interface Image { width: number; height: number; channels: number; data: Uint8Array }
export function decodePng(file: Buffer): Image {
  if (file.length < 24 || file.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG file');
  let at = 8, width = 0, height = 0, depth = 0, colour = 0, interlace = 0;
  const idat: Buffer[] = [];
  while (at + 8 <= file.length) {
    const len = file.readUInt32BE(at), type = file.toString('ascii', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') { width = body.readUInt32BE(0); height = body.readUInt32BE(4); depth = body[8]; colour = body[9]; interlace = body[12]; }
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  const channels = colour === 6 ? 4 : colour === 2 ? 3 : 0;
  if (depth !== 8 || !channels || interlace) throw new Error('only 8-bit RGB or RGBA PNG files without interlacing are read');
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], row = y * (stride + 1) + 1, out = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? data[out + x - channels] : 0, b = y ? data[out + x - stride] : 0, c = x >= channels && y ? data[out + x - stride - channels] : 0;
      let pred = 0;
      if (filter === 1) pred = a; else if (filter === 2) pred = b; else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[out + x] = (raw[row + x] + pred) & 255;
    }
  }
  return { width, height, channels, data };
}

/** Brightness on a small grid, for comparing two pictures of different sizes. */
export function grid(img: Image, n = 32): Float64Array {
  const out = new Float64Array(n * n);
  // Each cell averages the pixels it covers, and always at least one: a picture smaller than the
  // grid would otherwise leave cells empty, and empty cells read as black.
  for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
    const x0 = Math.min(img.width - 1, Math.floor((cx * img.width) / n)), x1 = Math.max(x0 + 1, Math.min(img.width, Math.ceil(((cx + 1) * img.width) / n)));
    const y0 = Math.min(img.height - 1, Math.floor((cy * img.height) / n)), y1 = Math.max(y0 + 1, Math.min(img.height, Math.ceil(((cy + 1) * img.height) / n)));
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * img.width + x) * img.channels; sum += 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]; }
    out[cy * n + cx] = sum / ((x1 - x0) * (y1 - y0));
  }
  return out;
}
/** How alike two pictures are: the correlation of their brightness grids, from -1 to 1. A crude
 * measure: it sees layout and tone, not content. */
export function similarity(a: Image, b: Image): number {
  const x = grid(a), y = grid(b), n = x.length;
  let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx > 1e-9 && syy > 1e-9 ? sxy / Math.sqrt(sxx * syy) : 0;
}
