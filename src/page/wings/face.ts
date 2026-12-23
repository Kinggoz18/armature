// The head under the feathers, and the eyes in it. It is modelled about the middle of the skull with the bill towards +Z. A face may be
// drawn out into the bill, as most are, or be flat and broad with the eyes in front, as an owl's is, and anything between.
import * as THREE from 'three';
import type { Flesh } from './flesh.ts';
import type { Stance } from './stance.ts';
import { clamp, chance, deg, lerp, light, mixed, rgb, smooth, type RGB } from './words.ts';
import { join, paint, type Bill, type Root } from './bill.ts';

export interface Skull { size: number; /** Half sizes across, up and along. */ wx: number; hy: number; lz: number; flat: number; brow: number; crown: number; root: Root; /** Where an eye sits: across, up, along, and which way it looks. */ eye: { x: number; y: number; z: number; side: number; r: number } }
export function skullOf(h: { size: number; wide: number; deep: number; flat: number; brow: number; crown: number }, b: Bill, e: { size: number; side: number }): Skull {
  const S = h.size, f = h.flat, wx = (h.wide * S) / 2, hy = (h.deep * S) / 2, root: Root = { at: new THREE.Vector3(0, lerp(-0.1, -0.16, f) * hy, lerp(0.43, 0.36, f) * S), droop: lerp(-3, -56, f), hinge: new THREE.Vector3(0, -0.12 * hy, 0.12 * S) };
  return { size: S, wx, hy, lz: 0.5 * S, flat: f, brow: h.brow, crown: h.crown, root, eye: { x: lerp(0.2, 0.46, f) * wx, y: lerp(0.2, 0.12, f) * hy, z: lerp(0.17, 0.3, f) * S, side: e.side, r: 0.088 * S * e.size } };
}
/** The skull's masses put into the flesh of the whole, where the head is. */
export function skullFlesh(F: Flesh, M: THREE.Matrix4, k: Skull, b: Bill): void {
  const { size: S, wx, hy, flat: f } = k, R = k.root.at, turn = new THREE.Quaternion().setFromRotationMatrix(M), P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M), up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn), both = (g: (s: number) => void) => { g(1); g(-1); };
  F.ball(P(0, 0.02 * hy, -0.07 * S), [0.98 * wx, 0.98 * hy, lerp(0.44, 0.37, f) * S], 0.14 * S, turn).ball(P(0, (0.34 + 0.2 * k.crown) * hy, 0.02 * S), [0.74 * wx, 0.62 * hy, 0.3 * S], 0.2 * wx, turn); both(s => F.ball(P(s * 0.42 * wx, -0.3 * hy, 0), [0.46 * wx, 0.5 * hy, 0.32 * S], 0.3 * wx, turn));
  // The face narrows into the bill: feathers end where the horn begins.
  if (f < 0.95) { const w = 1 - f, r2: [number, number] = [Math.max(b.wide * 0.52, 0.12 * wx) * 1.02, Math.max(b.deep * 0.5, 0.14 * hy) * 1.02]; F.limb([P(0, 0, 0.06 * S), P(0, lerp(0.02 * hy, R.y, 0.6), 0.27 * S), P(0, R.y + 0.05 * b.deep, R.z + 0.012 * S)], [[0.74 * wx * w + 0.2 * wx * f, 0.74 * hy * w + 0.2 * hy * f], [lerp(r2[0], 0.74 * wx, 0.42), lerp(r2[1], 0.7 * hy, 0.4)], r2], 0.22 * wx, up); if (f < 0.6) F.shear(P(0, R.y, R.z + 0.004 * S), new THREE.Vector3(0, 0, 1).applyQuaternion(turn), Math.max(b.deep, b.wide) + 0.2 * S); }
  // A broad flat front, with a dish round each eye and a ridge between them down to the bill.
  if (f > 0.05) { F.ball(P(0, -0.02 * hy, lerp(0.05, 0.14, f) * S), [lerp(0.7, 1.02, f) * wx, lerp(0.7, 1.0, f) * hy, 0.24 * S], 0.12 * wx, turn); both(s => F.ball(P(s * 0.5 * wx, 0.03 * hy, 0.5 * S), [0.54 * wx, 0.7 * hy, lerp(0.02, 0.17, f) * S], 0.1 * wx, turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg(s * 14))), true)); F.limb([P(0, 0.62 * hy, 0.3 * S), P(0, 0.2 * hy, 0.355 * S), P(0, R.y - 0.05 * hy, R.z - 0.02 * S)], [0.1 * wx, 0.09 * wx, 0.12 * wx], 0.16 * wx); }
  if (k.brow > 0) { const q = k.brow, e = k.eye; both(s => F.limb([P(s * 0.42 * wx, e.y + 0.34 * hy, e.z + 0.17 * S), P(s * 0.74 * wx, e.y + 0.38 * hy, e.z + 0.02 * S), P(s * 0.82 * wx, e.y + 0.24 * hy, e.z - 0.16 * S)], [0.05 * S * q, 0.062 * S * q, 0.03 * S * q], 0.05 * S)); }
}

