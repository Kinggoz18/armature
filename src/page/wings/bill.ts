// A bill from its measures: two horns that meet along a line, the upper one roofed and closing over the lower. How it curves is one of a few
// ways bills go; how long, deep and broad it is, and what colours it runs through from root to tip, is the description's.
import * as THREE from 'three';
import { clamp, chance, deg, lerp, light, mixed, rgb, smooth, type RGB } from './words.ts';

export const BILLS = ['straight', 'down', 'up', 'hooked', 'flat', 'spoon', 'bent'] as const;
export type BillShape = (typeof BILLS)[number];
export const BILL_LIKE: Record<string, BillShape> = { dagger: 'straight', pointed: 'straight', cone: 'straight', conical: 'straight', short: 'straight', needle: 'straight', stout: 'straight', chisel: 'straight', curved: 'down', 'down-curved': 'down', decurved: 'down', sickle: 'down', 'curved-down': 'down', 'up-curved': 'up', recurved: 'up', upturned: 'up', hook: 'hooked', raptor: 'hooked', parrot: 'hooked', duck: 'flat', broad: 'flat', 'duck-bill': 'flat', spatulate: 'spoon', kinked: 'bent' };
export interface Bill { length: number; deep: number; wide: number; shape: BillShape; colors: string[]; lower?: string; cere?: string; open: number; /** Skin that hangs under the lower half, 1 as deep as half its length. */ pouch?: number }
export interface BillMade { upper: THREE.BufferGeometry; lower: THREE.BufferGeometry; dark: THREE.BufferGeometry; tip: THREE.Vector3; mouth: THREE.Vector3 }

