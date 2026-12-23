// expect: supported
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };

export default function (arm) {
  const world = new THREE.Group(); world.name = 'world';
  world.add(box('floor', 8, 0.1, 8, 0, -0.05, 0, 0x777777));
  world.add(box('table-top', 1.2, 0.05, 0.6, 0, 0.75, 0, 0x8a6a4a));
  for (const [x, z] of [[-.5,-.2],[.5,-.2],[-.5,.2],[.5,.2]]) world.add(box('leg', .05, .75, .05, x, .375, z, 0x333333));
  world.add(mesh('mug', new THREE.CylinderGeometry(.04,.04,.1,24), .2, .775+.05+.10, 0, 0xcc3333));
  arm.scene.add(world); lights(arm.scene); cam(arm, [1.5,1.4,2], [0,.8,0]);
}
