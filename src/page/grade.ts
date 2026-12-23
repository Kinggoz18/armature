/** The last touch on a finished picture, in the colours of the screen: how strong its colours are and its contrast, as the CSS
 * filters saturate() and contrast() do it, so that a delivered page shows exactly what was measured. */
export interface Grade { saturation: number; contrast: number; /** White balance: how much each of red, green and blue is multiplied, before the rest. */ gain?: [number, number, number] }
export function gradePixels(rgba: Uint8Array, g: Grade): void {
  const s = g.saturation, c = g.contrast, R = [0.213, 0.715, 0.072], m = [0, 1, 2].map(i => R.map((v, k) => v * (1 - s) + (i === k ? s : 0))), k0 = 127.5 * (1 - c), [gr, gg, gb] = g.gain ?? [1, 1, 1];
  for (let i = 0; i < rgba.length; i += 4) { const r = Math.min(255, rgba[i] * gr), v = Math.min(255, rgba[i + 1] * gg), b = Math.min(255, rgba[i + 2] * gb); for (let k = 0; k < 3; k++) { const x = Math.max(0, Math.min(255, m[k][0] * r + m[k][1] * v + m[k][2] * b)); rgba[i + k] = Math.max(0, Math.min(255, Math.round(x * c + k0))); } }
}
/** The colour that comes out of a grade as `hex` (as near as the screen can). */
export function ungrade(hex: number, g: Grade): number {
  const v = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(x => (x - 127.5) / g.contrast + 127.5), s = 1 / g.saturation, R = [0.213, 0.715, 0.072], y = v.reduce((t, x, i) => t + x * R[i], 0);
  return v.map((x, i) => Math.max(0, Math.min(255, Math.round((y + (x - y) * s) / (g.gain?.[i] ?? 1))))).reduce((t, x) => (t << 8) | x, 0);
}
