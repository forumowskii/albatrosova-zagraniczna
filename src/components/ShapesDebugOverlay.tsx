import React, { useState, useEffect } from 'react';
import { shapeDebug, ShapeLogEntry } from '../utils/shapeDebug';
import { Terminal, X, Trash2, ChevronDown, ChevronUp, Activity, CheckCircle2, AlertTriangle, AlertCircle, Info, Route } from 'lucide-react';

export const ShapesDebugOverlay: React.FC = () => {
  const [logs, setLogs] = useState<ShapeLogEntry[]>([]);
  const [isEnabled, setIsEnabled] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [filterSource, setFilterSource] = useState<string>('ALL');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = shapeDebug.subscribe((newLogs, enabled) => {
      setLogs(newLogs);
      setIsEnabled(enabled);
    });
    return () => unsubscribe();
  }, []);

  if (!isEnabled) return null;

  const filteredLogs = logs.filter(l => {
    if (filterSource === 'ALL') return true;
    if (filterSource === 'ERRORS') return l.type === 'error' || l.type === 'warning';
    return l.source === filterSource;
  });

  const latestLineLog = logs.find(l => l.lineId);

  return (
    <div className="fixed bottom-4 right-4 z-[99999] w-[95vw] max-w-[540px] shadow-2xl rounded-2xl overflow-hidden border border-indigo-500/30 bg-slate-950/95 text-slate-100 font-sans backdrop-blur-md transition-all animate-fade-in">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between select-none">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
            <Route className="h-4 w-4 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-100">
                Shapes Debugger
              </span>
              <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
                LIVE
              </span>
            </div>
            {latestLineLog && (
              <span className="text-[10px] text-slate-400 block font-mono">
                Ostatnia linia: <strong className="text-indigo-300">#{latestLineLog.lineId}</strong> ({latestLineLog.source})
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => shapeDebug.clear()}
            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            title="Wyczyść logi"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            title={isMinimized ? "Maksymalizuj" : "Minimalizuj"}
          >
            {isMinimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <button
            onClick={() => shapeDebug.setEnabled(false)}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            title="Zamknij (wyłącz w panelu admina)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <div className="flex flex-col h-[380px]">
          {/* Controls / Filter Tabs */}
          <div className="px-3 py-2 bg-slate-900/50 border-b border-slate-850 flex items-center justify-between text-[10px] gap-1 overflow-x-auto scrollbar-none">
            <div className="flex items-center gap-1">
              {['ALL', 'LiveMap', 'Schedules', 'API', 'ERRORS'].map(s => (
                <button
                  key={s}
                  onClick={() => setFilterSource(s)}
                  className={`px-2 py-1 rounded-md font-extrabold uppercase transition-all cursor-pointer ${
                    filterSource === s
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  {s === 'ALL' ? 'Wszystkie' : s === 'ERRORS' ? 'Błędy/Ostrzeżenia' : s}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-slate-500 font-mono shrink-0 pl-2">
              Liczba logów: {filteredLogs.length}
            </span>
          </div>

          {/* Terminal Logs List */}
          <div className="flex-1 p-3 overflow-y-auto font-mono text-[11px] space-y-1.5 select-text scrollbar-thin scrollbar-thumb-slate-700">
            {filteredLogs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs text-center p-6 space-y-2">
                <Terminal className="h-8 w-8 text-slate-700" />
                <p>Brak logów diagnostycznych kształtów.</p>
                <p className="text-[10px] text-slate-600">
                  Otwórz mapę, wybierz linię w rozkładach lub kliknij pojazd, aby uruchomić pobieranie geometrii.
                </p>
              </div>
            ) : (
              filteredLogs.map(log => {
                const isExpanded = expandedLogId === log.id;
                let badgeBg = 'bg-slate-800 text-slate-300 border-slate-700';
                let icon = <Info className="h-3 w-3 text-sky-400 shrink-0" />;

                if (log.type === 'success') {
                  badgeBg = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
                  icon = <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />;
                } else if (log.type === 'warning') {
                  badgeBg = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
                  icon = <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />;
                } else if (log.type === 'error') {
                  badgeBg = 'bg-rose-500/10 text-rose-400 border-rose-500/30';
                  icon = <AlertCircle className="h-3 w-3 text-rose-400 shrink-0" />;
                }

                return (
                  <div
                    key={log.id}
                    className={`p-2 rounded-lg border transition-all ${badgeBg} hover:bg-slate-900/80`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {icon}
                        <span className="text-[10px] font-bold opacity-60">[{log.timestamp}]</span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-slate-950/60 border border-slate-800">
                          {log.source}
                        </span>
                        {log.lineId && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            #{log.lineId}
                          </span>
                        )}
                      </div>
                      {log.details && (
                        <button
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          className="text-[9px] text-indigo-400 hover:underline uppercase font-bold shrink-0 cursor-pointer"
                        >
                          {isExpanded ? 'Ukryj dane' : 'Pokaż JSON'}
                        </button>
                      )}
                    </div>

                    <div className="mt-1 text-[11px] leading-relaxed break-words">
                      {log.message}
                    </div>

                    {isExpanded && log.details && (
                      <div className="mt-2 p-2 rounded bg-slate-950/90 border border-slate-800 text-[10px] text-slate-300 overflow-x-auto max-h-40">
                        <pre className="whitespace-pre-wrap">{JSON.stringify(log.details, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
