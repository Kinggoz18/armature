// Light rigs and exposure. A rig is placed relative to its shot's
// camera and subject; its fill is set from a measured key-to-fill ratio; exposure is then solved on
// the rendered pixels so the subject lands in a luminance band.
import * as THREE from 'three';
import { COUNTRY } from './marks.ts';
import type { Arm } from './arm.ts';
import { Meter, meshesUnder, silhouettePoints, CARD } from './meter.ts';
import { exposureStats } from './sense.ts';
import { bisect, crossing } from '../shared/optim.ts';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Mood = 'warm' | 'neutral' | 'cool';
export type Contrast = 'low' | 'medium' | 'high';
export type RigKind = 'key-fill-rim' | 'key-fill';
/** (key + fill) : fill, photographic convention for flat, normal and dramatic (guess as defaults). */
export const RATIOS: Record<Contrast, number> = { low: 2, medium: 4, high: 8 };
const MOODS: Record<Mood, { key: number; fill: number; rim: number; sky: number; ground: number }> = {
  warm: { key: 0xffd2a0, fill: 0xdfe6ff, rim: 0xffe0bc, sky: 0xfff2e2, ground: 0x6b5b4b },
  neutral: { key: 0xffffff, fill: 0xffffff, rim: 0xffffff, sky: 0xffffff, ground: 0x8a8a8a },
  cool: { key: 0xdde8ff, fill: 0xc4d4ff, rim: 0xeef4ff, sky: 0xe2ecff, ground: 0x4a505e },
};
const KEY = 2.5, RIM = 0.6, HEMI = 0.35, PX = 128;
/** Strength of the studio reflections a rig gives metals: without an environment they reflect
 * nothing and render black (measured: steel desk legs were 2.2% of a frame's pixels at black). */
const REFLECTIONS = 0.5;
const deg = THREE.MathUtils.degToRad;

export interface Rig {
  kind: RigKind; shot: string | null; mood: Mood; contrast: Contrast; key: 'screen-left' | 'screen-right'; exposure: boolean; reflections: boolean; tone: 'agx' | 'keep';
  /** The key light casts shadows over the whole scene. */
  shadows?: boolean;
  lights: { key: THREE.DirectionalLight; fill: THREE.DirectionalLight; rim: THREE.DirectionalLight | null; hemi: THREE.HemisphereLight };
  solved?: { ratio: number; fill: number; lines: string[]; problems: string[]; relieved?: number; setRatio?: (ratio: number) => void };
}
export interface ExposureSpec { shot: string | null; band: [number, number];
  /** The band is for a grey card where the subject stands, not for the subject's own colour: the harness's default. Judged on
   * the subject's pixels, a white horse and a black camera both came out the same middle grey. */
  card?: boolean;
  /** What the card may look like where the light falls full on it. Averaged over sun and the shade of a tree, a brown coat came out salmon in the sun. */ top?: number; solved?: ExposureResult }
export interface ExposureResult { exposure: number; meanLuminance: number; clippedHigh: number; clippedLow: number; problems: string[]; lines: string[]; shots?: { name: string; subject: { meanLuminance: number; clippedHigh: number; clippedLow: number; pixels: number }; all: { meanLuminance: number; clippedHigh: number; clippedLow: number; pixels: number } }[] }

/** Make a rig's lights (placed later by placeRig) and add them to the scene. */
export function makeRig(arm: Arm, kind: RigKind, mood: Mood): Rig['lights'] {
  const c = MOODS[mood];
  const dir = (name: string, color: number, intensity: number) => {
    const l = new THREE.DirectionalLight(color, intensity); l.name = name; l.userData.armatureRig = true;
    l.target.name = `${name}-target`; l.target.userData.armatureRig = true;
    arm.scene.add(l, l.target); return l;
  };
  const hemi = new THREE.HemisphereLight(c.sky, c.ground, HEMI); hemi.name = 'rig-hemi'; hemi.userData.armatureRig = true; arm.scene.add(hemi);
  return { key: dir('rig-key', c.key, KEY), fill: dir('rig-fill', c.fill, KEY / 3), rim: kind === 'key-fill-rim' ? dir('rig-rim', c.rim, KEY * RIM) : null, hemi };
}

/** Key 45 deg to the camera's side and 40 deg up; fill 50 deg to the other side, 15 deg up; rim
 * behind the subject on the key's side, 45 deg up. Headings are about the subject's centre. */
