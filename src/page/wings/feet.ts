// Legs and feet: a horny shank with its rows of plates, a knob of a joint, toes with their pads, and claws. On the ground the toes lie
// flat; on a perch each one walks round it until its length is used up, whatever the perch is, so that a foot really holds a twig, a wire
// or the edge of a wall.
import * as THREE from 'three';
import { chance, clamp, deg, lerp, light, mixed, rgb, smooth, type RGB } from './words.ts';
import { join } from './bill.ts';
import type { Leg } from './stance.ts';

export const FEET = ['perching', 'webbed', 'wading', 'talons', 'running'] as const;
export type FeetKind = (typeof FEET)[number];
export const FEET_LIKE: Record<string, FeetKind> = { web: 'webbed', duck: 'webbed', swimming: 'webbed', paddles: 'webbed', claws: 'talons', raptor: 'talons', grasping: 'talons', long: 'wading', thin: 'wading', walking: 'running', scratching: 'running', perch: 'perching', songbird: 'perching' };
/** What the feet stand on: the nearest place of it, and the way out there. */
export type Under = (p: THREE.Vector3) => { p: THREE.Vector3; n: THREE.Vector3 } | null;
export interface FeetSpec { kind: FeetKind; thick: number; toes: number; color: string; claw: string; /** How far down the leg is clothed: 0 bare from the body on, 1 to the toes. */ clothed: number }

