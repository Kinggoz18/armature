// What the harness puts right itself once a program has run, with no turn of the model: the camera, where the
// program says which part is where in the reference picture; small gaps between a thing and what it stands on or belongs to;
// exposure and colour strength. Everything done is said in the report, kept with the revision and replayed by an export.
// Only a guided build asks for it: the checks themselves, the acceptance sets and an evaluation see scenes as they were written.
import * as THREE from 'three';
import { PROFILES, type Arm, type OrbitRange } from './arm.ts';
import type { Passes, Frame } from './passes.ts';
import { CONTACT, measure, nearestOf, wayTo, type Body, type Facts } from './sense.ts';
import { fitCamera, frameOn, type PartQuery } from './parts.ts';
import { framed } from './views.ts';
import { conflicts, exceptions } from './gates.ts';
import { SCATTER, HORIZON, LAID, SOFT, wholeOf } from './marks.ts';
import { heightOn } from './sdk.ts';
import { provenance } from './geo/index.ts';
import type { Grade } from './grade.ts';
import { shift } from './replay.ts';
import { batchStatic, unbatch } from './batch.ts';
import { putDown, setApart } from './apart.ts';
import { thin, type Thinned } from './thin.ts';
import { CARD } from './meter.ts';

export interface Tone { /** The mean colour of what has next to none of its own (white, grey, steel), each beside their mean, and what share of the picture that is. */ grey?: { at: [number, number, number]; share: number }; /** Mean luminance, its spread, and the mean strength of colour, 0 to 1, of a picture's own things (a plain background left out). */ mean: number; spread: number; chroma: number }
/** What was taken from the reference picture for a revision, with what it took the place of: a later change keeps it as long as the program still says what it said then. */
export interface Taken {
  camera?: { name: string; from: number[]; to: { position: [number, number, number]; target: [number, number, number]; fov: number; near: number; far: number } };
  background?: { from: number | null; to: string }; /** By how many stops the exposure the harness chose was moved. */ stops?: number; grade?: Grade | null;
}
export interface AssistOptions {
  /** A change to a scene that stands: nothing is worked out from the reference again (somebody who asks for a view from the side is not to be put back in front), only this is kept. */
  keep?: Taken;
  /** Where the program says its parts are in the reference: name and box. */
  parts?: (PartQuery & { box: [number, number, number, number] })[];
  /** The sections that are the thing asked for, not its setting; none for a place or a room. */
  subject?: string[];
  /** The sections of the program: objects are named after the one that makes them. */
  sections?: string[];
  /** The program placed things through picture()'s own camera, which is then right by definition. */
  traced?: boolean;
  /** What the reference picture's light and colour are like; null without one. */
  tone?: Tone | null;
  /** The one colour of the reference's background, when it has only one. */
  plain?: string | null;
}
/** A move the harness made: the object's place in the scene tree, and by how much in the scene's own directions. */
export interface Moved { path: number[]; by: [number, number, number] }

const LUMA = [0.2126, 0.7152, 0.0722];
/** Light and colour of a picture, over the pixels `use` keeps. */
/** How strong a picture's contrast and colours are made when there is nothing to go by but the picture: its darkest and its lightest parts are
 * brought near black and near white, as a photograph is developed, and pale colours are strengthened more than strong ones. A dark picture is left dark. */
export function levelsOf(rgba: ArrayLike<number>, use: (i: number) => boolean): Grade | null {
  const l: number[] = []; let c = 0; for (let i = 0; i < rgba.length / 4; i++) { if (!use(i)) continue; const r = rgba[4 * i] / 255, g = rgba[4 * i + 1] / 255, b = rgba[4 * i + 2] / 255; l.push(LUMA[0] * r + LUMA[1] * g + LUMA[2] * b); c += Math.max(r, g, b) - Math.min(r, g, b); }
  if (l.length < 50) return null; l.sort((a, b) => a - b); const at = (q: number) => l[Math.min(l.length - 1, Math.floor(q * l.length))], lo = at(0.015), hi = at(0.99), mid = at(0.5), dull = c / l.length, strong = 1.38 - 1.1 * dull;
  // A night stays a night: contrast turns about the middle grey, and a picture that lies below it would only go darker.
  if (hi < 0.6 || mid < 0.2) return { saturation: +Math.max(1.04, Math.min(1.34, strong)).toFixed(2), contrast: 1.05 };
  // The tone curve leaves white paper in the sun at four fifths of white, and haze lifts what is black: a picture out of the camera looks grey for it. What is darkest goes nearly to black and what is brightest nearly to
  // white, as a photographer sets the two ends; mist keeps some of its grey. As colours are drawn apart by it too, less is added to them.
  const black = Math.max(0, Math.min(0.16, lo - 0.025)), white = Math.max(0.8, Math.min(1, hi + 0.03)), wide = white - black, contrast = 1 + (2 * black) / wide, gain = +(1 / (contrast * wide)).toFixed(3);
  return { saturation: +Math.max(1, Math.min(1.3, 1.12 * strong * wide)).toFixed(2), contrast: +contrast.toFixed(3), gain: [gain, gain, gain] };
}
export function toneOf(rgba: ArrayLike<number>, use: (i: number) => boolean): Tone | null {
  let n = 0, L = 0, L2 = 0, C = 0; const mid: [number, number, number] = [0, 0, 0]; let greys = 0; for (let i = 0; i < rgba.length / 4; i++) { if (!use(i)) continue; const r = rgba[4 * i] / 255, g = rgba[4 * i + 1] / 255, b = rgba[4 * i + 2] / 255, y = LUMA[0] * r + LUMA[1] * g + LUMA[2] * b; n++; const most = Math.max(r, g, b); if (most > 0.25 && (most - Math.min(r, g, b)) / most < 0.2) { greys++; mid[0] += r; mid[1] += g; mid[2] += b; } L += y; L2 += y * y; C += Math.hypot(r - y, g - y, b - y); }
  return n < 50 ? null : { ...(greys ? { grey: { at: mid.map(v => (3 * v) / (mid[0] + mid[1] + mid[2])) as [number, number, number], share: greys / n } } : {}), mean: L / n, spread: Math.sqrt(Math.max(0, L2 / n - (L / n) ** 2)), chroma: C / n };
}
const pathOf = (o: THREE.Object3D): number[] => { const p: number[] = []; for (let x = o; x.parent; x = x.parent) p.unshift(x.parent.children.indexOf(x)); return p; };
/** The outermost object that holds only these meshes: a group is moved as one. */
function holder(meshes: THREE.Object3D[], scene: THREE.Scene): THREE.Object3D[] {
  const set = new Set(meshes), only = (o: THREE.Object3D) => { let ok = true; o.traverse(x => { if ((x as THREE.Mesh).isMesh && !set.has(x)) ok = false; }); return ok; };
  return [...new Set(meshes.map(m => { let o: THREE.Object3D = m; while (o.parent && o.parent !== scene && only(o.parent)) o = o.parent; return o; }))];
}
/** How large a gap is a slip of the hand and not a decision: 1.5% of the thing's size, from 4 mm to 12 cm. */
const slip = (box: THREE.Box3) => Math.max(0.004, Math.min(0.12, box.getSize(new THREE.Vector3()).length() * 0.015));

