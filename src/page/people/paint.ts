// What skin is like: one tone that is never one tone. Blood shows where it runs near the surface (nose, cheeks, ears, knuckles), lids and
// lips are darker, hollows glow red instead of going grey, a shaved jaw is cooler, sun leaves freckles and years leave spots. And light goes a
// little way into it, which is what tells skin from painted wood.
import * as THREE from 'three';
import { fbm } from '../geo/noise.ts';
import { mended } from '../mend.ts';
import { hueOf } from '../things/stuff.ts';
import { clamp, hump, mix, smooth, type Mesh, type Skin, type Turn, type V3 } from './field.ts';
import type { Bones } from './bones.ts';
import type { Features } from './head.ts';

export const TONES: Record<string, string> = { pale: '#f0d2c2', fair: '#eac2aa', light: '#e2b295', medium: '#d09d7a', olive: '#be9067', tan: '#aa7952', brown: '#83583f', dark: '#5e402f', deep: '#3e2a20' };
export type RGB = [number, number, number];
const KNOWN = new Map<string, RGB>();
/** A colour as it was given: a number, a colour, or words for one, which for cloth are those of cloth: "red" is no signal red. */
export const rgb = (c: THREE.ColorRepresentation): RGB => {
  if (typeof c !== 'string') { const k = new THREE.Color(c); return [k.r, k.g, k.b]; } const had = KNOWN.get(c); if (had) return [...had]; let k = hueOf(c); if (!k) { mended(`nobody here knows a colour "${c.slice(0, 30)}"; a plain grey is taken`); k = new THREE.Color('#8d8a84'); } const v: RGB = [k.r, k.g, k.b]; KNOWN.set(c, v); return [...v];
};
export const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const times = (a: RGB, k: number | RGB): RGB => (typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]]);
/** A skin by any words for one: 'medium brown', 'warm olive', 'dark-skinned', 'ivory'. The last word for a tone says which, a word before it lighter or darker by a step; a colour that no skin has (green, #3fb876) is meant as it is said, for a being of a tale. */
export function skinWord(x: string): string {
  const t = x.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim(); if (TONES[t] || /#|\b(?:green|blue|gr[ae]y|red|purple|violet|yellow|orange|teal|turquoise|silver|gold|stone|marble|bronze statue|lilac|lime)\b/.test(t)) return TONES[t] ?? x;
  const ORDER = ['pale', 'fair', 'light', 'medium', 'olive', 'tan', 'brown', 'dark', 'deep'], LIKE: [RegExp, string][] = [[/\b(?:white|peach\w*|cream\w*|pink\w*|rosy|caucasian|sun.?burn\w*)\b/g, 'fair'], [/\b(?:ivory|porcelain|milky|alabaster|pallid)\b/g, 'pale'], [/\b(?:beige|asian|wheat\w*|sand\w*)\b/g, 'light'], [/\b(?:golden|honey|amber|latin\w*|mediterranean)\b/g, 'medium'], [/\b(?:tanned|bronzed?|caramel|copper\w*|weathered|sun.?kissed)\b/g, 'tan'], [/\b(?:cinnamon|chestnut|cocoa)\b/g, 'brown'], [/\b(?:black|chocolate|mahogany|african)\b/g, 'dark'], [/\b(?:ebony|very dark|jet)\b/g, 'deep']];
  const w = LIKE.reduce((s, [r, to]) => s.replace(r, to), t).split(' ').filter(q => ORDER.includes(q)); if (!w.length) return x; const last = w.at(-1)!, before = w.length > 1 ? w[0] : null; if (!before || before === last) return TONES[last];
  // "Light brown" is a step lighter than brown, "medium brown" half of one, "dark brown" a step darker.
  const i = ORDER.indexOf(last), j = ORDER.indexOf(before), to = last === 'brown' ? { pale: 5, fair: 5, light: 5, medium: 5.5, tan: 5.5, olive: 5.5, dark: 7, deep: 8 }[before as 'light'] ?? 6 : (i + j) / 2, a = rgb(TONES[ORDER[Math.floor(to)]]), b = rgb(TONES[ORDER[Math.ceil(to)]]), c = new THREE.Color(...blend(a, b, to - Math.floor(to))); return `#${c.getHexString()}`;
}
export interface Tone { base: RGB; /** The same where blood shows through. */ warm: RGB; lip: RGB; /** 0 pale to 1 very dark. */ dark: number; hair: RGB; brow: RGB; stubble: number; freckles: number; spots: number; flush: number; makeup: { lips?: RGB; eyes?: RGB; cheeks?: RGB }; /** What is on the skin that does not belong there: soot, mud, flour; how much of it, 0 to 1. */ smudge?: { color: RGB; much: number } }
export function toneOf(base: THREE.ColorRepresentation, o: { hair: THREE.ColorRepresentation; brow?: RGB; stubble: number; freckles: number; age: number; flush?: number; lips?: THREE.ColorRepresentation; makeup?: { lips?: string; eyes?: string; cheeks?: string } }): Tone {
  const b = rgb(base), lum = 0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2], dark = clamp(1 - Math.sqrt(lum) / 0.8, 0, 1), warm = times(b, [mix(1.05, 1.02, dark), mix(0.62, 0.86, smooth(0.1, 0.55, dark)), mix(0.56, 0.84, smooth(0.1, 0.55, dark))]), m = o.makeup ?? {};
  return { base: b, warm, lip: o.lips ? rgb(o.lips) : blend(times(b, [mix(0.86, 0.8, dark), mix(0.44, 0.58, dark), mix(0.42, 0.6, dark)]), rgb('#a8483f'), mix(0.52, 0.16, dark)), dark, hair: rgb(o.hair), brow: o.brow ?? rgb(o.hair), stubble: o.stubble, freckles: o.freckles, spots: smooth(48, 80, o.age), flush: o.flush ?? 1, makeup: { ...(m.lips ? { lips: rgb(m.lips) } : {}), ...(m.eyes ? { eyes: rgb(m.eyes) } : {}), ...(m.cheeks ? { cheeks: rgb(m.cheeks) } : {}) } };
}
/** Darker in a hollow, and redder: light that gets out of a fold of skin has been through it. */
const hollow = (c: RGB, open: number, depth = 1): RGB => { const o = clamp(open, 0.02, 1); return [c[0] * o ** (0.55 * depth), c[1] * o ** (0.95 * depth), c[2] * o ** (1.05 * depth)]; };