export function placeRig(rig: Rig, camera: THREE.Camera, subject: THREE.Object3D[]): { centre: THREE.Vector3; radius: number } {
  const pts = silhouettePoints(meshesUnder(subject), 2000);
  const box = new THREE.Box3().setFromPoints(pts.length ? pts : [new THREE.Vector3()]), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(0.05, ...pts.map(p => p.distanceTo(c)));
  const eye = camera.getWorldPosition(new THREE.Vector3()).sub(c);
  const heading = Math.atan2(eye.x, eye.z), k = rig.key === 'screen-left' ? -1 : 1; // + heading turns to screen-right
  const put = (l: THREE.DirectionalLight, h: number, e: number) => {
    l.position.copy(c).add(new THREE.Vector3(Math.sin(h) * Math.cos(deg(e)), Math.sin(deg(e)), Math.cos(h) * Math.cos(deg(e))).multiplyScalar(4 * r + 1));
    l.target.position.copy(c); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true);
  };
  put(rig.lights.key, heading + k * deg(45), 40);
  put(rig.lights.fill, heading - k * deg(50), 15);
  if (rig.lights.rim) put(rig.lights.rim, heading + Math.PI + k * deg(30), 45);
  return { centre: c, radius: r };
}

/** Set the fill so that (K + F) / F on the subject's visible pixels matches the contrast. K is the
 * mean linear luminance the key adds; F(f) = E + f F1 is everything else with the fill at f
 * (renders are additive in linear light, so two renders give F at any f). */
const TONES: Record<number, string> = { [THREE.NoToneMapping]: 'none', [THREE.LinearToneMapping]: 'Linear', [THREE.ReinhardToneMapping]: 'Reinhard', [THREE.CineonToneMapping]: 'Cineon', [THREE.ACESFilmicToneMapping]: 'ACES', [THREE.AgXToneMapping]: 'AgX', [THREE.NeutralToneMapping]: 'Neutral', [THREE.CustomToneMapping]: 'Custom' };
const at3 = (v: THREE.Vector3) => `${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)}`;

/** The rig's tone mapping and the studio reflections it gives metals. Returns what it did, for the report. */
export function prepareRig(arm: Arm, rig: Rig): { tone: string; metals: number } {
  // Metals reflect nothing without an environment and render black. Metallic materials without an
  // environment of their own get a studio one; dielectrics are left alone, so the ratio
  // below measures the lights. Its contribution is part of E.
  // AgX by default, as the look presets use: with ACES or Neutral a black box at 8:1 kept 17% of its
  // pixels at black whatever the ratio; with AgX, 0.8% at 2.6:1 (measured).
  const wasTone = TONES[arm.renderer.toneMapping] ?? String(arm.renderer.toneMapping);
  if (rig.tone === 'agx') arm.renderer.toneMapping = THREE.AgXToneMapping;
  const tone = rig.tone === 'agx' ? (wasTone === 'AgX' ? 'tone mapping AgX' : `tone mapping AgX (was ${wasTone}; tone: 'keep' leaves yours)`) : `tone mapping kept (${wasTone})`;
  let metals = 0;
  if (rig.reflections && !arm.scene.environment) {
    let env: THREE.Texture | null = null;
    arm.scene.traverse(o => {
      for (const m of ((o as THREE.Mesh).isMesh ? [(o as THREE.Mesh).material].flat() : []) as THREE.MeshStandardMaterial[]) {
        // Paint, glaze, glass and polished leather show what is round them too; without it they read as plastic.
        const p = m as THREE.MeshPhysicalMaterial, glossy = m.isMeshStandardMaterial && (m.roughness <= 0.4 || (p.clearcoat ?? 0) > 0 || (p.transmission ?? 0) > 0);
        if (!m.isMeshStandardMaterial || (m.metalness < 0.5 && !glossy) || (m.envMap && !m.userData.armatureRigEnv)) continue;
        if (!env) { const pmrem = new THREE.PMREMGenerator(arm.renderer), room = new RoomEnvironment(); env = pmrem.fromScene(room, 0.04).texture; room.dispose(); pmrem.dispose(); }
        if (!m.userData.armatureRigEnv && m.metalness >= 0.5) metals++;
        m.envMap = env; m.envMapIntensity = REFLECTIONS; m.userData.armatureRigEnv = true; m.needsUpdate = true;
      }
    });
  }
  return { tone, metals };
}

