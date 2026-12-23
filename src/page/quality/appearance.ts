// What makes a picture read as a place and not a diagram: whether anything casts a shadow, whether there is
// anything behind the scene, and how much of what is seen is one flat colour. None of these can fail a scene (a
// flat-coloured diagram may be exactly what was asked for); they are reported so the next step is plain.
import * as THREE from 'three';
import type { MeasureCtx, RawMeasure } from './index.ts';
import { isBackdropMesh, isLand } from '../sense.ts';

/** The share of the first camera's picture that lies below the horizon and shows nothing but background: the ground stops,
 * and the sky goes on beneath it. Only for a painted sky seen from near the ground: a studio's plain ground has no edge. */
function edgeOfWorld(arm: MeasureCtx['arm']): RawMeasure[] {
  const cam = arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined, bg = arm.scene.background as (THREE.Texture & { isTexture?: boolean }) | null;
  if (!cam?.isPerspectiveCamera || !bg?.isTexture || !arm.usedKit()?.outdoor) return [];
  const ray = new THREE.Raycaster(), meshes: THREE.Object3D[] = []; arm.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o); }); cam.updateMatrixWorld();
  const boxes = meshes.map(m => new THREE.Box3().setFromObject(m)), p = new THREE.Vector2(), N = 14; let below = 0, open = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { p.set(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1); ray.setFromCamera(p, cam); if (ray.ray.direction.y > -0.02) continue; below++; if (!boxes.some(b => ray.ray.intersectsBox(b))) open++; }
  return [{ id: 'look.edge', value: Math.round((open / (N * N)) * 100) / 100 }];
}
/** The share of the first camera's picture that looks past the edges of a room: a floor and walls stand there, and round
 * them is nothing. A room seen like that is a model on a table, whatever is in it. */
function pastTheRoom(arm: MeasureCtx['arm']): RawMeasure[] {
  const cam = arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined; if (!cam?.isPerspectiveCamera || arm.usedKit()?.outdoor) return [];
  const boxes: THREE.Box3[] = [], z = new THREE.Vector3(); let walls = 0; arm.scene.updateMatrixWorld(true);
  arm.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; const b = new THREE.Box3().setFromObject(m); if (b.isEmpty()) return; boxes.push(b); b.getSize(z); if (z.y > 2 && z.y < 6 && Math.min(z.x, z.z) < 0.6 && Math.max(z.x, z.z) > 2) walls++; });
  if (walls < 2) return [];
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(), N = 16; let open = 0; cam.updateMatrixWorld();
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { p.set(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1); ray.setFromCamera(p, cam); if (!boxes.some(b => ray.ray.intersectsBox(b))) open++; }
  return [{ id: 'look.room', value: Math.round((open / (N * N)) * 100) / 100 }];
}
/** The sun behind what the first camera looks at: its near side is in its own shade, and a model that sees only a dark
 * picture brightens the exposure. How far round it stands from the camera, and where it would light the side that is seen. */
function sunBehind(arm: MeasureCtx['arm']): RawMeasure[] {
  const cam = arm.cameras.values().next().value?.camera as THREE.PerspectiveCamera | undefined, out = arm.usedKit()?.outdoor; if (!cam?.isPerspectiveCamera || !out || out.time === 'night' || out.time === 'overcast') return [];
  const look = cam.getWorldDirection(new THREE.Vector3()); if (Math.hypot(look.x, look.z) < 0.2) return [];
  const deg = (n: number) => ((((n + 180) % 360) + 360) % 360) - 180, seen = THREE.MathUtils.radToDeg(Math.atan2(-look.x, -look.z)), off = deg(out.azimuth - seen);
  return Math.abs(off) <= 75 ? [] : [{ id: 'look.sun-behind', value: Math.round(Math.abs(off)) }, { id: 'look.sun-azimuth', value: Math.round(deg(seen + (off < 0 ? -45 : 45))) }];
}
/** Land with sky under it: a mountain range made as a terrain that stops above the ground hangs in the air like a ribbon. The
 * share of the picture's width where nothing shows below a piece of land and something shows again further down. */
function hangingLand({ arm, passes, idOf }: Pick<MeasureCtx, 'arm' | 'passes' | 'idOf'>): RawMeasure[] {
  const cam = arm.cameras.values().next().value?.camera; if (!cam || ![...idOf.keys()].some(o => isLand(o as THREE.Mesh))) return [];
  const N = 160, H = 160, land = new Map([...idOf].filter(([o]) => isLand(o as THREE.Mesh)).map(([o, id]) => [id, o.name])), behind = new Set([...idOf].filter(([o]) => isBackdropMesh(o as THREE.Mesh) && !isLand(o as THREE.Mesh)).map(([, id]) => id));   // a far range counts as a backdrop elsewhere; here it is the thing looked at
  const ids = passes.ids(arm.scene, cam, idOf, N, H), open = new Map<string, number>(), nothing = (i: number) => !ids[i] || behind.has(ids[i]);
  for (let x = 0; x < N; x++) { let over: string | undefined, gap = 0; for (let y = 0; y < H; y++) { const i = y * N + x; if (nothing(i)) { if (over) gap++; continue; } if (over && gap >= 3) { open.set(over, (open.get(over) ?? 0) + 1); break; } over = land.get(ids[i]); gap = 0; } }
  return [...open].filter(([, n]) => n >= N * 0.08).map(([object, n]) => ({ id: 'look.hangs', object, value: Math.round((n / N) * 100) / 100 }));
}
export function appearance({ arm, passes, idOf }: MeasureCtx): RawMeasure[] {
  let casting = false;
  arm.scene.traverse(o => { const l = o as THREE.DirectionalLight; if (l.isLight && l.visible && l.castShadow) casting = true; });
  const bg = arm.scene.background as (THREE.Color & THREE.Texture) | null;
  // 0: nothing behind the scene (the page's black); 1: one colour; 2: a picture or a sky.
  const background = !bg ? 0 : bg.isTexture ? 2 : 1;
  // How much of the surface carries no detail of its own: no colour map, no bump, no normal map. Weighed by each
  // mesh's size (the area of its box), which is what the eye weighs, and near enough for advice.
  let flat = 0, total = 0; const size = new THREE.Vector3(), box = new THREE.Box3();
  arm.scene.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.visible || !idOf.has(o) || isBackdropMesh(m)) return;
    box.setFromObject(m, false).getSize(size); const area = 2 * (size.x * size.y + size.y * size.z + size.x * size.z); if (!(area > 0)) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
    const plain = mats.every(k => !k?.map && !k?.bumpMap && !k?.normalMap && !k?.roughnessMap && !(k as unknown as THREE.ShaderMaterial)?.isShaderMaterial);
    total += area; if (plain && !(mats.some(k => k?.vertexColors) && (m.geometry.userData.armature as { painted?: boolean; args?: { painted?: boolean } } | undefined)?.args?.painted)) flat += area;
  });
  return [
    ...edgeOfWorld(arm), ...sunBehind(arm), ...hangingLand({ arm, passes, idOf }), ...pastTheRoom(arm),
    { id: 'look.shadows', value: arm.renderer.shadowMap.enabled && casting ? 1 : 0 },
    { id: 'look.background', value: background },
    { id: 'look.flat-share', value: total ? Math.round((flat / total) * 100) / 100 : 0 },
  ];
}
