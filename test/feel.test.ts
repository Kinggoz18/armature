// What lies on an upright line, asked through a tree of bounds: the same answers as asking every triangle, for any mesh as it stands.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three'; import { feeler } from '../src/page/feel.ts';

test('the height of the ground is the same through the tree as triangle by triangle, for turned, stretched and moved meshes, and is had far sooner', () => {
  const hill = new THREE.PlaneGeometry(80, 60, 160, 120).rotateX(-Math.PI / 2), p = hill.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, 2 * Math.sin(p.getX(i) * 0.2) * Math.cos(p.getZ(i) * 0.3)); hill.computeVertexNormals();
  const land = new THREE.Mesh(hill), rock = new THREE.Mesh(new THREE.IcosahedronGeometry(3, 5)), box = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4)); land.position.set(3, 1, -2); land.rotation.y = 0.4; rock.position.set(5, 2, 3); rock.scale.set(2, 0.5, 1); rock.rotation.set(0.3, 1, 0.2); box.position.set(-6, 3, 1); box.rotation.z = 0.2;
  const list = [land, rock, box]; for (const m of list) m.updateMatrixWorld(true); const feel = feeler(list), ray = new THREE.Raycaster(), n = new THREE.Vector3();
  const plain = (x: number, z: number, from: number, way: number, far: number) => { ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, way, 0)); ray.near = 0; ray.far = far; for (const m of list) (m.material as THREE.Material).side = THREE.DoubleSide; return ray.intersectObjects(list, false).map(h => ({ y: h.point.y, up: n.copy(h.face!.normal).transformDirection(h.object.matrixWorld).y })); };
  let seed = 7, met = 0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), asked = Array.from({ length: 260 }, () => [rnd() * 60 - 30, rnd() * 50 - 25, 12 * rnd() - 2, rnd() < 0.5 ? 1 : -1, 3 + 20 * rnd()] as const);
  const key = (l: { y: number; up: number }[]) => [...new Set(l.map(f => `${f.y.toFixed(3)} ${f.up.toFixed(2)}`))].sort();
  for (const [x, z, from, way, far] of asked) { const a = key(feel(x, z, from, way as 1 | -1, far)), b = key(plain(x, z, from, way, far)); met += b.length; assert.deepEqual(a, b, `at ${x.toFixed(2)}, ${z.toFixed(2)} from ${from.toFixed(2)}`); }
  assert.ok(met > 100, `${met} faces were met`); const time = (f: () => void) => { const t = performance.now(); f(); return performance.now() - t; };
  const quick = time(() => { for (let k = 0; k < 5; k++) for (const [x, z, from, way, far] of asked) feel(x, z, from, way as 1 | -1, far); }), slow = time(() => { for (let k = 0; k < 5; k++) for (const [x, z, from, way, far] of asked) plain(x, z, from, way, far); }); assert.ok(quick < slow / 4, `${quick.toFixed(0)} ms against ${slow.toFixed(0)} ms`);
});

test('a mesh whose corners have been moved is asked as it is now', () => {
  const g = new THREE.PlaneGeometry(20, 20, 40, 40).rotateX(-Math.PI / 2), m = new THREE.Mesh(g); m.updateMatrixWorld(true); assert.ok(Math.abs(feeler([m])(1, 1, 10, -1, 50)[0].y) < 1e-6);
  const p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, 4); p.needsUpdate = true; g.boundingBox = null; assert.ok(Math.abs(feeler([m])(1, 1, 10, -1, 50)[0].y - 4) < 1e-6);
});
