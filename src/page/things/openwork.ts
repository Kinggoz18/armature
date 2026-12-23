// Walls one can see through: upright bars with rings round them, or netting, that follow a body's own outline from its foot up and over its top. A
// wire basket, the frame of a lampshade, the guard of a fan, a crab pot, a trolley: whatever has an outline can be of wire. What others are set on
// is the whole face of it all the same, and not the one wire that happens to be there, and what is set inside stands on its floor.
import * as THREE from 'three';
import { mended } from '../mend.ts';
import type { Job, Said } from './job.ts';
import type { Body, Maker } from './maker.ts';
import { a3, at, clamp, LAY, mix, moved, rect, rod, slab, TAU, tube, turn, turnAt, v, way, type Piece, type V2, type V3 } from './mesh.ts';
import type { Stuff } from './stuff.ts';

const { abs, ceil, cos, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
/** How it is wired: so many bars and rings, or netting so wide, of wire so thick, and what is under what stands in it. */
export interface Wires { bars: number; rings: number | number[]; wire: number; net: number; slant: boolean; floor: 'tray' | 'wires' | 'none'; perch: number }
/** What is never of anything else than bars, whatever it was called a part of. */
export const CAGED = /(^|-)(cage|aviary|birdcage|wire-basket|crab-pot|lobster-pot|wirework|openwork)(-|$)/;
const plain = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** Whether it is said to be of wire, or called what is always of bars. */
export const ofWire = (q: Said, id: string): boolean => { const n = q.raw('bars'), none = n === 0 || n === false || n === 'none'; return (!none && q.o.bars !== undefined && q.o.bars !== null && !Array.isArray(q.o.bars)) || q.has('mesh') || (!none && CAGED.test(id) && q.o.fill === undefined && q.o.solid !== true); };
/** Whether a body is of wire: it has bars, rings with bars, or a mesh; or it is called what is always of bars, and nobody said `bars: 0`. */
export function wired(q: Said, id: string, w: number, h: number, s: Stuff): Wires | null {
  const none = q.o.bars === 0 || q.o.bars === false || q.o.bars === 'none', asked = (q.has('bars') && !none) || q.has('mesh'); if (!asked && (none || !CAGED.test(id) || q.has('fill'))) return null;
  const rope = /rope|cord|string|hemp|jute|net|thread|wool/.test(s.name), size = max(w, h), n0 = q.raw('bars'), m0 = q.raw('mesh'), net = q.has('mesh') ? (plain(m0) && m0 > 0 ? clamp(m0 > 0.45 * min(w, h) ? size / clamp(m0, 4, 60) : m0, size * 0.008, size * 0.4) : size / 14) : 0, bars = net ? 0 : plain(n0) ? clamp(round(abs(n0)), 3, 120) : clamp(round((PI * w) / max(size * 0.055, 0.012)), 10, 40), gap = net || (PI * w) / bars, wire = clamp(q.num('wire', 0.00005, 0.2, clamp(gap * (rope ? 0.14 : 0.1), size * 0.003, size * 0.012)), size * 0.0006, gap * 0.45), r0 = q.raw('rings'), rings = Array.isArray(r0) ? r0.filter(plain).map(x => clamp(x, 0, 1)) : plain(r0) ? clamp(round(abs(r0)), 0, 60) : clamp(round(h / max(gap * 3.2, size * 0.16)), 1, 8), said = q.raw('floor'), open = q.raw('open');
  const kind = said === false || said === 'none' || open === 'both' || open === 'bottom' ? 'none' : said === 'wires' || said === 'bars' || said === 'mesh' ? 'wires' : said !== undefined || open === false || CAGED.test(id) && !/basket|pot/.test(id) ? 'tray' : /shade|crinoline|skirt|guard|cloche|dome|cover|hood|muzzle/.test(id) ? 'none' : 'wires', p0 = q.raw('perch');
  return { bars, rings, wire, net, slant: q.word('weave', ['square', 'diamond'], rope ? 'diamond' : 'square') === 'diamond', floor: kind, perch: p0 === undefined || p0 === null || p0 === false ? 0 : plain(p0) ? clamp(p0, 0.05, 0.95) : 0.42 };
}
/** The points of an outline that a bar bent along it needs, and no more. */
function sparse(l: V2[], eps: number): V2[] {
  const keep = (a: number, b: number): V2[] => { let far = 0, k = -1; const [x0, y0] = l[a], [x1, y1] = l[b], d = hypot(x1 - x0, y1 - y0) || 1e-9; for (let i = a + 1; i < b; i++) { const e = abs((l[i][0] - x0) * (y1 - y0) - (l[i][1] - y0) * (x1 - x0)) / d; if (e > far) { far = e; k = i; } } return k < 0 || far < eps ? [l[a]] : [...keep(a, k), ...keep(k, b)]; };
  return [...keep(0, l.length - 1), l[l.length - 1]];
}
/** A line that can be asked for the place a share of its length along it. */
function along(l: V2[]): { long: number; at: (t: number) => V2; share: (i: number) => number } {
  const run = [0]; for (let i = 1; i < l.length; i++) run.push(run[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); const long = run[run.length - 1] || 1e-9;
  return { long, share: i => run[i] / long, at: t => { const d = clamp(t, 0, 1) * long; let i = 1; while (i < l.length - 1 && run[i] < d) i++; const k = (d - run[i - 1]) / (run[i] - run[i - 1] || 1); return [mix(l[i - 1][0], l[i][0], k), mix(l[i - 1][1], l[i][1], k)]; } };
}
/** What others are set on is the whole face of it. */
function faced(m: Maker, id: string, M: THREE.Matrix4, isRound: boolean, shell: Piece, W: Wires, gap: number, s: Stuff, f: () => void): Body {
  const b = m.carrier(id, M, isRound, f), q = moved(shell, b.frame); b.P = q.P; b.I = q.I; b.bvh = undefined; b.box = new THREE.Box3(); const p = new THREE.Vector3(); for (let i = 0; i < shell.P.length; i += 3) b.box.expandByPoint(p.set(shell.P[i], shell.P[i + 1], shell.P[i + 2])); b.stuff = s; b.sheer = { gap, wire: W.wire }; return b;
}
/** So many places between the two ends, evenly, as shares. */
const even = (n: number): number[] => Array.from({ length: max(0, n) }, (_, i) => (i + 1) / (n + 1));
const both = (a: Piece, b: Piece): Piece => { const o = a.P.length / 3; return { P: [...a.P, ...b.P], N: [...a.N, ...b.N], U: [...a.U, ...b.U], I: [...a.I, ...b.I.map(i => i + o)] }; };
/** No more wires than a picture can show: past that they are set wider, and it is said. */
function spaced(where: string, W: Wires, cost: (net: number, bars: number) => number, most = 60000): Wires {
  const c = cost(W.net, W.bars); if (c <= most) return W; let k = 1; while (k < 60 && cost(W.net * k, W.bars / k) > most) k *= 1.04; const out = { ...W, net: W.net * k, bars: W.bars ? max(6, floor(W.bars / k)) : 0 }; out.wire = W.net ? W.wire * sqrt(k) : W.wire; mended(`${where} ${W.net ? 'mesh' : 'bars'}: so fine a mesh cannot be seen at this size; ${W.net ? `it is ${+out.net.toPrecision(2)} m wide` : `${out.bars} bars are made`}`); return out;
}

/** Something turned, of wire: its outline runs from the foot to the lip, or to the point it closes in. */
export function wiresRound(m: Maker, where: string, id: string, M: THREE.Matrix4, line: V2[], W0: Wires, s: Stuff, oval = 1): Body {
  const l0 = line.map(p => [max(0, p[0]), p[1]] as V2), R = max(...l0.map(p => p[0])), y0 = l0[0][1], y1 = l0[l0.length - 1][1], size = max(2 * R, abs(y1 - y0)), W = spaced(where, W0.floor === 'tray' && Math.abs(M.elements[5]) < 0.5 ? { ...W0, floor: 'wires' } /* on its side it has no floor, only two sides one looks through */ : W0, (net, bars) => { const long = along(l0).long, c = max(24, m.round(R, 28, 88)); return net ? (W0.slant ? ((TAU * R) / net) * (long / net) * 28 : ((TAU * R) / net) * 90 + (long / net) * c * 9 + ((4 * R) / net) * 50) : bars * 22 * 16; }), k = W.wire / 2, A = along(l0), n = W.net ? max(6, round((TAU * R) / (W.net * (W.slant ? sqrt(2) : 1)))) : W.bars, tight = clamp((n * W.wire * 0.62) / TAU, 0.05 * R, 0.3 * R);
  // Where the outline closes, the bars end in a collar with a cap on it: so many wires do not meet in one point.
  const shutTop = l0[l0.length - 1][0] < tight, shutFoot = l0[0][0] < tight, cut = (from: 0 | 1): number => { for (let i = 0; i <= 400; i++) { const t = from ? 1 - i / 400 : i / 400; if (A.at(t)[0] >= tight) return t; } return from; }, t0 = shutFoot ? cut(0) : 0, t1 = shutTop ? cut(1) : 1;
  /** A place on it, so far inside its outline that the wire's outer side lies in that. */
  const place = (t: number, a: number, deep: number): V3 => { const p = A.at(t), e = 0.004, q0 = A.at(max(0, t - e)), q1 = A.at(min(1, t + e)), l = hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, r = max(0.0002, p[0] - ((q1[1] - q0[1]) / l) * deep), y = p[1] + ((q1[0] - q0[0]) / l) * deep; return [r * sin(a), y, r * cos(a) * oval]; };
  const loop = (t: number, r: number, deep: number): void => { const c = max(24, m.round(A.at(t)[0], 28, 88)); m.lay(tube(Array.from({ length: c }, (_, i) => v(place(t, (TAU * i) / c, deep))), r, { closed: true, sides: m.round(r, 6, 12) }), s, M); };
  const fine = sparse(Array.from({ length: 161 }, (_, i) => [mix(t0, t1, i / 160), 0] as V2).map(([t]) => A.at(t)), size * 0.0009), ts = (() => { const out: number[] = []; let j = 0; for (let i = 0; i <= 160; i++) { const p = A.at(mix(t0, t1, i / 160)); if (j < fine.length && hypot(p[0] - fine[j][0], p[1] - fine[j][1]) < 1e-9) { out.push(mix(t0, t1, i / 160)); j++; } } return out.length > 1 ? out : [t0, t1]; })(), sides = m.round(k, W.net ? 5 : 6, 12);
  const foot = A.at(t0), head = A.at(t1), yF = y0 + (W.floor === 'tray' ? max(W.wire * 1.3, R * 0.016) : W.wire * 2.4), base = W.floor === 'tray' && !shutFoot;
  const shell = turn([[0, y0], ...(shutFoot ? [] : [[foot[0], y0] as V2]), ...sparse(l0, size * 0.002), ...(shutTop ? [[0, y1] as V2] : [])], 48), room = shutFoot || W.floor === 'none' ? shell : both(shell, turn([[0, yF], [foot[0] * 0.98, yF]], 32)), oval1 = oval === 1 ? room : { ...room, P: room.P.map((x, i) => (i % 3 === 2 ? x * oval : x)) };
  const body = faced(m, id, M, true, oval1, W, (TAU * R) / n, s, () => {
    if (W.net && W.slant) { // Netting: two sets of cords that cross, each as steep as it is wide wherever it is.
      const turned = [0]; const steps = max(24, ceil(A.long / (W.net * 0.5))); for (let i = 1; i <= steps; i++) turned.push(turned[i - 1] + (A.long * (t1 - t0)) / steps / max(A.at(mix(t0, t1, (i - 0.5) / steps))[0], 0.3 * R)); for (const e of [1, -1]) for (let i = 0; i < n; i++) m.lay(tube(turned.map((a, j) => v(place(mix(t0, t1, j / steps), (TAU * i) / n + e * a, k * (e > 0 ? 1 : 1.7)))), k, { sides }), s, M);
    } else for (let i = 0; i < n; i++) { const a = (TAU * (i + 0.5)) / n; m.lay(tube(ts.map(t => v(place(t, a, k))), k, { sides, ends: 'flat' }), s, M); }
    // Rings where they were asked for; the one nearest to a bend of the outline sits in it, as a smith would have it.
    const bends: number[] = []; for (let i = 4; i < 97; i++) { const [a, b, c] = [A.at((i - 3) / 100), A.at(i / 100), A.at((i + 3) / 100)], d = abs(((Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]) + 3 * PI) % TAU) - PI); if (d > 0.42 && (!bends.length || i / 100 - bends[bends.length - 1] > 0.08)) bends.push(i / 100); }
    const rows = W.net ? (W.slant ? [] : even(max(1, round((A.long * (t1 - t0)) / W.net)) - 1).map(u => mix(t0, t1, u))) : Array.isArray(W.rings) ? W.rings.map(h => { let b = 0; for (let i = 0; i <= 200; i++) if (abs(A.at(i / 200)[1] - mix(y0, y1, h)) < abs(A.at(b)[1] - mix(y0, y1, h))) b = i / 200; return b; }) : even(W.rings).map(u => mix(t0, t1, u)); if (!W.net) for (const b of bends) { let j = -1; rows.forEach((t, i) => { if (abs(t - b) < 0.6 / (rows.length + 1) && (j < 0 || abs(t - b) < abs(rows[j] - b))) j = i; }); if (j >= 0) rows[j] = b; }
    for (const t of rows) if (t > t0 + 0.004 && t < t1 - 0.004 && A.at(t)[0] > tight * 1.2) loop(t, W.net ? k : k * 1.1, W.net ? k * 2.2 : k * 2.6);
    const rim = max(W.wire * (W.net ? 1.2 : 0.95), size * 0.0022); if (!shutFoot && !base) loop(t0 + rim / A.long, rim, k); if (!shutTop) loop(t1 - rim * 0.5 / A.long, rim, k);
    for (const [shut, p, up] of [[shutTop, head, 1], [shutFoot, foot, -1]] as const) if (shut) { const r = p[0] + W.wire * 0.9, g = max(W.wire * 2.2, r * 0.5); m.lay(moved(turn([[0, -g * 0.4], [r * 0.9, -g * 0.4], [r, -g * 0.15], [r, g * 0.18], [r * 0.82, g * 0.5], [r * 0.4, g * 0.74], [0, g * 0.8]], m.round(r, 20)), up > 0 ? at(0, p[1], 0) : turnAt(180, 0, 0, 0, p[1] + g * 0.3, 0)), s, M); }
    if (!shutFoot && W.floor !== 'none') { const r = foot[0];
      if (base) { const t = yF - y0, o = r + W.wire * 0.9, g = clamp(abs(y1 - y0) * 0.055, t * 2.2, 0.22 * r); m.lay(moved(turn([[0, 0], [o * 0.97, 0], [o, t * 0.5], [o, g - t * 0.3], [o + t * 0.35, g], [o - t * 0.1, g + t * 0.35], [o - t * 0.8, g], [o - t * 0.8, t * 1.3], [o - t * 1.6, t], [0, t]], m.round(o, 40)), new THREE.Matrix4().makeScale(1, 1, 1).setPosition(0, y0, 0)), s, oval === 1 ? M : M.clone().multiply(new THREE.Matrix4().makeScale(1, 1, oval))); }
      else if (W.net) { const c = floor(r / W.net); for (const e of [0, 1]) for (let i = -c; i <= c; i++) { const x = i * W.net, q = sqrt(max(0, r * r - x * x)) - k; if (q > W.net * 0.3) m.lay(rod(e ? [x, y0 + k * 3, -q * oval] : [-q, y0 + k * 4.6, x * oval], e ? [x, y0 + k * 3, q * oval] : [q, y0 + k * 4.6, x * oval], k, sides), s, M); } }
      else { const i0 = clamp((n * W.wire * 0.7) / TAU, 0.1 * r, 0.4 * r), y = y0 + max(k * 1.2, W.wire * 0.95); for (let i = 0; i < n; i++) { const a = (TAU * (i + 0.5)) / n, near = i % 2 ? 0.5 * r : i0; m.lay(rod([near * sin(a), y, near * cos(a) * oval], [(r - k) * sin(a), y, (r - k) * cos(a) * oval], k, sides), s, M); } for (const g of [i0, 0.5 * r]) m.lay(tube(Array.from({ length: 40 }, (_, i) => v([g * sin((TAU * i) / 40), y + k * 0.9, g * cos((TAU * i) / 40) * oval])), k * 1.1, { closed: true, sides }), s, M); } }
    if (W.perch) { let x = R; for (let i = 0; i <= 200; i++) { const p = A.at(i / 200); if (p[1] >= mix(y0, y1, W.perch)) { x = p[0]; break; } } m.lay(rod([-x + k, mix(y0, y1, W.perch), 0], [x - k, mix(y0, y1, W.perch), 0], max(W.wire * 1.4, 0.022 * R), 14), m.stuff('beech', 'beech'), M); }
  });
  if (!shutTop) body.rim = { r: head[0], y: y1 }; m.spot(id, new THREE.Vector3(0, (y0 + y1) / 2, 0).applyMatrix4(M)); const up = new THREE.Vector3().setFromMatrixColumn(M, 1).normalize(); if (Math.abs(up.y) < 0.5) { onItsSide(m, id, new THREE.Vector3(0, (y0 + y1) / 2, 0).applyMatrix4(M), up, A.at(0.5)[0] - W.wire * 1.6); return body; }
  m.spot(`${id}-top`, new THREE.Vector3(0, y1, 0).applyMatrix4(M)); inner(m, id, new THREE.Vector3(0, W.perch ? mix(y0, y1, W.perch) + max(W.wire * 1.4, 0.022 * R) : W.floor === 'none' ? y0 : yF, 0).applyMatrix4(M)); return body;
}
/** Where what is set in something hollow stands: known by the name of the part and, for the whole of the thing, as its inside. */
export function inner(m: Maker, id: string, p: THREE.Vector3): void { m.spot(`${id}-inside`, p); if (!m.places.inside) m.spot('inside', p.clone()); }

