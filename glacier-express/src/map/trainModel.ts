import * as THREE from 'three';

// Procedural model of a Glacier Express style train: an electric locomotive and panoramic coaches.
// Units are metres; X points forward, Y to the left, Z up, and z = 0 is the top of the rail.
// Coach dimensions follow the Stadler panorama coach datasheet (18.5 m over buffers,
// 17.7 m body, 12.83 m between bogie pivots, 2.68 m wide, 3.695 m high, 1.8 m bogie wheelbase).
// The operator's lettering and brand artwork are deliberately left off.

type P = [number, number];

// ---------- materials ----------
export function makeMaterials() {
  const std = (color: number, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xc4001a, roughness: 0.45, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.3, envMapIntensity: 0.12 }),
    paintDark: new THREE.MeshStandardMaterial({ color: 0x8e0014, roughness: 0.5, metalness: 0, envMapIntensity: 0.12 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0b141d, roughness: 0.1, metalness: 0.25, envMapIntensity: 0.45 }),
    roof: std(0xb4b9be, 0.5, 0.45),
    trim: std(0xdfe2e5, 0.28, 0.85),
    frame: std(0x26292d, 0.55, 0.35),
    under: std(0x1b1d20, 0.8, 0.3),
    rubber: std(0x121314, 0.92, 0.05),
    steel: std(0x8f959b, 0.32, 0.92),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }),
    tail: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  };
}
export type Mats = ReturnType<typeof makeMaterials>;

// ---------- geometry helpers ----------

/** Maps a shape drawn in the (y, z) plane and extruded along its depth onto the X axis. */
const SECTION_TO_X = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);

function extrudeSection(pts: P[], length: number, x0 = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(y, z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 4 });
  g.applyMatrix4(SECTION_TO_X);
  g.translate(x0 - length / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

/** Side profile drawn in the (x, z) plane, extruded across the width with rounded edges. */
function extrudeProfile(pts: P[], width: number, bevel: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  g.translate(0, width / 2 - bevel, 0);
  g.computeVertexNormals();
  return g;
}

/** A thin band following a curve in the (y, z) plane, from `inward` inside to `outward` outside it. */
function bandSection(curve: P[], outward: number, inward: number): P[] {
  const n = curve.length;
  const normals = curve.map((_, i) => {
    const a = curve[Math.max(0, i - 1)];
    const b = curve[Math.min(n - 1, i + 1)];
    const ty = b[0] - a[0];
    const tz = b[1] - a[1];
    const len = Math.hypot(ty, tz) || 1;
    return [tz / len, -ty / len] as P; // outward for a curve running bottom-to-top on the +y side
  });
  const outer = curve.map(([y, z], i) => [y + normals[i][0] * outward, z + normals[i][1] * outward] as P);
  const inner = curve.map(([y, z], i) => [y - normals[i][0] * inward, z - normals[i][1] * inward] as P).reverse();
  return [...outer, ...inner];
}

const mirror = (pts: P[]): P[] => pts.map(([y, z]) => [-y, z] as P).reverse();
const flipY = (pts: P[]): P[] => pts.map(([y, z]) => [-y, z] as P);

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function box(parent: THREE.Object3D, mat: THREE.Material, sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  return mesh(parent, new THREE.BoxGeometry(sx, sy, sz), mat, x, y, z);
}

/** Cylinder whose axis runs across the train (Y): wheels, axles. */
function cylinderY(parent: THREE.Object3D, mat: THREE.Material, r: number, len: number, x: number, y: number, z: number, seg = 18) {
  return mesh(parent, new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z);
}

/** Vertical cylinder (Z): springs, insulators. */
function cylinderZ(parent: THREE.Object3D, mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg = 12) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.rotateX(Math.PI / 2);
  return mesh(parent, g, mat, x, y, z);
}

/** Cylinder along the train (X): tanks. */
function cylinderX(parent: THREE.Object3D, mat: THREE.Material, r: number, len: number, x: number, y: number, z: number, seg = 14) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateZ(Math.PI / 2);
  return mesh(parent, g, mat, x, y, z);
}

/** A soft rectangular contact shadow, generated once. */
let shadowTex: THREE.Texture | null = null;
function shadowTexture(): THREE.Texture {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 32);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.3, 'rgba(0,0,0,0.85)');
  v.addColorStop(0.7, 'rgba(0,0,0,0.85)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 32);
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 128, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.06, 'rgba(0,0,0,1)');
  h.addColorStop(0.94, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 128, 32);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

function groundShadow(parent: THREE.Object3D, length: number, width: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(length, width), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.42, depthWrite: false }));
  m.position.z = -0.13; // on the ballast, which sits just below the rail top
  m.renderOrder = -1;
  parent.add(m);
}

