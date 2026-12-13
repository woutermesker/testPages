import { STATIONS } from '../data/stations';
import { haversine, type LngLat } from './geo';
import type { Span } from './route';

// Real track geometry from OpenStreetMap (© OpenStreetMap contributors, ODbL).
// The metre-gauge network near the route is downloaded once through the public Overpass API,
// then the Glacier Express path is found by shortest-path routing between its main stations.

export interface OsmWay {
  type: string;
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; ref: number; role?: string }[];
}

export interface OsmRoute {
  coords: LngLat[];
  spans: Span[];
  fetchedAt: number;
}

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const EXCLUDE = /gornergrat|dampfbahn|bergstrecke|\bdfb\b|sch[oö]llenen|arosa|bernina|davos/i;

/** OpenStreetMap route relations of the Glacier Express (eastbound first). */
export const GEX_RELATIONS = [14616807, 14616806];

interface ApiElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
  members?: { type: string; ref: number; role?: string }[];
}

/** Converts the main OpenStreetMap API's relation/{id}/full.json into Overpass-style ways with geometry. */
export function fromOsmApi(elements: ApiElement[]): OsmWay[] {
  const nodes = new Map<number, { lat: number; lon: number }>();
  for (const e of elements) if (e.type === 'node' && e.lat != null && e.lon != null) nodes.set(e.id, { lat: e.lat, lon: e.lon });
  const out: OsmWay[] = [];
  for (const e of elements) {
    if (e.type === 'way' && e.nodes && /^(rail|narrow_gauge)$/.test(e.tags?.railway ?? '')) {
      const geometry = e.nodes.map((id) => nodes.get(id)).filter((g): g is { lat: number; lon: number } => !!g);
      if (geometry.length > 1) out.push({ type: 'way', id: e.id, tags: e.tags, geometry });
    } else if (e.type === 'relation') out.push({ type: 'relation', id: e.id, tags: e.tags, members: e.members });
  }
  return out;
}

export async function fetchRelation(id: number, signal?: AbortSignal): Promise<OsmWay[]> {
  const res = await fetch(`https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`, { signal });
  if (!res.ok) throw new Error(`OpenStreetMap API answered ${res.status}`);
  return fromOsmApi(((await res.json()) as { elements: ApiElement[] }).elements);
}

export function waypoints(): { id: string; p: LngLat }[] {
  return STATIONS.filter((s) => s.major).map((s) => ({ id: s.id, p: [s.lng, s.lat] as LngLat }));
}

/**
 * Railway ways near the line (any gauge tag, so untagged pieces do not leave gaps) plus the
 * OpenStreetMap route relations for the Glacier Express, whose members are preferred when routing.
 */
export function buildOverpassQuery(radius = 2500): string {
  const line = STATIONS.filter((s) => !s.ret).map((s) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join(',');
  return (
    `[out:json][timeout:150];` +
    `way["railway"~"^(rail|narrow_gauge)$"](around:${radius},${line})->.net;` +
    `rel["route"~"^(train|railway)$"]["name"~"Glacier",i](46.0,7.6,46.9,9.95)->.gex;` +
    `way(r.gex)["railway"~"^(rail|narrow_gauge)$"]->.gexw;` +
    `(.net;.gexw;);out tags geom;.gex out body;`
  );
}

class Heap {
  private h: [number, number][] = [];
  get size() {
    return this.h.length;
  }
  push(item: [number, number]) {
    const h = this.h;
    h.push(item);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const h = this.h;
    const top = h[0];
    const last = h.pop()!;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && h[l][0] < h[m][0]) m = l;
        if (r < h.length && h[r][0] < h[m][0]) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return top;
  }
}

interface Edge {
  to: number;
  w: number; // weighted cost
  way: number;
}