/** In a wheel, a hoop or a drum on its side one stands on the lowest of its rim, inside, half way along it. */
export function onItsSide(m: Maker, id: string, c: THREE.Vector3, axis: THREE.Vector3, r: number): void {
  if (Math.abs(axis.y) > 0.5) return; const down = new THREE.Vector3(0, -1, 0).addScaledVector(axis, axis.y).normalize(); inner(m, id, c.clone().addScaledVector(down, r)); m.spot(`${id}-top`, c.clone().addScaledVector(down, -r));
}

/** Something with four sides, of wire: open above or closed, wider or narrower at its top; or an outline seen from the front, carried through its depth. */
export function wiresBox(m: Maker, where: string, id: string, M: THREE.Matrix4, w: number, h: number, d: number, W0: Wires, s: Stuff, o: { corner: number; top: number; open: boolean; outline?: V2[] }): Body {
  const size = max(w, h, d), round4 = 2 * (w + d), W = spaced(where, W0, (net, bars) => (net ? ((round4 / net) * 14 + (h / net) * 60 + ((w + d) / net) * 24) * 1.6 : bars * 30 * 1.6)), k = W.wire / 2, p = W.net || round4 / W.bars, rim = max(W.wire * 0.95, size * 0.0022), sides = m.round(k, W.net ? 5 : 6, 12), yF = W.floor === 'tray' ? max(W.wire * 1.3, min(w, d) * 0.01) : W.wire * 2.4;
  const out = o.outline, wide = (y: number): number => mix(1, o.top, clamp(y / h, 0, 1)), put = (x: number, y: number, z: number): V3 => [x * wide(y), y, z * wide(y)], X = w / 2 - k, Z = d / 2 - k, spread = (L: number): number[] => { const c = max(1, round((2 * L) / p)); return Array.from({ length: c - 1 }, (_, i) => -L + (2 * L * (i + 1)) / c); }, xs = spread(X), zs = spread(Z), bar = (a: V3, b: V3, r = k): void => { m.lay(rod(a, b, r, r > k ? m.round(r, 6, 12) : sides), s, M); };
  const plan = rect(2 * X, 2 * Z, max(o.corner, 1e-5)), loop = (y: number, r: number, deep: number): void => { m.lay(tube(plan.map(q => v(put(q[0] * (1 - deep / X), y, q[1] * (1 - deep / Z)))), r, { closed: true, sides: m.round(r, 6, 12) }), s, M); }, c0 = min(o.corner, X, Z) * (1 - Math.SQRT1_2);
  const shell = out ? moved(slab(out, d, 0), at(0, 0, -d / 2)) : (() => { const q = slab(rect(w, d, max(o.corner, 1e-5)), h, 0), up = moved(q, LAY); const P = up.P.slice(); for (let i = 0; i < P.length; i += 3) { const f = wide(P[i + 1]); P[i] *= f; P[i + 2] *= f; } const box = { ...up, P }; if (!o.open) return box; const I: number[] = []; for (let i = 0; i < box.I.length; i += 3) if (![0, 1, 2].every(e => box.P[3 * box.I[i + e] + 1] > h * 0.999)) I.push(box.I[i], box.I[i + 1], box.I[i + 2]); return { ...box, I }; })();
  const under = moved(slab(rect(w * 0.98, d * 0.98, 0), 1e-5, 0), LAY.clone().setPosition(0, yF, 0)), body = faced(m, id, M, false, W.floor === 'none' ? shell : both(shell, under), W, p, s, () => {
    if (out) { // An arch, a gable, a round: the outline itself in front and behind, hoops between them, and wires from the one to the other.
      const l = out.map(q => [q[0] * (1 - k / (w / 2)), clamp(q[1], k, h - k)] as V2), cx = 0, hoop = (z: number, r: number): void => { m.lay(tube(l.map(q => new THREE.Vector3(q[0], q[1], z)), r, { closed: true, sides: m.round(r, 6, 12) }), s, M); }; hoop(Z, rim); hoop(-Z, rim); const hoops = W.net ? max(0, round((2 * Z) / W.net) - 1) : Array.isArray(W.rings) ? W.rings.length : W.rings; for (let i = 1; i <= hoops; i++) hoop(mix(-Z, Z, i / (hoops + 1)), k * 1.1);
      const A = along([...l, l[0]]), c = max(6, round(A.long / p)); for (let i = 0; i < c; i++) { const q = A.at(i / c); bar([q[0], q[1], -Z], [q[0], q[1], Z]); }
      const span = (x: number): V2 | null => { const y: number[] = []; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if (a[0] <= x !== b[0] <= x) y.push(mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y.length > 1 ? [min(...y), max(...y)] : null; }; for (const x of [cx, ...xs]) { const y = span(x); if (y && y[1] - y[0] > p * 0.3) for (const z of [Z, -Z]) bar([x, y[0], z], [x, y[1], z]); } if (W.net) for (let y = p; y < h; y += p) { let a = 0; for (const x of [...Array(60)].map((_, i) => (w / 2) * (i / 59))) { const q = span(x); if (q && y > q[0] && y < q[1]) a = x; } if (a > 0) for (const z of [Z, -Z]) bar([-a, y, z], [a, y, z]); }
    } else {
      const rows = W.net ? max(0, round(h / W.net) - 1) : Array.isArray(W.rings) ? W.rings : W.rings, ys = Array.isArray(rows) ? rows.map(t => t * h) : Array.from({ length: rows }, (_, i) => (h * (i + 1)) / (rows + 1)); for (const y of ys) if (y > h * 0.01 && y < h * 0.99) loop(y, k * (W.net ? 1 : 1.1), W.net ? k * 1.8 : k * 2);
      if (W.net && W.slant) { const c = max(4, round(round4 / (W.net * sqrt(2)))), L = along([...plan, plan[0]]), st = max(2, ceil(h / (W.net * 0.7))); for (const e of [1, -1]) for (let i = 0; i < c; i++) m.lay(tube(Array.from({ length: st + 1 }, (_, j) => { const y = (h * j) / st, u = (((i / c + (e * y) / L.long) % 1) + 1) % 1, q = L.at(u); return v(put(q[0], y, q[1])); }), k, { sides }), s, M); }
      else { for (const x of xs) for (const z of [Z, -Z]) bar(put(x, 0, z), put(x, h, z)); for (const z of zs) for (const x of [X, -X]) bar(put(x, 0, z), put(x, h, z)); }
      for (const x of [1, -1]) for (const z of [1, -1]) bar(put(x * (X - c0), 0, z * (Z - c0)), put(x * (X - c0), h, z * (Z - c0)), rim); loop(h - rim, rim, 0); if (W.floor !== 'tray') loop(rim, rim, 0);
      const flat = (y: number): void => { for (const x of xs) bar(put(x, y, -Z), put(x, y, Z)); const c = W.net ? zs : even(max(1, min(4, round(d / (p * 5))))).map(u => mix(-Z, Z, u)); for (const z of c) bar(put(-X, y - W.wire * 0.9, z), put(X, y - W.wire * 0.9, z)); }; if (!o.open) flat(h - rim); if (W.floor === 'wires') flat(rim + W.wire * 0.9);
    }
    if (W.floor === 'tray') { const g = clamp(h * 0.05, yF * 2, 0.16 * min(w, d)), o1 = rect(w + W.wire * 2, d + W.wire * 2, o.corner + W.wire); m.lay(moved(slab(o1, yF, yF * 0.3, { both: true }), LAY), s, M); m.lay(moved(slab(o1, g, yF * 0.3, { both: true, holes: [rect(w, d, max(o.corner, 1e-5))] }), LAY), s, M); }
    else if (out && W.floor === 'wires') void 0; if (W.perch) bar(put(-X, h * W.perch, 0), put(X, h * W.perch, 0), max(W.wire * 1.4, 0.011 * min(w, d)));
  });
  body.rim = { r: min(w, d) / 2, y: h }; m.spot(id, new THREE.Vector3(0, h / 2, 0).applyMatrix4(M)); m.spot(`${id}-top`, new THREE.Vector3(0, h, 0).applyMatrix4(M)); inner(m, id, new THREE.Vector3(0, W.perch ? h * W.perch : W.floor === 'none' ? 0 : yF, 0).applyMatrix4(M)); return body;
}

/** A door in a wall of wire is of wire: a frame bent to the wall it closes, bars as far apart as those round it, two eyes it turns in and a hook. */
export function wireDoor(j: Job): void {
  const b = j.s.on!, { gap, wire } = b.sheer!, m = j.m, s = j.q.has('material') ? m.stuff(j.q.stuff('material'), 'steel') : b.stuff ?? m.stuff('steel', 'steel'), w = j.w, h = j.h, k = wire / 2, c = b.box.getCenter(new THREE.Vector3()).applyMatrix4(b.frame), o = new THREE.Vector3().setFromMatrixPosition(j.s.m), R = b.round ? hypot(o.x - c.x, o.z - c.z) : 0, off = wire * 1.4;
  const on = (u: number, y: number, z = off): V3 => (R > w * 0.51 ? [(R + z) * sin(u / R), y, (R + z) * cos(u / R) - R] : [u, y, z]), line = (a: V2, e: V2, r: number): void => j.out(tube(Array.from({ length: 9 }, (_, i) => v(on(mix(a[0], e[0], i / 8), mix(a[1], e[1], i / 8)))), r, { sides: 8 }), s), f = rect(w, h, min(w, h) * 0.06); j.out(tube(way(f.map(q => [q[0], q[1], 0] as V3), 72, true).map(q => v(on(q.x, q.y))), wire * 0.85, { closed: true, sides: 10 }), s);
  const n = max(2, round(w / gap)); for (let i = 1; i < n; i++) { const x = -w / 2 + (w * i) / n; line([x, -h / 2], [x, h / 2], k); } for (const y of [-0.17, 0.17]) line([-w / 2, h * y], [w / 2, h * y], k * 1.1);
  for (const y of [-0.32, 0.32]) j.out(tube(way(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU * 2, q = on(-w / 2 - wire * 0.3, h * y + (i / 24 - 0.5) * wire * 4); return [q[0] + cos(a) * wire * 1.5, q[1], q[2] - off * 0.5 + sin(a) * wire * 1.5] as V3; }), 40), k * 0.8, { sides: 6 }), s);
  j.out(tube(way([on(w / 2, 0), on(w / 2 + gap * 0.3, gap * 0.05, off * 1.6), on(w / 2 + gap * 0.75, 0, off), on(w / 2 + gap * 0.8, -gap * 0.16, off * 0.4)], 14), k * 1.15, { sides: 8, ends: 'round' }), s); void a3;
}
