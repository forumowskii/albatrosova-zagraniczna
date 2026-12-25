// Adres serwera API dla hostingu statycznego (GitHub Pages).
// Kolejność: parametr ?api=https://... (zapisywany w localStorage),
// zmienna budowania VITE_API_BASE, w przeciwnym razie ten sam origin
// (lokalny serwer Express serwuje frontend i API razem).
const STORAGE_KEY = 'albatrosova_api_base';

function resolveApiBase(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('api');
    if (fromUrl !== null) {
      const clean = fromUrl.replace(/\/+$/, '');
      if (clean) localStorage.setItem(STORAGE_KEY, clean);
      else localStorage.removeItem(STORAGE_KEY);
      return clean;
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved.replace(/\/+$/, '');
  } catch { /* brak localStorage */ }
  const fromEnv = (import.meta.env.VITE_API_BASE as string | undefined) || '';
  return fromEnv.replace(/\/+$/, '');
}

export const API_BASE = resolveApiBase();

// Statyczny hosting bez skonfigurowanego serwera: dane live nie zadziałają.
export const IS_STATIC_NO_SERVER =
  !API_BASE && /\.github\.io$/i.test(window.location.hostname);

export function installApiBase() {
  if (API_BASE) {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return originalFetch(API_BASE + input, init);
      }
      return originalFetch(input, init);
    };
  }
  if (IS_STATIC_NO_SERVER) {
    const show = () => {
      if (document.getElementById('albatrosova-no-server')) return;
      const bar = document.createElement('div');
      bar.id = 'albatrosova-no-server';
      bar.textContent =
        'Wersja testowa (GitHub Pages) — brak podłączonego serwera, dane na żywo niedostępne. ' +
        'Interfejs i mapa działają; pojazdy/przystanki wymagają serwera API.';
      bar.style.cssText =
        'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;' +
        'background:rgba(120,53,15,.96);color:#fff7ed;font:500 12px/1.45 system-ui,sans-serif;' +
        'padding:10px 12px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);text-align:center';
      document.body.appendChild(bar);
    };
    if (document.body) show();
    else window.addEventListener('DOMContentLoaded', show);
  }
}