export function balanceRig(arm: Arm, meter: Meter, rig: Rig, camera: THREE.Camera, subject: THREE.Object3D[], name: string, replaced = 0): void {
  const { tone, metals } = prepareRig(arm, rig);
  meter.refresh();
  const sub = meshesUnder(subject), ids = meter.ids(camera, PX);
  // The ratio is read on the subject's non-metal pixels (lighting ratios describe diffuse surfaces;
  // a metal shows its reflections), or on all of it when it is all metal.
  const metal = (o: THREE.Object3D) => [(o as THREE.Mesh).material].flat().every(m => (m as THREE.MeshStandardMaterial)?.metalness >= 0.5);
  const diffuse = new Set([...sub].filter(o => !metal(o))), on = diffuse.size ? diffuse : sub;
  const mask = (i: number) => { const m = ids[i] ? meter.mesh(ids[i]) : undefined; return !!m && on.has(m); };
  const L = rig.lights, keep = { key: L.key.intensity, rim: L.rim?.intensity ?? 0 };
  const set = (key: number, fill: number, rim: number) => { L.key.intensity = key; L.fill.intensity = fill; L.hemi.intensity = HEMI * fill; if (L.rim) L.rim.intensity = rim; };
  const want = RATIOS[rig.contrast], problems: string[] = [];
  // The studio a glossy surface mirrors is no light on it: left in, the contrast of a black glossy thing would be read off its reflections.
  const gloss = new Map<THREE.MeshStandardMaterial, number>(); for (const o of on) for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) if (m?.userData?.armatureRigEnv && m.metalness < 0.5 && !gloss.has(m)) { gloss.set(m, m.envMapIntensity); m.envMapIntensity = 0; }
  set(0, 0, 0); const E = meter.radiance(camera, PX, mask);
  set(keep.key, 0, 0); const K = meter.radiance(camera, PX, mask) - E;
  set(0, 1, 0); const F1 = meter.radiance(camera, PX, mask) - E;
  for (const [m, v] of gloss) m.envMapIntensity = v;
  let f: number;
  if (!(K > 1e-6) || !(F1 > 1e-9)) { f = keep.key / 3; problems.push(`the subject shows no ${!(K > 1e-6) ? 'key' : 'fill'} light from "${name}", so the ratio could not be measured; the fill is left at a third of the key`); }
  else { f = (K / (want - 1) - E) / F1; if (f < 0) { problems.push(`the scene's own lights${metals ? ' and the metals\' reflections' : ''} already fill the subject more than ${want}:1 allows; the rig's fill is off`); f = 0; } }
  const describe = (fill: number, relieved?: number) => {
    const F = E + fill * F1, ratio = F > 0 ? (K + F) / F : Infinity;
    rig.solved = {
      ratio, fill, problems, relieved, setRatio: rig.solved?.setRatio,
      lines: [
        `SOLVE light rig ${rig.kind} (${rig.mood}, ${rig.contrast} contrast) for "${name}": mean key:fill ${ratio.toFixed(1)}:1 over the subject${diffuse.size && diffuse.size < sub.size ? "'s non-metal" : "'s"} pixels (asked ${want}:1) · ${tone}`,
        ` key from ${rig.key}, 40 deg up, ${keep.key.toFixed(2)} · fill ${fill.toFixed(2)}${L.rim ? ` · rim ${keep.rim.toFixed(2)}` : ''}${metals ? ` · studio reflections on ${metals} metal material${metals > 1 ? 's' : ''}` : ''}${replaced ? ` · replaced ${replaced} look.preset light${replaced > 1 ? 's' : ''}` : ''}`,
        ` lights (directional, aimed at ${at3(L.key.target.position)}): key at ${at3(L.key.position)} · fill at ${at3(L.fill.position)}${L.rim ? ` · rim at ${at3(L.rim.position)}` : ''}`,
        ...problems.map(p => ` NOTE ${p}`),
        ...(relieved ? [` NOTE contrast eased from ${want}:1 to ${relieved.toFixed(1)}:1 so that under 1% of the picture clips to black or white`] : []),
      ],
    };
  };
  set(keep.key, f, keep.rim); describe(f);
  // Used by relieveClipping: the fill for a given ratio, from the same measurements.
  if (K > 1e-6 && F1 > 1e-9) rig.solved!.setRatio = (ratio: number) => { const g = Math.max(0, (K / (ratio - 1) - E) / F1); set(keep.key, g, keep.rim); describe(g, ratio === want ? undefined : ratio); };
}

/** If exposure cannot keep clipping under 1% at the asked contrast (a black speaker's shadow side
 * at 8:1 is below the clip line whatever the exposure), ease the ratio only as far as needed,
 * solving exposure again at each step (no result is accepted on one metric). */
