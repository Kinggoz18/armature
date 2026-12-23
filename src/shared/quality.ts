// Quality measures: numbers read from the live scene that say how close
// it is to professional work. A measure is reported before it may block: it gates only once its
// threshold has been calibrated.
//
// Three kinds of evidence are kept apart everywhere: measured against a published threshold,
// measured against a threshold this project chose, and judged (which lives in the critic's
// records, never here).
export type Evidence = 'published' | 'project';
export interface Threshold {
  id: string; op: '<=' | '>=' | 'in'; value: number | [number, number]; unit?: string;
  evidence: Evidence; source: string; gating: boolean;
  /** The calibration run a project threshold was chosen on. */
  calibration?: string;
}
export interface Measure {
  /** For example form.silhouette-px, pbr.albedo-srgb, uv.stretch-l2. */
  id: string;
  /** The part it is about; absent for the whole scene. */
  object?: string;
  value: number | string | boolean; unit?: string;
  threshold?: Pick<Threshold, 'op' | 'value' | 'evidence' | 'source'>;
  /** Present only when a threshold applies. */
  ok?: boolean;
  /** True only for a promoted measure: a failure then fails its gate. */
  gating: boolean;
}
export interface QualityReport { revision: number; browser: string; pinned: boolean; measures: Measure[] }

/** Whether a value meets a threshold; a value that is not a number never does. */
export function meets(value: Measure['value'], t: Pick<Threshold, 'op' | 'value'>): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (t.op === 'in') { const [lo, hi] = t.value as [number, number]; return value >= lo && value <= hi; }
  return t.op === '<=' ? value <= (t.value as number) : value >= (t.value as number);
}
/** Attach each measure's threshold, if it has one, and say whether it is met. */
export function judge(measures: Omit<Measure, 'gating'>[], thresholds: Threshold[]): Measure[] {
  const by = new Map(thresholds.map(t => [t.id, t]));
  return measures.map(m => {
    const t = by.get(m.id);
    const unit = m.unit ?? t?.unit;
    return t ? { ...m, ...(unit ? { unit } : {}), threshold: { op: t.op, value: t.value, evidence: t.evidence, source: t.source }, ok: meets(m.value, t), gating: t.gating } : { ...m, gating: false };
  });
}
/** How far outside its band a measure is, in band widths (0 inside), for ranking revisions. */
export function distance(m: Measure): number {
  if (!m.threshold || m.ok !== false || typeof m.value !== 'number') return 0;
  const v = m.threshold.value;
  if (m.threshold.op === 'in') { const [lo, hi] = v as [number, number], w = hi - lo || 1; return Math.min(3, (m.value < lo ? lo - m.value : m.value - hi) / w); }
  const b = v as number, w = Math.abs(b) || 1;
  return Math.min(3, Math.abs(m.value - b) / w);
}
/** Measures come from the page, which ran a program: on the host each is rebuilt from the fields
 * that are allowed, its text cleaned and cut, and its verdict worked out again from the thresholds. */
export function cleanMeasures(raw: unknown, thresholds: Threshold[], max = 2000): Measure[] {
  const text = (v: unknown, n: number) => String(v).replace(/[^\x20-\x7e]/g, '?').slice(0, n), out: Omit<Measure, 'gating'>[] = [];
  for (const m of Array.isArray(raw) ? raw.slice(0, max) : []) {
    const id = typeof m?.id === 'string' && /^[a-z][a-z0-9.-]{0,59}$/.test(m.id) ? m.id : null, v = m?.value;
    if (!id || !(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'string')) continue;
    out.push({ id, value: typeof v === 'string' ? text(v, 60) : v, ...(typeof m.object === 'string' && m.object ? { object: text(m.object, 80) } : {}), ...(typeof m.unit === 'string' && m.unit ? { unit: text(m.unit, 12) } : {}) });
  }
  return judge(out, thresholds);
}
const show = (v: Measure['value']) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toPrecision(3))) : String(v));
/** The digest's lines: failures only, those that block first, then published, then the project's own. */
export function qualityLines(measures: Measure[], max = 25): string[] {
  const bad = measures.filter(m => m.ok === false && m.threshold);
  const rank = (m: Measure) => (m.gating ? 0 : m.threshold?.evidence === 'published' ? 1 : 2);
  const sorted = bad.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map(x => x.m);
  const lines = sorted.slice(0, max).map(m => {
    const t = m.threshold!, want = t.op === 'in' ? `outside ${(t.value as number[]).join(' to ')}` : `${t.op === '<=' ? '>' : '<'} ${t.value}`;
    return ` ${m.gating ? 'FAIL' : 'note'} ${m.id}${m.object ? ` ${m.object.replace(/[^\x20-\x7e]/g, '?').slice(0, 40)}` : ''} ${show(m.value)}${m.unit ? ` ${m.unit}` : ''} ${want} (${t.evidence})`;
  });
  if (sorted.length > max) lines.push(` +${sorted.length - max} more: arm_state action quality`);
  return lines;
}