/** Close the small gaps: a thing just above what is under it comes down onto it, a part just off its group goes back to it. */
export function closeGaps(arm: Arm, facts: Facts, bodies: Body[]): { moved: Moved[]; lines: string[] } {
  const known = new Set([...facts.objects.flatMap(o => [o.id, o.assembly])]), allowed = exceptions(arm, known, []), fact = new Map(facts.objects.map(o => [o.id, o])), moved: Moved[] = [], lines: string[] = [], groups = new Map<string, Body[]>();
  // What the kit made as one thing has no gaps of its own to close.
  for (const b of bodies) if (b.finite && !b.backdrop && b.instance < 0 && !SCATTER.has(b.mesh) && !HORIZON.has(b.mesh) && !wholeOf(b.mesh)) (groups.get(b.assembly) ?? groups.set(b.assembly, []).get(b.assembly)!).push(b);
  const go = (list: Body[], by: THREE.Vector3, what: string) => { for (const o of holder(list.map(b => b.mesh), arm.scene)) { moved.push({ path: pathOf(o), by: by.toArray() as Moved['by'] }); shift(o, by); } lines.push(what); };
  const linked = new Map<string, Set<string>>(); for (const p of [...facts.contacts, ...facts.penetrations]) { (linked.get(p.a) ?? linked.set(p.a, new Set()).get(p.a)!).add(p.b); (linked.get(p.b) ?? linked.set(p.b, new Set()).get(p.b)!).add(p.a); }
  for (const [asm, members] of groups) {
    if (moved.length > 40) break;
    // Loose parts first: a part of a group that touches none of the rest.
    if (members.length > 1 && !allowed('connected', [asm])) {
      const ids = new Set(members.map(m => m.id)), seen = new Set<string>(), parts: Body[][] = [];
      for (const m of members) { if (seen.has(m.id)) continue; const part: Body[] = [], stack = [m.id]; seen.add(m.id); while (stack.length) { const id = stack.pop()!; part.push(members.find(x => x.id === id)!); for (const n of linked.get(id) ?? []) if (ids.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); } } parts.push(part); }
      parts.sort((a, b) => b.length - a.length); const whole = new THREE.Box3(); for (const m of members) whole.union(m.box);
      for (const part of parts.slice(1)) {
        if (part.every(b => allowed('connected', [b.id]))) continue;
        // A small piece its author says belongs to the whole may be further off than a slip: it is brought back to it, up to a twentieth of the whole.
        const own = new THREE.Box3(); for (const b of part) own.union(b.box); const small = own.getSize(new THREE.Vector3()).length() < 0.4 * whole.getSize(new THREE.Vector3()).length(); let best = small ? Math.max(slip(whole), Math.min(0.3, whole.getSize(new THREE.Vector3()).length() * 0.05)) : slip(whole), pair: [Body, Body] | null = null;
        for (const b of part) { const n = nearestOf(b, parts[0], best); if (n.body && n.distance < best) { best = n.distance; pair = [b, n.body]; } }
        const way = pair ? wayTo(...pair) : null; if (!way || way.length() < 1e-6) continue;
        go(part, way.multiplyScalar(1 + 0.0004 / way.length()), `${part[0].id}${part.length > 1 ? ` and ${part.length - 1} more` : ''} ${(best * 1000).toFixed(best < 0.01 ? 1 : 0)} mm, onto ${pair![1].id}`);
      }
    }
    const mf = members.map(m => fact.get(m.id)).filter(f => !!f); if (!mf.length || mf.some(f => f.support !== 'none' && f.support !== undefined && f.restsOn.length + f.leansOn.length > 0) || mf.some(f => f.support === 'ground') || allowed('supported', [asm, ...members.map(m => m.id)])) continue;
    const outside = (id: string) => id === 'ground' || fact.get(id)?.assembly !== asm; if (mf.some(f => f.restsOn.some(outside) || f.leansOn.some(outside))) continue;
    // Straight down from its lowest points to the first thing under it.
    const box = new THREE.Box3(); for (const m of members) box.union(m.box); const most = slip(box), down = new THREE.Vector3(0, -1, 0); let drop = Infinity, on = '';
    for (const m of members) { if (m.box.min.y > box.min.y + most) continue; const p = m.geometry.getAttribute('position'), v = new THREE.Vector3(), low: THREE.Vector3[] = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); if (v.y < box.min.y + most * 0.5) low.push(v.clone()); } const step = Math.max(1, Math.floor(low.length / 60));
      for (let i = 0; i < low.length; i += step) for (const t of bodies) { if (!t.finite || t.backdrop || t.assembly === asm || t.box.max.y < low[i].y - most * 2 || low[i].x < t.box.min.x || low[i].x > t.box.max.x || low[i].z < t.box.min.z || low[i].z > t.box.max.z) continue;
        const inv = new THREE.Matrix4().copy(t.matrix).invert(), hit = t.bvh.raycastFirst(new THREE.Ray(low[i].clone().applyMatrix4(inv), down.clone().transformDirection(inv)), THREE.DoubleSide); if (hit) { const d = hit.point.clone().applyMatrix4(t.matrix).distanceTo(low[i]); if (d < drop) { drop = d; on = t.id; } } }
      if (facts.stage.ground && box.min.y > 0 && box.min.y < drop) { drop = box.min.y; on = 'the ground'; } }
    if (drop > 1e-5 && drop <= most) go(members, new THREE.Vector3(0, -drop, 0), `${asm} ${(drop * 1000).toFixed(drop < 0.01 ? 1 : 0)} mm down, onto ${on}`);
  }
  return { moved, lines };
}

