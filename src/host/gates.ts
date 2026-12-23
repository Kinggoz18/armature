// Gates that run on the host: checks that need Node, such as validating
// an exported file. The page's gates (GATES in harness.ts) always run; a host gate runs only when
// its `when` holds, and is then listed and counted like any other. One that does not run is
// absent, not passing.
import type { GateResult } from '../page/gates.ts';
import type { RunResult, Session } from './harness.ts';

export interface HostGate {
  gate: string;
  when(session: Session, result: RunResult): boolean;
  run(session: Session, result: RunResult): Promise<GateResult>;
}
/** In order. */
export const HOST_GATES: HostGate[] = [];

export async function runHostGates(session: Session, result: RunResult, list: HostGate[] = HOST_GATES): Promise<GateResult[]> {
  const out: GateResult[] = [];
  for (const g of list) {
    let on = false; try { on = g.when(session, result); } catch { on = false; }
    if (!on) continue;
    try { out.push({ ...(await g.run(session, result)), gate: g.gate }); }
    catch (e) { out.push({ gate: g.gate, ok: false, message: `the ${g.gate} check could not run: ${String((e as Error)?.message ?? e).split('\n')[0].slice(0, 300)}` }); }
  }
  return out;
}
