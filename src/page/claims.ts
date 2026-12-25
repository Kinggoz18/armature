// The claims ledger. The program
// states what the result must show and do; each claim is verified by measurement, never by
// reading the code. `responds` clicks change the scene, so each runs in its own fresh page.
import * as THREE from 'three';
import type { Arm } from './arm.ts';
import type { Passes } from './passes.ts';
import type { Facts } from './sense.ts';
import type { MotionSystem } from './motion.ts';

const fail = (msg: string): never => { throw new Error(msg); };
export type Claim =
  | { kind: 'present'; id: string }
  | { kind: 'count'; prefix: string; n: number }
  | { kind: 'visible'; id: string; camera?: string; minFrame: number }
  | { kind: 'state'; path: string; equals?: unknown; min?: number; max?: number }
  | { kind: 'animates'; id: string; channel: string; minRange: number; camera?: string }
  | { kind: 'feature'; name: string }
  | /** What was asked of a part that is to be made, found as it was made (making/index.ts). */ { kind: 'measured'; id: string; text: string; ok: boolean; detail: string }
  | { kind: 'responds'; click: string; camera?: string; state: string; becomes: unknown; changes?: string };
export interface ClaimResult { text: string; ok: boolean; detail: string; pending?: boolean }

export const claimText = (c: Claim): string => {
  switch (c.kind) {
    case 'present': return `present(${c.id})`;
    case 'count': return `count(${c.prefix}, ${c.n})`;
    case 'visible': return `visible(${c.id}${c.camera ? `, ${c.camera}` : ''}, at least ${(c.minFrame * 100).toFixed(1)}% of the frame)`;
    case 'state': return `state(${c.path}${c.equals !== undefined ? ` = ${JSON.stringify(c.equals)}` : ''}${c.min !== undefined ? ` >= ${c.min}` : ''}${c.max !== undefined ? ` <= ${c.max}` : ''})`;
    case 'animates': return `animates(${c.id}, ${c.channel}, range at least ${c.minRange})`;
    case 'feature': return `feature(${c.name})`;
    case 'measured': return c.text;
    case 'responds': return `responds(click ${c.click} -> ${c.state} becomes ${JSON.stringify(c.becomes)}${c.changes ? `, ${c.changes} changes` : ''})`;
  }
};

const only = (where: string, o: unknown, allowed: string[]) => { for (const k of Object.keys((o ?? {}) as object)) if (!allowed.includes(k)) fail(`${where}: unknown option "${k}"; use ${allowed.join(', ')}`); };
const CHANNELS = ['position', 'position.x', 'position.y', 'position.z', 'rotation', 'rotation.x', 'rotation.y', 'rotation.z', 'scale'];

/** The claim(...) builders, the exposed state, click handlers and features of one run. */
export class Ledger {
  readonly claims: Claim[] = [];
  readonly clicks = new Map<THREE.Object3D, (e: { object: THREE.Object3D; point: THREE.Vector3 }) => unknown>();
  readonly features = new Map<string, { enable: () => void; disable: () => void }>();
  state: Record<string, unknown> = {};