export interface EyeSpec { color: string; ring?: string; /** How far the lids are down, 0 open to 1 shut. */ shut: number; skin: string; pupil: number }
export interface EyesMade { ball: THREE.BufferGeometry; rims: THREE.BufferGeometry; map: THREE.CanvasTexture; /** The sky seen in it. */ glint: THREE.CanvasTexture; at: THREE.Vector3[]; look: THREE.Vector3[]; r: number }
function irisOf(e: EyeSpec): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, q = rgb(e.color), css = (k: RGB, a = 1) => `rgba(${k.map(v => Math.round(clamp(v) * 255)).join(',')},${a})`, M = N / 2, R = N * 0.46, p = e.pupil;
  g.fillStyle = '#0c0a09'; g.fillRect(0, 0, N, N); const w = g.createRadialGradient(M, M, R * p, M, M, R); w.addColorStop(0, css(mixed(q, [0, 0, 0], 0.35))); w.addColorStop(0.25, css(q)); w.addColorStop(0.7, css(mixed(q, [1, 0.95, 0.85], 0.12))); w.addColorStop(0.9, css(mixed(q, [0, 0, 0], 0.4))); w.addColorStop(1, css(mixed(q, [0, 0, 0], 0.8))); g.fillStyle = w; g.beginPath(); g.arc(M, M, R, 0, 7); g.fill();
  for (let i = 0; i < 260; i++) { const a = i * 2.399963, r0 = R * (p + (0.96 - p) * chance(i, 3)), l = R * 0.16 * (0.4 + chance(i, 5)); g.strokeStyle = css(mixed(q, chance(i, 7) < 0.5 ? [0, 0, 0] : [1, 0.96, 0.88], 0.45), 0.3); g.lineWidth = 1.3; g.beginPath(); g.moveTo(M + Math.cos(a) * r0, M + Math.sin(a) * r0); g.lineTo(M + Math.cos(a) * Math.min(R, r0 + l), M + Math.sin(a) * Math.min(R, r0 + l)); g.stroke(); }
  g.fillStyle = '#030303'; g.beginPath(); g.arc(M, M, R * p, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Eyes put where the skin is, a little sunk in it, each in a round of bare skin with an upper lid that shades it. */
let GLINT: THREE.CanvasTexture | null = null;
/** The bright window every living eye has in it, high up where the sky is. */
function glintOf(): THREE.CanvasTexture { if (GLINT) return GLINT; const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); for (const [x, y, r, a] of [[0.5, 0.315, 0.07, 1], [0.6, 0.66, 0.05, 0.16]]) { const w = g.createRadialGradient(N * x, N * y, 0, N * x, N * y, N * r); w.addColorStop(0, `rgba(255,255,255,${a})`); w.addColorStop(0.55, `rgba(250,252,255,${a * 0.9})`); w.addColorStop(1, 'rgba(240,248,255,0)'); g.fillStyle = w; g.fillRect(0, 0, N, N); } GLINT = new THREE.CanvasTexture(c); GLINT.colorSpace = THREE.SRGBColorSpace; return GLINT; }
/** `proud`: how thick the feathers round them are. */
export function eyesOf(F: Flesh, st: Stance, k: Skull, e: EyeSpec, proud: number): EyesMade {
  const r = k.eye.r, a = deg(k.eye.side), balls: THREE.BufferGeometry[] = [], rims: THREE.BufferGeometry[] = [], at: THREE.Vector3[] = [], look: THREE.Vector3[] = [], ringC = e.ring ? rgb(e.ring) : mixed(rgb(e.skin), [0.07, 0.06, 0.06], 0.8), lidC = mixed(rgb(e.skin), [0.2, 0.18, 0.17], 0.3);
  for (const s of [1, -1]) {
    const way = new THREE.Vector3(s * Math.sin(a), 0.05, Math.cos(a)).normalize().applyQuaternion(st.face), from = new THREE.Vector3(s * k.eye.x, k.eye.y, k.eye.z).applyMatrix4(st.head), far = F.exit(from, way, k.size * 1.2, 0.3 * k.size), hit = from.addScaledVector(way, far), n = F.out(hit, r * 0.7), gaze = way.clone().lerp(n, 0.55).normalize(), c = hit.clone().addScaledVector(gaze, proud - r * (0.73 + 0.06 * k.flat)), X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(st.face), gaze).normalize(), Y = new THREE.Vector3().crossVectors(gaze, X);
    // The ball, with the clear front standing out of it a little; its picture is laid on from the front.
    const g = new THREE.SphereGeometry(r, 40, 28), q = g.getAttribute('position'), uv = g.getAttribute('uv'); g.rotateX(Math.PI / 2); for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), d = Math.hypot(x, y) / r; uv.setXY(i, 0.5 + (x / r) * 0.62 * (z > 0 ? 1 : 9), 0.5 + (y / r) * 0.62 * (z > 0 ? 1 : 9)); if (z > 0 && d < 0.75) q.setZ(i, z + r * 0.09 * (1 - (d / 0.75) ** 2) ** 2); } g.computeVertexNormals(); const M = new THREE.Matrix4().makeBasis(X, Y, gaze).setPosition(c); g.applyMatrix4(M); balls.push(g);
    // Bare skin from the rim of the opening out onto the feathers, puckered, thickest where it meets the ball.
    const pos: number[] = [], col: number[] = [], idx: number[] = [], U = 48, in0 = 1 - 0.14 * k.flat, prof: [number, number, number][] = [[0.8 * in0, 0.61 + 0.1 * k.flat, 0.35], [0.825 * in0, 0.66 + 0.11 * k.flat, 0.8], [0.865 * in0, 0.65 + 0.13 * k.flat, 1], [0.91 * in0, 0.58 + 0.15 * k.flat, 0.85], [0.98 * in0, 0.42 + 0.2 * k.flat, 0.6], [1.1 * in0, 0.16 + 0.2 * k.flat, 0.45]], kr = light(ringC);
    for (const [j, [rr, zz, sh]] of prof.entries()) for (let i = 0; i < U; i++) { const t = (i / U) * Math.PI * 2, wob = j && j < 5 ? 1 + 0.018 * Math.sin(t * 17 + j) : 1, x = Math.cos(t) * rr * r * wob * 1.02, y = Math.sin(t) * rr * r * wob * 0.98, z = zz * r + (j && j < 4 ? 0.016 * r * Math.sin(t * 23 + j * 2) : 0), p = new THREE.Vector3(x, y, z).applyMatrix4(M); pos.push(p.x, p.y, p.z); const b = sh * (1 + 0.1 * Math.sin(t * 17 + j * 3)); col.push(kr[0] * b, kr[1] * b, kr[2] * b); }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < U; i++) { const p = j * U + i, u = j * U + ((i + 1) % U); idx.push(p, p + U, u, u, p + U, u + U); }
    // Lids: the upper one always down a little, both to the middle when it sleeps.
    const kl = light(lidC), lid = (from: number, to: number, up: number) => { const o = pos.length / 3, NU = 20, NV = 7; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = deg(-84 + (168 * i) / NU), v = lerp(from, to, j / NV), bow = Math.cos(u) ** 0.7, el = deg(up * lerp(78, v, bow)), R = r * (1.045 + (j === NV ? 0.012 : 0)), p = new THREE.Vector3(Math.sin(u) * Math.cos(el) * R, Math.sin(el) * R, Math.cos(u) * Math.cos(el) * R).applyMatrix4(M), sh = j === NV ? 0.55 : 0.85 + 0.15 * Math.sin(j * 2.2); pos.push(p.x, p.y, p.z); col.push(kl[0] * sh, kl[1] * sh, kl[2] * sh); } for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const p = o + j * (NU + 1) + i, q = p + NU + 1; if (up > 0) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q); } };
    lid(80, lerp(42, -6, e.shut), 1); if (e.shut > 0.3) lid(80, lerp(50, 2, e.shut), -1);
    const rim = new THREE.BufferGeometry(); rim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rim.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); rim.setIndex(idx); rim.computeVertexNormals(); rims.push(rim); at.push(c); look.push(gaze);
  }
  const ball = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], uvs: number[] = [], idx: number[] = []; for (const g of balls) { const o = pos.length / 3; pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); uvs.push(...g.getAttribute('uv').array); for (const v of g.index!.array) idx.push(v + o); }
  ball.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ball.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ball.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); ball.setIndex(idx); return { ball, rims: join(rims), map: irisOf(e), glint: glintOf(), at, look, r };
}
void paint; void smooth;
