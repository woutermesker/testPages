import { animate, motion, useDragControls, useMotionValue } from 'framer-motion';
import { Gauge, Pause, Play, Route as RouteIcon, Satellite, Settings as SettingsIcon, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pause, play, seek } from '../engine';
import { useStore, type Tab } from '../store';
import { statusTone } from './Chrome';
import Explore from './Explore';
import Highlights from './Highlights';
import Journey from './Journey';
import Settings from './Settings';
import { Segmented, spring, useT } from './bits';

const PEEK = 126;

function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setV({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    window.visualViewport?.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      window.visualViewport?.removeEventListener('resize', on);
    };
  }, []);
  return v;
}

function Header() {
  const { t, fmt } = useT();
  const snap = useStore((s) => s.snap);
  const mode = useStore((s) => s.mode);
  const playing = useStore((s) => s.playing);
  const set = useStore((s) => s.set);
  const frac = snap.total ? snap.km / snap.total : 0;
  return (
    <div className="px-4 pb-2">
      <div className="flex items-center gap-3.5">
        <div className="w-[76px] shrink-0">
          <div className="text-[34px] font-bold leading-none tracking-tight">{fmt.speed(snap.speed)}</div>
          <div className="t2 text-[11px] font-semibold">{fmt.speedUnit}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="label">{t('next')}</div>
          <div className="truncate text-[17px] font-semibold leading-tight tracking-tight">{snap.nextStation?.name ?? '–'}</div>
          <div className="t2 truncate text-[12px]">{snap.nextStation ? `${fmt.dist(snap.nextStation.dist)} · ${fmt.dur(snap.nextStation.min)} · ${fmt.alt(snap.alt)}` : fmt.alt(snap.alt)}</div>
        </div>
        {mode === 'sim' ? (
          <button data-testid="play-peek" aria-label={playing ? t('pause') : t('play')} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); playing ? pause() : play(); }} className="press bg-accent grid h-12 w-12 shrink-0 place-items-center rounded-full">
            {playing ? <Pause size={21} fill="#fff" /> : <Play size={21} fill="#fff" className="ml-0.5" />}
          </button>
        ) : (
          <button aria-label={t('gpsSignal')} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); set({ tab: 'journey', sheet: 1 }); }} className="press grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: 'var(--fill-strong)', color: statusTone(mode, snap.live) }}>
            <Satellite size={21} />
          </button>
        )}
      </div>
      <div className="mt-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        {mode === 'sim' ? (
          <input type="range" aria-label={t('journey')} min={0} max={snap.total} step={0.1} value={snap.km} style={{ ['--p' as string]: `${frac * 100}%` }} onChange={(e) => seek(Number(e.target.value))} />
        ) : (
          <div className="flex h-7 items-center">
            <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--fill-strong)' }}>
              <div className="h-full rounded-full" style={{ width: `${frac * 100}%`, background: 'var(--accent)' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const TABS: { id: Tab; icon: ReactNode }[] = [
  { id: 'journey', icon: <Gauge size={18} /> },
  { id: 'highlights', icon: <Sparkles size={18} /> },
  { id: 'explore', icon: <RouteIcon size={18} /> },
  { id: 'settings', icon: <SettingsIcon size={18} /> },
];

function Body() {
  const { t } = useT();
  const tab = useStore((s) => s.tab);
  const poi = useStore((s) => s.poi);
  const set = useStore((s) => s.set);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, poi]);
  return (
    <>
      <div className="px-4 pb-3">
        <Segmented stacked options={TABS.map((x) => ({ id: x.id, label: <>{x.icon}<span className="max-w-full truncate">{t(x.id)}</span></> }))} value={tab} onChange={(v) => set({ tab: v, poi: v === 'highlights' ? useStore.getState().poi : null })} />
      </div>
      <div ref={body} className="scroll min-h-0 flex-1 px-4" style={{ paddingBottom: 'calc(20px + var(--sab))' }} data-testid="sheet-body">
        {tab === 'journey' && <Journey />}
        {tab === 'highlights' && <Highlights />}
        {tab === 'explore' && <Explore />}
        {tab === 'settings' && <Settings />}
      </div>
    </>
  );
}

export default function Sheet() {
  const { w, h } = useViewport();
  const sheet = useStore((s) => s.sheet);
  const set = useStore((s) => s.set);
  const controls = useDragControls();
  const wide = w >= 900;
  const full = h - 64;
  const offsets = useMemo(() => [full - PEEK, full - Math.round(h * 0.52), 0], [full, h]);
  const y = useMotionValue(offsets[sheet]);
  useEffect(() => {
    const c = animate(y, offsets[sheet], spring);
    return () => c.stop();
  }, [sheet, offsets, y]);

  if (wide)
    return (
      <div className="glass absolute bottom-3 left-3 top-3 z-10 flex w-[392px] flex-col overflow-hidden rounded-[28px] pt-4" data-testid="sheet">
        <Header />
        <Body />
      </div>
    );

  return (
    <motion.div
      data-testid="sheet"
      className="glass absolute inset-x-0 bottom-0 z-[25] rounded-t-[28px]"
      style={{ y, height: full }}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: offsets[0] }}
      dragElastic={0.06}
      onDragEnd={(_, info) => {
        const projected = y.get() + info.velocity.y * 0.18;
        let best: 0 | 1 | 2 = 0;
        ([0, 1, 2] as const).forEach((i) => {
          if (Math.abs(offsets[i] - projected) < Math.abs(offsets[best] - projected)) best = i;
        });
        set({ sheet: best });
        animate(y, offsets[best], spring);
      }}
    >
      <div className="flex flex-col" style={{ height: full - offsets[sheet] }}>
        <div className="shrink-0 cursor-grab touch-none" data-testid="sheet-handle" onPointerDown={(e) => controls.start(e)} onClick={() => sheet === 0 && set({ sheet: 1 })}>
          <div className="grid h-5 place-items-center">
            <span className="h-[5px] w-9 rounded-full" style={{ background: 'var(--text-3)' }} />
          </div>
          <Header />
        </div>
        <Body />
      </div>
    </motion.div>
  );
}
