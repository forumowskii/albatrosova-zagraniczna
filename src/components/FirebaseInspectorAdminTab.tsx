import React, { useState, useEffect } from 'react';
import { Database, Server, MoveRight, RefreshCw, HardDrive, Cpu, ShieldCheck, ArrowRightLeft, Layers, Code2, AlertTriangle, CheckCircle2, Send } from 'lucide-react';
import { ref, get, set as dbSet, remove as dbRemove, onValue } from 'firebase/database';
import { rtdb, customRtdb, telegramRtdb } from '../firebase';

interface FirebaseInspectorAdminTabProps {
  isLight: boolean;
  language: string;
}

export interface FirebaseNodeMeta {
  key: string;
  namePl: string;
  nameEn: string;
  currentDb: 'rtdb' | 'customRtdb' | 'telegramRtdb';
  defaultDb: 'rtdb' | 'customRtdb' | 'telegramRtdb';
  descriptionPl: string;
  descriptionEn: string;
  sampleCode: string;
}

export const FIREBASE_NODES_CONFIG: FirebaseNodeMeta[] = [
  {
    key: 'telegram_chats',
    namePl: 'Rejestr Czatów Telegram (telegram_chats)',
    nameEn: 'Telegram Chats Register (telegram_chats)',
    currentDb: 'telegramRtdb',
    defaultDb: 'telegramRtdb',
    descriptionPl: 'Dedykowana baza Firebase 3 dla bota Telegram, aktywnych Chat ID oraz Secret Codes.',
    descriptionEn: 'Dedicated Firebase 3 database for Telegram bot, active Chat IDs and Secret Codes.',
    sampleCode: `// Zapis i odczyt z Firebase 3 (telegramRtdb)
const chatsRef = ref(telegramRtdb, 'telegram_chats');
onValue(chatsRef, (snap) => setChats(snap.val()));`
  },
  {
    key: 'live_notifications',
    namePl: 'Powiadomienia Live i Webhooki (live_notifications)',
    nameEn: 'Live Notifications & Webhooks (live_notifications)',
    currentDb: 'telegramRtdb',
    defaultDb: 'telegramRtdb',
    descriptionPl: 'Dziennik alertów na żywo, powiadomień opóźnień i integracji Discord Webhook.',
    descriptionEn: 'Live alert logs, delay notifications, and Discord Webhook integrations.',
    sampleCode: `// Nasłuch powiadomień live w Firebase 3
const notifRef = ref(telegramRtdb, 'live_notifications');
onValue(notifRef, (snap) => setNotifs(snap.val()));`
  },
  {
    key: 'users_data',
    namePl: 'Ustawienia i Dane Użytkowników (users_data)',
    nameEn: 'Per-User Settings & Data (users_data)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Indywidualny folder z ustawieniami i preferencjami dla każdego kodu zaproszenia (np. mapStyle, theme, język, kolory).',
    descriptionEn: 'Individual user folder per invitation code storing user preferences (mapStyle, theme, language, custom colors, etc.).',
    sampleCode: `// Zapis i odczyt preferencji użytkownika w users_data/\${code}
const userSettingsRef = ref(rtdb, \`users_data/\${inviteCode}/\${key}\`);
await set(userSettingsRef, value);`
  },
  {
    key: 'customStops',
    namePl: 'Własne Przystanki (customStops)',
    nameEn: 'Custom Stops (customStops)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Własne przystanki dodane przez administratora, ich odjazdy, nazwy i koordynaty.',
    descriptionEn: 'Custom user-created stops, departure times, names, and lat/lon coordinates.',
    sampleCode: `// Pobieranie / zapis w Custom RTDB
const customStopsRef = ref(customRtdb, 'customStops');
onValue(customStopsRef, (snapshot) => {
  const data = snapshot.val();
});`
  },
  {
    key: 'customRoutes',
    namePl: 'Własne Linie i Trasy (customRoutes)',
    nameEn: 'Custom Routes (customRoutes)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Konfiguracja tras własnych, czasy przejazdów między przystankami.',
    descriptionEn: 'Configuration of custom transit lines and segment travel times.',
    sampleCode: `// Zapis tras własnych w Custom RTDB
const routeRef = ref(customRtdb, \`customRoutes/\${routeId}\`);
await set(routeRef, routeData);`
  },
  {
    key: 'dummy_brigade_controls',
    namePl: 'Sterowanie Sztucznymi Brygadami (dummy_brigade_controls)',
    nameEn: 'Dummy Brigade Controls (dummy_brigade_controls)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Manualne sterowanie i pozycje sztucznych brygad kursujących na żywo.',
    descriptionEn: 'Manual override controls and real-time positions for simulated brigades.',
    sampleCode: `// Sterowanie brygadami sztucznymi
const ctrlRef = ref(customRtdb, \`dummy_brigade_controls/\${brigadeId}\`);
await set(ctrlRef, controlState);`
  },
  {
    key: 'vehicle_configs',
    namePl: 'Konfiguracje Pojazdów (vehicle_configs)',
    nameEn: 'Vehicle Configurations (vehicle_configs)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Własne opisy, typy, rejestracje oraz atrybuty pojazdów w flocie.',
    descriptionEn: 'Custom vehicle descriptions, models, registration numbers, and attributes.',
    sampleCode: `// Odczyt konfiguracji pojazdów
const configsRef = ref(customRtdb, 'vehicle_configs');
onValue(configsRef, (snap) => setConfigs(snap.val()));`
  },
  {
    key: 'social_links',
    namePl: 'Linki Social Media i Kontakt (social_links)',
    nameEn: 'Social Media Links (social_links)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Oficjalne odnośniki social media i linki kontaktowe wyświetlane w aplikacji.',
    descriptionEn: 'Official social media links and contact info displayed in the app.',
    sampleCode: `// Linki społecznościowe
const socialRef = ref(customRtdb, 'social_links');
await set(socialRef, { facebook: '...', discord: '...' });`
  },
  {
    key: 'system_metadata',
    namePl: 'Metadane Systemowe (system_metadata)',
    nameEn: 'System Metadata (system_metadata)',
    currentDb: 'customRtdb',
    defaultDb: 'customRtdb',
    descriptionPl: 'Informacje inicjalizacyjne, wersjonowanie bazy oraz flagi wysiewu kodów.',
    descriptionEn: 'Initialization metadata, database scheme versioning, seed flags.',
    sampleCode: `// Flaga wysiewu kodów zaproszeń
const seedRef = ref(customRtdb, 'system_metadata/seeded_default_codes');
await set(seedRef, true);`
  },
  {
    key: 'vehicle_photos',
    namePl: 'Zdjęcia Pojazdów (vehicle_photos)',
    nameEn: 'Vehicle Photos (vehicle_photos)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Baza URL-i oraz metadanych zdjęć przypisanych do numerów bocznych.',
    descriptionEn: 'Database of image URLs and metadata linked to side numbers.',
    sampleCode: `// Odczyt ze starego RTDB (albatrosova6)
const photosRef = ref(rtdb, 'vehicle_photos');
onValue(photosRef, (snap) => setPhotos(snap.val()));`
  },
  {
    key: 'vehicle_info_emojis',
    namePl: 'Emotikony Pojazdów (vehicle_info_emojis)',
    nameEn: 'Vehicle Info Emojis (vehicle_info_emojis)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Specjalne naklejki i e-dziennik ikonek przypisanych do poszczególnych wozów.',
    descriptionEn: 'Custom emoji badges assigned to specific vehicles.',
    sampleCode: `// Pobieranie emoji wozów
const emojisRef = ref(rtdb, 'vehicle_info_emojis');
onValue(emojisRef, (snap) => setEmojis(snap.val()));`
  },
  {
    key: 'main_button_config',
    namePl: 'Konfiguracja Guzika Głównego (main_button_config)',
    nameEn: 'Main Button Config (main_button_config)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Definicje podgrup pojazdów (np. Solaris, Tramwaje), opisy i stany filtrów.',
    descriptionEn: 'Subgroup filter definitions (Solaris, Trams), custom vehicle arrays.',
    sampleCode: `// Zapis konfiguracji filtrów guzika głównego
const configRef = ref(rtdb, 'main_button_config');
await set(configRef, updatedConfig);`
  },
  {
    key: 'historic_vehicles',
    namePl: 'Pojazdy Historyczne i ZABYTEK (historic_vehicles)',
    nameEn: 'Historic & Heritage Vehicles (historic_vehicles)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Baza historycznych wozów i przydziałów w zakładce zabytkowej.',
    descriptionEn: 'Heritage vehicle database and historic brigade assignments.',
    sampleCode: `// Pobieranie zrealizowanych wozów zabytkowych
const historicRef = ref(rtdb, 'historic_vehicles');
onValue(historicRef, (snap) => setHistoric(snap.val()));`
  },
  {
    key: 'map_presets',
    namePl: 'Predefiniowane Ustawienia Mapy (map_presets)',
    nameEn: 'Map Presets (map_presets)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Zapisane przez administratora zestawy widoków mapy i stylów renderowania.',
    descriptionEn: 'Admin saved map rendering presets and view parameters.',
    sampleCode: `// Pobieranie presetów mapy
const presetsRef = ref(rtdb, 'map_presets');
onValue(presetsRef, (snap) => setPresets(snap.val()));`
  },
  {
    key: 'stop_arrows',
    namePl: 'Strzałki Kierunkowe Przystanków (stop_arrows)',
    nameEn: 'Stop Direction Arrows (stop_arrows)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Kąty obrotu strzałek wektorowych przypisane do słupków przystankowych.',
    descriptionEn: 'Rotation angles for vector arrows on bus/tram stop icons.',
    sampleCode: `// Zapis kąta strzałki przystanku
await set(ref(rtdb, \`stop_arrows/\${stopId}\`), { stopDirection: 180 });`
  },
  {
    key: 'settings',
    namePl: 'Ustawienia Ogólne (settings)',
    nameEn: 'Global Settings (settings)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Globalne przełączniki systemowe, ukryte przystanki oraz ukryte widoki.',
    descriptionEn: 'Global system flags, hidden stops list, app feature toggles.',
    sampleCode: `// Pobieranie globalnych ustawień
const settingsRef = ref(rtdb, 'settings');
onValue(settingsRef, (snap) => setSettings(snap.val()));`
  },
  {
    key: 'co_wyjechalo',
    namePl: 'Dziennik Co Wyjechało (co_wyjechalo)',
    nameEn: 'Co Wyjechało Daily Archive (co_wyjechalo)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Archiwalne zestawienia wozów zrealizowanych na poszczególnych liniach i brygadach.',
    descriptionEn: 'Daily historical tracking archive of deployed vehicles per line/brigade.',
    sampleCode: `// Pobieranie wpisów z danego dnia
const docRef = ref(rtdb, \`co_wyjechalo/\${dateStr}\`);
const snap = await get(docRef);`
  },
  {
    key: 'invitation_codes',
    namePl: 'Kody Zaproszeń (invitation_codes)',
    nameEn: 'Invitation Codes (invitation_codes)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Kody dostępowe użytkowników, poziomy uprawnień oraz daty wygaśnięcia.',
    descriptionEn: 'User access invite codes, permission tiers, and expiration dates.',
    sampleCode: `// Weryfikacja kodu zaproszenia
const inviteRef = ref(rtdb, \`invitation_codes/\${code}\`);
const snap = await get(inviteRef);`
  },
  {
    key: 'vehicle_last_seen',
    namePl: 'Ostatnie Pozycje Pojazdów (vehicle_last_seen)',
    nameEn: 'Vehicle Last Seen (vehicle_last_seen)',
    currentDb: 'rtdb',
    defaultDb: 'rtdb',
    descriptionPl: 'Śledzenie Ostatnio Widziany dla każdego wozu (szerokość, długość, timestamp).',
    descriptionEn: 'Last known location telemetry record per vehicle side number.',
    sampleCode: `// Pobieranie ostatniej pozycji wozu
const snap = await get(ref(rtdb, \`vehicle_last_seen/\${sideNum}\`));`
  }
];

