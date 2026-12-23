// expect: clean
import * as THREE from 'three';
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
const box = (name, w, h, d, x, y, z, c = 0x8899aa) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.name = name; m.position.set(x, y, z); return m; };
const lights = arm => { arm.scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 5, 4); arm.scene.add(d); };
const camera = (arm, p, t, opts = {}, near = 0.1, far = 100, name = 'hero') => { const c = new THREE.PerspectiveCamera(40, 1, near, far); c.position.set(...p); c.lookAt(...t); arm.camera(name, c, opts); return c; };
const floor = arm => arm.scene.add(box('floor', 8, 0.1, 8, 0, -0.05, 0, 0x777777));
const desk = arm => { const g = new THREE.Group(); g.name = 'desk'; g.add(box('desk-top', 1.4, 0.04, 0.7, 0, 0.73, 0, 0x8a6a4a)); for (const [x, z, i] of [[-0.65, -0.3, 1], [0.65, -0.3, 2], [-0.65, 0.3, 3], [0.65, 0.3, 4]]) g.add(box('desk-leg-' + i, 0.05, 0.71, 0.05, x, 0.355, z, 0x333333)); arm.scene.add(g); return g; };
export default function (arm) { floor(arm); desk(arm); const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI / 2; pts.push(new THREE.Vector2(0.001 + 0.2 * Math.sin(a), 0.2 - 0.2 * Math.cos(a))); } const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: 0xeeeeee, side: THREE.DoubleSide })); bowl.name = 'bowl'; bowl.position.set(0, 0.75, 0); arm.scene.add(bowl); const orange = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 12), mat(0xff8800)); orange.name = 'orange'; orange.position.set(0, 0.75 + 0.05, 0); arm.scene.add(orange); lights(arm); camera(arm, [1.2, 1.4, 1.6], [0, 0.8, 0]); }
