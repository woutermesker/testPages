import type { Map as MlMap, RasterTileSource, StyleSpecification } from 'maplibre-gl';
import type { MapMode } from '../store';

// All basemaps are free and need no API key:
//   Standard    CARTO Voyager / Dark Matter (OpenStreetMap data)
//   Topographic swisstopo national map (open government data)
//   Satellite   swisstopo SWISSIMAGE
//   3D terrain  SWISSIMAGE draped over Terrarium elevation tiles (Mapzen, hosted by AWS Open Data)
// Each raster source has a fallback provider that is swapped in if its tiles fail to load.

// CARTO basemaps need an API key (free at carto.com). It is read at build time from
// VITE_CARTO_KEY; without one the keyless legacy URLs are tried and OpenStreetMap takes over.
const CARTO_KEY = (import.meta.env.VITE_CARTO_KEY as string | undefined)?.trim();
const carto = (name: string): string[] =>
  CARTO_KEY
    ? [`https://basemaps.cartocdn.com/${name}/{z}/{x}/{y}.png?key=${CARTO_KEY}`]
    : ['a', 'b', 'c', 'd'].map((s) => `https://${s}.basemaps.cartocdn.com/${name}/{z}/{x}/{y}.png`);
const swisstopo = (layer: string) => [`https://wmts.geo.admin.ch/1.0.0/${layer}/default/current/3857/{z}/{x}/{y}.jpeg`];
const CH_BOUNDS: [number, number, number, number] = [5.8, 45.75, 10.6, 47.9];
const DEM = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];
const OSM = ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];
const VOYAGER = carto('rastertiles/voyager');

/** For each source, the providers to try in order when its tiles keep failing. */
export const FALLBACK_TILES: Record<string, string[][]> = {
  'std-light': [OSM],
  'std-light-nl': [VOYAGER, OSM],
  'std-dark': [carto('dark_all'), VOYAGER, OSM],
  'std-dark-nl': [carto('dark_nolabels'), carto('rastertiles/dark_all'), VOYAGER, OSM],
  'lbl-dark': [carto('dark_only_labels'), carto('rastertiles/voyager_only_labels')],
  topo: [['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`)],
  sat: [['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']],
};

export const ATTRIBUTION =
  'Maps: © OpenStreetMap contributors, © CARTO, © swisstopo. Terrain: Mapzen Terrarium via AWS Open Data. Railway overlay: OpenRailwayMap (CC BY-SA). Track geometry: © OpenStreetMap contributors (ODbL). Photos: Wikimedia Commons, credited individually.';

export function baseStyle(dark: boolean): StyleSpecification {
  return {
    version: 8,
    sources: {
      'std-light': { type: 'raster', tiles: VOYAGER, tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors © CARTO' },
      'std-light-nl': { type: 'raster', tiles: carto('rastertiles/voyager_nolabels'), tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors © CARTO' },
      'std-dark': { type: 'raster', tiles: carto('rastertiles/dark_all'), tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors © CARTO' },
      'std-dark-nl': { type: 'raster', tiles: carto('rastertiles/dark_nolabels'), tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors © CARTO' },
      'lbl-dark': { type: 'raster', tiles: carto('rastertiles/dark_only_labels'), tileSize: 256, maxzoom: 19 },
      topo: { type: 'raster', tiles: swisstopo('ch.swisstopo.pixelkarte-farbe'), tileSize: 256, maxzoom: 17, bounds: CH_BOUNDS, attribution: '© swisstopo' },
      sat: { type: 'raster', tiles: swisstopo('ch.swisstopo.swissimage'), tileSize: 256, maxzoom: 18, bounds: CH_BOUNDS, attribution: '© swisstopo' },
      rail: { type: 'raster', tiles: ['a', 'b', 'c'].map((s) => `https://${s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png`), tileSize: 256, maxzoom: 18, attribution: '© OpenRailwayMap' },
      dem: { type: 'raster-dem', tiles: DEM, tileSize: 256, maxzoom: 13, encoding: 'terrarium', attribution: 'Terrain: Mapzen, AWS Open Data' },
      'dem-hs': { type: 'raster-dem', tiles: DEM, tileSize: 256, maxzoom: 13, encoding: 'terrarium' },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': dark ? '#101114' : '#e9ebee' } },
      { id: 'std-light', type: 'raster', source: 'std-light', layout: { visibility: 'none' } },
      { id: 'std-light-nl', type: 'raster', source: 'std-light-nl', layout: { visibility: 'none' } },
      { id: 'std-dark', type: 'raster', source: 'std-dark', layout: { visibility: 'none' } },
      { id: 'std-dark-nl', type: 'raster', source: 'std-dark-nl', layout: { visibility: 'none' } },
      { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } },
      { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } },
      { id: 'hillshade', type: 'hillshade', source: 'dem-hs', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#0b1320' } },
      { id: 'lbl-dark', type: 'raster', source: 'lbl-dark', layout: { visibility: 'none' } },
      { id: 'rail', type: 'raster', source: 'rail', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.85 } },
    ],
  };
}

export interface ModeOptions {
  mode: MapMode;
  dark: boolean;
  labels: boolean;
  rail: boolean;
  exaggeration: number;
}

export function applyMode(map: MlMap, o: ModeOptions) {
  const vis = (id: string, on: boolean) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  };
  const imagery = o.mode === 'satellite' || o.mode === 'terrain';
  const std = o.mode === 'standard';
  vis('std-light', std && !o.dark && o.labels);
  vis('std-light-nl', std && !o.dark && !o.labels);
  vis('std-dark', std && o.dark && o.labels);
  vis('std-dark-nl', std && o.dark && !o.labels);
  vis('topo', o.mode === 'topo');
  vis('sat', imagery);
  vis('hillshade', o.mode === 'terrain');
  vis('lbl-dark', o.labels && imagery);
  vis('rail', o.rail);
  map.setPaintProperty('bg', 'background-color', o.dark || imagery ? '#101114' : '#e9ebee');
  map.setPaintProperty('topo', 'raster-brightness-max', o.dark ? 0.72 : 1);
  map.setPaintProperty('topo', 'raster-saturation', o.dark ? -0.25 : 0);
  if (o.mode === 'terrain') map.setTerrain({ source: 'dem', exaggeration: o.exaggeration });
  else if (map.getTerrain()) map.setTerrain(null);
}

/** Swaps a raster source to its fallback provider when its tiles keep failing. */
export function watchTiles(map: MlMap, onAllDown: (down: boolean) => void) {
  const ok: Record<string, number> = {};
  const bad: Record<string, number> = {};
  const step: Record<string, number> = {};
  map.on('data', (e) => {
    const ev = e as unknown as { dataType?: string; tile?: unknown; sourceId?: string };
    if (ev.dataType === 'source' && ev.tile && ev.sourceId) {
      ok[ev.sourceId] = (ok[ev.sourceId] ?? 0) + 1;
      onAllDown(false);
    }
  });
  map.on('error', (e) => {
    const id = (e as unknown as { sourceId?: string }).sourceId;
    if (!id) return;
    bad[id] = (bad[id] ?? 0) + 1;
    if (bad[id] >= 4 && !ok[id]) {
      const next = FALLBACK_TILES[id]?.[step[id] ?? 0];
      if (next) {
        step[id] = (step[id] ?? 0) + 1;
        bad[id] = 0;
        (map.getSource(id) as RasterTileSource | undefined)?.setTiles(next);
      } else if (Object.keys(ok).length === 0) onAllDown(true);
    }
  });
}
