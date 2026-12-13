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

/**
 * The train is drawn by Three.js inside the MapLibre WebGL context. Every vehicle is placed
 * on the route on its own, so the carriages follow curves independently.
 */
export function createTrainLayer(map: MlMap): CustomLayerInterface {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const train = buildTrain(6);
  scene.add(train.group);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5260, 2.2));
  const sun = new THREE.DirectionalLight(0xfff6e8, 2.4);
  sun.position.set(-0.6, -0.9, 1.3);
  scene.add(sun);
  let renderer: THREE.WebGLRenderer | null = null;
  let vw = 0;
  let vh = 0;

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
      const s = useStore.getState();
      const route = rt.route;
      const dir = s.dir;
      const k = trainScale(map.getZoom(), s.realScale);
      const terrain = !!map.getTerrain();
      const ground = (km: number): number => {
        if (!terrain) return 0;
        const q = (x: number) => map.queryTerrainElevation(route.at(x).pos) ?? 0;
        const span = route.spanAt(km);
        if (span && span.to > span.from) return lerp(q(span.from), q(span.to), (km - span.from) / (span.to - span.from));
        return q(km);
      };
      const at0 = route.at(rt.km);
      const e0 = ground(rt.km);
      const origin = maplibregl.MercatorCoordinate.fromLngLat(at0.pos, e0);
      const unit = origin.meterInMercatorCoordinateUnits();
      for (const v of train.vehicles) {
        const km = rt.km - (dir * v.offset * k) / 1000;
        if (km < 0 || km > route.total || (terrain && route.spanAt(km, 'tunnel'))) {
          v.obj.visible = false;
          continue;
        }
        v.obj.visible = true;
        const a = route.at(km);
        const e = ground(km);
        const mc = maplibregl.MercatorCoordinate.fromLngLat(a.pos, 0);
        const heading = dir === 1 ? a.bearing : a.bearing + 180;
        let pitch = 0;
        if (terrain) {
          const d = (v.half * k) / 1000;
          pitch = clamp(Math.atan2(ground(km + dir * d) - ground(km - dir * d), 2 * v.half * k), -0.2, 0.2);
        }
        v.obj.position.set((mc.x - origin.x) / unit, -(mc.y - origin.y) / unit, e - e0 + 0.25 * k);
        v.obj.rotation.set(0, -pitch, ((90 - heading) * Math.PI) / 180, 'ZYX');
        v.obj.scale.setScalar(k);
      }
      const local = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z).scale(new THREE.Vector3(unit, -unit, unit));
      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix as unknown as number[]).multiply(local);
      const canvas = map.getCanvas();
      if (canvas.width !== vw || canvas.height !== vh) {
        vw = canvas.width;
        vh = canvas.height;
        renderer.setViewport(0, 0, vw, vh);
      }
      renderer.resetState();
      renderer.render(scene, camera);
    },
  };
}