  readonly claim = {
    present: (id: string) => { this.claims.push({ kind: 'present', id: String(id) }); },
    count: (prefix: string, n: number) => { if (!Number.isInteger(n) || n < 0) fail('claim.count(prefix, n): n must be a whole number'); this.claims.push({ kind: 'count', prefix: String(prefix), n }); },
    visible: (id: string, o: { camera?: string; shot?: string; minFrame?: number } = {}) => { only('claim.visible', o, ['camera', 'shot', 'minFrame']); if (o.camera && o.shot && o.camera !== o.shot) fail('claim.visible: give camera or shot, not both'); this.claims.push({ kind: 'visible', id: String(id), camera: o.camera ?? o.shot, minFrame: o.minFrame ?? 0.01 }); },
    state: (path: string, o: { equals?: unknown; min?: number; max?: number }) => { only('claim.state', o, ['equals', 'min', 'max']); if (!o || !Object.keys(o).length) fail('claim.state(path, { equals | min | max })'); this.claims.push({ kind: 'state', path: String(path), ...o }); },
    animates: (id: string, o: { channel?: string; minRange?: number; camera?: string } = {}) => {
      only('claim.animates', o, ['channel', 'minRange', 'camera']);
      const channel = o.channel ?? 'position'; if (!CHANNELS.includes(channel)) fail(`claim.animates: channel must be one of ${CHANNELS.join(', ')} (rotation in degrees)`);
      this.claims.push({ kind: 'animates', id: String(id), channel, minRange: o.minRange ?? 0.01, camera: o.camera });
    },
    feature: (name: string) => { this.claims.push({ kind: 'feature', name: String(name) }); },
    responds: (input: { click: string; camera?: string }, expect: { state: string; becomes: unknown; changes?: string }) => {
      only('claim.responds input', input, ['click', 'camera']); only('claim.responds', expect, ['state', 'becomes', 'changes']);
      if (typeof input?.click !== 'string') fail('claim.responds({ click: id }, { state, becomes })');
      if (typeof expect?.state !== 'string' || !('becomes' in expect)) fail('claim.responds(input, { state: "path", becomes: value })');
      this.claims.push({ kind: 'responds', click: input.click, camera: input.camera, state: expect.state, becomes: expect.becomes, changes: expect.changes });
    },
  };

  onClick = (object: THREE.Object3D, handler: (e: { object: THREE.Object3D; point: THREE.Vector3 }) => unknown) => {
    if (!(object instanceof THREE.Object3D)) fail('onClick(object, handler): object must be a part, group or mesh');
    if (typeof handler !== 'function') fail('onClick(object, handler): handler must be a function');
    this.clicks.set(object, handler);
  };
  feature = (name: string, f: { enable: () => void; disable: () => void }) => {
    only(`feature("${name}")`, f, ['enable', 'disable']);
    if (typeof f?.enable !== 'function' || typeof f?.disable !== 'function') fail(`feature("${name}", { enable, disable }): both must be functions`);
    this.features.set(String(name), f);
  };
}

export const getPath = (obj: unknown, path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);

interface Ctx { arm: Arm; passes: Passes; idOf: Map<THREE.Object3D, number>; byId: Map<number, { mesh: THREE.Object3D; instance: number }>; facts: Facts; motion: MotionSystem | null; ledger: Ledger }
const SIZE = 256;
const camOf = (arm: Arm, name?: string) => { const e = name ? arm.cameras.get(name) : arm.cameras.values().next().value; return e?.camera ?? fail(`no camera named ${name}`); };
/** Pixels that differ between two states, counting only those steady within each state. */
/** Pixels that hold still in every render of one state, hold still in every render of the other, and differ between
 * the two. Three renders of each: with two, a mesh that jitters at random could agree with itself by chance in both
 * states, and a dead feature then passed or failed on where the random sequence happened to stand. */
const steadyChange = (as: Uint8Array[], bs: Uint8Array[]) => {
  const diff = (x: Uint8Array, y: Uint8Array, i: number) => Math.abs(x[i] - y[i]) > 2 || Math.abs(x[i + 1] - y[i + 1]) > 2 || Math.abs(x[i + 2] - y[i + 2]) > 2;
  const still = (xs: Uint8Array[], i: number) => { for (let k = 1; k < xs.length; k++) if (diff(xs[0], xs[k], i)) return false; return true; };
  let n = 0; for (let i = 0; i < as[0].length; i += 4) if (still(as, i) && still(bs, i) && diff(as[0], bs[0], i)) n++;
  return n;
};