/** What would most improve the picture, in the order to do it, from the appearance measures: plain sentences with
 * the call to make. Advice, never a failure: a diagram in flat colours can be what was asked for. */
export function lookAdvice(measures: Measure[]): string[] {
  const v = (id: string) => measures.find(m => m.id === id)?.value, out: string[] = [];
  if (v('look.shadows') === undefined) return out;
  if (v('look.shadows') === 0) out.push('Nothing casts a shadow, so things look pasted on instead of standing on the ground. Outdoors: look.outdoor({ time: \'day\' }) (a sky, a sun with shadows, haze). Indoors or a product: light.rig(kind, { shadows: true }).');
  for (const m of measures.filter(m => m.id === 'look.hangs').slice(0, 2)) out.push(`${m.object ?? 'The land'} hangs in the air: over ${Math.round(Number(m.value) * 100)}% of the picture's width the sky shows under it. Its height(x, z) has to come down to the ground before its edge nearest the camera (0, or a little below, all along it), or other land must stand in front of that edge.`);
  if (Number(v('look.sun-behind')) > 75) out.push(`The sun stands ${v('look.sun-behind')} degrees round from the camera, so most of the side that is seen is in shade and the picture is dark. To light it from beside the camera: look.outdoor({ ..., sun: { azimuth: ${v('look.sun-azimuth')}, elevation: 40 } }). Keep it only if a silhouette was asked for.`);
  if (Number(v('look.edge')) >= 0.04) out.push('The ground stops in view and the sky shows below it, like a model on a table. Give look.outdoor a ground out to the horizon in what the place stands on: look.outdoor({ time, ground: { kind: \'grass\', color: 0x7d9a4a } }) (any surface kind; \'water\' for sea), or make your own ground larger.');
  if (Number(v('look.room')) >= 0.06) out.push(`${Math.round(Number(v('look.room')) * 100)}% of the picture looks past the edges of the room into nothing, like a model on a table. Stand the camera inside the room instead of framing everything with a shot: const cam = new THREE.PerspectiveCamera(42, 1, .05, 50); cam.position.set(x, 1.4, z); cam.lookAt(target); arm.camera('hero', cam); 3 to 3.5 m from the main thing. Let furniture run off the sides of the picture, and make floor and walls (2.8 high) reach past every edge.`);
  else if (v('look.background') === 0) out.push('There is nothing behind the scene (it shows black). Outdoors: look.outdoor(...). A studio: look.preset(\'studio-soft\') before light.rig.');
  const flat = Number(v('look.flat-share'));
  if (flat >= 0.5) out.push(`${Math.round(flat * 100)}% of the surface is one flat colour each, which reads as a toy. Give every large thing a surface: mat.surface(kind, { color }) instead of mat.pbr({ color }). A place: mat.surface('roof-tiles', { color: 0xb5583a }), 'plaster', 'grass', 'planks'. A figure: mat.surface('skin', { color }), 'cloth', 'leather', 'hair'. arm_docs topic surfaces lists the kinds. Small parts (handles, glass, eyes, lamps) can stay plain.`);
  return out;
}
