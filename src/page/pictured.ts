// What is where in the picture, measured and said in words. A small model that looks at a picture sees that there is an animal in a wood and not
// that the animal takes a tenth of it, or that the thing asked for stands half outside: told in numbers, it puts that right.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Passes } from './passes.ts';
import { COUNTRY, GROWN, LAID, STREWN, wholeOf } from './marks.ts';
import { isBackdropMesh, shown } from './sense.ts';
import { lensAt } from './picture.ts';

export interface Seen { name: string; subject: boolean; /** Shares of the picture: how wide and how high it is, and where its middle is, from the left and from the top. */ wide: number; high: number; x: number; y: number; hidden: number; behind: string | null; cut: string[]; where: string | null }
const pc = (v: number): string => `${Math.max(1, Math.round(100 * v))}%`;

export function pictured(arm: Arm, passes: Passes, idOf: Map<THREE.Object3D, number>, subject: THREE.Object3D[], shape: number, most = 8): { things: Seen[]; light: { middle: number; dark: number; bright: number; subject: number | null; round: number | null }; lines: string[] } {
  const entry = arm.cameras.values().next().value, c = entry?.camera as THREE.PerspectiveCamera | undefined; if (!c?.isPerspectiveCamera) return { things: [], light: { middle: 0, dark: 0, bright: 0, subject: null, round: null }, lines: [] };
  const w = shape >= 1 ? 192 : Math.max(48, Math.round(192 * shape)), h = Math.max(48, Math.round(w / shape)), was = { aspect: c.aspect, fov: c.fov }; c.aspect = w / h; c.fov = lensAt(c, was.fov, w / h); c.updateProjectionMatrix();
  try {
    arm.scene.updateMatrixWorld(true); c.updateMatrixWorld(true);
    const main = new Set(subject), top = (m: THREE.Object3D): THREE.Object3D => { const own = wholeOf(m); if (own) return own; let p = m; while (p.parent && p.parent !== arm.scene) p = p.parent; return p; }, meshes = [...idOf.keys()].filter(m => shown(m));
    const things = new Map<THREE.Object3D, THREE.Mesh[]>(), land = (m: THREE.Object3D): boolean => isBackdropMesh(m) || COUNTRY.has(m) || LAID.has(m) || GROWN.has(m) || STREWN.has(m); for (const m of meshes) if (!land(m)) { const t = top(m); if (t.name) things.set(t, [...(things.get(t) ?? []), m as THREE.Mesh]); }
    const full = passes.ids(arm.scene, c, idOf, w, h), of = new Map<number, THREE.Object3D>(); { const list = [...idOf].sort((a, b) => a[1] - b[1]); list.forEach(([m, id], i) => { const n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1; void i; for (let k = 0; k < Math.min(n, 200_000); k++) of.set(id + k, m); }); }
    const is = (t: THREE.Object3D): boolean => main.has(t) || [...main].some(q => { for (let p: THREE.Object3D | null = q; p; p = p.parent) if (p === t) return true; return false; }), eye = c.getWorldPosition(new THREE.Vector3());
    const box = (t: THREE.Object3D): THREE.Box3 => { const b = new THREE.Box3(); for (const m of things.get(t)!) b.expandByObject(m); return b; }, seenPx = new Map<THREE.Object3D, number>(); for (const id of full) if (id) { const m = of.get(id); if (m) { const t = top(m); seenPx.set(t, (seenPx.get(t) ?? 0) + 1); } }
    // A room or a street that the viewer stands in is round everything: only what stands in it is told of.
    const list = [...things.keys()].filter(t => !box(t).containsPoint(eye)).sort((a, b) => Number(is(b)) - Number(is(a)) || Number(b.userData.armatureDescribed === 'subject') - Number(a.userData.armatureDescribed === 'subject') || (seenPx.get(b) ?? 0) - (seenPx.get(a) ?? 0)).slice(0, most), out: Seen[] = [], cover = new Uint8Array(w * h);
    for (const t of list) {
      const own = new Set<THREE.Object3D>(things.get(t)!), saved = meshes.map(m => [m, m.visible] as const); let alone: Uint32Array; for (const m of meshes) if (!own.has(m)) m.visible = false;
      try { alone = passes.ids(arm.scene, c, new Map([...idOf].filter(([m]) => own.has(m))), w, h); } finally { for (const [m, v] of saved) m.visible = v; }
      let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1, vis = 0, l = 0, r = 0, u = 0, d = 0; const over = new Map<THREE.Object3D, number>();
      for (let i = 0; i < alone.length; i++) { if (!alone[i]) continue; const x = i % w, y = (i / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x === 0) l++; if (x === w - 1) r++; if (y === 0) u++; if (y === h - 1) d++; const m = full[i] ? of.get(full[i]) : undefined, q = m ? top(m) : null; if (q === t) { vis++; if (is(t)) cover[i] = 1; } else if (q) over.set(q, (over.get(q) ?? 0) + 1); }
      if (!n) { const p = box(t).getCenter(new THREE.Vector3()).applyMatrix4(c.matrixWorldInverse); out.push({ name: t.name, subject: is(t), wide: 0, high: 0, x: 0, y: 0, hidden: 0, behind: null, cut: [], where: p.z > 0 ? 'behind the viewer' : Math.abs(p.x) * h > Math.abs(p.y) * w ? (p.x < 0 ? 'past the left edge' : 'past the right edge') : p.y > 0 ? 'above the picture' : 'below the picture' }); continue; }
      const first = [...over].sort((a, b) => b[1] - a[1])[0], edge = (k: number, long: number): boolean => k > 0.02 * long;
      out.push({ name: t.name, subject: is(t), wide: (x1 - x0 + 1) / w, high: (y1 - y0 + 1) / h, x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h, hidden: 1 - vis / n, behind: first && first[1] > 0.04 * n ? first[0].name || null : null, cut: [...(edge(l, h) ? ['left'] : []), ...(edge(r, h) ? ['right'] : []), ...(edge(u, w) ? ['top'] : []), ...(edge(d, w) && !t.userData.armatureCropped ? ['bottom'] : [])], where: null });
    }
    // How much of the picture is the place and nothing in it: walls and floor, or ground and sky.
    const round = [...things.keys()].find(t => box(t).containsPoint(eye) && !is(t)) ?? [...things.keys()].find(t => box(t).containsPoint(eye)); let empty = 0; for (const id of full) { const m = id ? of.get(id) : undefined; if (!m || isBackdropMesh(m) || COUNTRY.has(m) || LAID.has(m) || (round && top(m) === round)) empty++; }
    const bare = { share: empty / full.length, inside: !!round };
    // Light, as the eye takes it: the middle tone, what is lost in the dark or burnt out, and how the subject stands off from what is round it.
    const px = passes.beauty(arm.scene, c, w, h).rgba, lum = new Float32Array(w * h); for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * px[4 * i] + 0.7152 * px[4 * i + 1] + 0.0722 * px[4 * i + 2]) / 255;
    const sorted = [...lum].sort((a, b) => a - b), mean = (f: (i: number) => boolean): number | null => { let s = 0, k = 0; for (let i = 0; i < lum.length; i++) if (f(i)) { s += lum[i]; k++; } return k > 12 ? s / k : null; };
    const near = (i: number): boolean => { if (cover[i]) return false; const x = i % w, y = (i / w) | 0; for (const [a, b] of [[-7, 0], [7, 0], [0, -7], [0, 7], [-5, -5], [5, -5], [-5, 5], [5, 5]]) { const X = x + a, Y = y + b; if (X >= 0 && X < w && Y >= 0 && Y < h && cover[Y * w + X]) return true; } return false; };
    const light = { middle: sorted[sorted.length >> 1], dark: sorted.filter(v => v < 0.05).length / sorted.length, bright: sorted.filter(v => v > 0.975).length / sorted.length, subject: mean(i => cover[i] === 1), round: mean(near) };
    return { things: out, light, lines: told(out, light, bare) };
  } finally { c.aspect = was.aspect; c.fov = was.fov; c.updateProjectionMatrix(); }
}

