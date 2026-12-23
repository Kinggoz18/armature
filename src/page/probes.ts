// Probes for arm_sense. Each returns numbers with units
// and a one-line sentence. They are: objects, distance, clearance, support, visibility, ray.
import * as THREE from 'three';
import type { Body, Facts } from './sense.ts';
import { distance, overlaps, penetration, axisWord } from './sense.ts';

export type Probe =
  | { probe: 'objects' }
  | { probe: 'distance'; a: string; b: string }
  | { probe: 'clearance'; a: string; dir: string }
  | { probe: 'support'; a: string }
  | { probe: 'visibility'; a: string; camera?: string }
  | { probe: 'ray'; origin: [number, number, number]; dir: [number, number, number] | string }
  /** Answered by the runtime with the SDK's parameters: metrics across a parameter's values. */
  | { probe: 'sweep'; param: string; values: number[]; metrics: { metric: 'occlusion' | 'frameShare' | 'distance' | 'height'; of?: string; from?: string; a?: string; b?: string }[] };

const AXES: Record<string, [number, number, number]> = { '+X': [1, 0, 0], '-X': [-1, 0, 0], '+Y': [0, 1, 0], '-Y': [0, -1, 0], '+Z': [0, 0, 1], '-Z': [0, 0, -1] };
const mm = (x: number) => (x < 0.01 ? `${(x * 1000).toFixed(1)} mm` : `${x.toFixed(3)} m`);

function firstHit(bodies: Body[], origin: THREE.Vector3, dir: THREE.Vector3, skip?: Set<string>): { id: string; point: THREE.Vector3; distance: number } | null {
  let best: { id: string; point: THREE.Vector3; distance: number } | null = null;
  for (const b of bodies) {
    if (!b.finite || skip?.has(b.id)) continue;
    const inv = new THREE.Matrix4().copy(b.matrix).invert();
    const ray = new THREE.Ray(origin.clone().applyMatrix4(inv), dir.clone().transformDirection(inv));
    const hit = b.bvh.raycastFirst(ray, THREE.DoubleSide);
    if (!hit) continue;
    const p = hit.point.clone().applyMatrix4(b.matrix), d = p.distanceTo(origin);
    if (!best || d < best.distance) best = { id: b.id, point: p, distance: d };
  }
  return best;
}

export function runProbe(q: Probe, bodies: Body[], facts: Facts): unknown {
  const get = (id: string) => { const b = bodies.find(x => x.id === id); if (!b) throw new Error(`unknown object "${id}"; ids are listed by the objects probe`); return b; };
  switch (q.probe) {
    case 'objects': return { objects: facts.objects };
    case 'distance': {
      const a = get(q.a), b = get(q.b);
      if (overlaps(a, b)) {
        const p = penetration(a, b);
        return { distance: 0, penetration: +p.depth.toFixed(4), separateAlong: axisWord(p.dir).axis, sentence: `${a.id} and ${b.id} interpenetrate by ${mm(p.depth)}; moving ${a.id} ${axisWord(p.dir).axis} by that much separates them.` };
      }
      const d = distance(a, b);
      return { distance: +d.toFixed(4), sentence: `${a.id} and ${b.id} are ${mm(d)} apart at their closest surfaces.` };
    }
    case 'clearance': {
      const a = get(q.a), dir = AXES[q.dir];
      if (!dir) throw new Error('dir must be one of +X, -X, +Y, -Y, +Z, -Z');
      const v = new THREE.Vector3(...dir), c = a.box.getCenter(new THREE.Vector3()), half = a.box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(...dir.map(Math.abs))).length() / 2;
      const origin = c.clone().addScaledVector(v, half + 1e-4);
      // Sample the face, not just its centre: the closest obstacle may be off-centre.
      const s = a.box.getSize(new THREE.Vector3()), perp = [0, 1, 2].filter(k => dir[k] === 0);
      let best: ReturnType<typeof firstHit> = null;
      for (const u of [-0.45, 0, 0.45]) for (const w of [-0.45, 0, 0.45]) {
        const o = origin.clone(); o.setComponent(perp[0], o.getComponent(perp[0]) + u * s.getComponent(perp[0])); o.setComponent(perp[1], o.getComponent(perp[1]) + w * s.getComponent(perp[1]));
        const h = firstHit(bodies, o, v, new Set([a.id])); if (h && (!best || h.distance < best.distance)) best = h;
      }
      return best ? { clearance: +best.distance.toFixed(4), hits: best.id, sentence: `From ${a.id}, ${mm(best.distance)} free along ${q.dir} before ${best.id}.` } : { clearance: null, sentence: `Nothing along ${q.dir} from ${a.id}.` };
    }
    case 'support': {
      const o = facts.objects.find(x => x.id === q.a); if (!o) throw new Error(`unknown object "${q.a}"`);
      return { restsOn: o.restsOn, gap: o.gap, support: o.support, sentence: o.support === 'ground' ? `${o.id} is the ground.` : o.restsOn.length ? `${o.id} rests on ${o.restsOn.join(', ')} (${o.support}).` : `${o.id} touches nothing below; nearest gap ${o.gap === null ? 'none' : mm(o.gap)}.` };
    }
    case 'visibility': {
      const v = q.camera ? facts.views.find(x => x.camera === q.camera) : facts.views[0];
      if (!v) throw new Error(`unknown camera "${q.camera}"`);
      const o = v.objects.find(x => x.id === q.a); if (!o) throw new Error(`unknown object "${q.a}"`);
      return { camera: v.camera, ...o, sentence: `From "${v.camera}", ${o.id} is ${(o.inFrame * 100).toFixed(0)}% in frame, ${(o.unoccluded * 100).toFixed(0)}% unoccluded, fills ${(o.frameShare * 100).toFixed(1)}% of the frame, ${o.position}.` };
    }
    case 'ray': {
      const dir = typeof q.dir === 'string' ? AXES[q.dir] : q.dir;
      if (!dir) throw new Error('dir is an axis word or [x, y, z]');
      const h = firstHit(bodies, new THREE.Vector3(...q.origin), new THREE.Vector3(...dir).normalize());
      return h ? { hit: h.id, point: h.point.toArray().map(x => +x.toFixed(4)), distance: +h.distance.toFixed(4), sentence: `The ray hits ${h.id} after ${mm(h.distance)}.` } : { hit: null, sentence: 'The ray hits nothing.' };
    }
  }
}
