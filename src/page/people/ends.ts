// Two at one thing, each with an end of it: a saw drawn to and fro through a trunk, a plank or a sofa carried, a rope pulled both ways, a sheet held out to be
// folded. Where the thing goes, where the two stand and what their hands and backs do follows from how long it is and from how tall they are.
import * as THREE from 'three';
import { add3, clamp, type V3 } from './field.ts';
import type { Body, Change, Together } from './two.ts';

const R = Math.PI / 180, boxOf = (o: THREE.Object3D): THREE.Box3 => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
/** Words for a deed that two do with one thing between them. */
export const SHARED = /^\s*(?:both |together )*(pull|push|draw|saw|carr|lift|hold|drag|haul|heav|fold|stretch|tug|shak|mov|bring|load|unload|hoist|swing|turn|spread)\w*\b/i;
/** What stands on the ground and is sawn: the nearest that can be meant. */
const WOOD = /log|trunk|tree|timber|beam|plank|wood|branch/i;
/** How far forward the back is bent for the hands to come so far before the feet and so high. */
function bendTo(H: number, before: number, high: number, hip = 0.53): number { const arm = 0.33 * H; for (let t = 0; t < 62; t += 2) { const y = hip * H + 0.285 * H * Math.cos(t * R), z = 0.285 * H * Math.sin(t * R); if (Math.hypot(before - z, high - y) < arm) return t; } return 60; }

