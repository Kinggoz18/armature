// What is printed, engraved or enamelled on a made thing: scales and their numbers, clock faces, labels, badges, lettering, ornament.
// Drawn on a canvas at the size it is seen, laid on as a picture; everything round it (the ring, the hand, the glass) is made of metal and glass.
import * as THREE from 'three';
import type { V2 } from './mesh.ts';

type Ctx = CanvasRenderingContext2D;
export const FONTS: Record<string, string> = { serif: 'Georgia, "Times New Roman", serif', sans: '"Helvetica Neue", Helvetica, Arial, sans-serif', wide: '"Avenir Next", "Century Gothic", Futura, Verdana, sans-serif', type: '"American Typewriter", "Courier New", monospace', script: '"Snell Roundhand", "Brush Script MT", cursive' };
const hex = (c: THREE.Color) => `#${c.getHexString()}`;
/** A picture `w` by `h` pixels, drawn once. */
export function drawn(w: number, h: number, f: (g: Ctx, W: number, H: number) => void, srgb = true): THREE.CanvasTexture { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; f(g, w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export interface FaceOptions { paper: THREE.Color; ink: THREE.Color; accent: THREE.Color; font: string; /** What the scale runs from and to. */ from: number; to: number; /** How many steps have a number, and how many ticks lie between two. */ steps: number; ticks: number; /** Degrees from straight up, clockwise: where the scale begins and ends. */ start: number; end: number; numbers?: string[]; text?: string; sub?: string; red?: number }
const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
/** A round scale: a gauge, a clock, a compass, a meter. */
export function roundFace(o: FaceOptions, clock: '' | 'arabic' | 'roman' | 'bars'): THREE.CanvasTexture {
  return drawn(1024, 1024, (g, W) => {
    const M = W / 2, R = W * 0.49, pol = (deg: number, r: number): V2 => [M + Math.sin((deg * Math.PI) / 180) * r, M - Math.cos((deg * Math.PI) / 180) * r]; g.fillStyle = hex(o.paper); g.fillRect(0, 0, W, W);
    const v = g.createRadialGradient(M, M * 0.9, R * 0.2, M, M, R * 1.02); v.addColorStop(0, 'rgba(255,255,255,.05)'); v.addColorStop(0.8, 'rgba(0,0,0,.02)'); v.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = v; g.fillRect(0, 0, W, W);
    const ink = hex(o.ink), line = (deg: number, r0: number, r1: number, w: number, c = ink) => { const a = pol(deg, r0), b = pol(deg, r1); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
    if (clock) {
      for (let i = 0; i < 60; i++) line(i * 6, R * 0.9, R * (i % 5 ? 0.93 : 0.95), i % 5 ? 3 : 7); g.lineWidth = 2.5; g.strokeStyle = ink; for (const k of [0.9, 0.955]) { g.beginPath(); g.arc(M, M, R * k, 0, 7); g.stroke(); }
      for (let i = 0; i < 12; i++) { if (clock === 'bars') { line(i * 30, R * (i % 3 ? 0.76 : 0.68), R * 0.86, i % 3 ? 14 : 22); continue; } const p = pol(i * 30, R * 0.755); g.save(); g.translate(...p); if (clock === 'roman') g.rotate((i * 30 * Math.PI) / 180 + (i > 3 && i < 9 ? Math.PI : 0)); g.font = `${clock === 'roman' ? 'bold 88' : '600 116'}px ${o.font}`; g.fillText(clock === 'roman' ? ROMAN[i] : String(i || 12), 0, 4); g.restore(); }
    } else {
      const n = o.steps, span = o.end - o.start; if (o.red !== undefined) { g.strokeStyle = hex(o.accent); g.lineWidth = 26; g.beginPath(); g.arc(M, M, R * 0.86, ((o.start + span * o.red - 90) * Math.PI) / 180, ((o.end - 90) * Math.PI) / 180); g.stroke(); }
      g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.arc(M, M, R * 0.9, ((o.start - 90) * Math.PI) / 180, ((o.end - 90) * Math.PI) / 180); g.stroke();
      for (let i = 0; i <= n; i++) { const d = o.start + (span * i) / n; line(d, R * 0.79, R * 0.9, 8); const t = o.numbers?.[i] ?? (o.numbers ? '' : String(+(o.from + ((o.to - o.from) * i) / n).toPrecision(4))), p = pol(d, R * 0.665); if (!(i === n && Math.abs(span) >= 359)) { g.font = `600 ${n > 14 ? 58 : 80}px ${o.font}`; g.fillText(t, p[0], p[1] + 4); } if (i < n) for (let k = 1; k < o.ticks; k++) line(d + ((span / n) * k) / o.ticks, R * (k * 2 === o.ticks ? 0.82 : 0.845), R * 0.9, 3.5); }
    }
    if (o.text) { g.font = `600 58px ${o.font}`; g.fillText(o.text, M, clock ? M - R * 0.36 : M + R * 0.46); } if (o.sub) { g.font = `italic 38px ${FONTS.serif}`; g.fillText(o.sub, M, M + R * (clock ? 0.36 : 0.6)); }
  });
}
/** A straight scale behind glass: a radio's stations, a thermometer. */
export function longFace(o: FaceOptions, ratio: number, rows: string[]): THREE.CanvasTexture {
  const W = ratio >= 1 ? 2048 : 768, H = Math.round(W / ratio); return drawn(W, Math.min(2048, H), (g, w, h) => {
    g.fillStyle = hex(o.paper); g.fillRect(0, 0, w, h); const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,.35)'); v.addColorStop(0.2, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.12)'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = Math.max(1, rows.length), gap = h / (n + 0.35); rows.forEach((row, r) => { const y = gap * (r + 0.68), f = Math.min(gap * 0.34, w / 22), c = r % 2 ? hex(o.accent) : hex(o.ink); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = Math.max(2, h * 0.006); g.beginPath(); g.moveTo(w * 0.05, y); g.lineTo(w * 0.95, y); g.stroke(); const words = row.split(/\s+/).filter(Boolean); words.forEach((t, i) => { const x = w * (0.07 + (0.86 * (i + 0.5)) / words.length); g.font = `600 ${f}px ${o.font}`; g.fillText(t, x, y - f * 1.05); for (let k = -4; k <= 4; k++) { const q = x + (k * w * 0.86) / words.length / 9; g.lineWidth = k ? 2 : 5; g.beginPath(); g.moveTo(q, y); g.lineTo(q, y + f * (k ? 0.4 : 0.75)); g.stroke(); } }); });
  });
}
/** Lettering by itself, clear all round, or the same as a height for engraving. */
export function lettering(text: string, ratio: number, ink: string, font: string, o: { frame?: boolean; paper?: string; sub?: string; ornament?: boolean; weight?: string; round?: boolean } = {}): THREE.CanvasTexture {
  const W = ratio >= 1 ? 1536 : 768, H = Math.max(64, Math.round(W / ratio)); return drawn(W, Math.min(H, 1536), (g, w, h) => {
    const cut = () => { g.beginPath(); if (o.round) g.ellipse(w / 2, h / 2, w / 2 - 1, h / 2 - 1, 0, 0, 7); else g.rect(0, 0, w, h); }; if (o.paper) { g.fillStyle = o.paper; cut(); g.fill(); } g.fillStyle = ink; g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.frame) { const e = Math.min(w, h) * 0.055; for (const [k, l] of [[1, 0.018], [1.7, 0.007]]) { g.lineWidth = Math.min(w, h) * l; g.beginPath(); if (o.round) g.ellipse(w / 2, h / 2, w / 2 - e * k, h / 2 - e * k, 0, 0, 7); else g.rect(e * k, e * k, w - 2 * e * k, h - 2 * e * k); g.stroke(); } }
    const lines = text.split(/\n|\s*\/\s*/).filter(Boolean), all = o.sub ? lines.length + 0.55 : lines.length, room = h * (o.frame ? 0.62 : 0.9), top = (h - room) / 2 + (o.ornament ? h * 0.06 : 0), each = room / Math.max(1, all); lines.forEach((t, i) => { let f = each * (o.ornament ? 0.6 : 0.82); g.font = `${o.weight ?? 'bold'} ${f}px ${font}`; const wide = g.measureText(t).width, most = w * (o.frame ? 0.76 : 0.96); if (wide > most) { f *= most / wide; g.font = `${o.weight ?? 'bold'} ${f}px ${font}`; } g.fillText(t, w / 2, top + each * (i + 0.5) + f * 0.04); });
    if (o.sub) { let f = each * 0.3; g.font = `${f}px ${FONTS.sans}`; const wide = g.measureText(o.sub).width; if (wide > w * 0.7) { f *= (w * 0.7) / wide; g.font = `${f}px ${FONTS.sans}`; } g.fillText(o.sub, w / 2, top + each * (lines.length + 0.2)); } if (o.ornament) scrolls(g, w, h, Math.min(w, h) * 0.1);
  });
}
/** Scrolls and leaves in the corners and along the middle of the edges, as on a badge or a sewing machine. */
export function scrolls(g: Ctx, w: number, h: number, s: number): void {
  const curl = (x: number, y: number, a: number, k: number, flip: number) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k * flip); g.lineWidth = s * 0.1; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, q = t * 4.6 * Math.PI * 0.5, r = s * (1.15 - 0.95 * t); const px = s * 1.1 + r * Math.cos(Math.PI + q), py = -r * Math.sin(Math.PI + q) * 0.9; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); for (const [u, v0, r] of [[0.5, 0.75, 0.6], [1.5, 1.05, 0.2], [2.35, 0.7, -0.5]]) { g.save(); g.translate(s * u, s * v0); g.rotate(r); g.beginPath(); g.ellipse(0, 0, s * 0.42, s * 0.15, 0, 0, 7); g.fill(); g.restore(); } g.restore(); };
  const e = s * 1.5; for (const [x, y, a, f] of [[e, e, 0, 1], [w - e, e, Math.PI / 2, 1], [w - e, h - e, Math.PI, 1], [e, h - e, -Math.PI / 2, 1], [e, e, Math.PI / 2, -1], [w - e, e, Math.PI, -1], [w - e, h - e, -Math.PI / 2, -1], [e, h - e, 0, -1]] as const) curl(x, y, a, 1, f);
}
/** Marks round a ring or along a drum: ticks, and numbers at every so many. */
export function band(ratio: number, marks: string[], ink: string, paper: string | null, font: string, ticks = 5): THREE.CanvasTexture {
  const W = 4096, H = Math.max(32, Math.min(512, Math.round(W / ratio))); return drawn(W, H, (g, w, h) => { if (paper) { g.fillStyle = paper; g.fillRect(0, 0, w, h); } g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${h * 0.52}px ${font}`; const n = marks.length; marks.forEach((t, i) => { const x = (w * (i + 0.5)) / n; g.fillText(t, x, h * 0.36); for (let k = 0; k < ticks; k++) { g.lineWidth = Math.max(2, h * (k ? 0.025 : 0.05)); const q = x + (w * k) / n / ticks; g.beginPath(); g.moveTo(q % w, h); g.lineTo(q % w, h * (k ? 0.84 : 0.72)); g.stroke(); } }); });
}
