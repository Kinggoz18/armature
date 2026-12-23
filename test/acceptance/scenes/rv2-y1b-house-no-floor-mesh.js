// expect: no-overlap
// A case found in review. The program below is kept as it was written.
// except the expectation: a group holding its own ground-like slab is checked part by part
// unless the program declares arm.assembly(house). rv2-y1c is that fix.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  const g = new THREE.Group(); g.name = 'house';
  g.add(box('slab', 4.2, .15, 4.2, 0, .075, 0, 0x999999));
  g.add(box('wall-n', 4, 2.4, .2, 0, .15 + 1.2, -2, 0xddddcc)); g.add(box('wall-s', 4, 2.4, .2, 0, .15 + 1.2, 2, 0xddddcc));
  g.add(box('wall-e', .2, 2.2, 4, 2, .15 + 1.1, 0, 0xddddcc)); g.add(box('wall-w', .2, 2.2, 4, -2, .15 + 1.1, 0, 0xddddcc));
  g.add(box('roof', 4.6, .15, 4.6, 0, .15 + 2.4 + .075, 0, 0x884433));
  arm.scene.add(g); lights(arm.scene); cam(arm, [6, 4, 7], [0, 1.2, 0]);
}
