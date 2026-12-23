// What some buildings carry and others do not: a clock on a tower, sails that turn in the wind, the legs that hold a tank, a store or a hut up
// off the ground. Any building may have them; none is of a kind because of them.
import * as THREE from 'three';
import { mix, paint, rgb, type Bench, type Paint, type V2, type V3 } from './bench.ts';
import { drawn, own } from './skins.ts';
import type { Paints } from './openings.ts';

/** The face of a clock: figures in black on enamel, or in gold on black, its hands at some hour of the day; a ring of stone holds it. Made about its middle, facing +z. */
export function clockFace(b: Bench, r: number, S: Paints, dark: boolean): void {
  const at = Math.floor(b.rnd() * 12), past = Math.floor(b.rnd() * 60), skin = own(`clock-${dark}-${at}-${past}`, () => new THREE.MeshStandardMaterial({ roughness: 0.45, map: drawn(768, 768, (g, w) => {
    const c = w / 2, ink = dark ? '#d9b45c' : '#17181a'; g.fillStyle = dark ? '#16191d' : '#f1ecdd'; g.fillRect(0, 0, w, w); g.translate(c, c); g.strokeStyle = ink; g.fillStyle = ink; for (const [q, l] of [[0.95, 6], [0.79, 3], [0.52, 2]]) { g.lineWidth = l; g.beginPath(); g.arc(0, 0, c * q, 0, 7); g.stroke(); } for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 60) * 2 * Math.PI); g.fillRect(-(i % 5 ? 2 : 5), -c * 0.94, i % 5 ? 4 : 10, c * (i % 5 ? 0.05 : 0.12)); g.restore(); }
    g.font = `600 ${Math.round(c * 0.21)}px Georgia, 'Times New Roman', serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { g.save(); g.rotate((i / 12) * 2 * Math.PI); g.translate(0, -c * 0.66); g.scale(0.8, 1); g.fillText(t, 0, 0); g.restore(); });
    const hand = (a: number, l: number, t: number) => { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-t, c * 0.14); g.lineTo(-t * 0.7, -c * l * 0.7); g.lineTo(-t * 1.7, -c * l * 0.76); g.lineTo(0, -c * l); g.lineTo(t * 1.7, -c * l * 0.76); g.lineTo(t * 0.7, -c * l * 0.7); g.lineTo(t, c * 0.14); g.fill(); g.restore(); }; hand(((at + past / 60) / 12) * 2 * Math.PI, 0.5, 12); hand((past / 60) * 2 * Math.PI, 0.8, 8); g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
  }) }));
  const n = 40, round = (q: number, z: number): V3[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.2832) * q, Math.sin((i / n) * 6.2832) * q, z]), p = round(r, 0.05), P: Paint = { skin, c: [1, 1, 1], vary: 0 }, bag = b.bag(skin), v = p.map(q => b.vert(P, bag, q[0], q[1], q[2], 0, 0, 1, 0.5 + q[0] / r / 2, 0.5 + q[1] / r / 2)); for (let i = 1; i + 1 < n; i++) bag.i.push(v[0], v[i], v[i + 1]);
  b.sweep(S.stone, [[r * 0.22, 0], [r * 0.22, 0.05], [r * 0.14, 0.11], [r * 0.05, 0.1], [0, 0.05], [0, 0]], round(r, 0), { closed: true, up: [0, 0, 1], crease: 30 });
}

/** Sails on a shaft that leans back a little: long stocks through a hub, a lattice behind each, cloth spread on some of it. Made about the hub, facing +z. */
export function sailsOn(b: Bench, o: { count: number; span: number; cloth: number; color: Paint; S: Paints }): void {
  const L = o.span / 2, W: Paint = { skin: 'painted', c: o.S.trim.c, vary: 0.05, grime: 0.12 }, lath: Paint = { skin: 'bare', c: mix(o.S.trim.c, rgb('#8b7a63'), 0.4), vary: 0.15 }, wide = L * 0.21, tilt = Array.from({ length: o.count }, (_, i) => (i / o.count) * 360 + 24);
  b.within({ pitch: -7 }, () => {
    b.lathe(o.S.iron, [[0.1, -1.6], [0.17, -0.3], [0.3, -0.24], [0.3, 0.2], [0.22, 0.26], [0.13, 0.5], [0, 0.52]], { axis: [0, 0, 1], seg: 18 });
    for (const a of tilt) b.within({ roll: a }, () => b.within({ z: 0.02 }, () => {
      b.beam(W, [0, 0.12, 0], [0, L * 0.62, 0], 0.2, 0.2, { r: 0.02, up: [0, 0, 1] }); b.beam(W, [0, L * 0.4, 0.13], [0, L, 0.13], 0.12, 0.1, { r: 0.012, up: [0, 0, 1] });
      const y0 = L * 0.17, n = Math.max(6, Math.round((L - y0) / 0.42)); for (let i = 0; i <= n; i++) { const y = y0 + ((L - y0) * i) / n, turn = 0.24 * (1 - i / n) + 0.04; b.beam(lath, [-0.16, y, 0.06], [wide, y, 0.06 - wide * turn], 0.035, 0.03, { r: 0.004, up: [0, 0, 1] }); } for (const e of [0.34, 0.67, 1]) b.beam(lath, [wide * e, y0, 0.055 - wide * e * 0.28], [wide * e, L, 0.055 - wide * e * 0.04], 0.035, 0.03, { r: 0.004, up: [0, 0, 1] }); b.beam(lath, [-0.16, y0, 0.06], [-0.16, L, 0.06], 0.05, 0.03, { r: 0.004, up: [0, 0, 1] });
      if (o.cloth > 0.03) { const y1 = y0 + (L - y0) * o.cloth; b.grid({ ...o.color, skin: 'linen' }, 5, 14, (u, v) => { const y = y1 + (y0 - y1) * (1 - v) , t = (y - y0) / (L - y0), turn = 0.24 * (1 - t) + 0.04; return [0.03 + (wide - 0.05) * u, y, 0.15 - wide * u * turn + 0.06 * Math.sin(u * 3.1416) * (0.55 + 0.45 * Math.sin(v * 9 + a))]; }, { both: true }); }
    }));
  });
}

/** A wheel that water turns: two rims on spokes, boards between them that catch it, an axle into the wall. Made about its axle, which runs along z, in front of a wall at z = 0. */
export function waterWheel(b: Bench, r: number, wide: number, S: Paints): void {
  const W: Paint = { skin: 'bare', c: mix(S.timber.c, rgb('#5a4a38'), 0.6), vary: 0.16, grime: 0.25 }, wet: Paint = { ...W, c: mix(W.c, rgb('#2f3a2a'), 0.35), grime: 0.45 }, n = Math.max(12, Math.round((2 * Math.PI * r) / 0.62)), z0 = 0.32, spokes = r > 1.6 ? 8 : 6, depth = Math.min(0.5, r * 0.22), at = (a: number, q: number, z: number): V3 => [Math.cos(a) * q, Math.sin(a) * q, z];
  b.lathe(S.iron, [[0.09, -0.5], [0.09, z0 + wide + 0.25], [0.05, z0 + wide + 0.27], [0, z0 + wide + 0.27]], { axis: [0, 0, 1], seg: 14 }); b.lathe(W, [[0.24, z0 - 0.06], [0.24, z0 + wide + 0.06], [0.09, z0 + wide + 0.08]], { axis: [0, 0, 1], seg: 8 });
  for (const z of [z0, z0 + wide]) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, e = ((i + 1) / n) * 6.2832; b.beam(Math.sin(a) < -0.3 ? wet : W, at(a, r - depth / 2, z), at(e, r - depth / 2, z), 0.07, depth, { r: 0.006, up: at((a + e) / 2, 1, 0), over: 0.012 }); } for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.2832 + 0.2; b.beam(W, at(a, 0.16, z), at(a, r - depth, z), 0.08, 0.12, { r: 0.008, up: [0, 0, 1] }); } }
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832, p = at(a, r - depth * 0.55, z0 + wide / 2); b.within({ x: p[0], y: p[1], z: p[2], roll: (a * 180) / Math.PI + 14 }, () => b.box(Math.sin(a) < -0.3 ? wet : W, 0, 0, 0, depth * 1.05, 0.035, wide + 0.05, { r: 0.004, grain: 2 })); }
}

/** Legs under a floor: posts that spread towards the ground, tied by rails and braces crosswise, on stones; a ladder to the door. `line` is the plan at the floor, anticlockwise. */
export function legsUnder(b: Bench, o: { /** Where they stand. */ line: V2[]; /** The outline of the floor they carry. */ plate: V2[]; up: number; made: 'wood' | 'steel' | 'stone'; paint: Paint; S: Paints; floor: Paint; ground: (x: number, z: number) => number; ladder: { x: number; z: number; yaw: number } | null }): void {
  const { line, up, made, paint: P } = o, t = made === 'stone' ? Math.min(0.7, 0.3 + up * 0.05) : made === 'steel' ? 0.14 + up * 0.006 : 0.19 + up * 0.006, spread = made === 'stone' ? 0 : 0.055, n = line.length, cx = line.reduce((s, p) => s + p[0], 0) / n, cz = line.reduce((s, p) => s + p[1], 0) / n, at = (i: number, y: number): V3 => { const p = line[((i % n) + n) % n], k = 0.93 + spread * (1 - y / up) * Math.min(1.6, up / 5); return [cx + (p[0] - cx) * k, y, cz + (p[1] - cz) * k]; }, foot = (i: number): V3 => { const p = at(i, 0), y = o.ground(p[0], p[2]); return [p[0], y - 0.15, p[2]]; };
  const rise = Math.max(1, Math.round(up / 3.4)), rod = made === 'steel' ? 0.03 : 0.09; for (let i = 0; i < n; i++) {
    const a = foot(i), c = at(i, up - 0.16); if (made === 'steel') b.tube(P, [a, c], t * 0.55, { sides: 12 }); else b.beam(P, a, c, t, t, { r: made === 'stone' ? 0.03 : 0.014 }); b.box({ ...o.S.stone, vary: 0.1 }, a[0], a[1] + 0.2, a[2], t * 2.3, 0.3, t * 2.3, { r: 0.03 }); if (made === 'stone') continue;
    for (let k = 0; k < rise; k++) { const y0 = k ? (up * k) / rise : 0.5, y1 = (up * (k + 1)) / rise - (k === rise - 1 ? 0.25 : 0), A = at(i, y0), B = at(i + 1, y1), C = at(i + 1, y0), D = at(i, y1); if (made === 'steel') { b.tube(P, [A, B], rod * 0.5, { sides: 6 }); b.tube(P, [C, D], rod * 0.5, { sides: 6 }); } else { b.beam(P, A, B, 0.06, rod, { r: 0.006 }); b.beam(P, C, D, 0.06, rod, { r: 0.006 }); } if (k) b.beam(P, at(i, y0), at(i + 1, y0), made === 'steel' ? 0.09 : 0.12, made === 'steel' ? 0.12 : 0.16, { r: 0.008, over: 0.03 }); }
    b.beam(P, at(i, up - 0.18), at(i + 1, up - 0.18), t * 0.9, 0.26, { r: 0.012, over: t * 0.4 });
  }
  // The floor they carry, a little wider than what stands on it.
  b.within(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, up - 0.06, 0), () => b.slab(o.floor, o.plate.map(p => [cx + (p[0] - cx) * 1.06, -(cz + (p[1] - cz) * 1.06)] as V2), -0.05, 0.05, { back: true, r: 0.01 }));
  if (!o.ladder || up > 14) return; const l = o.ladder, Q: Paint = made === 'steel' ? P : { skin: 'bare', c: made === 'stone' ? rgb('#8b735a') : mix(P.c, rgb('#8b735a'), 0.4), vary: 0.12 };
  b.within({ x: l.x, y: 0, z: l.z, yaw: l.yaw }, () => {
    // Up to a low floor people walk, on open treads between two strings with a rail to hold; up to a high one they climb.
    if (up <= 4.2) {
      const run = up * 1.05, foot = o.ground(l.x + run * Math.sin((l.yaw * Math.PI) / 180), l.z + run * Math.cos((l.yaw * Math.PI) / 180)), H = up - foot, m = Math.max(2, Math.round(H / 0.2)), w = 1.1;
      for (const s of [-1, 1]) { b.beam(Q, [s * (w / 2), foot - 0.06, run], [s * (w / 2), up - 0.12, 0], 0.05, 0.24, { r: 0.006 }); b.beam(Q, [s * (w / 2 + 0.03), foot + 0.92, run - 0.02], [s * (w / 2 + 0.03), up + 0.9, 0.02], 0.05, 0.07, { r: 0.01, over: 0.06 }); for (const t of [0.04, 0.5, 0.97]) b.box(Q, s * (w / 2 + 0.03), foot + H * (1 - t) + 0.42, run * t, 0.07, 1.0, 0.07, { r: 0.008, grain: 1 }); }
      for (let i = 0; i < m; i++) { const t = (i + 0.5) / m; b.box({ ...Q, vary: 0.2 }, 0, foot + (H * i) / m + (i ? 0 : 0.03), run * (1 - t) + run / m / 2, w - 0.05, 0.045, run / m + 0.03, { r: 0.006, grain: 0 }); } return;
    }
    const g = o.ground(l.x, l.z), H = up - g, out = Math.min(1.4, H * 0.16), m = Math.round(H / 0.29); for (const s of [-1, 1]) b.beam(Q, [s * 0.22, g - 0.05, out], [s * 0.22, up + 0.75, -0.02], 0.045, 0.075, { r: 0.006 }); for (let i = 1; i < m; i++) { const k = i / m; b.tube(Q, [[-0.22, g + H * k, out * (1 - k)], [0.22, g + H * k, out * (1 - k)]], 0.018, { sides: 7 }); }
  });
}
/** Under a roof of glass things are grown: a path down the middle, slatted staging on both sides with pots on it and boxes under it, and what is taller standing behind. */
export function growing(b: Bench, W: number, D: number, y: number, h: number): void {
  const bed: Paint = { skin: 'gravel', c: rgb('#9c9384'), vary: 0 }, flag: Paint = { skin: 'dressed', c: rgb('#aaa392'), vary: 0.1, grime: 0.2 }, wood: Paint = { skin: 'bare', c: rgb('#a28c6e'), vary: 0.16 }, clay = paint('clay', '#b06a49', { vary: 0.18, grime: 0.15 }), leaves = ['#4d7340', '#6b8a45', '#3f6a4a', '#86a05a', '#5d7d3a'].map(rgb), petals = ['#c8504a', '#e0b23c', '#e7e0d2', '#b56aa8'].map(rgb), path = Math.min(1.2, W * 0.24), wide = Math.min(1.15, (W - path) / 2 - 0.2);
  b.grid(bed, 2, 2, (u, v) => [(u - 0.5) * W, y + 0.004, (0.5 - v) * D], { uv: (u, v) => [u * W, v * D] }); const n = Math.max(2, Math.round(D / 0.64)); for (let i = 0; i < n; i++) b.box(flag, b.any(-0.015, 0.015), y + 0.014, ((i + 0.5) / n - 0.5) * D, path, 0.03, D / n - 0.028, { r: 0.008 });
  const plant = (x: number, y0: number, z: number, tall: number) => {
    const r = Math.min(0.17, 0.045 + tall * 0.13), ph = r * 1.75, C = b.pick(leaves), G: Paint = { skin: 'leaf', c: C, vary: 0.24 }, kind = Math.floor(b.rnd() * 3); b.lathe(clay, [[0, 0], [r * 0.7, 0], [r * 0.95, ph * 0.8], [r * 1.07, ph * 0.81], [r * 1.07, ph], [r * 0.92, ph], [r * 0.88, ph * 0.9], [0, ph * 0.9]], { at: [x, y0, z], seg: 13 }); const o: V3 = [x, y0 + ph * 0.9, z], H = tall - ph;
    if (kind === 0) for (let i = 0; i < 13; i++) { const a = i * 2.4, e = b.any(0.35, 0.85) * H; b.blade(G, o, [x + Math.cos(a) * e, o[1] + H * b.any(0.55, 1), z + Math.sin(a) * e], 0.03 + tall * 0.03, { bend: [0, H * 0.22, 0], full: 0.35 }); }
    else { const m = kind === 1 ? 20 : 15; b.tube({ skin: 'leaf', c: mix(C, rgb('#6a5236'), 0.5) }, [o, [x + b.any(-0.02, 0.02), o[1] + H * 0.8, z]], 0.006 + tall * 0.004, { sides: 5 }); for (let i = 0; i < m; i++) { const t = 0.2 + (0.8 * i) / m, a = i * 2.4, e = (0.14 + 0.24 * Math.sin(t * 3)) * H * 0.75, p: V3 = [x, o[1] + H * t * 0.85, z], q: V3 = [x + Math.cos(a) * e, p[1] + H * b.any(0.02, 0.16), z + Math.sin(a) * e]; b.blade(G, p, q, e * (kind === 1 ? 0.62 : 0.4), { bend: [0, H * 0.06, 0], full: 0.5 }); if (kind === 1 && i % 4 === 3) { const F: Paint = { skin: 'petal', c: b.pick(petals), vary: 0.15 }; for (let k = 0; k < 5; k++) b.blade(F, q, [q[0] + Math.cos(k * 1.26) * 0.035, q[1] + 0.02, q[2] + Math.sin(k * 1.26) * 0.035], 0.036, { full: 0.6 }); } } }
  };
  for (const s of [-1, 1]) {
    const X = s * (W / 2 - 0.12 - wide / 2), H = 0.78, L = D - 0.7, m = Math.max(1, Math.round(L / 1.7)), q = Math.max(3, Math.round(wide / 0.13)); for (let j = 0; j < q; j++) b.box(wood, X + ((j + 0.5) / q - 0.5) * wide, y + H, 0, wide / q - 0.03, 0.028, L, { r: 0.004, grain: 2 }); for (let i = 0; i <= m; i++) { const z = (i / m - 0.5) * (L - 0.16); b.box(wood, X, y + H - 0.055, z, wide - 0.03, 0.08, 0.05, { r: 0.004, grain: 0 }); for (const e of [-1, 1]) b.box(wood, X + e * (wide / 2 - 0.05), y + (H - 0.09) / 2, z, 0.06, H - 0.09, 0.06, { r: 0.004, grain: 1 }); }
    const pots = Math.min(34, Math.round(L / 0.36)); for (let i = 0; i < pots; i++) { const z = ((i + 0.5) / pots - 0.5) * (L - 0.3) + b.any(-0.05, 0.05); plant(X + s * wide * b.any(0.12, 0.3), y + H + 0.014, z, b.any(0.32, 0.7)); if (i % 2 === 0) plant(X - s * wide * b.any(0.18, 0.32), y + H + 0.014, z + b.any(-0.06, 0.06), b.any(0.2, 0.4)); }
    for (let i = 0; i < L / 2.1; i++) { const z = (i + 0.5) * 2.1 - L / 2 + b.any(-0.3, 0.3), w = b.any(0.35, 0.6); if (Math.abs(z) > L / 2 - 0.4) continue; if (i % 2) { b.box(wood, X, y + 0.16, z, wide * 0.6, 0.28, w, { r: 0.006, grain: 2 }); } else for (let p = 0; p < 4; p++) b.lathe(clay, [[0.075, 0], [0.105, 0.17], [0.118, 0.175], [0.118, 0.21], [0.1, 0.21], [0.07, 0.02]], { at: [X + (p % 2 - 0.5) * 0.27, y + 0.005, z + (p >> 1) * 0.27], seg: 13 }); }
  } void h;
}
/** Paint for a frame of steel. */
export const steel = (c: string | null): Paint => paint('iron', c ?? '#3d4448', { vary: 0.04, grime: 0.12 });
