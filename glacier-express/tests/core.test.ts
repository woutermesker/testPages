import { describe, expect, it } from 'vitest';
import { STATIONS } from '../src/data/stations';
import { POIS } from '../src/data/pois';
import { destination, haversine, type LngLat } from '../src/lib/geo';
import { Matcher } from '../src/lib/matcher';
import { fromOsmApi, routeFromOsm, waypoints, type OsmWay } from '../src/lib/osm';
import { bundledRoute, remapKm, Route } from '../src/lib/route';
import { sunTimes } from '../src/lib/sun';

const route = bundledRoute();
const noise = (i: number) => (Math.sin(i * 12.9898) * 43758.5453) % 1;

describe('route', () => {
  it('matches the official chainage', () => {
    expect(route.total).toBeCloseTo(288.8, 1);
    const km = route.stations.map((s) => s.rkm);
    for (let i = 1; i < km.length; i++) expect(km[i]).toBeGreaterThan(km[i - 1]);
    expect(route.stations.find((s) => s.id === 'chur')!.rkm).toBeCloseTo(199.8, 1);
    expect(haversine(route.at(0).pos, [7.7481, 46.0244])).toBeLessThan(5);
  });
  it('sees both passes of the Chur spur', () => {
    const c = route.project([9.45, 46.834], 300);
    expect(c.length).toBe(2);
    expect(Math.abs(c[0].km - c[1].km)).toBeGreaterThan(5);
  });
  it('has elevation, timetable and tunnels', () => {
    expect(route.eleAt(route.stations.find((s) => s.id === 'oberalppass')!.rkm)).toBeCloseTo(2033, 0);
    expect(route.minutesAt(route.total)).toBe(465);
    expect(route.speedAt(100, 1)).toBeGreaterThan(18);
    expect(route.spans.filter((s) => s.kind === 'tunnel').length).toBe(2);
    expect(route.spanAt(95, 'tunnel')?.name).toBe('Furka Base Tunnel');
  });
  it('locates every highlight on the line in order of travel', () => {
    expect(POIS.length).toBeGreaterThanOrEqual(31);
    let prev = -1;
    for (const p of POIS) {
      const km = route.nearestKm(p.track ?? p.coord)!;
      expect(km).toBeGreaterThanOrEqual(prev - 0.01);
      prev = km;
    }
  });
});

function ride(dir: 1 | -1, prior: 1 | -1, gap?: [number, number]) {
  const m = new Matcher(route, prior);
  let worst = 0;
  let t = 1_700_000_000_000;
  let i = 0;
  const start = dir === 1 ? 0 : route.total;
  let confirmed = 0;
  for (let d = 0; d <= route.total; d += 0.06) {
    const km = start + dir * d;
    t += 5400;
    i++;
    if (gap && km > gap[0] && km < gap[1]) continue;
    const a = route.at(km);
    const p = destination(a.pos, noise(i) * 360, Math.abs(noise(i + 7)) * 18);
    const heading = (a.bearing + (dir === 1 ? 0 : 180)) % 360;
    const r = m.update({ lng: p[0], lat: p[1], acc: 15, heading: i % 3 === 0 ? heading : null, speed: i % 3 === 0 ? 11 : null, t });
    if (r.status === 'confirmed' && d > 1) {
      confirmed++;
      worst = Math.max(worst, Math.abs(r.km! - km));
    }
  }
  return { worst, confirmed, dir: m.dir };
}

