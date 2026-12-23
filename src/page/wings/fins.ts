// Fins: sheets of skin stretched over rays, which wave and fray, and blades of flesh, which do not. A sheet is laid from a line on the body
// outwards; all sheets of one animal share a picture in which each has its own rays, web and hem.
import * as THREE from 'three';
import { clamp, lerp, light, smooth, type RGB } from './words.ts';
import { CELL, paintWebs, type WebLook } from './hide.ts';

export class Webs {
  private readonly grain: number; constructor(grain = 1) { this.grain = grain; }
  private readonly pos: number[] = []; private readonly tex: [number, number, number][] = []; private readonly idx: number[] = []; private readonly looks: WebLook[] = [];
  /** `at(u, v)`: where the sheet is, u along its root from 0 to 1 and v from the root to the hem. */
  sheet(at: (u: number, v: number) => THREE.Vector3, look: WebLook, nu = 26, nv = 9): void {
    nu = Math.max(5, Math.round(nu * this.grain)); nv = Math.max(3, Math.round(nv * this.grain)); const q = this.looks.push(look) - 1, o = this.pos.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = (j / nv) ** 0.85, p = at(u, v); this.pos.push(p.x, p.y, p.z); this.tex.push([q, u, v]); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; this.idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  shape(): { geometry: THREE.BufferGeometry; map: THREE.DataTexture } | null {
    if (!this.idx.length) return null; const rows = Math.max(1, Math.ceil(this.looks.length / CELL.across)), g = new THREE.BufferGeometry(), uv = new Float32Array(this.tex.length * 2); this.tex.forEach(([q, u, v], i) => { uv[2 * i] = ((q % CELL.across) + 0.012 + 0.976 * u) / CELL.across; uv[2 * i + 1] = (Math.floor(q / CELL.across) + 0.012 + 0.976 * v) / rows; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(this.idx); g.computeVertexNormals(); return { geometry: g, map: paintWebs(this.looks) };
  }
}

/** Blades of flesh: cut across anywhere they have the shape of a wing's section, round in front and thin behind. */
export class Blades {
  private readonly grain: number; constructor(grain = 1) { this.grain = grain; }
  private readonly pos: number[] = []; private readonly col: number[] = []; private readonly idx: number[] = [];
  /** `edge(v)`: its front and hind edge, which way its one face looks and how thick it is there, v from the root to the tip; `color(v, c, face)`: c from front to back. */
  blade(edge: (v: number) => { a: THREE.Vector3; b: THREE.Vector3; n: THREE.Vector3; thick: number }, color: (v: number, c: number, face: 1 | -1) => RGB, nv = 22, nc = 12): void {
    nv = Math.max(6, Math.round(nv * this.grain)); nc = Math.max(5, Math.round(nc * this.grain)); const o = this.pos.length / 3, M = 2 * nc, foil = (c: number) => Math.max(0, (2.969 * Math.sqrt(c) - 1.26 * c - 3.516 * c * c + 2.843 * c ** 3 - 1.036 * c ** 4)); for (let i = 0; i <= nv; i++) { const v = i / nv, e = edge(v); for (let j = 0; j < M; j++) { const face: 1 | -1 = j < nc ? 1 : -1, x = j < nc ? j / nc : (M - j) / nc, c = (1 - Math.cos(Math.PI * x)) / 2, p = e.a.clone().lerp(e.b, c).addScaledVector(e.n, face * (e.thick / 2) * foil(c)); this.pos.push(p.x, p.y, p.z); const k = light(color(v, c, face)); this.col.push(k[0], k[1], k[2]); } }
    for (let i = 0; i < nv; i++) for (let j = 0; j < M; j++) { const a = o + i * M + j, b = o + i * M + ((j + 1) % M); this.idx.push(a, a + M, b, b, a + M, b + M); }
    const e = edge(1), m = this.pos.length / 3, p = e.a.clone().lerp(e.b, 0.5); this.pos.push(p.x, p.y, p.z); const k = light(color(1, 0.5, 1)); this.col.push(k[0], k[1], k[2]); for (let j = 0; j < M; j++) this.idx.push(o + nv * M + j, m, o + nv * M + ((j + 1) % M));
    // Wound so that its faces look out, whichever side of the body it is on.
    const A = new THREE.Vector3().fromArray(this.pos, 3 * (o + 2 * M + 4)), B = new THREE.Vector3().fromArray(this.pos, 3 * (o + 3 * M + 4)), C = new THREE.Vector3().fromArray(this.pos, 3 * (o + 2 * M + 5)); if (B.sub(A).cross(C.sub(A)).dot(edge(2 / nv).n) < 0) { const n0 = this.idx.length - 6 * nv * M - 3 * M; for (let i = n0; i < this.idx.length; i += 3) { const t = this.idx[i]; this.idx[i] = this.idx[i + 1]; this.idx[i + 1] = t; } }
  }
  /** A tail like a whip, or any round limb: along a line, as thick as is said. */
  whip(at: (v: number) => THREE.Vector3, r: (v: number) => number, color: (v: number, a: number) => RGB, nv = 40, m = 12): void {
    const o = this.pos.length / 3, U = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(); for (let i = 0; i <= nv; i++) { const v = i / nv, p = at(v), t = at(Math.min(1, v + 0.01)).sub(at(Math.max(0, v - 0.01))).normalize(); U.addScaledVector(t, -U.dot(t)).normalize(); S.crossVectors(t, U); for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2, q = p.clone().addScaledVector(U, Math.cos(a) * r(v)).addScaledVector(S, Math.sin(a) * r(v)); this.pos.push(q.x, q.y, q.z); const k = light(color(v, a)); this.col.push(k[0], k[1], k[2]); } }
    for (let i = 0; i < nv; i++) for (let j = 0; j < m; j++) { const a = o + i * m + j, b = o + i * m + ((j + 1) % m); this.idx.push(a, b, a + m, b, b + m, a + m); }
  }
  shape(): THREE.BufferGeometry | null { if (!this.idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx); g.computeVertexNormals(); return g; }
}

export const FINS = ['rounded', 'pointed', 'spiny', 'sail', 'ribbon', 'veil', 'blade'] as const;
export type FinShape = (typeof FINS)[number];
/** How high a fin of the back stands along its root, and how far its rays lean to the tail in degrees, front and hind. */
export const FORM: Record<Exclude<FinShape, 'blade'>, { high: (u: number) => number; lean: [number, number]; rays: number; notch: (u: number) => number }> = {
  rounded: { high: u => (0.4 + 0.6 * smooth(0, 0.3, u)) * (1 - 0.3 * u) * (1 - 0.5 * smooth(0.86, 1, u)), lean: [38, 66], rays: 18, notch: () => 0.06 },
  pointed: { high: u => smooth(-0.04, 0.12, u) * (1 - 0.8 * u ** 0.62), lean: [40, 60], rays: 18, notch: () => 0.04 },
  spiny: { high: u => (u < 0.6 ? (0.5 + 0.42 * smooth(0, 0.16, u)) * (1 - 0.55 * smooth(0.28, 0.6, u)) : lerp(0.44, 0.95, smooth(0.6, 0.74, u)) * (1 - 0.5 * smooth(0.82, 1, u))), lean: [24, 62], rays: 22, notch: u => (u < 0.6 ? 0.34 : 0.06) },
  sail: { high: u => smooth(-0.1, 0.12, u) * (1 - 0.22 * u) * (1 - 0.3 * smooth(0.85, 1, u)), lean: [18, 48], rays: 26, notch: () => 0.08 },
  ribbon: { high: u => smooth(-0.03, 0.12, u) * smooth(1.02, 0.94, u), lean: [44, 62], rays: 44, notch: () => 0.03 },
  veil: { high: u => 0.62 + 0.38 * smooth(0, 0.7, u), lean: [42, 84], rays: 24, notch: () => 0.12 },
};
void clamp;
