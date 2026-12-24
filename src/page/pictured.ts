// What is where in the picture, measured and said in words. A small model that looks at a picture sees that there is an animal in a wood and not
// that the animal takes a tenth of it, or that the thing asked for stands half outside: told in numbers, it puts that right.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Passes } from './passes.ts';
import { COUNTRY, GROWN, LAID, STREWN, wholeOf } from './marks.ts';
import { isBackdropMesh, shown } from './sense.ts';
import { lensAt } from './picture.ts';

export interface Seen { name: string; subject: boolean; /** Shares of the picture: how wide and how high it is, and where its middle is, from the left and from the top. */ wide: number; high: number; x: number; y: number; hidden: number; behind: string | null; cut: string[]; where: string | null; /** From which side it is seen, where it has a front. */ side?: string }
const pc = (v: number): string => `${Math.max(1, Math.round(100 * v))}%`;

export function pictured(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, subject: THREE.Object3D[], shape: number, most = 8): { things: Seen[]; light: { middle: number; dark: number; bright: number; subject: number | null; round: number | null }; lines: string[] } {
  const entry = arm.cameras.values().next().value, c = entry?.camera as THREE.PerspectiveCamera | undefined; if (!c?.isPerspectiveCamera) return { things: [], light: { middle: 0, dark: 0, bright: 0, subject: null, round: null }, lines: [] };
  const w = shape >= 1 ? 192 : Math.max(48, Math.round(192 * shape)), h = Math.max(48, Math.round(w / shape)), was = { aspect: c.aspect, fov: c.fov }; c.aspect = w / h; c.fov = lensAt(c, was.fov, w / h); c.updateProjectionMatrix();
  // Smoke, mist and the light of a lamp hide nothing: one sees through them.
  const veils = [...idOf.keys()].filter(m => m.userData.armatureAir && m.visible);
  try {
    arm.scene.updateMatrixWorld(true); c.updateMatrixWorld(true); for (const m of veils) m.visible = false;
    const main = new Set(subject), top = (m: THREE.Object3D): THREE.Object3D => { const own = wholeOf(m); if (own) return own; let p = m; while (p.parent && p.parent !== arm.scene) p = p.parent; return p; }, meshes = [...idOf.keys()].filter(m => shown(m));
    const things = new Map<THREE.Object3D, THREE.Mesh[]>(), land = (m: THREE.Object3D): boolean => isBackdropMesh(m) || COUNTRY.has(m) || LAID.has(m) || GROWN.has(m) || STREWN.has(m); for (const m of meshes) if (!land(m)) { const t = top(m); if (t.name) things.set(t, [...(things.get(t) ?? []), m as THREE.Mesh]); }
    const full = passes.ids(arm.scene, c, idOf, w, h), of = new Map<number, THREE.Object3D>(); { const list = [...idOf].sort((a, b) => a[1] - b[1]); list.forEach(([m, id], i) => { const n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1; void i; for (let k = 0; k < Math.min(n, 200_000); k++) of.set(id + k, m); }); }
    // A room is no subject: it is round everything, and what stands in it is not to be told that it is small for a picture of the whole.
    const place = [...main].some(t => t.userData.armatureShell), is = (t: THREE.Object3D): boolean => !place && (main.has(t) || [...main].some(q => { for (let p: THREE.Object3D | null = q; p; p = p.parent) if (p === t) return true; return false; })), eye = c.getWorldPosition(new THREE.Vector3());
    const box = (t: THREE.Object3D): THREE.Box3 => { const b = new THREE.Box3(); for (const m of things.get(t)!) b.expandByObject(m); return b; }, seenPx = new Map<THREE.Object3D, number>(); for (const id of full) if (id) { const m = of.get(id); if (m) { const t = top(m); seenPx.set(t, (seenPx.get(t) ?? 0) + 1); } }
    // A room or a street that the viewer stands in is round everything: only what stands in it is told of; and what the room was dressed with by itself is nobody's loss.
    const about = [...things.keys()].filter(t => t.name && box(t).containsPoint(eye)).map(t => `${t.name}-`); for (const t of [...things.keys()]) if ((t.userData.armatureExtra && !is(t)) || (!seenPx.get(t) && t.userData.armatureDescribed === 'setting' && about.some(n => t.name.startsWith(n)))) things.delete(t);
    const list = [...things.keys()].filter(t => !box(t).containsPoint(eye)).sort((a, b) => Number(is(b)) - Number(is(a)) || Number(b.userData.armatureDescribed === 'subject') - Number(a.userData.armatureDescribed === 'subject') || (seenPx.get(b) ?? 0) - (seenPx.get(a) ?? 0)).slice(0, most), out: Seen[] = [], cover = new Uint8Array(w * h);
    const lost = [...things.keys()].filter(t => !list.includes(t) && !seenPx.get(t) && !box(t).containsPoint(eye)).map(t => t.name);
    for (const t of list) {
      const own = new Set<THREE.Object3D>(things.get(t)!), saved = meshes.map(m => [m, m.visible] as const); let alone: Uint32Array; for (const m of meshes) if (!own.has(m)) m.visible = false;
      try { alone = passes.ids(arm.scene, c, new Map([...idOf].filter(([m]) => own.has(m))), w, h); } finally { for (const [m, v] of saved) m.visible = v; }
      let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1, vis = 0, l = 0, r = 0, u = 0, d = 0; const over = new Map<THREE.Object3D, number>();
      for (let i = 0; i < alone.length; i++) { if (!alone[i]) continue; const x = i % w, y = (i / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x === 0) l++; if (x === w - 1) r++; if (y === 0) u++; if (y === h - 1) d++; const m = full[i] ? of.get(full[i]) : undefined, q = m ? top(m) : null; if (q === t) { vis++; if (is(t)) cover[i] = 1; } else if (q) over.set(q, (over.get(q) ?? 0) + 1); }
      if (!n) { const p = box(t).getCenter(new THREE.Vector3()).applyMatrix4(c.matrixWorldInverse); out.push({ name: t.name, subject: is(t), wide: 0, high: 0, x: 0, y: 0, hidden: 0, behind: null, cut: [], where: p.z > 0 ? 'behind the viewer' : Math.abs(p.x) * h > Math.abs(p.y) * w ? (p.x < 0 ? 'past the left edge' : 'past the right edge') : p.y > 0 ? 'above the picture' : 'below the picture' }); continue; }
      const first = [...over].sort((a, b) => b[1] - a[1])[0], edge = (k: number, long: number): boolean => k > 0.02 * long;
      out.push({ name: t.name, subject: is(t), wide: (x1 - x0 + 1) / w, high: (y1 - y0 + 1) / h, x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h, hidden: 1 - vis / n, behind: first && first[1] > 0.04 * n ? first[0].name || null : null, cut: [...(edge(l, h) ? ['left'] : []), ...(edge(r, h) ? ['right'] : []), ...(edge(u, w) ? ['top'] : []), ...(edge(d, w) && !t.userData.armatureCropped ? ['bottom'] : [])], where: null });
    }
    // From which side what has a front is seen: a car asked for as seen from its nose often stands with its tail to the viewer, and nothing about its numbers says so.
    for (const o of out) { const t = [...things.keys()].find(q => q.name === o.name), f = t?.userData.armatureFacing as number | undefined; if (o.where || !t || typeof f !== 'number' || t.userData.armatureDescribed !== 'subject') continue; const c0 = box(t).getCenter(new THREE.Vector3()), s0 = box(t).getSize(new THREE.Vector3()); if (o.high < 0.12) continue; void s0; const to = Math.atan2(eye.x - c0.x, eye.z - c0.z) * 180 / Math.PI, off = ((to - f) % 360 + 540) % 360 - 180, a = Math.abs(off), left = off > 0;
      o.side = a < 22 ? 'from the front' : a < 68 ? `from the front and its ${left ? 'left' : 'right'}` : a < 112 ? `from its ${left ? 'left' : 'right'} side` : a < 158 ? `from behind and its ${left ? 'left' : 'right'}` : 'from behind'; }
    // Hands held out with nothing in them: what somebody is said to do is done with something, and it often hangs beside them in the air.
    const hands: string[] = []; for (const t of [...things.keys()]) {
      const h = t.userData.armatureHands as { free: ('right' | 'left')[]; at: number[] } | undefined, places = (t as THREE.Object3D & { places?: Record<string, number[]> }).places; if (!h || !places || !out.some(o => o.name === t.name && !o.where)) continue; const own = new Set<THREE.Object3D>(things.get(t)!), tall = (places['head-top']?.[1] ?? 1.7) - h.at[1];
      for (const s of h.free) {
        const p = places[`${s}-hand`]; if (!p) continue; const q = new THREE.Vector3(...(p as [number, number, number])), off = Math.hypot(q.x - h.at[0], q.z - h.at[2]); if (off < 0.2 * tall || q.y - h.at[1] < 0.3 * tall) continue;
        const near = meshes.filter(m => !own.has(m) && !(m as THREE.InstancedMesh).isInstancedMesh && !isBackdropMesh(m) && !COUNTRY.has(m)).map(m => { const b = new THREE.Box3().setFromObject(m); return { m: m as THREE.Mesh, d: b.distanceToPoint(q) }; }).filter(x => x.d < 0.7).sort((a, b) => a.d - b.d).slice(0, 6); let best = Infinity, name = '';
        for (const { m } of near) { const P = m.geometry.getAttribute('position'), v = new THREE.Vector3(), a = q.clone().applyMatrix4(m.matrixWorld.clone().invert()), k = m.getWorldScale(new THREE.Vector3()).x, step = Math.max(1, Math.floor(P.count / 9000)); let d = Infinity; for (let i = 0; i < P.count; i += step) d = Math.min(d, v.fromBufferAttribute(P, i).distanceToSquared(a)); d = Math.sqrt(d) * k; const inside = m.geometry.boundingBox?.containsPoint(a); if (inside && d < 0.35) d = Math.min(d, 0.04); if (d < best) { best = d; name = top(m).name || m.name; } }
        if (best > 0.075) hands.push(`${t.name}: the ${s} hand is empty, held out in the air${name ? `; nearest to it is ${name}, ${best.toFixed(2)} m away` : ''} (hold: { ${s}: thing } puts a thing into it)`);
      }
    }
    // How much of the picture is the place and nothing in it: walls and floor, or ground and sky.
    const round = [...things.keys()].find(t => box(t).containsPoint(eye) && !is(t)) ?? [...things.keys()].find(t => box(t).containsPoint(eye)); let empty = 0; for (const id of full) { const m = id ? of.get(id) : undefined; if (!m || isBackdropMesh(m) || COUNTRY.has(m) || LAID.has(m) || (round && top(m) === round)) empty++; }
    const bare = { share: empty / full.length, inside: !!round };
    // Light, as the eye takes it: the middle tone, what is lost in the dark or burnt out, and how the subject stands off from what is round it.
    for (const m of veils) m.visible = true; const px = passes.beauty(arm.scene, c, w, h).rgba, lum = new Float32Array(w * h); for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * px[4 * i] + 0.7152 * px[4 * i + 1] + 0.0722 * px[4 * i + 2]) / 255;
    const sorted = [...lum].sort((a, b) => a - b), mean = (f: (i: number) => boolean): number | null => { let s = 0, k = 0; for (let i = 0; i < lum.length; i++) if (f(i)) { s += lum[i]; k++; } return k > 12 ? s / k : null; };
    const near = (i: number): boolean => { if (cover[i]) return false; const x = i % w, y = (i / w) | 0; for (const [a, b] of [[-7, 0], [7, 0], [0, -7], [0, 7], [-5, -5], [5, -5], [-5, 5], [5, 5]]) { const X = x + a, Y = y + b; if (X >= 0 && X < w && Y >= 0 && Y < h && cover[Y * w + X]) return true; } return false; };
    const light = { middle: sorted[sorted.length >> 1], dark: sorted.filter(v => v < 0.05).length / sorted.length, bright: sorted.filter(v => v > 0.975).length / sorted.length, subject: mean(i => cover[i] === 1), round: mean(near) };
    return { things: out, light, lines: [...told(out, light, bare), ...(lost.length ? [`NOT TO BE SEEN at all: ${lost.slice(0, 8).join(', ')}${lost.length > 8 ? ` and ${lost.length - 8} more` : ''} (behind something, outside the walls or outside the picture)`] : []), ...hands.slice(0, 3)] };
  } finally { for (const m of veils) m.visible = true; c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); }
}