/** The colours of a head's skin, in the millimetres it is made in. `grown` says how much hair grows at a place, whose shade shows through. */
export function paintHead(s: Skin, F: Features, t: Tone, grown: (p: V3, n: V3) => number, beard: (p: V3) => number, seed: number, brow = 0.4): Float32Array {
  const col = new Float32Array(s.pos.length), slow = fbm(seed + 3, 3), fine = fbm(seed + 11, 2), dots = fbm(seed + 29, 2), f = F.face, m = F.mouth, eh = F.X[1], tip = F.tip, wing = F.paintAt.wing, cheek = F.paintAt.cheek, chin = F.paintAt.chin, ear = F.earAt, young = f.child, lipMine = t.makeup.lips ?? t.lip, wet = rgb('#8c3a34'), old = smooth(40, 80, f.age), arcs = Array.from({ length: 9 }, (_, i) => F.browLine(i / 8, 1));
  for (let i = 0; i < s.pos.length; i += 3) {
    const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], ax = Math.abs(x), p: V3 = [x, y, z], n: V3 = [s.nor[i], s.nor[i + 1], s.nor[i + 2]], face = smooth(20, 50, z); let open = s.open[i / 3];
    const d = (a: V3, r: number) => hump(Math.sqrt((ax - Math.abs(a[0])) ** 2 + (y - a[1]) ** 2 + (z - a[2]) ** 2), r);
    // Blood near the surface.
    let red = 0.1 + 0.3 * d([0, tip[1], tip[2]], 13) + 0.24 * d(wing, 9) + (0.26 + 0.1 * young) * d(cheek, 21) + 0.12 * d(chin, 13) + 0.1 * face * hump(y - m.y - 8, 9) * hump(ax, 20); if (ax > ear[0] - 5) red += 0.36 * smooth(ear[0] - 4, ear[0] + 9, ax) * hump(y - ear[1], 38);
    red = clamp(red * t.flush * (1 + 0.5 * slow(x * 0.05, y * 0.05, z * 0.05)), 0, 0.8); let c = blend(t.base, t.warm, red); const tone = 1 + 0.055 * slow(x * 0.028, y * 0.028, z * 0.028 + 7) + 0.035 * fine(x * 0.16, y * 0.16, z * 0.16) + 0.045 * smooth(24, 60, y) * face; c = times(c, tone);
    if (t.makeup.cheeks) c = blend(c, t.makeup.cheeks, 0.4 * d([cheek[0] + 3, cheek[1] + 3, cheek[2]], 18));
    // Freckles across the nose and cheeks; the brown spots of old skin on the temples and brow.
    if (t.freckles > 0) { const v = dots(x * 0.62, y * 0.62, z * 0.62), k = face * (0.35 + 0.65 * hump(y + 18, 24)) * t.freckles; c = blend(c, times(t.base, [0.62, 0.42, 0.3]), 0.55 * k * smooth(0.16, 0.36, v)); } if (t.spots > 0.02) { const v = dots(x * 0.13 + 40, y * 0.13, z * 0.13); c = blend(c, times(t.base, [0.66, 0.5, 0.4]), 0.42 * t.spots * smooth(0.27, 0.4, v)); }
    // Round the eyes: thinner, darker, a little violet below; the edge of the upper lid carries the lashes' shade, the lower one is pink and wet.
    const e = F.eyes[x > 0 ? 1 : 0], ex = x - e.at[0], a = (e.tilt * Math.PI) / 180, u = ex * Math.cos(a) + (y - e.mid) * Math.sin(a), v = -ex * Math.sin(a) + (y - e.mid) * Math.cos(a), ring = Math.sqrt((ex / (eh + 4)) ** 2 + ((v + 1) / 13) ** 2);
    if (ring < 1.6 && z > e.at[2]) {
      const k = smooth(1.5, 0.75, ring) * (0.55 + 0.45 * old); c = blend(c, times(t.base, [0.86, 0.68, 0.7]), k * (v < -2 ? 0.2 : 0.16)); const uu = clamp(u, -eh, eh), hi = v - e.upper(uu), lo = e.lower(uu) - v, over = Math.abs(u) - eh;
      if (t.makeup.eyes && v > 0) c = blend(c, t.makeup.eyes, 0.62 * smooth(9.5, 3.5, hi) * smooth(3, -1, over)); if (over < 2.4) { const edge = smooth(2.4, 0, over); if (v > e.lower(uu) + 0.5) c = blend(c, blend(t.hair, [0.02, 0.012, 0.01], 0.55), (0.72 + 0.22 * f.woman * (1 - 0.4 * old)) * edge * smooth(mix(1.6, 2.1, f.woman), 0.3, Math.abs(hi - 0.1))); if (v < e.upper(uu) - 0.5) { c = blend(c, blend(t.warm, wet, 0.35), 0.62 * edge * smooth(1.3, 0.2, Math.abs(lo))); /* its edge looks up into the light, and from afar would be a bright wire round the eye */ c = times(c, mix(1, 0.5, edge * smooth(2.2, 0.4, Math.abs(lo)))); } }
      const inner = Math.hypot(x - (e.at[0] - e.side * (eh - 2)), y - e.mid + 0.4, (z - e.at[2] - 4) * 0.6); c = blend(c, blend(t.warm, rgb('#c0605a'), 0.45), 0.8 * smooth(3.4, 1.6, inner));
    }
    if (brow > 0 && z > 55 && y > 8 && y < 48) { let d2 = 1e9, at = 0; for (let k = 0; k < 8; k++) { const a = arcs[k], b = arcs[k + 1], ux = b[0] - a[0], uy = b[1] - a[1], h = clamp(((ax - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy), 0, 1), q = (ax - a[0] - ux * h) ** 2 + (y - a[1] - uy * h) ** 2; if (q < d2) { d2 = q; at = k + h; } } c = blend(c, t.brow, brow * (1 - 0.5 * smooth(4, 8, at)) * (0.6 + 0.4 * smooth(0, 1.6, at)) * smooth(4.2 - 0.32 * at, 0.8, Math.sqrt(d2))); }
    // Lips, by how near a place is to the flesh of either.
    if (y - m.y < 26 && y - m.y > -Math.max(26, m.open + 8) && ax < m.half + 6 && z > Math.min(60, m.z - 40)) {
      const du = F.lips.upper.d(x, y, z), dl = F.lips.lower.d(x, y, z), far = smooth(m.half + 1.8, m.half - 1.6, ax), k = smooth(1.2, 0.2, Math.min(du + 0.05, dl)) * far * smooth(-0.9, 0.5, y - m.end(clamp(x, -m.half, m.half))), lower = dl < du ? 1 : 0; /* the upper one is turned from the light and is the darker */ let l = times(lipMine, 0.8 + 0.3 * lower + 0.09 * fine(x * 0.9, y * 0.16, 3)); if (t.dark > 0.45 && lower && !t.makeup.lips) l = blend(l, times(t.warm, [1.35, 1.1, 1.15]), 0.4); c = blend(c, l, k * (t.makeup.lips ? 0.94 : mix(0.72, 0.88, Math.max(f.woman, f.child)) * mix(1, 0.8, old)));
      // Where the two meet is a line of shade.
      if (m.open <= 0.6) c = times(c, 1 - 0.45 * smooth(1.5, 0.2, Math.abs(y - m.line(x)[1])) * smooth(m.half + 1.5, m.half - 4, ax));
      // Inside an open mouth.
      if (m.open > 0.6 && ax < m.half * 0.98 && z < m.line(x)[2] - 3.4) { const q = m.line(x), lo2 = m.low(x), slack = 1.2 * smooth(1, 0.7, ax / m.half); if (y < q[1] + slack && y > lo2 - slack) { c = blend(c, times(wet, 0.42), smooth(q[2] - 3.4, q[2] - 6, z)); open *= 0.75; } }
    }
    // Nostrils go dark; a shaved chin, cropped hair and brows shade what is under them.
    c = times(c, 1 - 0.55 * hump(ax - F.paintAt.under[0] - 6.3, 3.6) * hump(y - F.paintAt.under[1] - 2.6, 3.2) * hump(z - F.paintAt.under[2] - 0.5, 6)); const b = beard(p); if (b > 0) { const cool = times(blend(c, t.hair, 0.45), [0.86, 0.93, 1.0]); c = blend(c, cool, b * (0.6 + 0.25 * dots(x * 1.6, y * 1.6, z * 1.6))); } const g = grown(p, n); if (g > 0) c = blend(c, times(t.hair, 0.8), g);
    if (t.smudge) { /* wiped across the brow, a cheek and the nose, thin where the skin was rubbed */ const v = 0.5 + 0.5 * slow(x * 0.034 + 9, y * 0.05, z * 0.03) + 0.3 * dots(x * 0.09, y * 0.16, z * 0.09), where = Math.max(0.75 * d([cheek[0] + 6, cheek[1] - 2, cheek[2]], 30), 0.7 * face * hump(y - 52, 24), 0.6 * d([0, tip[1] + 6, tip[2]], 17), 0.6 * d(chin, 19), 0.4 * smooth(20, -10, z)) * (x > 0 ? 1 : 0.72); c = blend(c, t.smudge.color, clamp(t.smudge.much * 1.15 * where * smooth(0.36, 0.78, v), 0, 0.86)); }
    c = hollow(c, mix(1, open, 0.96), mix(1, 0.52, face)); col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2];
  }
  return col;
}
/** The colours of the rest of the skin: warmer at the joints, paler inside the arms, a shade of its own on what the sun sees. */
export function paintBody(s: Skin, b: Bones, t: Tone, seed: number): Float32Array {
  const col = new Float32Array(s.pos.length), slow = fbm(seed + 3, 3), k = b.size.height, near = (p: V3, q: V3, r: number) => hump(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), r), warm: [V3, number, number][] = [...b.arms.flatMap(a => [[a.elbow, 0.026 * k, 0.32], [a.wrist, 0.03 * k, 0.12]] as [V3, number, number][]), ...b.legs.flatMap(l => [[l.knee, 0.036 * k, 0.32], [l.ankle, 0.03 * k, 0.2]] as [V3, number, number][])];
  for (let i = 0; i < s.pos.length; i += 3) {
    const p: V3 = [s.pos[i], s.pos[i + 1], s.pos[i + 2]], w = 1 / k; let red = 0.1; for (const [q, r, a] of warm) red += a * near(p, q, r); red = clamp(red * t.flush * (1 + 0.5 * slow(p[0] * 14 * w, p[1] * 14 * w, p[2] * 14 * w)), 0, 0.7); let c = blend(t.base, t.warm, red); c = times(c, 1 + 0.06 * slow(p[0] * 7 * w + 5, p[1] * 7 * w, p[2] * 7 * w)); if (t.smudge) c = blend(c, t.smudge.color, clamp(t.smudge.much * 0.7 * smooth(0.12, 0.5, slow(p[0] * 19 * w + 3, p[1] * 15 * w, p[2] * 19 * w)), 0, 0.7));
    c = hollow(c, mix(1, s.open[i / 3], 0.92)); col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2];
  }
  return col;
}

