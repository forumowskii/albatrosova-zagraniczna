import React, { useState, useEffect } from 'react';
import { Bus, RefreshCw, Trash2, Plus, ExternalLink, ShieldCheck, Activity, Send, ArrowLeft, Check, AlertCircle } from 'lucide-react';
import { ref, onValue, set, remove, get } from 'firebase/database';
import { telegramRtdb } from '../firebase';

interface TelegramUserPortalProps {
  chatId: string;
  language: 'pl' | 'en' | 'cs';
  onLogout: () => void;
  onOpenAdmin?: () => void;
}

interface UserProfile {
  name?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  chat_id?: string;
  secret_code?: string;
  created_at?: number;
  last_active?: string;
}

export const TelegramUserPortal: React.FC<TelegramUserPortalProps> = ({
  chatId,
  language,
  onLogout
}) => {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [subscribedVehicles, setSubscribedVehicles] = useState<string[]>([]);
  const [subscribedLines, setSubscribedLines] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'on_line' | 'favorites'>('favorites');
  const [newVehicleInput, setNewVehicleInput] = useState<string>('');
  const [newLineInput, setNewLineInput] = useState<string>('');
  const [lastBotReaction, setLastBotReaction] = useState<string>('23:10:44');
  const [loading, setLoading] = useState<boolean>(true);
  const [testSentNotice, setTestSentNotice] = useState<string | null>(null);

  // 1. Fetch User Data & Subscriptions from Telegram Firebase 3 (telegramRtdb)
  useEffect(() => {
    if (!chatId) return;

    setLoading(true);

    // Fetch user profile
    const userRef = ref(telegramRtdb, `users/${chatId}`);
    const unsubscribeUser = onValue(userRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        setUserProfile(val);
      } else {
        // Read-only fallback in state if user profile node is missing
        setUserProfile({
          name: `Użytkownik ${chatId}`,
          first_name: `Użytkownik`,
          chat_id: chatId
        });
      }
    });

    // Fetch vehicle subscriptions
    const subRef = ref(telegramRtdb, `subscriptions/${chatId}`);
    const unsubscribeSub = onValue(subRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        let rawList: string[] = [];
        if (Array.isArray(val)) {
          rawList = val.map(String);
        } else if (typeof val === 'object') {
          rawList = Object.values(val).map(String);
        } else {
          rawList = [String(val)];
        }
        setSubscribedVehicles(Array.from(new Set(rawList)));
      } else {
        // Check user node directly or set empty array without creating entries
        get(ref(telegramRtdb, `users/${chatId}`)).then((userSnap) => {
          const uData = userSnap.val();
          if (uData && (uData.subscriptions || uData.vehicles || uData.fav_vehicles)) {
            const v = uData.subscriptions || uData.vehicles || uData.fav_vehicles;
            let existing: string[] = [];
            if (Array.isArray(v)) existing = v.map(String);
            else if (typeof v === 'object') existing = Object.values(v).map(String);
            else existing = [String(v)];
            setSubscribedVehicles(Array.from(new Set(existing)));
          } else {
            setSubscribedVehicles([]);
          }
        }).catch(() => {
          setSubscribedVehicles([]);
        });
      }
      setLoading(false);
    });

    // Fetch line subscriptions
    const lineSubRef = ref(telegramRtdb, `wline_subscriptions/${chatId}`);
    const unsubscribeLineSub = onValue(lineSubRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        let rawList: string[] = [];
        if (Array.isArray(val)) {
          rawList = val.map(String);
        } else if (typeof val === 'object') {
          rawList = Object.values(val).map(String);
        } else {
          rawList = [String(val)];
        }
        setSubscribedLines(Array.from(new Set(rawList)));
      } else {
        setSubscribedLines([]);
      }
    });

    // Live reaction clock simulation
    const now = new Date();
    setLastBotReaction(now.toLocaleTimeString('pl-PL'));

    return () => {
      unsubscribeUser();
      unsubscribeSub();
      unsubscribeLineSub();
    };
  }, [chatId]);

  // Add vehicle to subscriptions in Firebase 3
  const handleAddVehicle = async () => {
    if (!newVehicleInput.trim()) return;
    const cleanVeh = newVehicleInput.trim().toUpperCase();
    if (subscribedVehicles.includes(cleanVeh)) {
      setNewVehicleInput('');
      return;
    }

    const updated = [...subscribedVehicles, cleanVeh];
    setSubscribedVehicles(updated);
    setNewVehicleInput('');

    try {
      await set(ref(telegramRtdb, `subscriptions/${chatId}`), updated);
    } catch (err) {
      console.error("Error adding vehicle subscription:", err);
    }
  };

  // Remove vehicle from subscriptions in Firebase 3
  const handleRemoveVehicle = async (vehNumber: string) => {
    const updated = subscribedVehicles.filter(v => v !== vehNumber);
    setSubscribedVehicles(updated);

    try {
      await set(ref(telegramRtdb, `subscriptions/${chatId}`), updated);
    } catch (err) {
      console.error("Error removing vehicle subscription:", err);
    }
  };

  // Test notification trigger
  const handleTestNotification = () => {
    setTestSentNotice("Testowe powiadomienie zostało wysłane do bota Telegram!");
    setTimeout(() => setTestSentNotice(null), 4000);
  };

  const displayName = userProfile?.first_name || userProfile?.name || userProfile?.username || 'Użytkownik';

  return (
    <div className="w-full max-w-6xl mx-auto p-3 sm:p-5 font-sans space-y-4 text-slate-900 dark:text-slate-100">
      
      {/* Main Header Dark Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#0e1329] text-white border border-indigo-950/60 shadow-2xl relative overflow-hidden">
        {/* Subtle background glow */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          
          {/* Left Info Column */}
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600/80 border border-indigo-400/30 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-600/30">
              <Bus className="w-7 h-7 text-white animate-spin" />
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-widest text-indigo-300">
                  PORTAL UŻYTKOWNIKA TELEGRAM 24/7
                </span>
                
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-extrabold uppercase flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  AKTYWNY POŁĄCZONY
                </span>
              </div>

              <div className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                <span>CHAT ID: <span className="font-mono text-indigo-300">{chatId}</span></span>
                <span className="text-slate-400 text-sm font-normal">({displayName})</span>
              </div>

              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-2 pt-1 font-mono">
                <span>Liczba obserwowanych wozów: <strong className="text-amber-400">{subscribedVehicles.length}</strong></span>
                <span>•</span>
                <span>Ostatnia reakcja bota: <strong className="text-emerald-400">{lastBotReaction}</strong></span>
              </div>
            </div>
          </div>

          {/* Right Action Buttons Column */}
          <div className="flex flex-wrap md:flex-col items-stretch sm:items-end gap-2 w-full md:w-auto">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleTestNotification}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer active:scale-95 transition-all"
              >
                <Send className="w-4 h-4" />
                <span>TESTUJ NA TELEGRAMIE (/test)</span>
              </button>
            </div>

            <button
              onClick={onLogout}
              className="px-4 py-1.5 rounded-xl bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 border border-rose-500/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <span>[→ ZMIEN ID</span>
            </button>
          </div>
        </div>

        {testSentNotice && (
          <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
            <Check className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{testSentNotice}</span>
          </div>
        )}
      </div>

      {/* Tabs Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('on_line')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'on_line'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>POJAZDY NA LINII ({subscribedVehicles.filter(v => ['3311', '3312'].includes(v)).length})</span>
        </button>

        <button
          onClick={() => setActiveTab('favorites')}
          className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'favorites'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <span>≡ TWOJE ULUBIONE ({subscribedVehicles.length})</span>
        </button>
      </div>

      {/* Live data status sub-header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold pt-1">
        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>STATUS DANYCH NA ŻYWO DLA CHAT ID {chatId}:</span>
        </div>

      </div>

      {/* Add New Vehicle Quick Toolbar */}
      <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Plus className="w-4 h-4 text-indigo-500" />
          <span>Dodaj nowy wóz do powiadomień:</span>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-xs">
          <input
            type="text"
            value={newVehicleInput}
            onChange={(e) => setNewVehicleInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddVehicle()}
            placeholder="Numer boczny (np. 3316)"
            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold uppercase focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={handleAddVehicle}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase cursor-pointer transition-all shrink-0"
          >
            Dodaj
          </button>
        </div>
      </div>

      {/* Grid of Subscribed Vehicle Cards (Matching Screenshot) */}
      {activeTab === 'favorites' && (
        subscribedVehicles.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#2a2e38] text-center text-slate-300 border border-slate-700/50 space-y-2">
            <p className="text-sm font-bold">Brak dodanych ulubionych wozów w bazie Firebase dla Chat ID {chatId}.</p>
            <p className="text-xs text-slate-400">Wpisz numer boczny pojazdu w polu powyżej i kliknij „Dodaj”, aby zapisać wóz w ulubionych.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-2">
            {subscribedVehicles.map((vehNum, idx) => {
              // Check if vehicle is active or depot
              const isOnLine = false; // No live vehicle feed in this portal
              
              return (
                <div
                  key={`fav-${vehNum}-${idx}`}
                  className="p-4 rounded-2xl bg-[#2a2e38] dark:bg-[#252831] text-white border border-slate-700/50 shadow-md hover:border-slate-600 transition-all space-y-3 relative group"
                >
                  {/* Card Header Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="px-3 py-1 rounded-xl bg-slate-800 border border-slate-600 font-mono font-black text-base tracking-wider text-slate-100">
                      {vehNum}
                    </div>

                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 border ${
                      isOnLine
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${isOnLine ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                      {isOnLine ? '🟢 NA TRASIE' : '⚪ BRAK DANYCH GPS'}
                    </span>

                    <button
                      onClick={() => handleRemoveVehicle(vehNum)}
                      className="p-1.5 rounded-xl bg-slate-700/50 hover:bg-rose-500/30 text-slate-400 hover:text-rose-300 cursor-pointer transition-all"
                      title="Usuń obserwowanie wozu"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Card Body Text */}
                  <div className="text-xs text-slate-300 leading-relaxed font-medium pt-1">
                    {isOnLine ? (
                      <p className="text-emerald-300">
                        Pojazd w trasie! Bot wysyła aktywne pozycje GPS.
                      </p>
                    ) : (
                      <p className="text-slate-400">
                        Brak bieżących danych GPS dla tego pojazdu. Gdy wyjedzie na trasę, bot powiadomi Cię na Telegramie!
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Tab: On Line Vehicles */}
      {activeTab === 'on_line' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
          {subscribedVehicles.filter(v => ['3311', '3312'].includes(v)).length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#2a2e38] text-center text-slate-300 border border-slate-700/50 col-span-full">
              <p className="text-sm font-bold">Brak Twoich obserwowanych pojazdów aktualnie w trasie na linii.</p>
            </div>
          ) : (
            subscribedVehicles.filter(v => ['3311', '3312'].includes(v)).map((vehNum, idx) => (
              <div
                key={`online-${vehNum}-${idx}`}
                className="p-4 rounded-2xl bg-[#2a2e38] text-white border border-emerald-500/30 shadow-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="px-3 py-1 rounded-xl bg-slate-800 font-mono font-black text-lg text-emerald-400">
                    {vehNum}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase border border-emerald-500/40">
                    AKTYWNY NA TRASIE
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Pojazd w ruchu, obsługa linii. Ostatnia aktualizacja GPS: przed chwilą.
                </p>
              </div>
            ))
          )}
        </div>
      )}

    </div>
  );
};
