import { AnimatePresence, motion } from 'framer-motion';
import { Box, Check, Compass, Layers, LocateFixed, Map as MapIcon, Maximize2, Minimize2, Mountain, Navigation, Route as RouteIcon, Satellite, Video, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { POIS } from '../data/pois';
import { loadRoute, sideFor } from '../engine';
import { loc, type Key } from '../i18n';
import { mapApi } from '../map/MapView';
import { useStore, type CameraMode, type LiveStatus, type MapMode } from '../store';
import { Segmented, ToggleRow, spring, useT } from './bits';

const LIVE_LABEL: Record<LiveStatus, Key> = {
  off: 'simulation',
  requesting: 'searching',
  confirmed: 'liveGps',
  estimated: 'estimated',
  lost: 'noSignal',
  poor: 'lowAccuracy',
  offroute: 'offRoute',
  denied: 'denied',
  unsupported: 'unsupported',
};

export function statusTone(mode: 'sim' | 'live', live: LiveStatus): string {
  if (mode === 'sim') return '#ff9f0a';
  if (live === 'confirmed') return '#30d158';
  if (live === 'estimated' || live === 'requesting' || live === 'poor') return '#ffd60a';
  return '#8e8e93';
}

export function StatusPill() {
  const { t, fmt } = useT();
  const mode = useStore((s) => s.mode);
  const snap = useStore((s) => s.snap);
  const tilesDown = useStore((s) => s.tilesDown);
  const routeState = useStore((s) => s.routeState);
  const label = mode === 'sim' ? t('simulation') : t(LIVE_LABEL[snap.live]);
  let detail: string | null = null;
  if (snap.tunnel != null) detail = snap.tunnel ? `${t('inTunnel')}: ${snap.tunnel}` : t('inTunnel');
  else if (mode === 'live' && snap.live === 'offroute' && snap.offDist != null) detail = fmt.dist(snap.offDist / 1000);
  else if (mode === 'live' && snap.live === 'estimated' && snap.confirmedAgo != null) detail = t('lastConfirmed', { t: fmt.ago(snap.confirmedAgo) });
  else if (mode === 'live' && snap.live === 'confirmed' && snap.confirmedAgo != null && snap.confirmedAgo >= 5) detail = t('updatedAgo', { t: fmt.ago(snap.confirmedAgo) });
  else if (snap.nextStation) detail = `${t('next')}: ${snap.nextStation.name} · ${fmt.dur(snap.nextStation.min)}`;
  return (
    <div className="pointer-events-none absolute left-0 top-0 z-20 flex flex-col items-start gap-2 p-3 wide:left-[412px]" style={{ paddingTop: 'calc(12px + var(--sat))', paddingLeft: 'calc(12px + var(--sal))' }}>
      <div className="glass pointer-events-auto flex max-w-[72vw] items-center gap-2.5 rounded-2xl px-3.5 py-2.5" data-testid="status">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: statusTone(mode, snap.live) }} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold leading-tight tracking-tight">{label}</div>
          {detail && <div className="t2 truncate text-[12px] leading-tight">{detail}</div>}
        </div>
      </div>
      {tilesDown && <div className="glass t2 rounded-xl px-3 py-1.5 text-[12px]">{t('tilesDown')}</div>}
      {routeState === 'loading' && <div className="glass t2 max-w-[72vw] rounded-xl px-3 py-1.5 text-[12px]">{t('trackLoading')}</div>}
      {routeState === 'failed' && (
        <button onClick={() => loadRoute(true)} className="glass press pointer-events-auto flex max-w-[72vw] items-center gap-2 rounded-xl px-3 py-1.5 text-left text-[12px]" data-testid="track-retry">
          <span className="t2">{t('trackApprox')}</span>
          <span className="accent font-semibold">{t('retry')}</span>
        </button>
      )}
    </div>
  );
}

function RoundButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className={`press glass grid h-11 w-11 place-items-center rounded-full ${active ? 'accent' : ''}`}>
      {children}
    </button>
  );
}

