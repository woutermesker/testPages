import maplibregl, { type GeoJSONSource, type Map as MlMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { POIS } from '../data/pois';
import { STATIONS } from '../data/stations';
import { rt, seek, tick } from '../engine';
import { loc } from '../i18n';
import { destination, haversine, lerp, lerpAngle, type LngLat } from '../lib/geo';
import type { Route } from '../lib/route';
import { useStore, type CameraMode, type State } from '../store';
import { applyMode, baseStyle, watchTiles } from './styles';

/** Imperative map actions used by the interface. */
export const mapApi = {
  fitRoute: () => {},
  flyTo: (_p: LngLat, _zoom?: number) => {},
  orient: (_o: 'north' | 'travel') => {},
};

/** Cameras that steer the map themselves. 'free' and 'orbit' leave zoom, rotation and tilt to the user. */
const isTracking = (c: CameraMode) => c !== 'free' && c !== 'orbit';

const FLY_SEQUENCE: CameraMode[] = ['heli', 'follow', 'window', 'cab', 'top'];
const FOV = 0.6435011087932844;

const isDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
const isWide = () => window.innerWidth >= 900;

function mercFractions(route: Route): Float64Array {
  const f = new Float64Array(route.coords.length);
  const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  for (let i = 1; i < route.coords.length; i++) {
    const a = route.coords[i - 1];
    const b = route.coords[i];
    f[i] = f[i - 1] + Math.hypot(((b[0] - a[0]) * Math.PI) / 180, my(b[1]) - my(a[1]));
  }
  const total = f[f.length - 1] || 1;
  for (let i = 0; i < f.length; i++) f[i] /= total;
  return f;
}

function spanData(route: Route, kind: 'tunnel' | 'bridge') {
  return {
    type: 'FeatureCollection' as const,
    features: route.spans
      .filter((s) => s.kind === kind)
      .map((s) => ({ type: 'Feature' as const, properties: { name: s.name ?? '' }, geometry: { type: 'LineString' as const, coordinates: route.slice(s.from, s.to) } })),
  };
}

function padding(s: State) {
  if (s.immersive) return { top: 0, bottom: 0, left: 0, right: 0 };
  if (isWide()) return { top: 0, bottom: 0, left: 420, right: 0 };
  return { top: 60, bottom: s.sheet === 0 ? 150 : Math.round(window.innerHeight * 0.46), left: 0, right: 0 };
}

export default function MapView() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current!;
    const s0 = useStore.getState();
    let map: MlMap;
    try {
      map = new maplibregl.Map({
        container,
        style: baseStyle(isDark()),
        center: [8.8, 46.52],
        zoom: 7.3,
        minZoom: 6,
        maxPitch: 85,
        maxBounds: [
          [4.8, 44.4],
          [12.8, 48.8],
        ],
        attributionControl: false,
        antialias: !s0.battery,
        pixelRatio: s0.battery ? 1 : Math.min(window.devicePixelRatio || 1, 2),
      });
    } catch {
      container.classList.add('no-webgl');
      return;
    }
    (window as unknown as { __map?: MlMap }).__map = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.touchZoomRotate.enable();
    watchTiles(map, (down) => {
      if (useStore.getState().tilesDown !== down) useStore.getState().set({ tilesDown: down });
    });

    let fractions = mercFractions(rt.route);
    let seenVersion = rt.version;
    let disposed = false;
    const markers: maplibregl.Marker[] = [];
    const poiEls = new Map<string, HTMLElement>();

    // ----- markers -----
    const poiNearStation = (lng: number, lat: number) => POIS.some((p) => p.cats.includes('station') && haversine(p.track ?? p.coord, [lng, lat]) < 400);
    const stationMarkers: { id: string; marker: maplibregl.Marker }[] = [];
    const poiMarkers: { id: string; marker: maplibregl.Marker }[] = [];
    for (const st of STATIONS) {
      if (st.ret || st.id === 'landwasser-v' || poiNearStation(st.lng, st.lat)) continue;
      const el = document.createElement('div');
      el.className = `st-m ${st.stop ? 'stop' : st.major ? 'major' : 'minor'}`;
      el.innerHTML = '<i></i><span></span>';
      el.querySelector('span')!.textContent = st.name;
      const marker = new maplibregl.Marker({ element: el }).setLngLat([st.lng, st.lat]).addTo(map);
      markers.push(marker);
      stationMarkers.push({ id: st.id, marker });
    }
    for (const p of POIS) {
      const el = document.createElement('button');
      const cat = p.cats.includes('station') ? 'station' : p.cats.includes('engineering') ? 'engineering' : p.cats.includes('photo') ? 'photo' : 'scenic';
      const atStop = cat === 'station' && STATIONS.some((st) => st.stop && haversine(p.track ?? p.coord, [st.lng, st.lat]) < 400);
      el.className = `poi-m ${cat} ${p.visible} ${atStop ? 'stop' : ''} ${['zermatt', 'brig', 'andermatt', 'chur', 'stmoritz'].includes(p.id) ? 'key' : ''}`;
      el.innerHTML = '<i></i><span></span>';
      el.querySelector('span')!.textContent = p.short ?? loc(s0.lang, p.name);
      el.setAttribute('aria-label', loc(s0.lang, p.name));
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        useStore.getState().openPoi(p.id);
      });
      poiEls.set(p.id, el);
      const marker = new maplibregl.Marker({ element: el }).setLngLat(p.coord).addTo(map);
      markers.push(marker);
      if (p.cats.includes('station')) poiMarkers.push({ id: p.id, marker });
    }
    const mk = (cls: string) => {
      const el = document.createElement('div');
      el.className = cls;
      return new maplibregl.Marker({ element: el });
    };
    const posMarker = mk('pos-m').setLngLat(rt.pos).addTo(map);
    const userMarker = mk('user-m');
    const scrubMarker = mk('scrub-m');
    let userShown = false;
    let trainLoaded = false;
    let scrubShown = false;

    const setZoomClass = () => {
      const z = map.getZoom();
      container.dataset.z = z < 9.3 ? 'low' : z < 11.6 ? 'mid' : 'high';
    };
    setZoomClass();
    map.on('zoom', setZoomClass);
    // With a tilted camera, distant markers would pile up on the horizon: hide them.
    let lastCull = 0;
    const cull = () => {
      const now = performance.now();
      if (now - lastCull < 180) return;
      lastCull = now;
      const pitch = map.getPitch();
      const c = map.getCenter();
      const mpp = (78271.517 * Math.cos((c.lat * Math.PI) / 180)) / Math.pow(2, map.getZoom());
      const reach = pitch > 45 ? Math.max(350, map.getCanvas().clientHeight * mpp * 3.5) : Infinity;
      for (const m of markers) {
        const ll = m.getLngLat();
        m.getElement().classList.toggle('far', haversine([c.lng, c.lat], [ll.lng, ll.lat]) > reach);
      }
    };
    map.on('move', cull);

    const syncUi = (s: State, prev?: State) => {
      container.classList.toggle('no-labels', !s.labels);
      if (!prev || s.poi !== prev.poi || s.favs !== prev.favs || s.filter !== prev.filter || s.lang !== prev.lang) {
        for (const p of POIS) {
          const el = poiEls.get(p.id)!;
          el.classList.toggle('sel', s.poi === p.id);
          el.classList.toggle('fav', s.favs.includes(p.id));
          el.classList.toggle('dim', s.filter !== 'all' && !(s.filter === 'fav' ? s.favs.includes(p.id) : p.cats.includes(s.filter)));
          el.querySelector('span')!.textContent = p.short ?? loc(s.lang, p.name);
        }
      }
    };
    syncUi(s0);

    // ----- route layers -----
    const lineColors = () => {
      const dark = isDark() || ['satellite', 'terrain'].includes(useStore.getState().mapMode);
      return { done: dark ? '#7d8188' : '#9aa0a6', casing: dark ? '#0c0d0f' : '#ffffff', dash: dark ? '#0c0d0f' : '#ffffff', bridge: dark ? '#e3e5e8' : '#3a3d42' };
    };
    const setGradient = () => {
      if (!map.getLayer('route')) return;
      const a = rt.route.at(rt.km);
      const span = rt.route.km[a.seg + 1] - rt.route.km[a.seg];
      const t = span > 0 ? (rt.km - rt.route.km[a.seg]) / span : 0;
      const f = Math.min(0.999999, Math.max(0.000001, lerp(fractions[a.seg], fractions[a.seg + 1], t)));
      const c = lineColors();
      const dir = useStore.getState().dir;
      map.setPaintProperty('route', 'line-gradient', ['step', ['line-progress'], dir === 1 ? c.done : '#D5001C', f, dir === 1 ? '#D5001C' : c.done]);
    };
    // With the real track loaded, station markers sit on the rails at their located chainage.
    const snapMarkers = () => {
      const route = rt.route;
      if (route.source !== 'osm') return;
      for (const { id, marker } of stationMarkers) {
        const s = route.stations.find((x) => x.id === id && !x.ret);
        if (s) marker.setLngLat(route.at(s.rkm).pos);
      }
      for (const { id, marker } of poiMarkers) {
        const p = POIS.find((x) => x.id === id)!;
        const pos = route.at(rt.poiKm[id] ?? 0).pos;
        if (haversine(pos, p.track ?? p.coord) < 600) marker.setLngLat(pos);
      }
    };
    const setRouteData = () => {
      snapMarkers();
      (map.getSource('route') as GeoJSONSource | undefined)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: rt.route.coords } });
      (map.getSource('tunnels') as GeoJSONSource | undefined)?.setData(spanData(rt.route, 'tunnel'));
      (map.getSource('bridges') as GeoJSONSource | undefined)?.setData(spanData(rt.route, 'bridge'));
      fractions = mercFractions(rt.route);
      setGradient();
    };
    const restyle = () => {
      const s = useStore.getState();
      applyMode(map, { mode: s.mapMode, dark: isDark(), labels: s.labels, rail: s.rail, exaggeration: s.exaggeration });
      const c = lineColors();
      if (map.getLayer('route-casing')) {
        map.setPaintProperty('route-casing', 'line-color', c.casing);
        map.setPaintProperty('tunnels', 'line-color', c.dash);
        map.setPaintProperty('bridges', 'line-color', c.bridge);
        setGradient();
      }
    };

    const fitRoute = (animate = true) => {
      const b = new maplibregl.LngLatBounds();
      for (const st of STATIONS) b.extend([st.lng, st.lat]);
      const pad = padding(useStore.getState());
      useStore.getState().setCamera('free');
      map.fitBounds(b, { padding: { top: pad.top + 50, bottom: pad.bottom + 40, left: pad.left + 40, right: pad.right + 60 }, pitch: 0, bearing: 0, duration: animate ? 1200 : 0 });
    };
    mapApi.fitRoute = () => fitRoute(true);
    mapApi.flyTo = (p, zoom) => {
      useStore.getState().setCamera('free');
      map.flyTo({ center: p, zoom: zoom ?? Math.max(map.getZoom(), 12.5), duration: 900, padding: padding(useStore.getState()) });
    };

    map.once('style.load', () => {
      if (disposed) return;
      const c = lineColors();
      map.addSource('route', { type: 'geojson', lineMetrics: true, tolerance: 0.2, data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: rt.route.coords } } });
      map.addSource('tunnels', { type: 'geojson', data: spanData(rt.route, 'tunnel') });
      map.addSource('bridges', { type: 'geojson', data: spanData(rt.route, 'bridge') });
      const w = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 7, a, 15, b] as unknown as number;
      map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.casing, 'line-width': w(5, 9), 'line-opacity': 0.9 } });
      map.addLayer({ id: 'bridges', type: 'line', source: 'bridges', minzoom: 11, paint: { 'line-color': c.bridge, 'line-width': 1.6, 'line-gap-width': w(5, 9) } });
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#D5001C', 'line-width': w(3, 5.5) } });
      map.addLayer({ id: 'tunnels', type: 'line', source: 'tunnels', paint: { 'line-color': c.dash, 'line-width': w(1.6, 3), 'line-dasharray': [1.4, 1.6] } });
      restyle();
      fitRoute(false);
      map.on('click', 'route', (e) => {
        const s = useStore.getState();
        if (s.mode !== 'sim') return;
        const km = rt.route.nearestKm([e.lngLat.lng, e.lngLat.lat], rt.km);
        if (km != null) seek(km);
      });
      // The 3D train (Three.js) is loaded on demand so the map appears first.
      import('./TrainLayer').then(({ createTrainLayer }) => {
        if (!disposed && !map.getLayer('train')) {
          map.addLayer(createTrainLayer(map));
          trainLoaded = true;
        }
      });
    });

    // ----- camera -----
    const cam = { lng: 8.8, lat: 46.52, zoom: 7.3, pitch: 0, bearing: 0, active: false };
    // User input decides what happens to a train-following camera: a one-finger pan leaves the
    // train ('free'); zooming, pinching or rotating keeps it centred ('orbit'). Raw input is used
    // because the per-frame camera update cancels MapLibre's own gesture handling.
    let switchedByGesture = false;
    const switchCamera = (c: CameraMode) => {
      switchedByGesture = true;
      useStore.getState().setCamera(c);
      switchedByGesture = false;
    };
    const canvasBox = map.getCanvasContainer();
    const pointers = new Map<number, { x: number; y: number }>();
    let orbitDrag: { x: number; y: number; bearing: number; pitch: number } | null = null;
    let manualPan: { x: number; y: number } | null = null; // finishes a pan that began under a tracking camera
    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = useStore.getState().camera;
      if (isTracking(c) && (pointers.size >= 2 || e.button === 2)) switchCamera('orbit');
      orbitDrag = useStore.getState().camera === 'orbit' && pointers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, bearing: map.getBearing(), pitch: map.getPitch() } : null;
      manualPan = null;
    };
    const onPointerMove = (e: PointerEvent) => {
      const start = pointers.get(e.pointerId);
      if (!start) return;
      if (pointers.size === 1 && isTracking(useStore.getState().camera) && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
        switchCamera('free');
        manualPan = { x: e.clientX, y: e.clientY };
        return;
      }
      if (manualPan && pointers.size === 1) {
        map.panBy([manualPan.x - e.clientX, manualPan.y - e.clientY], { duration: 0 });
        manualPan = { x: e.clientX, y: e.clientY };
        return;
      }
      if (!orbitDrag || pointers.size !== 1) return;
      map.jumpTo({ bearing: orbitDrag.bearing - (e.clientX - orbitDrag.x) * 0.4, pitch: Math.max(0, Math.min(80, orbitDrag.pitch - (e.clientY - orbitDrag.y) * 0.3)) });
    };
    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      orbitDrag = null;
      manualPan = null;
    };
    const onWheel = () => {
      if (isTracking(useStore.getState().camera)) switchCamera('orbit');
    };
    canvasBox.addEventListener('pointerdown', onPointerDown, true);
    canvasBox.addEventListener('wheel', onWheel, { capture: true, passive: true });
    canvasBox.addEventListener('dblclick', onWheel, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    const setOrbitHandlers = (orbit: boolean) => {
      container.classList.toggle('orbit', orbit);
      if (orbit) {
        map.dragPan.disable();
        map.scrollZoom.enable({ around: 'center' });
        map.touchZoomRotate.enable({ around: 'center' });
      } else {
        map.dragPan.enable();
        map.scrollZoom.enable();
        map.touchZoomRotate.enable();
      }
    };
    mapApi.orient = (o) => {
      const c = useStore.getState().camera;
      if (isTracking(c)) return; // tracking cameras apply the orientation themselves
      map.easeTo({ bearing: o === 'north' ? 0 : rt.heading, duration: 700 });
    };
    const cameraTarget = (mode: CameraMode, s: State, now: number) => {
      const h = rt.heading;
      const pos = rt.pos;
      const reach = (zoom: number, pitch: number) => {
        const mpp = (78271.517 * Math.cos((pos[1] * Math.PI) / 180)) / Math.pow(2, zoom);
        return (0.5 / Math.tan(FOV / 2)) * map.getCanvas().clientHeight * mpp * Math.sin((pitch * Math.PI) / 180);
      };
      switch (mode) {
        case 'heli':
          return { center: pos, zoom: 14.2, pitch: 62, bearing: (h + 35 + (now / 1000) * 3) % 360 };
        case 'cab':
          return { center: destination(pos, h, reach(18.8, 82) + 6), zoom: 18.8, pitch: 82, bearing: h };
        case 'window': {
          const side = s.windowSide === 'right' ? 90 : -90;
          return { center: destination(pos, h + side, reach(17.6, 79)), zoom: 17.6, pitch: 79, bearing: (h + side + 360) % 360 };
        }
        case 'top':
          return { center: pos, zoom: 15.2, pitch: 0, bearing: s.orientation === 'travel' ? h : 0 };
        default:
          return { center: pos, zoom: 16.2, pitch: 64, bearing: s.orientation === 'travel' ? h : 0 };
      }
    };

    // ----- frame loop -----
    let raf = 0;
    let last = performance.now();
    let lastKm = -1;
    let lastGradient = 0;
    let frame = 0;
    let fpsCount = 0;
    let fpsSince = last;
    let ratio = map.getPixelRatio();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = useStore.getState();
      frame++;
      if (s.battery && frame % 5 !== 0) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      tick();
      if (rt.version !== seenVersion) {
        seenVersion = rt.version;
        setRouteData();
      }
      posMarker.setLngLat(rt.pos);
      const el = posMarker.getElement();
      const state = s.mode === 'sim' ? 'sim' : s.snap.live;
      if (el.dataset.state !== state) el.dataset.state = state;
      const zoomNow = map.getZoom();
      const pxPerMetre = Math.pow(2, zoomNow) / (78271.517 * Math.cos((rt.pos[1] * Math.PI) / 180));
      const trainVisible = trainLoaded && (s.realScale ? 1 : Math.min(60, Math.max(1, Math.pow(2, 18 - zoomNow)))) * 16 * pxPerMetre > 24 && !(map.getTerrain() && rt.route.spanAt(rt.km, 'tunnel'));
      el.classList.toggle('ghost', trainVisible && (state === 'sim' || state === 'confirmed'));
      if (rt.userPos && s.mode === 'live') {
        userMarker.setLngLat(rt.userPos);
        if (!userShown) userMarker.addTo(map);
        userShown = true;
      } else if (userShown) {
        userMarker.remove();
        userShown = false;
      }
      if (rt.scrubKm != null) {
        scrubMarker.setLngLat(rt.route.at(rt.scrubKm).pos);
        if (!scrubShown) scrubMarker.addTo(map);
        scrubShown = true;
      } else if (scrubShown) {
        scrubMarker.remove();
        scrubShown = false;
      }
      if (now - lastGradient > 200 && rt.km !== lastKm) {
        lastGradient = now;
        setGradient();
      }
      const camMode = useStore.getState().camera;
      if (camMode === 'orbit') {
        cam.active = false;
        // Keep the train in the centre unless the user or an animation is moving the map.
        if (!map.isMoving() && pointers.size === 0) {
          const c = map.getCenter();
          const d = haversine([c.lng, c.lat], rt.pos);
          if (d > 0.5) {
            const k = 1 - Math.exp(-dt * 7);
            map.jumpTo({ center: d > 20000 ? rt.pos : [lerp(c.lng, rt.pos[0], k), lerp(c.lat, rt.pos[1], k)] });
          }
        }
      } else if (camMode !== 'free') {
        if (!cam.active) {
          const c = map.getCenter();
          Object.assign(cam, { lng: c.lng, lat: c.lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), active: true });
        }
        const mode = s.camera === 'fly' ? FLY_SEQUENCE[Math.floor(now / 14000) % FLY_SEQUENCE.length] : s.camera;
        const t = cameraTarget(mode, s, now);
        const fast = 1 - Math.exp(-dt * 5);
        const slow = 1 - Math.exp(-dt * 2);
        cam.lng = lerp(cam.lng, t.center[0], fast);
        cam.lat = lerp(cam.lat, t.center[1], fast);
        cam.zoom = lerp(cam.zoom, t.zoom, slow);
        cam.pitch = lerp(cam.pitch, t.pitch, slow);
        cam.bearing = lerpAngle((cam.bearing + 360) % 360, t.bearing, slow);
        map.jumpTo({ center: [cam.lng, cam.lat], zoom: cam.zoom, pitch: cam.pitch, bearing: cam.bearing });
      } else cam.active = false;
      if (rt.km !== lastKm) {
        lastKm = rt.km;
        map.triggerRepaint();
      }
      // Adaptive quality: drop the render resolution if the device cannot keep up.
      fpsCount++;
      if (now - fpsSince > 3000) {
        const fps = (fpsCount * 1000) / (now - fpsSince);
        fpsCount = 0;
        fpsSince = now;
        if (!s.battery && fps < 22 && ratio > 1 && (s.playing || s.mode === 'live')) {
          ratio = Math.max(1, ratio - 0.5);
          map.setPixelRatio(ratio);
        }
      }
    };
    raf = requestAnimationFrame(loop);

    // ----- reactions to settings -----
    const unsub = useStore.subscribe((s, prev) => {
      if (s.mapMode !== prev.mapMode || s.labels !== prev.labels || s.rail !== prev.rail || s.exaggeration !== prev.exaggeration) {
        if (map.isStyleLoaded() || map.getLayer('route')) restyle();
        if (s.mapMode === 'terrain' && prev.mapMode !== 'terrain' && s.camera === 'free' && map.getPitch() < 30) map.easeTo({ pitch: 58, duration: 900 });
        if (s.mapMode !== 'terrain' && prev.mapMode === 'terrain' && s.camera === 'free') map.easeTo({ pitch: 0, duration: 700 });
      }
      if (s.battery !== prev.battery) {
        ratio = s.battery ? 1 : Math.min(window.devicePixelRatio || 1, 2);
        map.setPixelRatio(ratio);
      }
      if (s.sheet !== prev.sheet || s.immersive !== prev.immersive) map.easeTo({ padding: padding(s), duration: 350 });
      if (s.dir !== prev.dir) setGradient();
      if (s.realScale !== prev.realScale) map.triggerRepaint();
      if (s.camera !== prev.camera) {
        setOrbitHandlers(s.camera === 'orbit');
        // Chosen from the menu: bring the train into a close, tilted view first.
        if (s.camera === 'orbit' && !switchedByGesture) map.easeTo({ center: rt.pos, zoom: Math.max(map.getZoom(), 15), pitch: Math.max(map.getPitch(), 50), duration: 900 });
      }
      syncUi(s, prev);
    });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => map.getLayer('route') && restyle();
    mq.addEventListener('change', onScheme);
    const onResize = () => map.resize();
    window.addEventListener('resize', onResize);
    map.setPadding(padding(s0));

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      unsub();
      canvasBox.removeEventListener('pointerdown', onPointerDown, true);
      canvasBox.removeEventListener('wheel', onWheel, true);
      canvasBox.removeEventListener('dblclick', onWheel, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      mq.removeEventListener('change', onScheme);
      window.removeEventListener('resize', onResize);
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, []);

  return <div ref={ref} className="map-root" />;
}
