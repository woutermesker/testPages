import { get as idbGet, set as idbSet } from 'idb-keyval';
import { POIS, type Lang, type Poi } from './data/pois';
import { LANGS, loc, tr } from './i18n';
import { clamp, type LngLat } from './lib/geo';
import { Matcher, type Fix } from './lib/matcher';
import { fetchOsmRoute, type OsmRoute } from './lib/osm';
import { bundledRoute, remapKm, Route, type Span } from './lib/route';
import { useStore, type Filter, type LiveStatus, type Snap } from './store';

/**
 * Journey engine. `rt` holds the fast-changing runtime state that the map reads every frame;
 * a snapshot for the interface is published to the store a few times per second.
 * Simulation and live GPS drive the same train position on the same route geometry.
 */
export const rt = {
  route: bundledRoute(),
  poiKm: {} as Record<string, number>,
  km: 0,
  speed: 0,
  heading: 0,
  pos: [7.7481, 46.0244] as LngLat,
  userPos: null as LngLat | null,
  userAcc: 0,
  scrubKm: null as number | null,
  version: 0,
};

const live = {
  watch: null as number | null,
  fix: null as Fix | null,
  baseKm: null as number | null,
  lastConfirmedT: 0,
  status: 'off' as LiveStatus,
  speed: 0,
  cap: 0,
  offDist: null as number | null,
};

let matcher = new Matcher(rt.route, 1);
let lastTick = 0;
let lastPublish = 0;
let maxSpeed = 0;
let maxAlt = 0;
const announced = new Set<string>();

function computePoiKm() {
  const out: Record<string, number> = {};
  for (const p of POIS) out[p.id] = rt.route.nearestKm(p.track ?? p.coord) ?? 0;
  rt.poiKm = out;
}
computePoiKm();

export function matchesFilter(p: Poi, filter: Filter, favs: string[]): boolean {
  if (filter === 'all') return true;
  if (filter === 'fav') return favs.includes(p.id);
  return p.cats.includes(filter);
}

export function sideFor(p: Poi, dir: 1 | -1): 'left' | 'right' | undefined {
  if (!p.side) return undefined;
  return dir === 1 ? p.side : p.side === 'left' ? 'right' : 'left';
}

// ---------- simulation ----------

export function seek(km: number) {
  rt.km = clamp(km, 0, rt.route.total);
  announced.clear();
  publish(true);
}

export function restart() {
  const s = useStore.getState();
  maxSpeed = 0;
  maxAlt = 0;
  seek(s.dir === 1 ? 0 : rt.route.total);
}

export function play() {
  const s = useStore.getState();
  if (s.mode !== 'sim') return;
  if ((s.dir === 1 && rt.km >= rt.route.total - 0.01) || (s.dir === -1 && rt.km <= 0.01)) restart();
  s.set({ playing: true, ...(s.camera === 'free' ? { camera: s.lastCamera } : {}) });
}

export function pause() {
  useStore.getState().set({ playing: false });
}

export function setDirection(dir: 1 | -1) {
  const s = useStore.getState();
  if (s.dir === dir) return;
  s.set({ dir });
  announced.clear();
  matcher.dir = dir;
  publish(true);
}

export function jumpToPoi(id: string) {
  const s = useStore.getState();
  if (s.mode === 'sim') seek(rt.poiKm[id] ?? 0);
}

// ---------- live GPS ----------

function setLive(status: LiveStatus) {
  live.status = status;
}

function capFor(km: number, dir: 1 | -1): number {
  let cap = km + dir * 3;
  for (const sp of rt.route.spans) {
    if (sp.kind !== 'tunnel' || sp.to - sp.from < 0.3) continue;
    const enter = dir === 1 ? sp.from : sp.to;
    const exit = dir === 1 ? sp.to : sp.from;
    if ((enter - km) * dir < 1.5 && (exit - km) * dir > 0 && (exit + dir * 0.8 - cap) * dir > 0) cap = exit + dir * 0.8;
  }
  return cap;
}