export function Controls() {
  const { t } = useT();
  const camera = useStore((s) => s.camera);
  const lastCamera = useStore((s) => s.lastCamera);
  const orientation = useStore((s) => s.orientation);
  const panel = useStore((s) => s.panel);
  const immersive = useStore((s) => s.immersive);
  const set = useStore((s) => s.set);
  const setCamera = useStore((s) => s.setCamera);

  const toggleImmersive = () => {
    const on = !immersive;
    set({ immersive: on, panel: null });
    try {
      if (on) document.documentElement.requestFullscreen?.().catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } catch {
      /* Fullscreen API is not available on iPhone; the interface still hides. */
    }
  };
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement && useStore.getState().immersive) set({ immersive: false });
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, [set]);

  return (
    <div className="absolute right-0 top-0 z-20 flex flex-col items-end gap-2.5 p-3" style={{ paddingTop: 'calc(12px + var(--sat))', paddingRight: 'calc(12px + var(--sar))' }}>
      {immersive ? (
        <RoundButton label={t('exit')} onClick={toggleImmersive}>
          <Minimize2 size={19} />
        </RoundButton>
      ) : (
        <>
          <RoundButton label={t('mapStyle')} active={panel === 'layers'} onClick={() => set({ panel: panel === 'layers' ? null : 'layers' })}>
            <Layers size={20} />
          </RoundButton>
          <RoundButton label={t('camera')} active={panel === 'camera'} onClick={() => set({ panel: panel === 'camera' ? null : 'camera' })}>
            <Video size={20} />
          </RoundButton>
          <RoundButton label={orientation === 'north' ? t('northUp') : t('travelUp')} onClick={() => { const next = orientation === 'north' ? 'travel' : 'north'; set({ orientation: next }); mapApi.orient(next); }}>
            {orientation === 'north' ? <Compass size={20} /> : <Navigation size={19} />}
          </RoundButton>
          <RoundButton label={t('wholeRoute')} onClick={() => mapApi.fitRoute()}>
            <RouteIcon size={20} />
          </RoundButton>
          <AnimatePresence>
            {camera === 'free' && (
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={spring}>
                <RoundButton label={t('recenter')} active onClick={() => setCamera(lastCamera === 'free' ? 'follow' : lastCamera)}>
                  <LocateFixed size={20} />
                </RoundButton>
              </motion.div>
            )}
          </AnimatePresence>
          <RoundButton label={t('fullscreen')} onClick={toggleImmersive}>
            <Maximize2 size={18} />
          </RoundButton>
        </>
      )}
    </div>
  );
}

const MODES: { id: MapMode; key: Key; icon: ReactNode }[] = [
  { id: 'standard', key: 'standard', icon: <MapIcon size={20} /> },
  { id: 'topo', key: 'topo', icon: <Mountain size={20} /> },
  { id: 'satellite', key: 'satellite', icon: <Satellite size={20} /> },
  { id: 'terrain', key: 'terrain3d', icon: <Box size={20} /> },
];
const CAMERAS: { id: CameraMode; key: Key }[] = [
  { id: 'heli', key: 'camHeli' },
  { id: 'follow', key: 'camFollow' },
  { id: 'cab', key: 'camCab' },
  { id: 'window', key: 'camWindow' },
  { id: 'top', key: 'camTop' },
  { id: 'free', key: 'camFree' },
  { id: 'orbit', key: 'camOrbit' },
  { id: 'fly', key: 'camFly' },
];

