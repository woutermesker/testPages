import type { Route } from './route';

// Saves swisstopo map tiles along the line into the same cache the service worker reads.
// swisstopo publishes these maps as open government data, so keeping a copy is permitted.

const TEMPLATE = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg';
export const TILE_CACHE = 'gex-tiles';

export function corridorTiles(route: Route, zooms = [8, 9, 10, 11, 12, 13]): string[] {
  const urls = new Set<string>();
  for (const z of zooms) {
    const n = 2 ** z;
    const reach = z >= 12 ? 0 : 1;
    for (let km = 0; km <= route.total; km += z >= 12 ? 0.5 : 2) {
      const [lng, lat] = route.at(km).pos;
      const x = Math.floor(((lng + 180) / 360) * n);
      const r = (lat * Math.PI) / 180;
      const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
      for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) urls.add(TEMPLATE.replace('{z}', String(z)).replace('{x}', String(x + dx)).replace('{y}', String(y + dy)));
    }
  }
  return [...urls];
}

export async function downloadOffline(route: Route, onProgress: (done: number, total: number) => void): Promise<number> {
  if (!('caches' in window)) throw new Error('no-cache');
  const cache = await caches.open(TILE_CACHE);
  const urls = corridorTiles(route);
  let done = 0;
  let saved = 0;
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try {
        if (await cache.match(url)) saved++;
        else {
          const res = await fetch(url, { mode: 'cors' });
          if (res.ok) {
            await cache.put(url, res);
            saved++;
          }
        }
      } catch {
        /* skip this tile */
      }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return saved;
}