export function relieveClipping(arm: Arm, meter: Meter, rig: Rig, spec: ExposureSpec, views: ExposureView[], first: ExposureResult): ExposureResult {
  // Exposure results are read at 256 px on each shot's subject, as the frame gate reads them.
  const clipped = (e: ExposureResult) => Math.max(e.clippedHigh, spec.card ? 0 : e.clippedLow) >= 0.01;
  const set = rig.solved?.setRatio;
  if (!clipped(first) || !set) return first;
  const want = RATIOS[rig.contrast], floor = 1.3;
  const at = (ratio: number) => { set(ratio); return solveExposure(arm, meter, spec, views); };
  const flat = at(floor);
  if (clipped(flat)) {
    // Even flat light leaves it clipped: the subject's own colour is the cause, not the ratio.
    set(want);
    return solveExposure(arm, meter, spec, views, `even at ${floor}:1 the subject clips, so its own colour is too ${flat.clippedLow >= flat.clippedHigh ? 'dark: lighten its material' : 'bright: darken its material'}; or accept it`);
  }
  // The highest ratio that keeps clipping under 1%, by bisection on its logarithm.
  let lo = Math.log(floor - 1), hi = Math.log(want - 1), best = flat, bestRatio = floor;
  for (let k = 0; k < 7; k++) {
    const mid = (lo + hi) / 2, r = 1 + Math.exp(mid), e = at(r);
    if (clipped(e)) hi = mid; else { lo = mid; best = e; bestRatio = r; }
  }
  set(bestRatio);
  const again = solveExposure(arm, meter, spec, views);
  return clipped(again) ? best : again;
}

/** What exposure is judged on: each shot's subject (judged on every object pixel, a
 * white floor set the exposure and a black puck on it went solid black), or every object pixel of
 * a camera that is not a shot. */
export interface ExposureView { name: string; camera: THREE.Camera; subject: Set<THREE.Object3D> | null; label: string }
type Stats = { meanLuminance: number; clippedHigh: number; clippedLow: number; pixels: number; bright: number };

/** The renderer's exposure is one number for the whole scene, so it is solved for every shot at
 * once (a second shot read 0.64 and nothing failed). Each shot's subject gets the
 * range of exposures (in stops) that puts its mean luminance in the band; the exposure is the
 * mean of their middles, kept inside the range they share, then moved inside it to bring
 * clipping under 1%. When they share no range, the report says which shots disagree. */
