// What falls, topples, bounces, rolls or slides. Whoever describes a scene can say that the bottle topples, and cannot say how long that takes and how it comes to rest: it goes here as a thing of its size and its shape
// goes: on Earth, or where the pull is weaker, and as what it is made of goes (matter.ts). How it goes is worked out once and kept as a table, so that any moment can be looked at by itself and is the same every time.
import * as THREE from 'three';
import { mended } from '../mend.ts';
import { EARTH, type Matter } from '../matter.ts';

export const TUMBLES = ['topples', 'falls', 'bounces', 'rolls', 'slides'] as const; export type TumbleKind = (typeof TUMBLES)[number];
const LIKE: [RegExp, TumbleKind][] = [[/^(?:toppl|tip|keel|knock|tumbl|overturn|fall(?:s|ing)?[- ]over|falls?[- ]?down)/, 'topples'], [/^(?:fall|drop|plung|plummet|crash|land)/, 'falls'], [/^(?:bounc|hop|jump)/, 'bounces'], [/^roll/, 'rolls'], [/^(?:slid|slip|skid|glid)/, 'slides']];
/** Which of these a word means; null where it is something else that moves, a disc or a pendulum. */
export const tumbleIn = (asked: unknown): TumbleKind | null => { const w = String(typeof asked === 'string' ? asked : asked && typeof asked === 'object' ? (asked as { kind?: unknown }).kind ?? '' : '').toLowerCase().trim(); return w ? LIKE.find(([r]) => r.test(w))?.[1] ?? null : null; };
const STEP = 1 / 240;
/** Where nothing says what it is made of, what slides stops as if the floor took this much from it each second. */
const SLOWS = 1.6 / EARTH;
export interface Tumble { kind: TumbleKind | 'swings'; seconds: number; /** It begins again by itself. */ loop: boolean; /** Where it is at a time: what goes before the frame it stands in. */ at(t: number, out: THREE.Matrix4): THREE.Matrix4 }

