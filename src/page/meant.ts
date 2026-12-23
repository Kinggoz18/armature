// What a picture is to show, said in short sentences where it is asked for: "cup on table", "girl holds kite", "boat in water". A request names two
// or three of these, and they are what a small model loses between the plan and the numbers: the cup it said was on the table stands on the floor
// beside it, and in the picture it sees a table and a cup. Said once more like this, each is held against where things are; what can be put right is,
// and of the rest it is told what is so instead, and by how much.
import * as THREE from 'three';
import { LIVES } from './marks.ts';

export type How = 'hangs' | 'lands' | 'mouths' | 'on' | 'in' | 'holds' | 'at' | 'beside' | 'front' | 'behind' | 'under' | 'over' | 'against' | 'faces';
export interface Meant { said: string; a: string; how: How; b: string }
/** A whole thing; with `at`, the part of it that was named, by where it is. */
export interface Named { o: THREE.Object3D; at: THREE.Vector3 | null }
export interface Around { /** Water at a place, and the nearest to one. */ water(x: number, z: number): { top: number } | null; shore(x: number, z: number): [number, number] | null; /** What somebody has in hand, paw or mouth. */ holds(o: THREE.Object3D): THREE.Object3D[]; eye: THREE.Vector3 | null }

const VERB = '(?:(?:is|are|be|stands?|standing|sits?|sitting|lies|lie|lying|rests?|resting|hangs?|hanging|leans?|leaning|floats?|floating|swims?|swimming|turns?|turning|perche[sd]|perched|parked|set|placed|kneels?|kneeling|walks?|walking|runs?|running|lands?|landing|wades?|wading|glides?|gliding|flies|flying|rises?|rising|grows?|growing|mounted|stacked)\\s+)*';
const WAYS: [How, RegExp, boolean?][] = ([
  ['hangs', '(?:hangs?|hanging|hung|suspended|dangles?|dangling|swings?|swinging) (?:(?:down|upside down|head down|high|low|freely|up)\\s+)*(?:from|under|underneath|below|beneath)'], ['lands', '(?:lands?|landing|descends?|descending|settles?|settling|touch(?:es|ing)? down|com(?:es|ing) down|hovers?|hovering|takes? off|taking off|lifts? off|lifting off|approach(?:es|ing)?) (?:(?:gently|slowly|just|low|down|softly)\\s+)*(?:on(?:to)?|upon|towards?|to|over|above|at|from)'],
  ['holds', '(?:held|carried) (?:by|in the (?:hands?|paws?|mouth|beak|claws?) of)|in the (?:hands?|paws?|mouth|beak|claws?) of', true], ['holds', '(?:holds?|holding|carries|carrying|lifts?|lifting|raises?|raising|grips?|gripping|plays?|playing|has in (?:hand|its paws|its mouth|its beak|her hands?|his hands?))'],
  ['mouths', '(?:sniffs?|sniffing|smells?|smelling|eats?|eating|feeds?|feeding|drinks?|drinking|licks?|licking|nibbles?|nibbling|pecks?|pecking|gnaws?|gnawing|nuzzles?|nuzzling|bites?|biting|chews?|chewing|laps?|lapping|grazes?|grazing|munch(?:es|ing)?)(?:\\s+(?:at|on|upon|from|out of))?'],
  ['front', 'in front of|before'], ['beside', '(?:to the )?(?:right|left) of'], ['on', '(?:on top of|upon|onto|on|rides?|riding|astride)'], ['in', '(?:inside|into|within|in|through)'], ['behind', 'behind'], ['under', '(?:underneath|beneath|under|below)'], ['over', '(?:above|over)'], ['against', 'against'],
  ['at', '(?:(?:works?|working|waits?|waiting|kneels?|busy) )?at'], ['beside', '(?:beside|next to|close to|alongside|near|by|around|round)'], ['faces', '(?:faces|facing|looks? at|looking at|looks? towards?|turned (?:to|towards?))']] as [How, string, boolean?][]).map(([h, r, back]) => [h, new RegExp(`\\s${VERB}${r}\\s`, 'i'), back]);