/** Every claim except `responds`, which the host runs one by one in fresh pages. */
export function checkClaims(c: Ctx): ClaimResult[] {
  const { arm, passes, facts, motion, ledger } = c;
  return ledger.claims.map((cl): ClaimResult => {
    const text = claimText(cl);
    try {
      switch (cl.kind) {
        case 'present': {
          const o = arm.scene.getObjectByName(cl.id);
          if (!o) return { text, ok: false, detail: `no object named ${cl.id}` };
          let shown = true; for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) shown = false;
          let mesh = false; o.traverse(x => { const g = (x as THREE.Mesh).geometry; if (g?.attributes.position?.count >= 3) mesh = true; });
          return !mesh ? { text, ok: false, detail: `${cl.id} has no geometry` } : !shown ? { text, ok: false, detail: `${cl.id} is hidden` } : { text, ok: true, detail: 'in the scene' };
        }
        case 'count': {
          // Objects, not parts: four chairs of five parts each are four.
          const n = new Set(facts.objects.map(o => o.assembly).filter(a => a === cl.prefix || a.startsWith(`${cl.prefix}-`) || a.startsWith(`${cl.prefix}#`))).size;
          return { text, ok: n === cl.n, detail: `${n} found` };
        }
        case 'visible': {
          const view = cl.camera ? facts.views.find(v => v.camera === cl.camera) : facts.views[0];
          if (!view) return { text, ok: false, detail: `no camera named ${cl.camera}` };
          const share = view.objects.filter(o => o.id === cl.id || facts.objects.find(f => f.id === o.id)?.assembly === cl.id).reduce((s, o) => s + o.frameShare, 0);
          return { text, ok: share >= cl.minFrame, detail: `${(share * 100).toFixed(2)}% of camera ${view.camera}'s frame, unoccluded` };
        }
        case 'state': {
          const v = getPath(ledger.state, cl.path);
          const ok = (cl.equals === undefined || JSON.stringify(v) === JSON.stringify(cl.equals)) && (cl.min === undefined || (typeof v === 'number' && v >= cl.min)) && (cl.max === undefined || (typeof v === 'number' && v <= cl.max));
          return { text, ok, detail: `${cl.path} is ${JSON.stringify(v)}` };
        }
        case 'animates': {
          const o = arm.scene.getObjectByName(cl.id); if (!o) return { text, ok: false, detail: `no object named ${cl.id}` };
          if (!motion || !motion.motions.length) return { text, ok: false, detail: 'nothing in the scene is animated (use timeline, animate, bake or mover)' };
          const D = motion.duration(), n = 48, vals: number[][] = [];
          // Rotation about a named axis is the twist of the world quaternion about it, unwrapped across
          // samples: Euler angles capped a 160 degree door swing at 85.6.
          const axis = cl.channel.slice(-1) as 'x' | 'y' | 'z', unit = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
          const quats: THREE.Quaternion[] = [];
          const read = () => { o.updateMatrixWorld(true); const p = o.getWorldPosition(new THREE.Vector3()), q = o.getWorldQuaternion(new THREE.Quaternion()), s = o.getWorldScale(new THREE.Vector3()); quats.push(q); return cl.channel === 'position' ? p.toArray() : cl.channel === 'scale' ? s.toArray() : cl.channel.startsWith('position.') ? [p[axis]] : [THREE.MathUtils.radToDeg(2 * Math.atan2(q.x * unit.x + q.y * unit.y + q.z * unit.z, q.w))]; };
          for (let i = 0; i < n; i++) { motion.renderAt((D * i) / (n - 1)); vals.push(read()); }
          if (cl.channel.startsWith('rotation.')) for (let i = 1; i < n; i++) { while (vals[i][0] - vals[i - 1][0] > 180) vals[i][0] -= 360; while (vals[i][0] - vals[i - 1][0] < -180) vals[i][0] += 360; }
          let best = 0, ia = 0, ib = 0;
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = cl.channel === 'rotation' ? THREE.MathUtils.radToDeg(quats[i].angleTo(quats[j])) : Math.hypot(...vals[i].map((v, k) => v - vals[j][k])); if (d > best) { best = d; ia = i; ib = j; } }
          if (best < cl.minRange) { motion.renderAt(0); return { text, ok: false, detail: `its ${cl.channel} ranges over ${best.toFixed(3)} in ${D.toFixed(2)} s` }; }
          // Pixel motion in the object's region: the ID pass at the two most different times.
          const cam = camOf(arm, cl.camera), ids = new Set<number>(); o.traverse(x => { const v = c.idOf.get(x); if (v) ids.add(v); });
          motion.renderAt((D * ia) / (n - 1)); const A = passes.ids(arm.scene, cam, c.idOf, SIZE);
          motion.renderAt((D * ib) / (n - 1)); const B = passes.ids(arm.scene, cam, c.idOf, SIZE);
          motion.renderAt(0);
          let moved = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i] && (ids.has(A[i]) || ids.has(B[i]))) moved++;
          return moved > 0 ? { text, ok: true, detail: `${cl.channel} ranges over ${best.toFixed(3)}; ${moved} pixels change` } : { text, ok: false, detail: `${cl.channel} ranges over ${best.toFixed(3)}, but no pixel of it changes in the camera's view (hidden or out of frame)` };
        }
        case 'measured': {
          // What is shown has to be what was measured: a part that was made larger or smaller afterwards is not the one that is saved.
          const o = arm.scene.getObjectByName(cl.id), p = arm.made.get(cl.id); if (!cl.ok || !o || !p) return { text, ok: cl.ok, detail: cl.detail }; o.updateWorldMatrix(true, false); const s = new THREE.Vector3().setFromMatrixScale(o.matrixWorld), off = Math.max(...s.toArray().map(v => Math.abs(v - 1)));
          return off > 0.002 ? { text, ok: false, detail: `it was measured and then shown ${s.x.toFixed(2)} times as large; a part keeps the size it was made in: give that in size and build` } : { text, ok: true, detail: cl.detail };
        }
        case 'feature': {
          const f = ledger.features.get(cl.name), o = f ? null : arm.scene.getObjectByName(cl.name);
          if (!f && !o) return { text, ok: false, detail: `no feature or object named ${cl.name}; register it with feature(name, { enable, disable })` };
          // Three renders per state: only pixels steady within each state and different between them
          // count, so a mesh that jitters every frame cannot make a dead feature pass. The scene is
          // left as delivered: a feature that was off stays off.
          const wasVisible = o?.visible;
          const off = () => (f ? f.disable() : (o!.visible = false)), on = () => (f ? f.enable() : (o!.visible = true));
          let most = 0, where = '', deliveredOn = true;
          for (const [name, entry] of arm.cameras) {
            const shot = () => passes.beauty(arm.scene, entry.camera, SIZE).rgba.slice();
            const d = shot();
            on(); const as = [shot(), shot(), shot()];
            off(); const bs = [shot(), shot(), shot()];
            const n = steadyChange(as, bs); if (n > most) { most = n; where = name; }
            if (n > 0 && steadyChange([d], bs) === 0) deliveredOn = false;
          }
          if (o) o.visible = wasVisible!; else if (deliveredOn) on(); else off();
          return most > 0 ? { text, ok: true, detail: `switching it off changes ${most} pixels in camera ${where}` } : { text, ok: false, detail: 'switching it off changes no pixel in any camera: the feature is dead' };
        }
        case 'responds': return { text, ok: true, detail: 'checked in a fresh page', pending: true };
      }
    } catch (e) { return { text, ok: false, detail: `could not be checked: ${String((e as Error).message ?? e).slice(0, 200)}` }; }
  });
}

