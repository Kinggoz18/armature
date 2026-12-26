// How what has no backbone moves. An arm that lies on the ground holds on with its suckers while the body goes past, lets go, and is laid down again further ahead; a mantle or a bell draws together, pushes
// water out behind it and glides; threads trail after; a crown of arms sways with the water. Every arm is a line with a chain of bones along it, and how far each of them is from where it was built is a function
// of the time alone, so a round closes on itself.
import * as THREE from 'three';
import { askedWay, Bones, eased, follow, kindOf, newAt, TAU, wrap, type Mover, type MoveSpec } from '../wings/going.ts';
import { chance } from './hair.ts';

export const LIMP_MOVES = ['creep', 'swim', 'drift', 'stir'] as const; export type LimpMove = (typeof LIMP_MOVES)[number];
const LIKE: Record<string, LimpMove> = { crawl: 'creep', crawling: 'creep', creeping: 'creep', walk: 'creep', walking: 'creep', climb: 'creep', hunt: 'creep', slide: 'creep', run: 'creep', jet: 'swim', jetting: 'swim', swimming: 'swim', dart: 'swim', flee: 'swim', glide: 'swim', dive: 'swim', drifting: 'drift', float: 'drift', floating: 'drift', pulse: 'drift', pulsing: 'drift', pulsate: 'drift', bob: 'drift', hover: 'drift', idle: 'stir', sway: 'stir', swaying: 'stir', wave: 'stir', waving: 'stir', breathe: 'stir', breathing: 'stir', rest: 'stir', feel: 'stir' };
/** A line through an arm, a bundle of threads or a ray of a star, from where it grows to its end, as it was built. `on`: to which bone of the body its root holds. */
export interface Line { at: THREE.Vector3[]; kind: 'arm' | 'feeler' | 'frill' | 'threads' | 'ray' | 'crown'; on: 0 | 1 }
export interface Limp {
  shape: string; /** How long the body is, and how long its arms are. */ B: number; long: number; /** Its middle, the way to the end of the mantle, and up. */ C: THREE.Vector3; end: THREE.Vector3; up: THREE.Vector3; lines: Line[]; /** Turned so, a bell or not. */ tilt: THREE.Matrix4; /** How high a bell is, or a stalk. */ high: number; wet: boolean; seed: number;
  pieces: { name: string; geometry: THREE.BufferGeometry }[]; /** Pieces that are many of a kind, one after the other: which line each follows. */ ties: Record<string, Tie>;
}
/** Where in a piece each arm of it begins, which line that one follows, and how many points there are in all: a skin that was made finer since is tied by what is nearest. */
export interface Tie { count: number; from: number[]; line: number[]; /** For those that follow the line of a neighbour: how many points go round them, by which it is counted how far along each point is. */ round?: number }
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
const BONES: Record<Line['kind'], number> = { arm: 13, feeler: 8, frill: 8, threads: 6, ray: 7, crown: 4 };

/** What such a body does when it is told to move and not how. */
export function limpKind(where: string, given: unknown, shape: string, wet: boolean): LimpMove {
  const o = (given && typeof given === 'object' ? given : { kind: given === true ? undefined : given }) as MoveSpec, goes = Array.isArray(o.along) || typeof o.circle === 'number' || typeof o.speed === 'number', usual: LimpMove = shape === 'column' ? 'stir' : shape === 'bell' ? 'drift' : wet ? 'swim' : goes ? 'creep' : 'stir', k = o.kind === undefined ? usual : kindOf(where, String(o.kind), LIMP_MOVES, LIKE, usual);
  // What holds on to the ground stays there, a bell has nothing to creep on, and a star does not swim.
  return shape === 'column' ? 'stir' : shape === 'bell' ? (k === 'creep' || k === 'swim' ? 'drift' : k) : shape === 'disc' ? (k === 'stir' ? k : 'creep') : k === 'drift' ? (wet ? 'swim' : 'stir') : k;
}