/** One sentence taken apart, by the word that says how the two stand to each other. */
export function meaning(said: string): Meant | null {
  const s = ` ${said.trim().replace(/[.;!]+$/, '')} `, hits = WAYS.map(([how, r, back]) => ({ how, back, m: r.exec(s) })).filter(h => h.m).sort((x, y) => x.m!.index - y.m!.index || y.m![0].length - x.m![0].length), h = hits[0]; if (!h?.m) return null;
  const clean = (t: string) => t.trim().split(/\s*[,;:]\s*/)[0].replace(/^(?:the|a|an|her|his|its|their|both|all)\s+/i, ''), a = clean(s.slice(0, h.m.index).replace(h.how === 'hangs' ? /^.*\bwith\b/i : /^$/, '')), b = clean(s.slice(h.m.index + h.m[0].length)); return a && b ? { said: said.trim().slice(0, 80), a: h.back ? b : a, how: h.how, b: h.back ? a : b } : null;
}
/** What a sentence says of those in it who live, each with the rest of what is said: "father's arms open, waiting to catch her" says of the father "arms open, waiting to catch her". `alive` finds them by one word. */
export function saidOf(said: string, alive: (word: string) => THREE.Object3D[]): { who: THREE.Object3D; rest: string }[] {
  const out: { who: THREE.Object3D; rest: string }[] = []; let now: THREE.Object3D[] = [];
  // Clause by clause: one that begins with somebody is about them, any other goes on about whoever came before.
  for (const part of said.trim().replace(/[.!;]+$/, '').split(/\s*[,;:]\s+|\s+(?:and|while|as|but|who|which|that)\s+/i)) {
    const words = part.split(/\s+/); let at = -1; for (let i = 0; i < Math.min(words.length, 5) && at < 0; i++) { if (i && /^(?:of|on|in|at|to|with|for|from|by|onto|into|over|under|beside|behind|towards?|her|his|its)$/i.test(words[i - 1])) break; const who = alive(words[i]); if (who.length) { now = who; at = i; } }
    const rest = words.slice(at + 1).join(' ').trim(); if (now.length && rest) for (const who of now) out.push({ who, rest });
  }
  return out;
}
/** Of what a sentence says that it is in the air, and whether nothing else can be meant: a balloon that rises is off the ground, a tower that does is not. */
export function aloft(said: string): { of: string; sure: boolean } | null {
  const m = /^\s*(.+?)\s+(?:(?:is|are)\s+)?(?:(rising|rises?|climbing|climbs?|drifting|drifts?|floating|floats?|lifting off|lifts? off)|(flying|flies|fly|hovering|hovers?|soaring|soars?|airborne|aloft|in flight|in mid-?air|(?:high\s+)?(?:up\s+)?in(?:to)? the (?:air|sky)))(?=\s*[.;!]*\s*$|\s+(?:over|above|across|through|in|into|past|high|low|against|towards?|up)\b)/i.exec(said);
  if (!m || (m[2] && /\b(water|river|sea|lake|pond|stream|canal|pool|harbour|surface)\b/i.test(said.slice(m[0].length))) || /\b(steam|smoke|mist|fog|dust|sun|moon|vapou?r|breath|sparks?|flames?)$/i.test(m[1])) return null; return { of: m[1].replace(/^(?:the|a|an|her|his|its|their)\s+/i, ''), sure: !!m[3] };
}
export const WATER = /^(?:the\s+)?(?:\w+\s+)?(water|stream|river|race|pond|sea|lake|shallows|bay|brook|creek|canal|puddle|surf|waves?)$/i, /** The land by any of its names, and wherever it lies: "short grass turf", "cliff top above the sea". */
  GROUND = /^(?:the\s+)?(?:[\w-]+\s+){0,2}(ground|floor|grass|land|earth|snow|sand|road|street|path|lawn|meadows?|fields?|farmland|countryside|turf|moor|heath|cliff|cliff-?top|hill|hill-?top|hillside|bank|shore|beach|ice|mud)(?:\s+(?:top|edge|side))?(?:\s+(?:above|over|by|near|beside|at|in|under|below|behind|with)\s.*)?$/i, VIEWER = /^(?:the\s+)?(viewer|camera|us|you|front)$/i;
