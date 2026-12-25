import './utils/leafletPatch';
import { installApiBase } from './apiBase';

installApiBase();
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}

// Register service worker for offline functionality and caching
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then((reg) => {
      console.log('[SW] ServiceWorker registered with scope:', reg.scope);
    }).catch((err) => {
      console.warn('[SW] ServiceWorker registration failed:', err);
    });
  });
}

