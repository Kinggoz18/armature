// Hair by the hair: thin tapering strands gathered into one shape. Each has three sides, which is enough at this size, and as few steps as
// its bend needs.
import type { Mesh, V3 } from './field.ts';
import type { RGB } from './paint.ts';

export class Strands {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly index: number[] = [];
  get triangles(): number { return this.index.length / 3; }
  /** One hair (or a lock as thick as is said) along points; r is its radius at the root, the middle and the tip. */
  hair(path: V3[], r: [number, number, number], root: RGB, tip: RGB, sides = 3, flat?: V3, squash = 0.4): void {
    const n = path.length, first = this.pos.length / 3; let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], p = path[i], t = i / (n - 1), rr = t < 0.5 ? r[0] + (r[1] - r[0]) * t * 2 : r[1] + (r[2] - r[1]) * (t * 2 - 1); let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
      // Sideways: square to the way it runs, and to the way it is flat against if it is a lock.
      if (flat) { sx = ty * flat[2] - tz * flat[1]; sy = tz * flat[0] - tx * flat[2]; sz = tx * flat[1] - ty * flat[0]; } else if (!i) { if (Math.abs(ty) < 0.9) { sx = -tz; sy = 0; sz = tx; } else { sx = 1; sy = 0; sz = 0; } } const k = sx * tx + sy * ty + sz * tz; sx -= tx * k; sy -= ty * k; sz -= tz * k; const m = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1; sx /= m; sy /= m; sz /= m; const ux = sy * tz - sz * ty, uy = sz * tx - sx * tz, uz = sx * ty - sy * tx, q = flat ? squash : 1;
      for (let s = 0; s < sides; s++) { const w = (s / sides) * 6.2832 + (sides === 3 ? -0.5236 : 0), c = Math.cos(w), d = Math.sin(w); this.pos.push(p[0] + rr * (c * sx + d * q * ux), p[1] + rr * (c * sy + d * q * uy), p[2] + rr * (c * sz + d * q * uz)); let nx = c * q * sx + d * ux, ny = c * q * sy + d * uy, nz = c * q * sz + d * uz; const e = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= e; ny /= e; nz /= e; this.nor.push(nx, ny, nz); this.col.push(root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t, root[2] + (tip[2] - root[2]) * t); }
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const p = first + i * sides + s, q = first + i * sides + ((s + 1) % sides); if (i === n - 2 && r[2] < r[1] * 0.35 && sides === 3) { if (s < 3) this.index.push(p, q, first + (n - 1) * sides + s); } else this.index.push(p, q, p + sides, q, q + sides, p + sides); }
  }
  mesh(): Mesh { return { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), col: Float32Array.from(this.col), index: Uint32Array.from(this.index) }; }
}
/** Points along a smooth curve through a few. */
export function curve(p: V3[], n: number): V3[] {
  if (p.length < 3) return Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [0, 1, 2].map(k => p[0][k] + (p[p.length - 1][k] - p[0][k]) * t) as V3; });
  return Array.from({ length: n }, (_, i) => { const u = (i / (n - 1)) * (p.length - 1), j = Math.min(p.length - 2, Math.floor(u)), t = u - j, a = p[Math.max(0, j - 1)], b = p[j], c = p[j + 1], d = p[Math.min(p.length - 1, j + 2)], t2 = t * t, t3 = t2 * t; return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)) as V3; });
}
/** Locks: flat ribbons that lie along a surface, rounded across by their shading and drawn with many hairs each by their picture. */
export class Locks {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly uv: number[] = []; private readonly index: number[] = [];
  get triangles(): number { return this.index.length / 3; }
  /** `out` is which way the lock faces at each point; w its half width at the root, the middle and the tip. */
  lock(path: V3[], out: V3[], w: [number, number, number], root: RGB, tip: RGB, long: number, shift: number, round = 0.62): void {
    const n = path.length, first = this.pos.length / 3; let run = 0, px = 0, py = 0, pz = 0;
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], p = path[i], o = out[i], t = i / (n - 1), h = t < 0.5 ? w[0] + (w[1] - w[0]) * Math.sin(t * Math.PI) : w[2] + (w[1] - w[2]) * Math.cos((t - 0.5) * Math.PI); if (i) run += Math.sqrt((p[0] - path[i - 1][0]) ** 2 + (p[1] - path[i - 1][1]) ** 2 + (p[2] - path[i - 1][2]) ** 2);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; let sx = ty * o[2] - tz * o[1], sy = tz * o[0] - tx * o[2], sz = tx * o[1] - ty * o[0]; const m = Math.sqrt(sx * sx + sy * sy + sz * sz); if (m > 0.08) { sx /= m; sy /= m; sz /= m; } else { sx = px; sy = py; sz = pz; } if (i && sx * px + sy * py + sz * pz < 0) { sx = -sx; sy = -sy; sz = -sz; } px = sx; py = sy; pz = sz;
      const nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx, f = nx * o[0] + ny * o[1] + nz * o[2] < 0 ? -1 : 1, v = run / long + shift;
      for (const s of [-1, 1]) { this.pos.push(p[0] + sx * h * s, p[1] + sy * h * s, p[2] + sz * h * s); const qx = nx * f + sx * s * round, qy = ny * f + sy * s * round, qz = nz * f + sz * s * round, e = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1; this.nor.push(qx / e, qy / e, qz / e); this.uv.push(s > 0 ? 1 : 0, v); this.col.push(root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t, root[2] + (tip[2] - root[2]) * t); }
    }
    for (let i = 0; i < n - 1; i++) { const p = first + 2 * i; this.index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  mesh(): Mesh { return { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), col: Float32Array.from(this.col), uv: Float32Array.from(this.uv), index: Uint32Array.from(this.index) }; }
}
/** Locks with a body: broad, rounded over, pointed at their end, light on top and dark where they dip under the next. Many of them together are one soft
 * mass with the hair running through it; ribbons alone were strips with the wall between them. */