/** The pieces of one section that touch each other are one thing, whether or not the program put them in a group: that is what naming them after it says. */
export function takeTogether(arm: Arm, facts: Facts, bodies: Body[], sections: string[]): string[] {
  const at = new Map<string, string>(), alone = bodies.filter(b => b.finite && !b.backdrop && b.instance < 0 && b.assembly === b.id && !SCATTER.has(b.mesh) && !HORIZON.has(b.mesh)), lines: string[] = [], taken = new Set(facts.objects.flatMap(o => [o.id, o.assembly]));
  const names = [...sections].sort((a, b) => b.length - a.length); for (const b of alone) { const s = names.find(n => b.id === n || b.id.startsWith(`${n}-`)); if (s && !['setup', 'finish'].includes(s)) at.set(b.id, s); }
  const next = new Map<string, string[]>(); for (const p of [...facts.contacts, ...facts.penetrations]) if (at.has(p.a) && at.get(p.a) === at.get(p.b)) { (next.get(p.a) ?? next.set(p.a, []).get(p.a)!).push(p.b); (next.get(p.b) ?? next.set(p.b, []).get(p.b)!).push(p.a); }
  const seen = new Set<string>(), mesh = new Map(alone.map(b => [b.id, b.mesh]));
  for (const id of next.keys()) { if (seen.has(id)) continue; const group = [id]; seen.add(id); for (let i = 0; i < group.length; i++) for (const n of next.get(group[i])!) if (!seen.has(n)) { seen.add(n); group.push(n); }
    let name = at.get(id)!; for (let k = 2; taken.has(name); k++) name = `${at.get(id)}-all${k > 2 ? k : ''}`; taken.add(name); for (const g of group) arm.together.set(mesh.get(g)!, name); lines.push(`${name} (${group.length})`); }
  return lines;
}
/** Put right what is a hair out the other way: a group sunk a little into what it stands on or against comes out of it, and of two faces in one plane the smaller thing's is lifted off the other. */
export function clearTouches(arm: Arm, facts: Facts, bodies: Body[], known: Set<string>): { moved: Moved[]; lines: string[] } {
  const allowed = exceptions(arm, known, []), moved: Moved[] = [], lines: string[] = [], by = new Map(bodies.map(b => [b.id, b])), groups = new Map<string, Body[]>(), gone = new Set<string>(); for (const b of bodies) if (b.finite && !b.backdrop) (groups.get(b.assembly) ?? groups.set(b.assembly, []).get(b.assembly)!).push(b);
  // What everything stands on stays where it is.
  const floor = new Set(facts.objects.filter(o => o.support === 'ground').map(o => o.id));
  const boxOf = (list: Body[]) => { const x = new THREE.Box3(); for (const b of list) x.union(b.box); return x; }, bulk = (x: THREE.Box3) => { const s = x.getSize(new THREE.Vector3()); return s.x * s.y + s.y * s.z + s.z * s.x; };
  const free = (list: Body[]) => list.every(b => b.instance < 0 && !floor.has(b.id) && !SCATTER.has(b.mesh) && !HORIZON.has(b.mesh)), way: Record<string, [number, number, number]> = { '+X': [1, 0, 0], '-X': [-1, 0, 0], '+Y': [0, 1, 0], '-Y': [0, -1, 0], '+Z': [0, 0, 1], '-Z': [0, 0, -1] };
  const go = (list: Body[], step: THREE.Vector3, what: string) => { for (const o of holder(list.map(b => b.mesh), arm.scene)) { moved.push({ path: pathOf(o), by: step.toArray() as Moved['by'] }); shift(o, step); } lines.push(what); };
  // The deepest of the overlaps two groups have, as one move of the smaller of them.
  const pairs = new Map<string, { a: string; b: string; depth: number; dir: string }>();
  for (const p of facts.penetrations) { const A = by.get(p.a), B = by.get(p.b); if (!A || !B || A.assembly === B.assembly || !p.depth || !way[p.direction ?? ''] || allowed('no-overlap', [p.a, A.assembly], [p.b, B.assembly])) continue; const k = `${A.assembly}|${B.assembly}|${p.direction}`, had = pairs.get(k); if (!had || p.depth > had.depth) pairs.set(k, { a: A.assembly, b: B.assembly, depth: p.depth, dir: p.direction! }); }
  // Land laid out to the horizon lies a hair under 0: what stands right on it is not sunk, and a beetle lifted off it by that hair would hang in the air.
  const land = Math.min(0, ...bodies.filter(b => HORIZON.has(b.mesh) && b.box.max.y > -0.006).map(b => b.box.max.y));
  if (facts.stage.ground) for (const [name, list] of groups) { const low = boxOf(list).min.y; if (low < land - 0.0005 && !list.some(b => floor.has(b.id) || HORIZON.has(b.mesh) || SCATTER.has(b.mesh)) && !allowed('in-bounds', [name])) pairs.set(`${name}|ground`, { a: name, b: 'the ground', depth: land - low, dir: '+Y' }); }
  for (const p of [...pairs.values()].sort((x, y) => y.depth - x.depth)) {
    const A = groups.get(p.a)!, B = groups.get(p.b), first = !B || !free(B) || (free(A) && bulk(boxOf(A)) <= bulk(boxOf(B))), list = first ? A : B!, name = first ? p.a : p.b, step = new THREE.Vector3(...way[p.dir]).multiplyScalar((first ? 1 : -1) * (p.depth + 0.0002));
    if (gone.has(p.a) || gone.has(p.b) || !free(list) || p.depth > slip(boxOf(list)) || moved.length > 30) continue; gone.add(name);
    go(list, step, `${name} ${(p.depth * 1000).toFixed(p.depth < 0.01 ? 1 : 0)} mm out of ${first ? p.b : p.a}`);
  }
  return { moved, lines };
}
/** A street, a path, a field laid over the land in one sheet is land: what stands there is set into it as into the ground under it. */
function findLaid(arm: Arm): void {
  const lands: THREE.Mesh[] = [], sheets: THREE.Mesh[] = []; arm.scene.traverse(o => { const op = (o as THREE.Mesh).isMesh ? provenance((o as THREE.Mesh).geometry)?.op : ''; if (op === 'terrain') lands.push(o as THREE.Mesh); else if (op === 'sheet') sheets.push(o as THREE.Mesh); });
  if (!lands.length) return; const under = lands.map(l => heightOn(l)), v = new THREE.Vector3();
  for (const s of sheets) {
    const p = s.geometry.getAttribute('position'), step = Math.max(1, Math.floor(p.count / 60)); let n = 0, on = 0;
    for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(s.matrixWorld); n++; if (under.some(u => { const h = u(v.x, v.z); return !!h && Math.abs(v.y - h.y) < 0.6; })) on++; }
    if (n > 8 && on > n * 0.85) LAID.add(s);
  }
}
/** Nothing stands on y = 0 and there is no ground: the ground is where the lowest thing ends. Everything is raised or lowered to it together with the cameras, so the picture is the same. */
function standDown(arm: Arm, facts: Facts, bodies: Body[]): Moved[] {
  const live = bodies.filter(b => b.finite && !b.backdrop); if (!facts.stage.ground || !live.length || live.some(b => HORIZON.has(b.mesh) || SCATTER.has(b.mesh) || b.instance >= 0) || facts.objects.some(o => o.support === 'ground')) return [];
  const box = new THREE.Box3(); for (const b of live) box.union(b.box); const off = box.min.y, tall = box.max.y - box.min.y; if (Math.abs(off) < 2e-4 || Math.abs(off) > 0.25 * tall) return [];
  const by = new THREE.Vector3(0, -off, 0), moved: Moved[] = [], eyes = new Set<THREE.Object3D>([...arm.cameras.values()].map(e => e.camera)); for (const o of [...arm.scene.children]) { let holds = false; o.traverse(x => { if ((x as THREE.Mesh).isMesh) holds = true; }); if (!holds || eyes.has(o)) continue; moved.push({ path: pathOf(o), by: by.toArray() as Moved['by'] }); shift(o, by); }
  for (const e of arm.cameras.values()) { e.camera.position.add(by); e.camera.updateMatrixWorld(true); if (e.orbit?.target) e.orbit.target = [e.orbit.target[0], e.orbit.target[1] - off, e.orbit.target[2]]; }
  return moved;
}
/** A slab (a road, a stage, a plinth) laid over the ground, and what stands on it built from the ground up, so that it is sunk by the slab's thickness: it is
 * lifted onto the slab, all that touches it with it. A model told of the overlap lowers the slab into the ground, is told that nothing holds it, and raises it again. */