export function Panels() {
  const { t } = useT();
  const s = useStore();
  return (
    <AnimatePresence>
      {s.panel && !s.immersive && (
        <>
          <motion.div key="scrim" className="absolute inset-0 z-20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={() => s.set({ panel: null })} />
          <motion.div
            key={s.panel}
            initial={{ opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={spring}
            className="glass absolute right-[68px] z-30 w-[min(300px,calc(100vw-92px))] origin-top-right rounded-3xl p-3.5"
            style={{ top: 'calc(12px + var(--sat))', marginRight: 'var(--sar)' }}
          >
            {s.panel === 'layers' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {MODES.map((m) => (
                    <button key={m.id} onClick={() => s.set({ mapMode: m.id })} aria-pressed={s.mapMode === m.id} className={`press flex flex-col items-start gap-2 rounded-2xl p-3 text-left text-[13px] font-semibold ${s.mapMode === m.id ? 'bg-accent' : 'fill'}`}>
                      {m.icon}
                      {t(m.key)}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-3 px-1">
                  <ToggleRow title={t('labels')} note={s.mapMode === 'topo' ? t('labelsBuiltIn') : undefined} on={s.mapMode === 'topo' ? true : s.labels} disabled={s.mapMode === 'topo'} onChange={(v) => s.set({ labels: v })} />
                  <ToggleRow title={t('railInfra')} on={s.rail} onChange={(v) => s.set({ rail: v })} />
                  {s.mapMode === 'terrain' && (
                    <div>
                      <div className="flex items-center justify-between text-[15px] font-medium">
                        {t('exaggeration')}
                        <span className="t2 text-[13px] tabular-nums">{s.exaggeration.toFixed(1)}×</span>
                      </div>
                      <input type="range" aria-label={t('exaggeration')} min={1} max={2.5} step={0.1} value={s.exaggeration} style={{ ['--p' as string]: `${((s.exaggeration - 1) / 1.5) * 100}%` }} onChange={(e) => s.set({ exaggeration: Number(e.target.value) })} />
                    </div>
                  )}
                  <div>
                    <div className="mb-1.5 text-[14px] font-medium">{t('trainScale')}</div>
                    <Segmented small options={[{ id: 'e', label: t('enhanced') }, { id: 'r', label: t('realistic') }]} value={s.realScale ? 'r' : 'e'} onChange={(v) => s.set({ realScale: v === 'r' })} />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-0.5">
                  {CAMERAS.map((c) => (
                    <button key={c.id} onClick={() => s.setCamera(c.id)} className="press flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium" style={s.camera === c.id ? { background: 'var(--fill)' } : undefined}>
                      <span>
                        {t(c.key)}
                        {c.id === 'orbit' && s.camera === 'orbit' && <span className="t2 mt-0.5 block text-[12px] font-normal leading-snug">{t('orbitHint')}</span>}
                      </span>
                      {s.camera === c.id && <Check size={18} className="accent shrink-0" />}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-3 px-1">
                  <div>
                    <div className="mb-1.5 text-[13px] font-medium">{t('orientation')}</div>
                    <Segmented small options={[{ id: 'travel', label: t('travelUp') }, { id: 'north', label: t('northUp') }]} value={s.orientation} onChange={(v) => s.set({ orientation: v })} />
                  </div>
                  <div>
                    <div className="mb-1.5 text-[13px] font-medium">{t('windowSide')}</div>
                    <Segmented small options={[{ id: 'left', label: t('left') }, { id: 'right', label: t('right') }]} value={s.windowSide} onChange={(v) => s.set({ windowSide: v, camera: 'window', lastCamera: 'window' })} />
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function Toast() {
  const { t, lang, fmt } = useT();
  const toast = useStore((s) => s.toast);
  const dir = useStore((s) => s.dir);
  const next = useStore((s) => s.snap.nextPoi);
  const openPoi = useStore((s) => s.openPoi);
  const set = useStore((s) => s.set);
  const poi = POIS.find((p) => p.id === toast);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => useStore.getState().set({ toast: null }), 14000);
    return () => clearTimeout(id);
  }, [toast]);
  const side = poi ? sideFor(poi, dir) : undefined;
  return (
    <AnimatePresence>
      {poi && (
        <motion.div initial={{ y: -30, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -20, opacity: 0 }} transition={spring} className="absolute left-3 right-[68px] z-20 wide:left-[424px] wide:right-auto wide:w-[360px]" style={{ top: 'calc(74px + var(--sat))' }}>
          <div className="glass flex items-center gap-3 rounded-2xl p-3 pl-4" data-testid="toast">
            <button className="min-w-0 flex-1 text-left" onClick={() => openPoi(poi.id)}>
              <div className="label accent">{t('comingUp')}</div>
              <div className="truncate text-[16px] font-semibold tracking-tight">{loc(lang, poi.name)}</div>
              <div className="t2 text-[13px]">
                {next && next.id === poi.id ? `${fmt.dist(next.dist)} · ${fmt.dur(next.min)}` : ''}
                {side ? ` · ${t(side === 'left' ? 'leftSide' : 'rightSide')}` : ''}
              </div>
            </button>
            <button aria-label={t('exit')} className="fill press grid h-8 w-8 shrink-0 place-items-center rounded-full" onClick={() => set({ toast: null })}>
              <X size={16} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
