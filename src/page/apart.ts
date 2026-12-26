// Things that were described stand where the program says, and a program that reckons in half metres stands a table in a van and a stove in a table.
// The one that can give way is moved to the side by as little as clears it, with everything that stands on it, to where nothing else is; and
// what hangs over a table or the ground with nothing to hold it is put down. Seen from above each thing is its outline at the height where the two meet, so a
// foot under a table is under it and not in it.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import { type Body, type Facts, isLand } from './sense.ts';
import type { Moved } from './assist.ts';
import { exceptions } from './gates.ts';
import { COUNTRY, GROWN, HORIZON, LAID, LIVES, SCATTER, SOFT, STREWN, wholeOf } from './marks.ts';
import { shift } from './replay.ts';

type P2 = [number, number];
/** The outline of a cloud of places (Andrew's monotone chain). */
export function outline(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p; const turn = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l: P2[]): P2[] => { const h: P2[] = []; for (const q of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
/** How far A has to go along `u` until its outline and B's no longer meet: 0 when they do not, Infinity when it would never come clear. */
export function clearBy(A: P2[], B: P2[], u: P2): number {
  if (A.length < 3 || B.length < 3) return 0; let least = Infinity; for (const H of [A, B]) for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) continue; const n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], span = (Q: P2[]): P2 => { let lo = Infinity, hi = -Infinity; for (const q of Q) { const d = q[0] * n[0] + q[1] * n[1]; lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; }, [a0, a1] = span(A), [b0, b1] = span(B); if (a1 <= b0 || b1 <= a0) return 0; const k = u[0] * n[0] + u[1] * n[1]; if (Math.abs(k) < 1e-6) continue; least = Math.min(least, (k > 0 ? b1 - a0 : a1 - b0) / Math.abs(k));
  } return least;
}

interface Thing { top: THREE.Object3D; name: string; bodies: Body[]; box: THREE.Box3; main: boolean; fast: boolean; /** A house: whatever stands in it goes before it does. */ heavy: boolean }
const pathOf = (o: THREE.Object3D): number[] => { const p: number[] = []; for (let x = o; x.parent; x = x.parent) p.unshift(x.parent.children.indexOf(x)); return p; };

