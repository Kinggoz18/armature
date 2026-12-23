// Runs every measure module on the live scene. Measures are computed once,
// inside check(), before the gates that read them. A module that fails is a note, never a crash.
import type { Passes } from '../passes.ts';
import type * as THREE from 'three';
import type { Arm } from '../arm.ts';
import type { Facts } from '../sense.ts';
import { judge, type Measure } from '../../shared/quality.ts';
import { THRESHOLDS } from '../../shared/thresholds.ts';
import { counts } from './counts.ts';
import { delivery, deliveryCameras, type DeliveryCamera } from './delivery.ts';
import { appearance } from './appearance.ts';

export interface MeasureCtx { arm: Arm; passes: Passes; facts: Facts; idOf: Map<THREE.Object3D, number>;
  /** The delivery cameras: every screen-space measure is taken from these. */
  cameras: DeliveryCamera[] }
export type RawMeasure = Omit<Measure, 'gating'>;
const MODULES: [string, (ctx: MeasureCtx) => RawMeasure[]][] = [['counts', counts], ['delivery', delivery], ['appearance', appearance]];
/** A module may not take longer than this; the rest of the check must still run. */
const SLOW_MS = 5000;

export function runMeasures(given: Omit<MeasureCtx, 'cameras'>): { measures: Measure[]; notes: string[] } {
  const raw: RawMeasure[] = [], notes: string[] = [];
  let cameras: DeliveryCamera[] = []; try { cameras = deliveryCameras(given.arm); } catch (e) { notes.push(`quality: the delivery cameras could not be worked out: ${String((e as Error)?.message ?? e).slice(0, 160)}`); }
  const ctx: MeasureCtx = { ...given, cameras };
  for (const [name, run] of MODULES) {
    const t0 = performance.now();
    try { raw.push(...run(ctx)); }
    catch (e) { notes.push(`quality: ${name} could not run: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
    if (performance.now() - t0 > SLOW_MS) notes.push(`quality: ${name} took longer than ${SLOW_MS / 1000} s`);
  }
  return { measures: judge(raw, THRESHOLDS), notes };
}