/** Where its root stands in the head, and which way it sets off, in degrees over level. */
export interface Root { at: THREE.Vector3; droop: number; hinge: THREE.Vector3 }
export function billOf(b: Bill, root: Root, seed: number): BillMade {
  const N = 36, k = b.shape, stout = b.deep / Math.max(b.length, 1e-6), hookAt = lerp(lerp(0.84, 0.5, smooth(0.16, 0.42, stout)), 0.06, smooth(0.42, 0.9, stout)), hook = lerp(72, 128, smooth(0.3, 0.95, stout)), sag = lerp(64, 30, smooth(0.09, 0.3, stout)) * smooth(-0.1, 0.4, b.length);
  const turn = (t: number): number => k === 'down' ? sag * (0.16 - t) : k === 'up' ? -9 + 34 * t : k === 'hooked' ? 3 - (t < hookAt ? 0 : hook * ((t - hookAt) / (1 - hookAt)) ** 1.1) : k === 'flat' ? -13 + 17 * t : k === 'bent' ? 6 - 62 * smooth(0.2, 0.7, t) : 3 - (34 * stout + 26 * smooth(0.27, 0.42, stout) * (1 - smooth(0.55, 0.8, stout))) * t ** 2.2;
  const under = (t: number): number => (k === 'hooked' ? lerp(turn(Math.min(t, hookAt * 0.94)), -1 - 14 * t, smooth(0.3, 0.6, stout)) : turn(t));   // the lower half of a hooked bill does not hook
  const walk = (f: (t: number) => number, share: number) => { const p = [new THREE.Vector3()], way: number[] = []; for (let i = 0; i <= N; i++) { const a = deg(root.droop + f((i / N) * share)); way.push(a); if (i < N) p.push(p[i].clone().add(new THREE.Vector3(0, Math.sin(a), Math.cos(a)).multiplyScalar((b.length * share) / N))); } return { p, way }; };
  const bow = clamp(1.0 + 1.7 * (stout - 0.24) + 0.75 * smooth(0.27, 0.42, stout), 0.92, 2.3), tipped = (t: number, e: number) => Math.max(0, 1 - t ** e), round = (t: number, from: number) => (t < from ? 1 : Math.sqrt(Math.max(0, 1 - ((t - from) / (1 - from)) ** 2)));
  const upH = (t: number): number => b.deep * (k === 'flat' ? 0.56 * (1 - t) ** 1.25 + 0.1 * round(t, 0.8) : k === 'spoon' ? 0.46 * (1 - 0.8 * smooth(0, 0.6, t)) * round(t, 0.94) : k === 'hooked' ? 0.62 * tipped(t, lerp(1.1, 1.9, smooth(0.2, 0.5, stout))) + 0.02 * (1 - t) + 0.12 * (1 - smooth(0.2, 0.42, stout)) * Math.exp(-(((t - 0.88) / 0.1) ** 2)) : k === 'bent' ? (0.4 + 0.14 * Math.sin(Math.PI * clamp(t * 1.3))) * tipped(t, 3) : 0.56 * tipped(t, bow));
  const lowH = (t: number): number => b.deep * (k === 'flat' ? 0.3 * (1 - t) ** 0.8 + 0.05 * round(t, 0.8) : k === 'spoon' ? 0.4 * (1 - 0.82 * smooth(0, 0.6, t)) * round(t, 0.94) : k === 'hooked' ? 0.36 * tipped(t, 2.2) : k === 'bent' ? (0.44 + 0.2 * Math.sin(Math.PI * clamp(t * 1.4))) * tipped(t, 2.4) : 0.43 * tipped(t, bow));
  const wide = (t: number): number => (b.wide / 2) * (k === 'flat' ? (1 - 0.12 * Math.sin(Math.PI * clamp(t * 1.5)) + 0.1 * smooth(0.5, 0.85, t)) * round(t, 0.78) : k === 'spoon' ? (1 - 0.35 * smooth(0, 0.45, t) + 1.35 * smooth(0.5, 0.84, t)) * round(t, 0.82) : k === 'hooked' ? tipped(t, 1.5) : k === 'bent' ? tipped(t, 2.4) : tipped(t, lerp(0.85, 1.5, smooth(0.2, 0.7, stout))));
  // Colours from the root to the tip, each over its own stretch, with a short change between.
  const list = b.colors.map(rgb), under0 = b.lower ? rgb(b.lower) : null, cere = b.cere ? rgb(b.cere) : null, dark: RGB = [0.06, 0.05, 0.05];
  const hue = (t: number, a: number, isLow: boolean): RGB => { const n = list.length, f = clamp(t) * n - 0.5, i = clamp(Math.floor(f), 0, n - 1), j = Math.min(n - 1, i + 1), s = smooth(0.38, 0.62, f - i); let c = f < 0 ? list[0] : mixed(list[i], list[j], s); if (isLow && under0) c = mixed(under0, c, smooth(0.62, 0.9, t)); if (cere && !isLow && t < 0.24) c = mixed(cere, c, smooth(0.17, 0.22, t)); const grain = 1 + 0.07 * (chance(Math.floor(a * 9) + 40, seed) - 0.5) + 0.05 * Math.sin(t * 60 + a * 3) * (t < 0.5 ? 0.5 : 0.2); return [clamp(c[0] * grain), clamp(c[1] * grain), clamp(c[2] * grain)]; };
  const half = (isLow: boolean, share: number): { g: THREE.BufferGeometry; end: THREE.Vector3 } => {
    const { p, way } = walk(isLow ? under : turn, share), pos: number[] = [], col: number[] = [], idx: number[] = [], M = 18, roof = k === 'flat' || k === 'spoon' ? 0.8 : k === 'hooked' ? 0.78 : 1.02;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * (isLow ? 1 : 1), u = Math.min(t, 0.998), h = Math.max(isLow ? lowH(u) : upH(u), b.deep * 0.008), w = Math.max(wide(isLow && k === 'hooked' ? u * 0.92 : u) * (isLow ? 0.9 : 1), b.wide * 0.008), sy = Math.cos(way[i]), sz = -Math.sin(way[i]), swell = cere && !isLow ? 1 + 0.07 * (1 - smooth(0.16, 0.22, t)) : 1;
      for (let j = 0; j < M; j++) {
        // Over the top from edge to edge in twelve steps, back under it in six, where it is a little hollow.
        const top = j <= 11, a = top ? (j / 11) * Math.PI : Math.PI, x = top ? Math.cos(a) : -1 + (2 * (j - 11)) / 7, y = top ? Math.sin(a) ** roof : 0.16 * (1 - x * x), s = isLow ? -1 : 1, X = x * w * swell, Y = s * y * h * swell - (isLow && b.pouch && top ? y ** 1.2 * b.pouch * 0.5 * b.length * Math.sin(Math.PI * clamp((t + 0.03) / 0.93) ** 0.62) : 0);
        pos.push(X + p[i].x, p[i].y + sy * Y, p[i].z + sz * Y); const c = hue(t, isLow ? 7 + a : a, isLow), edge = top ? 1 - 0.42 * (1 - smooth(0.02, 0.22, y)) : 0.4, L = light(top ? c : mixed(c, dark, 0.3)); col.push(L[0] * edge, L[1] * edge, L[2] * edge);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, c = i * M + ((j + 1) % M), d = a + M, e = c + M; if (isLow) idx.push(a, d, c, c, d, e); else idx.push(a, c, d, c, e, d); }
    const cap = pos.length / 3; pos.push(p[N].x, p[N].y, p[N].z); col.push(col[3 * N * M], col[3 * N * M + 1], col[3 * N * M + 2]); for (let j = 0; j < M; j++) { const a = N * M + j, c = N * M + ((j + 1) % M); if (isLow) idx.push(a, cap, c); else idx.push(a, c, cap); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return { g, end: p[N].clone() };
  };
  const up = half(false, 1), low = half(true, k === 'hooked' ? lerp(lerp(0.86, 0.74, smooth(0.16, 0.42, stout)), 0.5, smooth(0.42, 1, stout)) : 0.985), home = new THREE.Matrix4().makeTranslation(root.at.x, root.at.y, root.at.z), about = (a: number) => new THREE.Matrix4().makeTranslation(root.hinge.x, root.hinge.y, root.hinge.z).multiply(new THREE.Matrix4().makeRotationX(deg(a))).multiply(new THREE.Matrix4().makeTranslation(-root.hinge.x, -root.hinge.y, -root.hinge.z)).multiply(home), mu = about(-b.open * 0.22), ml = about(b.open * 0.78);
  up.g.applyMatrix4(mu); low.g.applyMatrix4(ml);
  // Nostrils, and the inside of an open mouth with its tongue.
  const d: THREE.BufferGeometry[] = [], at = walk(turn, 1), n0 = Math.round(N * (cere ? 0.13 : 0.17));
  for (const s of [1, -1]) { const g = new THREE.SphereGeometry(1, 12, 8), h = upH(n0 / N), w = wide(n0 / N); g.scale(b.wide * 0.05 + b.length * 0.004, Math.min(h * 0.13, b.length * 0.05), Math.min(b.length * 0.045, b.deep * 0.2)); g.rotateX(-at.way[n0] + 0.2); g.translate(s * w * 0.74 * Math.cos(0.75) * 1.2, at.p[n0].y + h * 0.6, at.p[n0].z); g.applyMatrix4(mu); d.push(paint(g, [0.05, 0.04, 0.04])); }
  if (b.open > 3) { const g = new THREE.SphereGeometry(1, 16, 10); g.scale(b.wide * 0.2, b.deep * 0.07, b.length * 0.36); g.translate(0, -lowH(0.3) * 0.05, b.length * 0.36); g.applyMatrix4(ml); d.push(paint(g, [0.72, 0.36, 0.34])); const m = new THREE.SphereGeometry(1, 16, 12); m.scale(b.wide * 0.42, b.deep * 0.34, b.length * 0.1 + b.wide * 0.3); m.applyMatrix4(about(b.open * 0.3)); d.push(paint(m, [0.36, 0.1, 0.1])); }
  const all = join(d); return { upper: up.g, lower: low.g, dark: all, tip: up.end.applyMatrix4(mu), mouth: new THREE.Vector3(0, 0, b.length * 0.7).applyMatrix4(about(b.open * 0.3)) };
}
/** One colour all over. */
export function paint(g: THREE.BufferGeometry, c: RGB): THREE.BufferGeometry { const n = g.getAttribute('position').count, k = light(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(k, 3 * i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }
/** Shapes with the same attributes as one. */
export function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []; for (const g of list) { const o = pos.length / 3, P = g.getAttribute('position'), N = g.getAttribute('normal'), K = g.getAttribute('color'), I = g.index; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); if (K) col.push(K.getX(i), K.getY(i), K.getZ(i)); else col.push(1, 1, 1); } if (I) for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + o); else for (let i = 0; i < P.count; i++) idx.push(i + o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
