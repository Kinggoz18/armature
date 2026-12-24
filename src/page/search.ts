// The searching: parameters, cameras, the light and the exposure are looked for on the pixels of the live scene. The harness does that; an exported page has what was
// found in its record (Frozen in sdk.ts) and replays it, so a page of plain parts goes without this file (src/host/export.ts).
import * as THREE from 'three';
import { Meter, meshesUnder } from './meter.ts';
import { solveShot, subjectOf, subjectLabel, measureShot, type ShotSpec, type ShotTerms } from './shot.ts';
import { placeRig, balanceRig, solveExposure, relieveClipping, type ExposureSpec, type ExposureView } from './light.ts';
import { solveParams, sweep, viewMetric, type MetricSpec } from './params.ts';
import { liveRelations } from './solve.ts';
import { fitStudio } from './studio.ts';
import { fitOutdoor } from './outdoor.ts';
import { Kit, fail } from './sdk.ts';

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The kit, with what looks for the values a program leaves open. */
export class Searching extends Kit {
  /** Parameters, shots, rigs and exposure, each looked for on the live scene. */
  protected override search(pendingOnly: boolean, budget?: number): string[] {
    const done: string[] = [];
    if (this.params.length && (!pendingOnly || !this.paramsSolved)) {
      const r = solveParams(this.arm, this.meter, this.params, this.objectives, this.joints, budget);
      this.paramLines = r.lines; this.paramsSolved = true; done.push('parameters');
    } else if (!this.params.length) {
      // Without parameters, an objective can only steer a shot's camera.
      const stray = this.objectives.find(o => !((o.metric === 'occlusion' || o.metric === 'frameShare') && this.shots.some(s => s.name === o.from)));
      if (stray) fail(`objective ${stray.text}: declare param(...) for the search to change, or make it an occlusion or frameShare objective from a shot's camera`);
    }
    for (const spec of this.shots) if (!pendingOnly || !spec.solved) {
      const solve = () => solveShot(this.arm, this.meter, spec, this.shotTerms(spec), budget ?? 240); spec.solved = solve();
      if (spec === this.shots[0]) this.turned(spec.camera, () => { spec.solved = solve(); });
      done.push(`shot "${spec.name}"`);
    }
    this.shotsStand();
    for (const rig of this.rigs) if (!pendingOnly || !rig.solved) {
      const at = this.cameraFor(rig.shot, 'light.rig');
      let replaced = 0;
      for (const o of [...this.arm.scene.children]) if (o.userData.armatureLook && (o as THREE.Light).isLight) { this.arm.scene.remove(o); replaced++; }
      const subject = at.spec ? subjectOf(this.arm, at.spec) : (meshesUnder([this.arm.scene]).size ? [...meshesUnder([this.arm.scene])] : []);
      placeRig(rig, at.camera, subject); this.rigShadows(rig);
      balanceRig(this.arm, this.meter, rig, at.camera, subject, at.name, replaced); done.push('light rig');
    }
    this.inView();
    if (this.lit?.preset && (this.rigs.length || (this.arm.scene.environment && this.arm.scene.environment !== this.lit.env))) this.darken();
    if (this.lit) fitStudio(this.arm, this.lit);
    if (this.outdoor && this.shots.length) fitOutdoor(this.arm, this.outdoor);   // the haze starts behind the subject as the solved cameras see it
    // Exposure is one setting for the scene: solved once, for every shot.
    // The default exposure follows what the program did after solve() (a lamp added, a wall moved), unless the program set its own.
    const stale = pendingOnly && this.exposures.length > 0 && this.exposures.every(e => e.card && e.solved && Math.abs(e.solved.exposure - this.arm.renderer.toneMappingExposure) < 1e-9);
    if (this.exposures.length && (!pendingOnly || stale || this.exposures.some(e => !e.solved))) {
      const spec = this.exposureSpec(), views = this.exposureViews();
      let res = solveExposure(this.arm, this.meter, spec, views);
      if (this.rigs[0]) res = relieveClipping(this.arm, this.meter, this.rigs[0], spec, views, res);
      for (const e of this.exposures) e.solved = res;
      this.skyLevel(res.exposure);
      if (!stale) done.push('exposure');
    }
    return done;
  }
  // Where the rules for described scenes come in (rules/kit.ts).
  /** Whatever turns to where it is seen from has done so, and `again` looks for the first shot once more. */
  protected turned(_camera: THREE.PerspectiveCamera, _again: () => void): void { /* nothing turns */ }
  /** The shots are solved, and the lights are not yet. */
  protected shotsStand(): void { /* nothing waits for them */ }
  /** Whether it all stands on grass, earth and leaves, which are darker than the card. */
  protected onLand(): boolean { return false; }

