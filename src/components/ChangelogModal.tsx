import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Sparkles, Clock, Calendar, CheckCircle2, ChevronRight } from 'lucide-react';

export interface Changelog {
  id: string;
  version: string;
  date: string;
  title: string;
  content: string;
  isDraft?: boolean;
}

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
  changelogs: Changelog[];
  language: 'pl' | 'en' | 'cs';
  theme: 'light' | 'dark' | 'midnight' | 'gray';
  onMarkAsRead: (id: string) => void;
  latestOnly?: boolean; // If true, only shows the latest update popup style
}

export default function ChangelogModal({
  isOpen,
  onClose,
  changelogs = [],
  language = 'pl',
  theme = 'dark',
  onMarkAsRead,
  latestOnly = false
}: ChangelogModalProps) {
  const [activeSubTab, setActiveSubTab] = useState<'newest' | 'history'>(latestOnly ? 'newest' : 'newest');

  if (!isOpen || changelogs.length === 0) return null;

  // Sort changelogs by date/ID descending (newest first)
  const sortedChangelogs = [...changelogs].filter(c => !c.isDraft).sort((a, b) => b.id.localeCompare(a.id));
  const latestChangelog = sortedChangelogs[0];

  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';

  // Modal styles based on theme
  const modalBg = isLight
    ? 'bg-slate-50 text-slate-900 border border-slate-200'
    : isMidnight
      ? 'bg-zinc-950 text-slate-100 border border-zinc-900'
      : isGray
        ? 'bg-[#485058] text-white border border-slate-600'
        : 'bg-slate-900/95 text-slate-100 border border-slate-800/85';

  const cardBg = isLight
    ? 'bg-white border border-slate-200/80 shadow-sm'
    : isMidnight
      ? 'bg-zinc-900 border border-zinc-850/60'
      : isGray
        ? 'bg-[#3b424a] border border-slate-650'
        : 'bg-slate-950/40 border border-slate-800/60';

  const textSub = isLight ? 'text-slate-500' : 'text-slate-400';
  const textTitle = isLight ? 'text-slate-900' : 'text-white';
  const scrollbarColor = isLight ? 'theme-light-scroll' : 'custom-scrollbar';

  const headerBorderClass = isLight ? 'border-slate-200' : 'border-white/10';
  const tabContainerBg = isLight ? 'bg-slate-100/50 border-b border-slate-200' : 'border-b border-white/5 bg-black/10';
  const tabActiveColor = isLight ? 'border-indigo-600 text-indigo-600' : 'border-indigo-500 text-indigo-400';
  const tabInactiveColor = isLight ? 'text-slate-500 hover:text-slate-800' : 'text-slate-400 hover:text-slate-200';

  const timelineDotBorder = isLight ? 'border-slate-50' : isMidnight ? 'border-zinc-950' : isGray ? 'border-[#485058]' : 'border-slate-900';
  const footerBg = isLight ? 'bg-slate-100/50 border-t border-slate-200' : 'bg-black/20 border-t border-white/5';

  const st = (plVal: string, enVal: string, csVal?: string) => {
    if (language === 'pl') return plVal;
    if (language === 'cs') return csVal || enVal;
    return enVal;
  };

  const handleClose = () => {
    if (latestChangelog) {
      onMarkAsRead(latestChangelog.id);
    }
    onClose();
  };

  // Helper to parse double-newlines or bullets in content
  const renderChangelogContent = (content: string) => {
    if (!content) return null;
    return (
      <div className="space-y-2 text-xs md:text-sm leading-relaxed">
        {content.split('\n').map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={idx} className="h-2" />;
          
          if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
            const cleanLine = trimmed.substring(1).trim();
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-1.5 my-1">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className={isLight ? 'text-slate-700' : 'text-slate-200'}>{cleanLine}</span>
              </div>
            );
          }
          return (
            <p key={idx} className={isLight ? 'text-slate-700' : 'text-slate-300'}>
              {trimmed}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div 
      className="fixed inset-0 bg-black/75 backdrop-blur-md z-[11000] flex items-center justify-center p-4 overflow-y-auto"
      onClick={handleClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-3xl shadow-[0_25px_50px_-12px_rgba(0,0,0,0.6)] ${modalBg} flex flex-col max-h-[85vh] overflow-hidden`}
      >
        {/* Header Section */}
        <div className={`p-6 pb-4 border-b ${headerBorderClass} flex items-center justify-between relative shrink-0`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${isLight ? 'bg-indigo-50 border-indigo-150 text-indigo-600' : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400'} border flex items-center justify-center`}>
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <h2 className={`text-lg font-display font-black tracking-tight ${textTitle} flex items-center gap-2`}>
                {st('Dziennik zmian', 'Changelog', 'Přehled změn')}
              </h2>
              <p className={`text-[11px] font-medium uppercase tracking-wider ${textSub}`}>
                {st('Co nowego w Albatrosova?', 'What\'s new in Albatrosova?', 'Co je nového v Albatrosova?')}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className={`p-1.5 rounded-xl ${isLight ? 'hover:bg-slate-100 text-slate-500 hover:text-slate-800' : 'hover:bg-white/10 text-slate-400 hover:text-white'} transition-colors cursor-pointer`}
            title={st('Zamknij', 'Close', 'Zavřít')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-Tabs (Newest vs History) - hidden if latestOnly is true or only 1 changelog exists */}
        {!latestOnly && sortedChangelogs.length > 1 && (
          <div className={`flex ${tabContainerBg} shrink-0 px-6`}>
            <button
              onClick={() => setActiveSubTab('newest')}
              className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-2 mr-6 ${
                activeSubTab === 'newest'
                  ? tabActiveColor
                  : `border-transparent ${tabInactiveColor}`
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {st('Najnowsza aktualizacja', 'Latest Update', 'Nejnovější aktualizace')}
            </button>
            <button
              onClick={() => setActiveSubTab('history')}
              className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
                activeSubTab === 'history'
                  ? tabActiveColor
                  : `border-transparent ${tabInactiveColor}`
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {st('Historia wersji', 'Version History', 'Historie změn')}
            </button>
          </div>
        )}

        {/* Scrollable Content Container */}
        <div className={`p-6 overflow-y-auto flex-1 ${scrollbarColor}`}>
          {activeSubTab === 'newest' || latestOnly || sortedChangelogs.length === 1 ? (
            /* Newest Changelog Display */
            <div className="space-y-5">
              <div className={`p-5 rounded-2xl ${cardBg} relative overflow-hidden`}>
                <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                  <Sparkles className="h-24 w-24 text-indigo-500" />
                </div>
                
                <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4 pb-4 border-b ${isLight ? 'border-slate-100' : 'border-white/5'}`}>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 text-xs font-mono font-extrabold rounded-full bg-indigo-500 text-white shadow-sm shadow-indigo-500/20">
                      v{latestChangelog.version}
                    </span>
                    <h3 className={`text-base font-extrabold ${textTitle}`}>
                      {latestChangelog.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{latestChangelog.date}</span>
                  </div>
                </div>

                {renderChangelogContent(latestChangelog.content)}
              </div>
            </div>
          ) : (
            /* History Timeline Display */
            <div className={`space-y-6 relative pl-4 border-l-2 ${isLight ? 'border-slate-200' : 'border-indigo-500/10'}`}>
              {sortedChangelogs.map((item, index) => (
                <div key={item.id} className="relative group">
                  {/* Timeline Dot */}
                  <div className={`absolute -left-[23px] top-1 w-3 h-3 rounded-full bg-indigo-500 border-2 ${timelineDotBorder} group-hover:scale-125 transition-transform duration-200`} />
                  
                  <div className={`p-5 rounded-2xl ${cardBg} transition-all duration-200 hover:border-indigo-500/20`}>
                    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5 pb-3 border-b ${isLight ? 'border-slate-100' : 'border-white/5'}`}>
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                          v{item.version}
                        </span>
                        <h4 className={`text-sm font-extrabold ${textTitle}`}>
                          {item.title}
                        </h4>
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                        <Calendar className="h-3 w-3" />
                        <span>{item.date}</span>
                      </div>
                    </div>
                    {renderChangelogContent(item.content)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className={`p-4.5 ${footerBg} flex items-center justify-between shrink-0`}>
          <div className="text-xs font-semibold pl-1.5">
            {latestOnly ? (
              <span className="text-indigo-500 dark:text-indigo-400 flex items-center gap-1 font-medium animate-pulse">
                <Sparkles className="h-3.5 w-3.5" />
                {st('Nowość!', 'New update!', 'Nová aktualizace!')}
              </span>
            ) : (
              <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>
                {st(`Wszystkich aktualizacji: ${changelogs.length}`, `Total updates: ${changelogs.length}`, `Celkem změn: ${changelogs.length}`)}
              </span>
            )}
          </div>
          
          <button
            onClick={handleClose}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] transition-all text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-indigo-600/20 cursor-pointer flex items-center gap-1.5"
          >
            <span>{st('Zatwierdź i Zamknij', 'Acknowledge & Close', 'Rozumím a Zavřít')}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