describe('map matching', () => {
  it('follows an eastbound journey through the Chur reversal', () => {
    const r = ride(1, 1);
    expect(r.worst).toBeLessThan(0.12);
    expect(r.confirmed).toBeGreaterThan(4000);
  });
  it('follows a westbound journey and detects the direction itself', () => {
    const r = ride(-1, 1);
    expect(r.worst).toBeLessThan(0.12);
    expect(r.dir).toBe(-1);
  });
  it('recovers after losing GPS in the Furka Base Tunnel', () => {
    expect(ride(1, 1, [86, 102]).worst).toBeLessThan(0.12);
  });
  it('reports positions away from the line', () => {
    const m = new Matcher(route, 1);
    const r = m.update({ lng: 8.5417, lat: 47.3769, acc: 10, t: 1 });
    expect(r.status).toBe('offroute');
    expect(r.dist).toBeGreaterThan(40000);
    expect(m.update({ lng: 7.7481, lat: 46.0244, acc: 900, t: 2 }).status).toBe('poor');
  });
});

describe('OpenStreetMap routing', () => {
  // A synthetic metre-gauge network: the main line cut into short ways in random order,
  // a branch line, a siding at every station and the Chur spur shared by both passes.
  const main: LngLat[] = [];
  const stations = STATIONS.filter((s) => !s.ret);
  const chur = stations.findIndex((s) => s.id === 'chur');
  const reich = stations.findIndex((s) => s.id === 'reichenau');
  const order = [...stations.slice(0, chur + 1)];
  const pushLine = (a: LngLat, b: LngLat, out: LngLat[], wiggle: number) => {
    const n = Math.max(2, Math.round(haversine(a, b) / 120));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const base: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(i === 0 ? base : destination(base, 90, Math.sin(i * 0.9) * wiggle));
    }
  };
  for (let i = 0; i < order.length - 1; i++) pushLine([order[i].lng, order[i].lat], [order[i + 1].lng, order[i + 1].lat], main, 115);
  main.push([order[order.length - 1].lng, order[order.length - 1].lat]);
  const south: LngLat[] = [];
  const rest = [stations[reich], ...stations.slice(chur + 1)];
  for (let i = 0; i < rest.length - 1; i++) pushLine([rest[i].lng, rest[i].lat], [rest[i + 1].lng, rest[i + 1].lat], south, 115);
  south.push([rest[rest.length - 1].lng, rest[rest.length - 1].lat]);
  const ways: OsmWay[] = [];
  let id = 1;
  const cut = (line: LngLat[], tags: Record<string, string>) => {
    for (let i = 0; i < line.length - 1; i += 9) ways.push({ type: 'way', id: id++, tags: { railway: 'narrow_gauge', gauge: '1000', ...tags }, geometry: line.slice(i, i + 10).map((p) => ({ lat: p[1], lon: p[0] })) });
  };
  cut(main, {});
  cut(south, {});
  const z = stations[0];
  cut([[z.lng, z.lat], [z.lng + 0.004, z.lat - 0.02], [z.lng + 0.03, z.lat - 0.04]], { name: 'Gornergratbahn' });
  ways.push({ type: 'way', id: id++, tags: { railway: 'narrow_gauge', gauge: '1000', tunnel: 'yes', name: 'Test Tunnel' }, geometry: [] });
  ways.sort((a, b) => noise(a.id) - noise(b.id));

  it('builds one continuous path with the reversal at Chur', () => {
    const r = routeFromOsm(ways, waypoints());
    const built = Route.fromGeometry(r.coords, r.spans);
    expect(built.total).toBeGreaterThan(265);
    expect(haversine(built.coords[0], [z.lng, z.lat])).toBeLessThan(200);
    for (let i = 1; i < built.coords.length; i++) expect(haversine(built.coords[i - 1], built.coords[i])).toBeLessThan(400);
    const km = built.stations.map((s) => s.rkm);
    for (let i = 1; i < km.length; i++) expect(km[i]).toBeGreaterThanOrEqual(km[i - 1]);
    expect(built.project([9.45, 46.834], 300).length).toBe(2);
    const churKm = built.stations.find((s) => s.id === 'chur')!.rkm;
    expect(haversine(built.at(churKm).pos, [9.529, 46.853])).toBeLessThan(150);
    expect(remapKm(route, built, 100)).toBeGreaterThan(80);
  });
  const st = (id: string) => stations.find((x) => x.id === id)!;
  const straight = (id: number, from: string, to: string, tags: Record<string, string>): OsmWay => ({ type: 'way', id, tags, geometry: [st(from), st(to)].map((p) => ({ lat: p.lat, lon: p.lng })) });
  const mid = (a: string, b: string): LngLat => [(st(a).lng + st(b).lng) / 2, (st(a).lat + st(b).lat) / 2];
  const build = (extra: OsmWay[], base = ways) => {
    const r = routeFromOsm([...base, ...extra], waypoints());
    return Route.fromGeometry(r.coords, r.spans);
  };
  // Some main-line ways lose their gauge tag, as happens in real data.
  const untagged = ways.map((w, i) => (i % 5 === 0 && !w.tags?.name ? { ...w, tags: { railway: 'narrow_gauge' } } : w));
  const relation: OsmWay = { type: 'relation', id: 1, tags: { route: 'train', name: 'Glacier Express' }, members: ways.filter((w) => !w.tags?.name).map((w) => ({ type: 'way', ref: w.id })) };

  it('avoids a shorter standard-gauge line beside the route, even with untagged gauge', () => {
    expect(build([straight(900001, 'visp', 'brig', { railway: 'rail', gauge: '1435' })], untagged).distanceTo(mid('visp', 'brig'))).toBeGreaterThan(40);
    // Control: the same decoy in metre gauge is taken, so the check above is meaningful.
    expect(build([straight(900001, 'visp', 'brig', { railway: 'rail', gauge: '1000' })], untagged).distanceTo(mid('visp', 'brig'))).toBeLessThan(5);
  });
  it('prefers members of the Glacier Express route relation', () => {
    const shortcut = straight(900002, 'ilanz', 'reichenau', { railway: 'narrow_gauge', gauge: '1000' });
    expect(build([shortcut, relation]).distanceTo(mid('ilanz', 'reichenau'))).toBeGreaterThan(40);
    expect(build([shortcut]).distanceTo(mid('ilanz', 'reichenau'))).toBeLessThan(5);
  });
  it('reads the main OpenStreetMap API format and routes on it', () => {
    // Re-express the synthetic network as API JSON: nodes with ids, ways as node-id lists.
    const api: { type: string; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string>; members?: { type: string; ref: number }[] }[] = [];
    const ids = new Map<string, number>();
    for (const w of ways) {
      const nodes = w.geometry!.map((g) => {
        const k = `${g.lat},${g.lon}`;
        if (!ids.has(k)) {
          ids.set(k, ids.size + 1);
          api.push({ type: 'node', id: ids.size, lat: g.lat, lon: g.lon });
        }
        return ids.get(k)!;
      });
      api.push({ type: 'way', id: w.id, nodes, tags: w.tags });
    }
    api.push({ type: 'way', id: 999, nodes: [1, 2], tags: { public_transport: 'platform' } });
    api.push({ type: 'relation', id: 14616807, tags: { route: 'train' }, members: ways.map((w) => ({ type: 'way', ref: w.id })) });
    const els = fromOsmApi(api);
    expect(els.filter((e) => e.type === 'way').length).toBe(ways.filter((w) => w.geometry!.length > 1).length);
    expect(Route.fromGeometry(routeFromOsm(els).coords, []).total).toBeGreaterThan(265);
  });
  it('rejects a broken network', () => {
    expect(() => routeFromOsm(ways.filter((w) => w.id % 7 !== 0), waypoints())).toThrow();
  });
});

describe('sun', () => {
  it('gives plausible times for midsummer in the Engadine', () => {
    const s = sunTimes(new Date('2026-06-21T12:00:00Z'), 46.5, 9.84);
    expect(s.sunrise!.getUTCHours()).toBe(3);
    expect(s.sunset!.getUTCHours()).toBe(19);
  });
});