/** Places on the picture of a surface in metres, each triangle laid flat by the way it faces; points are only doubled where two ways meet. */
export function metric(m: Mesh, size = 1): Mesh {
  const n = m.pos.length / 3, id = new Int32Array(n * 3).fill(-1), from: number[] = [], uv: number[] = [], index = new Uint32Array(m.index.length); const P = m.pos, N = m.nor;
  for (let t = 0; t < m.index.length; t += 3) {
    let x = 0, y = 0, z = 0; for (let c = 0; c < 3; c++) { const v = 3 * m.index[t + c]; x += N[v]; y += N[v + 1]; z += N[v + 2]; } const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), w = az >= ax * 0.8 && az >= ay ? 2 : ax >= ay ? 0 : 1;
    for (let c = 0; c < 3; c++) { const v = m.index[t + c], q = 3 * v + w; if (id[q] < 0) { id[q] = from.length; from.push(v); uv.push((w === 0 ? P[3 * v + 2] : P[3 * v]) * size, (w === 1 ? P[3 * v + 2] : P[3 * v + 1]) * size); } index[t + c] = id[q]; }
  }
  const take = (a: Float32Array) => { const o = new Float32Array(from.length * 3); from.forEach((v, i) => { o[3 * i] = a[3 * v]; o[3 * i + 1] = a[3 * v + 1]; o[3 * i + 2] = a[3 * v + 2]; }); return o; }; return { pos: take(m.pos), nor: take(m.nor), col: take(m.col), uv: Float32Array.from(uv), index };
}
export function geometryOf(m: Mesh): THREE.BufferGeometry {
  // Every triangle runs the way its points face: what is seen from both sides is lit by the side that is turned to the light.
  const P = m.pos, N = m.nor, I = m.index; for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; if ((uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv ?? new Float32Array((m.pos.length / 3) * 2), 2)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); return g;
}
export const matrixOf = (T: Turn, at: V3, f = 1): THREE.Matrix4 => new THREE.Matrix4().makeBasis(new THREE.Vector3(...T[0]), new THREE.Vector3(...T[1]), new THREE.Vector3(...T[2])).scale(new THREE.Vector3(f, f, f)).setPosition(...at);