function told(things: Seen[], light: { middle: number; dark: number; bright: number; subject: number | null; round: number | null }, bare: { share: number; inside: boolean }): string[] {
  const lines = things.map(t => {
    if (t.where) return `${t.name}: NOT IN THE PICTURE, it is ${t.where}`;
    const small = t.subject && Math.max(t.wide, t.high) < 0.4;
    return `${t.name}${t.subject ? ' (what photo() is of)' : ''}: ${pc(t.wide)} of the picture's width, ${pc(t.high)} of its height, its middle ${pc(t.x)} across and ${pc(t.y)} down${small ? '; SMALL for what the picture is of' : ''}${t.cut.length ? `; cut off at the ${t.cut.join(' and ')}` : ''}${t.hidden > 0.12 ? `; ${pc(t.hidden)} of it hidden${t.behind ? ` behind ${t.behind}` : ''}` : ''}`;
  });
  if (bare.inside ? bare.share > 0.72 : bare.share > 0.86 && !things.some(t => t.subject && Math.max(t.wide, t.high) > 0.5)) lines.push(`BARE: ${pc(bare.share)} of the picture is ${bare.inside ? 'walls, floor and ceiling' : 'ground and sky'} with nothing on it; it needs more of what belongs there, or a closer view`);
  const l: string[] = []; if (light.middle < 0.13) l.push('the picture is very dark'); else if (light.middle < 0.2) l.push('the picture is dark'); if (light.dark > 0.3) l.push(`${pc(light.dark)} of it is lost in black`); if (light.bright > 0.12) l.push(`${pc(light.bright)} of it is burnt out white`);
  if (light.subject !== null && light.round !== null && Math.abs(light.subject - light.round) < 0.045) l.push('the subject is exactly as light as what is behind it and hardly stands off from it');
  return l.length ? [...lines, `light: ${l.join('; ')}`] : lines;
}