function onFix(pos: GeolocationPosition) {
  const c = pos.coords;
  const now = Date.now();
  const fix: Fix = { lng: c.longitude, lat: c.latitude, acc: c.accuracy, alt: c.altitude, heading: c.heading, speed: c.speed, t: now };
  live.fix = fix;
  rt.userPos = [fix.lng, fix.lat];
  rt.userAcc = fix.acc;
  const m = matcher.update(fix);
  if (m.status === 'confirmed' && m.km != null) {
    const first = live.baseKm == null;
    live.baseKm = m.km;
    live.lastConfirmedT = now;
    live.speed = fix.speed != null && fix.speed >= 0 ? fix.speed * 3.6 : matcher.speed;
    live.offDist = m.dist;
    live.cap = capFor(m.km, matcher.dir);
    setLive('confirmed');
    if (first || Math.abs(rt.km - m.km) > 2) rt.km = m.km;
    const s = useStore.getState();
    if (matcher.dir !== s.dir) s.set({ dir: matcher.dir });
  } else if (m.status === 'offroute') {
    live.offDist = m.dist;
    setLive('offroute');
  } else if (live.baseKm == null) setLive('poor');
}

function onFixError(err: GeolocationPositionError) {
  if (err.code === err.PERMISSION_DENIED) setLive('denied');
  else if (live.baseKm == null && live.status !== 'offroute') setLive('lost');
}

export function startLive() {
  const s = useStore.getState();
  stopWatch();
  live.baseKm = null;
  live.fix = null;
  live.offDist = null;
  rt.userPos = null;
  matcher.reset(s.dir);
  maxSpeed = 0;
  maxAlt = 0;
  announced.clear();
  s.set({ mode: 'live', playing: false });
  if (!('geolocation' in navigator)) {
    setLive('unsupported');
    return;
  }
  setLive('requesting');
  live.watch = navigator.geolocation.watchPosition(onFix, onFixError, { enableHighAccuracy: !s.battery, maximumAge: 2000, timeout: 30000 });
}

function stopWatch() {
  if (live.watch != null) navigator.geolocation.clearWatch(live.watch);
  live.watch = null;
}

export function stopLive() {
  stopWatch();
  setLive('off');
  rt.userPos = null;
  live.fix = null;
  live.baseKm = null;
  useStore.getState().set({ mode: 'sim', playing: false });
  publish(true);
}

function tickLive(now: number, dt: number, dir: 1 | -1) {
  if (live.baseKm == null) {
    rt.speed = 0;
    return;
  }
  const age = now - live.lastConfirmedT;
  // iPhones often go several seconds between fixes on a moving train; only call it an estimate after 20 s.
  if (live.status === 'confirmed' && age > 20000) setLive('estimated');
  if (live.status === 'estimated' && age > 20 * 60000) setLive('lost');
  let target = live.baseKm;
  if (live.status === 'confirmed') target += (dir * live.speed * Math.min(age, 3000)) / 3.6e6;
  else if (live.status === 'estimated') {
    target += (dir * live.speed * age) / 3.6e6;
    if ((target - live.cap) * dir > 0) target = live.cap;
  }
  target = clamp(target, 0, rt.route.total);
  rt.km += (target - rt.km) * (1 - Math.exp(-dt * 4));
  rt.speed = live.status === 'confirmed' || live.status === 'estimated' ? live.speed : 0;
}

// ---------- route geometry ----------

function applyRoute(route: Route) {
  const old = rt.route;
  rt.km = remapKm(old, route, rt.km);
  if (live.baseKm != null) live.baseKm = remapKm(old, route, live.baseKm);
  matcher.setRoute(route);
  rt.route = route;
  computePoiKm();
  rt.version++;
  publish(true);
}

const ROUTE_KEY = 'osm-route-v2';

