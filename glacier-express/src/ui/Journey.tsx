import { motion } from 'framer-motion';
import { MapPin, Satellite, TrainFront, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { POIS } from '../data/pois';
import { rt, seek, startLive, stopLive } from '../engine';
import { loc } from '../i18n';
import { clamp } from '../lib/geo';
import { sunTimes } from '../lib/sun';
import { mapApi } from '../map/MapView';
import { useStore } from '../store';
import { statusTone } from './Chrome';
import { useT } from './bits';

const ARC = 0.75; // the gauge sweeps 270 degrees

function Speedometer({ value, max, unit, est }: { value: number; max: number; unit: string; est: boolean }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const frac = clamp(value / max, 0, 1);
  return (
    <div className="relative grid h-[136px] w-[136px] place-items-center">
      <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-[225deg]">
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--fill-strong)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * ARC} ${c}`} />
        <motion.circle cx="64" cy="64" r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c} ${c}`} initial={false} animate={{ strokeDashoffset: c - c * ARC * Math.max(frac, 0.002) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
      </svg>
      <div className="text-center">
        <div className="text-[38px] font-bold leading-none tracking-tight" data-testid="speed">
          {Math.round(value)}
        </div>
        <div className="t2 mt-1 text-[12px] font-semibold">
          {unit}
          {est ? ' *' : ''}
        </div>
      </div>
    </div>
  );
}