/** A round thing along points, its colour by the way along and round it. */
export function tube(path: THREE.Vector3[], r: (f: number) => number, sides: number, steps: number, color: (f: number, a: number) => RGB, o: { front?: THREE.Vector3; flat?: number; relief?: (f: number, a: number) => number } = {}): THREE.BufferGeometry {
  const c = path.length > 2 ? new THREE.CatmullRomCurve3(path, false, 'centripetal') : new THREE.LineCurve3(path[0], path[1]), pos: number[] = [], col: number[] = [], idx: number[] = [], U = (o.front ?? new THREE.Vector3(0, 0, 1)).clone(), S = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) { const f = i / steps, p = c.getPoint(f), t = c.getTangent(f).normalize(); U.addScaledVector(t, -U.dot(t)); if (U.lengthSq() < 1e-8) U.set(1, 0, 0).addScaledVector(t, -t.x); U.normalize(); S.crossVectors(t, U); for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2, q = r(f) * (1 + (o.relief?.(f, a) ?? 0)), k = light(color(f, a)); pos.push(...p.clone().addScaledVector(U, Math.cos(a) * q * (o.flat ?? 1)).addScaledVector(S, Math.sin(a) * q).toArray()); col.push(k[0], k[1], k[2]); } }
  for (let i = 0; i < steps; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
  for (const [i, first] of [[0, true], [steps, false]] as const) { const m = pos.length / 3, p = c.getPoint(i / steps); pos.push(p.x, p.y, p.z); col.push(col[3 * i * sides], col[3 * i * sides + 1], col[3 * i * sides + 2]); for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); if (first) idx.push(m, b, a); else idx.push(m, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function layFeet(legs: Leg[], s: FeetSpec, under: Under | null, seed: number): { skin: THREE.BufferGeometry | null; claws: THREE.BufferGeometry | null } {
  const out: THREE.BufferGeometry[] = [], nails: THREE.BufferGeometry[] = [], base = rgb(s.color), dark = mixed(base, [0.05, 0.04, 0.04], 0.5), pale = mixed(base, [1, 0.95, 0.88], 0.22), horn = rgb(s.claw), R = s.thick / 2, K = s.kind;
  // Yaw of each toe, how long it is beside the middle one; the last is the hind toe.
  const toes: [number, number][] = K === 'webbed' ? [[-31, 0.94], [0, 1], [31, 0.86], [168, 0.24]] : K === 'talons' ? [[-34, 0.84], [2, 1], [36, 0.8], [178, 0.74]] : K === 'running' ? [[-33, 0.84], [0, 1], [33, 0.8]] : K === 'wading' ? [[-36, 0.88], [0, 1], [34, 0.82], [176, 0.52]] : [[-30, 0.78], [0, 1], [30, 0.76], [180, 0.7]], clawLong = { perching: 0.34, webbed: 0.13, wading: 0.17, talons: 0.62, running: 0.18 }[K], clawBend = { perching: 92, webbed: 40, wading: 44, talons: 118, running: 34 }[K], stout = { perching: 0.8, webbed: 0.7, wading: 0.72, talons: 1.05, running: 0.95 }[K];
  for (const [li, l] of legs.entries()) {
    const at = l.foot.clone(), up = l.up.clone().normalize(), ahead = l.ahead.clone().addScaledVector(up, -l.ahead.dot(up)).normalize(), side = new THREE.Vector3().crossVectors(up, ahead).normalize(), sole = R * 0.95, joint = at.clone().addScaledVector(up, sole + R * 0.5), shin = l.ankle.distanceTo(joint), bare = clamp((s.clothed - 0.44) / 0.56);
    // The shank from the joint down, plates across its front, a net of small ones behind; over the joint as much as shows.
    if (bare < 0.97) { const a = l.ankle.clone().lerp(joint, bare), top = bare > 0 ? null : l.ankle.clone().lerp(l.knee, clamp(0.5 - s.clothed, 0.06, 0.5) / 0.44 * 0.9 + 0.12), pts = top ? [top, l.ankle.clone().lerp(top, 0.18), l.ankle, l.ankle.clone().lerp(joint, 0.1), l.ankle.clone().lerp(joint, 0.55), joint] : [a, joint], k0 = top ? 0.4 : 0, plates = Math.max(6, Math.round(shin / (R * 1.5))); out.push(tube(pts, f => R * (0.86 + 0.42 * Math.exp(-(((f - k0) / 0.05) ** 2)) * (top ? 1 : 0) + 0.24 * smooth(0.9, 1, f)), 12, Math.min(90, 18 + plates * 4), (f, an) => { const front = Math.cos(an), p = Math.abs(((f * plates * 1.3) % 1) - 0.5) * 2, groove = front > 0.1 ? smooth(0.8, 0.98, p) : smooth(0.55, 0.9, Math.abs(Math.sin(f * plates * 7 + an * 5))) * 0.5; return mixed(mixed(base, pale, 0.4 * front * (1 - p)), dark, 0.1 + 0.4 * groove + 0.12 * (chance(Math.floor(f * plates * 1.3) + li * 50, seed) - 0.5)); }, { front: ahead, relief: (f, an) => (Math.cos(an) > 0.1 ? -0.07 * smooth(0.78, 0.98, Math.abs(((f * plates * 1.3) % 1) - 0.5) * 2) : 0) })); }
    const paths: THREE.Vector3[][] = [];
    toes.forEach(([yaw0, share], ti) => {
      const hind = ti === 3, yaw = deg(yaw0 * (l.mode === 'fist' || l.mode === 'limp' ? 0.4 : l.mode === 'open' ? 1.1 : 1)) * l.side, long = s.toes * share, r0 = R * stout * (hind ? 0.92 : 1), dir = ahead.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(side, Math.sin(yaw)), n = 7, path: THREE.Vector3[] = [joint.clone().addScaledVector(up, -R * 0.1)], ups: THREE.Vector3[] = [up.clone()], step = long / n; let p = at.clone().addScaledVector(dir, R * 0.5), d = dir.clone(), nn = up.clone();
      const bend = l.mode === 'fist' ? 34 : l.mode === 'limp' ? 7 : l.mode === 'lifted' ? 17 : l.mode === 'open' ? (hind ? 16 : 11) : 0; let was = p.clone();
      for (let i = 0; i < n; i++) {
        p = was.clone().addScaledVector(d, step); const h = under && (l.mode === 'grip' || l.mode === 'flat') ? under(p) : null;
        // Round what it holds: the next place is the nearest on it, and the toe goes on from there the way it was going.
        if (h && h.p.distanceTo(p) < long * 1.2) { const q = h.p; d = q.clone().sub(was); d.addScaledVector(h.n, -d.dot(h.n)); if (d.lengthSq() < 1e-12) d.copy(dir); d.normalize(); p = was.clone().addScaledVector(d, step); const g = under!(p); if (g) { p = g.p.clone(); nn = g.n.clone(); } was = p.clone(); }
        else { if (bend) { const ax = new THREE.Vector3().crossVectors(d, nn).normalize(), a = -deg(bend * (0.6 + 0.6 * (i / n))); d.applyAxisAngle(ax, a); nn.applyAxisAngle(ax, a); p = was.clone().addScaledVector(d, step); } was = p.clone(); }
        const f = (i + 1) / n, r = r0 * lerp(1, 0.62, f); path.push(p.clone().addScaledVector(nn, r * 0.88)); ups.push(nn.clone());
      }
      paths.push(path); const joints = hind ? 2 : 3; out.push(tube(path, f => r0 * lerp(1.02, 0.6, f) * (1 + 0.15 * Math.cos(f * joints * 2 * Math.PI + 3.4) * smooth(0.12, 0.3, f)), 10, 34, (f, an) => { const plates = 15, q = Math.abs(((f * plates) % 1) - 0.5) * 2, topSide = Math.cos(an) > 0 ? smooth(0.76, 0.98, q) : 0.25 * smooth(0.4, 0.9, Math.abs(Math.sin(f * 60 + an * 4))); return mixed(mixed(base, pale, 0.3 * (1 - q)), dark, 0.08 + 0.36 * topSide); }, { front: up, relief: (f, an) => (Math.cos(an) > 0.2 ? -0.06 * smooth(0.78, 0.98, Math.abs(((f * 15) % 1) - 0.5) * 2) : 0) }));
      // The claw goes on from the toe and bends down and in.
      const e = path[path.length - 1], cl = Math.max(long * clawLong, r0 * 1.1), ax = new THREE.Vector3().crossVectors(d, nn).normalize(), claw: THREE.Vector3[] = [e.clone().addScaledVector(d, -r0 * 0.5)], cd = d.clone().addScaledVector(nn, 0.34).normalize(), m = 6; let q = e.clone(); for (let i = 0; i < m; i++) { claw.push(q.clone()); cd.applyAxisAngle(ax, -deg((clawBend + 18) / m)); q = q.clone().addScaledVector(cd, cl / m); } claw.push(q);
      const flatOn = l.mode === 'flat' && !under ? 0.002 : -1; if (flatOn > 0) for (const c of claw) c.y = Math.max(c.y, l.foot.y + flatOn); else if (under && (l.mode === 'grip' || l.mode === 'flat')) claw.forEach((c, i) => { const g = under(c), s = g ? c.clone().sub(g.p).dot(g.n) - r0 * 0.5 * (1 - i / claw.length) : 0; if (s < 0) c.addScaledVector(g!.n, -s); }); nails.push(tube(claw, f => r0 * 0.58 * Math.max(0.03, 1 - f ** 1.35), 8, 14, f => mixed(horn, mixed(horn, [1, 0.96, 0.9], 0.25), 0.5 * (1 - f)), { front: up, flat: 1.15 }));
    });
    if (K === 'webbed') for (const [a, b] of [[0, 1], [1, 2]]) {
      const A = new THREE.CatmullRomCurve3(paths[a], false, 'centripetal'), B = new THREE.CatmullRomCurve3(paths[b], false, 'centripetal'), NU = 12, NV = 10, pos: number[] = [], col: number[] = [], idx: number[] = [], web = light(mixed(base, dark, 0.22)), shut = l.mode === 'limp' || l.mode === 'fist' ? 0.5 : 0.2; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const v = j / NV, u = (i / NU) * (0.97 - shut * Math.sin(Math.PI * v)), p = A.getPoint(u).lerp(B.getPoint(u), v).addScaledVector(up, -R * 0.45 * Math.sin(Math.PI * v)), k = 1 - 0.16 * Math.abs(Math.sin(v * 9 + u * 3)) - 0.1 * smooth(0.8, 1, i / NU); pos.push(p.x, p.y, p.z); col.push(web[0] * k, web[1] * k, web[2] * k); }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const p = i * (NV + 1) + j, q = p + NV + 1; idx.push(p, p + 1, q, p + 1, q + 1, q, p, q, p + 1, p + 1, q, q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx.slice(0)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length }, (_, i) => up.getComponent(i % 3)), 3)); out.push(g);
    }
  }
  return { skin: out.length ? join(out) : null, claws: nails.length ? join(nails) : null };
}
