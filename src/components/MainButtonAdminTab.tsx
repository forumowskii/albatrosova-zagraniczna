import React, { useState, useEffect } from 'react';
import { ref, set as dbSet } from 'firebase/database';
import { rtdb } from '../firebase';
import { CustomMainButtonConfig, CustomMainVehicle, CustomMainButtonPreset, DEFAULT_MAIN_BUTTON_CONFIG, isScheduleActive, formatScheduleDays, TrackedRangeItem, CARRIER_PREFIX_OPTIONS, serializeRangesToString, parseStringToRanges, expandTrackedItemsToSides } from '../types/mainButton';
import { SvgPathRenderer } from './SvgPathRenderer';
import { cleanSideNumber } from '../utils/coWyjechaloTracker';
import { Sparkles, Eye, EyeOff, Save, RotateCcw, Plus, Trash2, LayoutGrid, List, AlignJustify, CreditCard, CheckCircle2, Sliders, SlidersHorizontal, Image as ImageIcon, BookmarkPlus, Layers, Calendar, Clock, Code, Shapes, Radio, Check, AlertTriangle, Crosshair, MoveHorizontal, Copy, Hash, Building2, Tag, ChevronDown, ChevronUp } from 'lucide-react';

interface MainButtonAdminTabProps {
  mainButtonConfig?: CustomMainButtonConfig;
  onSaveConfig?: (config: CustomMainButtonConfig) => void;
  isLight?: boolean;
  language?: 'pl' | 'en' | 'cs';
  addLog?: (msg: string) => void;
  firebasePhotos?: Record<string, any>;
  vehicles?: any[];
}

const COLOR_PRESETS = [
  {
    name: 'Zabytkowy Brąz / Złoto',
    bgFrom: '#5c2d13',
    bgTo: '#3a1c0b',
    borderColor: '#92400e',
    textColor: '#ffffff',
    glowColor: 'rgba(139,69,19,0.7)'
  },
  {
    name: 'Złoto Jubileuszowe',
    bgFrom: '#b45309',
    bgTo: '#78350f',
    borderColor: '#f59e0b',
    textColor: '#ffffff',
    glowColor: 'rgba(245,158,11,0.8)'
  },
  {
    name: 'Szmaragdy i Zieleń',
    bgFrom: '#065f46',
    bgTo: '#022c22',
    borderColor: '#10b981',
    textColor: '#ffffff',
    glowColor: 'rgba(16,185,129,0.7)'
  },
  {
    name: 'Neon Fiolet / Purpura',
    bgFrom: '#581c87',
    bgTo: '#3b0764',
    borderColor: '#a855f7',
    textColor: '#ffffff',
    glowColor: 'rgba(168,85,247,0.7)'
  },
  {
    name: 'Krwista Czerwień',
    bgFrom: '#991b1b',
    bgTo: '#450a0a',
    borderColor: '#ef4444',
    textColor: '#ffffff',
    glowColor: 'rgba(239,68,68,0.7)'
  },
  {
    name: 'Cyberpunk Błękit',
    bgFrom: '#1e3a8a',
    bgTo: '#0f172a',
    borderColor: '#3b82f6',
    textColor: '#ffffff',
    glowColor: 'rgba(59,130,246,0.7)'
  },
  {
    name: 'Elegancka Czerń i Srebro',
    bgFrom: '#27272a',
    bgTo: '#09090b',
    borderColor: '#52525b',
    textColor: '#f4f4f5',
    glowColor: 'rgba(161,161,170,0.5)'
  }
];

