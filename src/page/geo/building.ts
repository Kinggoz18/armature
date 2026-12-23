// What buildings are made of: a wall with holes through it, what fills the holes, and a roof that covers and
// overhangs. Not houses: a builder still decides the plan, the storeys, the openings and the character. Without these,
// every weaker builder made a house as a closed box with a slab on it, and a window as a dark sticker.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { mended, brief } from '../mend.ts';
import { fail, num, size, options, oneOf, stamp } from './check.ts';

/** A hole in a wall: x is its middle along the wall from the wall's middle, y its bottom above the wall's foot (0 for a door). */
export interface Opening { x: number; y?: number; width: number; height: number; arch?: boolean; bars?: [number, number]; sill?: boolean }
export interface WallOptions { width: number; height: number; thick?: number; openings?: Opening[]; gable?: number }
export interface RoofOptions { width: number; depth: number; rise: number; over?: number; kind?: 'gable' | 'hip' | 'round'; top?: [number, number]; curve?: number; lift?: number; thick?: number; tile?: number }

const SEGMENTS = 12;
function openings(w: string, list: unknown): Opening[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) fail(`${w}: openings is a list of up to 200 { x, y, width, height }`);
  return (list as Opening[]).filter(Boolean).slice(0, 200).map((q, i) => {
    const at = `${w} openings[${i}]`, o = { ...options<Opening>(at, q, ['x', 'y', 'width', 'height', 'arch', 'bars', 'sill']) };
    o.width = size(at, 'width', o.width); o.height = size(at, 'height', o.height); if (o.arch && o.height < o.width / 2) { mended(`${at}: an arch is as high as half its width at least; this one, ${brief(o.width)} by ${brief(o.height)} m, is made square`); o.arch = false; }
    if (o.bars !== undefined) { const b = o.bars as unknown, two = typeof b === 'number' ? [b, b] : Array.isArray(b) && b.length >= 2 ? [Number(b[0]), Number(b[1])] : [2, 2]; o.bars = two.map(n => Math.max(1, Math.min(40, Math.round(Number.isFinite(n) ? n : 2)))) as [number, number]; }
    return { ...o, x: o.x === undefined ? 0 : num(at, 'x', o.x, -1000, 1000, 'm'), y: o.y === undefined ? 0 : num(at, 'y', o.y, 0, 1000, 'm') };
  });
}
/** The outline of an opening, anticlockwise from its bottom left. */
function outline(o: Opening, grow = 0): [number, number][] {
  const a = o.x - o.width / 2 - grow, b = o.x + o.width / 2 + grow, y0 = o.y! - (o.y! > 0.001 ? grow : 0), y1 = o.y! + o.height + grow; if (!o.arch) return [[a, y0], [b, y0], [b, y1], [a, y1]];
  const r = (b - a) / 2, spring = y1 - r, out: [number, number][] = [[a, y0], [b, y0]]; for (let i = 0; i <= SEGMENTS; i++) { const t = (Math.PI * i) / SEGMENTS; out.push([o.x + r * Math.cos(t), spring + r * Math.sin(t)]); } return out;
}
const extrude = (shape: THREE.Shape, depth: number, z: number): THREE.BufferGeometry => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: SEGMENTS }).translate(0, 0, z);
const block = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
const joined = (list: THREE.BufferGeometry[], w: string): THREE.BufferGeometry => { for (const g of list) { g.clearGroups(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); } const g = mergeGeometries(list.map(x => (x.index ? x.toNonIndexed() : x)), false) ?? fail(`${w}: the pieces could not be joined`); return mergeVertices(g, 1e-5); };