const ARCH = [-0.42, 0.42, 1.12, 2.02, 2.72, 3.56].map(a => ({ c: Math.cos(a), s: Math.sin(a), u: a / Math.PI }));
export class Tresses {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly uv: number[] = []; private readonly index: number[] = [];
  get triangles(): number { return this.index.length / 3; }
  /** w: its half width at the root and at its broadest; `deep` how high it is for that; `end` how blunt it ends, 0 a point. */
  tress(path: V3[], out: V3[], w: [number, number], deep: number, root: RGB, tip: RGB, shift: number, end = 0.06, broad = 0.32): void {
    const n = path.length, first = this.pos.length / 3, K = ARCH.length; let run = 0, px = 0, py = 0, pz = 0;
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], p = path[i], o = out[i], t = i / (n - 1), q = t < broad ? 0 : (t - broad) / (1 - broad), h = t < broad ? w[0] + (w[1] - w[0]) * Math.sin((t / broad) * 1.5708) : w[1] * Math.max(end, (1 - q ** 2.4) ** 0.75); if (i) run += Math.sqrt((p[0] - path[i - 1][0]) ** 2 + (p[1] - path[i - 1][1]) ** 2 + (p[2] - path[i - 1][2]) ** 2);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; let sx = ty * o[2] - tz * o[1], sy = tz * o[0] - tx * o[2], sz = tx * o[1] - ty * o[0]; const m = Math.sqrt(sx * sx + sy * sy + sz * sz); if (m > 0.08) { sx /= m; sy /= m; sz /= m; } else { sx = px; sy = py; sz = pz; } if (i && sx * px + sy * py + sz * pz < 0) { sx = -sx; sy = -sy; sz = -sz; } px = sx; py = sy; pz = sz;
      let nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx; if (nx * o[0] + ny * o[1] + nz * o[2] < 0) { nx = -nx; ny = -ny; nz = -nz; } const v = run / 70 + shift, wide = (w[1] * 2.6) / 15;
      for (const { c, s, u } of ARCH) { const e = c * deep, l2 = Math.sqrt(e * e + s * s), light = 0.72 + 0.33 * Math.max(0, (s + 0.42) / 1.42); this.pos.push(p[0] + h * (sx * c + nx * s * deep), p[1] + h * (sy * c + ny * s * deep), p[2] + h * (sz * c + nz * s * deep)); this.nor.push((sx * e + nx * s) / l2, (sy * e + ny * s) / l2, (sz * e + nz * s) / l2); this.uv.push(u * wide + shift * 7, v); for (let k = 0; k < 3; k++) this.col.push((root[k] + (tip[k] - root[k]) * t) * light); }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < K - 1; k++) { const p = first + K * i + k; this.index.push(p, p + 1, p + K, p + 1, p + K + 1, p + K); }
  }
  /** Where the sheets begin among the points: before it are locks of six points across. */
  sheetsFrom = Infinity;
  /** Hairs side by side as one sheet that hangs: `lines` go down it, each with as many points. What lies between the locks above it is hair, and not the wall behind. */
  sheet(lines: { path: V3[]; out: V3[] }[], tone: (line: number, t: number) => RGB): void {
    const n = lines.length, m = lines[0]?.path.length ?? 0, first = this.pos.length / 3; if (n < 2 || m < 2) return; this.sheetsFrom = Math.min(this.sheetsFrom, first); const at = (i: number, j: number): V3 => lines[Math.min(n - 1, Math.max(0, i))].path[Math.min(m - 1, Math.max(0, j))];
    lines.forEach(({ path, out }, i) => { let run = 0; path.forEach((p, j) => { if (j) run += Math.hypot(p[0] - path[j - 1][0], p[1] - path[j - 1][1], p[2] - path[j - 1][2]); const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const o = out[j], l = Math.hypot(x, y, z) || 1, f = x * o[0] + y * o[1] + z * o[2] < 0 ? -1 / l : 1 / l; x *= f; y *= f; z *= f; const e = Math.hypot(x + 0.5 * o[0], y + 0.5 * o[1], z + 0.5 * o[2]) || 1, q = tone(i, j / (m - 1)); this.pos.push(...p); this.nor.push((x + 0.5 * o[0]) / e, (y + 0.5 * o[1]) / e, (z + 0.5 * o[2]) / e); this.uv.push(i * 0.7, run / 70); this.col.push(...q); }); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])) > 46) continue; const p = first + i * m + j; this.index.push(p, p + m, p + 1, p + m, p + m + 1, p + 1); }
  }
  mesh(): Mesh { return { pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), col: Float32Array.from(this.col), uv: Float32Array.from(this.uv), index: Uint32Array.from(this.index) }; }
}