const n2 = (v: number): string => String(+v.toFixed(2)), size = (b: THREE.Box3) => b.getSize(new THREE.Vector3()), mid = (b: THREE.Box3) => b.getCenter(new THREE.Vector3());
const box = (p: Named): THREE.Box3 => (p.at ? new THREE.Box3().setFromCenterAndSize(p.at, new THREE.Vector3(0.06, 0.06, 0.06)) : new THREE.Box3().setFromObject(p.o));
const gap = (a: THREE.Box3, b: THREE.Box3): number => Math.hypot(Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x), Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y), Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z));
/** Where one stands from another, as the viewer would say it. */
const aside = (a: THREE.Vector3, b: THREE.Box3): string => { const l: string[] = []; if (a.x < b.min.x) l.push(`${n2(b.min.x - a.x)} m left of it`); if (a.x > b.max.x) l.push(`${n2(a.x - b.max.x)} m right of it`); if (a.z > b.max.z) l.push(`${n2(a.z - b.max.z)} m in front of it`); if (a.z < b.min.z) l.push(`${n2(b.min.z - a.z)} m behind it`); return l.join(' and ') || 'over the same ground'; };
/** The surfaces of a thing under a place, from the top down. */
/** How high what faces up on a thing is at a place, the highest first. */
export const tops = (o: THREE.Object3D, x: number, z: number): number[] => { const b = new THREE.Box3().setFromObject(o), r = new THREE.Raycaster(new THREE.Vector3(x, b.max.y + 1, z), new THREE.Vector3(0, -1, 0)); return r.intersectObject(o, true).filter(h => (h.object as THREE.Mesh).isMesh && h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.5).map(h => h.point.y); };
/** Where somebody touches what bears them, and how near that is to it: feet are on it, the hips of who sits are a hand over it. */
const bears = (o: THREE.Object3D): [THREE.Vector3, number][] => Object.entries((o as { places?: Record<string, number[]> }).places ?? {}).filter(([k]) => /foot|toe|seat|rump|hips?$|pelvis|knee|paw|hoof|claw/.test(k)).map(([k, p]) => [new THREE.Vector3(...(p as [number, number, number])), /seat|rump|hip|pelvis/.test(k) ? 0.26 : 0.09]);

