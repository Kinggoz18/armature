// What people make, described: things put together from parts, vehicles, boats. This is the one door to the folder, so that an export of a scene
// without any of it can leave it out. Whatever is said to one of these calls, something is made of it.
import { aircraft as flying, type AircraftSpec } from './aircraft.ts';
import { boat as floating, type BoatSpec } from './boat.ts';
import { unwinged } from './craftkinds.ts';
import type { Lent, Spec } from './job.ts';
import { asSaid as taken, safely } from './safe.ts';
import { thing as object, type Built, type ThingSpec } from './thing.ts';
import { vehicle as rolling, type VehicleSpec } from './vehicle.ts';

export const thing = (id: string, given: ThingSpec, kit: Lent): Built => { const s = taken(given, 'part'); return safely(`thing "${id}"`, (Array.isArray(given) ? { parts: given } : s.part !== undefined && !('parts' in s) ? { parts: [s] } : s) as Spec, x => object(id, x as ThingSpec, kit), ['at', 'facing']); };
export const vehicle = (id: string, given: VehicleSpec, kit: Lent): Built => safely(`vehicle "${id}"`, taken(given), x => rolling(id, x as VehicleSpec, kit));
export const boat = (id: string, given: BoatSpec, kit: Lent, water: boolean): Built => safely(`boat "${id}"`, taken(given), x => floating(id, x as BoatSpec, kit, water));
export const aircraft = (id: string, given: AircraftSpec, kit: Lent): Built => { const s = taken(given), other = unwinged(`aircraft "${id}"`, String(id), s); return other ? thing(id, other as ThingSpec, kit) : safely(`aircraft "${id}"`, s, x => flying(id, x as AircraftSpec, kit)); };
export { pullsOf } from './vehicle.ts';
export { draggedUp } from './craftkinds.ts';
export { crankAt, type Crank } from './moving.ts';
export { offStand } from './cycle.ts';
export type { ThingSpec, Built, VehicleSpec, BoatSpec, AircraftSpec };
export { letIn } from './reread.ts';
export { asSaid } from './sentence.ts';
export { toldOf } from './told.ts';
