// From where a room is looked at when nobody said. A photographer walks round until the picture holds most of what is there and least of what is
// not: the main thing whole and a little off the middle, two walls with something on them, a window, and not half of it floor. That is done here
// with the plan alone, before anything is drawn: from many places, a few hundred lines of sight, each to the first thing it meets.
import * as THREE from 'three';
import type { Foot, Plan } from './plan.ts';

export interface Outlook { x: number; z: number; /** Degrees to the right of straight ahead, and down. */ yaw: number; down: number; score: number }
const NX = 21, NY = 14, DEG = Math.PI / 180;
/** What a line of sight ends at: bare floor, rug, bare wall, ceiling, window, something on a wall; from 10 on the things of the room. */
const FLOOR = 0, RUG = 1, WALL = 2, CEILING = 3, WINDOW = 4, HUNG = 5, THING = 10;

export function outlook(plan: Plan, cam: THREE.PerspectiveCamera, o: { /** Eye height. */ up: number; aspect: number; main: string | null; /** Whether it sees nothing but the room from there. */ ok(cam: THREE.PerspectiveCamera): boolean; stands(x: number, z: number): boolean; /** Where rugs lie. */ rugs: Foot[] }): Outlook | null {
  const R = plan.room; if (!R) return null; const W = R.w / 2, D = R.d / 2, T = R.h, tanY = Math.tan((cam.fov * DEG) / 2), tanX = tanY * o.aspect, feet = plan.feet.filter(f => f.kind !== 'curtain' && f.y1 - f.y0 > 0.02), own = feet.map(f => ({ f, c: Math.cos(f.yaw), s: Math.sin(f.yaw), main: f.name === o.main, small: f.kind === 'litter', faced: f.kind === 'seat' ? f.hw > 0.6 : f.kind === 'shelf' || f.kind === 'easel' || f.kind === 'bed' })), tops = R.windows.filter(q => q.wall === 'top' && q.half);
  const all = own.filter(q => !q.small).length + ['back', 'left', 'right'].reduce((t, w) => t + R.taken[w as 'back'].filter(q => q.what !== 'curtain').length, 0) + tops.length; if (!own.length) return null; const slope = T - R.low > 0.05 ? (T - R.low) / W : 0;
  const v = new THREE.Vector3(), see = new Int16Array(NX * NY), hung: { what: string; k: number }[] = []; let best: Outlook | null = null;
  const look = (x: number, z: number, yaw: number, down: number): void => { cam.position.set(x, o.up, z); v.set(x + Math.sin(yaw * DEG) * Math.cos(down * DEG), o.up - Math.sin(down * DEG), z - Math.cos(yaw * DEG) * Math.cos(down * DEG)); cam.lookAt(v); cam.updateMatrixWorld(true); };
  const score = (): number => {
    const px = cam.position.x, py = cam.position.y, pz = cam.position.z, at = own.map(q => { const dx = px - q.f.x, dz = pz - q.f.z; return [dx * q.c - dz * q.s, dx * q.s + dz * q.c]; }), n = NX * NY; let i = 0, close = 0; hung.length = 0; const seen = new Float32Array(own.length + 40), near = new Float32Array(own.length).fill(99); let sx = 0, sn = 0, mx = 0, mn = 0; const count = [0, 0, 0, 0, 0, 0], sides = [0, 0, 0];
    for (let r = 0; r < NY; r++) for (let k = 0; k < NX; k++) {
      const nx = ((k + 0.5) / NX) * 2 - 1, ny = ((r + 0.5) / NY) * 2 - 1; v.set(nx * tanX, ny * tanY, -1).transformDirection(cam.matrixWorld); const dx = v.x, dy = v.y, dz = v.z; let t = 99, hit = WALL, side = -1;
      // The shell first: floor, ceiling, the three walls.
      if (dy < 0) { const q = -py / dy; if (q < t) { t = q; hit = FLOOR; } } else if (dy > 0) { let q = (T - py) / dy; if (slope) for (const e of [-1, 1]) { const den = dy + e * slope * dx, w1 = (T - py - e * slope * px) / den; if (den > 0 && w1 > 0 && w1 < q && (px + dx * w1) * e >= -0.01) q = w1; } if (q < t) { t = q; hit = CEILING; } }
      if (dz < 0) { const q = (-D - pz) / dz; if (q < t) { t = q; hit = WALL; side = 0; } } if (dx < 0) { const q = (-W - px) / dx; if (q < t) { t = q; hit = WALL; side = 1; } } else if (dx > 0) { const q = (W - px) / dx; if (q < t) { t = q; hit = WALL; side = 2; } }
      const X = px + dx * t, Y = py + dy * t, Z = pz + dz * t;
      if (hit === WALL) { const c = side === 0 ? X : side === 1 ? -Z : Z, q = R.taken[side === 0 ? 'back' : side === 1 ? 'left' : 'right'].find(e => c > e.a && c < e.b && Y > e.y0 && Y < e.y1); if (q) { hit = q.what === 'window' || q.what === 'curtain' ? WINDOW : HUNG; let h = hung.findIndex(e => e.what === `${side}${q.what}${q.a}`); if (h < 0) { h = hung.length; hung.push({ what: `${side}${q.what}${q.a}`, k: 0 }); } if (q.what !== 'curtain') hung[h].k++; } }
      else if (hit === CEILING) { for (const q of tops) { const a = q.half![0], b = q.half![1], ex = X - q.at[0], ey = Y - q.at[1], ez = Z - q.at[2], la = a[0] ** 2 + a[1] ** 2 + a[2] ** 2, lb = b[0] ** 2 + b[1] ** 2 + b[2] ** 2; if (Math.abs(ex * a[0] + ey * a[1] + ez * a[2]) < la && Math.abs(ex * b[0] + ey * b[1] + ez * b[2]) < lb) hit = WINDOW; } }
      else if (hit === FLOOR && o.rugs.some(q => { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), a = X - q.x, b = Z - q.z; return Math.abs(a * c - b * s) < q.hw && Math.abs(a * s + b * c) < q.hd; })) hit = RUG;
      for (let j = 0; j < own.length; j++) {
        const { f, c, s } = own[j], lx = dx * c - dz * s, lz = dx * s + dz * c, [ox, oz] = at[j]; let a = 0, b = t; for (const [p, d, lo, hi] of [[ox, lx, -f.hw, f.hw], [oz, lz, -f.hd, f.hd], [py, dy, f.y0, f.y1]]) { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { b = -1; break; } continue; } const q = (lo - p) / d, w = (hi - p) / d; a = Math.max(a, Math.min(q, w)); b = Math.min(b, Math.max(q, w)); if (a >= b) break; } if (a < b && a > 0.02) { t = a; hit = THING + j; }
      }
      see[i++] = hit; if (hit < THING && hit !== FLOOR && hit !== RUG && t < 1.1) close++; if (hit >= THING) { const j = hit - THING; seen[j]++; near[j] = Math.min(near[j], t); sx += nx; sn++; if (own[j].main) { mx += nx; mn++; } } else { count[hit]++; if (hit === WINDOW || hit === HUNG) { sx += nx * 0.7; sn += 0.7; } if (hit === WALL && side >= 0) sides[side]++; }
    }
    const part = (q: number) => q / n; let value = 0, crowd = 0, whole = 0; for (let j = 0; j < own.length; j++) { if (own[j].small) continue; const q = part(seen[j]), f = own[j].f, face = own[j].faced ? ((px - f.x) * Math.sin(f.yaw) + (pz - f.z) * Math.cos(f.yaw)) / Math.max(0.1, Math.hypot(px - f.x, pz - f.z)) : 1; whole += Math.min(1, q / 0.014) * (0.55 + 0.45 * Math.max(0, Math.min(1, face * 1.35))); if (!own[j].main && near[j] < 1.3) crowd += Math.max(0, q - 0.08); } for (const h of hung) whole += Math.min(1, part(h.k) / 0.01);
    value += 1.5 * (whole / Math.max(1, all)) - 2.2 * crowd - 2.4 * Math.max(0, part(close) - 0.01); const floor = part(count[FLOOR]) + 0.35 * part(count[RUG]), wall = part(count[WALL]), roof = part(count[CEILING]), light = part(count[WINDOW]);
    value -= 1.7 * Math.max(0, floor - 0.2) + 1.1 * Math.max(0, wall - 0.24) + 1.3 * Math.max(0, roof - (slope ? 0.26 : 0.1)); value += 0.45 * Math.min(1, light / 0.08) - 1.6 * Math.max(0, light - 0.2);
    if (o.main) { const m = part(mn); value += 0.7 * Math.min(1, m / 0.09) - 1.2 * Math.max(0, m - 0.24); if (mn) value -= 0.5 * Math.max(0, Math.abs(mx / mn) - 0.34); }
    if (sn) value -= 0.35 * Math.abs(sx / sn); return value;
  };
  /** How much of the main thing is cut off by the edge of the picture. */
  const cut = (): number => { const f = feet.find(q => q.name === o.main); if (!f) return 0; const c = Math.cos(f.yaw), s = Math.sin(f.yaw); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const y of [f.y0, f.y1]) { v.set(f.x + a * f.hw * c + b * f.hd * s, y, f.z - a * f.hw * s + b * f.hd * c).applyMatrix4(cam.matrixWorldInverse); const d = Math.max(0.1, -v.z), X = v.x / (d * tanX), Y = v.y / (d * tanY); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const e = (q: number) => Math.max(-0.95, Math.min(0.95, q)), big = (x1 - x0) * (y1 - y0); return big > 0 ? 1 - ((e(x1) - e(x0)) * (e(y1) - e(y0))) / big : 0; };
  /** What is written or painted large on a wall is shown whole or not at all: a blackboard with its last letters gone looks like a mistake. */
  const boards = (['back', 'left', 'right'] as const).flatMap(w => R.taken[w].filter(q => q.b - q.a > 1.15 && q.b - q.a < 4.5 && q.y0 > 0.6 && q.y1 - q.y0 > 0.5 && !/window|curtain|door|fire|alcove|rail|barre|coat|mirror|shelf|tools|plates/i.test(q.what)).map(q => [q.a, q.b].flatMap(c => [q.y0, q.y1].map((y): [number, number, number] => (w === 'back' ? [c, y, -D] : w === 'left' ? [-W, y, -c] : [W, y, c])))));
  const trimmed = (): number => { let worst = 0; for (const p of boards) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = 0; for (const q of p) { v.set(...q).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.1) behind++; const d = Math.max(0.1, -v.z), X = v.x / (d * tanX), Y = v.y / (d * tanY); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } const e = (q: number) => Math.max(-0.97, Math.min(0.97, q)), all1 = (x1 - x0) * (y1 - y0), kept = all1 > 0 ? ((e(x1) - e(x0)) * (e(y1) - e(y0))) / all1 : 0; if (behind < 4 && kept > 0.05) worst = Math.max(worst, 1 - kept); } return worst; };
  for (const u of [-0.72, -0.5, -0.26, 0, 0.26, 0.5, 0.72]) for (let yaw = -42; yaw <= 42; yaw += 7) for (const down of R.h > 3.7 ? [-6, -1, 4, 9] : [4, 8, 12.5]) {
    // As far back as the open side lets it see nothing but the room, then nearer by steps.
    const x = u * W; let far: number | null = null; for (let z = D + 5; z > D - 0.1; z -= 0.12) { look(x, z, yaw, down); if (o.ok(cam)) { far = z; break; } } far ??= D - 0.12;
    for (const step of [0, 0.45, 0.95, 1.6]) { const z = far - step; if (z < D * 0.1 || !o.stands(x, z)) continue; look(x, z, yaw, down); if (!o.ok(cam)) continue; const s = score() - 1.7 * cut() - (boards.length ? 0.9 * trimmed() : 0) - 0.0022 * Math.abs(yaw) - 0.05 * step; if (!best || s > best.score) best = { x, z, yaw, down, score: s }; }
  }
  return best;
}