export function buildings(seed: number) {
  /** A wall standing on y = 0, its middle at the origin, its outer face towards +Z, with holes right through it. */
  const wall = (spec: WallOptions): THREE.BufferGeometry => {
    const w = 'geo.wall', o = options<WallOptions>(w, spec, ['width', 'height', 'thick', 'openings', 'gable']), W = size(w, 'width', o.width), H = size(w, 'height', o.height), T = o.thick === undefined ? 0.25 : size(w, 'thick', o.thick), G = o.gable === undefined ? 0 : num(w, 'gable', o.gable, 0, 1000, 'm');
    const top = (x: number) => H + G * (1 - Math.min(1, Math.abs(x) / (W / 2))), list: Opening[] = [];
    // An opening that reaches out of the wall is moved in, or made smaller; one that cuts another is left out.
    for (const q0 of openings(w, o.openings).sort((a, b) => a.x - b.x)) {
      const q = { ...q0 }, fits = () => q.x - q.width / 2 >= -W / 2 + 0.01 && q.x + q.width / 2 <= W / 2 - 0.01 && q.y! + q.height <= Math.min(top(q.x - q.width / 2), top(q.x + q.width / 2)) - 0.01, said = `${w}: the opening at x ${brief(q.x)} (${brief(q.width)} by ${brief(q.height)} m, bottom at ${brief(q.y!)}) does not fit in a wall ${brief(W)} m wide and ${brief(H)} m high (x is from the wall's middle, y from its foot)`;
      if (!fits()) {
        q.width = Math.min(q.width, W - 0.04); const side = (W - q.width) / 2 - 0.011; q.x = Math.max(-side, Math.min(side, q.x)); const roomUp = Math.min(top(q.x - q.width / 2), top(q.x + q.width / 2)) - 0.011; if (q.y! + q.height > roomUp) { q.height = Math.min(q.height, Math.max(0.05, roomUp - 0.02)); if (q.y! > 0.001) q.y = Math.max(0.01, Math.min(q.y!, roomUp - q.height)); } if (q.arch && q.height < q.width / 2) q.arch = false;
        if (!fits() || q.width < 0.05) { mended(`${said}; it is left out`); continue; } mended(`${said}; it is made ${brief(q.width)} by ${brief(q.height)} m at x ${brief(q.x)}, y ${brief(q.y!)}`);
      }
      if (list.some(p => p.x - p.width / 2 < q.x + q.width / 2 + 0.01 && q.x - q.width / 2 < p.x + p.width / 2 + 0.01 && p.y! < q.y! + q.height + 0.01 && q.y! < p.y! + p.height + 0.01)) { mended(`${w}: the opening at x ${brief(q.x)} cuts another one; it is left out`); continue; }
      list.push(q);
    }
    // A door is a notch in the wall's outline, a window a hole in it.
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0);
    for (const q of list) if (q.y! <= 0.001) { const p = outline(q); s.lineTo(p[0][0], 0); for (let i = p.length - 1; i >= 1; i--) s.lineTo(p[i][0], i === 1 ? 0 : p[i][1]); }
    s.lineTo(W / 2, 0); s.lineTo(W / 2, H); if (G) s.lineTo(0, H + G); s.lineTo(-W / 2, H); s.closePath();
    for (const q of list) if (q.y! > 0.001) s.holes.push(new THREE.Path(outline(q).reverse().map(p => new THREE.Vector2(...p))));
    return stamp(joined([extrude(s, T, -T / 2)], w), 'wall', { width: W, height: H, thick: T, openings: list.length }, seed);
  };
  /** Frames, glazing bars and sills for the same openings, in one geometry, to stand with the wall. */
  const frames = (list: Opening[], opts?: { bar?: number; depth?: number; thick?: number }): THREE.BufferGeometry => {
    const w = 'geo.frames', o = options<{ bar?: number; depth?: number; thick?: number }>(w, opts, ['bar', 'depth', 'thick']), asked = o.bar === undefined ? 0.06 : size(w, 'bar', o.bar), D = o.depth === undefined ? 0.1 : size(w, 'depth', o.depth), T = o.thick === undefined ? 0.25 : size(w, 'thick', o.thick), out: THREE.BufferGeometry[] = [], qs = openings(w, list); if (!qs.length) fail(`${w}: give the list of openings the wall has`);
    for (const q of qs) {
      const bar = Math.min(asked, q.width / 3, q.height / 3); if (bar < asked) mended(`${w}: a bar of ${brief(asked)} m is too thick for an opening ${brief(q.width)} by ${brief(q.height)} m; ${brief(bar)} m is used there`);
      // The rim reaches a centimetre into the wall, so nothing shows between them.
      const s = new THREE.Shape(outline(q, 0.01).map(p => new THREE.Vector2(...p))), inner = { ...q, width: q.width - 2 * bar, height: q.height - bar - (q.y! > 0.001 ? bar : 0), y: q.y! + (q.y! > 0.001 ? bar : 0) };
      if (inner.y > 0.001) s.holes.push(new THREE.Path(outline(inner).reverse().map(p => new THREE.Vector2(...p))));
      else { const p = outline(q, 0.01), k = outline(inner), v = [...p.slice(1), p[0], k[0], ...k.slice(1).reverse()]; s.curves = []; s.setFromPoints(v.map(a => new THREE.Vector2(...a))); }
      out.push(extrude(s, D, -D / 2)); const [nx, ny] = q.bars ?? [1, 1], thin = bar * 0.55, r = q.width / 2;
      for (let i = 1; i < nx; i++) { const x = q.x - q.width / 2 + (q.width * i) / nx, h = q.arch ? q.height - r + Math.sqrt(Math.max(0, r * r - (x - q.x) ** 2)) : q.height; out.push(block(thin, h, D * 0.6, x, q.y! + h / 2, 0)); }
      for (let j = 1; j < ny; j++) out.push(block(q.width, thin, D * 0.58, q.x, q.y! + ((q.arch ? q.height - r : q.height) * j) / ny, 0));
      if (q.sill ?? q.y! > 0.3) out.push(block(q.width + 0.16, 0.06, T / 2 + 0.1, q.x, q.y! - 0.02, T / 4 + 0.05));
    }
    return stamp(joined(out, w), 'frames', { openings: qs.length, bar: asked }, seed);
  };
  /** The glass (or a board, a screen, a curtain) that fills the same openings. */
  const panes = (list: Opening[], opts?: { thick?: number; z?: number }): THREE.BufferGeometry => {
    const w = 'geo.panes', o = options<{ thick?: number; z?: number }>(w, opts, ['thick', 'z']), T = o.thick === undefined ? 0.012 : size(w, 'thick', o.thick), z = o.z === undefined ? 0 : num(w, 'z', o.z, -10, 10, 'm'), qs = openings(w, list); if (!qs.length) fail(`${w}: give the list of openings the wall has`);
    return stamp(joined(qs.map(q => extrude(new THREE.Shape(outline(q, -0.005).map(p => new THREE.Vector2(...p))), T, z - T / 2)), w), 'panes', { openings: qs.length }, seed);
  };
  /** A roof over a plan width by depth, resting on walls whose tops are at y = 0, tiled in relief. */
  const roof = (spec: RoofOptions): THREE.BufferGeometry => {
    const w = 'geo.roof', o = { ...options<RoofOptions>(w, spec, ['width', 'depth', 'rise', 'over', 'kind', 'top', 'curve', 'lift', 'thick', 'tile']) }, kind = o.kind === undefined ? 'gable' : oneOf(w, 'kind', o.kind, ['gable', 'hip', 'round'] as const);
    const over = o.over === undefined ? 0.45 : num(w, 'over', o.over, 0, 20, 'm'), W = size(w, 'width', o.width), D = size(w, 'depth', o.depth), up = size(w, 'rise', o.rise), curve = o.curve === undefined ? 0 : num(w, 'curve', o.curve, 0, 1), lift = o.lift === undefined ? 0 : num(w, 'lift', o.lift, 0, 10, 'm'), T = o.thick === undefined ? Math.min(0.14, up / 4) : size(w, 'thick', o.thick);
    const hw = W / 2 + over, hd = D / 2 + over, bend = (v: number) => (curve ? (1 - curve) * v + curve * v ** 2.2 : v); let tile = o.tile === undefined ? 0.28 : num(w, 'tile', o.tile, 0, 20, 'm');
    if (typeof (o.top as unknown) === 'number') o.top = [o.top as unknown as number, o.top as unknown as number];
    if (o.top !== undefined && (!Array.isArray(o.top) || o.top.length !== 2 || o.top.some(v => !(typeof v === 'number' && v >= 0)))) { mended(`${w}: top is [width, depth] of the opening the roof stops at (the storey that rises through it); what was given is left out`); delete o.top; }
    if (o.top && kind === 'gable') { mended(`${w}: a gable roof ends in a ridge; top is for hip and round roofs, and is left out`); delete o.top; }
    if (o.top && (o.top[0] >= 2 * hw * 0.95 || o.top[1] >= 2 * hd * 0.95)) { const was = o.top; o.top = [Math.min(was[0], hw * 1.7), Math.min(was[1], hd * 1.7)]; mended(`${w}: top ${was.map(brief).join(' by ')} m is not smaller than the eaves (${brief(2 * hw)} by ${brief(2 * hd)} m); ${o.top.map(brief).join(' by ')} m is used`); }
    // Where the slopes end: a ridge along the longer side, a point, or an opening.
    const tw = o.top ? o.top[0] / 2 : kind === 'round' ? 0 : kind === 'gable' ? hw : Math.max(0, hw - hd), td = o.top ? o.top[1] / 2 : kind === 'round' ? 0 : kind === 'gable' ? 0 : Math.max(0, hd - hw);
    const run = kind === 'gable' ? hd : Math.max(hd - td, hw - tw), at = Math.min(0.8, over / (kind === 'gable' ? hd : Math.min(hd - td, hw - tw))), rise = up / (1 - bend(at)), slope = Math.hypot(run, rise), around = kind === 'round' ? Math.PI * (hw + hd) : kind === 'gable' ? 4 * hw : 4 * (hw + hd);
    // As many tiles as the triangles allow: a hall's are drawn larger than a hut's rather than left out.
    if (tile) tile = Math.max(tile, Math.sqrt((around * slope * 16) / (1.35 * 60_000)));
    const rows = tile ? Math.max(3, Math.round(slope / (tile * 1.35))) : curve || lift ? 10 : 2, roll = tile * 0.2, step = tile * 0.12;
    // Each side: a line along the eaves and the line it climbs to. p(t, v) is the plain surface, t along and v up.
    type Side = { eave: (t: number) => [number, number]; end: (t: number) => [number, number]; out: (t: number) => [number, number]; n: number; closed: boolean };
    const line = (ax: number, az: number, bx: number, bz: number) => (t: number): [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t], count = (len: number) => Math.max(tile ? 4 * Math.max(2, Math.round(len / tile)) : 24, 2);
    const sides: Side[] = kind === 'round'
      ? [{ eave: t => [hw * Math.sin(t * 2 * Math.PI), hd * Math.cos(t * 2 * Math.PI)], end: t => [tw * Math.sin(t * 2 * Math.PI), td * Math.cos(t * 2 * Math.PI)], out: t => [Math.sin(t * 2 * Math.PI), Math.cos(t * 2 * Math.PI)], n: Math.max(48, count(Math.PI * (hw + hd))), closed: true }]
      : [{ eave: line(-hw, hd, hw, hd), end: line(-tw, td, tw, td), out: () => [0, 1], n: count(2 * hw), closed: false }, { eave: line(hw, -hd, -hw, -hd), end: line(tw, -td, -tw, -td), out: () => [0, -1], n: count(2 * hw), closed: false },
        ...(kind === 'hip' ? [{ eave: line(hw, hd, hw, -hd), end: line(tw, td, tw, -td), out: () => [1, 0] as [number, number], n: count(2 * hd), closed: false }, { eave: line(-hw, -hd, -hw, hd), end: line(-tw, -td, -tw, td), out: () => [-1, 0] as [number, number], n: count(2 * hd), closed: false }] : [])];
    const pos: number[] = [], uv: number[] = [];
    for (const s of sides) {
      const height = (t: number, v: number) => rise * bend(v) + lift * (kind === 'round' ? 0 : Math.abs(2 * t - 1) ** 4) * (1 - v) ** 2;
      const len = Math.hypot(s.eave(1)[0] - s.eave(0)[0], s.eave(1)[1] - s.eave(0)[1]), plain = (t: number, v: number): THREE.Vector3 => { const a = s.eave(t), b = s.end(t); return new THREE.Vector3(a[0] + (b[0] - a[0]) * v, height(t, v), a[1] + (b[1] - a[1]) * v); };
      // Distance along the eaves as it is at this height, so rolls run straight up a hipped slope and are cut by the hip.
      const along = (t: number, v: number) => { if (kind === 'round') return t * s.n / 4; const p = plain(t, v), q = s.eave(0), e = s.eave(1); return ((p.x - q[0]) * (e[0] - q[0]) + (p.z - q[1]) * (e[1] - q[1])) / (len * tile); };
      const skin = (t: number, v: number, up: number): THREE.Vector3 => {
        const p = plain(t, v); if (up < 0) { p.y -= T; return p; }
        if (!tile) return p; const k = along(t, v), f = k - Math.floor(k); p.y += T * 0.2 + roll * Math.max(0, Math.sin(Math.PI * f)) ** 0.7 * Math.min(1, 4 * (1 - v) + (o.top || kind === 'gable' ? 1 : 0)) + up * step; return p;
      };
      const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ua: number, ub: number, va: number, vb: number) => { for (const [p, u, v] of [[a, ua, va], [b, ub, va], [c, ub, vb], [a, ua, va], [c, ub, vb], [d, ua, vb]] as [THREE.Vector3, number, number][]) { pos.push(p.x, p.y, p.z); uv.push(u, v); } };
      for (let i = 0; i < s.n; i++) {
        const t0 = i / s.n, t1 = (i + 1) / s.n, U0 = t0 * (len || around), U1 = t1 * (len || around);
        for (let j = 0; j < rows; j++) {
          const v0 = j / rows, v1 = (j + 1) / rows, a = skin(t0, v0, 1), b = skin(t1, v0, 1), c = skin(t1, v1, 0), d = skin(t0, v1, 0); quad(a, b, c, d, U0, U1, v0 * slope, v1 * slope);
          if (tile && j < rows - 1) quad(d, c, skin(t1, v1, 1), skin(t0, v1, 1), U0, U1, v1 * slope, v1 * slope + step);
        }
        const L = 6; for (let j = 0; j < L; j++) quad(skin(t1, j / L, -1), skin(t0, j / L, -1), skin(t0, (j + 1) / L, -1), skin(t1, (j + 1) / L, -1), U1, U0, (j / L) * slope, ((j + 1) / L) * slope);
        quad(skin(t0, 0, -1), skin(t1, 0, -1), skin(t1, 0, 1), skin(t0, 0, 1), U0, U1, 0, T); if (o.top) quad(skin(t1, 1, -1), skin(t0, 1, -1), skin(t0, 1, 0), skin(t1, 1, 0), U1, U0, 0, T);
      }
      if (kind === 'gable') for (const [t, turn] of [[0, true], [1, false]] as [number, boolean][]) for (let j = 0; j < rows; j++) { const v0 = j / rows, v1 = (j + 1) / rows, a = skin(t, v0, -1), b = skin(t, v1, -1), c = skin(t, v1, 0), d = skin(t, v0, 1); if (turn) quad(a, b, c, d, 0, 1, 0, T); else quad(b, a, d, c, 0, 1, 0, T); }
      // Caps along the hips, where two slopes meet.
      if (kind === 'hip' && tile) cap(pos, uv, Array.from({ length: 9 }, (_, j) => plain(0, j / 8).add(new THREE.Vector3(0, T * 0.2 + step, 0))), Math.max(0.05, tile * 0.42));
    }
    if (tile && !o.top && kind !== 'round') { const y = rise + T * 0.2 + step, r = Math.max(0.07, tile * 0.6), a = new THREE.Vector3(-tw, y, -td), b = new THREE.Vector3(tw, y, td); if (a.distanceTo(b) > 0.01) cap(pos, uv, [a, b], r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); clean(g);
    // Its underside meets the walls' outer faces at y = 0, so it goes at the height of their tops and rise is what stands above them.
    g.translate(0, T - rise * bend(at) - 0.004, 0);
    return stamp(mergeVertices(toCreasedNormals(g, THREE.MathUtils.degToRad(50)), 1e-4), 'roof', { width: W, depth: D, rise: up, over, kind, tile: +tile.toFixed(3) }, seed);
  };
  return { wall, frames, panes, roof };
}
/** Triangles with no area (a slope that narrows to a point) taken out. */
function clean(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position').array, u = g.getAttribute('uv').array, P: number[] = [], U: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i); b.fromArray(p, i + 3).sub(a); c.fromArray(p, i + 6).sub(a); if (b.cross(c).lengthSq() < 1e-14) continue; for (let k = 0; k < 9; k++) P.push(p[i + k]); for (let k = 0; k < 6; k++) U.push(u[(i / 9) * 6 + k]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
}
/** A half-round capping along a line, closed at its ends. */
function cap(pos: number[], uv: number[], line: THREE.Vector3[], r: number): void {
  const N = 8, dir = line[line.length - 1].clone().sub(line[0]).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x), ring = line.map(p => Array.from({ length: N }, (_, k) => { const a = (2 * Math.PI * k) / N; return p.clone().addScaledVector(side, r * Math.cos(a)).add(new THREE.Vector3(0, r * 0.75 * Math.sin(a), 0)); }));
  const tri = (...v: THREE.Vector3[]) => { for (const q of v) { pos.push(q.x, q.y, q.z); uv.push(q.x, q.z); } };
  for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < N; k++) { const l = (k + 1) % N, a = ring[i][k], b = ring[i][l], c = ring[i + 1][l], d = ring[i + 1][k]; tri(a, b, c, a, c, d); }
  for (const [q, back] of [[ring[0], false], [ring[ring.length - 1], true]] as const) for (let k = 1; k + 1 < N; k++) if (back) tri(q[0], q[k], q[k + 1]); else tri(q[0], q[k + 1], q[k]);
}