// ---------- bogies ----------

export interface Bogie {
  obj: THREE.Group;
  x: number; // pivot position along the vehicle
}

function bogie(m: Mats, wheelR: number, wheelbase: number, motor: boolean): THREE.Group {
  const g = new THREE.Group();
  for (const y of [-0.82, 0.82]) {
    box(g, m.frame, wheelbase + 0.9, 0.16, 0.34, 0, y, wheelR + 0.08); // side frame
    for (const dx of [-wheelbase / 2, wheelbase / 2]) {
      box(g, m.under, 0.34, 0.2, 0.3, dx, y, wheelR); // axle box
      cylinderZ(g, m.steel, 0.07, 0.26, dx + 0.22, y, wheelR + 0.32, 8); // coil spring
    }
  }
  box(g, m.frame, 0.5, 1.8, 0.22, 0, 0, wheelR + 0.12); // bolster
  if (motor) box(g, m.under, wheelbase * 0.55, 0.9, 0.42, 0, 0, wheelR + 0.05); // traction motor
  else for (const y of [-0.75, 0.75]) cylinderZ(g, m.rubber, 0.2, 0.26, 0, y, wheelR + 0.38, 14); // air springs
  for (const dx of [-wheelbase / 2, wheelbase / 2]) {
    cylinderY(g, m.steel, 0.06, 1.16, dx, 0, wheelR, 8); // axle
    for (const y of [-0.5, 0.5]) {
      cylinderY(g, m.steel, wheelR, 0.1, dx, y, wheelR, 22);
      cylinderY(g, m.under, wheelR * 0.62, 0.11, dx, y, wheelR, 16); // wheel centre
      cylinderY(g, m.steel, wheelR + 0.025, 0.025, dx, y + (y > 0 ? -0.06 : 0.06), wheelR, 22); // flange
    }
  }
  return g;
}

// ---------- panoramic coach ----------

const COACH = { body: 17.7, overBuffers: 18.5, pivots: 12.83, halfW: 1.34, height: 3.695, sill: 1.32, floor: 0.92 };

/** Right half of the coach outline from the sill to the roof centre: a superellipse. */
function coachUpperCurve(): P[] {
  const pts: P[] = [[COACH.halfW, COACH.sill]];
  const cz = 2.3;
  const a = 1.315;
  const b = COACH.height - cz;
  const n = 3.2;
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * (Math.PI / 2);
    pts.push([a * Math.pow(Math.cos(t), 2 / n), cz + b * Math.pow(Math.sin(t), 2 / n)]);
  }
  return pts;
}

function coachSection(): P[] {
  const lower: P[] = [
    [0, COACH.floor],
    [COACH.halfW - 0.12, COACH.floor],
    [COACH.halfW - 0.03, COACH.floor + 0.03],
    [COACH.halfW, COACH.floor + 0.12],
  ];
  const right = [...lower, ...coachUpperCurve()];
  return [...right, ...mirror(right).slice(1, -1)];
}