function ontoSlabs(arm: Arm, facts: Facts, bodies: Body[], known: Set<string>): { moved: Moved[]; lines: string[] } {
  const allowed = exceptions(arm, known, []), moved: Moved[] = [], lines: string[] = [], groups = new Map<string, Body[]>(), by = new Map(bodies.map(b => [b.id, b])); for (const b of bodies) if (b.finite && !b.backdrop) (groups.get(b.assembly) ?? groups.set(b.assembly, []).get(b.assembly)!).push(b);
  const boxes = new Map([...groups].map(([n, l]) => { const x = new THREE.Box3(); for (const b of l) x.union(b.box); return [n, x] as const; })), laid = (n: string) => groups.get(n)?.every(b => SCATTER.has(b.mesh) || HORIZON.has(b.mesh)) ?? true, plain = (n: string) => groups.get(n)?.every(b => b.instance < 0 && !SCATTER.has(b.mesh) && !HORIZON.has(b.mesh)) ?? false;
  const touch = new Map<string, Set<string>>(), join = (a?: string, b?: string) => { if (a && b && a !== b) { (touch.get(a) ?? touch.set(a, new Set()).get(a)!).add(b); (touch.get(b) ?? touch.set(b, new Set()).get(b)!).add(a); } };
  for (const o of facts.objects) for (const id of [...o.restsOn, ...o.leansOn]) join(o.assembly, by.get(id)?.assembly); for (const p of facts.penetrations) join(by.get(p.a)?.assembly, by.get(p.b)?.assembly);
  // The slab is one object and not the group it is in: a road's kerb is higher than the road.
  for (const slab of bodies) {
    const name = slab.assembly, size = slab.box.getSize(new THREE.Vector3()), top = slab.box.max.y; if (!slab.finite || slab.backdrop || !plain(name) || size.y > 0.3 || Math.min(size.x, size.z) < 8 * size.y || Math.min(size.x, size.z) < 0.3) continue;
    const over = (x: THREE.Box3) => x.min.x >= slab.box.min.x - 0.02 && x.max.x <= slab.box.max.x + 0.02 && x.min.z >= slab.box.min.z - 0.02 && x.max.z <= slab.box.max.z + 0.02;
    const hit = new Set(facts.penetrations.filter(p => p.a === slab.id || p.b === slab.id).map(p => by.get(p.a === slab.id ? p.b : p.a)?.assembly).filter((n): n is string => !!n && n !== name)), sunk = [...hit].filter(n => { const x = boxes.get(n); return !!x && plain(n) && over(x) && x.min.y < top - CONTACT && x.min.y >= slab.box.min.y - 0.02 && x.max.y > top + size.y && !allowed('no-overlap', [n], [name, slab.id]); });
    if (!sunk.length) continue; const up = Math.max(...sunk.map(n => top - boxes.get(n)!.min.y)); if (up <= Math.max(...sunk.map(n => slip(boxes.get(n)!))) || sunk.some(n => top - boxes.get(n)!.min.y < up - 0.02)) continue;   // a hair is clearTouches' to put right; and not all built from one level: that is the model's to say
    // All that touches it goes with it, but not what lies on the slab or the ground itself. A part that cannot be moved (one of many copies) leaves all of it where it is.
    const all = new Set(sunk), open = [...sunk]; let stuck = false; while (open.length) for (const n of touch.get(open.pop()!) ?? []) { if (n === name || all.has(n) || laid(n) || (touch.get(name)?.has(n) && boxes.get(n)!.min.y >= top - CONTACT * 2)) continue; if (!plain(n)) { stuck = true; continue; } all.add(n); open.push(n); }
    if (stuck || moved.length > 400 || [...all].some(n => !over(boxes.get(n)!))) continue;
    const step = new THREE.Vector3(0, up + 0.0002, 0); for (const n of all) for (const o of holder(groups.get(n)!.map(b => b.mesh), arm.scene)) { moved.push({ path: pathOf(o), by: step.toArray() as Moved['by'] }); shift(o, step); }
    lines.push(`${[...all].slice(0, 3).join(', ')}${all.size > 3 ? ` and ${all.size - 3} more` : ''} ${(up * 1000).toFixed(0)} mm up, out of ${slab.id}`); arm.scene.updateMatrixWorld(true); break;   // the measurements are of before: one slab at a time
  }
  return { moved, lines };
}
/** Of two faces in one plane, the smaller thing's is lifted off the other, by a millimetre or two. */
export function partFaces(arm: Arm, bodies: Body[], known: Set<string>): { moved: Moved[]; lines: string[] } {
  const allowed = exceptions(arm, known, []), by = new Map(bodies.map(b => [b.id, b])), moved: Moved[] = [], lines: string[] = [], gone = new Set<string>(), area = (b: Body) => { const s = b.box.getSize(new THREE.Vector3()); return s.x * s.y + s.y * s.z + s.z * s.x; };
  for (const h of conflicts(arm, bodies).hits.sort((x, y) => y.area - x.area)) {
    const A = by.get(h.a), B = by.get(h.b); if (!A || !B || allowed('depth-conflict', [h.a], [h.b])) continue; const [s, o] = area(A) <= area(B) ? [A, B] : [B, A], by1 = Math.max(0.0012, 3.2 * h.step) + h.gap;
    if (by1 > 0.02 || gone.has(s.id) || s.instance >= 0 || SCATTER.has(s.mesh) || HORIZON.has(s.mesh) || moved.length > 60) continue; gone.add(s.id); const step = h.normal.clone().multiplyScalar(by1);
    moved.push({ path: pathOf(s.mesh), by: step.toArray() as Moved['by'] }); shift(s.mesh, step); lines.push(`${s.id} off ${o.id}`);
  }
  return { moved, lines };
}
/** The first camera's picture at the reference's shape, small, and which pixels hold something. */
function small(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, cam: THREE.Camera): { f: Frame; ids: Uint32Array } { return framed(arm, cam, 128, (c, w, h) => ({ f: passes.beauty(arm.scene, c, w, h), ids: passes.ids(arm.scene, c, idOf, w, h) })); }