/** Where something stands, in the numbers a program is written in. */
export interface Stood { name: string; /** It is made, and nothing of it is in the picture. */ unseen: boolean; line: string }
/** Where everything stands that somebody described: what was written was moved, set down or made smaller since, and of a thing that nobody sees the picture does not say that it is there. "No straw" is answered with more of it in the same
 * place, unless one is told that it lies inside the barn and where the barn's door is. */
export function standing(arm: Arm, seen: Seen[], most = 10): Stood[] {
  const n = (v: number): string => String(Math.abs(v) < 0.005 ? 0 : Math.abs(v) < 1 ? +v.toFixed(2) : Math.abs(v) < 20 ? +v.toFixed(1) : Math.round(v)), list = arm.scene.children.filter(o => o.name && o.visible && wholeOf(o) === o && !COUNTRY.has(o) && !GROWN.has(o) && !LAID.has(o) && !STREWN.has(o) && !isBackdropMesh(o) && !o.userData.armatureExtra && !o.userData.armatureAir && !o.userData.armatureShell).map(o => { const b = new THREE.Box3().setFromObject(o); return { o, b, s: b.getSize(new THREE.Vector3()), c: b.getCenter(new THREE.Vector3()) }; }).filter(q => !q.b.isEmpty());
  const inPicture = new Map(seen.map(q => [q.name, q])), gone = (name: string): boolean => { const q = inPicture.get(name); return !q || !!q.where || q.hidden > 0.9; }, doors = (o: THREE.Object3D): string[] => { const P = (o as THREE.Object3D & { places?: Record<string, number[]> }).places ?? {}; return ['doorway', 'door', 'entrance', 'mouth', 'opening', 'inside'].filter((k, i, l) => P[k] && !(k !== 'doorway' && l.slice(0, i).some(m => P[m] && /door|entrance/.test(m) && /door|entrance/.test(k)))).slice(0, 2).map(k => `${k} at [${n(P[k][0])}, ${n(P[k][1])}, ${n(P[k][2])}]`); };
  return list.sort((a, b) => Number(gone(b.o.name)) - Number(gone(a.o.name)) || Number(b.o.userData.armatureDescribed === 'subject') - Number(a.o.userData.armatureDescribed === 'subject') || b.s.length() - a.s.length()).slice(0, most).map(({ o, b, s, c }) => {
    const q = inPicture.get(o.name), unseen = gone(o.name), round = unseen ? list.filter(r => r.o !== o && r.s.y > 0.5 * s.y && r.s.x * r.s.z > 1.2 * s.x * s.z && r.b.containsPoint(c)).sort((x, y) => x.s.length() - y.s.length())[0] : undefined, ways = round ? doors(round.o) : [];
    return { name: o.name, unseen, line: `${o.name}: its middle at [${n(c.x)}, ${n(c.z)}]${b.min.y > 0.06 ? `, ${n(b.min.y)} above the ground` : ''}, ${n(s.x)} wide, ${n(s.z)} deep, ${n(s.y)} high${typeof o.userData.armatureFacing === 'number' && Math.abs(o.userData.armatureFacing as number) > 1 ? `, facing ${Math.round(o.userData.armatureFacing as number)}` : ''}${!unseen && doors(o).length ? `; ${doors(o).join(', ')}` : ''}${round ? `; it is INSIDE ${round.o.name}, where nobody sees it${ways.length ? ` (${round.o.name} has its ${ways.join(' and its ')}; its front is at z ${n(round.b.max.z)})` : ` (that reaches to z ${n(round.b.max.z)})`}` : unseen && q?.where ? `; NOT IN THE PICTURE, it is ${q.where}` : unseen && q?.behind ? `; nobody sees it, it is behind ${q.behind}` : unseen ? '; nobody sees it: it is behind something or outside the picture' : ''}` };
  });
}

