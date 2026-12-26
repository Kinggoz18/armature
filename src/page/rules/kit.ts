// The kit with everything in it: what a program gets as arm.sdk in the harness, and an exported page whose scene was described. Here the calls are put together, and
// here the plain kit and its searching find what they leave open.
import { isFigure } from '../figured.ts';
import * as THREE from 'three';
import type { Arm } from '../arm.ts';
import { mended, hued } from '../mend.ts';
import type { Develop } from '../darkroom.ts';
import { isBones } from '../people/index.ts';
import { LIVES } from '../marks.ts';
import { aside } from '../used.ts';
import { calm } from '../wind.ts';
import { fitOutdoor } from '../outdoor.ts';
import { normalId } from '../sdk.ts';
import { Told } from './told.ts';
import { madeAs } from './calls.ts';
import { noted } from '../used.ts';
import { LIGHT, RULES, SMOKES } from '../../shared/calls.ts';

/** The whole kit, bound to one run. */
export class Kit extends Told {
  constructor(arm: Arm) {
    super(arm);
    calm();
    // Whatever lives can also be made: of bronze, of oak, of painted wood (figured.ts).
    for (const k of ['body', 'bird', 'fish', 'insect', 'human'] as const) { const alive = this[k] as unknown as (id: string, spec: Record<string, unknown>) => THREE.Group; (this as unknown as Record<string, unknown>)[k] = (id: string, spec: Record<string, unknown> = {}) => (spec && typeof spec === 'object' && !((k === 'human' || k === 'body') && madeAs(String(id), spec, k === 'human')) && !(k === 'human' && isBones(String(id), spec)) && (isFigure(spec.made) || (typeof spec.material === 'string' && isFigure(spec.material))) ? this.figureOf(k, alive, id, spec) : k === 'human' ? alive(id, spec) : (made => { if (made?.isObject3D && spec && typeof spec === 'object' && !this.askedAs.has(made) /* the call that took it over has said how it was asked */) this.askedAs.set(made, { call: k, id: String(id), spec: { ...spec } }); return made; })(alive(id, spec))); }
    // Whatever describes a thing takes its colours as numbers too.
    // The kinds of smoke() called by their own names, `fire('hearth', { at })`, and look.indoor(): what they mean is plain, and a program that stopped at them cost a whole reply.
    for (const kind of SMOKES) if (!(kind in this)) Object.defineProperty(this, kind, { enumerable: false, configurable: true, value: (a: unknown, b: unknown) => { let id = typeof a === 'string' ? a : kind; for (let k = 2; typeof a !== 'string' && this.ids.has(id); k++) id = `${kind}-${k}`; const g = (typeof a === 'string' ? b : a) as Record<string, unknown> | undefined; mended(`${kind}() is smoke('${id}', { kind: '${kind}', ... })`); return this.smoke(id, { ...(g && typeof g === 'object' ? g : {}), kind } as never); } });
    for (const n of ['indoor', 'indoors', 'interior', 'inside', 'room']) if (!(n in this.look)) Object.defineProperty(this.look, n, { enumerable: false, configurable: true, value: () => { this.insideSaid = true; mended(`look.${n}() is not needed: a room() brings the light of its windows and lamps`); } });
    const own = this as unknown as Record<string, (...a: unknown[]) => unknown>; for (const n of ['body', 'human', 'bird', 'fish', 'insect', 'land', 'trees', 'plants', 'rocks', 'branch', 'flower', 'building', 'street', 'fence', 'way', 'room', 'seat', 'table', 'shelf', 'bed', 'lamp', 'rug', 'hanging', 'potted', 'vehicle', 'boat', 'aircraft', 'thing', 'smoke']) { const f = own[n]; if (typeof f === 'function') own[n] = (...a) => {
      if (this.arm.goes) a = this.goingToo(n, a);
      if (n === 'thing') { const world = this.asWorld(a[0], hued(a[1])); if (world) return world; }
      const l = a.map(x => hued(x)), lies = this.liesOn(n, l), make = (): unknown => { const q = l.map(x => this.real(x)); q[1] = this.level(n, String(q[0]), this.called(q[1])); if (n === 'street' || n === 'way' || n === 'land') { const i = n === 'land' ? 0 : 1; q[i] = this.wetIn(q[i]); if (n === 'land') this.coverSaid = ((q[0] as { cover?: unknown } | undefined)?.cover as unknown[] | undefined) ?? []; } if (n === 'human') q[1] = this.handed(String(q[0]), q[1]); if (n === 'thing') q[1] = this.onOther(String(q[0]), q[1]); if (['thing', 'body', 'human', 'vehicle'].includes(n)) q[1] = this.upon(n, String(q[0]), q[1]); else if (n === 'bird' || n === 'insect') q[1] = this.perched(q[1]); q[1] = this.across(n, q[1]); const on = n === 'thing' && q[1] && typeof q[1] === 'object' ? (l[1] as { on?: unknown })?.on : null, who = typeof on === 'string' && /(bill|beak|mouth|jaws?|teeth|paws?|claws?|talons?)\s*$/i.test(on) ? this.whose(on)?.o ?? null : null, had = new Set(this.arm.scene.children), made = f(...q); for (const c of this.arm.scene.children) if (!had.has(c)) c.userData.armatureKind ??= n;   // by which call it was made
      { /* on whom it was put, for as long as that one goes about */ const o1 = l[1] && typeof l[1] === 'object' ? (l[1] as { on?: unknown }).on : undefined, bears = o1 === undefined || who ? null : this.beast(o1) ?? (typeof o1 === 'string' ? this.beast(this.whose(o1)?.o) : null); if (bears && made instanceof THREE.Object3D && made !== bears) made.userData.armatureOnto = bears; }
        if (made instanceof THREE.Object3D && q[1] && typeof (q[1] as { kind?: unknown }).kind === 'string') made.userData.armatureSays = (q[1] as { kind: string }).kind;   // and what it was said to be
        if (lies && made instanceof THREE.Object3D) { void this.nature; made.userData.armatureLies = lies; const ivy = lies.find(q => q.kind === 'ivy'); if (ivy && ivy.amount > 0) { const b = new THREE.Box3().setFromObject(made); this.plants(`${normalId(String(l[0]))}-ivy`, { form: 'vine', on: made as never, color: '#31522a', leafSize: 0.07, height: Math.max(0.2, (b.max.y - b.min.y) * (0.45 + 0.6 * ivy.amount)), density: 0.3 + 0.6 * ivy.amount }); } }
        if ((n === 'thing' || n === 'vehicle') && !who) this.foot(made, l[1], q[1]);
        if (who && LIVES.has(who) && !who.userData.armatureHands && made instanceof THREE.Object3D) this.takes(who, made, /(paws?|claws?|talons?)\s*$/i.test(on as string) ? 'hold' : 'mouth'); return made; }, need = this.missing(n, l[1]);
      if (need.length) { this.kinds.add(n); const shell = Object.assign(new THREE.Group(), { places: new Proxy({} as Record<string, number[]>, { get: (o, k) => (typeof k === 'string' ? [0, 1, 0] : Reflect.get(o, k)) }) }); shell.name = normalId(String(l[0])); this.waits.push({ shell, need, call: n, spec: l[1], make }); return shell; }
      this.kinds.add(n); const made = make(); if (['vehicle', 'boat', 'aircraft'].includes(n) && made instanceof THREE.Object3D) made.userData.armatureCarries = true; if (this.waits.length) this.wake(); return made;
    }; }
    // What a scene goes through of all this is noted (used.ts): an exported page of one that goes through none of it has the plain kit.
    for (const n of [...RULES, 'sweep']) own[n] = noted(`rules/${n}`, own[n]); const light = this.look as unknown as typeof own; for (const n of LIGHT) light[n] = noted(`rules/look.${n}`, light[n]);
  }

