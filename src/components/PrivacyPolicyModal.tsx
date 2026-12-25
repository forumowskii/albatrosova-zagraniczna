import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Shield, 
  Cookie, 
  MapPin, 
  RotateCcw, 
  CheckCircle2, 
  Info, 
  Lock, 
  Database, 
  Server, 
  ExternalLink,
  Trash2,
  Sliders,
  Check
} from 'lucide-react';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
  isLight?: boolean;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  language,
  isLight = false
}) => {
  const [activeSection, setActiveSection] = useState<'all' | 'cookies' | 'geo' | 'sources'>('all');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [cookieConsent, setCookieConsent] = useState(() => {
    if (typeof document === 'undefined') return 'essential';
    const c = document.cookie;
    if (c.includes('cookie_consent=all') || c.includes('cookie_type=all')) return 'all';
    if (c.includes('cookie_consent=essential') || c.includes('cookie_type=essential')) return 'essential';
    return 'none';
  });

  if (!isOpen) return null;

  const handleResetCookies = () => {
    try {
      // 1. Delete all document cookies
      if (typeof document !== 'undefined') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
          const cookie = cookies[i];
          const eqPos = cookie.indexOf('=');
          const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
          if (name) {
            document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
            document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax;`;
            document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
          }
        }
      }

      // 2. Clear cookie-related and consent storage keys
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('cookie_consent');
        localStorage.removeItem('cookie_type');
        localStorage.removeItem('albatrosova_cookie_consent');
        localStorage.removeItem('cached_stops_v3');
        localStorage.removeItem('cached_stops_v4');
      }

      setCookieConsent('none');
      setResetSuccess(true);

      setTimeout(() => {
        setResetSuccess(false);
      }, 4000);
    } catch (e) {
      console.error('Failed to reset cookies:', e);
    }
  };

  const t = {
    title: language === 'pl' ? 'Polityka Prywatności i Plików Cookies' : language === 'cs' ? 'Zásady ochrany osobních údajů a soubory cookie' : 'Privacy Policy & Cookie Policy',
    subtitle: language === 'pl' 
      ? 'Informacje o przetwarzaniu danych, geolokalizacji oraz zarządzaniu plikami cookies w aplikacji Albatrosova.' 
      : language === 'cs'
      ? 'Informace o zpracování údajů, geolokaci a správě souborů cookie v aplikaci Albatrosova.'
      : 'Information regarding data processing, geolocation, and cookie management in Albatrosova.',
    allSections: language === 'pl' ? 'Wszystko' : language === 'cs' ? 'Vše' : 'All',
    cookiesSection: language === 'pl' ? 'Pliki Cookies' : language === 'cs' ? 'Soubory Cookie' : 'Cookies',
    geoSection: language === 'pl' ? 'Lokalizacja GPS' : language === 'cs' ? 'Poloha GPS' : 'GPS Location',
    sourcesSection: language === 'pl' ? 'Źródła danych' : language === 'cs' ? 'Zdroje dat' : 'Data Sources',
    resetCookiesBtn: language === 'pl' ? 'Zresetuj swoje cookies' : language === 'cs' ? 'Resetovat své cookies' : 'Reset your cookies',
    resetSuccessMsg: language === 'pl' ? 'Pliki cookies i pamięć podręczna zostały zresetowane!' : language === 'cs' ? 'Soubory cookie a mezipaměť byly úspěšně resetovány!' : 'Cookies and cached preferences have been reset!',
    reloadApp: language === 'pl' ? 'Przeładuj stronę' : language === 'cs' ? 'Obnovit stránku' : 'Reload page',
    close: language === 'pl' ? 'Zamknij' : language === 'cs' ? 'Zavřít' : 'Close'
  };

  return (
    <AnimatePresence>
      <div 
        id="privacy-policy-modal-overlay"
        className="fixed inset-0 z-[2500] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-fade-in"
      >
        <motion.div
          id="privacy-policy-modal-container"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className={`relative w-full max-w-3xl max-h-[88vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden transition-colors ${
            isLight 
              ? 'bg-white border-slate-200 text-slate-900 shadow-slate-300/50' 
              : 'bg-slate-950/95 border-indigo-500/30 text-white shadow-black/90'
          }`}
        >
          {/* Header */}
          <div className={`relative p-5 sm:p-6 border-b flex flex-col gap-3 transition-colors ${
            isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-900/60 border-slate-800/80'
          }`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-2xl flex items-center justify-center ${
                  isLight ? 'bg-indigo-500/10 text-indigo-600' : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                }`}>
                  <Shield className="h-6 w-6" />
                </div>
                <div>
                  <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {t.title}
                  </h2>
                  <p className={`text-xs mt-0.5 max-w-xl line-clamp-2 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {t.subtitle}
                  </p>
                </div>
              </div>

              <button
                id="btn-close-privacy-modal"
                onClick={onClose}
                className={`p-2 rounded-xl transition-all cursor-pointer ${
                  isLight 
                    ? 'hover:bg-slate-200 text-slate-500 hover:text-slate-800' 
                    : 'hover:bg-slate-800 text-slate-400 hover:text-white'
                }`}
                title={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick section filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 no-scrollbar text-xs">
              <button
                onClick={() => setActiveSection('all')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer shrink-0 ${
                  activeSection === 'all'
                    ? (isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500 text-white')
                    : (isLight ? 'bg-slate-200/70 text-slate-700 hover:bg-slate-300' : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800')
                }`}
              >
                {t.allSections}
              </button>
              <button
                onClick={() => setActiveSection('cookies')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeSection === 'cookies'
                    ? (isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500 text-white')
                    : (isLight ? 'bg-slate-200/70 text-slate-700 hover:bg-slate-300' : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800')
                }`}
              >
                <Cookie className="h-3.5 w-3.5" />
                {t.cookiesSection}
              </button>
              <button
                onClick={() => setActiveSection('geo')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeSection === 'geo'
                    ? (isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500 text-white')
                    : (isLight ? 'bg-slate-200/70 text-slate-700 hover:bg-slate-300' : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800')
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {t.geoSection}
              </button>
              <button
                onClick={() => setActiveSection('sources')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeSection === 'sources'
                    ? (isLight ? 'bg-indigo-600 text-white' : 'bg-indigo-500 text-white')
                    : (isLight ? 'bg-slate-200/70 text-slate-700 hover:bg-slate-300' : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800')
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                {t.sourcesSection}
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs leading-relaxed">
            
            {/* SECTION 1: COOKIES MANAGEMENT (HIGHLIGHTED CARD) */}
            {(activeSection === 'all' || activeSection === 'cookies') && (
              <section id="privacy-section-cookies" className={`p-5 rounded-2xl border transition-all ${
                isLight 
                  ? 'bg-indigo-50/50 border-indigo-200 shadow-sm' 
                  : 'bg-indigo-950/20 border-indigo-500/30'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-indigo-500/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl">
                      <Cookie className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className={`text-sm font-black uppercase tracking-wider ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {language === 'pl' ? 'Pliki Cookies i Pamięć Podręczna' : language === 'cs' ? 'Soubory Cookie a Mezipaměť' : 'Cookies & Local Storage'}
                      </h3>
                      <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {language === 'pl' 
                          ? 'Ciasteczka służą do zapamiętywania Twoich ustawień, motywów, ulubionych przystanków i stanu aplikacji.' 
                          : language === 'cs'
                          ? 'Soubory cookie slouží k zapamatování nastavení, motivů a oblíbených položek.'
                          : 'Cookies are used to store your preferences, themes, favorites, and application state.'}
                      </p>
                    </div>
                  </div>

                  {/* Reset Cookies Button */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <button
                      id="btn-reset-cookies-action"
                      onClick={handleResetCookies}
                      className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl transition-all cursor-pointer shadow-lg shadow-rose-600/25 active:scale-95 flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{t.resetCookiesBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Reset feedback message */}
                {resetSuccess && (
                  <motion.div 
                    initial={{ opacity: 0, y: -5 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    className="mt-4 p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{t.resetSuccessMsg}</span>
                    </div>
                    <button
                      onClick={() => window.location.reload()}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-[11px] transition-all cursor-pointer shrink-0"
                    >
                      {t.reloadApp}
                    </button>
                  </motion.div>
                )}

                {/* Cookies details list */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                  <div className={`p-3.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-indigo-400">cookie_consent / cookie_type</span>
                      <span className="text-[9px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-black border border-indigo-500/20">
                        {language === 'pl' ? 'Niezbędne' : 'Essential'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' 
                        ? 'Zapisuje Twój wybór dotyczący banera zgody na ciasteczka.' 
                        : 'Stores your acceptance choice regarding the cookie banner.'}
                    </p>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-indigo-400">theme / mapStyle / language</span>
                      <span className="text-[9px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-black border border-emerald-500/20">
                        {language === 'pl' ? 'Preferencje' : 'Preferences'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' 
                        ? 'Zapamiętuje wybrany motyw graficzny (jasny/ciemny/północ), styl kafelków mapy oraz język interfejsu.' 
                        : 'Memorizes your selected theme (dark/light/midnight), map style, and UI language.'}
                    </p>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-indigo-400">custom_*_color</span>
                      <span className="text-[9px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-black border border-emerald-500/20">
                        {language === 'pl' ? 'Stylizacja' : 'Styling'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' 
                        ? 'Przechowuje niestandardowe kolory dla tramwajów, autobusów, linii nocnych i sezonowych.' 
                        : 'Stores custom colors configured for trams, buses, night lines, and seasonal lines.'}
                    </p>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-indigo-400">localStorage / Cache</span>
                      <span className="text-[9px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-black border border-amber-500/20">
                        {language === 'pl' ? 'Wydajność' : 'Performance'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' 
                        ? 'Pamięć podręczna przystanków i ulubionych obiektów w celu natychmiastowego ładowania mapy bez zbędnych zapytań sieciowych.' 
                        : 'Local cache of transit stops and favorite items to allow instant map rendering without redundant network requests.'}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 2: GEOLOCATION */}
            {(activeSection === 'all' || activeSection === 'geo') && (
              <section id="privacy-section-geo" className={`p-5 rounded-2xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
              }`}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-wider ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {language === 'pl' ? 'Dane o Lokalizacji GPS' : language === 'cs' ? 'Geolokační údaje GPS' : 'GPS Location Data'}
                    </h3>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' 
                        ? 'Wyłącznie lokalne przetwarzanie w Twojej przeglądarce.' 
                        : 'Strictly processed locally in your browser.'}
                    </p>
                  </div>
                </div>

                <div className={`space-y-2 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  <p>
                    {language === 'pl'
                      ? 'Aplikacja może poprosić o dostęp do Twojej bieżącej lokalizacji geograficznej (GPS). Uprawnienie to jest opcjonalne.'
                      : 'The application may request access to your current geographic location (GPS). This permission is completely optional.'}
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-[11px] pl-1">
                    <li>
                      {language === 'pl'
                        ? 'Lokalizacja jest wykorzystywana WYŁĄCZNIE do wycentrowania widoku mapy oraz wyszukania najbliższych przystanków/pojazdów.'
                        : 'Location is used EXCLUSIVELY to center the map view and discover nearby transit stops and vehicles.'}
                    </li>
                    <li>
                      {language === 'pl'
                        ? 'Twoje współrzędne GPS NIGDY nie są zapisywane na stałe na serwerze ani przekazywane podmiotom trzecim.'
                        : 'Your GPS coordinates are NEVER permanently stored on the server or transmitted to third parties.'}
                    </li>
                  </ul>
                </div>
              </section>
            )}

            {/* SECTION 3: DATA SOURCES & TRANSIT APIS */}
            {(activeSection === 'all' || activeSection === 'sources') && (
              <section id="privacy-section-sources" className={`p-5 rounded-2xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
              }`}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-cyan-500/20 text-cyan-400 rounded-xl">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-wider ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {language === 'pl' ? 'Otwarte Źródła Danych Transportowych' : language === 'cs' ? 'Otevřené zdroje dopravních dat' : 'Open Transit Data Sources'}
                    </h3>
                    <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {language === 'pl' ? 'Oficjalne interfejsy API i licencje otwartych danych.' : 'Official APIs and open data licensing.'}
                    </p>
                  </div>
                </div>

                <div className={`space-y-2 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  <p>
                    {language === 'pl'
                      ? 'Aplikacja Albatrosova agreguje i przetwarza publicznie dostępne dane transportowe z oficjalnych systemów miejskich i regionalnych:'
                      : 'Albatrosova aggregates publicly available transit data from official municipal and regional transit operators:'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-slate-800'}`}>
                      <span className="font-bold block text-indigo-400">Pražská integrovaná doprava (PID / Golemio)</span>
                      <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                        {language === 'pl' ? 'Praha: Pozycje GPS na żywo, metro, tramwaje, autobusy i pociągi Esko' : 'Prague: Live GPS positions, metro, trams, buses, and Esko rail'}
                      </span>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-slate-800'}`}>
                      <span className="font-bold block text-amber-400">Roma Servizi per la Mobilità (ATAC Roma)</span>
                      <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                        {language === 'pl' ? 'Roma: Pozycje pojazdów na żywo, rozkłady GTFS, metro i tramwaje' : 'Rome: Live vehicle positions, GTFS schedules, metro, and trams'}
                      </span>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-slate-800'}`}>
                      <span className="font-bold block text-cyan-400">Dopravní podnik Ostrava (DPO)</span>
                      <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                        {language === 'pl' ? 'Ostrava: Tramwaje, trolejbusy i autobusy miejskie' : 'Ostrava: Trams, trolleybuses, and urban buses'}
                      </span>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-950/50 border-slate-800'}`}>
                      <span className="font-bold block text-emerald-400">Wiener Linien & ATM Milano</span>
                      <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
                        {language === 'pl' ? 'Wiedeń i Mediolan: Metro U-Bahn/Metropolitana, tramwaje i autobusy' : 'Vienna & Milan: U-Bahn/Metro, trams, and buses'}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 4: USER RIGHTS & SECURITY */}
            {activeSection === 'all' && (
              <section id="privacy-section-rights" className={`p-5 rounded-2xl border ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
              }`}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 bg-purple-500/20 text-purple-400 rounded-xl">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-wider ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {language === 'pl' ? 'Prawa Użytkownika i Bezpieczeństwo' : language === 'cs' ? 'Práva uživatelů a bezpečnost' : 'User Rights & Security'}
                    </h3>
                  </div>
                </div>

                <div className={`space-y-2 text-xs ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  <p>
                    {language === 'pl'
                      ? 'Jako użytkownik masz pełne prawo do kontroli nad swoimi danymi. Możesz w każdej chwili wyczyścić wszystkie dane lokalne i pliki cookies za pomocą powyższego przycisku.'
                      : 'As a user, you have full control over your stored data. You can clear all local cache and cookies at any time using the reset button above.'}
                  </p>
                  <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'pl'
                      ? 'Wszelkie połączenia z serwerem i API są zabezpieczone nowoczesnym szyfrowaniem HTTPS/TLS.'
                      : 'All network connections to the backend server and transit APIs are secured via modern HTTPS/TLS encryption.'}
                  </p>
                </div>
              </section>
            )}

          </div>

          {/* Footer */}
          <div className={`p-4 sm:p-5 border-t flex items-center justify-between gap-4 transition-colors ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800/80'
          }`}>
            <div className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Albatrosova Transit Platform © {new Date().getFullYear()}
            </div>

            <button
              id="btn-bottom-close-privacy"
              onClick={onClose}
              className={`px-5 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                isLight 
                  ? 'bg-slate-200 hover:bg-slate-300 text-slate-800' 
                  : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
            >
              {t.close}
            </button>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
};
