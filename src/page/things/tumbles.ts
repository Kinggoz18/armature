// What falls, topples, bounces, rolls or slides. Whoever describes a scene can say that the bottle topples, and cannot say how long that takes and how it comes to rest: it goes here as a thing of its size and its shape
// goes on Earth. How it goes is worked out once and kept as a table, so that any moment can be looked at by itself and is the same every time.
import * as THREE from 'three';
import { mended } from '../mend.ts';

export const TUMBLES = ['topples', 'falls', 'bounces', 'rolls', 'slides'] as const; export type TumbleKind = (typeof TUMBLES)[number];
const LIKE: [RegExp, TumbleKind][] = [[/^(?:toppl|tip|keel|knock|tumbl|overturn|fall(?:s|ing)?[- ]over|falls?[- ]?down)/, 'topples'], [/^(?:fall|drop|plung|plummet|crash|land)/, 'falls'], [/^(?:bounc|hop|jump)/, 'bounces'], [/^roll/, 'rolls'], [/^(?:slid|slip|skid|glid)/, 'slides']];
/** Which of these a word means; null where it is something else that moves, a disc or a pendulum. */
export const tumbleIn = (asked: unknown): TumbleKind | null => { const w = String(typeof asked === 'string' ? asked : asked && typeof asked === 'object' ? (asked as { kind?: unknown }).kind ?? '' : '').toLowerCase().trim(); return w ? LIKE.find(([r]) => r.test(w))?.[1] ?? null : null; };
const G = 9.81, STEP = 1 / 240;
export interface Tumble { kind: TumbleKind; seconds: number; /** It begins again by itself. */ loop: boolean; /** Where it is at a time: what goes before the frame it stands in. */ at(t: number, out: THREE.Matrix4): THREE.Matrix4 }

