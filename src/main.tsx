import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import './styles.css';

// Caches the app for offline use and updates it quietly when a new version is deployed.
registerSW({ immediate: true });

// It has loaded: index.html counts the tries.
try { sessionStorage.removeItem('tries'); } catch { /* no storage, no count */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
