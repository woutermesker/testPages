import { Check, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { enableNotifications, loadRoute, rt, speak, stopSpeaking } from '../engine';
import { LANGS } from '../i18n';
import { downloadOffline } from '../lib/offline';
import { ATTRIBUTION } from '../map/styles';
import { useStore } from '../store';
import { Row, Section, Segmented, ToggleRow, useT } from './bits';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}
let installEvent: InstallEvent | null = null;
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as InstallEvent;
    window.dispatchEvent(new Event('gex-installable'));
  });

export default function Settings() {
  const { t } = useT();
  const s = useStore();
  const [offline, setOffline] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; p: number; n: number }>({ state: 'idle', p: 0, n: 0 });
  const [notifyBlocked, setNotifyBlocked] = useState(false);
  const [canInstall, setCanInstall] = useState(!!installEvent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('gex-installable', on);
    return () => window.removeEventListener('gex-installable', on);
  }, []);

  const save = async () => {
    setOffline({ state: 'busy', p: 0, n: 0 });
    try {
      const n = await downloadOffline(rt.route, (done, total) => setOffline({ state: 'busy', p: Math.round((done / total) * 100), n: 0 }));
      setOffline({ state: n > 0 ? 'done' : 'error', p: 100, n });
    } catch {
      setOffline({ state: 'error', p: 0, n: 0 });
    }
  };
  const toggleNotify = async (on: boolean) => {
    if (!on) return s.set({ notify: false });
    const ok = await enableNotifications();
    setNotifyBlocked(!ok);
    s.set({ notify: ok });
  };

  return (
    <div>
      <Section title={t('language')}>
        <div className="py-3">
          <Segmented small options={LANGS.map((l) => ({ id: l.id, label: l.label }))} value={s.lang} onChange={(v) => s.set({ lang: v })} />
        </div>
      </Section>
      <Section title={t('units')}>
        <div className="py-3">
          <Segmented small options={[{ id: 'metric', label: t('metric') }, { id: 'imperial', label: t('imperial') }]} value={s.units} onChange={(v) => s.set({ units: v })} />
        </div>
      </Section>
      <Section>
        <div className="hair border-b py-3 last:border-b-0">
          <ToggleRow title={t('audio')} note={t('audioNote')} on={s.audio} onChange={(v) => { s.set({ audio: v }); if (v) speak(t('audioOn'), s.lang); else stopSpeaking(); }} />
        </div>
        <div className="hair border-b py-3 last:border-b-0">
          <ToggleRow title={t('notifications')} note={notifyBlocked ? t('notifyBlocked') : t('notifyNote')} on={s.notify} onChange={toggleNotify} />
        </div>
        <div className="hair border-b py-3 last:border-b-0">
          <ToggleRow title={t('battery')} note={t('batteryNote')} on={s.battery} onChange={(v) => s.set({ battery: v })} />
        </div>
      </Section>
      <Section>
        <Row title={t('offline')} note={offline.state === 'busy' ? t('saving', { p: offline.p }) : offline.state === 'done' ? t('saved', { n: offline.n }) : offline.state === 'error' ? t('caches' in window ? 'offlineFailed' : 'offlineNeedsSw') : t('offlineNote')}>
          <button data-testid="offline" disabled={offline.state === 'busy'} onClick={save} className="press bg-accent flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold disabled:opacity-50">
            {offline.state === 'done' ? <Check size={15} /> : <Download size={15} />}
            {t('download')}
          </button>
        </Row>
        <Row title={t('install')} note={standalone ? t('installed') : canInstall ? undefined : t('installIos')}>
          {canInstall && !standalone && (
            <button onClick={() => installEvent?.prompt()} className="press bg-accent shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold">
              {t('install')}
            </button>
          )}
        </Row>
      </Section>
      <Section title={t('track')}>
        <Row title="OpenStreetMap" note={s.routeState === 'osm' ? t('trackOsm', { km: rt.route.total.toFixed(1) }) : s.routeState === 'loading' ? t('trackLoading') : s.routeState === 'failed' ? `${t('trackFailed')}${s.routeError ? ` (${s.routeError})` : ''}` : t('trackBundled')}>
          <button data-testid="reload-track" disabled={s.routeState === 'loading'} onClick={() => loadRoute(true)} className="press shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold disabled:opacity-50" style={{ background: 'var(--fill-strong)' }}>
            {t('reload')}
          </button>
        </Row>
      </Section>
      <Section title={t('privacy')}>
        <p className="t2 py-3 text-[13px] leading-relaxed">{t('privacyNote')}</p>
      </Section>
      <Section title={t('sources')}>
        <p className="t2 selectable py-3 text-[12px] leading-relaxed">
          {ATTRIBUTION} {t('typicalTimes')}
        </p>
      </Section>
      <div className="t3 pb-2 text-center text-[11px]">Glacier Express Live Explorer 1.0 · An independent companion, not affiliated with Glacier Express AG.</div>
    </div>
  );
}