/** Whether a camera (position, turn, lens) is still the one that was replaced: a shot worked out again round a thing that changed a little is, a view from another side is not. */
function nearly(now: number[], from: number[], to: { position: number[]; target: number[] }): boolean {
  const far = Math.max(1e-3, Math.hypot(...to.position.map((v, i) => v - to.target[i]))), moved = Math.hypot(...[0, 1, 2].map(i => now[i] - from[i])), turned = Math.abs([3, 4, 5, 6].reduce((n, i) => n + now[i] * from[i], 0));
  return moved < 0.1 * far && turned > 0.997 && Math.abs(now[7] - from[7]) < 3;
}
/** Triangles and draw calls of one picture, shadows, mirrors and all, counted as the budget gate counts them: the scene joined as it is delivered. */
function drawnNow(arm: Arm, passes: Passes, cam: THREE.Camera): { triangles: number; calls: number } { const info = arm.renderer.info, joined = arm.batch ? batchStatic(arm) : null; info.autoReset = false; info.reset(); try { passes.beauty(arm.scene, cam, 128); } finally { if (joined) unbatch(arm, joined); } const n = { triangles: info.render.triangles, calls: info.render.calls }; info.autoReset = true; return n; }
export function assist(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, byId: Map<number, { mesh: THREE.Object3D; instance: number }>, o: AssistOptions): { lines: string[]; moved: Moved[]; grade: Grade | null; creases: number; unshadowed: number[][]; thinned: Thinned[]; background?: string; refit?: { camera: string; orbit?: OrbitRange }; taken: Taken } {
  arm.subject = o.subject ?? [];
  arm.sections = [...(o.sections ?? [])].filter(n => !['setup', 'finish'].includes(n)).sort((a, b) => b.length - a.length);
  const lines: string[] = [], kit = arm.usedKit(), entry = arm.cameras.values().next().value, hero = entry?.camera as THREE.PerspectiveCamera | undefined, taken: Taken = {}, keep = o.keep; let changed = false, refit: string | undefined;
  const poseOf = (c: THREE.PerspectiveCamera) => [...c.position.toArray(), ...c.quaternion.toArray(), c.fov].map(v => +v.toFixed(5));
  const refitTo = (c: THREE.PerspectiveCamera, to: NonNullable<Taken['camera']>['to']) => { taken.camera = { name: entry!.name, from: poseOf(c), to }; refit = entry!.name; delete c.userData.picture; c.position.set(...to.position); c.up.set(0, 1, 0); c.lookAt(...to.target); c.fov = to.fov; c.near = to.near; c.far = to.far; c.aspect = 1; c.updateProjectionMatrix(); c.updateMatrixWorld(true); if (entry!.orbit) { const o = entry!.orbit, d = Math.hypot(...to.position.map((v, i) => v - to.target[i])); entry!.orbit = { ...o, target: to.target, ...(o.minDistance !== undefined ? { minDistance: Math.min(o.minDistance, d * 0.6) } : {}), ...(o.maxDistance !== undefined ? { maxDistance: Math.max(o.maxDistance, d * 1.2) } : {}) }; } if (kit) { const i = kit.shots.findIndex(s => s.camera === c); if (i >= 0) kit.shots.splice(i, 1); } changed = true; };   // it is no longer the shot's to judge
  if (keep?.camera && hero?.isPerspectiveCamera && keep.camera.name === entry!.name && nearly(poseOf(hero), keep.camera.from, keep.camera.to)) refitTo(hero, keep.camera.to);
  // 1. The camera: a weak model reads places off a picture far better than it works out where it was taken from.
  if (!keep && hero?.isPerspectiveCamera && !o.traced && (o.parts?.length ?? 0) >= 4) {
    const fit = fitCamera(arm, o.parts!);
    if (fit) {
      const far = Math.hypot(...fit.position.map((v, i) => v - fit.target[i])); refitTo(hero, { position: fit.position, target: fit.target, fov: fit.fov, near: Math.max(1e-4, far / 60), far: Math.max(100, far * 80, hero.far) });
      lines.push(`camera "${entry!.name}" moved to where your parts show nearest to their places in the reference (they were ${Math.round(fit.before * 100)}% of the picture off on average, now ${Math.round(fit.after * 100)}%). To keep it: const cam = new THREE.PerspectiveCamera(${fit.fov}, 1, ${+hero.near.toPrecision(2)}, ${+hero.far.toPrecision(3)}); cam.position.set(${fit.position.join(', ')}); cam.lookAt(${fit.target.join(', ')}); arm.camera('${entry!.name}', cam);`); changed = true;
    }
  }
  // The background, where the reference has one plain colour and the scene is not out of doors.
  let background: string | undefined; const bg = arm.scene.background as THREE.Color | null, was = bg?.isColor ? bg.getHex() : null; if (keep?.background && (!bg || bg.isColor) && was === keep.background.from) { background = keep.background.to; taken.background = keep.background; arm.scene.background = new THREE.Color(background); }
  if (!keep && o.plain && (!bg || bg.isColor) && !(bg && Math.hypot(bg.r - new THREE.Color(o.plain).r, bg.g - new THREE.Color(o.plain).g, bg.b - new THREE.Color(o.plain).b) < 0.02)) { background = o.plain; taken.background = { from: was, to: o.plain }; arm.scene.background = new THREE.Color(o.plain); lines.push(`the background is the reference's plain ${o.plain}`); }
  // 2. Small gaps.
  const moved: Moved[] = [];
  // A scene that moves is left where its program puts it at every time.
  if (!kit?.motion.motions.length) {
    const said = (what: string, l: string[]) => { if (l.length) { lines.push(`${what}: ${l.slice(0, 6).join('; ')}${l.length > 6 ? `; and ${l.length - 6} more` : ''}`); arm.scene.updateMatrixWorld(true); changed = true; } };
    findLaid(arm); let m = measure(arm, passes, idOf, byId, []), lowered = 0;
    const down = standDown(arm, m.facts, m.bodies); if (down.length) { lowered = down[0].by[1]; moved.push(...down); said('stood it on the ground, with its camera', [`${Math.abs(down[0].by[1] * 1000).toFixed(1)} mm ${down[0].by[1] > 0 ? 'up' : 'down'}`]); m = measure(arm, passes, idOf, byId, []); }
    const one = o.sections?.length ? takeTogether(arm, m.facts, m.bodies, o.sections) : [];
    if (one.length) { for (const b of m.bodies) b.assembly = arm.together.get(b.mesh) ?? b.assembly; for (const f of m.facts.objects) { const b = m.bodies.find(x => x.id === f.id); if (b) f.assembly = b.assembly; } }
    const known = new Set(m.facts.objects.flatMap(o => [o.id, o.assembly]));
    const stand = () => { const up = ontoSlabs(arm, m.facts, m.bodies, known); moved.push(...up.moved); said('stood on the slab what was built from the ground under it', up.lines); if (up.moved.length) m = measure(arm, passes, idOf, byId, []); }; stand();
    const eye = hero?.isPerspectiveCamera ? hero.getWorldPosition(new THREE.Vector3()) : null, aside = () => { const a = setApart(arm, m.facts, m.bodies, kit!.photographed(), kit!.within(), eye); moved.push(...a.moved); said('set apart what stood in each other', a.lines); if (a.moved.length) m = measure(arm, passes, idOf, byId, []); };
    if (kit?.describes()) { aside(); const put = putDown(arm, m.facts, m.bodies); moved.push(...put.moved); said('put down what hung over something', put.lines); if (put.moved.length) m = measure(arm, passes, idOf, byId, []); }
    const out = clearTouches(arm, m.facts, m.bodies, known); moved.push(...out.moved); said('moved apart what was sunk a little', out.lines); if (out.moved.length) { m = measure(arm, passes, idOf, byId, []); stand(); if (kit?.describes()) aside(); }   // what stood on a table goes up with it; a slab let into the ground comes up, and takes under it what stood level with it
    const gaps = closeGaps(arm, m.facts, m.bodies); moved.push(...gaps.moved); said('closed small gaps', gaps.lines); if (gaps.moved.length) m = measure(arm, passes, idOf, byId, []);
    // The thing asked for is large in its own picture, where there is no reference to say otherwise.
    if (!keep && hero?.isPerspectiveCamera && !taken.camera && !(o.parts?.length) && o.subject?.length) {
      const nearer = frameOn(arm, o.subject); if (nearer) { const v = (n: number) => +n.toFixed(4), to = { position: nearer.position.map(v) as [number, number, number], target: nearer.target.map(v) as [number, number, number], fov: hero.fov, near: hero.near, far: hero.far }, far = Math.hypot(...to.position.map((p, i) => p - to.target[i])); to.near = Math.max(1e-4, Math.min(hero.near, far / 20)); refitTo(hero, to); if (lowered) { const t = taken.camera!, back = (p: [number, number, number]): [number, number, number] => [p[0], p[1] - lowered, p[2]]; taken.camera = { ...t, from: t.from.map((v, i) => (i === 1 ? v - lowered : v)), to: { ...t.to, position: back(t.to.position), target: back(t.to.target) } }; }   // kept as the program would have it, before all of it was lowered
        lines.push(`camera "${entry!.name}" moved in: what was asked for took up ${Math.round(nearer.before * 100)}% of the picture, now about 64%. Leave the camera; the setting round it may run out of the picture`); }
    }
    // What the program built is in the picture: a mountain range beyond the far plane was never seen by the model that made it.
    if (hero?.isPerspectiveCamera) { const eye = hero.getWorldPosition(new THREE.Vector3()), corner = new THREE.Vector3(); let most = 0; for (const b of m.bodies) if (b.finite && !b.backdrop) { corner.set(Math.abs(b.box.min.x - eye.x) > Math.abs(b.box.max.x - eye.x) ? b.box.min.x : b.box.max.x, b.box.max.y, Math.abs(b.box.min.z - eye.z) > Math.abs(b.box.max.z - eye.z) ? b.box.min.z : b.box.max.z); most = Math.max(most, corner.distanceTo(eye)); } arm.scene.traverse(x => { const g = (x as THREE.Mesh).isMesh && x.visible ? (x as THREE.Mesh).geometry : null; if (g && arm.backdrops.size && !HORIZON.has(x)) { g.computeBoundingSphere(); const q = g.boundingSphere!.center.clone().applyMatrix4(x.matrixWorld).distanceTo(eye) + g.boundingSphere!.radius; if (q < 2e4) most = Math.max(most, q); } });
      if (most > hero.far * 0.98 && most < 2e4) { lines.push(`the camera sees as far as ${Math.round(most * 1.05)} m now: things you built lay beyond its far plane (${Math.round(hero.far)} m) and were not in the picture`); hero.far = most * 1.05; hero.updateProjectionMatrix(); changed = true; } }
    // A near plane far in front of everything wastes the depth buffer, and distant faces then flicker.
    if (hero?.isPerspectiveCamera && !entry!.orbit) { const eye = hero.getWorldPosition(new THREE.Vector3()), nearest = Math.min(...m.bodies.filter(b => b.finite && !b.backdrop).map(b => b.box.distanceToPoint(eye))); if (Number.isFinite(nearest) && nearest * 0.4 > hero.near) { hero.near = Math.min(nearest * 0.4, 5); hero.updateProjectionMatrix(); } }
    const faces = partFaces(arm, m.bodies, known); moved.push(...faces.moved); said('lifted apart faces in one plane', faces.lines);
  }
  if (moved.length) kit?.lieAgain();
  if (changed) kit?.settleLight();
  // A wood drawn once more for its shadows, and once more in the water, is over what a page can take long before it is dense enough.
  // The furthest strewn things give up their shadows first: nobody sees those.
  const unshadowed: number[][] = [];
  // Nothing is drawn finer than the picture shows it.
  let thinned: Thinned[] = []; if (kit?.describes() && hero?.isPerspectiveCamera && !keep) { const t = thin(arm.scene, hero); thinned = t.thinned; if (thinned.length) { changed = true; if (t.saved > 20_000) lines.push(`drew ${new Set(thinned.map(x => x.path[0])).size} things only as fine as the picture shows them: ${Math.round(t.saved / 1000)} thousand triangles fewer`); } }
  if (hero) {
    const limit = arm.stageOptions.budget?.triangles ?? PROFILES['desktop-web'].triangles, eye = hero.getWorldPosition(new THREE.Vector3()), most = arm.stageOptions.budget?.drawCalls ?? PROFILES['desktop-web'].drawCalls, drawn = (): number => { const d = drawnNow(arm, passes, hero); return Math.max(d.triangles, (d.calls / most) * limit); };   // whichever is nearer to its limit
    let n = drawn(); if (n > limit * 0.97) {
      const list: { m: THREE.Mesh; d: number }[] = []; arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !SCATTER.has(m) || !m.castShadow) return; const at = m.geometry.getAttribute('position'), p = new THREE.Vector3(), ds: number[] = []; for (let i = 0; i < at.count; i += Math.max(1, Math.floor(at.count / 97))) ds.push(p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).distanceTo(eye)); list.push({ m, d: ds.sort((a, b) => a - b)[Math.floor(ds.length / 4)] ?? 0 }); });
      const names: string[] = [];
      // Every lamp that throws shadows has the scene drawn again, a bulb six times: those farthest from what the picture is of go without first, and the nearest keeps them.
      if (kit?.describes()) { const mid = new THREE.Vector3(), b = new THREE.Box3(); for (const q of kit.photographed()) b.expandByObject(q); b.isEmpty() ? mid.copy(eye) : b.getCenter(mid); const lamps: { l: THREE.Light; d: number }[] = []; arm.scene.traverse(q => { const l = q as THREE.Light; if (l.isLight && l.visible && l.castShadow && !(l as THREE.DirectionalLight).isDirectionalLight) lamps.push({ l, d: l.getWorldPosition(new THREE.Vector3()).distanceTo(mid) }); }); lamps.sort((p, q) => q.d - p.d); let dark = 0; for (const { l } of lamps.slice(0, -1)) { if (n <= limit * 0.97) break; l.castShadow = false; unshadowed.push(pathOf(l)); dark++; n = drawn(); } if (dark) lines.push(`${dark} lamp${dark > 1 ? 's' : ''} farther off no longer throw shadows, to keep the scene within ${limit.toLocaleString('en-US')} triangles drawn`); }
      for (const { m } of list.sort((a, b) => b.d - a.d)) { if (n <= limit * 0.97) break; m.castShadow = false; unshadowed.push(pathOf(m)); names.push(m.name); n = drawn(); }
      // Then hair, and after it the small parts of what was described: the body under a mane throws its shadow, and nobody looks for that of a door handle.
      if (n > limit * 0.97 && kit?.describes()) {
        const rest: { m: THREE.Mesh; tris: number; soft: boolean; far: boolean }[] = [], view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(hero.projectionMatrix, hero.matrixWorldInverse)); arm.scene.traverse(o => { const m = o as THREE.Mesh, w = m.isMesh && m.castShadow && m.visible ? wholeOf(m) : null; if (!w || !m.geometry?.getAttribute('position')) return; const b = new THREE.Box3().setFromObject(m), size = b.getSize(new THREE.Vector3()).length(), whole = new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()).length(), soft = SOFT.has(m), far = !view.intersectsBox(b); if (soft || far || size < 0.3 * whole) rest.push({ m, tris: ((m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1), soft, far }); });
        for (const { m } of rest.sort((a, b) => Number(b.far) - Number(a.far) || Number(b.soft) - Number(a.soft) || b.tris - a.tris).slice(0, 60)) { if (n <= limit * 0.97) break; m.castShadow = false; unshadowed.push(pathOf(m)); names.push(m.name); n = drawn(); }
      }
      if (names.length) lines.push(`${names.slice(0, 4).join(', ')}: no longer cast shadows, to keep the scene within ${limit.toLocaleString('en-US')} triangles drawn`);
    }
  }
  // Where things meet it is darker (creases.ts), as long as drawing the scene once more for it is affordable.
  passes.creases = 0; if (hero) { const b = { ...PROFILES['desktop-web'], ...arm.stageOptions.budget }; passes.creases = 0.85; const n = drawnNow(arm, passes, hero); if (n.triangles > b.triangles * 0.98 || n.calls > b.drawCalls * 0.98) passes.creases = 0; }
  // A photograph is exposed for what it is of. Somebody on a stage at night, or before a lamp, was left a shape in the dark: how much light falls on the subject is
  // measured with a grey card in its place, so that a black cat stays black, and the shutter stays open for longer, as far as the rest bears it.
  // A room by itself is exposed by its own light (places/roomlight.ts): a stage at night is dark round its spotlight, and is meant to be.
  let longer = 0; if (kit?.describes() && hero && !keep && !o.tone && !kit.photographed().some(q => q.userData.armatureShell)) {
    const main = new Set(kit.photographed()), mine2 = new Set<number>(); for (const [m, id] of idOf) { let p: THREE.Object3D | null = m; while (p && !main.has(p)) p = p.parent; if (p) for (let k = 0; k < ((m as THREE.InstancedMesh).isInstancedMesh ? Math.min(2000, (m as THREE.InstancedMesh).count) : 1); k++) mine2.add(id + k); }
    const lum = (c: ArrayLike<number>, i: number) => (LUMA[0] * c[4 * i] + LUMA[1] * c[4 * i + 1] + LUMA[2] * c[4 * i + 2]) / 255, where = small(arm, passes, idOf, hero).ids, falls = (): number | null => { const was = arm.scene.overrideMaterial; arm.scene.overrideMaterial = CARD; try { const f = framed(arm, hero, 128, (c, w, h) => passes.beauty(arm.scene, c, w, h)), ids = where; let s = 0, n = 0; for (let i = 0; i < ids.length; i++) if (mine2.has(ids[i])) { s += lum(f.rgba, i); n++; } return n > 60 ? s / n : null; } finally { arm.scene.overrideMaterial = was; } }, /* a white sky may go whiter: what is asked is how everything under it bears more light */ sky = new Set<number>([0]), rest = (): { burnt: number; mean: number; /** How bright the sky is, where there is much of it. */ over: number } => { const { f } = small(arm, passes, idOf, hero), n = f.rgba.length / 4; let b = 0, s = 0, k = 0, up = 0; for (let i = 0; i < n; i++) { const l = lum(f.rgba, i); if (where.length === n && sky.has(where[i])) { up += l; continue; } k++; s += l; if (l > 0.96) b++; } return k > 0.12 * n ? { burnt: b / k, mean: s / k, over: n - k > 0.2 * n ? up / (n - k) : 0 } : { burnt: 0, mean: 0.51, over: 1 }; };
    for (const [m, id] of idOf) if (arm.backdrops.has(m)) sky.add(id);
    const first = mine2.size ? falls() : null; if (first !== null && first < 0.33) {
      const was = rest(); let got = first, by = 0; for (const step of was.over > 0.55 ? [0.5, 1, 1.5] : [0.5, 1, 1.5, 2, 2.5, 3]) { const go = 2 ** (step - by); if (kit.ownExposure()) kit.brighten(step - by); else arm.renderer.toneMappingExposure *= go; const now = rest(); if (now.burnt > was.burnt + 0.04 || now.mean > 0.5) { if (kit.ownExposure()) kit.brighten(by - step); else arm.renderer.toneMappingExposure /= go; break; } by = step; got = falls() ?? got; if (got >= 0.37) break; }
      longer = by; if (by > 0) lines.push(`exposed for the subject: hardly any light fell on it (${Math.round(first * 100)}% of white on a grey card), so the picture is ${by} stops brighter`);
    }
  }
  // 3. Light and colour as strong as the reference's; without one, a little more than the film curve leaves.
  let grade: Grade | null = kit?.graded ?? null;
  if (keep && !grade) { grade = taken.grade = keep.grade ?? null; if (keep.stops && kit?.ownExposure()) { kit.brighten(keep.stops); taken.stops = keep.stops; } }
  else if (hero && !grade) {
    const lit = arm.renderer.toneMappingExposure;
    passes.grade = null; const plain = (arm.scene.background as THREE.Color | null)?.isColor === true, look = () => { const { f, ids } = small(arm, passes, idOf, hero); return toneOf(f.rgba, i => !plain || ids[i] > 0); }; let mine = look();
    if (o.tone && mine) {
      // A cast of the light, told by what is white or grey in both: a wooden rim or a red coat says nothing about it.
      const A = o.tone.grey, B = mine.grey, raw = A && B && A.share > 0.4 && B.share > 0.4 ? [0, 1, 2].map(i => Math.max(0.9, Math.min(1.1, A.at[i] / B.at[i]))) : null, gain = raw?.some(g => Math.abs(g - 1) > 0.012) ? raw.map(g => +g.toFixed(3)) as [number, number, number] : undefined;
      if (gain) { passes.grade = { saturation: 1, contrast: 1, gain }; mine = look() ?? mine; }
      if (kit && kit.ownExposure() && Math.abs(mine.mean - o.tone.mean) > 0.04) { kit.expose(o.tone.mean, () => look()?.mean ?? 0); mine = look() ?? mine; }
      const contrast = Math.max(0.94, Math.min(1.22, o.tone.spread / Math.max(0.02, mine.spread))), saturation = Math.max(0.95, Math.min(o.tone.chroma < 0.05 ? 1.05 : 1.5, o.tone.chroma / Math.max(0.01, mine.chroma * contrast)));   // porcelain and black leather have no colour to strengthen, only a cast
      grade = { saturation: +saturation.toFixed(2), contrast: +contrast.toFixed(2), ...(gain ? { gain } : {}) };
    } else {
      const f = kit?.describes() ? small(arm, passes, idOf, hero) : null; grade = (f && levelsOf(f.f.rgba, i => !plain || f.ids[i] > 0)) ?? { saturation: 1.22, contrast: 1.05 };
    }
    taken.grade = grade; if (arm.renderer.toneMappingExposure !== lit) taken.stops = +Math.log2(arm.renderer.toneMappingExposure / lit).toFixed(4);
  }
  if (longer) taken.stops = +((taken.stops ?? 0) + longer).toFixed(4);
  passes.grade = grade;
  return { lines, moved, grade, unshadowed, thinned, creases: passes.creases, ...(background ? { background } : {}), ...(refit ? { refit: { camera: refit, ...(entry!.orbit ? { orbit: entry!.orbit } : {}) } } : {}), taken };
}
