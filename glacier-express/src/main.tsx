import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Offline support: the service worker caches the app shell, map tiles and photos.
if ('serviceWorker' in navigator && import.meta.env.PROD) registerSW({ immediate: true });
