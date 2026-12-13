import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang } from './data/pois';
import { detectLang } from './i18n';

export type MapMode = 'standard' | 'topo' | 'satellite' | 'terrain';
export type CameraMode = 'free' | 'orbit' | 'heli' | 'follow' | 'cab' | 'window' | 'top' | 'fly';
export type Filter = 'all' | 'scenic' | 'photo' | 'engineering' | 'station' | 'fav';
export type LiveStatus = 'off' | 'requesting' | 'confirmed' | 'estimated' | 'lost' | 'poor' | 'offroute' | 'denied' | 'unsupported';
export type Tab = 'journey' | 'highlights' | 'explore' | 'settings';

export interface Snap {
  km: number;
  total: number;
  speed: number; // km/h
  speedEst: boolean;
  alt: number;
  altFromGps: boolean;
  heading: number;
  maxSpeed: number;
  maxAlt: number;
  travelled: number;
  remaining: number;
  nextStation: { id: string; name: string; dist: number; min: number } | null;
  remainingMin: number;
  nextPoi: { id: string; dist: number; min: number } | null;
  nearestPoi: string | null;
  tunnel: string | null; // tunnel name, or '' for an unnamed tunnel
  live: LiveStatus;
  acc: number | null;
  confirmedAgo: number | null; // seconds
  offDist: number | null; // metres from the line
  lat: number;
  lng: number;
}

export interface State {
  // persisted settings
  lang: Lang;
  units: 'metric' | 'imperial';
  mapMode: MapMode;
  labels: boolean;
  rail: boolean;
  exaggeration: number;
  realScale: boolean;
  orientation: 'north' | 'travel';
  windowSide: 'left' | 'right';
  dir: 1 | -1;
  battery: boolean;
  audio: boolean;
  notify: boolean;
  filter: Filter;
  favs: string[];
  rate: number;
  // session state
  mode: 'sim' | 'live';
  playing: boolean;
  camera: CameraMode;
  lastCamera: CameraMode;
  sheet: 0 | 1 | 2;
  tab: Tab;
  poi: string | null;
  immersive: boolean;
  toast: string | null;
  panel: 'layers' | 'camera' | null;
  routeState: 'bundled' | 'loading' | 'osm' | 'failed';
  routeError: string | null;
  tilesDown: boolean;
  snap: Snap;
  set: (p: Partial<State>) => void;
  toggleFav: (id: string) => void;
  setCamera: (c: CameraMode) => void;
  openPoi: (id: string | null) => void;
}

const emptySnap: Snap = {
  km: 0,
  total: 288.8,
  speed: 0,
  speedEst: false,
  alt: 1605,
  altFromGps: false,
  heading: 0,
  maxSpeed: 0,
  maxAlt: 0,
  travelled: 0,
  remaining: 288.8,
  nextStation: null,
  remainingMin: 465,
  nextPoi: null,
  nearestPoi: null,
  tunnel: null,
  live: 'off',
  acc: null,
  confirmedAgo: null,
  offDist: null,
  lat: 46.0244,
  lng: 7.7481,
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      lang: detectLang(),
      units: 'metric',
      mapMode: 'standard',
      labels: true,
      rail: false,
      exaggeration: 1.4,
      realScale: false,
      orientation: 'travel',
      windowSide: 'right',
      dir: 1,
      battery: false,
      audio: false,
      notify: false,
      filter: 'all',
      favs: [],
      rate: 60,
      mode: 'sim',
      playing: false,
      camera: 'free',
      lastCamera: 'follow',
      sheet: 0,
      tab: 'journey',
      poi: null,
      immersive: false,
      toast: null,
      panel: null,
      routeState: 'bundled',
      routeError: null,
      tilesDown: false,
      snap: emptySnap,
      set: (p) => set(p),
      toggleFav: (id) => set({ favs: get().favs.includes(id) ? get().favs.filter((f) => f !== id) : [...get().favs, id] }),
      setCamera: (c) => set(c === 'free' ? { camera: c } : { camera: c, lastCamera: c }),
      openPoi: (id) => set(id ? { poi: id, tab: 'highlights', sheet: get().sheet === 0 ? 1 : get().sheet, toast: null } : { poi: null }),
    }),
    {
      name: 'gex-settings-v1',
      // Only preferences are stored. No positions or location history.
      partialize: (s) => ({
        lang: s.lang,
        units: s.units,
        mapMode: s.mapMode,
        labels: s.labels,
        rail: s.rail,
        exaggeration: s.exaggeration,
        realScale: s.realScale,
        orientation: s.orientation,
        windowSide: s.windowSide,
        dir: s.dir,
        battery: s.battery,
        audio: s.audio,
        notify: s.notify,
        filter: s.filter,
        favs: s.favs,
        rate: s.rate,
      }),
    },
  ),
);
