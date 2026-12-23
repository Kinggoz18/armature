// expect: supported
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  const root = new THREE.Group(); arm.scene.add(root);
  root.add(box('desk-top', 1.4, .04, .7, 0, .73, 0, 0x8a6a4a));
  for (const [x, z] of [[-.65,-.3],[.65,-.3],[-.65,.3],[.65,.3]]) root.add(box('leg-'+x+z, .05, .71, .05, x, .355, z, 0x333333));
  root.add(box('shelf', .6, .03, .3, .9, 1.6, 0, 0x8a6a4a)); // floating shelf grazing the desk lamp arm
  root.add(box('arm-bar', .2, .02, .02, .75, .75, 0, 0x333333));
  lights(arm.scene); cam(arm, [1.6, 1.5, 2.2], [0, .8, 0]);
}
