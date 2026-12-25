/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Copy, Check, Download, Search, Terminal, Code, Cpu, Layers, MapPin, Bus, RefreshCw, AlertCircle, Database, CheckCircle2 } from 'lucide-react';

export interface RawFileEntry {
  id: string;
  name: string;
  endpoint?: string;
  description?: string;
  data: any;
  sourceBadge?: string;
}

export interface ApiDiagnosticsData {
  isOpen: boolean;
  type: 'vehicle' | 'stop' | 'route' | 'line' | 'general' | 'schedule' | 'raw_data';
  title?: string;
  subtitle?: string;
  item: any;
  rawFiles?: RawFileEntry[];
  activeFileId?: string;
  timestamp?: string;
  city?: string;
  isRawData?: boolean;
  onRefreshRaw?: () => void;
}

interface ApiDiagnosticsModalProps {
  data: ApiDiagnosticsData | null;
  onClose: () => void;
  language?: 'pl' | 'en' | 'cs';
}

export const ApiDiagnosticsModal: React.FC<ApiDiagnosticsModalProps> = ({
  data,
  onClose,
  language = 'pl'
}) => {
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeView, setActiveView] = useState<'json' | 'table'>('json');
  const [selectedFileId, setSelectedFileId] = useState<string>('primary');

  // Keep selectedFileId synced when data changes
  React.useEffect(() => {
    if (data?.activeFileId) {
      setSelectedFileId(data.activeFileId);
    } else if (data?.rawFiles && data.rawFiles.length > 0) {
      setSelectedFileId(data.rawFiles[0].id);
    } else {
      setSelectedFileId('primary');
    }
  }, [data?.activeFileId, data?.rawFiles]);

  if (!data || !data.isOpen) return null;

  const currentRawFile = data.rawFiles?.find(f => f.id === selectedFileId);
  const rawItem = currentRawFile ? currentRawFile.data : (data.item || {});

  // Extract summary info from raw datasets
  const rawSummary = useMemo(() => {
    if (!data?.isRawData) return null;

    let routeObj: any = null;
    let stopObj: any = null;

    // Find in rawFiles
    const routeFile = data.rawFiles?.find(f => f.id === 'route_record');
    if (routeFile?.data) {
      routeObj = routeFile.data;
    }
    const stopFile = data.rawFiles?.find(f => f.id === 'stop_record');
    if (stopFile?.data) {
      stopObj = stopFile.data;
    }

    // Fallbacks from envelope data if available
    const envelope = data.rawFiles?.find(f => f.id === 'full_envelope')?.data;
    if (envelope) {
      if (!routeObj && envelope.rawRouteRecord) routeObj = envelope.rawRouteRecord;
      if (!stopObj && envelope.rawStopRecord) stopObj = envelope.rawStopRecord;
    }

    if (!routeObj && !stopObj) return null;

    // Line / Route name
    const lineName = routeObj?.routeShortName || routeObj?.id || '';
    
    // Type description
    const routeTypeVal = String(routeObj?.routeType || '').toUpperCase();
    let typeName = routeTypeVal === 'TRAM' || routeTypeVal === '0' ? 'Tramwaj' : (routeTypeVal === 'BUS' || routeTypeVal === '3' ? 'Autobus' : routeTypeVal || 'Inny');

    // Town / Zone
    const townName = stopObj?.zoneId || '';

    // Stop name and code
    const stopName = stopObj?.stopName || '';
    const stopCode = stopObj?.stopCode || '';

    return {
      line: lineName,
      type: typeName,
      town: townName,
      stopName,
      stopCode,
      rawType: routeTypeVal,
      longName: routeObj?.routeLongName || ''
    };
  }, [data]);

  const jsonString = useMemo(() => {
    try {
      return JSON.stringify(rawItem, null, 2);
    } catch (e) {
      return String(rawItem);
    }
  }, [rawItem]);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileTag = currentRawFile ? currentRawFile.id : (data.type || 'diagnostic');
    a.download = `raw_${fileTag}_${data.item?.id || data.item?.stopCode || data.item?.stopId || 'data'}_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Filter properties for table view
  const flattenedProps = useMemo(() => {
    const list: { key: string; value: any; type: string }[] = [];
    const walk = (obj: any, prefix = '') => {
      if (obj === null || obj === undefined) {
        list.push({ key: prefix, value: String(obj), type: 'null' });
        return;
      }
      if (typeof obj === 'object' && !Array.isArray(obj)) {
        for (const k of Object.keys(obj)) {
          walk(obj[k], prefix ? `${prefix}.${k}` : k);
        }
      } else if (Array.isArray(obj)) {
        list.push({ key: prefix, value: `Array(${obj.length})`, type: 'array' });
        obj.slice(0, 10).forEach((val, idx) => {
          walk(val, `${prefix}[${idx}]`);
        });
      } else {
        list.push({ key: prefix, value: obj, type: typeof obj });
      }
    };
    walk(rawItem);
    return list;
  }, [rawItem]);

  const filteredProps = useMemo(() => {
    if (!searchQuery.trim()) return flattenedProps;
    const q = searchQuery.toLowerCase().trim();
    return flattenedProps.filter(
      p => p.key.toLowerCase().includes(q) || String(p.value).toLowerCase().includes(q)
    );
  }, [flattenedProps, searchQuery]);

  // Syntax highlighted JSON lines
  const highlightedJson = useMemo(() => {
    if (!searchQuery.trim()) {
      return jsonString;
    }
    return jsonString;
  }, [jsonString, searchQuery]);

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md"
        onClick={onClose}
        id="api-diagnostics-modal-overlay"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 15 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-950 border border-slate-800/80 shadow-2xl shadow-black/90 overflow-hidden text-slate-200 font-sans"
          id="api-diagnostics-modal-window"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 bg-slate-900/90 border-b border-slate-800/80 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-inner ${
                data.isRawData 
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' 
                  : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400'
              }`}>
                {data.isRawData ? (
                  <Code className="w-5 h-5 animate-pulse" />
                ) : data.type === 'vehicle' ? (
                  <Bus className="w-5 h-5" />
                ) : data.type === 'stop' ? (
                  <MapPin className="w-5 h-5" />
                ) : (
                  <Database className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    data.isRawData
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}>
                    {data.isRawData 
                      ? 'Surowe API przewoźnika (Open Data)' 
                      : data.type === 'vehicle' 
                        ? 'Pojazd (Vehicle API)' 
                        : data.type === 'stop' 
                          ? 'Przystanek (Stop API)' 
                          : 'Surowe Dane API'}
                  </span>
                  {data.city && (
                    <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
                      {data.city}
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    {data.isRawData ? '100% SUROWE DANE (BEZ KONWERSJI)' : '200 OK • RAW FEED'}
                  </span>
                </div>
                <h2 className="text-base font-black text-white tracking-tight truncate mt-0.5">
                  {data.title || (data.type === 'vehicle' ? `Pojazd #${rawItem.sideNumber || rawItem.id || 'N/A'}` : `Przystanek #${rawItem.id || rawItem.stopCode || 'N/A'}`)}
                </h2>
                {data.subtitle && (
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {data.subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {data.onRefreshRaw && (
                <button
                  onClick={data.onRefreshRaw}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer border border-slate-700"
                  title="Pobierz ponownie najświeższe dane z API"
                  id="api-diagnostics-refresh-btn"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Odśwież</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer border border-transparent hover:border-slate-700"
                title="Zamknij (Esc)"
                id="api-diagnostics-close-btn"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Multi-File Tab Bar (for raw datasets) */}
          {data.rawFiles && data.rawFiles.length > 0 && (
            <div className="flex flex-col bg-slate-900/90 border-b border-slate-800/80 shrink-0">
              <div className="flex items-center gap-1.5 px-4 py-2 overflow-x-auto scrollbar-thin">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider mr-1 shrink-0 flex items-center gap-1 font-mono">
                  <Terminal className="w-3 h-3 text-emerald-400" /> Pliki:
                </span>
                {data.rawFiles.map((file) => {
                  const isActive = selectedFileId === file.id;
                  return (
                    <button
                      key={file.id}
                      onClick={() => setSelectedFileId(file.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer border shadow-sm ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/30'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-800/80'
                      }`}
                      id={`raw-data-tab-${file.id}`}
                    >
                      <span>{file.name}</span>
                      {file.sourceBadge && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-sans font-bold uppercase tracking-tight ${
                          isActive ? 'bg-black/30 text-emerald-100' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {file.sourceBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active File Context Info */}
              {currentRawFile && (currentRawFile.description || currentRawFile.endpoint) && (
                <div className="flex items-center justify-between px-5 py-1.5 bg-slate-950/60 border-t border-slate-800/40 text-[11px] text-slate-400 flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    <span className="font-semibold text-slate-300">{currentRawFile.name}:</span>
                    <span className="text-slate-400">{currentRawFile.description}</span>
                  </div>
                  {currentRawFile.endpoint && (
                    <span className="font-mono text-[10px] text-sky-400 bg-sky-950/50 px-2 py-0.5 rounded border border-sky-900/60 truncate max-w-sm">
                      {currentRawFile.endpoint}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Raw API Summary Card */}
          {rawSummary && (
            <div className="mx-5 my-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center font-black text-emerald-400 font-mono text-base border border-emerald-500/30 shadow-inner shrink-0">
                  {rawSummary.line || '?'}
                </div>
                <div>
                  <div className="font-black text-sm text-white flex items-center gap-2">
                    <span>Linia {rawSummary.line}</span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-emerald-600 text-white font-sans tracking-wide">
                      {rawSummary.type}
                    </span>
                  </div>
                  {rawSummary.longName && (
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate max-w-md font-sans">
                      {rawSummary.longName}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-sans md:ml-auto">
                {rawSummary.town && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Miejscowość / Strefa:</span>
                    <span className="text-emerald-300 font-black text-[11px] bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
                      {rawSummary.town}
                    </span>
                  </div>
                )}
                {rawSummary.stopName && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Przystanek:</span>
                    <span className="text-slate-200 font-black text-[11px] bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
                      {rawSummary.stopName} {rawSummary.stopCode ? `(słupek: ${rawSummary.stopCode})` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 px-5 py-3 bg-slate-900/40 border-b border-slate-800/50 text-xs shrink-0">
            <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
              <span className="text-[9px] font-bold uppercase text-slate-400">ID / Kod</span>
              <span className="font-mono font-black text-slate-200 truncate">{String(rawItem.id ?? rawItem.stopId ?? rawItem.vehicleCode ?? rawItem.tripId ?? '—')}</span>
            </div>
            {rawItem.lat !== undefined && (
              <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
                <span className="text-[9px] font-bold uppercase text-slate-400">Współrzędne</span>
                <span className="font-mono font-bold text-sky-400 truncate">{Number(rawItem.lat).toFixed(4)}, {Number(rawItem.lng ?? rawItem.lon ?? 0).toFixed(4)}</span>
              </div>
            )}
            {rawItem.speed !== undefined && (
              <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
                <span className="text-[9px] font-bold uppercase text-slate-400">Prędkość</span>
                <span className="font-mono font-black text-emerald-400">{rawItem.speed} km/h</span>
              </div>
            )}
            {rawItem.delayMinutes !== undefined && (
              <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
                <span className="text-[9px] font-bold uppercase text-slate-400">Opóźnienie</span>
                <span className={`font-mono font-black ${rawItem.delayMinutes > 0 ? 'text-rose-400' : rawItem.delayMinutes < 0 ? 'text-sky-400' : 'text-emerald-400'}`}>
                  {rawItem.delayMinutes > 0 ? `+${rawItem.delayMinutes} min` : `${rawItem.delayMinutes} min`}
                </span>
              </div>
            )}
            {(rawItem.bearing !== undefined || rawItem.heading !== undefined || rawItem.angle !== undefined) && (
              <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
                <span className="text-[9px] font-bold uppercase text-slate-400">Kąt / Azymut</span>
                <span className="font-mono font-black text-amber-400">{rawItem.bearing ?? rawItem.heading ?? rawItem.angle}°</span>
              </div>
            )}
            {rawItem.brigade && (
              <div className="flex flex-col bg-slate-900/60 p-2 rounded-lg border border-slate-800/60">
                <span className="text-[9px] font-bold uppercase text-slate-400">Brygada</span>
                <span className="font-mono font-bold text-slate-200">{String(rawItem.brigade)}</span>
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-slate-900/30 border-b border-slate-800/50 shrink-0 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtruj właściwości (np. speed, bearing, trip)..."
                  className="w-full bg-slate-900 text-xs text-white pl-8 pr-3 py-1.5 rounded-lg border border-slate-700/80 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                  id="api-diagnostics-search-input"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* View Switcher */}
              <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                <button
                  onClick={() => setActiveView('json')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${activeView === 'json' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  JSON
                </button>
                <button
                  onClick={() => setActiveView('table')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${activeView === 'table' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  Tabela ({filteredProps.length})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-colors cursor-pointer border border-slate-700 shadow-sm"
                id="api-diagnostics-copy-btn"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                <span>{copied ? 'Skopiowano!' : 'Kopiuj JSON'}</span>
              </button>

              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-md shadow-indigo-600/20"
                id="api-diagnostics-download-btn"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Pobierz .json</span>
              </button>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 overflow-auto p-5 font-mono text-xs select-text bg-slate-950">
            {activeView === 'json' ? (
              <pre className="text-slate-300 leading-relaxed overflow-x-auto whitespace-pre-wrap break-words selection:bg-indigo-500 selection:text-white">
                <code>{highlightedJson}</code>
              </pre>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400 font-sans tracking-wider">
                      <th className="py-2 px-3">Klucz (Property)</th>
                      <th className="py-2 px-3">Typ</th>
                      <th className="py-2 px-3">Wartość (Raw Value)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {filteredProps.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-900/60 transition-colors">
                        <td className="py-1.5 px-3 text-sky-400 font-bold font-mono">{p.key}</td>
                        <td className="py-1.5 px-3 text-purple-400 text-[10px]">{p.type}</td>
                        <td className="py-1.5 px-3 text-slate-200 font-mono break-all">
                          {typeof p.value === 'boolean' ? (
                            <span className={p.value ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>{String(p.value)}</span>
                          ) : typeof p.value === 'number' ? (
                            <span className="text-amber-400 font-bold">{p.value}</span>
                          ) : p.value === null ? (
                            <span className="text-rose-400 italic">null</span>
                          ) : (
                            String(p.value)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-2.5 bg-slate-900/80 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 shrink-0 font-sans">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              <span>Snapshot API pobrany: <strong className="text-slate-300 font-mono">{data.timestamp || new Date().toLocaleTimeString()}</strong></span>
            </div>
            <span className="text-slate-500 text-[10px]">Albatrosova Live Transit Inspector</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