export const MainButtonAdminTab: React.FC<MainButtonAdminTabProps> = ({
  mainButtonConfig = DEFAULT_MAIN_BUTTON_CONFIG,
  onSaveConfig,
  isLight = false,
  language = 'pl',
  addLog,
  firebasePhotos = {},
  vehicles = []
}) => {
  const [config, setConfig] = useState<CustomMainButtonConfig>(() => {
    const rawCfg = mainButtonConfig || DEFAULT_MAIN_BUTTON_CONFIG;
    const initialRanges = Array.isArray(rawCfg.trackedRanges) && rawCfg.trackedRanges.length > 0
      ? rawCfg.trackedRanges
      : parseStringToRanges(rawCfg.trackedVehicleNumbers || '');

    return {
      ...DEFAULT_MAIN_BUTTON_CONFIG,
      ...rawCfg,
      trackedRanges: initialRanges,
      trackedVehicleNumbers: rawCfg.trackedVehicleNumbers || serializeRangesToString(initialRanges),
      customVehicles: Array.isArray(rawCfg.customVehicles) ? rawCfg.customVehicles : [],
      customPresets: Array.isArray(rawCfg.customPresets) ? rawCfg.customPresets : []
    };
  });

  const [showModalPreview, setShowModalPreview] = useState(false);
  const [showGuideLines, setShowGuideLines] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [presetToDelete, setPresetToDelete] = useState<CustomMainButtonPreset | null>(null);
  const [showRawNumbersInput, setShowRawNumbersInput] = useState(false);

  useEffect(() => {
    if (mainButtonConfig) {
      setConfig(prev => {
        const initialRanges = Array.isArray(mainButtonConfig.trackedRanges) && mainButtonConfig.trackedRanges.length > 0
          ? mainButtonConfig.trackedRanges
          : (mainButtonConfig.trackedVehicleNumbers ? parseStringToRanges(mainButtonConfig.trackedVehicleNumbers) : (prev.trackedRanges || []));

        return {
          ...DEFAULT_MAIN_BUTTON_CONFIG,
          ...mainButtonConfig,
          trackedRanges: initialRanges,
          trackedVehicleNumbers: mainButtonConfig.trackedVehicleNumbers || serializeRangesToString(initialRanges),
          customVehicles: Array.isArray(mainButtonConfig.customVehicles) ? mainButtonConfig.customVehicles : prev.customVehicles,
          customPresets: Array.isArray(mainButtonConfig.customPresets) ? mainButtonConfig.customPresets : prev.customPresets || []
        };
      });
    }
  }, [mainButtonConfig]);

  const saveToFirebaseAndState = (configToSave: CustomMainButtonConfig, logMsg?: string) => {
    try {
      const sanitized = JSON.parse(
        JSON.stringify(configToSave, (key, value) => (value === undefined ? null : value))
      );
      const configRef = ref(rtdb, 'main_button_config');
      dbSet(configRef, sanitized);

      setConfig(configToSave);

      if (onSaveConfig) {
        onSaveConfig(configToSave);
      }
      if (addLog && logMsg) {
        addLog(logMsg);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      console.error('Failed to save main button config to Firebase:', err);
    }
  };

  const handleSave = () => {
    let updatedPresets = Array.isArray(config.customPresets) ? [...config.customPresets] : [];

    // If an active preset is selected for editing, overwrite its data in customPresets
    if (activePresetId) {
      updatedPresets = updatedPresets.map(p => {
        if (p.id === activePresetId) {
          return {
            ...p,
            name: newPresetName.trim() || p.name,
            buttonLine1: config.buttonLine1,
            buttonLine2: config.buttonLine2,
            buttonTooltip: config.buttonTooltip,
            buttonBgFrom: config.buttonBgFrom,
            buttonBgTo: config.buttonBgTo,
            buttonBorderColor: config.buttonBorderColor,
            buttonTextColor: config.buttonTextColor,
            buttonGlowColor: config.buttonGlowColor,
            buttonBannerUrl: config.buttonBannerUrl,
            buttonSvgPath: config.buttonSvgPath,
            buttonSvgScale: config.buttonSvgScale ?? 1.0,
            buttonSvgScaleX: config.buttonSvgScaleX ?? 1.0,
            buttonSvgSize: config.buttonSvgSize ?? 16,
            buttonSvgOffsetX: config.buttonSvgOffsetX ?? 0,
            buttonSvgOffsetY: config.buttonSvgOffsetY ?? 0,
            buttonWidth: config.buttonWidth,
            buttonHeight: config.buttonHeight,
            buttonBorderRadius: config.buttonBorderRadius,
            buttonHideText: config.buttonHideText,
            modalTitle: config.modalTitle,
            modalSubtitle: config.modalSubtitle,
            modalIcon: config.modalIcon,
            modalDescription: config.modalDescription,
            headerBannerUrl: config.headerBannerUrl,
            layoutFormat: config.layoutFormat,
            scheduleEnabled: config.scheduleEnabled,
            scheduleStartDate: config.scheduleStartDate,
            scheduleEndDate: config.scheduleEndDate,
            scheduleDaysOfWeek: config.scheduleDaysOfWeek,
            trackedRangesEnabled: config.trackedRangesEnabled,
            trackedVehicleNumbers: config.trackedVehicleNumbers,
            trackedRanges: config.trackedRanges,
            customVehiclesEnabled: config.customVehiclesEnabled,
            customVehicles: config.customVehicles
          };
        }
        return p;
      });
    }

    const configToSave: CustomMainButtonConfig = {
      ...config,
      customPresets: updatedPresets
    };

    saveToFirebaseAndState(configToSave, activePresetId ? `Zapisano i nadpisano preset "${newPresetName || 'wybrany'}" w Firebase` : `Zapisano konfig przycisku głównego w Firebase`);
  };

  const handleReset = () => {
    setResetModalOpen(true);
  };

  const executeActualReset = () => {
    saveToFirebaseAndState(DEFAULT_MAIN_BUTTON_CONFIG, 'Przywrócono domyślny konfig przycisku głównego');
    setResetModalOpen(false);
  };

  // Light Mode styling helpers
  const cardBg = isLight ? 'bg-white border-slate-200 text-slate-900 shadow-sm' : 'bg-[#1b222d] border-slate-800 text-slate-100 shadow-xl';
  const subBoxBg = isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-900/60 border-slate-800 text-slate-200';
  const innerPreviewBg = isLight ? 'bg-slate-100 border-slate-200 text-slate-800' : 'bg-slate-950/70 border-slate-800 text-slate-100';
  const inputBg = isLight ? 'bg-white border-slate-300 text-slate-900 focus:border-amber-500' : 'bg-slate-900/80 border-slate-700 text-slate-100 focus:bg-slate-900 focus:border-amber-500';
  const labelClass = `text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-slate-600' : 'text-slate-400'}`;
  const textSubtle = isLight ? 'text-slate-600' : 'text-slate-400';

  const addVehicle = () => {
    const newVeh: CustomMainVehicle = {
      id: 'v_' + Date.now(),
      sideNumber: '1001',
      line: '1',
      brigade: '1',
      type: 'tram',
      model: 'Pojazd specjalny',
      status: 'W trasie',
      useFirebasePhoto: true,
      active: true
    };
    setConfig(prev => ({
      ...prev,
      customVehicles: [...prev.customVehicles, newVeh]
    }));
  };

  const updateVehicle = (index: number, updated: Partial<CustomMainVehicle>) => {
    setConfig(prev => {
      const nextList = [...prev.customVehicles];
      nextList[index] = { ...nextList[index], ...updated };
      return { ...prev, customVehicles: nextList };
    });
  };

  const removeVehicle = (index: number) => {
    setConfig(prev => ({
      ...prev,
      customVehicles: prev.customVehicles.filter((_, i) => i !== index)
    }));
  };

  const addRange = (initialData?: Partial<TrackedRangeItem>) => {
    const currentRanges = Array.isArray(config.trackedRanges) && config.trackedRanges.length > 0
      ? config.trackedRanges
      : parseStringToRanges(config.trackedVehicleNumbers || '');

    const newRange: TrackedRangeItem = {
      id: 'rng_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      prefix: initialData?.prefix !== undefined ? initialData.prefix : '3_',
      carrier: initialData?.carrier ?? 'DPP Praha',
      type: initialData?.type ?? 'range',
      from: initialData?.from ?? '1001',
      to: initialData?.to ?? '1050',
      numbers: initialData?.numbers ?? (initialData?.from && initialData?.to ? `${initialData.from}-${initialData.to}` : '1001-1050'),
      label: initialData?.label ?? '',
      enabled: initialData?.enabled ?? true
    };

    const nextRanges = [...currentRanges, newRange];
    const newNumbersStr = serializeRangesToString(nextRanges);

    setConfig(prev => ({
      ...prev,
      trackedRanges: nextRanges,
      trackedVehicleNumbers: newNumbersStr
    }));
  };

  const updateRange = (index: number, updated: Partial<TrackedRangeItem>) => {
    const currentRanges = Array.isArray(config.trackedRanges) && config.trackedRanges.length > 0
      ? [...config.trackedRanges]
      : parseStringToRanges(config.trackedVehicleNumbers || '');

    if (!currentRanges[index]) return;
    currentRanges[index] = { ...currentRanges[index], ...updated };

    if (currentRanges[index].type === 'range') {
      currentRanges[index].numbers = `${currentRanges[index].from || ''}-${currentRanges[index].to || ''}`;
    }

    const newNumbersStr = serializeRangesToString(currentRanges);

    setConfig(prev => ({
      ...prev,
      trackedRanges: currentRanges,
      trackedVehicleNumbers: newNumbersStr
    }));
  };

  const removeRange = (index: number) => {
    const currentRanges = Array.isArray(config.trackedRanges) && config.trackedRanges.length > 0
      ? [...config.trackedRanges]
      : parseStringToRanges(config.trackedVehicleNumbers || '');

    const nextRanges = currentRanges.filter((_, i) => i !== index);
    const newNumbersStr = serializeRangesToString(nextRanges);

    setConfig(prev => ({
      ...prev,
      trackedRanges: nextRanges,
      trackedVehicleNumbers: newNumbersStr
    }));
  };

  const duplicateRange = (index: number) => {
    const currentRanges = Array.isArray(config.trackedRanges) && config.trackedRanges.length > 0
      ? [...config.trackedRanges]
      : parseStringToRanges(config.trackedVehicleNumbers || '');

    const target = currentRanges[index];
    if (!target) return;

    const cloned: TrackedRangeItem = {
      ...target,
      id: 'rng_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      label: target.label ? `${target.label} (Kopia)` : ''
    };

    const nextRanges = [...currentRanges.slice(0, index + 1), cloned, ...currentRanges.slice(index + 1)];
    const newNumbersStr = serializeRangesToString(nextRanges);

    setConfig(prev => ({
      ...prev,
      trackedRanges: nextRanges,
      trackedVehicleNumbers: newNumbersStr
    }));
  };

  const saveCurrentAsPreset = () => {
    if (!newPresetName.trim()) {
      alert('Podaj nazwę dla nowego presetu.');
      return;
    }
    const newId = 'preset_custom_' + Date.now();
    const presetObj: CustomMainButtonPreset = {
      id: newId,
      name: newPresetName.trim(),
      buttonLine1: config.buttonLine1,
      buttonLine2: config.buttonLine2,
      buttonTooltip: config.buttonTooltip,
      buttonBgFrom: config.buttonBgFrom,
      buttonBgTo: config.buttonBgTo,
      buttonBorderColor: config.buttonBorderColor,
      buttonTextColor: config.buttonTextColor,
      buttonGlowColor: config.buttonGlowColor,
      buttonBannerUrl: config.buttonBannerUrl,
      buttonSvgPath: config.buttonSvgPath,
      buttonSvgScale: config.buttonSvgScale ?? 1.0,
      buttonSvgScaleX: config.buttonSvgScaleX ?? 1.0,
      buttonSvgSize: config.buttonSvgSize ?? 16,
      buttonSvgOffsetX: config.buttonSvgOffsetX ?? 0,
      buttonSvgOffsetY: config.buttonSvgOffsetY ?? 0,
      buttonWidth: config.buttonWidth,
      buttonHeight: config.buttonHeight,
      buttonBorderRadius: config.buttonBorderRadius,
      buttonHideText: config.buttonHideText,
      modalTitle: config.modalTitle,
      modalSubtitle: config.modalSubtitle,
      modalIcon: config.modalIcon,
      modalDescription: config.modalDescription,
      headerBannerUrl: config.headerBannerUrl,
      layoutFormat: config.layoutFormat,
      scheduleEnabled: config.scheduleEnabled,
      scheduleStartDate: config.scheduleStartDate,
      scheduleEndDate: config.scheduleEndDate,
      scheduleDaysOfWeek: config.scheduleDaysOfWeek,
      trackedRangesEnabled: config.trackedRangesEnabled,
      trackedVehicleNumbers: config.trackedVehicleNumbers,
      trackedRanges: config.trackedRanges,
      customVehiclesEnabled: config.customVehiclesEnabled,
      customVehicles: config.customVehicles
    };

    const configToSave: CustomMainButtonConfig = {
      ...config,
      customPresets: [...(config.customPresets || []), presetObj]
    };

    setActivePresetId(newId);
    saveToFirebaseAndState(configToSave, `Stworzono i zapisano nowy preset "${newPresetName.trim()}" w Firebase`);
  };

  const overwriteCurrentPreset = (presetIdToOverwrite?: string) => {
    const targetId = presetIdToOverwrite || activePresetId;
    if (!targetId) {
      alert('Nie wybrano żadnego presetu do nadpisania. Wybierz preset z listy.');
      return;
    }

    const nextPresets = (config.customPresets || []).map(p => {
      if (p.id === targetId) {
        return {
          ...p,
          name: newPresetName.trim() || p.name,
          buttonLine1: config.buttonLine1,
          buttonLine2: config.buttonLine2,
          buttonTooltip: config.buttonTooltip,
          buttonBgFrom: config.buttonBgFrom,
          buttonBgTo: config.buttonBgTo,
          buttonBorderColor: config.buttonBorderColor,
          buttonTextColor: config.buttonTextColor,
          buttonGlowColor: config.buttonGlowColor,
          buttonBannerUrl: config.buttonBannerUrl,
          buttonSvgPath: config.buttonSvgPath,
          buttonSvgScale: config.buttonSvgScale,
          buttonSvgScaleX: config.buttonSvgScaleX,
          buttonSvgSize: config.buttonSvgSize,
          buttonSvgOffsetX: config.buttonSvgOffsetX,
          buttonSvgOffsetY: config.buttonSvgOffsetY,
          buttonWidth: config.buttonWidth,
          buttonHeight: config.buttonHeight,
          buttonBorderRadius: config.buttonBorderRadius,
          buttonHideText: config.buttonHideText,
          modalTitle: config.modalTitle,
          modalSubtitle: config.modalSubtitle,
          modalIcon: config.modalIcon,
          modalDescription: config.modalDescription,
          headerBannerUrl: config.headerBannerUrl,
          layoutFormat: config.layoutFormat,
          scheduleEnabled: config.scheduleEnabled,
          scheduleStartDate: config.scheduleStartDate,
          scheduleEndDate: config.scheduleEndDate,
          scheduleDaysOfWeek: config.scheduleDaysOfWeek,
          trackedRangesEnabled: config.trackedRangesEnabled,
          trackedVehicleNumbers: config.trackedVehicleNumbers,
          trackedRanges: config.trackedRanges,
          customVehiclesEnabled: config.customVehiclesEnabled,
          customVehicles: config.customVehicles
        };
      }
      return p;
    });

    const configToSave: CustomMainButtonConfig = {
      ...config,
      customPresets: nextPresets
    };

    saveToFirebaseAndState(configToSave, `Nadpisano i zapisano preset "${newPresetName.trim() || 'wybrany'}" w Firebase`);
  };

  const applyPreset = (p: CustomMainButtonPreset) => {
    setActivePresetId(p.id);
    setNewPresetName(p.name);

    const initialRanges = Array.isArray(p.trackedRanges) && p.trackedRanges.length > 0
      ? p.trackedRanges
      : (p.trackedVehicleNumbers ? parseStringToRanges(p.trackedVehicleNumbers) : []);

    const configToSave: CustomMainButtonConfig = {
      ...config,
      buttonLine1: p.buttonLine1,
      buttonLine2: p.buttonLine2,
      buttonTooltip: p.buttonTooltip,
      buttonBgFrom: p.buttonBgFrom,
      buttonBgTo: p.buttonBgTo,
      buttonBorderColor: p.buttonBorderColor,
      buttonTextColor: p.buttonTextColor,
      buttonGlowColor: p.buttonGlowColor,
      buttonBannerUrl: p.buttonBannerUrl || '',
      buttonSvgPath: p.buttonSvgPath || '',
      buttonSvgScale: p.buttonSvgScale ?? 1.0,
      buttonSvgScaleX: p.buttonSvgScaleX ?? 1.0,
      buttonSvgSize: p.buttonSvgSize ?? 16,
      buttonSvgOffsetX: p.buttonSvgOffsetX ?? 0,
      buttonSvgOffsetY: p.buttonSvgOffsetY ?? 0,
      buttonWidth: p.buttonWidth || '',
      buttonHeight: p.buttonHeight || '',
      buttonBorderRadius: p.buttonBorderRadius || '',
      buttonHideText: p.buttonHideText || false,
      modalTitle: p.modalTitle,
      modalSubtitle: p.modalSubtitle,
      modalIcon: p.modalIcon,
      modalDescription: p.modalDescription || '',
      headerBannerUrl: p.headerBannerUrl || '',
      layoutFormat: p.layoutFormat,
      scheduleEnabled: p.scheduleEnabled || false,
      scheduleStartDate: p.scheduleStartDate || '',
      scheduleEndDate: p.scheduleEndDate || '',
      scheduleDaysOfWeek: p.scheduleDaysOfWeek || [1, 2, 3, 4, 5, 6, 0],
      trackedRangesEnabled: p.trackedRangesEnabled ?? true,
      trackedVehicleNumbers: p.trackedVehicleNumbers ?? '',
      trackedRanges: initialRanges,
      customVehiclesEnabled: p.customVehiclesEnabled ?? false,
      customVehicles: Array.isArray(p.customVehicles) ? [...p.customVehicles] : []
    };

    saveToFirebaseAndState(configToSave, `Aktywowano i zapisano preset/guzik "${p.name}" w Firebase`);
  };

  const deleteCustomPreset = (presetId: string) => {
    const nextPresets = (config.customPresets || []).filter(p => p.id !== presetId);
    const configToSave: CustomMainButtonConfig = {
      ...config,
      customPresets: nextPresets
    };

    if (activePresetId === presetId) {
      setActivePresetId(null);
      setNewPresetName('');
    }

    saveToFirebaseAndState(configToSave, `Usunięto preset w Firebase`);
  };

  // Helper to resolve photo URL for preview
  const getVehiclePhotoUrl = (v: CustomMainVehicle) => {
    if (v.useFirebasePhoto !== false && firebasePhotos && firebasePhotos[v.sideNumber]) {
      const fbVal = firebasePhotos[v.sideNumber];
      return typeof fbVal === 'object' ? fbVal.url : fbVal;
    }
    return v.image || '';
  };

  return (
    <div className="flex flex-col gap-6 max-w-5xl animate-fade-in pb-12">
      {/* Header Banner */}
      <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-4 text-left shadow-lg`}>
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 shrink-0">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="flex flex-col w-full">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                Przycisk Ekranu Głównym & Linie Turystyczne / Specjalne
              </h2>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                Transport Międzynarodowy
              </span>
            </div>
            <p className={`text-xs mt-1 max-w-2xl leading-relaxed ${textSubtle}`}>
              Dostosuj guziki, tło, banner SVG/grafikę, listę wozów po brygadzie i linii lub automatyczny skan zakresem. Wszystkie zmiany zapisują się w Firebase.
            </p>

            {/* Save, Create Preset & Reset buttons integrated directly under the description */}
            <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/60">
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md shadow-amber-500/20 transition-all cursor-pointer flex items-center gap-2"
              >
                {saveSuccess ? <CheckCircle2 className="h-4 w-4 text-slate-950" /> : <Save className="h-4 w-4" />}
                <span>{saveSuccess ? 'ZAPISANO W FIREBASE!' : 'ZAPISZ W FIREBASE'}</span>
              </button>

              <button
                type="button"
                onClick={saveCurrentAsPreset}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-2"
                title="Stwórz nowy preset z obecnych ustawień i zapisz w Firebase"
              >
                <BookmarkPlus className="h-4 w-4" />
                <span>STWÓRZ NOWY PRESET</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700' : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
                title="Przywróć wartości fabryczne"
              >
                <RotateCcw className="h-4 w-4 text-slate-400" />
                <span>Resetuj do domyślnych</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Presets Manager Section */}
      <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
        <div className="flex items-center justify-between border-b pb-2 border-slate-200 dark:border-slate-700/40">
          <span className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2">
            <Layers className="h-4 w-4" />
            Twoje Zapisane Presety (Firebase)
          </span>
          <span className={`text-[11px] ${textSubtle}`}>Twórz, edytuj i nadpisuj własne zestawy guzika oraz harmonogramy</span>
        </div>

        {/* Active Preset Editing Banner */}
        {activePresetId && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-500">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider">EDYTUJESZ PRESET</span>
              <span>Preset: <strong>"{newPresetName || 'Wybrany preset'}"</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  overwriteCurrentPreset();
                  alert(`NADPISANO PRESET "${newPresetName}"! Kliknij przycisk "ZAPISZ W FIREBASE" na dole, aby zapisać stałe w bazie danych.`);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow flex items-center gap-1"
              >
                <Save className="h-3.5 w-3.5 text-slate-950" />
                <span>Nadpisz Ten Preset</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePresetId(null);
                  setNewPresetName('');
                }}
                className={`px-2.5 py-1.5 rounded-lg border font-bold text-xs transition-all cursor-pointer ${
                  isLight ? 'bg-slate-200 border-slate-300 text-slate-700 hover:bg-slate-300' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Odznacz Preset
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Wpisz nazwę nowego presetu (np. Sezon Letni, Soboty Noc)..."
              className={`p-2.5 rounded-xl border text-xs font-bold ${inputBg} flex-1`}
            />
            {activePresetId ? (
              <button
                onClick={() => overwriteCurrentPreset()}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow"
                title="Nadpisz obecnie zaznaczony preset nowymi ustawieniami"
              >
                <Save className="h-4 w-4" />
                <span>Nadpisz Preset</span>
              </button>
            ) : (
              <button
                onClick={saveCurrentAsPreset}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow"
                title="Utwórz nowy preset na podstawie obecnych ustawień"
              >
                <BookmarkPlus className="h-4 w-4" />
                <span>Stwórz Nowy Preset</span>
              </button>
            )}
          </div>
        </div>

        {/* Custom Presets List */}
        {(!config.customPresets || config.customPresets.length === 0) ? (
          <div className={`p-4 text-center text-xs border border-dashed rounded-xl ${isLight ? 'border-slate-300 text-slate-500' : 'border-slate-800 text-slate-500'}`}>
            Brak zdefiniowanych własnych presetów. Skonfiguruj ustawienia poniżej i kliknij "Stwórz Nowy Preset".
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-1">
            {config.customPresets.map((cp) => {
              const activeNow = isScheduleActive(cp);
              const isSelectedForEditing = activePresetId === cp.id;
              const scheduleInfo = formatScheduleDays(cp.scheduleDaysOfWeek, cp.scheduleStartDate, cp.scheduleEndDate);

              return (
                <div
                  key={cp.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all ${subBoxBg} ${
                    isSelectedForEditing
                      ? 'ring-2 ring-amber-500 border-amber-500 bg-amber-500/15'
                      : activeNow ? 'border-emerald-500/40' : 'border-slate-700/40'
                  }`}
                >
                  <button
                    onClick={() => applyPreset(cp)}
                    className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer group"
                  >
                    <span className="text-lg shrink-0">{cp.modalIcon || '🎨'}</span>
                    <div className="flex flex-col truncate">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-amber-500 group-hover:underline truncate">
                          {cp.name}
                        </span>
                        {isSelectedForEditing && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-black shrink-0">
                            EDYCJA
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono truncate">
                        {cp.scheduleEnabled ? (
                          activeNow ? (
                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse shrink-0" />
                              <span>Aktywny: {scheduleInfo}</span>
                            </span>
                          ) : (
                            <span className="text-amber-400/90 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block shrink-0" />
                              <span>Poza czasem ({scheduleInfo})</span>
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">Bez harmonogramu</span>
                        )}
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => setPresetToDelete(cp)}
                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-all shrink-0 cursor-pointer"
                    title="Usuń preset"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Preview Card */}
      <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-4 relative overflow-hidden`}>
        <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-700/40">
          <span className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2">
            <Eye className="h-4 w-4" />
            Podgląd Na Żywo (Ekran Główny & Modal)
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGuideLines(!showGuideLines)}
              className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                showGuideLines
                  ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.4)]'
                  : 'bg-slate-700/30 border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Włącza czerwoną pionową linię pomocniczą przez środek guzika"
            >
              <Crosshair className={`h-3.5 w-3.5 ${showGuideLines ? 'text-rose-400' : ''}`} />
              <span>{showGuideLines ? 'Linie Pomocnicze (WŁĄCZONE)' : 'Linie Pomocnicze (Czerwona Linia)'}</span>
            </button>
            <button
              onClick={() => setShowModalPreview(!showModalPreview)}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 hover:bg-indigo-500/20 text-indigo-500 font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>{showModalPreview ? 'Ukryj podgląd okna' : 'Pokaż podgląd okna (Modal)'}</span>
            </button>
          </div>
        </div>

        <div className={`flex flex-col sm:flex-row items-center justify-around p-6 rounded-xl border gap-6 ${innerPreviewBg}`}>
          <div className="flex flex-col items-center gap-2">
            <span className={`text-[10px] uppercase font-extrabold tracking-wider ${textSubtle}`}>Wygląd guzika na mapie</span>
            
            {/* Rendered Button with optional Guide Lines */}
            <div className={`p-6 rounded-xl border flex flex-col items-center justify-center relative overflow-hidden transition-all ${isLight ? 'bg-white border-slate-200' : 'bg-[#111827] border-slate-800'}`}>

              <button
                className="min-h-[36px] min-w-[36px] px-2 py-1 rounded-lg border flex flex-col items-center justify-center transition-all duration-300 select-none leading-none cursor-pointer relative overflow-hidden"
                style={{
                  width: config.buttonWidth || undefined,
                  height: config.buttonHeight || undefined,
                  borderRadius: config.buttonBorderRadius || undefined,
                  background: config.buttonBannerUrl
                    ? `url("${config.buttonBannerUrl}") center/cover no-repeat, linear-gradient(to bottom, ${config.buttonBgFrom}, ${config.buttonBgTo})`
                    : `linear-gradient(to bottom, ${config.buttonBgFrom}, ${config.buttonBgTo})`,
                  borderColor: config.buttonBorderColor,
                  color: config.buttonTextColor,
                  boxShadow: `0 0 12px ${config.buttonGlowColor}`
                }}
                title={config.buttonTooltip}
              >
                {/* Red center guide lines (crosshair) through button */}
                {showGuideLines && (
                  <div className="absolute inset-0 pointer-events-none z-30">
                    <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,1)]" />
                    <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,1)]" />
                  </div>
                )}

                {config.buttonSvgPath && (
                  <SvgPathRenderer 
                    svgPathOrCode={config.buttonSvgPath} 
                    className="mb-0.5 fill-current shrink-0 overflow-visible" 
                    style={{
                      width: config.buttonSvgSize ? `${config.buttonSvgSize}px` : '16px',
                      height: config.buttonSvgSize ? `${config.buttonSvgSize}px` : '16px',
                      transform: `translateX(${config.buttonSvgOffsetX ?? 0}px) translateY(${config.buttonSvgOffsetY ?? 0}px) scale(${config.buttonSvgScaleX ?? config.buttonSvgScale ?? 1.0}, ${config.buttonSvgScale ?? 1.0})`,
                      transformOrigin: 'center center'
                    }}
                  />
                )}

                {!config.buttonHideText && (
                  <>
                    <span className="text-[10px] font-black tracking-wider uppercase leading-none z-10">
                      {config.buttonLine1 || 'LT'}
                    </span>
                    <span className="text-[8px] font-extrabold opacity-90 leading-none mt-0.5 uppercase z-10">
                      {config.buttonLine2 || '2026'}
                    </span>
                  </>
                )}
              </button>
            </div>
            <span className={`text-[10px] italic ${textSubtle}`}>Tooltip: "{config.buttonTooltip}"</span>
          </div>

          <div className="flex flex-col gap-1.5 text-left text-xs max-w-xs">
            <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className={textSubtle}>Napis Linia 1:</span>
              <span className="font-bold text-amber-500">{config.buttonLine1}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className={textSubtle}>Napis Linia 2:</span>
              <span className="font-bold text-amber-500">{config.buttonLine2}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className={textSubtle}>Forma prezentacji:</span>
              <span className="font-bold uppercase text-indigo-500">{config.layoutFormat}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span className={textSubtle}>Status na ekranie:</span>
              <span className={`font-bold ${config.enabled ? 'text-emerald-500' : 'text-rose-500'}`}>
                {config.enabled ? 'WŁĄCZONY' : 'UKRYTY'}
              </span>
            </div>
          </div>
        </div>

        {/* Modal Preview Drawer if opened - RESPECTS BUTTON COLORS */}
        {showModalPreview && (
          <div 
            className="mt-2 p-5 rounded-2xl border flex flex-col gap-4 text-left animate-fade-in shadow-2xl transition-all"
            style={{
              background: `linear-gradient(135deg, ${config.buttonBgFrom || '#5c2d13'}fa, ${config.buttonBgTo || '#3a1c0b'}fc)`,
              borderColor: config.buttonBorderColor || '#92400e',
              color: config.buttonTextColor || '#ffffff'
            }}
          >
            {/* Header Banner image if provided */}
            {config.headerBannerUrl && (
              <div className="w-full max-h-32 rounded-xl overflow-hidden border border-white/20">
                <img src={config.headerBannerUrl} alt="Header Banner" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
            )}

            <div className="flex items-center justify-between border-b border-white/20 pb-2">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">{config.modalIcon || '🚃'}</span>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wide" style={{ color: config.buttonTextColor || '#ffffff' }}>
                    {config.modalTitle || 'Pojazdy historyczne'}
                  </h4>
                  <p className="text-[10px] font-medium opacity-90">
                    {config.modalSubtitle || 'Aktywne składy dzisiaj na liniach'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/40 border border-white/20 uppercase" style={{ color: config.buttonTextColor || '#ffffff' }}>
                Podgląd Okna ({config.layoutFormat})
              </span>
            </div>

            {config.modalDescription && (
              <p className="text-xs p-2.5 rounded-xl border bg-black/30 border-white/20 leading-relaxed" style={{ color: config.buttonTextColor || '#ffffff' }}>
                {config.modalDescription}
              </p>
            )}

            {/* Vehicle Preview Layout - RENDERS ACTUAL SELECTED LAYOUT FORMAT */}
            <div className={`max-h-60 overflow-y-auto pr-1 custom-modal-scrollbar ${
              config.layoutFormat === 'grid' || config.layoutFormat === 'cards' 
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' 
                : 'flex flex-col gap-2'
            }`}>
              {config.customVehicles.map((v, idx) => {
                const itemKey = v.id || `veh-prev-${idx}`;
                const photoVal = firebasePhotos && v.sideNumber && v.sideNumber !== '—' && firebasePhotos[v.sideNumber];
                const photoCopyright = (photoVal && typeof photoVal === 'object' && photoVal.copyright) 
                  ? photoVal.copyright 
                  : ((v as any).copyright || 'Albatrosova');
                const photoUrl = getVehiclePhotoUrl(v);
                const hasValidSideNumber = v.sideNumber && v.sideNumber !== '—' && v.sideNumber !== 'n.a' && v.sideNumber !== 'N/A';
                const isOffline = v.status === 'Offline' || v.status === 'Pojazd offline' || v.status === 'Brak aktywnego kursu' || v.status === 'Brak linii' || !v.line || v.line === '-' || v.line === '—' || (v as any).isOffline;
                const displayStatus = isOffline ? 'Pojazd offline' : ((v.status === 'W trasie' || v.status === 'online' || !v.status) ? 'Online' : v.status);
                const isOnline = !isOffline && (displayStatus === 'Online' || displayStatus === 'W trasie');
                const cleanBrig = v.brigade ? String(v.brigade).replace(/^B/i, '') : '';
                const lineBrigLabel = cleanBrig ? `Linia ${v.line}/${cleanBrig}` : `Linia ${v.line}`;

                if (config.layoutFormat === 'list') {
                  return (
                    <div key={itemKey} className="p-2.5 rounded-xl bg-black/35 border border-white/20 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {photoUrl && <img src={photoUrl} className="w-12 h-9 rounded object-cover border border-white/20 shrink-0" referrerPolicy="no-referrer" />}
                        <div className="flex flex-col text-left min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {hasValidSideNumber && <span className="text-xs font-black text-white">#{cleanSideNumber(v.sideNumber)}</span>}
                            {!isOffline && <span className="bg-emerald-500/30 text-emerald-300 font-bold text-[10px] px-1.5 py-0.5 rounded border border-emerald-400/40">{lineBrigLabel}</span>}
                          </div>
                          <span className="text-[10px] text-white/80 mt-0.5 font-bold truncate">{v.model || 'Wóz na żywo'}</span>
                          <span className="text-[9px] text-white/60 italic truncate">© {photoCopyright}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-center p-1 rounded-full bg-black/50 border border-white/15 shrink-0" title={isOnline ? 'Online' : 'Offline'}>
                        <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                      </div>
                    </div>
                  );
                }

                if (config.layoutFormat === 'compact') {
                  return (
                    <div key={itemKey} className="px-3 py-1.5 rounded-lg bg-black/35 border border-white/20 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {hasValidSideNumber && <span className="font-mono text-xs font-bold text-white bg-white/15 px-1.5 py-0.5 rounded border border-white/20">#{cleanSideNumber(v.sideNumber)}</span>}
                        {!isOffline && <span className="bg-emerald-500/30 text-emerald-300 font-bold text-[10px] px-1.5 rounded border border-emerald-400/40">{lineBrigLabel}</span>}
                        <span className="text-xs text-white/90 truncate">{v.model || 'Pojazd na żywo'}</span>
                      </div>
                      <div className="flex items-center justify-center p-1 rounded-full bg-black/50 border border-white/15 shrink-0" title={isOnline ? 'Online' : 'Offline'}>
                        <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                      </div>
                    </div>
                  );
                }

                if (config.layoutFormat === 'cards') {
                  return (
                    <div key={itemKey} className="p-3 rounded-xl bg-black/35 border border-white/20 flex flex-col gap-2 text-left">
                      {photoUrl && <img src={photoUrl} className="w-full h-20 rounded-lg object-cover border border-white/20" referrerPolicy="no-referrer" />}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-black text-white truncate">{v.model || 'Pojazd na żywo'}</span>
                          <span className="text-[10px] text-white/60 italic truncate mt-0.5">© {photoCopyright}</span>
                        </div>
                        <div className="flex items-center justify-center p-1 rounded-full bg-black/50 border border-white/15 shrink-0" title={isOnline ? 'Online' : 'Offline'}>
                          <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                        </div>
                      </div>
                    </div>
                  );
                }

                // Default Grid
                return (
                  <div key={itemKey} className="relative rounded-xl overflow-hidden bg-black/35 border border-white/20 h-28 p-2 flex flex-col justify-end">
                    {photoUrl && <img src={photoUrl} className="absolute inset-0 w-full h-full object-cover opacity-60" referrerPolicy="no-referrer" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent"></div>
                    <div className="absolute top-2 left-2 flex items-center gap-1 z-10">
                      {hasValidSideNumber && <span className="bg-black/80 text-white text-[10px] font-black px-1.5 py-0.5 rounded border border-white/20">#{cleanSideNumber(v.sideNumber)}</span>}
                      {!isOffline && <span className="bg-emerald-500/80 text-white text-[10px] font-black px-1.5 py-0.5 rounded border border-emerald-400">{lineBrigLabel}</span>}
                    </div>
                    <div className="absolute top-2 right-2 p-1 rounded-full bg-black/60 border border-white/15 z-10" title={isOnline ? 'Online' : 'Offline'}>
                      <span className={`w-2.5 h-2.5 rounded-full block ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
                    </div>
                    <div className="z-10 text-left">
                      <span className="text-xs font-black text-white block truncate">{v.model || 'Wóz na żywo'}</span>
                      <span className="text-[10px] text-white/70 italic block truncate mt-0.5">© {photoCopyright}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Grid of Settings Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Section 1: Napisy na guziku */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2 border-b pb-2 border-slate-200 dark:border-slate-700/40">
            1. Napisy i Włącznik Guzika
          </h3>

          <div className={`flex items-center justify-between p-3 rounded-xl border ${subBoxBg}`}>
            <span className="text-xs font-bold">Wyświetlaj guzik na mapie</span>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig(prev => ({ ...prev, enabled: e.target.checked }))}
              className="h-5 w-5 accent-amber-500 rounded cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Napis Linia 1 (górny):</label>
            <input
              type="text"
              value={config.buttonLine1}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonLine1: e.target.value }))}
              placeholder="np. LT lub Linia 1"
              className={`p-2.5 rounded-xl border text-xs font-bold ${inputBg}`}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Napis Linia 2 (dolny):</label>
            <input
              type="text"
              value={config.buttonLine2}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonLine2: e.target.value }))}
              placeholder="np. 2026 lub Linia 2"
              className={`p-2.5 rounded-xl border text-xs font-bold ${inputBg}`}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Podpowiedź po najechaniu (Tooltip):</label>
            <input
              type="text"
              value={config.buttonTooltip}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonTooltip: e.target.value }))}
              placeholder="np. Podziwiaj miasto z okien zabytków"
              className={`p-2.5 rounded-xl border text-xs ${inputBg}`}
            />
          </div>
        </div>

        {/* Section: Custom Grafika, Baner & SVG na Przycisk Mapy */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2 border-b pb-2 border-slate-200 dark:border-slate-700/40">
            <Shapes className="h-4 w-4" />
            Custom Grafika, Baner & Kod SVG na Guzik Mapy
          </h3>

          {/* SVG & Button Scaling Sliders & Positioning */}
          <div className={`p-4 rounded-xl border flex flex-col gap-4 ${subBoxBg}`}>
            <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                Skalowanie i Wymiary Ikony oraz Guzika (Góra/Dół & W Boki)
              </span>

              <button
                type="button"
                onClick={() => setShowGuideLines(!showGuideLines)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  showGuideLines
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.3)]'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                <Crosshair className={`h-3.5 w-3.5 ${showGuideLines ? 'text-rose-400' : ''}`} />
                <span>{showGuideLines ? 'Linie Pomocnicze (WŁĄCZONE)' : 'Pokaż Linie Pomocnicze (Krzyżyk)'}</span>
              </button>
            </div>

            {/* Sliders Grid for SVG Icon */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Suwak Skalowania w Boki (Scale X) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Skalowanie w Boki (Scale X):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {(config.buttonSvgScaleX ?? config.buttonSvgScale ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="3.0"
                  step="0.05"
                  value={config.buttonSvgScaleX ?? config.buttonSvgScale ?? 1.0}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgScaleX: parseFloat(e.target.value) }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                  <span>0.20x</span>
                  <span>1.00x</span>
                  <span>3.00x</span>
                </div>
              </div>

              {/* Suwak Skalowania w Pionie / Całość (Scale Y) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Skalowanie w Pionie (Scale Y):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {(config.buttonSvgScale ?? 1.0).toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="3.0"
                  step="0.05"
                  value={config.buttonSvgScale ?? 1.0}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgScale: parseFloat(e.target.value) }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                  <span>0.20x</span>
                  <span>1.00x</span>
                  <span>3.00x</span>
                </div>
              </div>

              {/* Przesunięcie X (Lewo / Prawo - W Boki) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Przesunięcie X (W Boki):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {config.buttonSvgOffsetX ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min="-40"
                  max="40"
                  step="1"
                  value={config.buttonSvgOffsetX ?? 0}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgOffsetX: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                  <span>-40px (Lewo)</span>
                  <span>0px</span>
                  <span>+40px (Prawo)</span>
                </div>
              </div>

              {/* Przesunięcie Y (Góra / Dół) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Przesunięcie Y (Góra/Dół):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {config.buttonSvgOffsetY ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min="-40"
                  max="40"
                  step="1"
                  value={config.buttonSvgOffsetY ?? 0}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgOffsetY: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                  <span>-40px (Góra)</span>
                  <span>0px</span>
                  <span>+40px (Dół)</span>
                </div>
              </div>
            </div>

            {/* Suwak Rozmiaru Ikony (Size) */}
            <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
              <div className="flex items-center justify-between text-xs">
                <label className={labelClass}>Bazowy Rozmiar Ikony (Icon Size):</label>
                <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                  {config.buttonSvgSize ?? 20}px
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="80"
                step="1"
                value={config.buttonSvgSize ?? 20}
                onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgSize: parseInt(e.target.value, 10) }))}
                className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
              />
            </div>
          </div>

          {/* Button Width & Height Controls (Skalowanie guzika w boki i góra/dół) */}
          <div className={`p-4 rounded-xl border flex flex-col gap-3 ${subBoxBg}`}>
            <span className="text-xs font-bold flex items-center gap-1.5">
              <MoveHorizontal className="w-4 h-4 text-amber-500" />
              Skalowanie Całego Guzika w Boki (Szerokość Width) oraz Wysokość (Height)
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Suwak Szerokości Guzika (W Boki) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Skalowanie Guzika w Boki (Szerokość):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {config.buttonWidth || 'Auto (Domyślny)'}
                  </span>
                </div>
                <input
                  type="range"
                  min="28"
                  max="200"
                  step="2"
                  value={parseInt(config.buttonWidth || '32', 10) || 32}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonWidth: `${e.target.value}px` }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={config.buttonWidth || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, buttonWidth: e.target.value }))}
                    placeholder="Wpisz np. 32px, auto..."
                    className={`p-1.5 rounded-lg border text-xs font-mono flex-1 ${inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, buttonWidth: '' }))}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold"
                  >
                    Reset Auto
                  </button>
                </div>
              </div>

              {/* Suwak Wysokości Guzika (Góra / Dół) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className={labelClass}>Wysokość Guzika (Height):</label>
                  <span className="font-mono text-[11px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md">
                    {config.buttonHeight || 'Auto (Domyślna)'}
                  </span>
                </div>
                <input
                  type="range"
                  min="28"
                  max="120"
                  step="2"
                  value={parseInt(config.buttonHeight || '44', 10) || 32}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonHeight: `${e.target.value}px` }))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                />
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={config.buttonHeight || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, buttonHeight: e.target.value }))}
                    placeholder="Wpisz np. 48px, auto..."
                    className={`p-1.5 rounded-lg border text-xs font-mono flex-1 ${inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, buttonHeight: '' }))}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold"
                  >
                    Reset Auto
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
              <label className={labelClass}>Zaokrąglenie Rogów (Border Radius):</label>
              <input
                type="text"
                value={config.buttonBorderRadius || ''}
                onChange={(e) => setConfig(prev => ({ ...prev, buttonBorderRadius: e.target.value }))}
                placeholder="np. 12px, 9999px dla pigułki"
                className={`p-2 rounded-xl border text-xs font-mono ${inputBg}`}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Link / URL Grafiki lub Baneru na Guzik:</label>
            <input
              type="text"
              value={config.buttonBannerUrl || ''}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonBannerUrl: e.target.value }))}
              placeholder="https://... (Obrazek/SVG tła guzika na mapie)"
              className={`p-2.5 rounded-xl border text-xs font-mono ${inputBg}`}
            />
            <span className={`text-[10px] ${textSubtle}`}>Obraz wyświetli się w tle guzika na mapie na całą jego szerokość.</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Wklej Kod SVG lub Ścieżkę Path (&lt;path d="..." /&gt; lub d="..."):</label>
            <textarea
              rows={2}
              value={config.buttonSvgPath || ''}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonSvgPath: e.target.value }))}
              placeholder='np. <path d="M12 2L2 22h20L12 2z" /> lub d="M12 2..." lub cały <svg>...'
              className={`p-2.5 rounded-xl border text-xs font-mono ${inputBg}`}
            />
            <span className={`text-[10px] ${textSubtle}`}>System automatycznie wykryje tagi &lt;path&gt; lub &lt;svg&gt; i wyrenderuje ikonę vectorową na guziku.</span>
          </div>

          <label className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer ${subBoxBg}`}>
            <input
              type="checkbox"
              checked={config.buttonHideText === true}
              onChange={(e) => setConfig(prev => ({ ...prev, buttonHideText: e.target.checked }))}
              className="h-4 w-4 accent-amber-500 rounded"
            />
            <div className="flex flex-col">
              <span className="text-xs font-bold">Ukryj napis tekstowy (Linia 1 i 2)</span>
              <span className={`text-[10px] ${textSubtle}`}>Zostaw włączone, jeśli chcesz wyświetlać samą grafikę / SVG ikony na guziku</span>
            </div>
          </label>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-amber-500 font-extrabold flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Zapisz kod SVG / grafikę do bazy danych:</span>
            </span>
            <button
              onClick={handleSave}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 shadow"
            >
              {saveSuccess ? <CheckCircle2 className="h-4 w-4 text-slate-950" /> : <Save className="h-4 w-4" />}
              <span>{saveSuccess ? 'Zapisano w Firebase!' : 'Zapisz SVG w Firebase'}</span>
            </button>
          </div>
        </div>

        {/* Section: Harmonogram Aktywności (Daty i Dni Tygodnia) */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <div className="flex items-center justify-between border-b pb-2 border-slate-200 dark:border-slate-700/40">
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Harmonogram Aktywności Guzika / Presetu
            </h3>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold shrink-0">
              <input
                type="checkbox"
                checked={config.scheduleEnabled === true}
                onChange={(e) => setConfig(prev => ({ ...prev, scheduleEnabled: e.target.checked }))}
                className="h-4 w-4 accent-amber-500 rounded"
              />
              <span>Włącz Harmonogram</span>
            </label>
          </div>

          {config.scheduleEnabled ? (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className={labelClass}>Data Początkowa (Od):</label>
                  <input
                    type="text"
                    value={config.scheduleStartDate || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, scheduleStartDate: e.target.value }))}
                    placeholder="MM-DD lub YYYY-MM-DD (np. 06-01)"
                    className={`p-2.5 rounded-xl border text-xs font-mono font-bold ${inputBg}`}
                  />
                  <span className={`text-[9px] ${textSubtle}`}>np. 06-01 dla 1 czerwca</span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className={labelClass}>Data Końcowa (Do):</label>
                  <input
                    type="text"
                    value={config.scheduleEndDate || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, scheduleEndDate: e.target.value }))}
                    placeholder="MM-DD lub YYYY-MM-DD (np. 06-30)"
                    className={`p-2.5 rounded-xl border text-xs font-mono font-bold ${inputBg}`}
                  />
                  <span className={`text-[9px] ${textSubtle}`}>np. 06-30 dla 30 czerwca</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelClass}>Dni tygodnia kiedy guzik ma być aktywny:</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 1, label: 'Pn' },
                    { id: 2, label: 'Wt' },
                    { id: 3, label: 'Śr' },
                    { id: 4, label: 'Czw' },
                    { id: 5, label: 'Pt' },
                    { id: 6, label: 'Sob' },
                    { id: 0, label: 'Nd' }
                  ].map(day => {
                    const selected = Array.isArray(config.scheduleDaysOfWeek) && config.scheduleDaysOfWeek.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => {
                          const current = config.scheduleDaysOfWeek || [1, 2, 3, 4, 5, 6, 0];
                          const next = selected ? current.filter(d => d !== day.id) : [...current, day.id];
                          setConfig(prev => ({ ...prev, scheduleDaysOfWeek: next }));
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-black transition-all cursor-pointer ${
                          selected
                            ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                            : `${subBoxBg} text-slate-400 hover:text-white`
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>

                {/* Shortcuts */}
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, scheduleDaysOfWeek: [6] }))}
                    className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px]"
                  >
                    Tylko Soboty
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, scheduleDaysOfWeek: [0] }))}
                    className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px]"
                  >
                    Tylko Niedziele
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, scheduleDaysOfWeek: [1, 2, 3, 4, 5] }))}
                    className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px]"
                  >
                    W tygodniu (Pn-Pt)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, scheduleDaysOfWeek: [0, 6] }))}
                    className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px]"
                  >
                    Weekendy (Sob-Nd)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig(prev => ({ ...prev, scheduleDaysOfWeek: [1, 2, 3, 4, 5, 6, 0] }))}
                    className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold text-[10px]"
                  >
                    Wszystkie dni
                  </button>
                </div>
              </div>

              {/* Status Badge */}
              <div className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-700/50 flex items-center justify-between text-xs font-bold">
                <span className={textSubtle}>Stan według zegara systemowego:</span>
                {isScheduleActive(config) ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <Check className="h-4 w-4" /> Dzisiaj AKTYWNY
                  </span>
                ) : (
                  <span className="text-rose-400 flex items-center gap-1">
                    ✕ Dzisiaj NIEAKTYWNY (poza zakresem)
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className={`p-3.5 text-center text-xs border border-dashed rounded-xl ${isLight ? 'border-slate-300 text-slate-500' : 'border-slate-800 text-slate-500'}`}>
              Harmonogram jest wyłączony. Przycisk będzie aktywny codziennie bez ograniczeń dat.
            </div>
          )}
        </div>

        {/* Section 2: Kolorystyka i Style */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2 border-b pb-2 border-slate-200 dark:border-slate-700/40">
            2. Kolor Tła i Stylizacja Guzika
          </h3>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Szybkie zestawy palet kolorów:</label>
            <div className="grid grid-cols-2 gap-2">
              {COLOR_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setConfig(prev => ({
                    ...prev,
                    buttonBgFrom: p.bgFrom,
                    buttonBgTo: p.bgTo,
                    buttonBorderColor: p.borderColor,
                    buttonTextColor: p.textColor,
                    buttonGlowColor: p.glowColor
                  }))}
                  className={`p-2 rounded-xl border text-[10px] font-bold flex items-center gap-2 transition-all cursor-pointer text-left ${
                    isLight 
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800' 
                      : 'bg-slate-900/60 hover:bg-slate-800 border-slate-700/60 text-slate-200'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-white/20 shadow-sm"
                    style={{ background: `linear-gradient(to bottom, ${p.bgFrom}, ${p.bgTo})` }}
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-1">
            <div className="flex flex-col gap-1">
              <label className={labelClass}>Kolor góry (Gradient):</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.buttonBgFrom}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBgFrom: e.target.value }))}
                  className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={config.buttonBgFrom}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBgFrom: e.target.value }))}
                  className={`p-1.5 rounded-lg border text-xs font-mono uppercase ${inputBg}`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass}>Kolor dołu (Gradient):</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.buttonBgTo}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBgTo: e.target.value }))}
                  className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={config.buttonBgTo}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBgTo: e.target.value }))}
                  className={`p-1.5 rounded-lg border text-xs font-mono uppercase ${inputBg}`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass}>Obramowanie (Border):</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.buttonBorderColor}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBorderColor: e.target.value }))}
                  className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={config.buttonBorderColor}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonBorderColor: e.target.value }))}
                  className={`p-1.5 rounded-lg border text-xs font-mono uppercase ${inputBg}`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className={labelClass}>Kolor tekstu:</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.buttonTextColor}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonTextColor: e.target.value }))}
                  className="w-8 h-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={config.buttonTextColor}
                  onChange={(e) => setConfig(prev => ({ ...prev, buttonTextColor: e.target.value }))}
                  className={`p-1.5 rounded-lg border text-xs font-mono uppercase ${inputBg}`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Treść wewnątrz modala & Header SVG Banner */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2 border-b pb-2 border-slate-200 dark:border-slate-700/40">
            3. Treść wewnątrz Modala & Banner Graficzny SVG/URL
          </h3>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Nagłówek Baner Graficzny / SVG (Cała szerokość okna):</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={config.headerBannerUrl || ''}
                onChange={(e) => setConfig(prev => ({ ...prev, headerBannerUrl: e.target.value }))}
                placeholder="https://... (URL do SVG lub grafiki baneru)"
                className={`p-2.5 rounded-xl border text-xs font-mono ${inputBg} flex-1`}
              />
              <button
                type="button"
                onClick={() => setConfig(prev => ({ ...prev, headerBannerUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80' }))}
                className="px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 font-bold text-[10px] uppercase shrink-0"
              >
                Przykładowy
              </button>
            </div>
            <span className={`text-[10px] ${textSubtle}`}>Jeśli podasz link, graflka wyświetli się na całą szerokość góry okna modala.</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Tytuł w okienku:</label>
            <input
              type="text"
              value={config.modalTitle}
              onChange={(e) => setConfig(prev => ({ ...prev, modalTitle: e.target.value }))}
              placeholder="np. Pojazdy historyczne"
              className={`p-2.5 rounded-xl border text-xs font-bold ${inputBg}`}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className={labelClass}>Podtytuł w okienku:</label>
            <input
              type="text"
              value={config.modalSubtitle}
              onChange={(e) => setConfig(prev => ({ ...prev, modalSubtitle: e.target.value }))}
              placeholder="np. Aktywne składy dzisiaj na liniach"
              className={`p-2.5 rounded-xl border text-xs ${inputBg}`}
            />
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-1 flex flex-col gap-1.5">
              <label className={labelClass}>Emoji / Ikona:</label>
              <input
                type="text"
                value={config.modalIcon}
                onChange={(e) => setConfig(prev => ({ ...prev, modalIcon: e.target.value }))}
                placeholder="🚃"
                className={`p-2.5 rounded-xl border text-center text-base font-bold ${inputBg}`}
              />
            </div>
            <div className="col-span-3 flex flex-col gap-1.5">
              <label className={labelClass}>Dodatkowy Opis / Informacja:</label>
              <input
                type="text"
                value={config.modalDescription || ''}
                onChange={(e) => setConfig(prev => ({ ...prev, modalDescription: e.target.value }))}
                placeholder="np. Specjalne kursy wakacyjne i pojazdy zabytkowe."
                className={`p-2.5 rounded-xl border text-xs ${inputBg}`}
              />
            </div>
          </div>
        </div>

        {/* Section 4: Forma prezentacji (Layout Format) */}
        <div className={`${cardBg} p-5 rounded-2xl border flex flex-col gap-4 text-left`}>
          <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2 border-b pb-2 border-slate-200 dark:border-slate-700/40">
            4. Forma Wyświetlania Wozów (Układ Listy)
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setConfig(prev => ({ ...prev, layoutFormat: 'grid' }))}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${
                config.layoutFormat === 'grid'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500 font-bold'
                  : `${subBoxBg} hover:border-slate-400`
              }`}
            >
              <LayoutGrid className="h-5 w-5 text-amber-500 shrink-0" />
              <div className="flex flex-col text-left">
                <span className="text-xs font-bold">Siatka Kafelków</span>
                <span className={`text-[9px] ${textSubtle}`}>2-kolumnowa, zdjęcie w tle</span>
              </div>
            </button>

            <button
              onClick={() => setConfig(prev => ({ ...prev, layoutFormat: 'list' }))}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${
                config.layoutFormat === 'list'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500 font-bold'
                  : `${subBoxBg} hover:border-slate-400`
              }`}
            >
              <List className="h-5 w-5 text-indigo-500 shrink-0" />
              <div className="flex flex-col text-left">
                <span className="text-xs font-bold">Lista Rzędowa</span>
                <span className={`text-[9px] ${textSubtle}`}>Zdjęcie miniaturka, rzędy</span>
              </div>
            </button>

            <button
              onClick={() => setConfig(prev => ({ ...prev, layoutFormat: 'compact' }))}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${
                config.layoutFormat === 'compact'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500 font-bold'
                  : `${subBoxBg} hover:border-slate-400`
              }`}
            >
              <AlignJustify className="h-5 w-5 text-emerald-500 shrink-0" />
              <div className="flex flex-col text-left">
                <span className="text-xs font-bold">Kompaktowa Lista</span>
                <span className={`text-[9px] ${textSubtle}`}>Zwięzły układ z kropką stanu</span>
              </div>
            </button>

            <button
              onClick={() => setConfig(prev => ({ ...prev, layoutFormat: 'cards' }))}
              className={`p-3 rounded-xl border flex items-center gap-3 transition-all cursor-pointer ${
                config.layoutFormat === 'cards'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-500 font-bold'
                  : `${subBoxBg} hover:border-slate-400`
              }`}
            >
              <CreditCard className="h-5 w-5 text-purple-500 shrink-0" />
              <div className="flex flex-col text-left">
                <span className="text-xs font-bold">Duże Karty</span>
                <span className={`text-[9px] ${textSubtle}`}>Zdjęcie z przodu, szczegóły</span>
              </div>
            </button>
          </div>
        </div>

      </div>

      {/* Section 5: Automatyczny Skan Wozów Na Żywo (Zakresy Numerów Bocznych & Przedrostki Przewoźników) */}
      <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-5 text-left`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-slate-200 dark:border-slate-700/40">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2">
              <Radio className="h-4 w-4" />
              5. Automatyczne Sczytywanie Wozów Na Żywo (Numery / Zakresy Taborowe & Przedrostki)
            </h3>
            <p className={`text-[11px] mt-1 ${textSubtle}`}>
              Wpisz numery boczne z przedrostkiem przewoźnika (np. <span className="font-mono text-amber-500">PRG_</span> dla DPP Praha, <span className="font-mono text-amber-500">OST_</span> dla DPO Ostrava, <span className="font-mono text-amber-500">RM_</span> dla ATAC Roma) lub dodaj nowe zakresy za pomocą przycisku <span className="font-bold text-amber-500">+ Dodaj Zakres</span>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => addRange()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Dodaj Zakres</span>
            </button>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold shrink-0 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <input
                type="checkbox"
                checked={config.trackedRangesEnabled !== false}
                onChange={(e) => setConfig(prev => ({ ...prev, trackedRangesEnabled: e.target.checked }))}
                className="h-4 w-4 accent-amber-500 rounded"
              />
              <span>Włącz Skan</span>
            </label>
          </div>
        </div>

        {/* Quick Range Presets (Szybkie szablony z plusem) */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${textSubtle}`}>
              <Sparkles className="h-3 w-3 text-amber-500" />
              Szybkie szablony zakresów (kliknij +, aby dodać do listy):
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'DPP Praha Tramvaje', carrier: 'DPP Praha', prefix: 'PRG_', type: 'range' as const, from: '8001', to: '8999', desc: 'Tramwaje DPP' },
              { label: 'DPP Praha Autobusy', carrier: 'DPP Praha', prefix: 'PRG_', type: 'range' as const, from: '3001', to: '3999', desc: 'Autobusy DPP' },
              { label: 'DPO Ostrava Tramwaje', carrier: 'DPO Ostrava', prefix: 'OST_', type: 'range' as const, from: '1001', to: '1999', desc: 'Tramwaje DPO' },
              { label: 'ATAC Roma', carrier: 'ATAC Roma', prefix: 'RM_', type: 'range' as const, from: '2001', to: '2999', desc: 'Pojazdy ATAC' },
              { label: 'ATM Milano', carrier: 'ATM Milano', prefix: 'MIL_', type: 'range' as const, from: '4001', to: '4999', desc: 'Pojazdy ATM' },
              { label: 'Wiener Linien', carrier: 'Wiener Linien', prefix: 'WIEN_', type: 'range' as const, from: '6001', to: '6999', desc: 'Pojazdy Wiener Linien' },
              { label: 'ČD Pociągi', carrier: 'ČD', prefix: 'CD_', type: 'range' as const, from: '001', to: '050', desc: 'Pociągi ČD' },
              { label: 'ÖBB Pociągi', carrier: 'ÖBB', prefix: 'OBB_', type: 'range' as const, from: '001', to: '050', desc: 'Pociągi ÖBB' }
            ].map((tmpl, tIdx) => (
              <button
                key={tIdx}
                type="button"
                onClick={() => addRange({
                  prefix: tmpl.prefix,
                  carrier: tmpl.carrier,
                  type: tmpl.type,
                  from: tmpl.from,
                  to: tmpl.to,
                  numbers: (tmpl as any).numbers || (tmpl.from && tmpl.to ? `${tmpl.from}-${tmpl.to}` : ''),
                  label: tmpl.label,
                  enabled: true
                })}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer hover:scale-105 active:scale-95 ${
                  isLight
                    ? 'bg-amber-50/80 hover:bg-amber-100/80 text-amber-900 border-amber-200'
                    : 'bg-amber-950/40 hover:bg-amber-900/60 text-amber-200 border-amber-800/60'
                }`}
                title={`Dodaj: ${tmpl.desc}`}
              >
                <Plus className="h-3 w-3 text-amber-500 shrink-0" />
                <span className="font-mono text-[10px] text-amber-500 font-black">{tmpl.prefix}</span>
                <span>{tmpl.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Structured Ranges List */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <label className={labelClass}>
              Zdefiniowane zakresy wozów ({Array.isArray(config.trackedRanges) ? config.trackedRanges.length : 0}):
            </label>

            <button
              type="button"
              onClick={() => setShowRawNumbersInput(prev => !prev)}
              className={`text-[10px] font-bold flex items-center gap-1 hover:underline cursor-pointer ${textSubtle}`}
            >
              <Code className="h-3 w-3" />
              <span>{showRawNumbersInput ? 'Ukryj pole tekstowe' : 'Edycja tekstowa (ciąg znaków)'}</span>
              {showRawNumbersInput ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          {/* Raw string textarea / input if toggled */}
          {showRawNumbersInput && (
            <div className={`p-3 rounded-xl border flex flex-col gap-2 ${innerPreviewBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-amber-500">
                  Ciąg tekstowy (trackedVehicleNumbers):
                </span>
                <span className={`text-[9px] ${textSubtle}`}>Wartość zsynchronizowana automatycznie</span>
              </div>
              <input
                type="text"
                value={config.trackedVehicleNumbers || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const newRanges = parseStringToRanges(val);
                  setConfig(prev => ({
                    ...prev,
                    trackedVehicleNumbers: val,
                    trackedRanges: newRanges
                  }));
                }}
                placeholder="np. 3_1011-1045, 38_01-20, 37_2201-2250, 272, 1205"
                className={`p-2.5 rounded-lg border text-xs font-mono font-bold ${inputBg}`}
              />
            </div>
          )}

          {/* Range Cards */}
          {(!config.trackedRanges || config.trackedRanges.length === 0) ? (
            <div className={`p-8 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-3 text-center ${innerPreviewBg}`}>
              <Radio className="h-8 w-8 text-amber-500/70" />
              <div>
                <p className="text-xs font-bold">Brak skonfigurowanych zakresów taborowych</p>
                <p className={`text-[11px] mt-0.5 ${textSubtle}`}>Kliknij poniższy przycisk lub wybierz jeden z gotowych szablonów powyżej.</p>
              </div>
              <button
                type="button"
                onClick={() => addRange()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Dodaj Pierwszy Zakres</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {config.trackedRanges.map((item, idx) => {
                const isItemEnabled = item.enabled !== false;
                const isRangeType = item.type !== 'list';

                // Calculate preview items count
                let countVehicles = 0;
                let previewText = '';
                const pfx = item.prefix || '';

                if (isRangeType && item.from && item.to) {
                  let rawFrom = item.from.trim();
                  let rawTo = item.to.trim();
                  if (pfx && rawFrom.startsWith(pfx)) rawFrom = rawFrom.substring(pfx.length);
                  if (pfx && rawTo.startsWith(pfx)) rawTo = rawTo.substring(pfx.length);

                  const s = parseInt(rawFrom, 10);
                  const e = parseInt(rawTo, 10);
                  if (!isNaN(s) && !isNaN(e) && s <= e) {
                    countVehicles = Math.min(e - s + 1, 500);
                    const padLen = rawFrom.length;
                    const sampleList: string[] = [];
                    for (let n = s; n <= Math.min(s + 3, e); n++) {
                      const padded = String(n).padStart(padLen > 1 && rawFrom.startsWith('0') ? padLen : 0, '0');
                      sampleList.push(`${pfx}${padded}`);
                    }
                    if (e > s + 3) {
                      const lastPadded = String(e).padStart(padLen > 1 && rawTo.startsWith('0') ? padLen : 0, '0');
                      previewText = `${sampleList.join(', ')} ... ${pfx}${lastPadded}`;
                    } else {
                      previewText = sampleList.join(', ');
                    }
                  }
                } else if (item.numbers) {
                  const sub = item.numbers.split(',').map(s => s.trim()).filter(Boolean);
                  countVehicles = sub.length;
                  previewText = sub.map(s => {
                    let cleanS = s;
                    if (cleanS.includes('_')) {
                      cleanS = cleanS.substring(cleanS.lastIndexOf('_') + 1);
                    } else if (pfx && cleanS.startsWith(pfx)) {
                      cleanS = cleanS.substring(pfx.length);
                    }
                    return pfx ? `${pfx}${cleanS}` : cleanS;
                  }).slice(0, 5).join(', ');
                  if (sub.length > 5) previewText += ` ... (+${sub.length - 5})`;
                }

                // Check if current prefix is custom or in presets
                const isCustomPrefix = !CARRIER_PREFIX_OPTIONS.some(o => o.prefix === item.prefix);

                return (
                  <div
                    key={item.id || idx}
                    className={`p-4 rounded-xl border flex flex-col gap-3 relative transition-all ${
                      isItemEnabled ? subBoxBg : `${innerPreviewBg} opacity-60`
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2.5 border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-500 font-mono text-[10px] font-black">
                          #{idx + 1}
                        </span>

                        <input
                          type="text"
                          value={item.label || ''}
                          onChange={(e) => updateRange(idx, { label: e.target.value })}
                          placeholder="np. Pesa Swing 122Na (opcjonalna etykieta)"
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold w-48 sm:w-64 ${inputBg}`}
                        />
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold">
                          <input
                            type="checkbox"
                            checked={isItemEnabled}
                            onChange={(e) => updateRange(idx, { enabled: e.target.checked })}
                            className="h-3.5 w-3.5 accent-amber-500 rounded"
                          />
                          <span>{isItemEnabled ? 'Aktywny' : 'Wyłączony'}</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => duplicateRange(idx)}
                          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-200 transition-all cursor-pointer"
                          title="Duplikuj ten zakres"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeRange(idx)}
                          className="p-1.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 transition-all cursor-pointer"
                          title="Usuń ten zakres"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Card Controls Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      {/* Carrier Prefix Selector */}
                      <div className="sm:col-span-5 flex flex-col gap-1">
                        <label className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${textSubtle}`}>
                          <Building2 className="h-3 w-3 text-amber-500" />
                          Przedrostek / Przewoźnik:
                        </label>

                        <div className="flex gap-1.5">
                          <select
                            value={isCustomPrefix ? 'CUSTOM' : (item.prefix ?? '')}
                            onChange={(e) => {
                              const sel = e.target.value;
                              if (sel === 'CUSTOM') {
                                updateRange(idx, { prefix: item.prefix || '3_' });
                              } else {
                                const found = CARRIER_PREFIX_OPTIONS.find(o => o.prefix === sel);
                                updateRange(idx, {
                                  prefix: sel,
                                  carrier: found?.carrier || ''
                                });
                              }
                            }}
                            className={`p-2 rounded-lg border text-xs font-bold flex-1 ${inputBg}`}
                          >
                            {CARRIER_PREFIX_OPTIONS.map((opt, oIdx) => (
                              <option key={oIdx} value={opt.prefix}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          {/* Custom Prefix text input */}
                          {(isCustomPrefix || item.prefix !== undefined) && (
                            <input
                              type="text"
                              value={item.prefix || ''}
                              onChange={(e) => updateRange(idx, { prefix: e.target.value })}
                              placeholder="3_"
                              className={`p-2 rounded-lg border text-xs font-mono font-bold w-16 text-center ${inputBg}`}
                              title="Wpisz przedrostek (np. 3_, 38_, 37_)"
                            />
                          )}
                        </div>
                      </div>

                      {/* Range Type Selector */}
                      <div className="sm:col-span-3 flex flex-col gap-1">
                        <label className={`text-[10px] font-bold uppercase tracking-wider ${textSubtle}`}>
                          Typ:
                        </label>
                        <select
                          value={item.type || 'range'}
                          onChange={(e) => updateRange(idx, { type: e.target.value as any })}
                          className={`p-2 rounded-lg border text-xs font-bold ${inputBg}`}
                        >
                          <option value="range">Zakres (Od - Do)</option>
                          <option value="list">Lista (Po przecinku)</option>
                        </select>
                      </div>

                      {/* Number inputs */}
                      {isRangeType ? (
                        <div className="sm:col-span-4 flex items-center gap-2">
                          <div className="flex-1 flex flex-col gap-1">
                            <label className={`text-[10px] font-bold uppercase tracking-wider ${textSubtle}`}>
                              Od:
                            </label>
                            <input
                              type="text"
                              value={item.from || ''}
                              onChange={(e) => updateRange(idx, { from: e.target.value })}
                              placeholder="1001"
                              className={`p-2 rounded-lg border text-xs font-mono font-bold text-center ${inputBg}`}
                            />
                          </div>

                          <span className="text-xs font-bold text-slate-400 mt-5">-</span>

                          <div className="flex-1 flex flex-col gap-1">
                            <label className={`text-[10px] font-bold uppercase tracking-wider ${textSubtle}`}>
                              Do:
                            </label>
                            <input
                              type="text"
                              value={item.to || ''}
                              onChange={(e) => updateRange(idx, { to: e.target.value })}
                              placeholder="1050"
                              className={`p-2 rounded-lg border text-xs font-mono font-bold text-center ${inputBg}`}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="sm:col-span-4 flex flex-col gap-1">
                          <label className={`text-[10px] font-bold uppercase tracking-wider ${textSubtle}`}>
                            Numery boczne:
                          </label>
                          <input
                            type="text"
                            value={item.numbers || ''}
                            onChange={(e) => updateRange(idx, { numbers: e.target.value })}
                            placeholder="np. 272, 302, 1006, 1205"
                            className={`p-2 rounded-lg border text-xs font-mono font-bold ${inputBg}`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Preview footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] border-t border-slate-200/60 dark:border-slate-800/60">
                      <div className="flex items-center gap-1.5 overflow-hidden text-ellipsis">
                        <Tag className="h-3 w-3 text-amber-500 shrink-0" />
                        <span className={`font-mono text-[10px] ${textSubtle}`}>
                          Podgląd: <span className="font-bold text-amber-500">{previewText || '(brak)'}</span>
                        </span>
                      </div>

                      {countVehicles > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[10px] font-black shrink-0">
                          {countVehicles} {countVehicles === 1 ? 'wóz' : (countVehicles < 5 ? 'wozy' : 'wozów')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Large Add Range Button at bottom */}
          <button
            type="button"
            onClick={() => addRange()}
            className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 active:scale-[0.99] text-amber-500 font-bold text-xs transition-all cursor-pointer shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>+ Dodaj Kolejny Zakres Taborowy z Przedrostkiem</span>
          </button>
        </div>
      </div>

      {/* Section 6: Lista Wozów (Po Brygadzie i Linii) */}
      <div className={`${cardBg} p-6 rounded-2xl border flex flex-col gap-4 text-left`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-200 dark:border-slate-700/40">
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-2">
              6. Lista Wozów Na Żywo (Po Brygadzie i Linii)
            </h3>
            <p className={`text-[11px] mt-1 ${textSubtle}`}>
              Wpisz linię oraz brygadę, aby śledzić wozy na żywo. Możesz też podać opcjonalny numer boczny.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => {
                const nextVal = !config.customVehicleFilterActive;
                const newCfg = { ...config, customVehicleFilterActive: nextVal };
                setConfig(newCfg);
                if (onSaveConfig) onSaveConfig(newCfg);
                try {
                  const configRef = ref(rtdb, 'main_button_config');
                  dbSet(configRef, newCfg);
                } catch (err) {
                  console.error("Failed to save customVehicleFilterActive:", err);
                }
              }}
              className={`px-3.5 py-1.5 font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow ${
                config.customVehicleFilterActive
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 ring-2 ring-emerald-300 animate-pulse'
                  : 'bg-slate-700 hover:bg-slate-600 text-white'
              }`}
              title={config.customVehicleFilterActive ? "Filtrowanie mapy jest AKTYWNE (pokaż tylko zaznaczone wozy)" : "Włącz filtrowanie mapy (pokaż tylko zaznaczone wozy z tej listy)"}
            >
              {config.customVehicleFilterActive ? <Eye className="h-4 w-4 text-slate-950 font-bold" /> : <EyeOff className="h-4 w-4 text-slate-300" />}
              <span>{config.customVehicleFilterActive ? 'Filtrowanie AKTYWNE' : 'Filtruj na mapie (Oczko)'}</span>
            </button>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
              <input
                type="checkbox"
                checked={config.customVehiclesEnabled}
                onChange={(e) => setConfig(prev => ({ ...prev, customVehiclesEnabled: e.target.checked }))}
                className="h-4 w-4 accent-amber-500 rounded"
              />
              <span>Używaj własnej listy</span>
            </label>

            <button
              onClick={addVehicle}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dodaj Wóz</span>
            </button>

            <button
              onClick={saveCurrentAsPreset}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow"
              title="Zapisz obecne ustawienia jako nowy preset w Firebase"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Stwórz Nowy Preset</span>
            </button>
          </div>
        </div>

        {/* List of custom vehicles */}
        <div className="flex flex-col gap-3">
          {config.customVehicles.length === 0 ? (
            <div className={`p-8 text-center text-xs border border-dashed rounded-xl ${isLight ? 'border-slate-300 text-slate-500' : 'border-slate-800 text-slate-500'}`}>
              Brak zdefiniowanych wozów na własnej liście. Kliknij "Dodaj Wóz", aby dodać pierwszy wóz.
            </div>
          ) : (
            config.customVehicles.map((veh, idx) => {
              const hasFbPhoto = firebasePhotos && veh.sideNumber && firebasePhotos[veh.sideNumber];

              return (
                <div key={veh.id || idx} className={`p-4 rounded-xl border flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between ${subBoxBg}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 w-full flex-1">
                    
                    {/* Typ */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-bold uppercase text-amber-500">Typ:</span>
                      <select
                        value={veh.type || 'bus'}
                        onChange={(e) => updateVehicle(idx, { type: e.target.value as any })}
                        className={`p-1.5 rounded-lg border text-xs font-bold ${inputBg}`}
                      >
                        <option value="tram">🚋 Tramwaj</option>
                        <option value="trolleybus">🚎 Trolejbus</option>
                        <option value="bus">🚌 Autobus</option>
                        <option value="train">🚆 Pociąg</option>
                      </select>
                    </div>

                    {/* Przewoźnik */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-bold uppercase text-amber-500">Przewoźnik:</span>
                      <select
                        value={veh.carrier || 'DPP Praha'}
                        onChange={(e) => updateVehicle(idx, { carrier: e.target.value })}
                        className={`p-1.5 rounded-lg border text-xs font-bold ${inputBg}`}
                      >
                        <option value="DPP Praha">DPP Praha</option>
                        <option value="DPO Ostrava">DPO Ostrava</option>
                        <option value="ATAC Roma">ATAC Roma</option>
                        <option value="ATM Milano">ATM Milano</option>
                        <option value="Wiener Linien">Wiener Linien</option>
                        <option value="ČD">ČD</option>
                        <option value="ÖBB">ÖBB</option>
                        <option value="Inny">Inny</option>
                      </select>
                    </div>

                    {/* Side Number */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-bold uppercase text-amber-500">Nr taborowy:</span>
                      <input
                        type="text"
                        value={veh.sideNumber || ''}
                        onChange={(e) => updateVehicle(idx, { sideNumber: e.target.value })}
                        placeholder="np. 1011 lub 3001"
                        className={`p-1.5 rounded-lg border text-xs font-mono font-bold ${inputBg}`}
                      />
                    </div>

                    {/* Line */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-bold uppercase text-amber-500">Linia:</span>
                      <input
                        type="text"
                        value={veh.line}
                        onChange={(e) => updateVehicle(idx, { line: e.target.value })}
                        placeholder="np. 115 lub N1"
                        className={`p-1.5 rounded-lg border text-xs font-bold ${inputBg}`}
                      />
                    </div>

                    {/* Brigade */}
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] font-bold uppercase text-amber-500">Brygada:</span>
                      <input
                        type="text"
                        value={veh.brigade || ''}
                        onChange={(e) => updateVehicle(idx, { brigade: e.target.value })}
                        placeholder="np. 01 lub 2"
                        className={`p-1.5 rounded-lg border text-xs font-mono font-bold ${inputBg}`}
                      />
                    </div>

                    {/* Firebase Photo vs Manual Image */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-bold uppercase text-amber-500">Foto:</span>
                        {hasFbPhoto && (
                          <span className="text-[9px] font-bold text-emerald-500 flex items-center gap-1">
                            <Check className="h-3 w-3" /> Firebase
                          </span>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-[10px] font-bold cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={veh.useFirebasePhoto !== false}
                            onChange={(e) => updateVehicle(idx, { useFirebasePhoto: e.target.checked })}
                            className="h-3.5 w-3.5 accent-amber-500 rounded"
                          />
                          <span>FB</span>
                        </label>

                        {veh.useFirebasePhoto === false && (
                          <input
                            type="text"
                            value={veh.image || ''}
                            onChange={(e) => updateVehicle(idx, { image: e.target.value })}
                            placeholder="URL..."
                            className={`p-1.5 rounded-lg border text-[11px] font-mono ${inputBg} flex-1 min-w-0`}
                          />
                        )}
                      </div>
                    </div>

                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                    <button
                      onClick={() => updateVehicle(idx, { selectedForFilter: veh.selectedForFilter === false ? true : false })}
                      className={`p-2 rounded-lg border transition-all cursor-pointer flex items-center gap-1 text-xs font-bold ${
                        veh.selectedForFilter !== false
                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/30'
                          : 'bg-slate-800/60 border-slate-700/60 text-slate-500 hover:bg-slate-800'
                      }`}
                      title={veh.selectedForFilter !== false ? "Wóz uwzględniony w filtrze mapy (kliknij aby ukryć)" : "Wóz wykluczony z filtra mapy (kliknij aby pokazać)"}
                    >
                      {veh.selectedForFilter !== false ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      <span className="hidden sm:inline">{veh.selectedForFilter !== false ? 'W filtrze' : 'Wykluczony'}</span>
                    </button>

                    <button
                      onClick={() => removeVehicle(idx)}
                      className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 hover:bg-rose-500/20 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold"
                      title="Usuń wóz z listy"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="hidden sm:inline">Usuń</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Sticky Bottom Save Action Bar */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xl ${
        isLight ? 'bg-amber-500/10 border-amber-500/30 text-slate-900' : 'bg-amber-950/40 border-amber-500/30 text-amber-100'
      }`}>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 font-black shrink-0">
            <Save className="h-5 w-5" />
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xs font-black uppercase tracking-wider text-amber-400">
              Gotowy na publikację zmian?
            </span>
            <span className={`text-[11px] ${textSubtle}`}>
              Zapisz wszystkie ustawienia guzika, ikony SVG, banerów oraz presetów bezpośrednio w Firebase.
            </span>
          </div>
        </div>

        <button
          onClick={handleSave}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
        >
          {saveSuccess ? <CheckCircle2 className="h-5 w-5 text-slate-950" /> : <Save className="h-5 w-5" />}
          <span>{saveSuccess ? 'ZAPISANO W FIREBASE!' : 'ZAPISZ W FIREBASE'}</span>
        </button>
      </div>

      {/* Modal: Confirmation for Reset */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className={`p-6 rounded-2xl border max-w-md w-full flex flex-col gap-4 text-left shadow-2xl ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-slate-100'
          }`}>
            <div className="flex items-center gap-3 text-rose-500">
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="flex flex-col">
                <h3 className="text-sm font-black uppercase tracking-wider">Potwierdź Reset Guzika Głównego</h3>
                <span className="text-xs text-rose-400 font-semibold">Czy na pewno chcesz przywrócić wartości fabryczne?</span>
              </div>
            </div>

            <p className={`text-xs leading-relaxed ${textSubtle}`}>
              Ta operacja zresetuje obecną konfigurację guzika głównego (napisy, tło, ikony SVG, banery) do domyślnych wartości fabrycznych. Zapisane w chmurze presety nie zostaną usunięte.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setResetModalOpen(false)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  isLight ? 'border-slate-300 hover:bg-slate-100 text-slate-700' : 'border-slate-700 hover:bg-slate-800 text-slate-300'
                }`}
              >
                Anuluj
              </button>
              <button
                onClick={executeActualReset}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-rose-600/20"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Tak, Zresetuj Guzik</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmation for Preset Delete */}
      {presetToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className={`p-6 rounded-2xl border max-w-md w-full flex flex-col gap-4 text-left shadow-2xl ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-slate-100'
          }`}>
            <div className="flex items-center gap-3 text-amber-500">
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                <Trash2 className="h-6 w-6 text-rose-500" />
              </div>
              <div className="flex flex-col">
                <h3 className="text-sm font-black uppercase tracking-wider text-rose-500">Usuwanie Presetu</h3>
                <span className="text-xs font-bold text-amber-500">{presetToDelete.name}</span>
              </div>
            </div>

            <p className={`text-xs leading-relaxed ${textSubtle}`}>
              Czy na pewno chcesz usunąć preset <strong className="text-amber-500">"{presetToDelete.name}"</strong>? Zostanie on bezpowrotnie usunięty z listy w bazie Firebase.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setPresetToDelete(null)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  isLight ? 'border-slate-300 hover:bg-slate-100 text-slate-700' : 'border-slate-700 hover:bg-slate-800 text-slate-300'
                }`}
              >
                Anuluj
              </button>
              <button
                onClick={() => {
                  deleteCustomPreset(presetToDelete.id);
                  setPresetToDelete(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-rose-600/20"
              >
                <Trash2 className="h-4 w-4" />
                <span>Tak, Usuń Preset</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