export function setApart(arm: Arm, facts: Facts, bodies: Body[], main: THREE.Object3D[], room: THREE.Box3 | null, eye: THREE.Vector3 | null): { moved: Moved[]; lines: string[] } {
  const known = new Set(facts.objects.flatMap(o => [o.id, o.assembly])), allowed = exceptions(arm, known, []), moved: Moved[] = [], lines: string[] = [], things = new Map<THREE.Object3D, Thing>(), of = new Map<string, Thing>();
  for (const b of bodies) {
    if (!b.finite || b.backdrop || b.instance >= 0 || [HORIZON, COUNTRY, GROWN, STREWN, SCATTER, LAID].some(s => s.has(b.mesh))) continue; let top: THREE.Object3D = wholeOf(b.mesh) ?? b.mesh; if (!wholeOf(b.mesh)) while (top.parent && top.parent !== arm.scene) top = top.parent; if (b.mesh.userData.armatureShell) continue;
    const t = things.get(top) ?? things.set(top, { top, name: top.name || b.assembly, bodies: [], box: new THREE.Box3(), main: main.includes(top), fast: !top.userData.armatureDescribed || !!top.userData.armatureHeld || top.parent !== arm.scene || /street|room|land|way|fence/.test(String(top.userData.armatureKind ?? '')), heavy: top.userData.armatureKind === 'building' }).get(top)!; t.bodies.push(b); t.box.union(b.box); of.set(b.id, t);
  }
  const bulk = (t: Thing): number => { const s = t.box.getSize(new THREE.Vector3()); return s.x * s.z + s.y * Math.max(s.x, s.z); };
  // What stands on what: it goes along, and is not in the way of what it stands on. A table on rising ground whose foot is a little higher than the wheels of the van it touches does not stand on the van.
  const on = new Map<Thing, Set<Thing>>(), rests = (a: Thing, b: Thing): boolean => !!on.get(b)?.has(a); for (const f of facts.objects) { const a = of.get(f.id); if (a) for (const id of [...f.restsOn, ...f.leansOn]) { const b = of.get(id); if (b && b !== a && a.box.min.y > b.box.min.y + Math.max(0.05, 0.15 * (b.box.max.y - b.box.min.y))) (on.get(b) ?? on.set(b, new Set()).get(b)!).add(a); } }
  // So does what hangs a little over it and is about to be put down on it: moved from under it, a table would leave the jug over its edge.
  const held = new Set([...on.values()].flatMap(s => [...s])); for (const a of things.values()) { if (a.fast || held.has(a) || a.box.min.y < 0.1) continue; const c = a.box.getCenter(new THREE.Vector3()), b = [...things.values()].filter(x => x !== a && x.box.max.y <= a.box.min.y + 0.06 && x.box.max.y > a.box.min.y - 0.45 && c.x > x.box.min.x && c.x < x.box.max.x && c.z > x.box.min.z && c.z < x.box.max.z && bulk(x) > bulk(a)).sort((x, y) => y.box.max.y - x.box.max.y)[0]; if (b) (on.get(b) ?? on.set(b, new Set()).get(b)!).add(a); }
  const load = (t: Thing): Thing[] => { const all = [t]; for (let i = 0; i < all.length; i++) for (const x of on.get(all[i]) ?? []) if (!all.includes(x)) all.push(x); return all; };
  const cut = (t: Thing, lo: number, hi: number): P2[] => { const p: P2[] = [], v = new THREE.Vector3(); for (const b of t.bodies) { if (SOFT.has(b.mesh) && t.bodies.length > 1) continue; if (b.box.max.y < lo || b.box.min.y > hi) continue; const a = b.geometry.getAttribute('position'), step = Math.max(1, Math.floor(a.count / 1500)); let n = 0; for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(b.matrix); if (v.y >= lo && v.y <= hi) { p.push([v.x, v.z]); n++; } }
    if (!n) p.push([b.box.min.x, b.box.min.z], [b.box.max.x, b.box.min.z], [b.box.min.x, b.box.max.z], [b.box.max.x, b.box.max.z]); } return outline(p); };
  /** The outlines of two things at the height they share, or nothing when one is over the other. */
  const meet = (a: Thing, b: Thing, by: P2 = [0, 0]): [P2[], P2[]] | null => { const lo = Math.max(a.box.min.y, b.box.min.y) + 0.004, hi = Math.min(a.box.max.y, b.box.max.y) - 0.004; if (hi <= lo || a.box.min.x + by[0] > b.box.max.x || a.box.max.x + by[0] < b.box.min.x || a.box.min.z + by[1] > b.box.max.z || a.box.max.z + by[1] < b.box.min.z) return null; return [cut(a, lo, hi).map(q => [q[0] + by[0], q[1] + by[1]] as P2), cut(b, lo, hi)]; };
  const go = (list: Thing[], step: THREE.Vector3): void => { for (const t of list) { moved.push({ path: pathOf(t.top), by: step.toArray() as Moved['by'] }); shift(t.top, step); t.box.translate(step); for (const b of t.bodies) { b.box.translate(step); b.matrix.premultiply(new THREE.Matrix4().makeTranslation(step)); } } };
  const pairs = new Map<string, { a: Thing; b: Thing; depth: number }>(); for (const p of facts.penetrations) { const a = of.get(p.a), b = of.get(p.b); if (!a || !b || a === b || !p.depth || p.depth < 0.004 || (a.fast && b.fast) || allowed('no-overlap', [p.a, a.name], [p.b, b.name])) continue; const k = [a.name, b.name].sort().join('|'), had = pairs.get(k); if (!had || p.depth > had.depth) pairs.set(k, { a, b, depth: p.depth }); }
  for (const { a, b } of [...pairs.values()].sort((x, y) => y.depth - x.depth).slice(0, 12)) {
    if (moved.length > 60) break; const deep = Math.min(a.box.max.y, b.box.max.y) - Math.max(a.box.min.y, b.box.min.y);
    // Let into what it stands on by a little: it comes up, if it is the upper one of the two.
    const [up, low] = a.box.min.y > b.box.min.y ? [a, b] : [b, a], tall = up.box.max.y - up.box.min.y; if (!up.fast && (rests(up, low) || (deep < 0.4 * tall && up.box.min.y > low.box.min.y + 0.1)) && low.box.max.y - up.box.min.y < Math.min(0.16, 0.5 * tall)) { const h = low.box.max.y - up.box.min.y; if (h > 0.003) { go(load(up), new THREE.Vector3(0, h + 0.0001, 0)); lines.push(`${up.name} ${(h * 100).toFixed(1)} cm up, onto ${low.name}`); } continue; }
    // Somebody or something put on the ground where a stage, a plinth or a step is, stands on it: it is broad, flat and low beside what is in it.
    { const [hi, lo] = a.box.max.y > b.box.max.y ? [a, b] : [b, a], hs = hi.box.getSize(new THREE.Vector3()), ls = lo.box.getSize(new THREE.Vector3()), h = lo.box.max.y - hi.box.min.y, c = hi.box.getCenter(new THREE.Vector3()); if (!hi.fast && !on.get(hi)?.has(lo) && h > 0.003 && h < Math.min(0.7, 0.4 * hs.y) && ls.x > 0.9 * hs.x && ls.z > 0.9 * hs.z && c.x > lo.box.min.x && c.x < lo.box.max.x && c.z > lo.box.min.z && c.z < lo.box.max.z) {
      const ray = new THREE.Raycaster(), tops = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].map(([x, z]) => { ray.set(new THREE.Vector3(c.x + x * hs.x, lo.box.max.y + 0.5, c.z + z * hs.z), new THREE.Vector3(0, -1, 0)); return ray.intersectObjects(lo.bodies.map(q => q.mesh), false)[0]?.point.y ?? -Infinity; }), top = Math.max(...tops); if (tops.filter(y => y > top - 0.02).length > 2) { const up2 = top - hi.box.min.y; go(load(hi), new THREE.Vector3(0, up2 + 0.0001, 0)); lines.push(`${hi.name} ${(up2 * 100).toFixed(1)} cm up, onto ${lo.name}`); continue; } } }
    if (rests(a, b) || rests(b, a)) continue;
    // What somebody's work stands on, a wheel, a bench, a board, stays under it but for a hand's breadth: half a metre off, it took the pot out of their hands. What is in them is told then.
    const worker = [a, b].find(t => Array.isArray(t.top.userData.armatureWorks)), base = worker === a ? b : a, theirs = !!worker && (worker.top.userData.armatureWorks as THREE.Object3D[]).some(w => { const T = things.get(w); return w === base.top || (!!T && load(base).includes(T)); });
    // The one the picture is of stays; of two others the smaller goes.
    const order = [a, b].filter(t => !t.fast).sort((x, y) => Number(x.heavy) - Number(y.heavy) || Number(x.main) - Number(y.main) || bulk(x) - bulk(y)); let done = false;
    for (const t of order) {
      if (done || (t.main && order.length > 1 && order.some(q => q !== t && !q.main && !q.heavy))) continue; const other = t === a ? b : a, list = load(t); if (list.includes(other)) continue; const m = meet(t, other); if (!m) { done = true; continue; } const s = t.box.getSize(new THREE.Vector3()), os = other.box.getSize(new THREE.Vector3()), most = Math.min(3, Math.max(0.5, 1.15 * Math.min(s.x, s.z), 0.5 * Math.min(s.x, s.z) + 0.7 * Math.min(os.x, os.z)));   // out of a van it has half a van to go
      const ways: P2[] = []; for (let i = 0; i < 16; i++) ways.push([Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]); const c = t.box.getCenter(new THREE.Vector3()), near = eye ? new THREE.Vector2(eye.x - c.x, eye.z - c.z).normalize() : null;
      // As short a way as may be, and rather to the side or back than towards the viewer.
      const tries = ways.map(u => ({ u, d: clearBy(m[0], m[1], u) + 0.012 })).filter(q => q.d < most).map(q => ({ ...q, cost: q.d * (1 + 0.6 * Math.max(0, near ? q.u[0] * near.x + q.u[1] * near.y : 0)) })).sort((x, y) => x.cost - y.cost);
      for (const q of tries) {
        if (theirs && q.d > 0.08) continue;
        const by: P2 = [q.u[0] * q.d, q.u[1] * q.d]; if (room && list.some(x => x.box.min.x + by[0] < room.min.x || x.box.max.x + by[0] > room.max.x || x.box.min.z + by[1] < room.min.z)) continue;
        if ([...things.values()].some(x => !list.includes(x) && list.some(y => { if (rests(y, x) || x.box.max.y - x.box.min.y < 0.03) return false; const w = meet(y, x, by); return !!w && clearBy(w[0], w[1], [1, 0]) > 0.003 && !(x !== other && (() => { const v = meet(y, x); return !!v && clearBy(v[0], v[1], [1, 0]) > 0.003; })()); }))) continue;
        go(list, new THREE.Vector3(by[0], 0, by[1])); lines.push(`${t.name} ${q.d.toFixed(2)} m aside, out of ${other.name}`); done = true; break;
      }
    }
  }
  return { moved, lines };
}

