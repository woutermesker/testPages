import * as THREE from 'three';

// Procedural Glacier Express: a red electric locomotive and panoramic carriages in the
// white-and-red livery. Units are metres; X points forward, Y to the left, Z up.

const paint = (color: number, shininess = 45) => new THREE.MeshPhongMaterial({ color, specular: 0x555555, shininess });
const M = {
  red: paint(0xd5001c, 60),
  white: paint(0xf3f3f1, 50),
  roof: paint(0xb9bec4, 25),
  dark: paint(0x24272c, 15),
  metal: paint(0x6f757c, 70),
  glass: new THREE.MeshPhongMaterial({ color: 0x141c26, specular: 0xb8cfe6, shininess: 120 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false }),
};

function box(parent: THREE.Object3D, mat: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 14);
function bogie(parent: THREE.Object3D, x: number) {
  box(parent, M.dark, 3.1, 1.9, 0.5, x, 0, 0.62);
  for (const dx of [-0.95, 0.95])
    for (const dy of [-0.55, 0.55]) {
      const w = new THREE.Mesh(wheelGeo, M.metal);
      w.position.set(x + dx, dy, 0.42);
      parent.add(w);
    }
}

function shadow(parent: THREE.Object3D, length: number) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(length + 1.0, 3.3), M.shadow);
  s.position.z = 0.04;
  parent.add(s);
}

/** Side profile (x, z) extruded across the width, used for the locomotive body with sloped cabs. */
function profileBody(points: [number, number][], width: number, mat: THREE.Material) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, width / 2, 0);
  return new THREE.Mesh(geo, mat);
}

function buildLoco(): THREE.Group {
  const g = new THREE.Group();
  shadow(g, 16);
  box(g, M.dark, 15.2, 2.45, 0.45, 0, 0, 1.02);
  g.add(
    profileBody(
      [
        [-8, 1.2],
        [8, 1.2],
        [8, 2.35],
        [7.25, 3.5],
        [-7.25, 3.5],
        [-8, 2.35],
      ],
      2.65,
      M.red,
    ),
  );
  box(g, M.dark, 12.6, 2.2, 0.16, 0, 0, 3.58);
  box(g, M.white, 14.6, 2.83, 0.12, 0, 0, 1.78);
  const slope = Math.atan2(0.75, 1.15);
  for (const sgn of [1, -1]) {
    const glass = box(g, M.glass, 0.16, 2.25, 0.95, sgn * 7.68, 0, 2.95);
    glass.rotation.y = -sgn * slope;
    for (const y of [-1.36, 1.36]) box(g, M.glass, 0.9, 0.1, 0.7, sgn * 6.5, y, 2.8);
    for (const y of [-0.8, 0.8]) box(g, M.lamp, 0.16, 0.28, 0.2, sgn * 8.0, y, 1.75);
    box(g, M.lamp, 0.2, 0.24, 0.16, sgn * 7.36, 0, 3.36);
  }
  for (const y of [-1.36, 1.36]) for (const x of [-3.6, -1.2, 1.2, 3.6]) box(g, M.dark, 1.5, 0.1, 0.55, x, y, 2.75);
  // Pantograph
  box(g, M.metal, 1.7, 1.1, 0.1, 2, 0, 3.7);
  const arm = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (const y of [-0.35, 0.35]) {
      const a = box(g, M.metal, len, 0.06, 0.06, (x0 + x1) / 2, y, (z0 + z1) / 2);
      a.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    }
  };
  arm(2.7, 3.75, 1.3, 4.5);
  arm(1.3, 4.5, 2.5, 5.2);
  box(g, M.dark, 0.3, 1.9, 0.06, 2.5, 0, 5.23);
  bogie(g, -5);
  bogie(g, 5);
  return g;
}

function roofArc(length: number, radius: number, from: number, to: number, mat: THREE.Material) {
  const geo = new THREE.CylinderGeometry(radius, radius, length, 14, 1, true, from, to - from);
  geo.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.scale.z = 0.42;
  m.position.z = 3.22;
  (m.material as THREE.Material).side = THREE.DoubleSide;
  return m;
}

function buildCar(): THREE.Group {
  const g = new THREE.Group();
  shadow(g, 18);
  box(g, M.dark, 17.5, 2.4, 0.35, 0, 0, 0.98);
  box(g, M.red, 18, 2.75, 0.5, 0, 0, 1.38);
  box(g, M.white, 18, 2.65, 0.4, 0, 0, 1.825);
  box(g, M.white, 18, 2.62, 1.05, 0, 0, 2.5);
  box(g, M.glass, 16.8, 2.8, 0.9, 0, 0, 2.52);
  for (let i = -3; i <= 3; i++) box(g, M.white, 0.2, 2.9, 0.92, i * 2.1, 0, 2.52);
  box(g, M.white, 18, 2.65, 0.2, 0, 0, 3.125);
  const d = Math.PI / 180;
  g.add(roofArc(18, 1.325, -90 * d, 90 * d, M.roof.clone()));
  g.add(roofArc(16.6, 1.41, -82 * d, -40 * d, M.glass.clone()));
  g.add(roofArc(16.6, 1.41, 40 * d, 82 * d, M.glass.clone()));
  for (const sgn of [1, -1]) box(g, M.dark, 0.5, 1.5, 2.0, sgn * 9.2, 0, 2.15);
  bogie(g, -6.2);
  bogie(g, 6.2);
  return g;
}

export interface Vehicle {
  obj: THREE.Group;
  offset: number; // metres behind the locomotive centre
  half: number; // half length in metres
}

export function buildTrain(cars = 6): { group: THREE.Group; vehicles: Vehicle[] } {
  const group = new THREE.Group();
  const vehicles: Vehicle[] = [];
  const loco = buildLoco();
  group.add(loco);
  vehicles.push({ obj: loco, offset: 0, half: 8 });
  for (let i = 0; i < cars; i++) {
    const car = buildCar();
    group.add(car);
    vehicles.push({ obj: car, offset: 17.9 + i * 18.9, half: 9 });
  }
  return { group, vehicles };
}