/** Whether a thing is shut in another, so that the viewer sees the other only: both were put at one place. */
function shutIn(a: THREE.Object3D, b: THREE.Object3D, A: THREE.Box3, B: THREE.Box3, eye: THREE.Vector3 | null): boolean {
  const c = mid(A), s = size(A), S = size(B); if (c.x < B.min.x || c.x > B.max.x || c.z < B.min.z || c.z > B.max.z || A.max.y > B.max.y + 0.25 * s.y || S.length() < 0.8 * s.length()) return false; const list: THREE.Mesh[] = []; b.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !(Array.isArray(m.material) ? m.material[0] : m.material)?.transparent) list.push(m); });
  // Where nobody has said yet from where it is looked at: from the front, and from either side of that.
  const from = eye ? [eye] : [-0.7, 0, 0.7].map(x => new THREE.Vector3(x, 0.3, 1).normalize().multiplyScalar(6 * S.length()).add(mid(B))), r = new THREE.Raycaster(), d = new THREE.Vector3(), l = [[0, 0, 0], [0.3, 0.2, 0], [-0.3, 0.2, 0], [0, 0.35, 0.2], [0, -0.2, 0.2]]; void a;
  return from.every(e => { let shut = 0; for (const [x, y, z] of l) { const p = new THREE.Vector3(c.x + x * s.x, c.y + y * s.y, c.z + z * s.z), far = p.distanceTo(e); r.set(e, d.copy(p).sub(e).normalize()); r.near = 0; r.far = far - 0.2 * Math.min(s.x, s.y, s.z); if (r.far > 0 && r.intersectObjects(list, false).length) shut++; } return shut >= l.length - 1; });
}
/** Whether somebody sits, stands or lies on a thing. */
export const restsOn = (a: THREE.Object3D, b: THREE.Object3D): boolean => { const near = new THREE.Box3().setFromObject(b).expandByScalar(0.06); return bears(a).some(([p, by]) => near.containsPoint(p) && tops(b, p.x, p.z).some(y => Math.abs(y - p.y) < by)); };
/** What is not so of a sentence, or null when it is; with `move` the way to put it right by moving the first of the two. */
export function falseOf(m: Meant, a: Named, b: Named | 'water' | 'ground' | 'viewer', w: Around): { say: string; move?: THREE.Vector3; /** It stands on the edges of what is open on top. */ across?: true } | null {
  const A = box(a), c = mid(A), s = size(A); if (A.isEmpty()) return null; const long = Math.max(s.x, s.y, s.z), B = typeof b === 'string' ? null : box(b); if (B?.isEmpty()) return null;
  if (m.how === 'faces') { const f = a.o.userData.armatureFacing as number | undefined; if (typeof f !== 'number' || b === 'water' || b === 'ground') return null; const to = b === 'viewer' ? w.eye : mid(B!); if (!to) return null; const want = THREE.MathUtils.radToDeg(Math.atan2(to.x - c.x, to.z - c.z)), off = Math.abs(((want - f) % 360 + 540) % 360 - 180); return off < 40 ? null : { say: `it is turned ${n2(Math.round(off))} degrees away; facing: ${Math.round(want)} faces it` }; }
  if (b === 'viewer') return null; if (typeof b !== 'string' && a.o.userData.armatureInside === b.o && (m.how === 'in' || m.how === 'on')) return null;   // it was put into it, where it is wide enough
  if (b === 'water') {
    if (m.how === 'on' || m.how === 'in' || m.how === 'under') { const at = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([x, z]) => w.water(c.x + x * s.x, c.z + z * s.z)).find(q => q); if (at) return A.min.y < at.top + 0.12 + 0.1 * s.y ? null : { say: `it is ${n2(A.min.y - at.top)} m over the water` }; const n = w.shore(c.x, c.z); return { say: n ? `there is no water where it is; the nearest is at [${n2(n[0])}, ${n2(n[1])}] (x, z), ${n2(Math.hypot(n[0] - c.x, n[1] - c.z))} m away: put it there, or let the water run where it is` : 'there is no water in this scene: land with water: makes it' }; }
    const n = w.water(c.x, c.z) ? [c.x, c.z] : w.shore(c.x, c.z), far = n ? Math.hypot(n[0] - c.x, n[1] - c.z) : Infinity; return !n ? { say: 'there is no water in this scene: land with water: makes it' } : far < 0.7 * long + 4 ? null : { say: `the nearest water is ${n2(far)} m away, at [${n2(n[0])}, ${n2(n[1])}] (x, z)` };
  }
  if (b === 'ground') { const land = a.o.parent?.getObjectByName('land'), up = A.min.y - (land ? tops(land, c.x, c.z)[0] ?? 0 : 0); return m.how === 'on' && up > 0.25 + 0.2 * s.y && !a.at ? { say: `its lowest point is ${n2(up)} m up` } : null; }
  const C = mid(B!), S = size(B!);
  switch (m.how) {
    case 'holds': {
      if (!LIVES.has(a.o)) return gap(A, B!) < 0.06 ? null : { say: `they are ${n2(gap(A, B!))} m apart` }; if (w.holds(a.o).includes(b.o)) return null;
      const reach = Object.entries((a.o as { places?: Record<string, number[]> }).places ?? {}).filter(([k]) => /hand|mouth|beak|paw|foot|claw/.test(k)).map(([, p]) => new THREE.Vector3(...(p as [number, number, number]))), d = Math.min(...reach.map(p => B!.distanceToPoint(p))); return d < 0.05 ? null : { say: `it is held by nobody${Number.isFinite(d) ? `, ${n2(d)} m from the nearest hand` : ''}: hold: in the call that makes ${a.o.name}, with ${b.o.name} made before it, puts it there` };
    }
    case 'on': {
      const seat = LIVES.has(a.o) ? bears(a.o) : [], near = new THREE.Box3().copy(B!).expandByScalar(0.06); if (seat.some(([p, by]) => near.containsPoint(p) && tops(b.o, p.x, p.z).some(y => Math.abs(y - p.y) < by))) return null;
      // Who sits is put there by their seat, not by their feet: set on it by the soles they hung in the air over the stool.
      const own = LIVES.has(a.o) ? (a.o as { places?: Record<string, number[]> }).places?.seat : undefined; if (own && own[1] - A.min.y < 0.42 * s.y && !a.at) { const P = (b.o as { places?: Record<string, number[]> }).places?.seat, C = mid(B!), x = P?.[0] ?? Math.max(B!.min.x + 0.12, Math.min(B!.max.x - 0.12, own[0])), z = P?.[2] ?? Math.max(B!.min.z + 0.12, Math.min(B!.max.z - 0.12, own[2])), y = P?.[1] ?? tops(b.o, x, z)[0] ?? tops(b.o, C.x, C.z)[0]; if (y !== undefined) return { say: `they sit ${n2(Math.hypot(x - own[0], y - own[1], z - own[2]))} m from it`, move: new THREE.Vector3(x - own[0], y - own[1], z - own[2]) }; }
      const over = c.x > B!.min.x - 0.02 && c.x < B!.max.x + 0.02 && c.z > B!.min.z - 0.02 && c.z < B!.max.z + 0.02, list = over ? tops(b.o, c.x, c.z) : [], bear = b.at ? list.sort((p, q) => Math.abs(p - b.at!.y) - Math.abs(q - b.at!.y))[0] : list[0]; const shut = !a.at && !b.at && shutIn(a.o, b.o, A, B!, w.eye); if (!shut && (list.some(y => Math.abs(A.min.y - y) < Math.max(0.03, 0.07 * s.y)) || (over && Math.abs(A.min.y - B!.max.y) < 0.02 && s.x > 0.5 * S.x && s.z > 0.5 * S.z))) return null; if (a.at) return over || gap(A, B!) < 0.1 ? null : { say: `it is ${aside(c, B!)}` };
      // Put on top of it, as near as may be to where it is.
      const fit = (v: number, half: number, lo: number, hi: number) => (hi - lo < 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, v))), x = fit(c.x, s.x / 2, B!.min.x, B!.max.x), z = fit(c.z, s.z / 2, B!.min.z, B!.max.z), top = b.at ? tops(b.o, x, z).sort((p, q) => Math.abs(p - b.at!.y) - Math.abs(q - b.at!.y))[0] : tops(b.o, x, z)[0];
      if (shut && top !== undefined && top < B!.min.y + 0.4 * S.y) return { say: `it is shut in it: ${b.o.name} is open on top (without open: it has a lid to stand on)`, move: new THREE.Vector3(x - c.x, B!.max.y - A.min.y + 0.0008, z - c.z), across: true };
      return { say: over && bear !== undefined ? (A.min.y > bear ? `it is ${n2(A.min.y - bear)} m over it` : `it stands ${n2(bear - A.min.y)} m below its top`) : `it is ${aside(c, B!)}`, ...(top !== undefined && Math.min(S.x, S.z) > 0.3 * Math.min(s.x, s.z) ? { move: new THREE.Vector3(x - c.x, top - A.min.y + 0.0008, z - c.z) } : {}) };
    }
    case 'in': return new THREE.Box3().copy(B!).expandByVector(new THREE.Vector3(0.08 * S.x, 0, 0.08 * S.z)).containsPoint(c) || (B!.intersectsBox(A) && gap(A, B!) === 0 && B!.clone().intersect(A).getSize(new THREE.Vector3()).length() > 0.25 * s.length() && Math.min(A.max.y, B!.max.y) - Math.max(A.min.y, B!.min.y) > 0.12 * Math.min(s.y, S.y)) ? null : { say: `it is outside it, ${aside(c, B!)}`, ...(() => { const p = (b.o as { places?: Record<string, number[]> }).places?.inside; /* what is hollow takes in what fits in it */ return Array.isArray(p) && s.x < S.x && s.z < S.z && s.y < 1.15 * S.y ? { move: new THREE.Vector3(p[0] - c.x, p[1] - A.min.y, p[2] - c.z) } : {}; })() };
    case 'at': {
      // Somebody at a wheel, a desk, a piano has it before them, within reach, and not on their lap or behind their back. Nothing else is particular about it.
      const h = a.o.userData.armatureHands as { at: number[] } | undefined; if (!h || a.at) return falseOf({ ...m, how: 'beside' }, a, b, w); const f = THREE.MathUtils.degToRad((a.o.userData.armatureFacing as number | undefined) ?? 0), dx = Math.sin(f), dz = Math.cos(f), [px, , pz] = h.at, nx = Math.max(B!.min.x, Math.min(B!.max.x, px)), nz = Math.max(B!.min.z, Math.min(B!.max.z, pz)), d = Math.hypot(nx - px, nz - pz), before = d > 0.03 ? ((nx - px) * dx + (nz - pz) * dz) / d : ((C.x - px) * dx + (C.z - pz) * dz) / Math.max(1e-6, Math.hypot(C.x - px, C.z - pz)), inside = d < 0.03 && A.max.y > B!.min.y;
      if (!inside && d < 0.5 + 0.25 * s.y && before > 0.25) return null; const deep = (Math.abs(dx) * S.x + Math.abs(dz) * S.z) / 2, reach = 0.2 * Math.min(1.8, Math.max(0.9, s.y)) + 0.04;
      return { say: inside ? `${a.o.name} is in the middle of it` : before <= 0.25 ? `it is not before ${a.o.name}, but ${aside(C, A).replace(/it$/, 'them').replace(/ of it/g, ' of them')}` : `it is ${n2(d)} m away`, move: new THREE.Vector3(C.x - dx * (deep + reach) - px, 0, C.z - dz * (deep + reach) - pz) };
    }
    case 'beside': { const g = gap(A, B!), most = 0.4 + 0.6 * Math.max(long, S.x, S.y, S.z); return g < most ? null : { say: `they are ${n2(g)} m apart` }; }
    case 'against': { const g = gap(A, B!); return g < 0.12 ? null : { say: `they are ${n2(g)} m apart` }; }
    case 'front': case 'behind': { const e = w.eye, da = e ? Math.hypot(e.x - c.x, e.z - c.z) : -c.z, db = e ? Math.hypot(e.x - C.x, e.z - C.z) : -C.z; return (m.how === 'front' ? da < db : da > db) ? null : { say: `it is ${m.how === 'front' ? 'farther from' : 'nearer to'} the viewer than ${b.o.name}, at [${n2(c.x)}, ${n2(c.z)}] (x, z) with ${b.o.name} at [${n2(C.x)}, ${n2(C.z)}]` }; }
    // An animal that sniffs at a thing, eats or drinks of it has its mouth there.
    case 'mouths': { const P = (a.o as { places?: Record<string, number[]> }).places ?? {}, q = P['bill-tip'] ?? P.mouth ?? P.nose; if (!q || !LIVES.has(a.o) || a.o.userData.armatureHands) return null; const far = B!.distanceToPoint(new THREE.Vector3(...(q as [number, number, number]))); return far < 0.05 + 0.08 * long ? null : { say: `its mouth is ${n2(far)} m from it` }; }
    // Coming down on it or lifting off it: over it, and near it.
    case 'lands': { const T = b.at && !/^(?:roof|top|deck|pad|helipad|platform)/i.test(m.b) ? b.at.y : tops(b.o, C.x, C.z)[0] ?? B!.max.y, over = c.x > B!.min.x && c.x < B!.max.x && c.z > B!.min.z && c.z < B!.max.z, up = A.min.y - T; return over && up > -0.02 && up < 1.6 * s.y ? null : { say: over ? `its lowest point is ${n2(up)} m over it` : `it is ${aside(c, B!)}`, move: new THREE.Vector3(over ? 0 : C.x - c.x, T + 0.16 * s.y - A.min.y, over ? 0 : C.z - c.z) }; }
    case 'hangs': { const under = c.x > B!.min.x - 0.1 && c.x < B!.max.x + 0.1 && c.z > B!.min.z - 0.1 && c.z < B!.max.z + 0.1; return under && A.max.y < C.y + 0.5 * S.y && A.max.y > B!.min.y - 1.5 * Math.max(0.4, s.y) ? null : { say: under ? `its top is ${n2(B!.min.y - A.max.y)} m under it` : `it is ${aside(c, B!)}` }; }
    case 'under': case 'over': { const flat = gap(new THREE.Box3(new THREE.Vector3(A.min.x, 0, A.min.z), new THREE.Vector3(A.max.x, 0, A.max.z)), new THREE.Box3(new THREE.Vector3(B!.min.x, 0, B!.min.z), new THREE.Vector3(B!.max.x, 0, B!.max.z))), up = m.how === 'over' ? c.y > C.y : c.y < C.y, lift = m.how === 'over' && !b.at && long < 1.4 * Math.max(S.x, S.y, S.z) ? new THREE.Vector3(flat >= 0.05 ? C.x - c.x : 0, B!.max.y + Math.min(0.3, 0.05 + 0.35 * s.y) - A.min.y, flat >= 0.05 ? C.z - c.z : 0) : undefined; return flat < 0.3 && up ? null : { ...(lift ? { move: lift } : {}), say: flat >= 0.3 ? `it is ${aside(c, B!)}` : `it is ${m.how === 'over' ? 'lower' : 'higher'} than ${b.o.name}` }; }
  }
  return null;
}
