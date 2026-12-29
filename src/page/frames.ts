// A check measures in world space; a program often places things in the space of a group. Where the two
// differ, a move is said in both. And what stands on something that is itself to be moved is told what
// its own move comes to afterwards, so that the two corrections do not undo each other.
import * as THREE from 'three';

const AXES = ['x', 'y', 'z'] as const;
/** A length in a space scaled up by `size`: to a tenth of a millimetre of the world up to 10 cm, to a millimetre beyond. */
const mm = (x: number, size = 1) => { const more = Math.max(0, Math.ceil(Math.log10(size) - 1e-6) - 1); return x < 0.1 ? `${(x * 1000).toFixed(1 + more)} mm` : `${x.toFixed(3 + more)} m`; };
/** Moves smaller than this are not worth saying. */
const LEAST = 5e-5;
const TOL = 1e-4;

/** A move in words, in world axes: "+Y 14.9 mm", or "+X 0.030 m, -Y 5.1 mm". */
export function moveWords(v: THREE.Vector3): string {
  return AXES.flatMap((a, k) => { const x = v.getComponent(k); return Math.abs(x) > LEAST ? [`${x > 0 ? '+' : '-'}${a.toUpperCase()} ${mm(Math.abs(x))}`] : []; }).join(', ');
}

/** What a parent's world matrix does to a direction, apart from leaving it alone; null when it only moves. */
export function changes(world: THREE.Matrix4): 'turned' | 'scaled' | 'turned and scaled' | null {
  const columns = [0, 1, 2].map(k => new THREE.Vector3().setFromMatrixColumn(world, k)), mirrored = world.determinant() < 0;
  const scaled = mirrored || columns.some(c => Math.abs(c.length() - 1) > TOL);
  const turned = columns.some((c, k) => { const u = c.clone().normalize(); return [0, 1, 2].some(j => Math.abs(Math.abs(u.getComponent(j)) - (j === k ? 1 : 0)) > TOL || (j === k && !mirrored && u.getComponent(j) < 0)); });
  return turned && scaled ? 'turned and scaled' : turned ? 'turned' : scaled ? 'scaled' : null;
}

/** A world move as a change of a position given in the space of `world`; null where that space is flat. */
export function localMove(world: THREE.Matrix4, v: THREE.Vector3): THREE.Vector3 | null {
  const m = new THREE.Matrix3().setFromMatrix4(world);
  return Math.abs(m.determinant()) < 1e-12 ? null : v.clone().applyMatrix3(m.invert());
}

/** "position.y -= 10.2 mm", for every axis the move needs in that space. */
export function positionWords(world: THREE.Matrix4, v: THREE.Vector3): string {
  const l = localMove(world, v); if (!l) return '';
  return AXES.flatMap((a, k) => {
    const x = l.getComponent(k), size = new THREE.Vector3().setFromMatrixColumn(world, k).length(); if (Math.abs(x) * size <= LEAST) return [];
    return [`position.${a} ${x > 0 ? '+' : '-'}= ${mm(Math.abs(x), size)}`];
  }).join(', ');
}

/** The space a thing is placed in: its parent's world matrix, and what to call whatever turns or scales it. */
export interface Frame { world: THREE.Matrix4; inside: string; how: string }

/** The frame of what is placed inside `parent`, or null when positions there are world positions but for a shift. */
export function frameOf(parent: THREE.Object3D | null): Frame | null {
  if (!parent) return null;
  const how = changes(parent.matrixWorld); if (!how) return null;
  let by = parent; while (by.parent && !changes(by.matrix)) by = by.parent;
  return { world: parent.matrixWorld.clone(), inside: by.name ? `"${by.name}"` : 'its group', how };
}

/** What follows a move where the thing sits in a turned or scaled group; nothing elsewhere. */
export function frameNote(frame: Frame | null, v: THREE.Vector3): string {
  const said = frame ? positionWords(frame.world, v) : '';
  return said ? ` (in world space; inside ${frame!.inside}, which is ${frame!.how}, that is ${said})` : '';
}

/** The frame a named thing is moved in. `meshes` are those it consists of, for a name that is no object of the scene. */
export function frameFor(scene: THREE.Object3D, id: string, meshes: THREE.Object3D[] = []): Frame | null {
  const hash = id.lastIndexOf('#'), many = hash > 0 ? scene.getObjectByName(id.slice(0, hash)) : undefined;
  if (many && (many as THREE.InstancedMesh).isInstancedMesh) return frameOf(many);
  const o = scene.getObjectByName(id); if (o) return frameOf(o.parent);
  const all = meshes.map(m => frameOf(m.parent)), first = all[0];
  return first && all.every(f => f && f.world.equals(first.world)) ? first : null;
}