/** How large what the picture is of came out, by its parts, in metres: how long a neck is beside its body is hard to see in a picture and plain in two numbers. */
export function sizes(subject: THREE.Object3D[]): string[] {
  const n = (v: number): string => String(v < 0.1 ? +v.toFixed(3) : v < 10 ? +v.toFixed(2) : Math.round(v)), of = (s: number[]): string => s.map(n).join(' x '), v = new THREE.Vector3();
  return subject.filter(o => !COUNTRY.has(o) && !GROWN.has(o) && !o.userData.armatureHands && ['thing', 'vehicle', 'building', 'boat', 'aircraft'].includes(String(o.userData.armatureKind))).slice(0, 3).map(o => {
    const parts = ((o.userData.armatureSizes as { id: string; size: number[] }[] | undefined) ?? []).filter(p => Math.max(...p.size) > 0).sort((a, b) => Math.max(...b.size) - Math.max(...a.size)), some = parts.slice(0, 9), whole = new THREE.Box3().setFromObject(o).getSize(v);
    return `${o.name}: ${of([whole.x, whole.y, whole.z])} in all${some.length > 1 ? `; its parts, along their own axes: ${some.map(p => `${p.id} ${of(p.size)}`).join(', ')}${parts.length > some.length ? ` and ${parts.length - some.length} smaller` : ''}` : ''}`;
  });
}