/** Both of them put at its ends, and the thing between them; null where it is none that two hold. */
export function atEnds(what: string, thing: THREE.Object3D, me: Body, other: Body, scene: THREE.Object3D[], through: THREE.Object3D | null): Together | null {
  const b = boxOf(thing), z = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), t = `${what} ${thing.name}`.toLowerCase(), saw = /\bsaw/.test(t), rope = /\brope|\btug|\bcable|\bchain\b/.test(t), cloth = /sheet\b|blanket|cloth|duvet|banner|flag|curtain|net\b|sail|tarp/.test(t), L = Math.max(z.x, z.z), low = me.at[1]; if (L < 0.7 && !saw) return null;
  // Its long way as it lies now, and in its own frame, which is turned with it.
  const now = new THREE.Vector3(z.x >= z.z ? 1 : 0, 0, z.x >= z.z ? 0 : 1), own = now.clone().applyQuaternion(thing.getWorldQuaternion(new THREE.Quaternion()).invert()), ownX = Math.abs(own.x) > Math.abs(own.z); let way: V3 = [now.x, 0, now.z], mid: V3, y: number; const small = Math.min(me.H, other.H);
  if (saw) {
    // Square through what is sawn, a third of the way down it; through a standing tree at the height of the knee.
    const near = (o: THREE.Object3D): number => boxOf(o).getCenter(new THREE.Vector3()).distanceTo(c), U = through ?? scene.filter(o => o !== thing && o.visible && WOOD.test(o.name) && !o.userData.armatureHands).sort((p, q) => near(p) - near(q))[0] ?? null, ub = U ? boxOf(U) : null, us = ub?.getSize(new THREE.Vector3()), uc = ub?.getCenter(new THREE.Vector3()), up = !!us && us.y > 1.6;
    if (ub && us && uc) { way = up ? [1, 0, 0] : us.x >= us.z ? [0, 0, 1] : [1, 0, 0]; mid = [uc.x, up ? low + 0.5 : ub.max.y - 0.3 * us.y, uc.z]; } else mid = [c.x, low + 0.36 * small, c.z]; y = mid[1] - low + 0.03;
  } else if (rope) { y = 0.53 * small; mid = [c.x, low + y, c.z]; if (Math.abs(way[2]) > 0.7) way = [1, 0, 0]; }
  else { const flat = z.y < 0.22; y = (cloth ? 0.62 : 0.42) * small; mid = [c.x, low + y + (flat ? 0 : z.y / 2 - 0.02), c.z]; }
  // Each at the end that is nearer to where they were put; they face each other over it.
  const side = (me.at[0] - mid[0]) * way[0] + (me.at[2] - mid[2]) * way[2] - ((other.at[0] - mid[0]) * way[0] + (other.at[2] - mid[2]) * way[2]), e = side < 0 ? -1 : 1, half = rope ? clamp(L / 2 - 0.2, 0.75 * small, 1.35) : L / 2, wide = Math.min(z.x, z.z), aside = saw || rope ? 0.02 : clamp(wide / 2 - 0.05, 0.07 * small, cloth ? 0.42 * small : 0.17 * small);
  const one = (B: Body, s: number, pulls: boolean): Change => {
    const out: V3 = [way[0] * s, 0, way[2] * s], facing = Math.atan2(-out[0], -out[2]) / R, left: V3 = [Math.cos(facing * R), 0, -Math.sin(facing * R)], hand = add3(add3([mid[0], low + y, mid[2]], out, half - (rope ? 0 : 0.03)), [0, 1, 0], 0), before = saw ? (pulls ? 0.2 : 0.27) * B.H : rope ? 0.3 * B.H : cloth ? 0.3 * B.H : 0.2 * B.H, feet = add3([mid[0], low, mid[2]], out, half + before), deep = saw && y < 0.34 * B.H, bend = rope ? 6 : Math.max(3, bendTo(B.H, before, y, deep ? 0.37 : 0.53) - (deep ? 24 : 0));
    const grip = (k: 1 | -1): Change => { const at = rope ? add3(hand, out, k > 0 ? 0.0 : 0.16 * B.H) : add3(hand, left, k * aside); return saw ? { to: add3(at, [0, 1, 0], k * 0.035), thing: { r: 0.016, way: [0, 1, 0] }, hand: 'grip' } : rope ? { to: at, thing: { r: 0.018, way: [-out[0], 0, -out[2]] }, hand: 'grip' } : cloth ? { to: at, thing: { r: 0.008, way: [-out[0], 0, -out[2]] }, hand: 'grip' } : { lies: { at: add3(at, [0, 1, 0], -0.012), fingers: [-out[0] * 0.95, 0.1, -out[2] * 0.95], palm: [0, 1, 0], elbow: [0.45, -0.7, -0.5] }, hand: 'cup' }; };
    return { at: feet, facing, pose: 'stand', arms: { right: grip(-1), left: grip(1) }, spine: { bend }, legs: undefined, head: undefined, look: saw ? [mid[0], mid[1], mid[2]] : [mid[0] - out[0] * (half + 0.4), low + 0.85 * small, mid[2] - out[2] * (half + 0.4)], hold: undefined, doing: undefined, expression: saw || rope || z.y * L * wide > 0.12 ? 'effort' : undefined,
      feat: rope ? { carriage: { tip: -4, knee: 34, feet: [{ z: 0.2, x: 0.07, out: 24 }, { z: 0.34, x: 0.07, out: 10 }] }, whole: { pitch: -19, lift: 0 } } : { carriage: { tip: saw ? (deep ? 26 : pulls ? 10 : 22) : 6, knee: saw ? (deep ? 84 : 40) : 22, feet: [{ z: -0.2, x: 0.08, out: 40, ...(deep ? { heel: 30 } : {}) }, { z: 0.13, x: 0.08, out: 14 }] } } };
  };
  const mine = one(me, e, true), theirs = one(other, -e, false), H = me.H, a = -(mine.facing as number) * R, f = mine.at as V3, dx = mid[0] - f[0], dz = mid[2] - f[2], local: V3 = [(dx * Math.cos(a) + dz * Math.sin(a)) / H, (mid[1] - f[1]) / H, (-dx * Math.sin(a) + dz * Math.cos(a)) / H]; void ownX;
  mine.carries = [{ thing, at: local, centre: true, y: [0, 1, 0], z: ownX ? [1, 0, 0] : [0, 0, 1] }]; return { mine, theirs };
}