export const canvas = (n: number, h = n): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = n; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!]; };
export const tileable = (c: HTMLCanvasElement, tile: number, srgb: boolean): THREE.CanvasTexture => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const dice = (seed: number): (() => number) => { let x = (seed * 2654435761) >>> 0 || 1; return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296; };
const made = new Map<string, THREE.Texture>();
/** Drawn once for a page, whoever asks. */
export const once = <T extends THREE.Texture>(key: string, draw: () => T): T => { let t = made.get(key) as T | undefined; if (!t) made.set(key, (t = draw())); return t; };
/** Pores and the fine net of lines between them, as height. */
const pores = (): THREE.CanvasTexture => once('pores', () => {
  const N = 512, [c, g] = canvas(N), r = dice(77); g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, N, N); const blob = (x: number, y: number, a: number, b: number, w: number) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { if (x + dx < -12 || x + dx > N + 12 || y + dy < -12 || y + dy > N + 12) continue; g.beginPath(); g.ellipse(x + dx, y + dy, a, b, w, 0, 7); g.fill(); } };
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,40,40'},0.05)`; blob(r() * N, r() * N, 6 + 10 * r(), 4 + 7 * r(), 3 * r()); }
  g.lineWidth = 0.8; for (let i = 0; i < 2600; i++) { const x = r() * N, y = r() * N, a = (r() < 0.5 ? 0.6 : -0.7) + 0.5 * (r() - 0.5), l = 5 + 9 * r(); g.strokeStyle = 'rgba(40,40,40,0.13)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 3400; i++) { g.fillStyle = `rgba(20,20,20,${0.16 + 0.3 * r()})`; const s = 0.8 + 1.1 * r(); blob(r() * N, r() * N, s, s * 0.8, r() * 3); } return tileable(c, 0.045, false);
});
/** Skin that light goes a little way into: the edge between lit and unlit is broad and red, not a line. */
export function skinMaterial(dark: number, wet = 0): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: mix(0.54, 0.46, dark) - 0.14 * wet, bumpMap: pores(), bumpScale: 0.55, sheen: 0.22, sheenRoughness: 0.55, sheenColor: new THREE.Color(mix(1, 0.6, dark), mix(0.72, 0.45, dark), mix(0.6, 0.4, dark)), specularIntensity: 0.62, clearcoat: 0.08 + 0.3 * wet, clearcoatRoughness: 0.42 });
  const wrap = [0.26, 0.14, 0.095].map(v => (v * mix(1, 0.45, dark)).toFixed(3)).join(', '); m.onBeforeCompile = s => {
    const lit = THREE.ShaderChunk.lights_physical_pars_fragment, a = 'vec3 irradiance = dotNL * directLight.color;', b = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );'; if (!lit.includes(a) || !lit.includes(b)) return;
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', lit.replace(a, `${a} vec3 armWrap = vec3( ${wrap} ); vec3 armSoft = clamp( ( dot( geometryNormal, directLight.direction ) + armWrap ) / ( ( 1.0 + armWrap ) * ( 1.0 + 0.55 * armWrap ) ), 0.0, 1.0 ) * directLight.color;`).replace(b, 'reflectedLight.directDiffuse += armSoft * diffuseBRDF * ( 1.0 - F );'));
  }; m.customProgramCacheKey = () => `armature-skin ${wrap}`; return m;
}
