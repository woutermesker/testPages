# Glacier Express Live Explorer

A mobile-first companion for the Glacier Express between Zermatt and St. Moritz: a live map with
GPS map-matching, a 3D train, 33 journey highlights, a journey dashboard and a full simulation mode.
It is an independent project and is not affiliated with Glacier Express AG.

## What works

- **Maps** (MapLibre GL JS): Standard (CARTO, light and dark, optional free key), Topographic (swisstopo
  national map), Satellite (swisstopo SWISSIMAGE) and 3D terrain (imagery draped over Terrarium
  elevation tiles, adjustable exaggeration). Labels and an OpenRailwayMap infrastructure overlay can
  be toggled. Every basemap has a fallback provider that is swapped in if its tiles fail.
- **Track geometry**: on first launch the app downloads the railways along the route from
  OpenStreetMap (Overpass API) together with the Glacier Express route relation, finds the path by
  shortest-path routing between the main stations (preferring relation members, avoiding standard
  gauge and the Furka steam line, including the out-and-back to Chur), and caches it in IndexedDB. Tunnels and bridges
  come from the OpenStreetMap tags. Until that succeeds, a built-in approximate track through the
  station coordinates is used, shown as "Approximate track" with a Retry button on the map.
- **3D train** (Three.js inside the MapLibre WebGL context): a procedural four-axle electric
  locomotive and six panoramic coaches built to the published coach dimensions (18.5 m over buffers,
  12.83 m between bogie pivots, 2.68 m wide, 3.695 m high), with glazing into the roof, door bays,
  gangways, pantographs and swivelling bogies. Each car rests on its two bogie pivots on the track,
  and a 3D track (ballast, sleepers, rails) is drawn under the train in close views. Lettering and
  brand artwork are left off. Enlarged scale by default, realistic scale on request.
- **Cameras**: helicopter, follow, driver's view, window view, top down, free, free aimed at the
  train (drag to circle it, pinch or scroll to zoom) and a cinematic flyover. In a following camera,
  a pan switches to free and a zoom or pinch switches to the aimed-at-train camera.
- **Live GPS**: browser Geolocation, map-matched to the track with progress, direction and heading,
  so the double pass between Reichenau and Chur and the reversal at Chur resolve correctly. Without a
  fresh fix the position is dead-reckoned, capped at the end of the current tunnel, and shown as
  "Estimated" with the time since the last confirmed fix. Positions away from the line are reported
  as such and never move the train. Nothing about your location is stored or transmitted.
- **Highlights**: 33 points of interest with coordinates, elevation, history, engineering notes,
  photo tips, visibility notes, distance and time from the train, recommended window side where a
  source exists (marked as official tip or traveller reports), favourites, search, filters, share
  links (`#landwasser`), spoken guide and optional notifications.
- **Dashboard**: speedometer, completion ring, interactive elevation profile, distance, altitude,
  speed, heading, next station, arrival estimate, highlight countdown, GPS quality, sunrise, sunset.
- **Simulation**: play, pause, restart, scrubber, 1x to 1200x speed, both directions, jump to any
  station or highlight, cinematic replay. Always labelled as simulation.
- **Also**: English, German, French and Dutch; metric and imperial; battery saver; installable PWA
  with offline app shell, cached tiles and an offline download of the swisstopo map along the line.

## Architecture

```
src/
  data/stations.ts     79 stations and shape points: coordinates, altitude, chainage, timetable offsets
  data/pois.ts         33 highlights with texts (EN, plus DE/FR/NL summaries and photo tips)
  lib/geo.ts           distance, bearing, projection helpers
  lib/route.ts         Route: chainage, spatial index, projection, elevation and timetable interpolation
  lib/matcher.ts       GPS map-matching with progress and direction memory
  lib/osm.ts           Overpass download and shortest-path routing over the metre-gauge network
  lib/photos.ts        Wikipedia/Wikimedia Commons lookup, free licences only, with attribution
  lib/offline.ts       saves swisstopo tiles along the corridor to Cache Storage
  lib/sun.ts           sunrise and sunset
  engine.ts            journey engine: simulation, live GPS, estimates, announcements, wake lock
  store.ts             Zustand store (settings are persisted, positions never are)
  i18n.ts              interface strings in four languages, unit formatting
  map/styles.ts        basemap sources, map modes, tile fallbacks
  map/MapView.tsx      MapLibre map, route layers, markers, cameras, frame loop
  map/TrainLayer.ts    Three.js custom layer placing each vehicle on the track
  map/trainModel.ts    procedural locomotive and carriage geometry
  ui/                  status pill, controls, panels, bottom sheet, dashboard, highlights, settings
tests/core.test.ts     route, map-matching (both directions, tunnel gap, Chur), OSM routing, sun
```

The engine keeps the fast-changing state (`rt`) outside React; the map reads it every frame and the
interface receives a snapshot four times per second. Simulation and live GPS move the same train on
the same geometry. Three.js is loaded lazily after the map appears.

## Local development

```
cd glacier-express
npm install
npm run dev        # http://localhost:5173 (location needs HTTPS or localhost)
npm test           # unit tests
npm run build      # type-check and production build into dist/
npm run preview    # serve the production build
```

Requires Node 18 or newer.

### CARTO key (optional, for the Standard map)

CARTO basemaps need an API key. Copy `.env.example` to `.env.local` and set `VITE_CARTO_KEY`, or add
`VITE_CARTO_KEY` as an environment variable in the Vercel project. The key is read at build time and
is never committed. Without it the Standard map falls back to OpenStreetMap tiles; the other map
modes need no key. Like any browser map key it is visible in the deployed JavaScript, so restrict it
to your domain in the CARTO dashboard if that option is offered.

## Deployment

- **Vercel**: import this repository, set *Root Directory* to `glacier-express`, keep the Vite preset
  (build `npm run build`, output `dist`). Vercel serves it over HTTPS, which geolocation and the
  service worker need.
- **GitHub Pages**: a keyless build of the site is committed in `/glacier`. With Pages set to deploy from the
  `main` branch root it is served at `https://<user>.github.io/<repo>/glacier/`. After changing the
  source, rebuild and copy `glacier-express/dist/*` into `glacier/`.

The build uses relative asset paths, so it runs from any sub-path.

## Data sources and licences

- Track geometry and station context: © OpenStreetMap contributors (ODbL), via the Overpass API.
- Basemaps: © CARTO and © OpenStreetMap contributors; swisstopo national map and SWISSIMAGE (open
  government data, source: Federal Office of Topography swisstopo).
- Elevation: Mapzen Terrarium tiles hosted by AWS Open Data.
- Railway overlay: OpenRailwayMap (CC BY-SA 2.0).
- Photos: Wikimedia Commons, loaded at runtime only when the file has a free licence; author and
  licence are shown under each photo.
- Station altitudes, chainage and timetable offsets are compiled from published railway figures;
  times follow a typical timetable and are estimates.

## Known limits

- The elevation profile interpolates between station altitudes; it does not sample a terrain model.
- The train is procedural geometry rather than a GLB asset, and shadows are soft contact shadows.
- Bridges are marked on the map but not modelled in 3D; the 3D track is hidden inside tunnels.
- Window-side advice exists for a handful of highlights and comes from the operator's route notes or
  from traveller reports; the app says which.
- History and engineering texts are in English; summaries and photo tips are translated.
- The Fullscreen API is unavailable on iPhone; immersive mode hides the interface instead, and
  installing to the Home Screen removes the browser bars.