  private meterInstance: Meter | null = null;
  get meter(): Meter { return (this.meterInstance ??= new Meter(this.arm)); }

  /** Terms a shot's search must also respect: visible claims and objectives on this camera
   * (soft), and relations drawn in its frame or visibleFrom it (hard). */
  shotTerms(spec: ShotSpec): ShotTerms {
    const name = spec.name, first = this.arm.cameras.keys().next().value === name;
    const soft: ShotTerms['soft'] = [], hard: ShotTerms['hard'] = [];
    // A visible claim on this camera must hold (as a soft term the search traded a
    // claim for its framing preference and reported MET). The search asks a quarter more than the
    // claim, since it reads 96 px and the claim 256.
    for (const c of this.ledger.claims) if (c.kind === 'visible' && (c.camera === name || (!c.camera && first))) {
      const o = this.arm.scene.getObjectByName(c.id), meshes = o ? meshesUnder([o]) : new Set<THREE.Object3D>();
      const share = (m: { counts: Map<THREE.Object3D, number>; pixels: number }) => { let n = 0; for (const x of meshes) n += m.counts.get(x) ?? 0; return n / m.pixels; };
      hard.push({
        label: `claim visible(${c.id}, ${(c.minFrame * 100).toFixed(1)}%)`,
        cost: m => Math.max(0, 1.25 * c.minFrame - share(m)) / c.minFrame,
        unmet: m => (share(m) < c.minFrame ? `claim visible(${c.id}) needs ${(c.minFrame * 100).toFixed(1)}% of the frame and gets ${(share(m) * 100).toFixed(2)}% from the best camera found; move what hides it, or choose another framing` : null),
      });
    }
    for (const o of this.objectives) if ((o.metric === 'occlusion' || o.metric === 'frameShare') && o.from === name && !this.params.length) {
      const meshes = meshesUnder([o.of instanceof THREE.Object3D ? o.of : this.arm.scene.getObjectByName(String(o.of)) ?? new THREE.Object3D()]);
      soft.push({ label: o.text, cost: m => { const v = viewMetric(this.meter, m.camera, meshes, o.metric as 'occlusion' | 'frameShare', Math.round(Math.sqrt(m.pixels))); return o.weight * (o.kind === 'minimize' ? v : o.kind === 'maximize' ? -v : Math.abs(v - o.value!)); } });
    }
    const rels = this.relations.filter(r => r.opts.frame === `camera:${name}` || (r.kind === 'visibleFrom' && r.opts.camera === name));
    if (rels.length) hard.push({ label: `${rels.length} relation${rels.length > 1 ? 's' : ''} in camera ${name}'s frame`, cost: () => {
      const view = Object.create(this, { relations: { value: rels } }) as Kit;
      return liveRelations(view).reduce((a, r) => a + (r.met ? 0 : r.unit === 'm' ? r.residual : r.unit === 'deg' ? r.residual / 100 : r.residual), 0);
    } });
    return { soft, hard };
  }
  /** Light and exposure once more, after the harness moved something: nothing else is searched again. */
  settleLight(): void {
    if (this.lit) fitStudio(this.arm, this.lit);
    if (this.outdoor) fitOutdoor(this.arm, this.outdoor);
    for (const rig of this.rigs) if (rig.solved) this.rigShadows(rig);
    if (this.exposures.length && this.arm.cameras.size) { const res = solveExposure(this.arm, this.meter, this.exposureSpec(), this.exposureViews()); for (const e of this.exposures) e.solved = res; this.skyLevel(res.exposure); }
  }
  /** Whether exposure is the harness's to choose: the program declared no band of its own. */
  ownExposure(): boolean { return this.exposures.length > 0 && this.exposures.every(e => e.card); }
  /** Exposure so that a reading of the picture comes to `want`, at most a stop from where it stands. */
  expose(want: number, read: () => number): void {
    const r = this.arm.renderer, e0 = Math.log2(r.toneMappingExposure); let lo = e0 - 1, hi = e0 + 1; const set = (e: number) => { r.toneMappingExposure = 2 ** e; this.skyLevel(2 ** e); };
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; set(m); if (read() < want) lo = m; else hi = m; }
    set((lo + hi) / 2); for (const e of this.exposures) if (e.solved) e.solved = { ...e.solved, exposure: r.toneMappingExposure };
  }
  /** The exposure the harness chose, brighter by so many stops (darker below 0). */
  brighten(stops: number): void { const r = this.arm.renderer; r.toneMappingExposure *= 2 ** stops; this.skyLevel(r.toneMappingExposure); for (const e of this.exposures) if (e.solved) e.solved = { ...e.solved, exposure: r.toneMappingExposure }; }

  /** Every declared exposure applies to the one renderer: their bands are intersected. */
  private exposureSpec(): ExposureSpec {
    // A band the program declared is about its subject; the harness's own default (a grey card) steps aside for it.
    const own = this.exposures.filter(e => !e.card), given = own.length ? own : this.exposures;
    const band: [number, number] = [Math.max(...given.map(e => e.band[0])), Math.min(...given.map(e => e.band[1]))];
    if (band[0] >= band[1] - 0.04) fail(`look.exposure: the declared bands do not overlap by 0.04 (${given.map(e => `${e.band[0]} to ${e.band[1]}`).join(', ')}); exposure is one setting for the scene`);
    const card = this.exposures.every(e => e.card); if (card && this.onLand()) { band[0] += 0.05; band[1] += 0.05; }   // grass, earth and leaves are darker than the card
    return { shot: this.exposures[0].shot, band, ...(card ? { card: true, ...(card && this.exposures[0]?.top ? { top: this.exposures[0].top } : {}) } : {}) };
  }
  /** Each shot's subject; without shots, every object pixel of the named or first camera. */
  private exposureViews(): ExposureView[] {
    if (this.shots.length) return this.shots.map(spec => { const objs = subjectOf(this.arm, spec); return { name: spec.name, camera: spec.camera, subject: meshesUnder(objs), label: subjectLabel(objs) }; });
    const at = this.cameraFor(this.exposures[0].shot, 'exposure');
    return [{ name: at.name, camera: at.camera, subject: null, label: 'all objects' }];
  }

  /** Shots and declared exposure as they stand now, for the frame gate. */
  levelThreeProblems(): { msg: string; ids: string[] }[] {
    const out: { msg: string; ids: string[] }[] = [];
    const wider = (spec: ShotSpec) => (spec.lens > 18 ? ` Try a wider lens (lens: ${spec.lens > 24 ? 24 : 18}) or a lower fill.` : ' Try a lower fill.');
    for (const spec of this.shots) {
      const m = measureShot(this.arm, this.meter, spec);
      if (m.edge > 1.0) out.push({ msg: `shot "${spec.name}": ${m.subject} runs off the frame (${((m.edge - 1) * 50).toFixed(0)}% past the edge). Lower fill, or solve() again after moving things.`, ids: [] });
      // Only a subject that is too small fails; a larger one that fits whole is fine.
      if (m.fill < 0.75 * spec.fill) out.push({ msg: `shot "${spec.name}": ${m.subject} spans ${m.fill.toFixed(2)} of the frame, under three quarters of the ${spec.fill.toFixed(2)} asked.${spec.solved ? ' Something keeps the camera from coming closer.' + wider(spec) : ' Call await solve() after the layout is final.'}`, ids: [] });
      if (m.occlusion > 0.5) out.push({ msg: `shot "${spec.name}": ${m.subject} is ${(m.occlusion * 100).toFixed(0)}% hidden. ${spec.solved?.occluders.length ? `Move ${spec.solved.occluders[0].id}, hide it, or choose another framing.` : 'Move what is in front of it.'}${wider(spec)}`, ids: spec.solved?.occluders.slice(0, 2).map(o => o.id) ?? [] });
    }
    // Only a band the program asked for can fail: the default is the harness's own business.
    if (this.exposures.length && !this.exposureSpec().card) {
      const spec = this.exposureSpec(), [lo, hi] = spec.band;
      this.meter.refresh();
      for (const v of this.exposureViews()) {
        const st = this.meter.exposureOn(v.camera, 256, v.subject);
        if (st.meanLuminance < lo || st.meanLuminance > hi) out.push({ msg: `exposure on "${v.name}": ${v.label} reads mean luminance ${st.meanLuminance.toFixed(2)}, outside the band ${lo.toFixed(2)} to ${hi.toFixed(2)}. ${cap(this.exposures[0].solved?.problems[0] ?? 'call await solve() after the lights are final.')}`, ids: [] });
      }
    }
    return out;
  }

  /** Probe: metric values across one parameter's values (the parameter is restored). */
  sweep = (name: string, values: number[], metrics: MetricSpec[]) => sweep(this.arm, this.meter, this.params, name, values, metrics);
}
