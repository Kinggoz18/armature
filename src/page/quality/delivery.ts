// The cameras that screen-space quality measures are taken from, in this
// order: the cameras the brief names as delivery cameras, if the scene has them; else every solved
// shot; else the first registered camera and three views orbiting the subject (the views of the overview sheet).
import type * as THREE from 'three';
import type { Arm } from '../arm.ts';
import { orbitAround } from '../views.ts';
import type { MeasureCtx, RawMeasure } from './index.ts';

export interface DeliveryCamera { name: string; camera: THREE.Camera; from: 'brief' | 'shot' | 'default' }
export function deliveryCameras(arm: Arm): DeliveryCamera[] {
  const named = arm.delivery.filter(n => arm.cameras.has(n)).map(n => ({ name: n, camera: arm.cameras.get(n)!.camera, from: 'brief' as const }));
  if (named.length) return named;
  const shots = (arm.usedKit()?.shots ?? []).filter(s => s.solved && arm.cameras.has(s.name)).map(s => ({ name: s.name, camera: arm.cameras.get(s.name)!.camera, from: 'shot' as const }));
  if (shots.length) return shots;
  const first = arm.cameras.values().next().value; if (!first) return [];
  return [first.camera, ...orbitAround(arm.scene, first.camera, 3)].map((camera, i) => ({ name: i ? `${first.name}~${i}` : first.name, camera, from: 'default' as const }));
}
/** How many cameras the screen-space measures use, and where they came from. */
export function delivery({ cameras }: MeasureCtx): RawMeasure[] {
  return [{ id: 'view.delivery-cameras', value: cameras.length }, { id: 'view.delivery-from', value: cameras[0]?.from ?? 'none' }];
}
