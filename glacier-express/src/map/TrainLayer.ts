import maplibregl, { type CustomLayerInterface, type Map as MlMap } from 'maplibre-gl';
import * as THREE from 'three';
import { rt } from '../engine';
import { clamp, lerp } from '../lib/geo';
import { useStore } from '../store';
import { buildTrain } from './trainModel';

/** Visual enlargement of the train at the current zoom, so it stays readable when zoomed out. */
export function trainScale(zoom: number, realistic: boolean): number {
  return realistic ? 1 : clamp(Math.pow(2, 18 - zoom), 1, 60);
}

const RAIL_TOP = 0.2; // metres above the ground: ballast, sleepers and rail
const TRACK_MAX_SCALE = 4.5; // the 3D track is drawn only in close views
const TRACK_BEHIND = 0.35; // km behind the train (before scaling)
const TRACK_AHEAD = 0.6; // km ahead of the train

/** An outdoor reflection environment: blue sky above a light horizon and darker ground (Z is up). */
function skyScene(): THREE.Scene {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir;
      void main() {
        float h = vDir.z;
        vec3 sky = mix(vec3(0.55, 0.62, 0.7), vec3(0.2, 0.38, 0.7), smoothstep(0.0, 0.6, h));
        vec3 ground = mix(vec3(0.46, 0.44, 0.4), vec3(0.16, 0.17, 0.15), smoothstep(0.0, 0.5, -h));
        gl_FragColor = vec4(h > 0.0 ? sky : ground, 1.0);
      }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  return s;
}

/**
 * Draws the train with Three.js inside the MapLibre WebGL context. Each vehicle rests on its two
 * bogie pivots on the track, so cars follow curves independently and bogies swivel beneath them.
 */
