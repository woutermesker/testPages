// Builds public/track.json: the real Glacier Express track from OpenStreetMap (© OpenStreetMap
// contributors, ODbL), routed with the same code the app uses, and checked against the official
// chainage at the main stations. Run: npx tsx scripts/build-track.ts
import fs from 'node:fs';
import { STATIONS } from '../src/data/stations';
import { haversine, type LngLat } from '../src/lib/geo';
import { buildOverpassQuery, fetchRelation, GEX_RELATIONS, routeFromOsm, type OsmWay } from '../src/lib/osm';
import { Route, type Span } from '../src/lib/route';

const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

/** The route relation from the main OpenStreetMap API, which is far less busy than Overpass. */
async function fromApi(): Promise<OsmWay[] | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const els = await fetchRelation(GEX_RELATIONS[0]);
      console.log(`OpenStreetMap API: relation ${GEX_RELATIONS[0]}, ${els.filter((e) => e.type === 'way').length} railway ways`);
      return els;
    } catch (e) {
      console.log(`OpenStreetMap API: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  return null;
}

async function overpass(): Promise<OsmWay[]> {
  if (fs.existsSync('osm-raw.json')) return JSON.parse(fs.readFileSync('osm-raw.json', 'utf8')).elements;
  const body = 'data=' + encodeURIComponent(buildOverpassQuery());
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const url of HOSTS) {
      try {
        const res = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'GlacierExpressExplorer/1.1 (github.com/woutermesker/testPages)' } });
        const text = await res.text();
        if (!res.ok || !text.startsWith('{')) {
          console.log(`${url}: ${res.status} ${text.slice(0, 120).replace(/\s+/g, ' ')}`);
          continue;
        }
        fs.writeFileSync('osm-raw.json', text);
        const json = JSON.parse(text);
        console.log(`${url}: ${json.elements.length} elements, ${(text.length / 1e6).toFixed(1)} MB`);
        return json.elements;
      } catch (e) {
        console.log(`${url}: ${(e as Error).message}`);
      }
    }
    await new Promise((r) => setTimeout(r, 15000));
  }
  throw new Error('Overpass unavailable');
}

/** Douglas-Peucker on a local flat projection; returns the indices to keep. */
function simplify(coords: LngLat[], tolerance: number): number[] {
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const k = Math.cos((46.5 * Math.PI) / 180) * 111320;
  const xy = coords.map(([lng, lat]) => [lng * k, lat * 110540]);
  const stack: [number, number][] = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let best = -1;
    let bestD = 0;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - ax - dx * t, py - ay - dy * t);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best > 0 && bestD > tolerance) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return [...keep.keys()].filter((i) => keep[i]);
}

async function main() {
  let built: ReturnType<typeof routeFromOsm> | null = null;
  let fromRelation = false;
  const api = await fromApi();
  if (api) {
    try {
      built = routeFromOsm(api);
      fromRelation = true;
    } catch (e) {
      console.log(`Routing on the relation alone failed: ${(e as Error).message}; trying Overpass`);
    }
  }
  if (!built) {
    const elements = await overpass();
    const rels = elements.filter((e) => e.type === 'relation');
    console.log(`route relations: ${rels.map((r) => `${r.id} "${r.tags?.name}" (${r.members?.length} members)`).join('; ') || 'none'}`);
    built = routeFromOsm(elements);
  }
  const full = Route.fromGeometry(built.coords, built.spans);
  console.log(`routed: ${built.coords.length} points, ${full.total.toFixed(2)} km, ${built.spans.filter((s) => s.kind === 'tunnel').length} tunnels, ${built.spans.filter((s) => s.kind === 'bridge').length} bridges`);

  // Simplify to ~1 m and carry the tunnel and bridge spans across by chainage.
  const kept = simplify(built.coords, 1.0);
  const coords = kept.map((i) => built.coords[i]);
  const oldKm = [0];
  for (let i = 1; i < built.coords.length; i++) oldKm.push(oldKm[i - 1] + haversine(built.coords[i - 1], built.coords[i]) / 1000);
  const newKm = [0];
  for (let i = 1; i < coords.length; i++) newKm.push(newKm[i - 1] + haversine(coords[i - 1], coords[i]) / 1000);
  const remap = (km: number) => {
    let j = 0;
    while (j < kept.length - 2 && oldKm[kept[j + 1]] < km) j++;
    const a = oldKm[kept[j]];
    const b = oldKm[kept[j + 1]];
    return newKm[j] + (b > a ? ((km - a) / (b - a)) * (newKm[j + 1] - newKm[j]) : 0);
  };
  const spans: Span[] = built.spans.map((s) => ({ ...s, from: +remap(s.from).toFixed(4), to: +remap(s.to).toFixed(4) }));
  const route = Route.fromGeometry(coords, spans);
  console.log(`simplified: ${coords.length} points, ${route.total.toFixed(2)} km`);

  // Check: distance between consecutive points, and chainage at stations against official figures.
  let maxGap = 0;
  for (let i = 1; i < coords.length; i++) maxGap = Math.max(maxGap, haversine(coords[i - 1], coords[i]));
  console.log(`largest gap between points: ${maxGap.toFixed(0)} m`);
  console.log('station            official   osm    diff   off-track');
  let worst = 0;
  for (const s of route.stations) {
    if (s.km == null) continue;
    const st = STATIONS.find((x) => x.id === s.id)!;
    const off = route.distanceTo([st.lng, st.lat]);
    const diff = s.rkm - s.km;
    worst = Math.max(worst, Math.abs(diff));
    console.log(`${s.name.padEnd(18)} ${s.km.toFixed(1).padStart(7)} ${s.rkm.toFixed(1).padStart(7)} ${diff.toFixed(1).padStart(6)} ${off.toFixed(0).padStart(6)} m`);
  }
  for (const t of spans.filter((x) => x.kind === 'tunnel' && x.to - x.from > 2)) console.log(`long tunnel: ${t.name ?? '?'} ${(t.to - t.from).toFixed(2)} km at km ${t.from.toFixed(1)}`);
  if (worst > 6) throw new Error(`Station chainage differs by up to ${worst.toFixed(1)} km; not writing the track`);

  const out = {
    source: `OpenStreetMap contributors (ODbL), via ${fromRelation ? `route relation ${GEX_RELATIONS[0]} (OpenStreetMap API)` : 'the Overpass API'}`,
    built: new Date().toISOString(),
    km: +route.total.toFixed(3),
    coords: coords.map(([lng, lat]) => [+lng.toFixed(6), +lat.toFixed(6)]),
    spans,
  };
  fs.mkdirSync('public', { recursive: true });
  fs.writeFileSync('public/track.json', JSON.stringify(out));
  console.log(`wrote public/track.json (${(fs.statSync('public/track.json').size / 1024).toFixed(0)} KB)`);
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