function told(things: Seen[], light: { middle: number; dark: number; bright: number; subject: number | null; round: number | null }, bare: { share: number; inside: boolean }): string[] {
  const lines = things.map(t => {
    if (t.where) return `${t.name}: NOT IN THE PICTURE, it is ${t.where}`;
    const small = t.subject && Math.max(t.wide, t.high) < 0.4;
    return `${t.name}${t.subject ? ' (what photo() is of)' : ''}: ${pc(t.wide)} of the picture's width, ${pc(t.high)} of its height, its middle ${pc(t.x)} across and ${pc(t.y)} down${t.side ? `; seen ${t.side}${/behind/.test(t.side) ? ' (facing: 0 turns its front to the viewer, 35 shows front and side)' : ''}` : ''}${small ? '; SMALL for what the picture is of' : ''}${t.cut.length ? `; cut off at the ${t.cut.join(' and ')}` : ''}${t.hidden > 0.12 ? `; ${pc(t.hidden)} of it hidden${t.behind ? ` behind ${t.behind}` : ''}` : ''}`;
  });
  if (bare.inside ? bare.share > 0.72 : bare.share > 0.86 && !things.some(t => t.subject && Math.max(t.wide, t.high) > 0.5)) lines.push(`BARE: ${pc(bare.share)} of the picture is ${bare.inside ? 'walls, floor and ceiling' : 'ground and sky'} with nothing on it; it needs more of what belongs there, or a closer view`);
  const l: string[] = []; if (light.middle < 0.13) l.push('the picture is very dark'); else if (light.middle < 0.2) l.push('the picture is dark'); if (light.dark > 0.3) l.push(`${pc(light.dark)} of it is lost in black`); if (light.bright > 0.12) l.push(`${pc(light.bright)} of it is burnt out white`);
  if (light.subject !== null && light.round !== null && Math.abs(light.subject - light.round) < 0.045) l.push('the subject is exactly as light as what is behind it and hardly stands off from it');
  return l.length ? [...lines, `light: ${l.join('; ')}`] : lines;
}