/** One `responds` claim, run in a page of its own. The click goes to a point inside the target's
 * own visible pixels; the state must not already have the value; after the handler, pending timers
 * get 250 ms and the state is read twice 100 ms apart; and pixels of the target (or of the object
 * named in `changes`) must change. Each of these closed a way a broken click chain passed or a
 * sound one failed. */
export async function respond(c: Omit<Ctx, 'facts'>, index: number): Promise<ClaimResult> {
  const cl = c.ledger.claims.filter(x => x.kind === 'responds')[index] as Extract<Claim, { kind: 'responds' }> | undefined;
  if (!cl) return { text: `responds #${index}`, ok: false, detail: 'no such claim' };
  const text = claimText(cl), { arm, passes, idOf, byId, ledger } = c;
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
  try {
    const target = arm.scene.getObjectByName(cl.click); if (!target) return { text, ok: false, detail: `no object named ${cl.click}` };
    const shows = cl.changes ? arm.scene.getObjectByName(cl.changes) : target; if (!shows) return { text, ok: false, detail: `no object named ${cl.changes}` };
    const cam = camOf(arm, cl.camera); arm.scene.updateMatrixWorld(true);
    const before = getPath(ledger.state, cl.state);
    if (JSON.stringify(before) === JSON.stringify(cl.becomes)) return { text, ok: false, detail: `${cl.state} is already ${JSON.stringify(before)} before the click, so the claim proves nothing; claim the value the click changes it to` };
    const idsOf = (o: THREE.Object3D) => { const s = new Set<number>(); o.traverse(x => { const v = idOf.get(x); if (v) s.add(v); }); return s; };
    const targetIds = idsOf(target), showIds = idsOf(shows);
    const idsBefore = passes.ids(arm.scene, cam, idOf, SIZE), pixBefore = passes.beauty(arm.scene, cam, SIZE).rgba.slice();
    // A point inside the target's visible pixels: the one with the most target pixels around it.
    let best = -1, bx = 0, by = 0;
    for (let y = 2; y < SIZE - 2; y++) for (let x = 2; x < SIZE - 2; x++) {
      if (!targetIds.has(idsBefore[y * SIZE + x])) continue;
      let k = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (targetIds.has(idsBefore[(y + dy) * SIZE + x + dx])) k++;
      if (k > best) { best = k; bx = x; by = y; }
    }
    if (best < 0) {
      const ndc = new THREE.Box3().setFromObject(target).getCenter(new THREE.Vector3()).project(cam);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1) return { text, ok: false, detail: `${cl.click} is outside the camera's frame, so it cannot be clicked` };
      const px = Math.min(SIZE - 1, Math.floor(((ndc.x + 1) / 2) * SIZE)), py = Math.min(SIZE - 1, Math.floor(((1 - ndc.y) / 2) * SIZE)), cover = byId.get(idsBefore[py * SIZE + px])?.mesh;
      return { text, ok: false, detail: cover ? `${cl.click} is hidden behind ${cover.name} from the camera, so a click cannot reach it` : `${cl.click} shows no pixel in the camera's view, so it cannot be clicked` };
    }
    const hit = byId.get(idsBefore[by * SIZE + bx])!.mesh;
    let handler: ((e: { object: THREE.Object3D; point: THREE.Vector3 }) => unknown) | undefined;
    for (let p: THREE.Object3D | null = hit; p && !handler; p = p.parent) handler = ledger.clicks.get(p);
    if (!handler) return { text, ok: false, detail: `nothing handles a click on ${cl.click} or its groups (register onClick on it)` };
    const point = new THREE.Box3().setFromObject(hit).getCenter(new THREE.Vector3());
    try { await handler({ object: hit, point }); } catch (e) { return { text, ok: false, detail: `the click handler threw: ${String((e as Error).message ?? e).slice(0, 160)}` }; }
    await sleep(250);
    const after1 = getPath(ledger.state, cl.state); await sleep(100); const after2 = getPath(ledger.state, cl.state);
    if (JSON.stringify(after1) !== JSON.stringify(cl.becomes) || JSON.stringify(after2) !== JSON.stringify(cl.becomes)) return { text, ok: false, detail: `${cl.state} is ${JSON.stringify(after2)} after the click and 350 ms (was ${JSON.stringify(before)}${JSON.stringify(after1) !== JSON.stringify(after2) ? `; ${JSON.stringify(after1)} at 250 ms` : ''}), expected ${JSON.stringify(cl.becomes)}` };
    arm.scene.updateMatrixWorld(true);
    const idsAfter = passes.ids(arm.scene, cam, idOf, SIZE), pixAfter = passes.beauty(arm.scene, cam, SIZE).rgba;
    let n = 0; for (let i = 0, j = 0; i < idsAfter.length; i++, j += 4) if ((showIds.has(idsBefore[i]) || showIds.has(idsAfter[i])) && (Math.abs(pixBefore[j] - pixAfter[j]) > 2 || Math.abs(pixBefore[j + 1] - pixAfter[j + 1]) > 2 || Math.abs(pixBefore[j + 2] - pixAfter[j + 2]) > 2)) n++;
    const who = cl.changes ?? cl.click;
    return n > 0 ? { text, ok: true, detail: `${cl.state} became ${JSON.stringify(after2)}; ${n} pixels of ${who} changed` } : { text, ok: false, detail: `${cl.state} became ${JSON.stringify(after2)}, but no pixel of ${who} changed on screen (stale view; if the change shows on another object, name it with changes: id)` };
  } catch (e) { return { text, ok: false, detail: `could not be checked: ${String((e as Error).message ?? e).slice(0, 200)}` }; }
}