/** Builds the route through the given waypoints. Throws when the network has gaps. */
export function routeFromOsm(elements: OsmWay[], wps: { id: string; p: LngLat }[] = waypoints()): { coords: LngLat[]; spans: Span[] } {
  const ways = elements.filter((e) => e.type === 'way' && e.geometry && e.geometry.length > 1);
  const onRoute = new Set<number>();
  for (const r of elements) if (r.type === 'relation') for (const m of r.members ?? []) if (m.type === 'way') onRoute.add(m.ref);
  const nodeIndex = new Map<string, number>();
  const nodes: LngLat[] = [];
  const adj: Edge[][] = [];
  const mainNode: boolean[] = [];
  const meta: { kind: 0 | 1 | 2; name?: string }[] = [];

  ways.forEach((w, wi) => {
    const tags = w.tags ?? {};
    const label = `${tags.name ?? ''} ${tags.operator ?? ''} ${tags.description ?? ''}`;
    const service = !!tags.service;
    let penalty = service ? (tags.service === 'crossover' ? 1.3 : 3) : 1;
    const gauge = tags.gauge ?? '';
    if (gauge && !/1000/.test(gauge)) penalty *= 12; // standard gauge beside the line
    else if (!gauge) penalty *= 1.6;
    if (tags.usage === 'tourism' || tags.railway === 'preserved' || tags['railway:preserved'] === 'yes') penalty *= 6;
    if (EXCLUDE.test(label)) penalty *= 8;
    if (onRoute.has(w.id)) penalty *= 0.55;
    const tunnel = tags.tunnel && tags.tunnel !== 'no';
    const bridge = tags.bridge && tags.bridge !== 'no';
    meta.push({ kind: tunnel ? 1 : bridge ? 2 : 0, name: tunnel ? tags['tunnel:name'] ?? tags.name : bridge ? tags['bridge:name'] ?? tags.name : undefined });
    let prev = -1;
    for (const g of w.geometry!) {
      const key = g.lat.toFixed(7) + ',' + g.lon.toFixed(7);
      let id = nodeIndex.get(key);
      if (id == null) {
        id = nodes.length;
        nodeIndex.set(key, id);
        nodes.push([g.lon, g.lat]);
        adj.push([]);
        mainNode.push(false);
      }
      if (!service && penalty <= 1) mainNode[id] = true;
      if (prev >= 0 && prev !== id) {
        const d = haversine(nodes[prev], nodes[id]) * penalty;
        adj[prev].push({ to: id, w: d, way: wi });
        adj[id].push({ to: prev, w: d, way: wi });
      }
      prev = id;
    }
  });
  if (!nodes.length) throw new Error('No railway data');

  const snap = (p: LngLat): number => {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (Math.abs(nodes[i][1] - p[1]) > 0.016 || Math.abs(nodes[i][0] - p[0]) > 0.024) continue;
      const d = haversine(p, nodes[i]) + (mainNode[i] ? 0 : 250);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0 || bestD > 1600) throw new Error('No track near waypoint');
    return best;
  };

  const dist = new Float64Array(nodes.length);
  const prevNode = new Int32Array(nodes.length);
  const prevWay = new Int32Array(nodes.length);
  const dijkstra = (from: number, to: number): { path: number[]; via: number[] } => {
    dist.fill(Infinity);
    prevNode.fill(-1);
    dist[from] = 0;
    const heap = new Heap();
    heap.push([0, from]);
    while (heap.size) {
      const [d, u] = heap.pop();
      if (u === to) break;
      if (d > dist[u]) continue;
      for (const e of adj[u]) {
        const nd = d + e.w;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prevNode[e.to] = u;
          prevWay[e.to] = e.way;
          heap.push([nd, e.to]);
        }
      }
    }
    if (dist[to] === Infinity) throw new Error('Track network is not connected');
    const path = [to];
    const via: number[] = [];
    for (let n = to; n !== from; n = prevNode[n]) {
      via.push(prevWay[n]);
      path.push(prevNode[n]);
    }
    return { path: path.reverse(), via: via.reverse() };
  };

  const snapped = wps.map((w) => snap(w.p));
  let path: number[] = [snapped[0]];
  let via: number[] = [];
  for (let i = 0; i < snapped.length - 1; i++) {
    const leg = dijkstra(snapped[i], snapped[i + 1]);
    // Trim small out-and-back spurs at intermediate waypoints (not at Chur, where the reversal is real).
    if (wps[i].id !== 'chur') {
      let k = 0;
      while (k < 400 && path.length - 2 - k >= 0 && k + 1 < leg.path.length && path[path.length - 2 - k] === leg.path[k + 1]) k++;
      if (k > 0) {
        path = path.slice(0, path.length - k);
        via = via.slice(0, via.length - k);
        leg.path = leg.path.slice(k);
        leg.via = leg.via.slice(k);
      }
    }
    path = path.concat(leg.path.slice(1));
    via = via.concat(leg.via);
  }

  const coords = path.map((n) => nodes[n]);
  const spans: Span[] = [];
  let km = 0;
  let open: Span | null = null;
  for (let i = 0; i < via.length; i++) {
    const m = meta[via[i]];
    const next = km + haversine(coords[i], coords[i + 1]) / 1000;
    const kind = m.kind === 1 ? 'tunnel' : m.kind === 2 ? 'bridge' : null;
    if (open && (open.kind !== kind || (m.name && open.name && m.name !== open.name))) {
      spans.push(open);
      open = null;
    }
    if (kind) {
      if (open) {
        open.to = next;
        open.name = open.name ?? m.name;
      } else open = { from: km, to: next, kind, name: m.name };
    }
    km = next;
  }
  if (open) spans.push(open);
  if (km < 265 || km > 320) throw new Error(`Unexpected route length ${km.toFixed(1)} km`);
  // Between Oberwald and Realp the train must use the 15.4 km Furka Base Tunnel, not the steam line over the pass.
  const ow = wps.findIndex((w) => w.id === 'oberwald');
  const re = wps.findIndex((w) => w.id === 'realp');
  if (ow >= 0 && re > ow) {
    const a = path.indexOf(snapped[ow]);
    const b = path.indexOf(snapped[re]);
    if (a >= 0 && b > a) {
      let legKm = 0;
      for (let i = a; i < b; i++) legKm += haversine(coords[i], coords[i + 1]) / 1000;
      if (legKm > 19.5) throw new Error(`Furka section looks wrong (${legKm.toFixed(1)} km)`);
    }
  }
  return { coords, spans: spans.filter((s) => s.to - s.from > 0.02) };
}

export async function fetchOsmRoute(): Promise<OsmRoute> {
  let lastError: unknown = new Error('Offline');
  for (const id of GEX_RELATIONS.slice(0, 1)) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    try {
      return { ...routeFromOsm(await fetchRelation(id, ctrl.signal)), fetchedAt: Date.now() };
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
  }
  const body = 'data=' + encodeURIComponent(buildOverpassQuery());
  for (const url of OVERPASS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 110000);
    try {
      const res = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`Overpass ${new URL(url).hostname} answered ${res.status}`);
      const json = (await res.json()) as { elements: OsmWay[] };
      const built = routeFromOsm(json.elements);
      return { ...built, fetchedAt: Date.now() };
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
