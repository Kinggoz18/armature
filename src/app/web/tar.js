// The parts of a tar file: what an Armature file is made of (src/app/pack.ts). The window uses it to send a scene's folder
// as one body, the app to write an Armature file, so the two cannot differ.
const text = new TextEncoder();

/** The 512 bytes that go before a file's own. Names are the short ones a scene's folder has: at most 100 bytes. */
export function tarHeader(name, size, seconds) {
  const b = new Uint8Array(512), n = text.encode(name); if (n.length > 100) throw new Error('the file name ' + name + ' is too long');
  const put = (at, s) => b.set(text.encode(s), at), octal = (at, width, v) => put(at, Math.max(0, Math.floor(v)).toString(8).padStart(width - 1, '0') + '\0');
  b.set(n, 0); octal(100, 8, 0o644); octal(108, 8, 0); octal(116, 8, 0); octal(124, 12, size); octal(136, 12, seconds || 0);
  put(148, '        '); put(156, '0'); put(257, 'ustar\0' + '00');
  put(148, b.reduce((sum, x) => sum + x, 0).toString(8).padStart(6, '0') + '\0 '); return b;
}
/** A file is filled up to a whole number of blocks, and two empty ones end the tar. */
export const tarPad = size => new Uint8Array((512 - (size % 512)) % 512);
export const TAR_END = new Uint8Array(1024);
