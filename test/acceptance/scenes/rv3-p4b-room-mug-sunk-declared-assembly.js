// expect: runs
// A case found in review. The program below is kept as it was written.
// except the expectation: arm.assembly now requires a reason, so this program is rejected.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  const room = new THREE.Group(); room.name = 'room';
  room.add(box('floor', 4, .1, 4, 0, -.05, 0, 0x886644));
  room.add(box('table', 1, .05, .6, 0, .75, 0, 0x8a6a4a));
  for (const [x, z] of [[-.4,-.2],[.4,-.2],[-.4,.2],[.4,.2]]) room.add(box('leg'+x+z, .05, .725, .05, x, .3625, z, 0x333333));
  room.add(box('mug', .08, .1, .08, .2, .775 + .05 - .03, 0, 0xcc3333)); // sunk 3 cm
  arm.scene.add(room); arm.assembly(room); lights(arm.scene); cam(arm, [1.5, 1.4, 2], [0, .6, 0]);
}
