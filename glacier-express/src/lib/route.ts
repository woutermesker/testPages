import { KNOWN_TUNNELS, STATIONS, type Station } from '../data/stations';
import { bearing, clamp, haversine, lerp, projectOnSegment, type LngLat } from './geo';

export interface Span {
  from: number;
  to: number;
  kind: 'tunnel' | 'bridge';
  name?: string;
}
export interface RouteStation extends Station {
  rkm: number;
}
export interface Cand {
  km: number;
  dist: number;
  seg: number;
}
export type RouteSource = 'bundled' | 'osm';

const CELL = 0.004;

export class Route {
  readonly coords: LngLat[];
  readonly km: number[];
  readonly total: number;
  readonly source: RouteSource;
  spans: Span[];
  stations: RouteStation[] = [];
  private grid = new Map<string, number[]>();
  /** Vertices where the track doubles back on itself (the reversal at Chur). */
  private reversals: number[] = [];

  constructor(coords: LngLat[], km: number[], source: RouteSource, spans: Span[] = [], stationKm?: number[]) {
    this.coords = coords;
    this.km = km;
    this.total = km[km.length - 1];
    this.source = source;
    this.spans = spans;
    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const x0 = Math.floor(Math.min(a[0], b[0]) / CELL);
      const x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], b[1]) / CELL);
      const y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const k = x + ':' + y;
          const cell = this.grid.get(k);
          if (cell) cell.push(i);
          else this.grid.set(k, [i]);
        }
    }
    for (let i = 1; i < coords.length - 1; i++) {
      const turn = Math.abs(((bearing(coords[i], coords[i + 1]) - bearing(coords[i - 1], coords[i]) + 540) % 360) - 180);
      if (turn > 120) this.reversals.push(i);
    }
    this.stations = stationKm ? STATIONS.map((s, i) => ({ ...s, rkm: stationKm[i] })) : this.locateStations();
    if (!this.spans.some((s) => s.kind === 'tunnel')) {
      for (const t of KNOWN_TUNNELS) {
        const a = this.nearestKm(t.a);
        const b = this.nearestKm(t.b);
        if (a != null && b != null) this.spans.push({ from: Math.min(a, b), to: Math.max(a, b), kind: 'tunnel', name: t.name });
      }
      this.spans.sort((p, q) => p.from - q.from);
    }
  }

  /** Approximate track through the station coordinates, calibrated to official chainage. */
  static bundled(): Route {
    const coords: LngLat[] = STATIONS.map((s) => [s.lng, s.lat]);
    const raw = [0];
    for (let i = 1; i < coords.length; i++) raw.push(raw[i - 1] + haversine(coords[i - 1], coords[i]) / 1000);
    const km = raw.slice();
    let prev = 0;
    for (let i = 1; i < STATIONS.length; i++) {
      const anchor = STATIONS[i].km;
      if (anchor == null) continue;
      const a0 = STATIONS[prev].km ?? 0;
      for (let j = prev; j <= i; j++) km[j] = a0 + ((raw[j] - raw[prev]) / (raw[i] - raw[prev])) * (anchor - a0);
      prev = i;
    }
    return new Route(coords, km, 'bundled', [], km);
  }

  /** Real track geometry (for example from OpenStreetMap); chainage is measured along it. */
  static fromGeometry(coords: LngLat[], spans: Span[]): Route {
    const km = [0];
    for (let i = 1; i < coords.length; i++) km.push(km[i - 1] + haversine(coords[i - 1], coords[i]) / 1000);
    return new Route(coords, km, 'osm', spans);
  }

  private locateStations(): RouteStation[] {
    const ref = bundledRoute();
    const found: number[] = [];
    let prev = -0.3;
    for (const s of STATIONS) {
      const cands = this.project([s.lng, s.lat], 1500).filter((c) => c.km > prev + 0.05);
      if (!cands.length) {
        found.push(NaN);
        continue;
      }
      const best = Math.min(...cands.map((c) => c.dist));
      const pick = cands.filter((c) => c.dist <= best + 60).sort((a, b) => a.km - b.km)[0];
      found.push(pick.km);
      prev = pick.km;
    }
    if (isNaN(found[0])) found[0] = 0;
    if (isNaN(found[found.length - 1])) found[found.length - 1] = this.total;
    for (let i = 0; i < found.length; i++) {
      if (!isNaN(found[i])) continue;
      let a = i - 1;
      let b = i + 1;
      while (isNaN(found[b])) b++;
      const ra = ref.stations[a].rkm;
      const rb = ref.stations[b].rkm;
      found[i] = lerp(found[a], found[b], rb > ra ? (ref.stations[i].rkm - ra) / (rb - ra) : 0.5);
    }
    return STATIONS.map((s, i) => ({ ...s, rkm: found[i] }));
  }

  private segAt(km: number): number {
    let lo = 0;
    let hi = this.km.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.km[mid] <= km) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  at(kmIn: number): { pos: LngLat; bearing: number; seg: number } {
    const km = clamp(kmIn, 0, this.total);
    const i = this.segAt(km);
    const a = this.coords[i];
    const b = this.coords[i + 1];
    const span = this.km[i + 1] - this.km[i];
    const t = span > 0 ? (km - this.km[i]) / span : 0;
    return { pos: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], bearing: bearing(a, b), seg: i };
  }

  private interp(km: number, pick: (s: RouteStation) => number | undefined): number {
    let a: RouteStation | undefined;
    let b: RouteStation | undefined;
    for (const s of this.stations) {
      if (pick(s) == null) continue;
      if (s.rkm <= km) a = s;
      else {
        b = s;
        break;
      }
    }
    if (!a) return pick(b!)!;
    if (!b) return pick(a)!;
    return lerp(pick(a)!, pick(b)!, (km - a.rkm) / Math.max(1e-6, b.rkm - a.rkm));
  }

  /** Track elevation estimate (m), interpolated between published station altitudes. */
  eleAt(km: number): number {
    return this.interp(km, (s) => s.ele);
  }

  /** Typical timetable minutes from Zermatt at this chainage. */
  minutesAt(km: number): number {
    return this.interp(km, (s) => s.min);
  }

  /** Typical speed (km/h) on this section, derived from the timetable. */
  speedAt(km: number, dir: 1 | -1): number {
    const d = 0.4 * dir;
    const k0 = clamp(km, 0, this.total);
    const k1 = clamp(km + d, 0, this.total);
    const dm = Math.abs(this.minutesAt(k1) - this.minutesAt(k0));
    if (dm < 1e-6) return 40;
    return clamp((Math.abs(k1 - k0) / dm) * 60, 18, 90);
  }

  /** All distinct places on the route within `radius` metres of p (one per pass of the track). */
  project(p: LngLat, radius: number): Cand[] {
    const rx = radius / (111320 * Math.cos((p[1] * Math.PI) / 180));
    const ry = radius / 110540;
    const segs = new Set<number>();
    for (let x = Math.floor((p[0] - rx) / CELL); x <= Math.floor((p[0] + rx) / CELL); x++)
      for (let y = Math.floor((p[1] - ry) / CELL); y <= Math.floor((p[1] + ry) / CELL); y++) {
        const cell = this.grid.get(x + ':' + y);
        if (cell) for (const i of cell) segs.add(i);
      }
    const hits: Cand[] = [];
    for (const i of segs) {
      const r = projectOnSegment(p, this.coords[i], this.coords[i + 1]);
      if (r.dist <= radius) hits.push({ km: lerp(this.km[i], this.km[i + 1], r.t), dist: r.dist, seg: i });
    }
    hits.sort((a, b) => a.km - b.km);
    const out: Cand[] = [];
    let group: Cand | null = null;
    let last = -1e9;
    let lastSeg = -1;
    for (const h of hits) {
      const doubledBack = this.reversals.some((v) => v > lastSeg && v <= h.seg);
      if (h.km - last > 0.4 || doubledBack) {
        if (group) out.push(group);
        group = h;
      } else if (group && h.dist < group.dist) group = h;
      last = h.km;
      lastSeg = h.seg;
    }
    if (group) out.push(group);
    return out.sort((a, b) => a.dist - b.dist);
  }

  nearestKm(p: LngLat, hint?: number): number | null {
    let cands = this.project(p, 4000);
    if (!cands.length) cands = this.project(p, 40000);
    if (!cands.length) return null;
    if (hint == null) {
      const best = cands[0].dist;
      return cands.filter((c) => c.dist <= best + 80).sort((a, b) => a.km - b.km)[0].km;
    }
    return cands.sort((a, b) => a.dist + Math.abs(a.km - hint) * 50 - (b.dist + Math.abs(b.km - hint) * 50))[0].km;
  }

  /** Distance in metres from p to the line (coarse beyond a few kilometres). */
  distanceTo(p: LngLat): number {
    const near = this.project(p, 5000);
    if (near.length) return near[0].dist;
    let best = Infinity;
    const step = Math.max(1, Math.floor(this.coords.length / 600));
    for (let i = 0; i < this.coords.length; i += step) best = Math.min(best, haversine(p, this.coords[i]));
    return best;
  }

  spanAt(km: number, kind?: Span['kind']): Span | undefined {
    for (const s of this.spans) {
      if (s.from > km) break;
      if (km <= s.to && (!kind || s.kind === kind)) return s;
    }
    return undefined;
  }

  slice(fromIn: number, toIn: number): LngLat[] {
    const from = clamp(Math.min(fromIn, toIn), 0, this.total);
    const to = clamp(Math.max(fromIn, toIn), 0, this.total);
    const out: LngLat[] = [this.at(from).pos];
    for (let i = this.segAt(from) + 1; i < this.km.length && this.km[i] < to; i++) out.push(this.coords[i]);
    out.push(this.at(to).pos);
    return out;
  }

  /** Next station in the direction of travel, optionally only regular Glacier Express stops. */
  nextStation(km: number, dir: 1 | -1, stopsOnly = false): RouteStation | undefined {
    const list = dir === 1 ? this.stations : [...this.stations].reverse();
    return list.find((s) => (dir === 1 ? s.rkm > km + 0.05 : s.rkm < km - 0.05) && (!stopsOnly || s.stop) && s.id !== 'landwasser-v');
  }

  nearestStation(km: number): RouteStation {
    let best = this.stations[0];
    for (const s of this.stations) if (Math.abs(s.rkm - km) < Math.abs(best.rkm - km)) best = s;
    return best;
  }
}

let cachedBundled: Route | null = null;
export function bundledRoute(): Route {
  if (!cachedBundled) cachedBundled = Route.bundled();
  return cachedBundled;
}

/** Carries a position from one route geometry to another. */
export function remapKm(from: Route, to: Route, km: number): number {
  const hint = (km / from.total) * to.total;
  return to.nearestKm(from.at(km).pos, hint) ?? hint;
}
