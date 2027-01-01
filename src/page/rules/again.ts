// Somebody made again: described once more under their own name when more is heard of them, in the place they had since.
import * as THREE from 'three';
import { inside } from '../guard.ts';
import { mended, asPoint } from '../mend.ts';
import { drapeAcross, drapeOver } from '../drape.ts';
import { measures, pointOn } from '../touch.ts';
import { restsOn, tops } from '../meant.ts';
import { COUNTRY, HORIZON, LIVES, GROWN, WHOLE } from '../marks.ts';
import { deg } from '../sdk.ts';
import { Moving } from './moving.ts';

/** One that also makes somebody again. */
export class Again extends Moving {
  /** A piece of cloth laid over somebody who lies, or over a thing, along its length: from the chest down, unless it was said from where. */
  protected clothOver(T: THREE.Object3D, B: THREE.Object3D, place: string): boolean {
    if (T.userData.armatureDraped || T.userData.armatureTied || B === T || COUNTRY.has(B) || GROWN.has(B)) return false;
    // Whoever was told to hold it lets go of it first: it lies there, and their hands are on it.
    { const who = T.userData.armatureHeldBy as THREE.Object3D | undefined, had = who && this.askedAs.get(who); if (who && had) { const { hold: _h, doing: _d, ...rest } = had.spec; void [_h, _d]; this.anew(who, had.id, rest); } if (T.userData.armatureHeldBy) return false; } const P = (B as { places?: Record<string, number[]> }).places ?? {}, v = (p?: number[]): THREE.Vector3 | null => (p ? new THREE.Vector3(p[0], p[1], p[2]) : null), box = new THREE.Box3().setFromObject(B), s = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), size = measures(T), alive = LIVES.has(B);
    const head = v(P['head-top'] ?? P.head ?? P.nose), foot = v(P['right-foot'] ?? P.rump ?? P.tail), way = alive && head && foot ? head.clone().sub(foot) : null, flat = !!way && Math.hypot(way.x, way.z) > 1.3 * Math.abs(way.y), low = /\b(?:lap|knees?|legs?|back|shoulders?|head)\b/.test(place); if (alive && !flat && !low) return false;
    // Over the back of one that stands on four legs it lies across, its long way down both sides, and its middle on the middle of the back.
    const its = this.askedAs.get(B), four = flat && its?.call === 'body' && !/\b(?:l(?:ie|ying|aid|ays?)|sleep\w*|asleep|curl\w*|ball|side|rest\w*|sit\w*)\b/i.test(JSON.stringify(its.spec.pose ?? '')), middle = four ? pointOn(B, 'back') ?? mid : null;
    let along: number, at: THREE.Vector3; if (middle && way) { along = Math.atan2(way.x, way.z) + Math.PI / 2; at = middle.clone(); } else if (flat && way) { along = Math.atan2(way.x, way.z); const from = pointOn(B, place || 'chest') ?? mid, d = new THREE.Vector3(Math.sin(along), 0, Math.cos(along)); at = from.clone().addScaledVector(d, 0.05 * way.length() - size[0] / 2); }
    else { const r = alive ? null : this.runs(B); along = r && r.more > 1.35 ? -r.yaw + Math.PI / 2 : deg(Number(B.userData.armatureFacing) || 0); at = (alive ? pointOn(B, place) : null) ?? mid; }
    // What bears them is under the cloth as well, and what stands close by is not.
    const bears = new Set<THREE.Object3D>([B, ...(((B.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).map(o => { let q = o; while (q.parent && !(q.parent as THREE.Scene).isScene) q = q.parent; return q; }))]); for (const o of this.arm.scene.children) if (o !== T && WHOLE.has(o) && !COUNTRY.has(o) && !GROWN.has(o) && !HORIZON.has(o) && !LIVES.has(o) && !o.userData.armatureShell && restsOn(B, o)) bears.add(o); if (alive && !flat) bears.delete(B), bears.add(B); void s;
    const land = this.arm.scene.getObjectByName('land'), floor = (land ? tops(land, at.x, at.z)[0] : undefined) ?? Math.min(0, box.min.y); for (const o of bears) this.rough.get(o)?.(); /* cloth lies on what they really are */ if (middle) drapeAcross(T, [B], { at, along, floor, seed: T.name.length }); else drapeOver(T, [...bears], { at, along, floor, lengthways: true, seed: T.name.length });
    T.userData.armatureDraped = true; T.userData.armatureStays = true; delete T.userData.armatureSetDown; const own = (T as { places?: Record<string, number[]> }).places; if (own) { const b = new THREE.Box3().setFromObject(T), c = b.getCenter(new THREE.Vector3()); for (const k of Object.keys(own)) own[k] = [c.x, b.max.y, c.z]; } T.userData.armatureOn = [B]; for (const o of bears) this.arm.allow.overlap(T, o, 'it lies over it'); this.arm.allow.floating(T, `it lies over ${B.name}`); return true;
  }
  protected roughly(group: THREE.Group, first: THREE.Object3D[], make: () => THREE.Object3D[]): void {
    const list = group.children, whole = (): void => {
      if (!this.rough.delete(group)) return; Object.defineProperty(group, 'children', { value: list, writable: true, enumerable: true, configurable: true }); inside.calls++;
      try { for (const p of first) { this.ids.delete(p.name); this.fixed.delete(p); p.removeFromParent(); (p as THREE.Mesh).geometry.dispose(); } for (const p of make()) { p.removeFromParent(); group.add(p); } group.updateMatrixWorld(true); } finally { inside.calls--; }
    };
    this.rough.set(group, whole); Object.defineProperty(group, 'children', { configurable: true, enumerable: true, get: () => { if (!inside.calls) whole(); return list; }, set: v => { Object.defineProperty(group, 'children', { value: v, writable: true, enumerable: true, configurable: true }); } });
  }
  /** Somebody made again under their own name: the names go with the one who had them, and whatever was said of that one is said of the new one. */
  protected anew(who: THREE.Object3D, id: string, spec: Record<string, unknown>): THREE.Object3D {
    const had0 = this.askedAs.get(who), call = had0?.call ?? 'human', at0 = who.parent, gone: { o: THREE.Object3D; had: { call: string; id: string; spec: Record<string, unknown> } | undefined }[] = [], held = this.arm.scene.children.filter(o => o.userData.armatureHeldBy === who).map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() })); who.traverse(o => { if (o.name) this.ids.delete(o.name); }); who.removeFromParent(); this.rough.delete(who); this.placed?.leaves(who.name); this.askedAs.delete(who); /* what was made for them and is meant by what they are told now stays theirs */ const uses = new Set<THREE.Object3D>(), look = (v: unknown, deep = 0): void => { if ((v as THREE.Object3D | null)?.isObject3D) uses.add(v as THREE.Object3D); else if (v && typeof v === 'object' && deep < 4) for (const x of Object.values(v)) look(x, deep + 1); }; for (const m of ['hold', 'doing', 'on', 'seat', 'reachHead', 'look']) look(spec[m]); const theirs = (this.madeFor.get(who) ?? []).filter(o => uses.has(o)); for (const o of this.madeFor.get(who) ?? []) if (o.parent && !uses.has(o) && !this.arm.scene.children.some(q => q !== who && ((q.userData.armatureOn as THREE.Object3D[] | undefined) ?? []).includes(o))) { gone.push({ o, had: this.askedAs.get(o) }); o.traverse(q => { if (q.name) this.ids.delete(q.name); }); o.removeFromParent(); this.placed?.leaves(o.name); this.askedAs.delete(o); } /* and what was made plain for them, which is made anew or not wanted any more */ for (let i = this.motion.motions.length - 1; i >= 0; i--) if (this.motion.motions[i].objects.includes(who)) this.motion.motions.splice(i, 1); /* what moved the one who was there goes with them */ 
    // What the one who was there had in hand is where it was put again, before anybody takes it up anew.
    const back = new Set(this.arm.scene.children.filter(o => o.userData.armatureHeldBy === who && !LIVES.has(o))); for (const o of this.arm.scene.children) if (back.has(o.userData.armatureGoesWith as THREE.Object3D)) { back.add(o); delete o.userData.armatureGoesWith; }
    for (const o of back) { const was = o.userData.armatureStood as { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; at: Record<string, number[]> } | undefined; delete o.userData.armatureHeldBy; delete o.userData.armatureHeld; if (was) { o.position.copy(was.p); o.quaternion.copy(was.q); o.scale.copy(was.s); o.updateMatrixWorld(true); const P = (o as { places?: Record<string, number[]> }).places; if (P) for (const [k, v] of Object.entries(was.at)) P[k] = [...v]; } }
    const before = new Set(this.arm.scene.children); let next: THREE.Object3D; try { next = (this as unknown as Record<string, (id: string, spec: unknown) => THREE.Object3D>)[call](id, spec); } catch (e) {
      // What was made of them before it stopped is no part of the scene: skin that was never put over its bones stops every picture.
      for (const o of [...this.arm.scene.children]) if (!before.has(o)) { o.traverse(q => { if (q.name) this.ids.delete(q.name); this.fixed.delete(q); }); o.removeFromParent(); }
      // What cannot be made so stays as it was, with what was made for it and what it had in hand: it is not lost.
      if (!at0) throw e; for (const o of [...this.arm.scene.children]) if (o !== who && o.name === who.name) o.removeFromParent(); for (const { o, had } of [{ o: who, had: had0 }, ...gone]) { (o === who ? at0 : this.arm.scene).add(o); o.traverse(q => { if (q.name) this.ids.add(q.name); }); if (had) this.askedAs.set(o, had); } for (const h of held) { h.o.position.copy(h.p); h.o.quaternion.copy(h.q); h.o.scale.copy(h.s); h.o.updateMatrixWorld(true); h.o.userData.armatureHeldBy = who; h.o.userData.armatureHeld = true; } mended(`${id}: it could not be made anew (${(e as Error).message.slice(0, 120)}); it stays as it was`); return who;
    }
    if (this.waits.some(w => w.shell === next)) { this.wake(true); next = this.standsFor.get(next) ?? next; /* it waited for a thing of that name, and there is none */ } if (theirs.length) this.madeFor.set(next, [...(this.madeFor.get(next) ?? []), ...theirs]); this.standsFor.set(who, next); this.nowMeant();
    // A camera that went along with the one who was there goes along with who is there now.
    for (const { camera, of } of this.motion.followed()) if (of === who) { if (Array.isArray(next.userData.armatureWay)) { next.userData.armatureFollowed = true; this.motion.follow(camera, next); } else this.motion.stay(camera); }
    return next;
  }
  /** Made anew, and where it was taken since it was first put down: by itself it would stand where the call put it. */
  protected anewThere(who: THREE.Object3D, id: string, spec: Record<string, unknown>): THREE.Object3D {
    const places = (o: THREE.Object3D): Record<string, number[]> => (o as { places?: Record<string, number[]> }).places ?? {}, was = { ...places(who) }, old = new THREE.Box3().setFromObject(who), d = who.position, p = asPoint(spec.at), /* it is built where it is now: what it looks at and reaches for is told in the world */ there = d.lengthSq() > 1e-8 && (p || spec.at === undefined) ? { ...spec, at: p && p.length === 2 ? [p[0] + d.x, 0, p[1] + d.z] : [(p?.[0] ?? 0) + d.x, (p?.[1] ?? 0) + (Math.abs(d.y) > 0.02 ? d.y : 0), (p?.[2] ?? 0) + d.z] } : spec, next = this.anew(who, id, there), now = places(next), key = ['back', 'rump', 'breast', 'chest'].find(k => was[k] && now[k]), by = key ? new THREE.Vector3(was[key][0] - now[key][0], was[key][1] - now[key][1], was[key][2] - now[key][2]) : old.getCenter(new THREE.Vector3()).sub(new THREE.Box3().setFromObject(next).getCenter(new THREE.Vector3())); if (by.length() > 1e-4) for (const o of this.along(next)) this.carryBy(o, by); return next;
  }
  /** Somebody made again with something changed of what was asked for, to answer what another does with them. */
  protected answers(who: THREE.Object3D, change: Record<string, unknown>): THREE.Object3D {
    const had = this.askedAs.get(who); if (!had || !who.parent || this.answering.has(had.id)) return who; /* two who talk to each other answer once, and not each other for ever */
    const as = (v: unknown): string => (v && typeof v === 'object' ? JSON.stringify(v, (_k, q) => ((q as THREE.Object3D | null)?.isObject3D ? (q as THREE.Object3D).uuid : q)) : String(v)); if (Object.entries(change).every(([k, v]) => as(had.spec[k]) === as(v))) return who; // nothing in it is new
    const spec: Record<string, unknown> = { ...had.spec }, stood = (who.userData.armatureHands as { at?: number[] } | undefined)?.at; if (change.arms !== undefined || change.pose !== undefined || change.at !== undefined) delete spec.doing; for (const [k, v] of Object.entries(change)) if (v === undefined) delete spec[k]; else spec[k] = v; if (change.at === undefined && stood && !/^(sit|kneel)$/.test(String(who.userData.armatureStance ?? ''))) { spec.at = [...stood]; delete spec.on; }
    // What was in a hand that is wanted now goes into the other one.
    const arms = change.arms as Record<string, unknown> | undefined, hold = spec.hold && typeof spec.hold === 'object' && !(spec.hold as THREE.Object3D).isObject3D ? { ...spec.hold as Record<string, unknown> } : null; if (arms && hold) { for (const s of ['right', 'left']) if (arms[s] && hold[s] !== undefined) { const o = s === 'right' ? 'left' : 'right'; if (!arms[o] && hold[o] === undefined) hold[o] = hold[s]; delete hold[s]; } spec.hold = hold; }
    this.answering.add(had.id); try { return this.anew(who, had.id, spec); } finally { this.answering.delete(had.id); }
  }
  private readonly answering = new Set<string>();
  /** What was made plain for somebody because nobody had made it: a tray, a pair of poles, a rope. */
  protected readonly madeFor = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
  protected forNow: THREE.Object3D[] = [];
  /** Who does something with somebody else: that one is made again to answer it, and the two may touch. */
  protected withOne(me: THREE.Object3D, w: { who: THREE.Object3D; change: Record<string, unknown> | null; faced?: boolean }, held: boolean): void {
    const other = w.change ? this.answers(w.who, w.change) : w.who; this.partner.set(me, other); this.partner.set(other, me); if (w.faced) for (const o of [me, other]) o.userData.armaturePair = [me, other];
    this.arm.allow.overlap(other.name || other, me.name, 'they are with one another'); const up = held ? me : w.change?.held ? other : null, by = up === me ? other : me; if (up) { this.arm.allow.floating(up.name || up, 'somebody carries them'); up.userData.armatureOn = [by]; up.userData.armatureHeldBy = by; }
  }
  /** Somebody of whom only a sentence tells that they work: the same person made again in their place, with that to do: { what: 'shape', with: clay, at: wheel }. Whoever has something to do or to hold, or goes somewhere, is left as they are: null. */
  atWork = (who: THREE.Object3D, doing: { what: string; with?: unknown; at?: unknown }): THREE.Object3D | null => {
    const had = this.askedAs.get(who); if (!had || !who.parent || had.spec.doing !== undefined || had.spec.reach !== undefined || had.spec.hold !== undefined || (had.spec.move !== undefined && had.spec.move !== false)) return null;
    const { arms: _arms, spine: _spine, look: _look, ...rest } = had.spec; void _arms; void _spine; void _look; const next = this.anew(who, had.id, { ...rest, doing }); mended(`human "${had.id}": the picture is to show them at work (${doing.what}), and nothing was said of it in the call; they do it now (doing: { what, with, at } says so)`); return next;
  };
}