export function limpMover(kind: LimpMove, o: MoveSpec, b: Limp, at: THREE.Vector3, facing: number): Mover {
  const { B, long, C, lines, shape } = b, rnd = chance(b.seed * 13 + 5), star = shape === 'disc', bell = shape === 'bell', creeps = kind === 'creep', said = typeof o.speed === 'number' && o.speed > 0 ? Math.min(20, o.speed) : 0, reach = Math.max(B, star ? long : 1.3 * long);
  // Metres a second: one of a hand's length creeps as fast as a finger moves, and jets as fast as somebody walks.
  const v = said || (creeps ? (star ? 0.05 : 0.27) * Math.sqrt(B) : kind === 'swim' ? 0.9 * Math.sqrt(B) : 0.28 * Math.sqrt(B)), way = kind === 'stir' ? null : askedWay(o, at, facing, at.y, reach, creeps ? 0.8 * reach : 1.6 * reach, creeps ? 2.4 * reach : undefined);
  const duty = 0.62, S = (star ? 0.1 : 0.28) * long, beat = clampTo(creeps ? S / (duty * v) : kind === 'swim' ? 1.25 * Math.sqrt(B / 0.25) : kind === 'drift' ? 1.9 * Math.sqrt(B / 0.3) : 5.5, 0.35, 9), seconds = way ? way.length / v : typeof o.seconds === 'number' && o.seconds > 0.5 ? Math.min(60, o.seconds) : Math.max(1, Math.round(9 / beat)) * beat, beats = Math.max(1, Math.round(seconds / beat)), step = creeps ? (v * seconds / beats) * duty : 0, breaths = Math.max(1, Math.round(seconds / clampTo(2.6 * Math.sqrt(B / 0.25), 0.8, 7)));

  // ----- the bones: the body and the end of its mantle (or the rim of its bell), then a chain along every line
  const names = ['body', bell ? 'rim' : 'mantle'], first: number[] = [], P: THREE.Vector3[][] = [], F: THREE.Quaternion[][] = [], T: THREE.Vector3[][] = [], /* from which bone on an end is rolled up: that is carried about as one piece */ rolled: number[] = [], rest: THREE.Matrix4[] = [new THREE.Matrix4().setPosition(C), new THREE.Matrix4().setPosition(C)], one = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1), dense = lines.map(l => { const far = [0]; for (let i = 1; i < l.at.length; i++) far.push(far[i - 1] + l.at[i].distanceTo(l.at[i - 1])); return far.map(x => x / Math.max(1e-9, far[far.length - 1])); });
  lines.forEach((l, i) => {
    const n = BONES[l.kind], p = Array.from({ length: n }, (_, j) => pointAt(l.at, dense[i], j / (n - 1))), t = along(p), q: THREE.Quaternion[] = []; t.forEach((d, j) => q.push(j ? new THREE.Quaternion().setFromUnitVectors(t[j - 1], d).multiply(q[j - 1]) : new THREE.Quaternion().setFromUnitVectors(Z, d))); first.push(names.length); p.forEach((x, j) => { names.push(`${l.kind}-${i + 1}-${j + 1}`); rest.push(new THREE.Matrix4().compose(x, q[j], one)); }); P.push(p); F.push(q); T.push(t); { const long1 = pathOf(l.at) / (n - 1); let k = n; for (let j = 1; j < n; j++) if (p[Math.min(n - 1, j + 1)].distanceTo(p[j - 1]) < 0.78 * long1 * (j < n - 1 ? 2 : 1)) { k = j; break; } rolled.push(Math.max(2, k)); }
  });
  const bones = new Bones(names, rest, new THREE.Matrix4());

  // ----- which places of its skin go with which of them
  const nearest = (p: THREE.Vector3, k: number): { i: number; d: number; s: number }[] => { const l = lines.map((q, i) => { let d = Infinity, s = 0; for (let j = 0; j < q.at.length; j++) { const e = q.at[j].distanceToSquared(p); if (e < d) { d = e; s = dense[i][j]; } } return { i, d: Math.sqrt(d), s }; }); return l.sort((x, y) => x.d - y.d).slice(0, k); }, chain = (put: (bone: number, w: number) => void, i: number, s: number, w: number): void => { const n = BONES[lines[i].kind], x = s * (n - 1), j = Math.min(n - 2, Math.floor(x)), f = x - j; put(first[i] + j, w * (1 - f)); put(first[i] + j + 1, w * f); }, back = b.tilt.clone().invert(), q0 = new THREE.Vector3(), thin = 0.07 * long;
  const trunk = (p: THREE.Vector3, put: (bone: number, w: number) => void, w: number): void => { const f = bell ? smooth(0.62, 0.05, q0.copy(p).applyMatrix4(back).y / Math.max(1e-6, b.high)) : shape === 'column' || star ? 0 : smooth(0.12, 0.42, q0.copy(p).sub(C).dot(b.end) / B); put(0, w * (1 - f)); put(1, w * f); };
  for (const piece of b.pieces) {
    const n = piece.name, tie = b.ties[n]?.count === piece.geometry.getAttribute('position').count ? b.ties[n] : null, arms = /^(arms|suckers|frills?|threads|knobs|web)$/.test(n) && lines.length > 0, skin = n === 'body' && lines.length > 0 && !bell && shape !== 'column'; let part = 0;
    follow(piece.geometry, (p, at, put) => {
      if (tie) { while (part + 1 < tie.from.length && at >= tie.from[part + 1]) part++; const i = tie.line[part], q = lines[i].at; let d = Infinity, s = 0; if (tie.round) { const own = (tie.from[part + 1] ?? tie.count) - tie.from[part], rows = Math.max(2, Math.floor(own / tie.round)); s = Math.min(rows - 1, Math.floor((at - tie.from[part]) / tie.round)) / (rows - 1); } else for (let j = 0; j < q.length; j++) { const e = q[j].distanceToSquared(p); if (e < d) { d = e; s = dense[i][j]; } } const root = lines[i].kind === 'arm' || lines[i].kind === 'feeler' ? smooth(0, 0.08, s) : 1; chain(put, i, s, root); if (root < 1) trunk(p, put, 1 - root); return; }
      if (!arms && !skin) { trunk(p, put, 1); return; }
      const l = nearest(p, n === 'web' || star ? 2 : 1), a = l[0]; if (skin && !star) { const k = smooth(0.03, 0.13, a.s) * smooth(1.6 * thin, 0.8 * thin, a.d); if (k) chain(put, a.i, a.s, k); if (k < 1) trunk(p, put, 1 - k); return; }
      const hold = star ? smooth(0.12, 0.34, a.s) : 1 - (1 - smooth(0, 0.08, a.s)) * (lines[a.i].on ? 0 : 1); let sum = 0; for (const x of l) sum += 1 / (x.d * x.d + 1e-7 * B * B); for (const x of l) chain(put, x.i, x.s, (star ? (x === a ? 1 : 0) : 1 / (x.d * x.d + 1e-7 * B * B) / sum) * hold); if (hold < 1) trunk(p, put, 1 - hold);
    });
  }

  // ----- where all of it is at a moment
  const here = newAt(), whole = new THREE.Matrix4(), mantle = new THREE.Matrix4(), M = new THREE.Matrix4(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), ends = b.end.clone(), late = lines.map((_, i) => rnd(i + 1)), order = lines.map((l, i) => (l.kind === 'arm' || l.kind === 'ray' ? wrap((i * 3) / Math.max(1, lines.length) + 0.09 * rnd(i + 50)) : rnd(i + 90))), outs = lines.map(l => { const m = l.at[Math.min(l.at.length - 1, Math.floor(l.at.length / 2))].clone().sub(C); m.addScaledVector(ends, -m.dot(ends)); return m.lengthSq() < 1e-12 ? new THREE.Vector3(1, 0, 0) : m.normalize(); });
  const about = (m: THREE.Matrix4, c: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)), axis = (k: number, l: number): THREE.Matrix4 => { /* drawn together about its own length */ const R = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, bell ? b.up : ends)); return R.clone().multiply(new THREE.Matrix4().makeScale(k, k, l)).multiply(R.invert()); };
  /** How far it is drawn together in a beat: quickly shut, slowly open again. */
  const shut = (x: number): number => { const c = wrap(x); return c < 0.3 ? eased(c / 0.3) : 1 - eased((c - 0.3) / 0.7); };
  const now = (t: number): THREE.Matrix4[] => {
    const u = way && !way.closed ? Math.min(1, Math.max(0, t / seconds)) : wrap(t / seconds), c = beats * u, breath = Math.sin(TAU * breaths * u), out: THREE.Matrix4[] = [], turn = way && creeps ? way.at(u, here).turn * v : 0;
    // The body: it rocks as the arms take turns, sinks a little with every breath, and its mantle fills and empties.
    if (bell) { const k = shut(c), low = 0.07 * B * Math.sin(TAU * (c - 0.12)) * (kind === 'stir' ? 0.4 : 1), much = kind === 'stir' ? 0.45 : 1; whole.makeTranslation(b.up.x * low, b.up.y * low, b.up.z * low).multiply(about(axis(1 - 0.05 * k * much, 1 + 0.07 * k * much), C)); mantle.copy(whole).multiply(about(axis(1 - 0.24 * k * much, 1 + 0.02 * k * much), C)); }
    else if (creeps && !star) { const w = Math.sin(TAU * 2 * c), z = Math.sin(TAU * c); whole.makeRotationFromEuler(new THREE.Euler(0.035 * w, 0.05 * z, 0.05 * Math.sin(TAU * c + 0.8))); whole.copy(about(whole.clone(), C)).premultiply(M.makeTranslation(0.022 * B * z, 0.02 * B * w, 0)); mantle.copy(whole).multiply(about(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05 * Math.sin(TAU * 2 * c - 0.9), 0.09 * Math.sin(TAU * c - 0.8), 0)), C)).multiply(about(axis(1 + 0.045 * breath, 1 - 0.02 * breath), C)); }
    else if (kind === 'swim') { const k = shut(c); whole.identity(); mantle.copy(about(axis(1.05 - 0.2 * k, 1 + 0.05 * k), C)); }
    else { whole.makeTranslation(0, star ? 0 : 0.012 * B * breath, 0); mantle.copy(whole).multiply(about(axis(1 + 0.04 * breath, 1 - 0.015 * breath), C)); }
    out.push(M.clone().multiplyMatrices(whole, rest[0]), M.clone().multiplyMatrices(mantle, rest[1]));
    lines.forEach((l, i) => {
      const n = P[i].length, by = l.on ? mantle : whole, f = wrap(c + order[i]), side = outs[i], a = late[i] * TAU, over = new THREE.Vector3().crossVectors(ends, side).normalize(), pts = P[i].map((p, j) => {
        const s = j / (n - 1), q = p.clone().applyMatrix4(by);
        if (creeps) {
          // It holds on: what lies on the ground stays where it is, and the body goes on over it. Then it is lifted from its middle, carried forward and laid down from there to its end.
          const holds = star ? smooth(0.2, 0.9, s) : smooth(0.05, 0.38, s), r = f < duty ? f / duty : 0, air = f < duty ? 0 : (f - duty) / (1 - duty), z = f < duty ? 0.5 - r : -0.5 + eased(air), up = Math.sin(Math.PI * Math.min(1, Math.max(0, 1.22 * air - 0.22 * s))) ** 0.9, w = p.clone(); if (turn && f < duty) { const g = -turn * (r - 0.5) * (duty * seconds / beats); w.applyAxisAngle(new THREE.Vector3(0, 1, 0), g); }
          w.z += z * step; q.lerp(w, holds); q.y += (star ? 0.1 : 0.15) * long * up * smooth(0.1, 0.55, s) * (1 + (star ? 0 : 0.35) * smooth(0.7, 1, s)) * (air > 0 ? 1 : 0);
          // Between the body and what holds on it winds, and an end that is in the air feels about.
          const loose = smooth(0.03, 0.12, s) * (1 - smooth(0.2, 0.36, s)), wave = (star ? 0 : 0.028) * long * Math.sin(TAU * (c - 0.9 * s) + a) * loose, feels = air > 0 ? 0.035 * long * Math.sin(Math.PI * air) * smooth(0.5, 1, s) * Math.sin(TAU * (2 * air - s) + a) : 0; q.addScaledVector(D.set(-side.z, 0, side.x), wave + feels); q.y += (star ? 0 : 0.012) * long * loose * (1 + Math.sin(TAU * (c - 0.7 * s) + a)); return q;
        }
        const wave = (k: number, turns: number, off: number) => Math.sin(TAU * (k * c - turns * s) + a + off);
        if (kind === 'swim') { const k = shut(c - 0.16 * s); return q.addScaledVector(side, long * s * (0.05 - 0.085 * k)).addScaledVector(side, 0.026 * long * s * wave(1, 0.9, 0)).addScaledVector(over, 0.026 * long * s * wave(1, 0.8, 1.6)); }
        if (bell) { const k = shut(c - 0.3 * s) - (l.on ? shut(c) : 0), len = l.kind === 'threads' ? long : 0.9 * long, m = kind === 'stir' ? 0.5 : 1; return q.addScaledVector(side, m * (-0.09 * B * k * smooth(0, 0.5, s) + 0.035 * len * s * wave(1, 1.1, 0))).addScaledVector(over, m * 0.035 * len * s * wave(1, 0.9, 1.7)).addScaledVector(b.up, m * 0.05 * B * smooth(0.1, 1, s) * Math.sin(TAU * (c - 0.12 - 0.3 * s) + Math.PI)); }
        if (l.kind === 'crown') { const x = p.x / B, e = s * s * (0.6 + 0.4 * s) * long, g = TAU * c; return q.add(D.set(0.26 * e * Math.sin(g + 1.1 * x) + 0.06 * e * Math.sin(2 * g + a), -0.05 * e * (1 - Math.cos(g + 1.1 * x)), 0.17 * e * Math.sin(g + 0.9 + 1.1 * x) + 0.05 * e * Math.sin(2 * g + a + 1.3))); }
        // At rest: only the ends stir, now of one arm and now of another.
        const wakes = Math.max(0, Math.sin(TAU * c + a)) ** 2, e = smooth(b.wet ? 0.1 : 0.5, 1, s); q.addScaledVector(D.set(-side.z, 0, side.x), (star ? 0.03 : 0.045) * long * e * wakes * wave(2, 1, 0)); q.y += (star ? 0.07 : 0.055) * long * e * wakes; return q;
      }), t1 = along(pts);
      // An end that is rolled up goes with the arm before it, and turns a little on that as it feels about.
      /* Those that many others go by are only carried, not turned: the others stand beside them. */ const plain = l.kind === 'crown' || l.kind === 'threads', k = plain ? n : rolled[i], bent = new THREE.Quaternion(); if (k < n) { const J = k - 1, root = pts[J]; t1[J].copy(pts[J]).sub(pts[J - 1]).normalize(); bent.setFromUnitVectors(D.copy(P[i][J]).sub(P[i][J - 1]).normalize(), t1[J]).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-side.z, 0.3, side.x).normalize(), 0.14 * Math.sin(TAU * c + a))); for (let j = k; j < n; j++) pts[j].copy(P[i][j]).sub(P[i][J]).applyQuaternion(bent).add(root); }
      pts.forEach((p, j) => { if (plain) Q.copy(F[i][j]); else if (j >= k) Q.copy(bent).multiply(F[i][j]); else Q.setFromUnitVectors(T[i][j], t1[j]).multiply(F[i][j]); out.push(new THREE.Matrix4().compose(p, Q, one)); });
    });
    return out;
  };
  const glide = kind === 'swim' || kind === 'drift', yaw0 = kind === 'swim' ? Math.PI : 0, UP = new THREE.Vector3(0, 1, 0), tip = new THREE.Quaternion();
  return { kind, bones, seconds, loop: !way || way.closed, way, ground: creeps, pose(t) { bones.set(now(t)); }, root(t, p, q) {
    if (!way) return; const u = way.closed ? wrap(t / seconds) : Math.min(1, Math.max(0, t / seconds)), /* every beat pushes it, and between them it slows */ push = glide ? (0.11 * Math.sin(TAU * (beats * u - 0.32))) / beats / TAU : 0, w = way.at(way.closed ? wrap(u + push) : Math.min(1, Math.max(0, u + push)), here); p.copy(w.p); q.setFromAxisAngle(UP, w.yaw + yaw0); if (kind === 'swim') q.multiply(tip.setFromAxisAngle(new THREE.Vector3(1, 0, 0), w.climb));
  } };
}
const clampTo = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** The way a line goes at each of its points. */
function along(p: THREE.Vector3[]): THREE.Vector3[] { return p.map((_, i) => { const d = p[Math.min(p.length - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]); return d.lengthSq() < 1e-16 ? new THREE.Vector3(0, 0, 1) : d.normalize(); }); }
const pathOf = (at: THREE.Vector3[]): number => { let l = 0; for (let i = 1; i < at.length; i++) l += at[i].distanceTo(at[i - 1]); return l; };
function pointAt(at: THREE.Vector3[], far: number[], s: number): THREE.Vector3 { let i = 0; while (i < far.length - 2 && far[i + 1] < s) i++; return at[i].clone().lerp(at[i + 1], clampTo((s - far[i]) / Math.max(1e-9, far[i + 1] - far[i]), 0, 1)); }
