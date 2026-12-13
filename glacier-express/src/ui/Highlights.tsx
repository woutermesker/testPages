import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ExternalLink, Eye, MapPin, Search, Share2, Square, Star, TrainFront, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { POIS, type Poi } from '../data/pois';
import { jumpToPoi, matchesFilter, rt, sideFor, speak, stopSpeaking } from '../engine';
import { loc, type Key } from '../i18n';
import { haversine } from '../lib/geo';
import { getPhoto, type Photo } from '../lib/photos';
import { mapApi } from '../map/MapView';
import { useStore, type Filter } from '../store';
import { Pill, spring, useT } from './bits';

const FILTERS: { id: Filter; key: Key }[] = [
  { id: 'all', key: 'all' },
  { id: 'scenic', key: 'scenic' },
  { id: 'photo', key: 'photo' },
  { id: 'engineering', key: 'engineering' },
  { id: 'station', key: 'stations' },
  { id: 'fav', key: 'favourites' },
];

function PhotoHeader({ poi }: { poi: Poi }) {
  const { t } = useT();
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    setPhoto(undefined);
    setLoaded(false);
    getPhoto(poi).then((p) => alive && setPhoto(p));
    return () => {
      alive = false;
    };
  }, [poi]);
  return (
    <div className="mb-3">
      <div className="fill relative aspect-[16/10] w-full overflow-hidden rounded-2xl">
        {photo ? (
          <motion.img key={photo.url} src={photo.url} alt="" initial={{ opacity: 0 }} animate={{ opacity: loaded ? 1 : 0 }} onLoad={() => setLoaded(true)} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="t3 absolute inset-0 grid place-items-center px-6 text-center text-[12px]">{photo === null ? t('noPhoto') : ''}</div>
        )}
      </div>
      {photo && (
        <a href={photo.source} target="_blank" rel="noreferrer" className="t3 mt-1 block truncate px-1 text-[11px]">
          {t('photoBy')}: {photo.artist} · {photo.license} · Wikimedia Commons
        </a>
      )}
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-4">
      <div className="label mb-1">{title}</div>
      <p className="selectable text-[15px] leading-relaxed">{text}</p>
    </div>
  );
}

function Detail({ poi }: { poi: Poi }) {
  const { t, lang, fmt } = useT();
  const snap = useStore((s) => s.snap);
  const dir = useStore((s) => s.dir);
  const mode = useStore((s) => s.mode);
  const favs = useStore((s) => s.favs);
  const toggleFav = useStore((s) => s.toggleFav);
  const openPoi = useStore((s) => s.openPoi);
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const pk = rt.poiKm[poi.id] ?? 0;
  const along = (pk - snap.km) * dir;
  const direct = haversine([snap.lng, snap.lat], poi.coord) / 1000;
  const eta = Math.abs(rt.route.minutesAt(pk) - rt.route.minutesAt(snap.km));
  const side = sideFor(poi, dir);
  const fav = favs.includes(poi.id);
  useEffect(() => () => stopSpeaking(), [poi]);

  const share = async () => {
    const url = `${location.origin}${location.pathname}#${poi.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `${loc(lang, poi.name)} · Glacier Express`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      /* share sheet dismissed */
    }
  };
  const listen = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const sideText = side ? ` ${t(side === 'left' ? 'leftSide' : 'rightSide')} ${t('sideOfTravel')}.` : '';
    const body = lang === 'en' ? `${poi.summary.en} ${poi.history} ${poi.engineering ?? ''} ${poi.photo.en}` : `${loc(lang, poi.summary)} ${loc(lang, poi.photo)}`;
    speak(`${loc(lang, poi.name)}. ${body}${sideText}`, lang);
    setSpeaking(true);
  };

  return (
    <motion.div initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring} data-testid="poi-detail">
      <button className="press accent -ml-1 mb-2 flex items-center text-[15px] font-medium" onClick={() => openPoi(null)}>
        <ChevronLeft size={20} />
        {t('highlights')}
      </button>
      <PhotoHeader poi={poi} />
      <h2 className="text-[26px] font-bold leading-tight tracking-tight">{loc(lang, poi.name)}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Pill>
          {poi.visible === 'train' ? <Eye size={13} /> : <MapPin size={13} />}
          {t(poi.visible === 'train' ? 'fromTrain' : 'nearby')}
        </Pill>
        {side && (
          <Pill tone="accent">
            {t(side === 'left' ? 'leftSide' : 'rightSide')} {t('sideOfTravel')}
          </Pill>
        )}
      </div>
      {side && <div className="t3 mt-1.5 text-[11px]">{t(poi.sideSource === 'official' ? 'sideOfficial' : 'sideTravellers')}</div>}
      <p className="selectable mt-3 text-[16px] leading-relaxed">{loc(lang, poi.summary)}</p>

      <div className="my-4 grid grid-cols-4 gap-1.5">
        {[
          { icon: <Star size={18} fill={fav ? '#ffcc00' : 'none'} color={fav ? '#ffcc00' : 'currentColor'} />, label: t('favourite'), on: () => toggleFav(poi.id), id: 'fav' },
          { icon: <Share2 size={18} />, label: copied ? t('copied') : t('share'), on: share, id: 'share' },
          { icon: speaking ? <Square size={16} /> : <Volume2 size={18} />, label: speaking ? t('stop') : t('listen'), on: listen, id: 'listen' },
          { icon: mode === 'sim' ? <TrainFront size={18} /> : <MapPin size={18} />, label: mode === 'sim' ? t('jumpHere') : t('showOnMap'), on: () => (mode === 'sim' ? (jumpToPoi(poi.id), mapApi.flyTo(poi.track ?? poi.coord, 13.5)) : mapApi.flyTo(poi.coord, 13.5)), id: 'jump' },
        ].map((a) => (
          <button key={a.id} data-testid={`poi-${a.id}`} onClick={a.on} className="press fill flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 text-[11px] font-semibold">
            {a.icon}
            <span className="max-w-full truncate">{a.label}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <div className="fill rounded-2xl px-3.5 py-2.5">
          <div className="label">{t('fromTrainDist')}</div>
          <div className="text-[17px] font-semibold">{fmt.dist(direct)}</div>
          <div className="t2 text-[12px]">{Math.abs(along) < 0.3 ? t('here') : along > 0 ? `${fmt.dist(along)} ${t('ahead')}` : t('passed')}</div>
        </div>
        <div className="fill rounded-2xl px-3.5 py-2.5">
          <div className="label">{t('timeTo')}</div>
          <div className="text-[17px] font-semibold">{along > 0.05 ? fmt.dur(eta) : '–'}</div>
          <div className="t2 text-[12px]">{t('est')}</div>
        </div>
        <div className="fill rounded-2xl px-3.5 py-2.5">
          <div className="label">{t('elevation')}</div>
          <div className="text-[17px] font-semibold">{fmt.alt(poi.ele)}</div>
        </div>
        <div className="fill rounded-2xl px-3.5 py-2.5">
          <div className="label">{t('coordinates')}</div>
          <div className="selectable text-[14px] font-semibold">
            {poi.coord[1].toFixed(4)}, {poi.coord[0].toFixed(4)}
          </div>
        </div>
      </div>

      <Block title={t('photoTip')} text={loc(lang, poi.photo)} />
      <Block title={t('visibility')} text={poi.visibility} />
      <Block title={t('history')} text={poi.history} />
      {poi.engineering && <Block title={t('engineering')} text={poi.engineering} />}
      {lang !== 'en' && <div className="t3 mb-3 text-[11px]">{t('englishOnly')}</div>}
      {poi.id === 'chur' && <div className="t2 mb-3 text-[13px]">{t('reversal')}</div>}
      <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(poi.wiki[0].replace(/ /g, '_'))}`} target="_blank" rel="noreferrer" className="press fill mb-2 flex items-center justify-between rounded-2xl px-4 py-3 text-[15px] font-medium">
        {t('moreInfo')}
        <ExternalLink size={16} className="t2" />
      </a>
    </motion.div>
  );
}