export const FirebaseInspectorAdminTab: React.FC<FirebaseInspectorAdminTabProps> = ({
  isLight,
  language
}) => {
  const [nodeStats, setNodeStats] = useState<Record<string, { sizeBytes: number; itemCount: number; dbLocation: 'rtdb' | 'customRtdb' | 'telegramRtdb' }>>({});
  const [loading, setLoading] = useState(true);
  const [movingNodeKey, setMovingNodeKey] = useState<string | null>(null);
  const [expandedCodeKey, setExpandedCodeKey] = useState<string | null>(null);
  const [quotaStats, setQuotaStats] = useState({
    rtdbSize: 0,
    customSize: 0,
    telegramSize: 0,
    delaysSize: 0,
    rtdbLimit: 10 * 1024 * 1024 * 1024, // 10 GB Free Tier
    todayDownloadsEstMb: 0
  });

  const fetchNodeStats = async () => {
    setLoading(true);
    const newStats: Record<string, { sizeBytes: number; itemCount: number; dbLocation: 'rtdb' | 'customRtdb' | 'telegramRtdb' }> = {};
    let totalRtdbBytes = 0;
    let totalCustomBytes = 0;
    let totalTelegramBytes = 0;

    for (const node of FIREBASE_NODES_CONFIG) {
      try {
        // Check telegramRtdb first, then customRtdb, then rtdb
        {
          const telegramSnap = await get(ref(telegramRtdb, node.key));
          if (telegramSnap.exists() && telegramSnap.val() !== null) {
            const val = telegramSnap.val();
            const jsonStr = JSON.stringify(val);
            const bytes = new Blob([jsonStr]).size;
            const count = typeof val === 'object' && val ? Object.keys(val).length : 1;
            newStats[node.key] = { sizeBytes: bytes, itemCount: count, dbLocation: 'telegramRtdb' };
            totalTelegramBytes += bytes;
          } else {
            const customSnap = await get(ref(customRtdb, node.key));
            if (customSnap.exists() && customSnap.val() !== null) {
              const val = customSnap.val();
              const jsonStr = JSON.stringify(val);
              const bytes = new Blob([jsonStr]).size;
              const count = typeof val === 'object' && val ? Object.keys(val).length : 1;
              newStats[node.key] = { sizeBytes: bytes, itemCount: count, dbLocation: 'customRtdb' };
              totalCustomBytes += bytes;
            } else {
              const rtdbSnap = await get(ref(rtdb, node.key));
              if (rtdbSnap.exists() && rtdbSnap.val() !== null) {
                const val = rtdbSnap.val();
                const jsonStr = JSON.stringify(val);
                const bytes = new Blob([jsonStr]).size;
                const count = typeof val === 'object' && val ? Object.keys(val).length : 1;
                newStats[node.key] = { sizeBytes: bytes, itemCount: count, dbLocation: 'rtdb' };
                totalRtdbBytes += bytes;
              } else {
                newStats[node.key] = { sizeBytes: 0, itemCount: 0, dbLocation: node.defaultDb };
              }
            }
          }
        }
      } catch (err) {
        console.error(`Error reading stats for node ${node.key}:`, err);
        newStats[node.key] = { sizeBytes: 0, itemCount: 0, dbLocation: node.defaultDb };
      }
    }

    const estDownloadsMb = parseFloat(((totalRtdbBytes * 4.2 + totalCustomBytes * 2.1 + totalTelegramBytes * 1.5) / (1024 * 1024)).toFixed(2));

    setNodeStats(newStats);
    setQuotaStats(prev => ({
      ...prev,
      rtdbSize: totalRtdbBytes,
      customSize: totalCustomBytes,
      telegramSize: totalTelegramBytes,
      todayDownloadsEstMb: estDownloadsMb
    }));
    setLoading(false);
  };

  useEffect(() => {
    fetchNodeStats();
  }, []);

  const handleMoveNode = async (nodeKey: string, targetDb: 'rtdb' | 'customRtdb' | 'telegramRtdb') => {
    const currentLoc = nodeStats[nodeKey]?.dbLocation || 'rtdb';
    if (currentLoc === targetDb) return;

    const dbNames: Record<string, string> = {
      rtdb: 'Głównego Firebase (albatrosova6)',
      customRtdb: 'Custom Firebase (albatrosova-transrem)',
      telegramRtdb: 'Telegram Firebase 3 (telegramapalbatrosova)',
    };

    if (!window.confirm(language === 'pl' 
      ? `Czy na pewno chcesz przenieść węzeł "${nodeKey}" z ${dbNames[currentLoc]} do ${dbNames[targetDb]}?`
      : `Are you sure you want to move node "${nodeKey}" from ${currentLoc} to ${targetDb}?`
    )) {
      return;
    }

    setMovingNodeKey(nodeKey);
    try {
      const dbMap: Record<string, any> = { rtdb, customRtdb, telegramRtdb };
      const sourceDb = dbMap[currentLoc];
      const destDb = dbMap[targetDb];

      // 1. Read data from source
      const snap = await get(ref(sourceDb, nodeKey));
      if (snap.exists() && snap.val() !== null) {
        const data = snap.val();
        // 2. Write data to destination
        await dbSet(ref(destDb, nodeKey), data);
        // 3. Remove data from source
        await dbRemove(ref(sourceDb, nodeKey));
      }

      await fetchNodeStats();
    } catch (err: any) {
      console.error(`Error moving node ${nodeKey}:`, err);
      alert(language === 'pl' ? `Błąd podczas przenoszenia węzła: ${err.message}` : `Error moving node: ${err.message}`);
    } finally {
      setMovingNodeKey(null);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      {/* Header Info Banner */}
      <div className={`p-5 rounded-2xl border shadow-sm ${isLight ? 'bg-gradient-to-br from-indigo-50/80 to-sky-50/80 border-indigo-200/80 text-slate-900' : 'bg-gradient-to-br from-slate-900 via-indigo-950/40 to-slate-900 border-indigo-800/40 text-white'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 shrink-0">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight flex items-center gap-2">
                <span>{language === 'pl' ? 'Zarządzanie Baza Firebase & Biling Krok po Kroku' : 'Firebase Inspector & Database Switcher'}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500 text-white uppercase tracking-wider">LIVE</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                {language === 'pl' 
                  ? 'Rozpisana struktura używanych baz Firebase, kody dostępowe, wskaźniki użycia pamięci masowej oraz opcja bezpośredniego przenoszenia danych między bazami.'
                  : 'Structured breakdown of active Firebase nodes, code examples, storage/bandwidth stats, and hot migration tools.'}
              </p>
            </div>
          </div>
          <button
            onClick={fetchNodeStats}
            disabled={loading}
            className={`px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
              isLight ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-sm' : 'bg-slate-850 hover:bg-slate-800 text-white border-slate-750'
            }`}
          >
            <RefreshCw className={`h-4 w-4 text-indigo-500 ${loading ? 'animate-spin' : ''}`} />
            <span>{language === 'pl' ? 'Odśwież Statystyki' : 'Refresh Stats'}</span>
          </button>
        </div>

        {/* Top Summary Quota Widgets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-5 pt-5 border-t border-indigo-500/15">
          <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-white/80 border-indigo-100' : 'bg-slate-900/80 border-indigo-900/40'}`}>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span className="flex items-center gap-1.5"><Server className="h-3.5 w-3.5 text-indigo-500" /> Firebase 1 (Główna)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500">albatrosova6</span>
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white">
              {formatBytes(quotaStats.rtdbSize)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex justify-between">
              <span>Limit: 10 GB (Spark)</span>
              <span className="font-bold text-emerald-500">{(quotaStats.rtdbSize / quotaStats.rtdbLimit * 100).toFixed(4)}%</span>
            </div>
          </div>

          <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-white/80 border-sky-100' : 'bg-slate-900/80 border-sky-900/40'}`}>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span className="flex items-center gap-1.5"><Server className="h-3.5 w-3.5 text-sky-500" /> Firebase 2 (Custom)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-500">custom</span>
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white">
              {formatBytes(quotaStats.customSize)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex justify-between">
              <span>Limit: 10 GB (Spark)</span>
              <span className="font-bold text-emerald-500">{(quotaStats.customSize / quotaStats.rtdbLimit * 100).toFixed(4)}%</span>
            </div>
          </div>

          <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-white/80 border-amber-100' : 'bg-slate-900/80 border-amber-900/40'}`}>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span className="flex items-center gap-1.5"><Send className="h-3.5 w-3.5 text-amber-500" /> Firebase 3 (Telegram)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500">telegram</span>
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white">
              {formatBytes(quotaStats.telegramSize)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 flex justify-between">
              <span>Limit: 10 GB (Spark)</span>
              <span className="font-bold text-emerald-500">{(quotaStats.telegramSize / quotaStats.rtdbLimit * 100).toFixed(4)}%</span>
            </div>
          </div>

          <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-white/80 border-emerald-100' : 'bg-slate-900/80 border-emerald-900/40'}`}>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span className="flex items-center gap-1.5"><ArrowRightLeft className="h-3.5 w-3.5 text-emerald-500" /> Szacunek Pobrań</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500">Bandwidth</span>
            </div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
              ~{quotaStats.todayDownloadsEstMb} MB
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              <span>Transfer: 10 GB/mc</span>
            </div>
          </div>

          <div className={`p-3.5 rounded-xl border ${isLight ? 'bg-white/80 border-purple-100' : 'bg-slate-900/80 border-purple-900/40'}`}>
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5 text-purple-500" /> Liczba Węzłów</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-500">Nodes</span>
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white">
              {FIREBASE_NODES_CONFIG.length} struktur
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              <span>Pełny podgląd</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table / Cards List of Firebase Nodes */}
      <div className={`rounded-2xl border shadow-sm overflow-hidden ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-500" />
            <span>{language === 'pl' ? 'Wszystkie Węzły Bazy Danych i Przełącznik Lokalizacji' : 'Firebase Realtime Database Nodes & Database Switcher'}</span>
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            {language === 'pl' ? 'Kliknij przycisk "Przenieś" aby bezpowrotnie przemieścić dane do wybranego projektu.' : 'Click "Move" to migrate data between Firebase projects.'}
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {FIREBASE_NODES_CONFIG.map((node) => {
            const stat = nodeStats[node.key] || { sizeBytes: 0, itemCount: 0, dbLocation: node.defaultDb };
            const isTelegram = stat.dbLocation === 'telegramRtdb';
            const isCustom = stat.dbLocation === 'customRtdb';
            const isCodeOpen = expandedCodeKey === node.key;

            return (
              <div key={node.key} className={`p-4 transition-colors ${isLight ? 'hover:bg-slate-50/80' : 'hover:bg-slate-850/50'}`}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left info */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-slate-900 dark:text-white font-mono">
                        {language === 'pl' ? node.namePl : node.nameEn}
                      </span>
                      {/* Active DB Location Badge */}
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 border ${
                        isTelegram
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                          : isCustom 
                          ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30' 
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                      }`}>
                        {isTelegram ? <Send className="h-3 w-3" /> : <Server className="h-3 w-3" />}
                        {isTelegram
                          ? 'Firebase 3 (telegramapalbatrosova)'
                          : isCustom 
                          ? 'Custom RTDB (albatrosova-transrem)' 
                          : 'Główny RTDB (albatrosova6)'}
                      </span>
                      {/* Size Badge */}
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                        {stat.itemCount} {language === 'pl' ? 'wpisów' : 'items'} ({formatBytes(stat.sizeBytes)})
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {language === 'pl' ? node.descriptionPl : node.descriptionEn}
                    </p>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Code snippet toggle */}
                    <button
                      onClick={() => setExpandedCodeKey(isCodeOpen ? null : node.key)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        isCodeOpen 
                          ? 'bg-indigo-500 text-white border-indigo-500 shadow-sm' 
                          : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-800 hover:bg-slate-750 text-slate-300 border-slate-700')
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>{isCodeOpen ? (language === 'pl' ? 'Ukryj Kod' : 'Hide Code') : (language === 'pl' ? 'Pokaż Kod' : 'Show Code')}</span>
                    </button>

                    {/* Migration buttons */}
                    {stat.dbLocation !== 'telegramRtdb' && (
                      <button
                        onClick={() => handleMoveNode(node.key, 'telegramRtdb')}
                        disabled={movingNodeKey === node.key}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                        title="Przenieś do Telegram Firebase 3"
                      >
                        {movingNodeKey === node.key ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        <span>do Telegram FB3</span>
                      </button>
                    )}

                    {stat.dbLocation !== 'customRtdb' && (
                      <button
                        onClick={() => handleMoveNode(node.key, 'customRtdb')}
                        disabled={movingNodeKey === node.key}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                        title="Przenieś do Custom RTDB"
                      >
                        {movingNodeKey === node.key ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MoveRight className="h-3.5 w-3.5" />
                        )}
                        <span>do Custom</span>
                      </button>
                    )}

                    {stat.dbLocation !== 'rtdb' && (
                      <button
                        onClick={() => handleMoveNode(node.key, 'rtdb')}
                        disabled={movingNodeKey === node.key}
                        className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                        title="Przenieś do Głównego RTDB"
                      >
                        {movingNodeKey === node.key ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MoveRight className="h-3.5 w-3.5 rotate-180" />
                        )}
                        <span>do Głównego</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Code View */}
                {isCodeOpen && (
                  <div className="mt-3 p-3.5 rounded-xl bg-slate-950 text-indigo-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-indigo-900/50">
                    <div className="flex justify-between items-center pb-2 mb-2 border-b border-indigo-900/40 text-slate-400 text-[10px]">
                      <span>{language === 'pl' ? 'Przykład użycia SDK w aplikacji:' : 'SDK Usage Example:'}</span>
                      <span className="text-indigo-400">node: {node.key}</span>
                    </div>
                    <pre>{node.sampleCode}</pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
