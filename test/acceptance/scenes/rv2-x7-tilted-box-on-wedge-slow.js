// expect: supported
// A case found in review. The program below is kept as it was written.
import * as THREE from 'three';
const M = (c, o={}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
const mesh = (name, geo, x, y, z, c = 0x99aabb, o = {}) => { const m = new THREE.Mesh(geo, M(c, o)); m.name = name; m.position.set(x, y, z); return m; };
const box = (n, w, h, d, x, y, z, c) => mesh(n, new THREE.BoxGeometry(w, h, d), x, y, z, c);
const lights = s => { s.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 4); s.add(d); };
const cam = (arm, p, t, o, name='main', near=0.1, far=100) => { const c = new THREE.PerspectiveCamera(45, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, o); return c; };


export default function (arm) {
  arm.scene.add(box('floor', 8, .1, 8, 0, -.05, 0, 0x777777));
  // box on its low edge balanced by a 1 cm lip: top-heavy lean past balance by ~1 degree on a rough 30 deg ramp
  const ramp = box('ramp', 2, .1, 1, 0, .5, 0, 0x888888); ramp.rotation.z = THREE.MathUtils.degToRad(39); arm.scene.add(ramp);
  const th = THREE.MathUtils.degToRad(39), n = new THREE.Vector3(-Math.sin(th), Math.cos(th), 0);
  const b = box('block', .3, .3, .3, 0, 0, 0, 0xcc4444); b.rotation.z = th; b.position.set(ramp.position.x, ramp.position.y, 0).addScaledVector(n, .05 + .15); arm.scene.add(b);
  lights(arm.scene); cam(arm, [0, 1.5, 4], [0, .5, 0]);
}