type V2 = [number, number];
/** The convex outline of points in a plane, against the clock. */
function outline(points: V2[]): V2[] {
  const l = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]), half = (list: V2[]): V2[] => { const h: V2[] = []; for (const p of list) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 1e-12) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(l), ...half(l.reverse())];
}
/** The middle of what an outline encloses. */
function weightOf(o: V2[]): V2 { let A = 0, x = 0, y = 0; o.forEach((p, i) => { const q = o[(i + 1) % o.length], k = p[0] * q[1] - q[0] * p[1]; A += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; }); return Math.abs(A) < 1e-12 ? o[0] : [x / (3 * A), y / (3 * A)]; }
/** `points`: of all of it where it stands, in the world. `to`: a place that was said, by a name or by numbers. */
export function tumble(where: string, asked: unknown, points: THREE.Vector3[], to: (x: unknown) => THREE.Vector3 | null, G = EARTH, matter: Matter | null = null): Tumble | null {
  const kind = tumbleIn(asked); if (!kind || points.length < 4) return null; const o = (asked && typeof asked === 'object' ? asked : {}) as Record<string, unknown>, n = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
  const box = new THREE.Box3().setFromPoints(points), S = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), foot = box.min.y, H = Math.max(1e-3, S.y), wait = n(o.after, 0, 60, kind === 'bounces' ? 0 : 0.4), rest = 1.6;
  // Towards what was said; else to the right, and a little towards whoever looks.
  const said = o.towards ?? o.to ?? (Array.isArray(o.along) ? (o.along as unknown[]).at(-1) : undefined), SIDE: Record<string, [number, number]> = { left: [-1, 0.15], right: [1, 0.15], front: [0.1, 1], viewer: [0.1, 1], forwards: [0.1, 1], back: [0.1, -1], behind: [0.1, -1], away: [0.1, -1] }, word = typeof said === 'string' ? SIDE[said.toLowerCase().replace(/^to the |^the /, '')] : undefined, goal = word ? null : to(said), way = word ? new THREE.Vector3(word[0], 0, word[1]) : goal ? new THREE.Vector3(goal.x - mid.x, 0, goal.z - mid.z) : new THREE.Vector3(1, 0, 0.2); const gone = way.length(); if (gone < 1e-3) way.set(1, 0, 0.2); way.normalize();
  // What has straight sides goes over the edge that lies nearest to that way, and not over a corner.
  if (kind === 'topples') { const f = outline(points.filter(p => p.y < foot + 0.04 * H + 1e-4).map(p => [p.x, p.z])), all = Math.max(...f.map(p => Math.hypot(p[0] - mid.x, p[1] - mid.z))); let best = 0.64; for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.6 * all) continue; const x = (b[1] - a[1]) / l, z = -(b[0] - a[0]) / l, d = x * way.x + z * way.z; if (d > best) { best = d; way.set(x, 0, z); } } }
  const axis = new THREE.Vector3(0, 1, 0).cross(way).normalize(), Q = new THREE.Quaternion(), A = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  /** Turned about a point by an angle towards the way it goes, and taken so far. */
  const turned = (out: THREE.Matrix4, about: THREE.Vector3, angle: number, dx = 0, dy = 0): THREE.Matrix4 => out.compose(P.copy(about).addScaledVector(way, dx).setY(about.y + dy), Q.setFromAxisAngle(axis, angle), one).multiply(A.makeTranslation(-about.x, -about.y, -about.z));
  const table = (first: number[], span: number): ((t: number) => number) => t => { const x = Math.max(0, Math.min(first.length - 1, (t / span) * (first.length - 1))), i = Math.min(first.length - 2, Math.floor(x)); return first.length < 2 ? first[0] ?? 0 : first[i] + (first[i + 1] - first[i]) * (x - i); };

  if (kind === 'topples') {
    // Seen from the side its outline goes over the ground edge by edge, as a book goes over its spine, until its weight is over the side it lies on: a bottle comes down on its belly and rolls on to its neck.
    const out = outline(points.map(p => [(p.x - mid.x) * way.x + (p.z - mid.z) * way.z, p.y - foot])), deep = Math.min(...out.map(p => p[1])), first = out.reduce((b, p, k) => (p[1] < deep + 1e-5 * H && (b < 0 || p[0] > out[b][0]) ? k : b), -1), V = out.map((_, k) => out[(first + k) % out.length]), next = (k: number): V2 => V[(k + 1) % V.length], long = V.map((v, k) => Math.hypot(next(k)[0] - v[0], next(k)[1] - v[1])), turn = V.map((v, k) => { const a = Math.atan2(next(k)[1] - v[1], next(k)[0] - v[0]); return a < -1e-9 ? a + 2 * Math.PI : Math.max(0, a); }), c = weightOf(V), lies = V.map((v, k) => { const l = Math.max(1e-9, long[k]), t = ((c[0] - v[0]) * (next(k)[0] - v[0]) + (c[1] - v[1]) * (next(k)[1] - v[1])) / l; return t > 0 && t < l && l > 0.05 * H && turn[k] > 0.02; }), last = Math.max(0, lies.indexOf(true)), end = turn[last] || Math.PI / 2, X = [V[0][0]]; for (let k = 0; k < V.length; k++) X.push(X[k] + long[k]);
    if (H < 0.7 * Math.max(S.x, S.z)) mended(`${where} move: it is broader than it is high and does not topple by itself; it is tipped over all the same`);
    const on = (a: number): number => { let k = 0; while (k < last && turn[k] <= a) k++; return k; }, over = (a: number): number => { const v = V[on(a)]; return (c[0] - v[0]) * Math.cos(a) + (c[1] - v[1]) * Math.sin(a); }; let lean = 0; while (lean < end - 0.03 && over(lean) < 0) lean += 0.002;
    // Pushed until it stands on its edge, slower and slower; from there on it falls, and rebounds a little where it comes to lie.
    const k2 = (H * H + Math.max(S.x, S.z) ** 2) / 12, push = 0.28 + 0.3 * Math.sqrt(H), T: number[] = [], high = Math.max(0.05 * H, c[1]); for (let t = 0; t < push; t += STEP) { const u = t / push; T.push((lean + 0.012) * (1 - (1 - u) ** 2)); }
    let a = lean + 0.012, w = 0.12 * Math.sqrt((G * high) / (high * high + k2)), hits = 0; for (let i = 0; i < 4800 && hits < 4; i++) { const v = V[on(a)], r2 = (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2, was = on(a); w += ((G * over(a)) / (r2 + k2)) * STEP; a += w * STEP; if (on(a) > was && long[was] > 0.05 * H) w *= 0.8; if (a >= end) { a = end; w = -0.27 * w; hits++; if (Math.abs(w) < 0.12) break; } T.push(a); } T.push(end);
    const span = (T.length - 1) * STEP, at = table(T, span), pivot = new THREE.Vector3(); return { kind, loop: false, seconds: wait + span + rest, at: (t, out2) => { const b = at(t - wait), k = on(Math.min(b, end - 1e-9)), v = V[k]; return turned(out2, pivot.set(mid.x + way.x * v[0], foot + v[1], mid.z + way.z * v[0]), b, X[k] - v[0], -v[1]); } };
  }
  if (kind === 'falls' || kind === 'bounces') {
    // From as high as was said over the place where it stands; a ball goes on bouncing, other things come to rest.
    // A ball of which the stuff is known comes to rest, a lively one later than a dull one; one of which nothing is known goes on.
    const high = n(o.from ?? o.high ?? o.height, 0.01, 200, kind === 'bounces' ? Math.max(0.5, 3 * H) : Math.max(0.7, 1.4 * H)), T0 = Math.sqrt((2 * high) / G); if (kind === 'bounces' && !matter) { const T1 = 2 * T0, times = Math.max(1, Math.round(4 / T1)); return { kind, loop: true, seconds: times * T1, at: (t, out) => { const u = ((((t / T1) % 1) + 1) % 1) * 2 - 1, x = (1 - Math.abs(u)) * T0; /* at its highest at nought */ return out.makeTranslation(0, Math.max(0, high - (G * (T0 - x < 0 ? 0 : Math.min(x, T0)) ** 2) / 2), 0); } }; }
    const e = n(o.bounce, 0, 0.9, matter?.bounce ?? 0.24), legs: { t0: number; v: number; h: number }[] = [{ t0: 0, v: 0, h: high }]; let t = T0, v = G * T0 * e; while (v > 0.16 && legs.length < 30) { legs.push({ t0: t, v, h: 0 }); t += (2 * v) / G; v *= e; } const span = t; return { kind, loop: false, seconds: wait + span + rest, at: (time, out) => { const x = Math.max(0, time - wait), l = [...legs].reverse().find(q => x >= q.t0)!, u = x - l.t0; return out.makeTranslation(0, x >= span ? 0 : Math.max(0, l.h + l.v * u - (G * u * u) / 2), 0); } };
  }
  // Over the ground, slower and slower, to where it was said to go; what rolls turns as far as it goes.
  // What slides is slowed by μg: the same push takes ice far and rubber a little way, v²/2μg.
  const slows = kind === 'rolls' ? (0.35 / EARTH) * G : (matter?.friction ?? SLOWS) * G, usual = Math.max(1.2, 5 * H), told = goal && gone > 0.02 ? gone : typeof (o.far ?? o.distance) === 'number' ? n(o.far ?? o.distance, 0.02, 200, usual) : null, push = n(o.speed, 0.05, 30, Math.sqrt(2 * SLOWS * G * usual)), far = told ?? (matter && kind === 'slides' ? Math.min(6 * usual, (push * push) / (2 * slows)) : usual), v0 = typeof o.speed === 'number' && told !== null ? push : matter && kind === 'slides' && told === null ? Math.sqrt(2 * slows * far) : n(o.speed, 0.05, 30, Math.max(0.5, Math.sqrt(2 * slows * far))), span = (2 * far) / v0, radius = 0.5 * H, middle = new THREE.Vector3(mid.x, foot + radius, mid.z); return { kind, loop: false, seconds: wait + span + rest, at: (t, out) => { const u = Math.max(0, Math.min(1, (t - wait) / span)), x = far * (1 - (1 - u) ** 2); return kind === 'rolls' ? turned(out, middle, x / radius, x) : out.makeTranslation(way.x * x, 0, way.z * x); } };
}

/** What hangs swings about where it is tied, as long as the scene goes: as a weight on a line of its length, a little slower the wider it swings. `middle`: of the thing, as it hangs at rest. */
export function swing(asked: unknown, pivot: THREE.Vector3, middle: THREE.Vector3, G = EARTH): Tumble {
  const o = (asked && typeof asked === 'object' ? asked : {}) as Record<string, unknown>, said = o.swing ?? o.angle ?? o.degrees, A = THREE.MathUtils.degToRad(typeof said === 'number' && Number.isFinite(said) ? Math.min(80, Math.max(1, said)) : 20);
  const L = Math.max(0.02, pivot.y - middle.y), seconds = 2 * Math.PI * Math.sqrt(L / Math.max(0.1, G)) * (1 + (A * A) / 16), along = String(o.towards ?? ''), axis = /front|back|viewer|away/.test(along) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const Q = new THREE.Quaternion(), back = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  return { kind: 'swings', loop: true, seconds, at: (t, out) => out.compose(pivot, Q.setFromAxisAngle(axis, A * Math.cos((2 * Math.PI * t) / seconds)), one).multiply(back.makeTranslation(-pivot.x, -pivot.y, -pivot.z)) };
}