function Ring({ frac }: { frac: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const { t } = useT();
  return (
    <div className="relative grid h-[136px] w-[136px] place-items-center">
      <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="var(--fill-strong)" strokeWidth="10" />
        <motion.circle cx="64" cy="64" r={r} fill="none" stroke="#30d158" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c} ${c}`} initial={false} animate={{ strokeDashoffset: c * (1 - Math.max(frac, 0.002)) }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
      </svg>
      <div className="text-center">
        <div className="text-[34px] font-bold leading-none tracking-tight" data-testid="progress">
          {Math.round(frac * 100)}
          <span className="text-[18px]">%</span>
        </div>
        <div className="t2 mt-1 text-[12px] font-semibold">{t('completed')}</div>
      </div>
    </div>
  );
}

export function ElevationProfile() {
  const { t, fmt } = useT();
  const km = useStore((s) => s.snap.km);
  const total = useStore((s) => s.snap.total);
  const mode = useStore((s) => s.mode);
  const dir = useStore((s) => s.dir);
  const routeState = useStore((s) => s.routeState);
  const ref = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<number | null>(null);
  const W = 1000;
  const H = 240;
  const profile = useMemo(() => {
    const n = 300;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const k = (i / n) * rt.route.total;
      pts.push([k, rt.route.eleAt(k)]);
    }
    const y = (e: number) => H - 14 - ((e - 500) / 1700) * (H - 40);
    const x = (k: number) => (k / rt.route.total) * W;
    const line = pts.map(([k, e], i) => `${i ? 'L' : 'M'}${x(k).toFixed(1)},${y(e).toFixed(1)}`).join('');
    return { line, area: `${line}L${W},${H}L0,${H}Z`, x, y, majors: rt.route.stations.filter((s) => s.stop) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeState, total]);

  const pick = (e: React.PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const k = clamp((e.clientX - box.left) / box.width, 0, 1) * rt.route.total;
    rt.scrubKm = k;
    setSel(k);
  };
  const clear = () => {
    rt.scrubKm = null;
    setSel(null);
  };
  const nearest = sel != null ? rt.route.nearestStation(sel) : null;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <div className="label">{t('elevationProfile')}</div>
        <div className="t3 text-[11px]">{t('profileHint')}</div>
      </div>
      <div className="fill overflow-hidden rounded-2xl">
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[120px] w-full touch-none" data-testid="profile" onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); pick(e); }} onPointerMove={(e) => e.buttons > 0 && pick(e)}>
          <path d={profile.area} fill="var(--fill-strong)" />
          <clipPath id="done">
            <rect x={dir === 1 ? 0 : profile.x(km)} y="0" width={dir === 1 ? profile.x(km) : W - profile.x(km)} height={H} />
          </clipPath>
          <path d={profile.area} fill="var(--accent)" opacity="0.3" clipPath="url(#done)" />
          <path d={profile.line} fill="none" stroke="var(--text-2)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {profile.majors.map((s) => (
            <line key={s.id} x1={profile.x(s.rkm)} x2={profile.x(s.rkm)} y1={profile.y(s.ele) - 8} y2={H} stroke="var(--text-3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={profile.x(km)} x2={profile.x(km)} y1="0" y2={H} stroke="var(--accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          {sel != null && <line x1={profile.x(sel)} x2={profile.x(sel)} y1="0" y2={H} stroke="var(--text)" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
        </svg>
        <div className="t2 relative mx-3 h-6 text-[11px] font-medium">
          {profile.majors
            .filter((s) => ['zermatt', 'andermatt', 'chur', 'stmoritz'].includes(s.id))
            .map((s) => {
              const f = s.rkm / rt.route.total;
              return (
                <span key={s.id} className="absolute top-0.5 whitespace-nowrap" style={{ left: `${f * 100}%`, transform: `translateX(${f < 0.05 ? 0 : f > 0.95 ? -100 : -50}%)` }}>
                  {s.name}
                </span>
              );
            })}
        </div>
      </div>
      {sel != null && nearest ? (
        <div className="mt-2 flex items-center gap-2">
          <div className="min-w-0 flex-1 px-1 text-[13px]">
            <span className="font-semibold">{fmt.alt(rt.route.eleAt(sel))}</span>
            <span className="t2">
              {' '}
              · km {sel.toFixed(1)} · {nearest.name}
            </span>
          </div>
          <button className="press fill rounded-full px-3 py-1.5 text-[13px] font-semibold" onClick={() => mapApi.flyTo(rt.route.at(sel).pos, 13)}>
            {t('showOnMap')}
          </button>
          {mode === 'sim' && (
            <button className="press bg-accent rounded-full px-3 py-1.5 text-[13px] font-semibold" onClick={() => { seek(sel); clear(); }}>
              {t('moveTrain')}
            </button>
          )}
          <button aria-label={t('exit')} className="press fill grid h-8 w-8 place-items-center rounded-full" onClick={clear}>
            <X size={15} />
          </button>
        </div>
      ) : (
        <div className="t3 mt-1.5 px-1 text-[11px]">{t('profileEst')}</div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, onClick }: { label: string; value: string; sub?: string; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`fill rounded-2xl px-3.5 py-3 text-left ${onClick ? 'press' : ''}`}>
      <div className="label">{label}</div>
      <div className="mt-1 truncate text-[19px] font-semibold tracking-tight">{value}</div>
      {sub && <div className="t2 truncate text-[12px]">{sub}</div>}
    </Tag>
  );
}

const zurichTime = (d: Date | null) => (d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' }) : '–');

export function LiveCard() {
  const { t, fmt } = useT();
  const mode = useStore((s) => s.mode);
  const snap = useStore((s) => s.snap);
  let note = mode === 'sim' ? t('liveIntro') : '';
  if (mode === 'live') {
    if (snap.live === 'offroute' && snap.offDist != null) note = t('offRouteNote', { d: fmt.dist(snap.offDist / 1000) });
    else if (snap.live === 'denied') note = t('deniedNote');
    else if (snap.live === 'estimated') note = `${t('estNote')} ${snap.confirmedAgo != null ? t('lastConfirmed', { t: fmt.ago(snap.confirmedAgo) }) : ''}`;
    else if (snap.live === 'confirmed' && snap.acc != null) note = `± ${Math.round(snap.acc)} m · ${snap.lat.toFixed(5)}, ${snap.lng.toFixed(5)}`;
    else note = t(snap.live === 'requesting' ? 'searching' : snap.live === 'lost' ? 'noSignal' : snap.live === 'poor' ? 'lowAccuracy' : 'unsupported');
  }
  return (
    <div className="fill mb-4 flex items-center gap-3 rounded-2xl p-3 pl-4">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: statusTone(mode, snap.live) }} />
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-semibold">{mode === 'sim' ? t('simulation') : t('liveGps')}</div>
        <div className="t2 text-[12px] leading-snug" data-testid="live-note">
          {mode === 'sim' ? t('simNote') + '. ' : ''}
          {note}
        </div>
      </div>
      <button data-testid="live-toggle" onClick={() => (mode === 'sim' ? startLive() : stopLive())} className={`press flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold ${mode === 'sim' ? 'bg-accent' : ''}`} style={mode === 'live' ? { background: 'var(--fill-strong)' } : undefined}>
        {mode === 'sim' ? <Satellite size={15} /> : <TrainFront size={15} />}
        {mode === 'sim' ? t('startLive') : t('stopLive')}
      </button>
    </div>
  );
}

export default function Journey() {
  const { t, fmt, lang } = useT();
  const snap = useStore((s) => s.snap);
  const mode = useStore((s) => s.mode);
  const units = useStore((s) => s.units);
  const openPoi = useStore((s) => s.openPoi);
  const sun = useMemo(() => sunTimes(new Date(), snap.lat, snap.lng), [Math.round(snap.lat * 20), Math.round(snap.lng * 20)]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextPoi = snap.nextPoi ? POIS.find((p) => p.id === snap.nextPoi!.id) : null;
  const nearest = POIS.find((p) => p.id === snap.nearestPoi);
  const gps = mode !== 'live' || snap.acc == null || snap.live !== 'confirmed' ? 0 : snap.acc <= 12 ? 4 : snap.acc <= 30 ? 3 : snap.acc <= 80 ? 2 : 1;
  const dirLabel = useStore((s) => s.dir) === 1 ? t('eastbound') : t('westbound');
  const arrival = mode === 'live' ? zurichTime(new Date(Date.now() + snap.remainingMin * 60000)) : fmt.dur(snap.remainingMin);
  return (
    <div>
      <LiveCard />
      <div className="mb-4 flex items-center justify-around">
        <Speedometer value={fmt.speed(snap.speed)} max={units === 'imperial' ? 60 : 100} unit={fmt.speedUnit} est={snap.speedEst} />
        <Ring frac={snap.total ? snap.travelled / snap.total : 0} />
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2">
        <Stat label={t('altitude')} value={fmt.alt(snap.alt)} sub={`${snap.altFromGps ? 'GPS' : t('est')} · ${t('max')} ${snap.maxAlt ? fmt.alt(snap.maxAlt) : '–'}`} />
        <Stat label={`${t('max')} ${t('speed').toLowerCase()}`} value={`${fmt.speed(snap.maxSpeed)} ${fmt.speedUnit}`} sub={`${t('speed')} ${fmt.speed(snap.speed)} ${fmt.speedUnit}`} />
        <Stat label={t('travelled')} value={fmt.dist(snap.travelled)} sub={`km ${snap.km.toFixed(1)}`} />
        <Stat label={t('remaining')} value={fmt.dist(snap.remaining)} />
        <Stat label={t('nextStation')} value={snap.nextStation?.name ?? '–'} sub={snap.nextStation ? `${fmt.dist(snap.nextStation.dist)} · ${fmt.dur(snap.nextStation.min)}` : undefined} />
        <Stat label={t('arrival')} value={arrival} sub={`${t('est')} · ${fmt.dur(snap.remainingMin)}`} />
        <Stat label={t('nextHighlight')} value={nextPoi ? loc(lang, nextPoi.name) : '–'} sub={snap.nextPoi ? `${fmt.dist(snap.nextPoi.dist)} · ${fmt.dur(snap.nextPoi.min)}` : undefined} onClick={nextPoi ? () => openPoi(nextPoi.id) : undefined} />
        <Stat label={t('heading')} value={`${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(snap.heading / 45) % 8]} · ${Math.round(snap.heading)}°`} sub={dirLabel} />
        <Stat label={t('gpsSignal')} value={t(`gps${gps}` as 'gps0')} sub={snap.acc != null && mode === 'live' ? `± ${Math.round(snap.acc)} m` : undefined} />
        <Stat label={t('sunrise')} value={zurichTime(sun.sunrise)} />
        <Stat label={t('sunset')} value={zurichTime(sun.sunset)} />
      </div>
      {nearest && (
        <button className="press fill mb-5 flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left" onClick={() => openPoi(nearest.id)}>
          <MapPin size={18} className="accent shrink-0" />
          <div className="min-w-0">
            <div className="label">{t('nearestLandmark')}</div>
            <div className="truncate text-[15px] font-semibold">{loc(lang, nearest.name)}</div>
          </div>
        </button>
      )}
      <ElevationProfile />
      <div className="t3 mt-4 px-1 text-[11px] leading-snug">
        {t('typicalTimes')}
        {snap.speedEst ? ` * ${t('estimated')}.` : ''}
      </div>
    </div>
  );
}