export function solveExposure(arm: Arm, meter: Meter, spec: ExposureSpec, views: ExposureView[], advice?: string): ExposureResult {
  const r = arm.renderer;
  if (r.toneMapping === THREE.NoToneMapping) throw new Error('exposure: the renderer has no tone mapping, and three.js applies exposure only through it; set renderer.toneMapping (for example THREE.AgXToneMapping) or use look.preset');
  meter.refresh();
  const masks = (px: number) => views.map(v => {
    const ids = meter.ids(v.camera, px);
    if (!v.subject) return ids;
    const out = new Uint32Array(ids.length); let n = 0;
    for (let i = 0; i < ids.length; i++) { const m = ids[i] ? meter.mesh(ids[i]) : undefined; if (m && v.subject.has(m) && !(COUNTRY.has(m) && i < 0.62 * ids.length)) { out[i] = ids[i]; n++; } }   // of a land, what is near: its distance is haze, as bright as the sky is shown
    return n ? out : ids;
  });
  const small = masks(PX);
  const at = (k: number, ev: number): Stats => { r.toneMappingExposure = 2 ** ev; const was = arm.scene.overrideMaterial; if (spec.card) arm.scene.overrideMaterial = CARD; try { return exposureStats(meter.passes.beauty(arm.scene, views[k].camera, PX).rgba, small[k]); } finally { arm.scene.overrideMaterial = was; } };
  const [lo, hi] = spec.band, mid = (lo + hi) / 2;
  const lum = (k: number) => (ev: number) => at(k, ev).meanLuminance;
  // Each time a picture is drawn: what one of the three was told serves the others.
  const range = views.map((_, k) => { const had: [number, number][] = [], to = (want: number) => crossing(lum(k), want, -12, 12, had); return { mid: to(mid), lo: to(lo + 0.005), hi: to(hi - 0.005) }; });
  const L = Math.max(...range.map(x => x.lo)), H = Math.min(...range.map(x => x.hi)), shared = L <= H;
  let ev = range.reduce((a, x) => a + x.mid, 0) / range.length;
  const big = masks(256);
  if (shared) {
    ev = Math.min(H, Math.max(L, ev));
    // Clipping is decided at 256 px, as it is judged: at 128 px a lamp's small black base was a few
    // pixels, the nudge never fired, and 256 px read 1.8%.
    const worst = (e: number) => { r.toneMappingExposure = 2 ** e; let h = 0, l = 0; views.forEach((v, k) => { const s = exposureStats(meter.passes.beauty(arm.scene, v.camera, 256).rgba, big[k]); h = Math.max(h, s.clippedHigh); l = Math.max(l, s.clippedLow); }); return { h, l }; };
    const w = worst(ev);
    if (w.h >= 0.01) ev = Math.max(L, bisect(e => worst(e).h, 0.008, L, ev, true, 12));
    // Lit as a grey card asks, a black thing is black: only a band on the subject itself lifts it.
    else if (w.l >= 0.01 && !spec.card) ev = Math.min(H, bisect(e => worst(e).l, 0.008, ev, H, false, 12));
  } else ev = (L + H) / 2;
  if (spec.card && spec.top) { const full = (e: number) => Math.max(...views.map((_, k) => at(k, e).bright)); if (full(ev) > spec.top) ev = bisect(full, spec.top, ev - 2.5, ev, true, 12); }
  r.toneMappingExposure = 2 ** ev;
  const per = views.map((v, k) => ({ v, s: exposureStats(meter.passes.beauty(arm.scene, v.camera, 256).rgba, big[k]), all: meter.exposure(v.camera, 256) }));
  const problems: string[] = [];
  if (!shared) {
    const dark = range.reduce((a, x, k) => (x.lo > range[a].lo ? k : a), 0), bright = range.reduce((a, x, k) => (x.hi < range[a].hi ? k : a), 0);
    problems.push(`one exposure cannot put every shot in the band: "${views[dark].name}" (${views[dark].label}) needs at least ${sign(range[dark].lo)} EV and "${views[bright].name}" (${views[bright].label}) at most ${sign(range[bright].hi)} EV; light the darker subject more, or make the subjects' materials closer in brightness`);
  } else if (!spec.card) for (const { v, s: st } of per) if (st.meanLuminance < lo || st.meanLuminance > hi) problems.push(`"${v.name}": ${v.label} reads ${st.meanLuminance.toFixed(2)}, outside ${lo.toFixed(2)} to ${hi.toFixed(2)} even at exposure ${r.toneMappingExposure.toPrecision(3)}; ${st.meanLuminance < lo ? 'add light or use lighter materials' : 'reduce the lights or darken the brightest materials'}`);
  const clips = per.flatMap(({ v, s: st }) => [st.clippedHigh > 0.01 ? `"${v.name}": ${(st.clippedHigh * 100).toFixed(1)}% of ${v.label} clipped white` : '', st.clippedLow > 0.01 ? `"${v.name}": ${(st.clippedLow * 100).toFixed(1)}% of ${v.label} clipped black` : ''].filter(Boolean));
  const worstHigh = Math.max(...per.map(x => x.s.clippedHigh)), worstLow = Math.max(...per.map(x => x.s.clippedLow));
  const lines = [
    `SOLVE exposure ${r.toneMappingExposure.toPrecision(3)} (${sign(ev)} EV), one setting for the scene, band ${lo.toFixed(2)} to ${hi.toFixed(2)} ${spec.card ? 'for a grey card at' : 'on'} each shot's subject${problems.length ? ' · UNMET' : ''}`,
    ...per.map(({ v, s: st, all }) => ` "${v.name}": ${v.label} mean luminance ${st.meanLuminance.toFixed(2)} · clipped high ${(st.clippedHigh * 100).toFixed(1)}% · clipped low ${(st.clippedLow * 100).toFixed(1)}% · all objects in view ${all.meanLuminance.toFixed(2)}, clipped ${(all.clippedHigh * 100).toFixed(1)}% / ${(all.clippedLow * 100).toFixed(1)}%`),
    ...problems.map(p => ` UNMET ${p}`),
    ...(clips.length ? [` NOTE ${clips.join('; ')} inside the band; ${advice ?? 'lower the contrast or the brightest light'}`] : []),
  ];
  const first = per[0].s;
  return { exposure: r.toneMappingExposure, meanLuminance: first.meanLuminance, clippedHigh: worstHigh, clippedLow: worstLow, problems, lines, shots: per.map(({ v, s: st, all }) => ({ name: v.name, subject: st, all })) };
}
const sign = (ev: number) => `${ev >= 0 ? '+' : ''}${ev.toFixed(2)}`;