/**
 * Loads the exact OpenStreetMap track. First choice is track.json, built from OpenStreetMap
 * when the app is deployed (and cached for offline use); then the on-device copy of an earlier
 * download; then a live download from the Overpass API.
 */
export async function loadRoute(force = false) {
  const st = useStore.getState();
  try {
    const res = await fetch('./track.json', { cache: force ? 'reload' : 'default' });
    if (res.ok) {
      const t = (await res.json()) as { coords: LngLat[]; spans: Span[] };
      if (t.coords?.length > 500) {
        applyRoute(Route.fromGeometry(t.coords, t.spans ?? []));
        st.set({ routeState: 'osm', routeError: null });
        return;
      }
    }
  } catch {
    /* not deployed with a track file, or offline without a cached copy */
  }
  if (!force) {
    try {
      const cached = (await idbGet(ROUTE_KEY)) as OsmRoute | undefined;
      if (cached && cached.coords?.length > 500) {
        applyRoute(Route.fromGeometry(cached.coords, cached.spans));
        st.set({ routeState: 'osm' });
        return;
      }
    } catch {
      /* storage unavailable */
    }
  }
  st.set({ routeState: 'loading' });
  try {
    const r = await fetchOsmRoute();
    applyRoute(Route.fromGeometry(r.coords, r.spans));
    idbSet(ROUTE_KEY, r).catch(() => {});
    st.set({ routeState: 'osm', routeError: null });
  } catch (e) {
    st.set({ routeState: rt.route.source === 'osm' ? 'osm' : 'failed', routeError: e instanceof Error ? e.message : String(e) });
  }
}

// ---------- audio, notifications, wake lock ----------

export function speak(text: string, lang: Lang) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGS.find((l) => l.id === lang)!.speech;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {
    /* speech not supported */
  }
}

export function stopSpeaking() {
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

export async function enableNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

async function notifyUser(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: './icon-192.png', tag: 'gex-highlight' });
    else new Notification(title, { body });
  } catch {
    /* ignore */
  }
}

let wake: { release: () => Promise<void> } | null = null;
async function updateWake() {
  const s = useStore.getState();
  const want = !s.battery && (s.mode === 'live' || s.playing) && document.visibilityState === 'visible';
  try {
    if (want && !wake) {
      const lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void>; addEventListener: (e: string, f: () => void) => void }> } }).wakeLock?.request('screen');
      if (lock) {
        wake = lock;
        lock.addEventListener('release', () => (wake = null));
      }
    } else if (!want && wake) {
      await wake.release();
      wake = null;
    }
  } catch {
    wake = null;
  }
}

// ---------- frame tick and snapshot ----------

export function tick() {
  const now = Date.now();
  const s = useStore.getState();
  const dt = lastTick ? Math.min(0.5, (now - lastTick) / 1000) : 0;
  lastTick = now;
  if (s.mode === 'sim') {
    if (s.playing) {
      const v = rt.route.speedAt(rt.km, s.dir);
      rt.km = clamp(rt.km + (s.dir * v * s.rate * dt) / 3600, 0, rt.route.total);
      rt.speed = v;
      if ((s.dir === 1 && rt.km >= rt.route.total) || (s.dir === -1 && rt.km <= 0)) {
        rt.speed = 0;
        s.set({ playing: false });
      }
    } else rt.speed = 0;
  } else tickLive(now, dt, s.dir);
  const a = rt.route.at(rt.km);
  rt.pos = a.pos;
  rt.heading = s.dir === 1 ? a.bearing : (a.bearing + 180) % 360;
  if (now - lastPublish > 250) publish();
}