  // ---------- where the kit and its searching wait for the rules (sdk.ts, search.ts) ----------
  override get geoUsed(): boolean { return super.geoUsed || !!this.placed; }
  protected override walls(): Develop['room'] { return this.placed?.walls() ?? this.natureInstance?.inside() ?? null; }
  protected override onLand(): boolean { return !!this.natureInstance?.landed; }
  protected override laidOut(): void {
    this.opened(); this.layBed(); this.launch(); if (this.natureInstance) { this.natureInstance.settle(this.shots.find(s => typeof s.from?.side === 'number')?.from?.side as number | undefined); for (const s of this.shots) if (s.subject) s.subject = this.natureInstance.subjects(s.subject, s); this.erupts(); } this.leaves1();
    this.feelAgain();
    // Where a scene is described, what was put together from plain shapes in it is told the call that makes it whole, even if no such call was made yet.
    // A page that was handed over has nobody to tell, and may not carry that part of the kit.
    (this.placed ?? (this.arm.hands && !this.frozen && this.describes() ? aside(() => this.places) : null))?.settle();
    if (this.outdoor) fitOutdoor(this.arm, this.outdoor);
  }
  /** Who goes over the land feels it once more when it lies otherwise than before; and a camera that goes along with one of them goes up or down with where they set out from, or it would look at the ground they stood on until then. */
  private feelAgain(framed = false): void {
    if (!this.feels.length) return; const land = this.arm.scene.getObjectByName('land') as THREE.Mesh | undefined; if (!land?.geometry || land.geometry === this.feltOn) return; this.feltOn = land.geometry;
    const start = (o: THREE.Object3D): number => (o.userData.armatureTurns as THREE.Vector3[] | undefined)?.[0]?.y ?? 0, seen = framed ? this.motion.followed().map(({ camera, of }) => ({ camera, of, y: start(of) })) : []; for (const f of this.feels) f();
    for (const { camera, of, y } of seen) { const by = start(of) - y; if (Math.abs(by) > 0.004) { camera.position.y += by; camera.updateMatrixWorld(true); } }
  }
  /** A valley or a cliff turns to where it is seen from: the first shot is looked for again in the land as it then lies. */
  protected override turned(camera: THREE.PerspectiveCamera, again: () => void): void { if (this.natureInstance?.turn(camera)) { this.feelAgain(); again(); } if (this.meetsEyes(camera)) again(); }
  protected override shotsStand(): void {
    this.byTheSmall();
    // The town round a paved place is laid when it is known where the picture is taken from: laid before, it stood in the way, and the camera went round it into one of its houses.
    this.placed?.beyond();
  }
  protected override inView(): void { this.runDown(); this.snowsHere(); if (this.natureInstance) { this.natureInstance.grow(); this.feelAgain(true); /* a herd is far enough away */ if (this.touchesDown.length <= 12) for (const t of this.touchesDown.splice(0)) if (t.group.parent) t.down(); } this.skies(); this.wetGround(); }
}
