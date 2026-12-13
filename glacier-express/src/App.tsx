import { useEffect } from 'react';
import { POIS } from './data/pois';
import { initEngine, jumpToPoi } from './engine';
import MapView, { mapApi } from './map/MapView';
import { useStore } from './store';
import { Controls, Panels, StatusPill, Toast } from './ui/Chrome';
import Sheet from './ui/Sheet';

export default function App() {
  const immersive = useStore((s) => s.immersive);
  const lang = useStore((s) => s.lang);
  const poi = useStore((s) => s.poi);

  useEffect(() => {
    initEngine();
    // Shareable landmark links: #landwasser opens that highlight.
    const fromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = POIS.find((p) => p.id === id);
      if (!target || useStore.getState().poi === id) return;
      useStore.getState().openPoi(id);
      jumpToPoi(id);
      setTimeout(() => mapApi.flyTo(target.track ?? target.coord, 12.5), 900);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const want = poi ? '#' + poi : '';
    if (location.hash !== want) history.replaceState(null, '', location.pathname + location.search + want);
  }, [poi]);

  return (
    <div className={`fixed inset-0 overflow-hidden ${immersive ? 'immersive' : ''}`}>
      <MapView />
      <StatusPill />
      <Controls />
      <Panels />
      <Toast />
      {!immersive && <Sheet />}
    </div>
  );
}
