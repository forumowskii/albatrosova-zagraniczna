import React, { useState, useEffect } from 'react';

interface OfflineBannerProps {
  onRetryConnection?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ onRetryConnection }) => {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [showRestoredToast, setShowRestoredToast] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setShowRestoredToast(true);
      const timer = setTimeout(() => {
        setShowRestoredToast(false);
      }, 3500);
      return () => clearTimeout(timer);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setIsMinimized(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const checkConnectivity = async () => {
    setIsChecking(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch('/api/health?t=' + Date.now(), { signal: controller.signal, cache: 'no-store' }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        setIsOnline(true);
        setShowRestoredToast(true);
        if (onRetryConnection) onRetryConnection();
        setTimeout(() => setShowRestoredToast(false), 3500);
      } else {
        setIsOnline(false);
      }
    } catch {
      setIsOnline(false);
    } finally {
      setIsChecking(false);
    }
  };

  if (isOnline && !showRestoredToast) {
    return null;
  }

  // Toast when online is restored
  if (showRestoredToast && isOnline) {
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] animate-bounce pointer-events-none">
        <div className="bg-emerald-600/95 backdrop-blur-md text-white font-medium px-4 py-2.5 rounded-2xl shadow-2xl border border-emerald-400/40 flex items-center gap-2.5 text-xs sm:text-sm">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-300 animate-ping" />
          <i className="fa-solid fa-wifi text-emerald-200 text-sm" />
          <span>Połączono z internetem — przywrócono śledzenie na żywo</span>
        </div>
      </div>
    );
  }

  // Minimized offline pill
  if (isMinimized) {
    return (
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999]">
        <button
          onClick={() => setIsMinimized(false)}
          className="bg-amber-950/90 hover:bg-amber-900 backdrop-blur-md border border-amber-500/50 text-amber-200 px-3 py-1.5 rounded-full shadow-xl flex items-center gap-2 text-xs font-semibold transition-all duration-200 cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <i className="fa-solid fa-wifi-slash text-amber-400 text-xs" />
          <span>Tryb offline</span>
          <span className="text-[10px] opacity-75 bg-amber-900/80 px-1.5 py-0.5 rounded-md ml-1">Pokaż</span>
        </button>
      </div>
    );
  }

  // Full offline banner popup
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[92%] max-w-md animate-fade-in">
      <div className="bg-slate-950/95 backdrop-blur-xl border border-rose-500/40 rounded-2xl p-3.5 shadow-2xl text-slate-100 flex flex-col gap-2.5 relative overflow-hidden">
        {/* Glow effect */}
        <div className="absolute -top-10 -right-10 w-28 h-28 bg-rose-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <i className="fa-solid fa-wifi-slash text-base animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm text-slate-100 tracking-tight">Brak połączenia z internetem</h4>
                <span className="bg-rose-500/20 text-rose-300 text-[10px] font-extrabold px-1.5 py-0.5 rounded border border-rose-500/30">
                  OFFLINE
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                Wyświetlam zapisaną mapę, przystanki i rozkłady z pamięci podręcznej.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsMinimized(true)}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Zminimalizuj"
          >
            <i className="fa-solid fa-xmark text-sm" />
          </button>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-xs">
          <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <i className="fa-solid fa-database text-amber-400 text-[10px]" />
            <span>Dane podręczne aktywne</span>
          </span>

          <button
            onClick={checkConnectivity}
            disabled={isChecking}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
          >
            <i className={`fa-solid fa-rotate-right text-xs ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Sprawdzam...' : 'Spróbuj ponownie'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
