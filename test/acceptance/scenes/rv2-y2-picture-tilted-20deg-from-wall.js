// expect: clean
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  arm.scene.add(box('floor', 8, .1, 8, 0, -.05, 0, 0x777777));
  arm.scene.add(box('wall', 6, 3, .2, 0, 1.5, -1.1, 0xbbaa99));
  const f = box('picture', .6, .8, .03, 0, 1.6, 0, 0x553322); // hangs from its top edge, bottom swings out 20 deg
  const th = THREE.MathUtils.degToRad(20); f.rotation.x = th;
  // top edge touches the wall front (z = -1.0): top centre = (y 2.0, z -1.0 + .015)
  f.position.set(0, 2.0 - .4*Math.cos(th), -1.0 + .4*Math.sin(th) + .015*Math.cos(th)); arm.scene.add(f);
  lights(arm.scene); cam(arm, [2, 1.6, 2.5], [0, 1.5, -1]);
}