function publish(force = false) {
  const now = Date.now();
  if (!force && now - lastPublish < 100) return;
  lastPublish = now;
  const s = useStore.getState();
  const route = rt.route;
  const km = rt.km;
  const dir = s.dir;
  const a = route.at(km);
  const liveNow = s.mode === 'live';
  const gpsAlt = liveNow && live.status === 'confirmed' && live.fix?.alt != null ? live.fix.alt : null;
  const alt = gpsAlt ?? route.eleAt(km);
  const moving = liveNow ? live.status === 'confirmed' || live.status === 'estimated' : s.playing;
  if (moving) {
    maxSpeed = Math.max(maxSpeed, rt.speed);
    maxAlt = Math.max(maxAlt, alt);
  }
  const here = route.minutesAt(km);
  const st = route.nextStation(km, dir, false);
  const dest = dir === 1 ? route.total : 0;
  let nextPoi: Snap['nextPoi'] = null;
  let nearest: string | null = null;
  let nearestD = Infinity;
  for (const p of POIS) {
    const pk = rt.poiKm[p.id];
    const d = (pk - km) * dir;
    if (Math.abs(pk - km) < nearestD) {
      nearestD = Math.abs(pk - km);
      nearest = p.id;
    }
    if (d > 0.05 && matchesFilter(p, s.filter, s.favs) && (!nextPoi || d < nextPoi.dist)) nextPoi = { id: p.id, dist: d, min: Math.abs(route.minutesAt(pk) - here) };
  }
  const tunnel = route.spanAt(km, 'tunnel');
  const snap: Snap = {
    km,
    total: route.total,
    speed: rt.speed,
    speedEst: liveNow && live.status !== 'confirmed',
    alt,
    altFromGps: gpsAlt != null,
    heading: rt.heading,
    maxSpeed,
    maxAlt,
    travelled: dir === 1 ? km : route.total - km,
    remaining: dir === 1 ? route.total - km : km,
    nextStation: st ? { id: st.id, name: st.name, dist: Math.abs(st.rkm - km), min: Math.abs(route.minutesAt(st.rkm) - here) } : null,
    remainingMin: Math.abs(route.minutesAt(dest) - here),
    nextPoi,
    nearestPoi: nearest,
    tunnel: tunnel ? tunnel.name ?? '' : null,
    live: liveNow ? live.status : 'off',
    acc: liveNow && live.fix ? live.fix.acc : null,
    confirmedAgo: liveNow && live.baseKm != null ? Math.round((now - live.lastConfirmedT) / 1000) : null,
    offDist: liveNow ? live.offDist : null,
    lat: a.pos[1],
    lng: a.pos[0],
  };
  const patch: Partial<ReturnType<typeof useStore.getState>> = { snap };
  if (nextPoi && moving && !announced.has(nextPoi.id) && (nextPoi.min <= 4 || nextPoi.dist <= 2)) {
    announced.add(nextPoi.id);
    const poi = POIS.find((p) => p.id === nextPoi!.id)!;
    patch.toast = poi.id;
    const side = sideFor(poi, dir);
    const sideText = side ? ` ${tr(s.lang, side === 'left' ? 'leftSide' : 'rightSide')}.` : '';
    if (s.audio) speak(`${loc(s.lang, poi.name)}. ${loc(s.lang, poi.summary)}${sideText}`, s.lang);
    if (s.notify) notifyUser(`${tr(s.lang, 'comingUp')}: ${loc(s.lang, poi.name)}`, loc(s.lang, poi.summary) + sideText);
  }
  s.set(patch);
}

let started = false;
export function initEngine() {
  if (started) return;
  started = true;
  useStore.subscribe((s, prev) => {
    if (s.playing !== prev.playing || s.mode !== prev.mode || s.battery !== prev.battery) updateWake();
    if (s.filter !== prev.filter || s.favs !== prev.favs || s.lang !== prev.lang) publish(true);
  });
  document.addEventListener('visibilitychange', () => {
    updateWake();
    lastTick = 0;
  });
  publish(true);
  loadRoute();
}

/** Test hook: lets automated checks inspect the engine without touching the interface. */
if (typeof window !== 'undefined') (window as unknown as { __gex?: unknown }).__gex = { rt, live, seek, loadRoute };