function buildCoach(m: Mats, opts: { service?: boolean } = {}): { group: THREE.Group; bogies: Bogie[] } {
  const g = new THREE.Group();
  const L = COACH.body;
  const upper = coachUpperCurve();
  groundShadow(g, COACH.overBuffers, 3.1);

  // Body shell, with glazing, roof and trim laid over it.
  mesh(g, extrudeSection(coachSection(), L), m.paint);
  const glazed = upper.filter(([y, z]) => z >= COACH.sill + 0.04 && y >= 0.5);
  const roofEdge = glazed[glazed.length - 1][0];
  const glassLen = L - 4.1; // the door bays at both ends stay solid
  // The service coach has side windows only, no roof glazing.
  const glassCurve = opts.service ? glazed.filter(([, z]) => z <= 2.62) : glazed;
  const glass = bandSection(glassCurve, 0.014, 0.02);
  const pillar = bandSection(glazed, 0.024, 0.01);
  const joint = bandSection(upper.filter(([, z]) => z >= 2.62 && z <= 2.82), 0.026, 0.01);
  for (const side of [1, -1]) {
    const s = (pts: P[]) => (side === 1 ? pts : flipY(pts));
    mesh(g, extrudeSection(s(glass), glassLen), m.glass);
    for (let i = 0; i <= 6; i++) mesh(g, extrudeSection(s(pillar), 0.11, -glassLen / 2 + (i * glassLen) / 6), m.frame); // window pillars
    mesh(g, extrudeSection(s(joint), glassLen), m.frame); // frame between side and roof panes
    box(g, m.trim, glassLen, 0.03, 0.06, 0, side * (COACH.halfW + 0.01), COACH.sill + 0.01); // sill trim
    for (const end of [1, -1]) {
      // Door bay: door with a small window, its outline and a grab rail.
      const dx = end * (L / 2 - 1.25);
      const y = side * (COACH.halfW + 0.006);
      box(g, m.glass, 0.62, 0.02, 0.62, dx, y, 2.15);
      box(g, m.paintDark, 0.86, 0.02, 0.02, dx, y, 2.62);
      box(g, m.paintDark, 0.02, 0.02, 1.62, dx - 0.43, y, 1.81);
      box(g, m.paintDark, 0.02, 0.02, 1.62, dx + 0.43, y, 1.81);
      box(g, m.frame, 0.5, 0.04, 0.05, dx, side * (COACH.halfW + 0.02), 1.95);
    }
  }
  // Roof strip between the two roof panes.
  const top = upper.filter(([y]) => y <= roofEdge + 0.02);
  // Right edge, over the top, to the left edge.
  const roofCurve: P[] = [...top, ...top.slice(0, -1).reverse().map(([y, z]) => [-y, z] as P)];
  mesh(g, extrudeSection(bandSection(roofCurve, 0.012, 0.02), L - 0.06), m.roof);
  for (const end of [1, -1]) box(g, m.roof, 0.5, 1.0, 0.12, end * (L / 2 - 0.5), 0, COACH.height - 0.02); // air conditioning

  // Ends: gangway bellows, end wall frame, coupler.
  for (const end of [1, -1]) {
    box(g, m.rubber, 0.42, 1.12, 2.15, end * (L / 2 + 0.2), 0, 2.1);
    box(g, m.frame, 0.06, 1.3, 2.3, end * (L / 2 + 0.01), 0, 2.12);
    box(g, m.under, 0.5, 0.3, 0.24, end * (L / 2 + 0.2), 0, 0.82);
  }
  // Underframe and equipment boxes between the bogies.
  box(g, m.under, 9.6, 2.3, 0.36, 0, 0, COACH.floor - 0.17);
  for (const x of [-3.2, -0.8, 1.9]) box(g, m.frame, 1.6, 1.9, 0.38, x, 0, COACH.floor - 0.48);

  const bogies: Bogie[] = [];
  for (const x of [COACH.pivots / 2, -COACH.pivots / 2]) {
    const b = bogie(m, 0.343, 1.8, false);
    b.position.x = x;
    g.add(b);
    bogies.push({ obj: b, x });
  }
  return { group: g, bogies };
}

// ---------- locomotive (modern four-axle electric) ----------

const LOCO = { body: 15.5, overBuffers: 16.0, pivots: 8.8, halfW: 1.33, roof: 3.62, floor: 1.08 };