export default function Highlights() {
  const { t, lang, fmt } = useT();
  const poiId = useStore((s) => s.poi);
  const filter = useStore((s) => s.filter);
  const favs = useStore((s) => s.favs);
  const dir = useStore((s) => s.dir);
  const km = useStore((s) => Math.round(s.snap.km * 2) / 2);
  const set = useStore((s) => s.set);
  const openPoi = useStore((s) => s.openPoi);
  const [q, setQ] = useState('');
  const poi = POIS.find((p) => p.id === poiId);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const items = POIS.filter((p) => matchesFilter(p, filter, favs) && (!needle || `${loc(lang, p.name)} ${p.name.en} ${loc(lang, p.summary)}`.toLowerCase().includes(needle)));
    return dir === 1 ? items : [...items].reverse();
  }, [q, filter, favs, lang, dir]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {poi ? (
        <Detail key={poi.id} poi={poi} />
      ) : (
        <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <label className="fill mb-3 flex items-center gap-2 rounded-xl px-3 py-2">
            <Search size={16} className="t2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="selectable w-full bg-transparent text-[16px] outline-none placeholder:text-[color:var(--text-3)]" />
          </label>
          <div className="scroll -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
            {FILTERS.map((f) => (
              <button key={f.id} onClick={() => set({ filter: f.id })} aria-pressed={filter === f.id} className={`press shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${filter === f.id ? 'bg-accent' : 'fill'}`}>
                {t(f.key)}
              </button>
            ))}
          </div>
          {!list.length && <div className="t2 py-10 text-center text-[14px]">{t('noResults')}</div>}
          <div>
            {list.map((p) => {
              const along = ((rt.poiKm[p.id] ?? 0) - km) * dir;
              const side = sideFor(p, dir);
              return (
                <button key={p.id} data-testid={`poi-row-${p.id}`} onClick={() => openPoi(p.id)} className="press hair flex w-full items-center gap-3 border-b py-3 text-left last:border-b-0" style={{ opacity: along < -0.3 ? 0.5 : 1 }}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: p.visible === 'train' ? '#d5001c' : 'var(--fill-strong)', color: p.visible === 'train' ? '#fff' : 'var(--text)' }}>
                    {p.cats.includes('station') ? <TrainFront size={16} /> : p.visible === 'train' ? <Eye size={16} /> : <MapPin size={16} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[16px] font-semibold tracking-tight">
                      <span className="truncate">{loc(lang, p.name)}</span>
                      {favs.includes(p.id) && <Star size={13} fill="#ffcc00" color="#ffcc00" className="shrink-0" />}
                    </span>
                    <span className="t2 block truncate text-[13px]">{loc(lang, p.summary)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[13px] font-semibold">{Math.abs(along) < 0.3 ? t('here') : along > 0 ? fmt.dist(along) : t('passed')}</span>
                    {side && <span className="accent block text-[11px] font-semibold">{t(side)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