/** A move a check has advised. `on` is set when the move is measured against what lies below (a gap, or an overlap with it). */
export interface Advice { key: string; id: string; gate: string; move: THREE.Vector3; on?: string; msg: string }

/** Items that move something, put lowest first among themselves; the others stay where they are. */
export function lowestFirst<T extends { y?: number }>(items: T[]): T[] {
  const sorted = items.filter(i => i.y !== undefined).sort((a, b) => a.y! - b.y!);
  let n = 0; return items.map(i => (i.y === undefined ? i : sorted[n++]));
}

/** The one advised move each thing is taken to make, and what it comes to with what is below it moved as told. */
function settle(advice: Advice[], under: (key: string) => string[]) {
  const chosen = new Map<string, Advice>();
  for (const a of advice) { const had = chosen.get(a.key); if (!had || (!had.on && a.on) || (!had.on === !a.on && a.move.lengthSq() > had.move.lengthSq())) chosen.set(a.key, a); }
  const moverBelow = (a: Advice): Advice | undefined => {
    const seen = new Set([a.key]), edge = a.on ? [a.on] : [];
    for (let i = 0; i < edge.length; i++) {
      const k = edge[i]; if (seen.has(k)) continue; seen.add(k);
      const m = chosen.get(k); if (m) return m;
      edge.push(...under(k));
    }
    return undefined;
  };
  const total = (a: Advice, seen: Set<string>): THREE.Vector3 => {
    seen.add(a.key);
    const b = moverBelow(a);
    return b && !seen.has(b.key) ? total(b, seen).add(a.move) : a.move.clone();
  };
  return { chosen, moverBelow, total };
}

/** For each advised move measured against what is below, where something below is also to move: what the move
 * comes to once that has been made. `under` names what a thing rests on, so that what stands between is passed over. */
export function restack(advice: Advice[], under: (key: string) => string[]): { msg: string; below: Advice; after: THREE.Vector3; move: THREE.Vector3; id: string }[] {
  const { moverBelow, total } = settle(advice, under);
  return advice.flatMap(a => {
    const below = moverBelow(a); if (!below) return [];
    const by = total(below, new Set([a.key]));
    return by.length() > LEAST ? [{ msg: a.msg, id: a.id, move: a.move, below: { ...below, move: by }, after: by.clone().add(a.move) }] : [];
  });
}

/** For each thing to be moved up or down: what stands on it, directly or through others, and has been told nothing,
 * being right where it is. `things` are all there is. */
export function riders(advice: Advice[], under: (key: string) => string[], things: string[]): { msg: string; id: string; rise: THREE.Vector3; names: string[] }[] {
  const { chosen, total } = settle(advice, under);
  return [...chosen.values()].flatMap(a => {
    const y = total(a, new Set()).y; if (Math.abs(y) <= LEAST) return [];
    const carried = new Set([a.key]), names: string[] = [];
    for (const k of carried) for (const t of things) if (!carried.has(t) && !chosen.has(t) && t !== a.on && under(t).includes(k)) { carried.add(t); names.push(t); }
    return names.length ? [{ msg: a.msg, id: a.id, rise: new THREE.Vector3(0, y, 0), names }] : [];
  });
}

/** The sentence added to the message of what has something standing on it. `frameOfName` gives the space each of those is placed in. */
export function riderNote(r: ReturnType<typeof riders>[number], frameOfName: (name: string) => Frame | null): string {
  const names = r.names.slice(0, 3), more = r.names.length - names.length, one = r.names.length === 1;
  const list = more ? `${names.join(', ')} and ${more} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  const notes = names.map(n => ({ n, note: frameNote(frameOfName(n), r.rise) })).filter(q => q.note);
  const framed = one ? notes[0]?.note ?? '' : '', others = one ? '' : notes.map(q => ` (${q.n}: ${q.note.slice(2, -1)})`).join('');
  return `${list} ${one ? 'stands' : 'stand'} on it: unless ${one ? 'its place is' : 'their places are'} worked out from ${r.id}'s, move ${one ? names[0] : 'them'} ${moveWords(r.rise)}${framed} with it${others}.`;
}

/** The sentence added to the message of what stands over something that is to move. */
export function restackNote(s: ReturnType<typeof restack>[number], frame: Frame | null): string {
  const say = (v: THREE.Vector3) => (moveWords(v) ? `${moveWords(v)}${frameNote(frame, v)}` : 'no move');
  return `It stands over ${s.below.id}, which is to move ${moveWords(s.below.move)} (see ${s.below.gate}); after that, ${s.id} needs ${say(s.after)} if it is placed by its own numbers, or ${say(s.move)} if its place is worked out from ${s.below.id}'s.`;
}
