import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './ui/App';
import './index.css';

// offline support: save the game files on this device (production only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(async reg => {
      await navigator.serviceWorker.ready;
      // then save every picture in the background, so logos and faces show offline too
      const urls = await fetch('/art-list.json').then(r => r.json()).catch(() => []);
      (reg.active ?? navigator.serviceWorker.controller)?.postMessage({ type: 'cache-art', urls });
    }).catch(() => { /* offline support is a bonus */ });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