export function createTrainLayer(map: MlMap): CustomLayerInterface {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const train = buildTrain(6);
  scene.add(train.group);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5c564e, 0.55));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
  sun.position.set(-0.5, -0.8, 1.4);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff8f0, 0.9); // lifts the shaded side without a blue cast
  fill.position.set(0.6, 0.9, 0.5);
  scene.add(fill);

  // ----- 3D track around the train: ballast bed, sleepers and rails -----
  const track = new THREE.Group();
  scene.add(track);
  const ballast = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x7d776d, roughness: 1, metalness: 0 }));
  const rails = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xc4c9ce, roughness: 0.25, metalness: 0.95 }));
  const MAX_SLEEPERS = 2200;
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 1.9, 0.12), new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.95, metalness: 0 }), MAX_SLEEPERS);
  for (const m of [ballast, rails, sleepers]) m.frustumCulled = false;
  track.add(ballast, sleepers, rails);
  let trackKey = '';
  let trackAnchor = new maplibregl.MercatorCoordinate(0, 0, 0);

  let renderer: THREE.WebGLRenderer | null = null;
  let envReady = false;

  const ground = (km: number): number => {
    if (!map.getTerrain()) return 0;
    const route = rt.route;
    const q = (x: number) => map.queryTerrainElevation(route.at(x).pos) ?? 0;
    const span = route.spanAt(km);
    if (span && span.to > span.from) return lerp(q(span.from), q(span.to), (km - span.from) / (span.to - span.from));
    return q(km);
  };

  /** Rebuilds the track around `km`, in metres relative to a fixed anchor point. */
  const buildTrack = (km: number, k: number, terrain: boolean) => {
    const route = rt.route;
    const from = clamp(km - TRACK_BEHIND * k, 0, route.total);
    const to = clamp(km + TRACK_AHEAD * k, 0, route.total);
    trackAnchor = maplibregl.MercatorCoordinate.fromLngLat(route.at(km).pos, 0);
    const unit = trackAnchor.meterInMercatorCoordinateUnits();
    const pts: { x: number; y: number; z: number; tunnel: boolean }[] = [];
    for (let s = from; s <= to + 1e-9; s += 0.004 * k) {
      const mc = maplibregl.MercatorCoordinate.fromLngLat(route.at(s).pos, 0);
      pts.push({ x: (mc.x - trackAnchor.x) / unit, y: -(mc.y - trackAnchor.y) / unit, z: ground(s), tunnel: terrain && !!route.spanAt(s, 'tunnel') });
    }
    const leftNormal = (i: number): [number, number] => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return [-(b.y - a.y) / len, (b.x - a.x) / len];
    };
    // A flat strip between two lateral offsets (left offset first, so it faces up).
    const strip = (out: number[], offL: number, offR: number, dz: number, i: number) => {
      const a = pts[i];
      const b = pts[i + 1];
      const na = leftNormal(i);
      const nb = leftNormal(i + 1);
      const p = (q: typeof a, n: [number, number], off: number) => [q.x + n[0] * off, q.y + n[1] * off, q.z + dz];
      const a1 = p(a, na, offL);
      const a2 = p(a, na, offR);
      const b1 = p(b, nb, offL);
      const b2 = p(b, nb, offR);
      out.push(...a1, ...a2, ...b1, ...a2, ...b2, ...b1);
    };
    const bPos: number[] = [];
    const rPos: number[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const up = new THREE.Vector3(0, 0, 1);
    const sc = new THREE.Vector3(k, k, k);
    let n = 0;
    let carry = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (a.tunnel || b.tunnel) continue;
      strip(bPos, 1.6 * k, -1.6 * k, 0.06 * k, i); // ballast crown
      strip(bPos, 2.4 * k, 1.6 * k, 0.015 * k, i); // shoulders
      strip(bPos, -1.6 * k, -2.4 * k, 0.015 * k, i);
      for (const g of [0.5, -0.5]) strip(rPos, (g + 0.036) * k, (g - 0.036) * k, RAIL_TOP * k, i); // rail heads, 1 m gauge
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      q.setFromAxisAngle(up, Math.atan2(b.y - a.y, b.x - a.x));
      let t = carry;
      while (t < segLen && n < MAX_SLEEPERS) {
        const f = t / segLen;
        v.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, lerp(a.z, b.z, f) + 0.12 * k);
        m.compose(v, q, sc);
        sleepers.setMatrixAt(n++, m);
        t += 0.65 * k;
      }
      carry = t - segLen;
    }
    sleepers.count = n;
    sleepers.instanceMatrix.needsUpdate = true;
    const setGeo = (mesh: THREE.Mesh, arr: number[]) => {
      mesh.geometry.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      g.computeVertexNormals();
      mesh.geometry = g;
    };
    setGeo(ballast, bPos);
    setGeo(rails, rPos);
  };

  return {
    id: 'train',
    type: 'custom',
    renderingMode: '3d',
    onAdd(_m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
      renderer.autoClear = false;
    },
    onRemove() {
      renderer?.dispose();
      renderer = null;
    },
    render(_gl, matrix) {
      if (!renderer) return;
      // Reflections from a neutral studio environment, generated once inside a render pass.
      if (!envReady) {
        envReady = true;
        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          scene.environment = pmrem.fromScene(skyScene(), 0).texture;
          pmrem.dispose();
        } catch {
          /* reflections are optional */
        }
      }
      const s = useStore.getState();
      const route = rt.route;
      const dir = s.dir;
      const k = trainScale(map.getZoom(), s.realScale);
      const terrain = !!map.getTerrain();
      const e0 = ground(rt.km);
      const origin = maplibregl.MercatorCoordinate.fromLngLat(route.at(rt.km).pos, e0);
      const unit = origin.meterInMercatorCoordinateUnits();
      const local = (km: number) => {
        const mc = maplibregl.MercatorCoordinate.fromLngLat(route.at(km).pos, 0);
        return { x: (mc.x - origin.x) / unit, y: -(mc.y - origin.y) / unit };
      };
      for (const v of train.vehicles) {
        const km = rt.km - (dir * v.offset * k) / 1000;
        const d = (v.pivot * k) / 1000;
        const kmF = km + dir * d;
        const kmR = km - dir * d;
        if (Math.min(kmF, kmR) < 0 || Math.max(kmF, kmR) > route.total || (terrain && (route.spanAt(kmF, 'tunnel') || route.spanAt(kmR, 'tunnel')))) {
          v.obj.visible = false;
          continue;
        }
        v.obj.visible = true;
        // The body spans its two bogie pivots: centred between them and aimed from rear to front.
        const f = local(kmF);
        const r = local(kmR);
        const ef = ground(kmF);
        const er = ground(kmR);
        const yaw = Math.atan2(f.y - r.y, f.x - r.x);
        const len = Math.hypot(f.x - r.x, f.y - r.y) || 1;
        const pitch = terrain ? clamp(Math.atan2(ef - er, len), -0.2, 0.2) : 0;
        v.obj.position.set((f.x + r.x) / 2, (f.y + r.y) / 2, (ef + er) / 2 - e0 + RAIL_TOP * k);
        v.obj.rotation.set(0, -pitch, yaw, 'ZYX');
        v.obj.scale.setScalar(k);
        // Each bogie turns to the track direction at its own pivot.
        const bodyBearing = (90 - (yaw * 180) / Math.PI + 360) % 360;
        for (const b of v.bogies) {
          const a = route.at(clamp(km + (dir * b.x * k) / 1000, 0, route.total));
          const tb = dir === 1 ? a.bearing : (a.bearing + 180) % 360;
          const delta = clamp(((tb - bodyBearing + 540) % 360) - 180, -12, 12);
          b.obj.rotation.z = (-delta * Math.PI) / 180;
        }
      }
      // Track: rebuilt when the train has moved a little, or the scale or terrain changed.
      track.visible = k <= TRACK_MAX_SCALE;
      if (track.visible) {
        const key = `${Math.round(rt.km / (0.04 * k))}|${k.toFixed(2)}|${terrain}|${rt.version}`;
        if (key !== trackKey) {
          trackKey = key;
          buildTrack(rt.km, k, terrain);
        }
        track.position.set((trackAnchor.x - origin.x) / unit, -(trackAnchor.y - origin.y) / unit, -e0);
      }
      const toLocal = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z).scale(new THREE.Vector3(unit, -unit, unit));
      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix as unknown as number[]).multiply(toLocal);
      const canvas = map.getCanvas();
      renderer.resetState();
      renderer.setViewport(0, 0, canvas.width, canvas.height);
      renderer.render(scene, camera);
    },
  };
}