/** `points`: of all of it where it stands, in the world. `to`: a place that was said, by a name or by numbers. */
export function tumble(where: string, asked: unknown, points: THREE.Vector3[], to: (x: unknown) => THREE.Vector3 | null): Tumble | null {
  const kind = tumbleIn(asked); if (!kind || points.length < 4) return null; const o = (asked && typeof asked === 'object' ? asked : {}) as Record<string, unknown>, n = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
  const box = new THREE.Box3().setFromPoints(points), S = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), foot = box.min.y, H = Math.max(1e-3, S.y), wait = n(o.after, 0, 60, kind === 'bounces' ? 0 : 0.4), rest = 1.6;
  // Towards what was said; else to the right, and a little towards whoever looks.
  const said = o.towards ?? o.to ?? (Array.isArray(o.along) ? (o.along as unknown[]).at(-1) : undefined), SIDE: Record<string, [number, number]> = { left: [-1, 0.15], right: [1, 0.15], front: [0.1, 1], viewer: [0.1, 1], forwards: [0.1, 1], back: [0.1, -1], behind: [0.1, -1], away: [0.1, -1] }, word = typeof said === 'string' ? SIDE[said.toLowerCase().replace(/^to the |^the /, '')] : undefined, goal = word ? null : to(said), way = word ? new THREE.Vector3(word[0], 0, word[1]) : goal ? new THREE.Vector3(goal.x - mid.x, 0, goal.z - mid.z) : new THREE.Vector3(1, 0, 0.2); const gone = way.length(); if (gone < 1e-3) way.set(1, 0, 0.2); way.normalize();
  const axis = new THREE.Vector3(0, 1, 0).cross(way).normalize(), Q = new THREE.Quaternion(), A = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  /** Turned about a point by an angle towards the way it goes, and taken so far. */
  const turned = (out: THREE.Matrix4, about: THREE.Vector3, angle: number, dx = 0, dy = 0): THREE.Matrix4 => out.compose(P.copy(about).addScaledVector(way, dx).setY(about.y + dy), Q.setFromAxisAngle(axis, angle), one).multiply(A.makeTranslation(-about.x, -about.y, -about.z));
  const table = (first: number[], span: number): ((t: number) => number) => t => { const x = Math.max(0, Math.min(first.length - 1, (t / span) * (first.length - 1))), i = Math.min(first.length - 2, Math.floor(x)); return first.length < 2 ? first[0] ?? 0 : first[i] + (first[i + 1] - first[i]) * (x - i); };

  if (kind === 'topples') {
    // About the outermost place of its foot on that side; it lies when the next place of it comes down, the rim of a glass or the shoulder of a bottle.
    const s = (p: THREE.Vector3): number => (p.x - mid.x) * way.x + (p.z - mid.z) * way.z, low = points.filter(p => p.y < foot + 0.02 * H + 1e-4), d = Math.max(...low.map(s)), pivot = new THREE.Vector3(mid.x + way.x * d, foot, mid.z + way.z * d); let end = Math.PI; for (const p of points) { const a = s(p) - d, y = p.y - foot; if (Math.hypot(a, y) < 0.05 * H || y < 0.012 * H) continue; end = Math.min(end, Math.atan2(y, a)); }
    if (H < 0.7 * Math.max(S.x, S.z)) mended(`${where} move: it is broader than it is high and does not topple by itself; it is tipped over all the same`);
    const hc = 0.45 * H, back = Math.max(0.01 * H, d), r = Math.hypot(back, hc), lean = Math.atan2(back, hc), k2 = (H * H + Math.max(S.x, S.z) ** 2) / 12, push = 0.28 + 0.3 * Math.sqrt(H), T: number[] = []; if (end <= lean + 0.02) end = Math.max(end, lean + 0.05);
    // Pushed until it stands on its edge, slower and slower; from there on it falls, and rebounds a little where it comes down.
    for (let t = 0; t < push; t += STEP) { const u = t / push; T.push((lean + 0.012) * (1 - (1 - u) ** 2)); } let a = lean + 0.012, w = 0.12 * Math.sqrt((G * r) / (r * r + k2)), hits = 0; for (let i = 0; i < 2400 && hits < 4; i++) { w += ((G * r * Math.sin(a - lean)) / (r * r + k2)) * STEP; a += w * STEP; if (a >= end) { a = end; w = -0.27 * w; hits++; if (Math.abs(w) < 0.12) break; } T.push(a); } T.push(end);
    const span = (T.length - 1) * STEP, at = table(T, span); return { kind, loop: false, seconds: wait + span + rest, at: (t, out) => turned(out, pivot, at(t - wait)) };
  }
  if (kind === 'falls' || kind === 'bounces') {
    // From as high as was said over the place where it stands; a ball goes on bouncing, other things come to rest.
    const high = n(o.from ?? o.high ?? o.height, 0.01, 200, kind === 'bounces' ? Math.max(0.5, 3 * H) : Math.max(0.7, 1.4 * H)), T0 = Math.sqrt((2 * high) / G); if (kind === 'bounces') { const T1 = 2 * T0, times = Math.max(1, Math.round(4 / T1)); return { kind, loop: true, seconds: times * T1, at: (t, out) => { const u = ((((t / T1) % 1) + 1) % 1) * 2 - 1, x = (1 - Math.abs(u)) * T0; /* at its highest at nought */ return out.makeTranslation(0, Math.max(0, high - (G * (T0 - x < 0 ? 0 : Math.min(x, T0)) ** 2) / 2), 0); } }; }
    const e = n(o.bounce, 0, 0.9, 0.24), legs: { t0: number; v: number; h: number }[] = [{ t0: 0, v: 0, h: high }]; let t = T0, v = G * T0 * e; while (v > 0.16 && legs.length < 14) { legs.push({ t0: t, v, h: 0 }); t += (2 * v) / G; v *= e; } const span = t; return { kind, loop: false, seconds: wait + span + rest, at: (time, out) => { const x = Math.max(0, time - wait), l = [...legs].reverse().find(q => x >= q.t0)!, u = x - l.t0; return out.makeTranslation(0, x >= span ? 0 : Math.max(0, l.h + l.v * u - (G * u * u) / 2), 0); } };
  }
  // Over the ground, slower and slower, to where it was said to go; what rolls turns as far as it goes.
  const far = goal && gone > 0.02 ? gone : n(o.far ?? o.distance, 0.02, 200, Math.max(1.2, 5 * H)), v0 = n(o.speed, 0.05, 30, Math.max(0.5, Math.sqrt(2 * (kind === 'rolls' ? 0.35 : 1.6) * far))), span = (2 * far) / v0, radius = 0.5 * H, middle = new THREE.Vector3(mid.x, foot + radius, mid.z); return { kind, loop: false, seconds: wait + span + rest, at: (t, out) => { const u = Math.max(0, Math.min(1, (t - wait) / span)), x = far * (1 - (1 - u) ** 2); return kind === 'rolls' ? turned(out, middle, x / radius, x) : out.makeTranslation(way.x * x, 0, way.z * x); } };
}
