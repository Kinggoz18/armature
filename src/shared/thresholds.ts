// Every quality threshold, in one place. A published threshold comes from
// a standard and names it. A project threshold was chosen on a calibration run and names that run.
// Turning `gating` on is a promotion: it needs a calibration run that shows it (node test/acceptance/run.ts --set fidelity).
import type { Threshold } from './quality.ts';

export const THRESHOLDS: Threshold[] = [
  // At most 65,535 vertices in one mesh, so 16-bit indices work (Android's geometry guidance).
  { id: 'mesh.vertices-max', op: '<=', value: 65535, evidence: 'published', source: 'developer.android.com/games/optimize/geometry', gating: false },
];
