import { Clapperboard, Pause, Play, RotateCcw } from 'lucide-react';
import { pause, play, restart, rt, seek, setDirection, stopLive } from '../engine';
import { mapApi } from '../map/MapView';
import { useStore } from '../store';
import { Segmented, useT } from './bits';

const RATES = [1, 10, 60, 300, 1200];

export default function Explore() {
  const { t, fmt } = useT();
  const mode = useStore((s) => s.mode);
  const playing = useStore((s) => s.playing);
  const rate = useStore((s) => s.rate);
  const dir = useStore((s) => s.dir);
  const km = useStore((s) => s.snap.km);
  const total = useStore((s) => s.snap.total);
  const routeState = useStore((s) => s.routeState);
  const set = useStore((s) => s.set);
  const setCamera = useStore((s) => s.setCamera);
  const sim = mode === 'sim';
  const stations = rt.route.stations.filter((s) => !s.ret && s.id !== 'landwasser-v');
  const ordered = dir === 1 ? stations : [...stations].reverse();
  void routeState;

  const cinematic = () => {
    if (!sim) stopLive();
    restart();
    set({ rate: 300, sheet: 0 });
    setCamera('fly');
    play();
  };

  return (
    <div>
      <div className="fill mb-4 rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[15px] font-semibold">{t('simulation')}</div>
            <div className="t2 text-[12px]">{t('simNote')}</div>
          </div>
          {!sim && (
            <button className="press bg-accent rounded-full px-3.5 py-2 text-[13px] font-semibold" onClick={stopLive}>
              {t('stopLive')}
            </button>
          )}
        </div>
        <div className={sim ? '' : 'pointer-events-none opacity-40'}>
          <div className="mb-3 flex items-center gap-3">
            <button data-testid="play" aria-label={playing ? t('pause') : t('play')} onClick={() => (playing ? pause() : play())} className="press bg-accent grid h-12 w-12 shrink-0 place-items-center rounded-full">
              {playing ? <Pause size={22} fill="#fff" /> : <Play size={22} fill="#fff" className="ml-0.5" />}
            </button>
            <button aria-label={t('restart')} onClick={restart} className="press grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: 'var(--fill-strong)' }}>
              <RotateCcw size={19} />
            </button>
            <div className="min-w-0 flex-1">
              <input type="range" data-testid="timeline" aria-label={t('journey')} min={0} max={total} step={0.1} value={km} style={{ ['--p' as string]: `${(km / total) * 100}%` }} onChange={(e) => seek(Number(e.target.value))} />
              <div className="t2 flex justify-between text-[11px] font-medium">
                <span>Zermatt</span>
                <span>km {km.toFixed(1)}</span>
                <span>St. Moritz</span>
              </div>
            </div>
          </div>
          <div className="label mb-1.5">{t('playback')}</div>
          <Segmented small options={RATES.map((r) => ({ id: r, label: `${r}×` }))} value={rate} onChange={(v) => set({ rate: v })} />
          <div className="label mb-1.5 mt-3">{t('direction')}</div>
          <Segmented small options={[{ id: 1, label: t('eastbound') }, { id: -1, label: t('westbound') }]} value={dir} onChange={(v) => setDirection(v as 1 | -1)} />
        </div>
        <button data-testid="cinematic" onClick={cinematic} className="press mt-3 flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left" style={{ background: 'var(--fill-strong)' }}>
          <Clapperboard size={19} className="accent shrink-0" />
          <span>
            <span className="block text-[15px] font-semibold">{t('cinematic')}</span>
            <span className="t2 block text-[12px]">{t('cinematicNote')}</span>
          </span>
        </button>
      </div>

      <div className="label mb-1 px-1">{t('stations')}</div>
      <div>
        {ordered.map((s) => {
          const ahead = (s.rkm - km) * dir;
          return (
            <button key={s.id} data-testid={`station-${s.id}`} onClick={() => { if (sim) seek(s.rkm); mapApi.flyTo([s.lng, s.lat], 13); }} className="press hair flex w-full items-center gap-3 border-b py-2.5 text-left last:border-b-0" style={{ opacity: ahead < -0.05 ? 0.5 : 1 }}>
              <span className="grid w-5 shrink-0 place-items-center">
                <span className="rounded-full" style={{ width: s.stop ? 12 : 8, height: s.stop ? 12 : 8, background: s.stop ? '#d5001c' : 'transparent', border: s.stop ? '2px solid #fff' : '2px solid var(--text-2)', boxShadow: s.stop ? '0 0 0 1px #d5001c' : undefined }} />
              </span>
              <span className={`min-w-0 flex-1 truncate ${s.stop ? 'text-[16px] font-semibold' : 'text-[15px]'}`}>{s.name}</span>
              <span className="t2 shrink-0 text-right text-[12px]">
                {fmt.alt(s.ele)} · {ahead > 0.05 ? fmt.dist(ahead) : t('passed')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