function buildLoco(m: Mats): { group: THREE.Group; bogies: Bogie[] } {
  const g = new THREE.Group();
  const hl = LOCO.body / 2;
  groundShadow(g, LOCO.overBuffers, 3.1);

  // Body: side profile with a sloped windscreen at each cab, rounded all round.
  const profile: P[] = [
    [-hl, LOCO.floor],
    [hl, LOCO.floor],
    [hl, 2.25],
    [hl - 0.42, 3.28],
    [hl - 0.62, LOCO.roof],
    [-hl + 0.62, LOCO.roof],
    [-hl + 0.42, 3.28],
    [-hl, 2.25],
  ];
  mesh(g, extrudeProfile(profile, LOCO.halfW * 2, 0.11), m.paint);
  box(g, m.roof, LOCO.body - 1.6, LOCO.halfW * 2 - 0.3, 0.06, 0, 0, LOCO.roof + 0.02);
  box(g, m.trim, LOCO.body - 0.4, LOCO.halfW * 2 + 0.02, 0.05, 0, 0, 1.36); // waist line

  const slope = Math.atan2(0.42, 1.03);
  for (const end of [1, -1] as const) {
    const fx = end * hl;
    // Windscreen panes on the sloped front, with a centre pillar.
    for (const y of [-0.6, 0.6]) box(g, m.glass, 0.05, 1.02, 0.86, fx - end * 0.22, y, 2.8).rotation.y = end * slope;
    box(g, m.paintDark, 0.06, 0.12, 0.92, fx - end * 0.22, 0, 2.8).rotation.y = end * slope;
    // Two low headlights, one high, red tail lights.
    for (const y of [-0.92, 0.92]) {
      box(g, m.lamp, 0.05, 0.3, 0.2, fx + end * 0.04, y, 1.78);
      box(g, m.tail, 0.05, 0.14, 0.12, fx + end * 0.04, y + (y > 0 ? -0.3 : 0.3), 1.78);
    }
    box(g, m.lamp, 0.05, 0.26, 0.16, fx - end * 0.5, 0, 3.42);
    // Buffer beam, snowplough wedge and coupler.
    box(g, m.under, 0.28, LOCO.halfW * 2 - 0.1, 0.38, fx + end * 0.02, 0, 1.0);
    box(g, m.under, 0.1, LOCO.halfW * 2 - 0.3, 0.46, fx + end * 0.16, 0, 0.5).rotation.y = end * 0.35; // snowplough
    box(g, m.steel, 0.4, 0.26, 0.2, fx + end * 0.3, 0, 0.86);
    // Cab side windows, doors and handrails.
    for (const side of [1, -1]) {
      box(g, m.glass, 0.95, 0.02, 0.68, fx - end * 1.15, side * (LOCO.halfW + 0.005), 2.75);
      box(g, m.paintDark, 0.75, 0.02, 1.72, fx - end * 2.1, side * (LOCO.halfW + 0.006), 2.2);
      box(g, m.frame, 0.04, 0.05, 1.3, fx - end * 1.62, side * (LOCO.halfW + 0.03), 2.1);
    }
  }
  // Machine-room grilles.
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) {
      const x = -4.2 + i * 2.1;
      box(g, m.frame, 1.5, 0.02, 0.62, x, side * (LOCO.halfW + 0.005), 2.95);
      for (let k = 0; k < 6; k++) box(g, m.under, 1.42, 0.025, 0.025, x, side * (LOCO.halfW + 0.012), 2.72 + k * 0.09);
    }
  }
  // Roof: main switch box, insulators, two single-arm pantographs (the rear one raised).
  box(g, m.frame, 3.4, 1.1, 0.32, 0, 0, LOCO.roof + 0.18);
  for (const x of [-1.4, 1.4]) for (const y of [-0.35, 0.35]) cylinderZ(g, m.trim, 0.06, 0.28, x, y, LOCO.roof + 0.48, 8);
  const pantograph = (x: number, raised: boolean, facing: 1 | -1) => {
    const p = new THREE.Group();
    p.position.set(x, 0, LOCO.roof + 0.08);
    g.add(p);
    for (const y of [-0.5, 0.5]) cylinderZ(p, m.trim, 0.06, 0.22, 0, y, 0.11, 8);
    box(p, m.frame, 1.3, 1.1, 0.08, 0, 0, 0.26);
    const lift = raised ? 1.35 : 0.22;
    const knee: P = [-facing * 0.45, 0.32 + lift * 0.55];
    const head: P = [facing * 0.55, 0.32 + lift];
    for (const [a, b] of [
      [[facing * 0.55, 0.32] as P, knee],
      [knee, head],
    ]) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      box(p, m.steel, len, 0.06, 0.05, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2).rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    box(p, m.under, 0.12, 1.75, 0.05, head[0], 0, head[1] + 0.03); // contact strip
    for (const y of [-0.9, 0.9]) box(p, m.steel, 0.05, 0.2, 0.05, head[0], y, head[1] - 0.03); // horns
  };
  pantograph(3.4, false, 1);
  pantograph(-3.4, true, -1);

  // Underframe, air tanks and bogies.
  box(g, m.under, LOCO.body - 1.2, LOCO.halfW * 2 - 0.2, 0.3, 0, 0, LOCO.floor - 0.12);
  for (const y of [-0.55, 0.55]) cylinderX(g, m.frame, 0.24, 2.2, 0, y, 0.78);
  const bogies: Bogie[] = [];
  for (const x of [LOCO.pivots / 2, -LOCO.pivots / 2]) {
    const b = bogie(m, 0.535, 2.6, true);
    b.position.x = x;
    g.add(b);
    bogies.push({ obj: b, x });
  }
  return { group: g, bogies };
}

// ---------- train ----------

export interface Vehicle {
  obj: THREE.Group;
  offset: number; // metres behind the locomotive centre
  half: number; // half length over buffers
  pivot: number; // half the distance between bogie pivots
  bogies: Bogie[];
}

export function buildTrain(cars = 6, m: Mats = makeMaterials()): { group: THREE.Group; vehicles: Vehicle[] } {
  const group = new THREE.Group();
  const vehicles: Vehicle[] = [];
  const loco = buildLoco(m);
  group.add(loco.group);
  vehicles.push({ obj: loco.group, offset: 0, half: LOCO.overBuffers / 2, pivot: LOCO.pivots / 2, bogies: loco.bogies });
  let offset = LOCO.overBuffers / 2 + COACH.overBuffers / 2;
  for (let i = 0; i < cars; i++) {
    const car = buildCoach(m, { service: i === 2 });
    group.add(car.group);
    vehicles.push({ obj: car.group, offset, half: COACH.overBuffers / 2, pivot: COACH.pivots / 2, bogies: car.bogies });
    offset += COACH.overBuffers;
  }
  return { group, vehicles };
}