/** What belongs in the air, by its name: it is left there, and the check says that it is. */
export const FLIES = /balloon|cable-?car|chair-?lift|ski-?lift|ropeway|kite|bubble|moon|\bsun\b|cloud|ufo|saucer|drone|rocket|missile|comet|meteor|\bstars?\b|planet|satellite|airship|zeppelin|blimp|glider|parachut|leaf|leaves|petal|snowflake|feather|confetti|spark|ember|helicopter|chopper|jet|plane|biplane|bird|butterfly|\bbee\b|angel|fairy|ghost|spirit|splash|drop|spray|smoke|steam|flame|swing|trapeze|chandelier|pendant|mobile/i;
/** What was described hangs over a table or the ground, or beside a wall that does not carry it, and nothing says that it should: it is put down. A model that gives the height of a
 * chair's middle, or takes the second number of a place for how far it is in front, sees a chair in the air and cannot tell why; the check knows to the millimetre what it wants. */
export function putDown(arm: Arm, facts: Facts, bodies: Body[]): { moved: Moved[]; lines: string[] } {
  const known = new Set(facts.objects.flatMap(o => [o.id, o.assembly])), allowed = exceptions(arm, known, []), moved: Moved[] = [], lines: string[] = [], groups = new Map<THREE.Object3D, Body[]>(); for (const b of bodies) { const w = b.finite && !b.backdrop && b.instance < 0 ? wholeOf(b.mesh) : null; if (w && w.userData.armatureDescribed && !w.userData.armatureHeld && w.parent === arm.scene && !SCATTER.has(b.mesh) && !COUNTRY.has(b.mesh)) (groups.get(w) ?? groups.set(w, []).get(w)!).push(b); }
  const fact = new Map(facts.objects.map(o => [o.id, o])), down = new THREE.Vector3(0, -1, 0);
  for (const [top, own] of groups) {
    const ids = new Set(own.map(b => b.id)), mine = own.map(b => fact.get(b.id)).filter(f => !!f), names = [top.name, ...own.map(b => b.assembly), ...ids]; if (!mine.length || moved.length > 30 || allowed('supported', names) || mine.some(f => f.support === 'ground' || [...f.restsOn, ...f.leansOn].some(id => !ids.has(id)))) continue;
    if (facts.penetrations.some(c => ids.has(c.a) !== ids.has(c.b))) continue;
    const box = new THREE.Box3(); for (const b of own) box.union(b.box); const tall = box.max.y - box.min.y, touches = facts.contacts.some(c => ids.has(c.a) !== ids.has(c.b)), airy = FLIES.test(top.name) || top.userData.armatureHung;
    // Thin against a wall it is fixed there; what belongs in the air, or lives and leaps, comes down only where it was all but there.
    if (touches && (airy || LIVES.has(top) || Math.min(box.max.x - box.min.x, box.max.z - box.min.z) < 0.16)) continue; const most = airy || LIVES.has(top) ? Math.min(0.45, Math.max(0.1, 1.3 * tall)) : 30, low: THREE.Vector3[] = [], v = new THREE.Vector3(); for (const b of own) { if (b.box.min.y > box.min.y + 0.03) continue; const p = b.geometry.getAttribute('position'), step = Math.max(1, Math.floor(p.count / 4000)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(b.matrix); if (v.y < box.min.y + 0.012 + 0.02 * tall) low.push(v.clone()); } }
    let drop = facts.stage.ground && box.min.y > 0 ? box.min.y : Infinity, on = 'the ground', soft = false; const feet: number[] = []; for (let i = 0; i < low.length; i += Math.max(1, Math.floor(low.length / 50))) { let own = Infinity, land = false; for (const t of bodies) { if (!t.finite || t.backdrop || ids.has(t.id) || SOFT.has(t.mesh) || t.box.max.y < low[i].y - most || t.box.min.y > low[i].y || low[i].x < t.box.min.x || low[i].x > t.box.max.x || low[i].z < t.box.min.z || low[i].z > t.box.max.z) continue; const inv = new THREE.Matrix4().copy(t.matrix).invert(), hit = t.bvh.raycastFirst(new THREE.Ray(low[i].clone().applyMatrix4(inv), down.clone().transformDirection(inv)), THREE.DoubleSide); if (hit) { const d = hit.point.clone().applyMatrix4(t.matrix).distanceTo(low[i]); if (d < own) { own = d; land = isLand(t.mesh); } if (d < drop) { drop = d; on = t.id; soft = isLand(t.mesh); } } } if (land) feet.push(own); }
    // On grass, sand or earth that is not level every foot goes down until it bears: the others sink in by as much.
    if (soft && feet.length > 1) drop = Math.min(Math.max(...feet), drop + Math.min(0.07, 0.12 * tall));
    if (drop > 5e-4 && drop <= most) { const step = new THREE.Vector3(0, -drop, 0), list = new Set<THREE.Object3D>([top]), all = new Set(ids);   // with all that stands on it
      for (let n = 0; n !== list.size;) { n = list.size; for (const [o, l] of groups) if (!list.has(o) && l.some(b => [...(fact.get(b.id)?.restsOn ?? [])].some(id => all.has(id)))) { list.add(o); for (const b of l) all.add(b.id); } }
      for (const o of list) { moved.push({ path: pathOf(o), by: step.toArray() as Moved['by'] }); shift(o, step); } lines.push(`${top.name} ${(drop * 100).toFixed(1)} cm down, onto ${on}`); }
    else if (airy && drop > most) { arm.allow.floating(top, 'it belongs in the air'); lines.push(`${top.name} stays in the air, ${drop === Infinity ? '' : `${drop.toFixed(1)} m `}over ${drop === Infinity ? 'everything' : on}, where such a thing belongs`); }
  }
  return { moved, lines };
}
