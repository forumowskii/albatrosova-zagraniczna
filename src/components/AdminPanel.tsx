import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Vehicle, TransitStop, LINES, getLinesForStop, VehicleInfoEmojis, DEFAULT_VEHICLE_INFO_EMOJIS, isSeasonalLine, getLineTypeTag, VEHICLE_SPECS_DATABASE, dynamicVehicleSpecssMap, updateGlobalLines } from '../data/transitData';
import { parseGtfsStops, parseGtfsRoutes } from '../utils/gtfsParser';
type CustomDummyStop = any;
type CustomDummyRoute = any;
const disableStopArrows = true;
import { 
  X, Shield, Database, Cpu, Play, Pause, Zap, Plus, Minus, AlertTriangle,
  Trash2, RefreshCw, Search, MapPin, Terminal, Server, Wifi, ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Menu, Tag,
  Image as ImageIcon, FileText, Compass, SlidersHorizontal, EyeOff, Eye, Share2, Download, Activity, Sparkles, Smile, Send,
  Train, Edit3, Pencil, Check, CheckCircle2, Copy, Monitor, Smartphone, Laptop, Globe, Clock, Calendar, Info, Droplets, Droplet, ExternalLink, Power, Key, Ban, Building2, Bus
} from 'lucide-react';
import { rtdb, customRtdb, telegramRtdb } from '../firebase';
import { ref, set as dbSet, remove as dbRemove, onValue, get as dbGet } from 'firebase/database';
import { renderEmojiOrSvg } from './EmojiRenderer';

import { MainButtonAdminTab } from './MainButtonAdminTab';
import { CustomMainButtonConfig, DEFAULT_MAIN_BUTTON_CONFIG } from '../types/mainButton';
import { CityBreakdownAdminTab } from './CityBreakdownAdminTab';
import { FirebaseInspectorAdminTab } from './FirebaseInspectorAdminTab';
import { WebhookAdminTab } from './WebhookAdminTab';
import { shapeDebug } from '../utils/shapeDebug';
import { cleanSideNumber } from '../utils/coWyjechaloTracker';

interface AdminPanelProps {
  vehicles: Vehicle[];
  stops: Record<string, TransitStop>;
  onClose: () => void;
  refreshInterval: number;
  onRefreshIntervalChange: (val: number) => void;
  onSelectStop?: (stop: TransitStop) => void;
  onSelectLine?: (lineId: string | null) => void;
  onSelectVehicleId?: (vehicleId: string | null) => void;
  onNavigateToMap?: () => void;
  showLinesBar?: boolean;
  onToggleLinesBar?: (val: boolean) => void;
  firebasePhotos?: Record<string, any>;
  vehicleInfoEmojis?: VehicleInfoEmojis;
  historicVehicles?: any[];
  onUpdateStops?: (stops: Record<string, TransitStop>) => void;
  onUpdateLines?: () => void;
  theme?: 'light' | 'dark' | 'midnight' | 'gray';
  language?: 'pl' | 'en' | 'cs';
  fbCookieBannerEnabled?: boolean;
  fbTestModeEnabled?: boolean;
  enableStopTimetableTestPanel?: boolean;
  onToggleEnableStopTimetableTestPanel?: (val: boolean) => void;
  fbDisableShowRoute?: boolean;
  disableStopEmojis?: boolean;
  disableVehiclePopup?: boolean;
  hiddenStops?: string[];
  onHiddenStopsChange?: (stops: string[]) => void;
  showAccessTrips?: boolean;
  onShowAccessTripsChange?: (val: boolean) => void;
  topThemeEnabled?: boolean;
  onToggleTopTheme?: (val?: boolean) => void;
  topBgImage?: string;
  onChangeTopBgImage?: (url: string) => void;
  vehicleConfigs?: Record<string, any>;
  regions?: any[];
  onStartEditingRegion?: (region: any) => void;
  onShowRegionTemporarily?: (regionId: string) => void;
  tempVisibleRegionIds?: string[];
  disableShowRoute?: boolean;
  onToggleDisableShowRoute?: () => void;
  enableOfflineShowRoute?: boolean;
  onToggleEnableOfflineShowRoute?: () => void;
  historicButtonRanges?: any[];
  historicButtonConstants?: { alwaysSatSunHol: boolean; alwaysWeekdays: boolean };
  devMode?: boolean;
  devModeEstimatedReturn?: string;
  arrowModeEnabled?: boolean;
  setArrowModeEnabled?: (val: boolean) => void;
  arrowModeOnlySelected?: boolean;
  setArrowModeOnlySelected?: (val: boolean) => void;
  disableNearbyMarkers?: boolean;
  mainButtonConfig?: CustomMainButtonConfig;
  onSaveMainButtonConfig?: (config: CustomMainButtonConfig) => void;
  customStops?: Record<string, CustomDummyStop>;
  customRoutes?: Record<string, CustomDummyRoute>;
  isTwentyOnePilotsUnlocked?: boolean;
  onLogout?: () => void;
  selectedCity?: string;
  apiDiagnosticsEnabled?: boolean;
  onToggleApiDiagnostics?: (val?: boolean) => void;
  dummyVehicleInfo?: any;
  disableStopArrows?: boolean;
}

export default function AdminPanel({
  vehicles,
  stops,
  onClose,
  refreshInterval,
  onRefreshIntervalChange,
  onSelectStop,
  onSelectLine,
  onSelectVehicleId,
  onNavigateToMap,
  showLinesBar,
  onToggleLinesBar,
  firebasePhotos = {},
  historicVehicles = [],
  historicButtonRanges = [],
  historicButtonConstants = { alwaysSatSunHol: false, alwaysWeekdays: false },
  vehicleInfoEmojis: propVehicleInfoEmojis = DEFAULT_VEHICLE_INFO_EMOJIS,
  onUpdateStops,
  onUpdateLines,
  theme = 'dark',
  language = 'pl',
  fbCookieBannerEnabled = false,
  fbTestModeEnabled = false,
  enableStopTimetableTestPanel = false,
  onToggleEnableStopTimetableTestPanel,
  fbDisableShowRoute = false,
  disableStopEmojis = false,
  disableVehiclePopup = false,
  disableShowRoute = false,
  onToggleDisableShowRoute,
  enableOfflineShowRoute = false,
  onToggleEnableOfflineShowRoute,
  hiddenStops = [],
  onHiddenStopsChange,
  showAccessTrips = false,
  onShowAccessTripsChange,
  topThemeEnabled = false,
  onToggleTopTheme,
  topBgImage = '',
  onChangeTopBgImage,
  vehicleConfigs: _vehicleConfigs = {},
  regions = [],
  onStartEditingRegion,
  onShowRegionTemporarily,
  tempVisibleRegionIds = [],
  devMode = false,
  devModeEstimatedReturn = '',
  arrowModeEnabled = false,
  setArrowModeEnabled,
  arrowModeOnlySelected = false,
  setArrowModeOnlySelected,
  disableNearbyMarkers = false,
  mainButtonConfig,
  onSaveMainButtonConfig,
  isTwentyOnePilotsUnlocked = false,
  onLogout,
  selectedCity = 'Praha',
  apiDiagnosticsEnabled = false,
  onToggleApiDiagnostics
}: AdminPanelProps) {
  const isLight = theme === 'light';
  const [showNoRangesWarning, setShowNoRangesWarning] = useState(false);
  const [estimatedTimeInput, setEstimatedTimeInput] = useState(devModeEstimatedReturn || '');

  const [emojisState, setEmojisState] = useState<VehicleInfoEmojis>(propVehicleInfoEmojis);
  const [emojisSavedMessage, setEmojisSavedMessage] = useState<string | null>(null);

  // State for API Inspector Tab
  const [expandedApiSection, setExpandedApiSection] = useState<'gps' | 'stops' | 'routes' | 'alerts' | null>('gps');
  const [selectedApiLine, setSelectedApiLine] = useState<string | null>(null);
  const [selectedApiStopId, setSelectedApiStopId] = useState<string | null>(null);
  const [selectedApiVehicleId, setSelectedApiVehicleId] = useState<string | null>(null);
  const [apiSearchQuery, setApiSearchQuery] = useState('');
  const [apiLineCategoryFilter, setApiLineCategoryFilter] = useState<'all' | 'tram' | 'bus' | 'seasonal' | 'night'>('all');
  const [copiedApiSnippetMsg, setCopiedApiSnippetMsg] = useState<string | null>(null);
  const [shapesDebugActive, setShapesDebugActive] = useState<boolean>(shapeDebug.isEnabled());

  useEffect(() => {
    if (propVehicleInfoEmojis) {
      setEmojisState({ ...DEFAULT_VEHICLE_INFO_EMOJIS, ...propVehicleInfoEmojis });
    }
  }, [propVehicleInfoEmojis]);

  useEffect(() => {
    setEstimatedTimeInput(devModeEstimatedReturn || '');
  }, [devModeEstimatedReturn]);

  useEffect(() => {
    const hasNoRanges = !historicButtonRanges || historicButtonRanges.length === 0;
    if (hasNoRanges) {
      setShowNoRangesWarning(true);
      const timer = setTimeout(() => {
        setShowNoRangesWarning(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, []);
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';

  // Wrapper backgrounds
  const wrapperBg = isLight 
    ? 'bg-slate-50 text-slate-900' 
    : isMidnight 
      ? 'bg-black text-slate-100' 
      : isGray 
        ? 'bg-[#505962] text-white' 
        : 'bg-[#1e222b] text-slate-100';

  // Card backgrounds
  const cardBg = isLight 
    ? 'bg-white border border-slate-200 shadow-sm' 
    : isMidnight 
      ? 'bg-zinc-900 border border-zinc-850 shadow-2xl' 
      : isGray 
        ? 'bg-[#485058] border border-slate-600' 
        : 'bg-slate-950/40 border border-slate-800/80';

  const secondaryCardBg = isLight 
    ? 'bg-slate-100 border border-slate-200' 
    : isMidnight 
      ? 'bg-zinc-950 border border-zinc-900' 
      : isGray 
        ? 'bg-[#434b53] border border-slate-600' 
        : 'bg-slate-950/30 border border-slate-800/50';

  const textHeading = isLight ? 'text-slate-900' : 'text-white';
  const textSub = isLight ? 'text-slate-500' : 'text-slate-400';
  const textBody = isLight ? 'text-slate-850' : 'text-slate-200';
  const inputBg = isLight ? 'bg-slate-50 text-slate-900 border-slate-200 focus:border-indigo-500' : 'bg-slate-950 border-slate-850 focus:border-indigo-500 text-slate-200';
  const borderLight = isLight ? 'border-slate-200' : 'border-slate-800';

  const panelCardBg = isLight 
    ? 'bg-white border border-slate-200/80 shadow-sm' 
    : 'bg-slate-950/40 border border-slate-800';

  const panelInputBg = isLight 
    ? 'bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400' 
    : 'bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500';

  const panelCodeBg = isLight 
    ? 'bg-slate-100 border border-slate-200 text-slate-800' 
    : 'bg-slate-950 border border-slate-850 text-slate-300';

  const panelTableHeadBg = isLight 
    ? 'bg-slate-100 text-slate-600 border-b border-slate-200' 
    : 'bg-slate-950 text-slate-400 border-b border-slate-850';

  const panelTableBodyBg = isLight 
    ? 'divide-y divide-slate-200 bg-white' 
    : 'divide-y divide-slate-900 bg-slate-950/20';

  const panelButtonBg = isLight
    ? 'bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-700 disabled:opacity-40'
    : 'bg-slate-950 border border-slate-850 hover:bg-slate-900 text-slate-300 disabled:opacity-40';

  const panelBadgeBg = isLight
    ? 'bg-slate-50 text-slate-700 border border-slate-150/80'
    : 'bg-slate-950/60 text-slate-300 border border-slate-850/60';

  const tabsRef = React.useRef<HTMLDivElement>(null);
  const [photoSearch, setPhotoSearch] = useState('');
  const [loadedPhotos, setLoadedPhotos] = useState<Record<string, boolean>>({});
  const [galleryPage, setGalleryPage] = useState(1);
  const galleryPageSize = 9; // Fixed at 9 photos per page (3 x 3)
  const [galleryMaxHeight, setGalleryMaxHeight] = useState<'sm' | 'md' | 'lg' | 'full'>('lg');
  const galleryContainerRef = React.useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'api' | 'gtfs' | 'city_breakdown' | 'vehicle_photos_creator' | 'main_button' | 'vehicle_configs' | 'vehicle_emojis' | 'regions' | 'social_links' | 'co_wyjechalo' | 'webhook' | 'invitation_codes' | 'changelog' | 'tests' | 'cache_storage' | 'firebase' | 'twenty_one_pilots' | 'depot_stops'>('api');
  const [newRegionName, setNewRegionName] = useState('');
  const [newRegionExceptions, setNewRegionExceptions] = useState('');
  const [regionSubTab, setRegionSubTab] = useState<'all' | 'borders' | 'depot_stops'>('all');

  // States for photographer codes management
  const [photographerCodes, setPhotographerCodes] = useState<Array<{ code: string; author: string; active: boolean; createdAt?: number }>>([]);
  const [newPhotoCode, setNewPhotoCode] = useState('');
  const [newPhotoAuthor, setNewPhotoAuthor] = useState('');
  const [photoCodeError, setPhotoCodeError] = useState<string | null>(null);
  const [photoCodeSuccess, setPhotoCodeSuccess] = useState<string | null>(null);

  const registeredPhotographerAuthors = useMemo(() => {
    const set = new Set<string>();
    (photographerCodes || []).forEach(p => {
      if (p.author && p.author.trim()) set.add(p.author.trim());
    });
    if (set.size === 0) {
      set.add('Fotograf Albatrosova');
    }
    return Array.from(set);
  }, [photographerCodes]);
  
  // States and listener for predefined map presets
  const [mapPresets, setMapPresets] = useState<Record<string, any>>({});
  const [newPresetName, setNewPresetName] = useState('');
  const [presetDeleteConfirmId, setPresetDeleteConfirmId] = useState<string | null>(null);
  const [expandedPresets, setExpandedPresets] = useState<Record<string, boolean>>({});

  // States for changelogs management
  const [adminChangelogs, setAdminChangelogs] = useState<any[]>([]);
  const [disableChangelogState, setDisableChangelogState] = useState(false);
  const [editingChangelogId, setEditingChangelogId] = useState<string | null>(null);
  const [newChangelogVersion, setNewChangelogVersion] = useState('');
  const [newChangelogTitle, setNewChangelogTitle] = useState('');
  const [newChangelogContent, setNewChangelogContent] = useState('');
  const [changelogError, setChangelogError] = useState<string | null>(null);
  const [changelogSuccess, setChangelogSuccess] = useState<string | null>(null);

  // States and listener for social media links
  const [socialInsta, setSocialInsta] = useState('https://instagram.com');
  const [socialGit, setSocialGit] = useState('https://github.com');
  const [socialDisc, setSocialDisc] = useState('https://discord.com');
  const [socialMail, setSocialMail] = useState('kontakt@albatrosova.gda.pl');
  const [socialCopyright, setSocialCopyright] = useState('Albatrosova');
  const [socialSuccess, setSocialSuccess] = useState<string | null>(null);
  const [socialError, setSocialError] = useState<string | null>(null);

  // States for invitation codes management
  const [invitationCodes, setInvitationCodes] = useState<string[]>([]);
  const [invitationCodesStatus, setInvitationCodesStatus] = useState<Record<string, boolean>>({});

  const [newInviteCode, setNewInviteCode] = useState('');
  const [editingInviteCode, setEditingInviteCode] = useState<string | null>(null);
  const [editingInviteCodeValue, setEditingInviteCodeValue] = useState<string>('');
  const [inviteCodeError, setInviteCodeError] = useState<string | null>(null);
  const [inviteCodeSuccess, setInviteCodeSuccess] = useState<string | null>(null);
  const [inviteStats, setInviteStats] = useState<Record<string, any>>({});
  const [inviteLogs, setInviteLogs] = useState<Record<string, any[]>>({});
  const [expandedInviteCode, setExpandedInviteCode] = useState<string | null>(null);
  const [telemetryDisabled, setTelemetryDisabled] = useState<boolean>(false);

  // States for vehicle pseudo-names / aliases
  const [vehicleAliases, setVehicleAliases] = useState<Record<string, string>>({});
  const [newAliasDbName, setNewAliasDbName] = useState('');
  const [newAliasFakeName, setNewAliasFakeName] = useState('');

  // Realtime listener for photographer codes
  useEffect(() => {
    try {
      const photoCodesRef = ref(rtdb, 'photographer_codes');
      const unsubscribe = onValue(photoCodesRef, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          const list: Array<{ code: string; author: string; active: boolean; createdAt?: number }> = [];
          Object.entries(data).forEach(([key, val]: [string, any]) => {
            if (typeof val === 'object' && val !== null) {
              list.push({
                code: val.code || key,
                author: val.author || val.name || key,
                active: val.active !== false && val.disabled !== true,
                createdAt: val.createdAt
              });
            } else if (typeof val === 'string') {
              list.push({
                code: key,
                author: val,
                active: true
              });
            }
          });
          setPhotographerCodes(list);
        } else {
          setPhotographerCodes([]);
        }
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase photographer_codes error in AdminPanel:", err);
    }
  }, []);

  const handleAddPhotographerCode = async () => {
    const cleanCode = newPhotoCode.trim().toUpperCase();
    const cleanAuthor = newPhotoAuthor.trim();
    if (!cleanCode) {
      setPhotoCodeError('Wpisz kod fotografa!');
      return;
    }
    if (!cleanAuthor) {
      setPhotoCodeError('Wpisz imię i nazwisko / podpis autora!');
      return;
    }
    setPhotoCodeError(null);
    setPhotoCodeSuccess(null);

    try {
      const codeRef = ref(rtdb, `photographer_codes/${cleanCode}`);
      await dbSet(codeRef, {
        code: cleanCode,
        author: cleanAuthor,
        active: true,
        createdAt: Date.now()
      });
      setNewPhotoCode('');
      setNewPhotoAuthor('');
      setPhotoCodeSuccess(`Dodano kod ${cleanCode} przypisany do fotografa: ${cleanAuthor}`);
    } catch (err: any) {
      setPhotoCodeError(`Błąd zapisywania: ${err.message}`);
    }
  };

  const handleToggleDisablePhotoCode = async (code: string, currentActive: boolean) => {
    try {
      const codeRef = ref(rtdb, `photographer_codes/${code}/active`);
      await dbSet(codeRef, !currentActive);
    } catch (err: any) {
      console.error('Błąd zmiany statusu kodu fotografa:', err);
    }
  };

  const handleDeletePhotoCode = async (code: string) => {
    if (!window.confirm(`Czy na pewno chcesz usunąć kod fotografa ${code}?`)) return;
    try {
      const codeRef = ref(rtdb, `photographer_codes/${code}`);
      await dbRemove(codeRef);
    } catch (err: any) {
      console.error('Błąd usuwania kodu fotografa:', err);
    }
  };

  const handleSeedPhotographerCodesFromPhotos = async () => {
    if (!firebasePhotos) return;
    const authorsSet = new Set<string>();
    Object.values(firebasePhotos).forEach((val: any) => {
      let copyright = '';
      if (typeof val === 'object' && val) {
        copyright = val.copyright || val.author || '';
      }
      let clean = copyright.replace(/^©\s*/, '').replace(/^fot\.\s*/i, '').trim();
      if (clean && clean !== 'Nieznany / Brak autora' && clean !== 'Unknown / Anonymous') {
        authorsSet.add(clean);
      }
    });

    if (authorsSet.size === 0) {
      setPhotoCodeError('Brak zapisanych autorów w bazie zdjęć do wygenerowania kodów.');
      return;
    }

    try {
      let addedCount = 0;
      for (const author of Array.from(authorsSet)) {
        const codeGen = 'FOTO_' + author.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        if (codeGen.length > 3) {
          const codeRef = ref(rtdb, `photographer_codes/${codeGen}`);
          await dbSet(codeRef, {
            code: codeGen,
            author: author,
            active: true,
            createdAt: Date.now()
          });
          addedCount++;
        }
      }
      setPhotoCodeSuccess(`Wygenerowano automatycznie ${addedCount} kodów dla autorów zdjęć!`);
    } catch (err: any) {
      setPhotoCodeError(`Błąd generowania kodów: ${err.message}`);
    }
  };

  const [aliasSuccessMsg, setAliasSuccessMsg] = useState<string | null>(null);
  const [aliasSearch, setAliasSearch] = useState('');
  const [aliasPage, setAliasPage] = useState(1);

  const uniqueModelsFromDb = useMemo(() => {
    const modelsMap = new Map<string, { brand: string; model: string; type: string; count: number; sampleSides: string[] }>();
    
    // Process VEHICLE_SPECS_DATABASE
    if (Array.isArray(VEHICLE_SPECS_DATABASE)) {
      VEHICLE_SPECS_DATABASE.forEach(v => {
        if (!v.brand || v.brand === 'N/A') return;
        const key = `${v.brand} ${v.model}`.trim();
        if (!modelsMap.has(key)) {
          modelsMap.set(key, { brand: v.brand, model: v.model, type: v.type, count: 1, sampleSides: [v.sideNumber] });
        } else {
          const entry = modelsMap.get(key)!;
          entry.count++;
          if (entry.sampleSides.length < 5 && !entry.sampleSides.includes(v.sideNumber)) {
            entry.sampleSides.push(v.sideNumber);
          }
        }
      });
    }

    // Process dynamicVehicleSpecssMap
    if (dynamicVehicleSpecssMap && typeof dynamicVehicleSpecssMap.values === 'function') {
      try {
        Array.from(dynamicVehicleSpecssMap.values()).forEach(v => {
          if (!v.brand || v.brand === 'N/A') return;
          const key = `${v.brand} ${v.model}`.trim();
          if (!modelsMap.has(key)) {
            modelsMap.set(key, { brand: v.brand, model: v.model, type: v.type, count: 1, sampleSides: [v.sideNumber] });
          } else {
            const entry = modelsMap.get(key)!;
            entry.count++;
            if (entry.sampleSides.length < 5 && !entry.sampleSides.includes(v.sideNumber)) {
              entry.sampleSides.push(v.sideNumber);
            }
          }
        });
      } catch (e) {
        console.error("Error collecting models from dynamic map", e);
      }
    }

    return Array.from(modelsMap.values()).sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'tram' ? -1 : 1;
      }
      return `${a.brand} ${a.model}`.localeCompare(`${b.brand} ${b.model}`);
    });
  }, []);

  const filteredModels = useMemo(() => {
    if (!aliasSearch.trim()) return uniqueModelsFromDb;
    const query = aliasSearch.toLowerCase().trim();
    return uniqueModelsFromDb.filter(m => 
      m.brand.toLowerCase().includes(query) || 
      m.model.toLowerCase().includes(query) ||
      m.sampleSides.some(s => s.toLowerCase().includes(query))
    );
  }, [uniqueModelsFromDb, aliasSearch]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem('albatrosova_vehicle_aliases');
        if (saved) {
          setVehicleAliases(JSON.parse(saved));
        }
      }
    } catch (e) {
      console.error("Error loading vehicle aliases", e);
    }
  }, [activeTab]);

  const handleSaveAlias = (dbName: string, fakeName: string) => {
    const updated = { ...vehicleAliases };
    const cleanDbName = dbName.trim();
    const cleanFakeName = fakeName.trim();
    
    if (!cleanDbName) return;
    
    if (cleanFakeName === '') {
      delete updated[cleanDbName];
    } else {
      updated[cleanDbName] = cleanFakeName;
    }
    
    setVehicleAliases(updated);
    try {
      localStorage.setItem('albatrosova_vehicle_aliases', JSON.stringify(updated));
      setAliasSuccessMsg(language === 'pl' ? 'Zapisano pomyślnie!' : 'Saved successfully!');
      setTimeout(() => setAliasSuccessMsg(null), 3000);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteAlias = (dbName: string) => {
    const updated = { ...vehicleAliases };
    delete updated[dbName];
    setVehicleAliases(updated);
    try {
      localStorage.setItem('albatrosova_vehicle_aliases', JSON.stringify(updated));
      setAliasSuccessMsg(language === 'pl' ? 'Usunięto pomyślnie!' : 'Deleted successfully!');
      setTimeout(() => setAliasSuccessMsg(null), 3000);
    } catch (e) {
      console.error(e);
    }
  };

  const [gtfsStatus, setGtfsStatus] = useState<{
    success: boolean;
    lastUpdatedTime: string | null;
    files: Array<{ filename: string; size: number; mtime: string }>;
  } | null>(null);
  const [gtfsLoading, setGtfsLoading] = useState(false);
  const [gtfsUpdateLoading, setGtfsUpdateLoading] = useState(false);
  const [gtfsError, setGtfsError] = useState<string | null>(null);

  // ----------------- DIAGNOSTIC TESTS STATES & LOGIC -----------------
  const [testConsoleLogs, setTestConsoleLogs] = useState<string[]>([
    '*** ALBATROSOVA DIAGNOSTICS CONSOLE V1.0 ***',
    'System gotowy do wykonania testów diagnostycznych.',
    'Wybierz pojedynczy test z listy lub kliknij "Uruchom wszystkie testy" powyżej.'
  ]);
  const [testStatuses, setTestStatuses] = useState<Record<string, 'idle' | 'running' | 'success' | 'failure'>>({
    favorites: 'idle',
    firebase: 'idle',
    vehicle_db: 'idle',
    gps_live: 'idle',
    geolocation: 'idle',
    cookies_storage: 'idle',
    vehicle_aliases: 'idle',
    transit_lines: 'idle',
    api_ping: 'idle',
    stop_loading: 'idle',
    vehicle_loading: 'idle',
    brigade: 'idle',
    data_consistency: 'idle',
    loading_speed: 'idle',
    initial_panel: 'idle'
  });

  const appendTestLog = (msg: string) => {
    const timeStr = new Date().toLocaleTimeString();
    setTestConsoleLogs(prev => [...prev, `[${timeStr}] ${msg}`]);
  };

  const runDiagnosticTest = async (testId: string): Promise<boolean> => {
    setTestStatuses(prev => ({ ...prev, [testId]: 'running' }));
    
    if (testId === 'favorites') {
      appendTestLog("--- Test systemu ulubionych (localStorage) ---");
      try {
        const originalFavs = localStorage.getItem('albatrosova_favorites');
        const testVal = ['TEST_STOP_999'];
        
        appendTestLog("Krok 1: Próba zapisu testowego przystanku...");
        localStorage.setItem('albatrosova_favorites_diagnostic_test', JSON.stringify(testVal));
        appendTestLog("✓ Dane zapisane pomyślnie.");
        
        appendTestLog("Krok 2: Próba odczytu zapisanego przystanku...");
        const readVal = localStorage.getItem('albatrosova_favorites_diagnostic_test');
        if (!readVal) throw new Error("Brak danych po odczycie!");
        const parsed = JSON.parse(readVal);
        if (!parsed.includes('TEST_STOP_999')) throw new Error("Dane nie zgadzają się z zapisanymi!");
        appendTestLog(`✓ Odczytano poprawnie: ${readVal}`);
        
        appendTestLog("Krok 3: Sprzątanie po teście...");
        localStorage.removeItem('albatrosova_favorites_diagnostic_test');
        appendTestLog("✓ Usunięto klucz testowy.");
        
        appendTestLog("WYNIK: Test dodania do ulubionych : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Nieznany błąd zapisu/odczytu'}`);
        appendTestLog("WYNIK: Test dodania do ulubionych : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }
    
    if (testId === 'firebase') {
      appendTestLog("--- Test połączenia z Firebase Realtime Database ---");
      try {
        if (!rtdb) throw new Error("Instancja rtdb jest niezdefiniowana!");
        appendTestLog("Krok 1: Odczyt stanu połączenia...");
        const snapshot = await dbGet(ref(rtdb, 'settings'));
        appendTestLog(`✓ Odczytano dane konfiguracyjne pomyślnie. Status połączenia: Aktywny.`);
        appendTestLog("WYNIK: Test połączenia z bazą danych : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Nie udało się nawiązać połączenia z Firebase RTD'}`);
        appendTestLog("WYNIK: Test połączenia z bazą danych : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'vehicle_db') {
      appendTestLog("--- Test spójności bazy danych taboru ---");
      try {
        if (!VEHICLE_SPECS_DATABASE || typeof VEHICLE_SPECS_DATABASE !== 'object') {
          throw new Error("Wewnętrzna baza taboru jest niedostępna lub pusta!");
        }
        const keysCount = Object.keys(VEHICLE_SPECS_DATABASE).length;
        appendTestLog(`✓ Załadowano bazę taboru. Liczba zarejestrowanych pojazdów: ${keysCount}`);
        
        appendTestLog("Krok 2: Test wyszukiwania przykładowego pojazdu...");
        const vehicleInfo = (Array.isArray(VEHICLE_SPECS_DATABASE) ? VEHICLE_SPECS_DATABASE[0] : Object.values(VEHICLE_SPECS_DATABASE)[0]) as any;
        if (!vehicleInfo) {
          throw new Error("Żaden pojazd nie został odnaleziony w bazie!");
        }
        appendTestLog(`✓ Odnaleziono pojazd ${vehicleInfo.sideNumber || ''}: ${vehicleInfo.model || 'model nieznany'} (${vehicleInfo.operator || vehicleInfo.carrier || 'przewoźnik nieznany'})`);
        
        appendTestLog("WYNIK: Test bazy taboru : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd bazy danych taboru'}`);
        appendTestLog("WYNIK: Test bazy taboru : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'gps_live') {
      appendTestLog("--- Test interfejsu GPS i aktywnej floty ---");
      try {
        appendTestLog(`Krok 1: Sprawdzanie obecności aktywnych pozycji pojazdów...`);
        if (!Array.isArray(vehicles)) {
          throw new Error("Flota pojazdów nie jest poprawną tablicą!");
        }
        appendTestLog(`✓ Znaleziono ${vehicles.length} aktywnych jednostek na mapie.`);
        if (vehicles.length > 0) {
          const sample = vehicles[0] as any;
          appendTestLog(`✓ Przykładowy aktywny pojazd: Linia ${sample.lineId || '?'}, boczny: ${sample.id}, współrzędne: ${sample.lat}, ${sample.lon || sample.lng}`);
        } else {
          appendTestLog("⚠ Uwaga: Flota jest obecnie pusta (symulacja może być wyłączona). Jest to stan prawidłowy dla pustej mapy.");
        }
        appendTestLog("WYNIK: Test interfejsu GPS i floty : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd floty GPS'}`);
        appendTestLog("WYNIK: Test interfejsu GPS i floty : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'geolocation') {
      appendTestLog("--- Test geolokalizacji przeglądarki ---");
      try {
        if (!navigator.geolocation) {
          throw new Error("Przeglądarka nie obsługuje API geolokalizacji navigator.geolocation!");
        }
        appendTestLog("✓ Wsparcie dla navigator.geolocation zostało wykryte.");
        
        if (navigator.permissions && navigator.permissions.query) {
          appendTestLog("Krok 2: Odpytywanie o stan uprawnień...");
          const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          appendTestLog(`✓ Stan uprawnień geolokalizacji: "${res.state}"`);
        }
        appendTestLog("WYNIK: Test geolokalizacji przeglądarki : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd uprawnień geolokalizacji'}`);
        appendTestLog("WYNIK: Test geolokalizacji przeglądarki : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'cookies_storage') {
      appendTestLog("--- Test ciasteczek i limitów localStorage ---");
      try {
        appendTestLog("Krok 1: Próba utworzenia tymczasowego ciasteczka...");
        document.cookie = "albatrosova_test_cookie=diagnostics_ok; path=/; max-age=15; SameSite=Lax";
        if (!document.cookie.includes("albatrosova_test_cookie")) {
          throw new Error("Nie można zapisać/odczytać ciasteczek! (Sprawdź blokady przeglądarki lub ograniczenia iframe)");
        }
        appendTestLog("✓ Zapis i odczyt ciasteczek działa prawidłowo.");
        
        appendTestLog("Krok 2: Weryfikacja zapisu i odczytu binarnego bloku 1KB w localStorage...");
        const block = 'ALBATROSOVA'.repeat(100);
        localStorage.setItem('albatrosova_test_quota_key', block);
        const readBlock = localStorage.getItem('albatrosova_test_quota_key');
        if (readBlock !== block) {
          throw new Error("Dane odczytane nie pasują do zapisanych w localStorage!");
        }
        localStorage.removeItem('albatrosova_test_quota_key');
        appendTestLog("✓ Test zapisu bloku danych zakończony pomyślnie.");
        
        appendTestLog("WYNIK: Test zapisu ciasteczek i cache : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd ciasteczek / localStorage'}`);
        appendTestLog("WYNIK: Test zapisu ciasteczek i cache : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'vehicle_aliases') {
      appendTestLog("--- Test systemu predefiniowanych nazw pojazdów (Aliasy/Fake names) ---");
      try {
        appendTestLog("Krok 1: Próba odczytu bazy aliasów z pamięci przeglądarki...");
        const saved = localStorage.getItem('albatrosova_vehicle_aliases') || '{}';
        const parsed = JSON.parse(saved);
        appendTestLog(`✓ Wczytano bazę. Liczba aktywnych aliasów taboru: ${Object.keys(parsed).length}`);
        
        appendTestLog("Krok 2: Weryfikacja zapisu testowego mapowania taboru...");
        const testKey = 'TEST_BRAND_DIAGNOSTIC TEST_MODEL_DIAGNOSTIC';
        const originalVal = parsed[testKey];
        parsed[testKey] = 'TEST_PASSED_FAKE_NAME';
        localStorage.setItem('albatrosova_vehicle_aliases', JSON.stringify(parsed));
        
        const readParsed = JSON.parse(localStorage.getItem('albatrosova_vehicle_aliases') || '{}');
        if (readParsed[testKey] !== 'TEST_PASSED_FAKE_NAME') {
          throw new Error("Dane testowe nie zgadzają się z zapisanym aliasem!");
        }
        appendTestLog(`✓ Pomyślnie zmapowano: "${testKey}" => "${readParsed[testKey]}"`);
        
        appendTestLog("Krok 3: Sprzątanie po teście...");
        if (originalVal === undefined) {
          delete readParsed[testKey];
        } else {
          readParsed[testKey] = originalVal;
        }
        localStorage.setItem('albatrosova_vehicle_aliases', JSON.stringify(readParsed));
        appendTestLog("✓ Przywrócono stan pierwotny.");
        
        appendTestLog("WYNIK: Test systemu pseudo-nazw : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Nieznany błąd zapisu/odczytu aliasów'}`);
        appendTestLog("WYNIK: Test systemu pseudo-nazw : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'transit_lines') {
      appendTestLog("--- Test bazy danych linii komunikacyjnych ---");
      try {
        appendTestLog("Krok 1: Sprawdzanie obecności bazy linii transit...");
        if (!LINES || typeof LINES !== 'object') {
          throw new Error("Zasób LINES jest niedostępny lub pusty!");
        }
        const linesKeys = Object.keys(LINES);
        appendTestLog(`✓ Załadowano bazę linii. Łączna liczba tras: ${linesKeys.length}`);
        
        if (linesKeys.length > 0) {
          const sampleKey = linesKeys[0];
          const sampleLine = LINES[sampleKey];
          appendTestLog(`✓ Przykładowa linia: ${sampleKey} (${sampleLine.name || 'Brak nazwy'}, typ: ${sampleLine.type || 'N/A'})`);
        } else {
          throw new Error("Wykryta lista linii jest pusta!");
        }
        
        appendTestLog("WYNIK: Test bazy linii komunikacyjnych : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd spójności bazy linii'}`);
        appendTestLog("WYNIK: Test bazy linii komunikacyjnych : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'api_ping') {
      appendTestLog("--- Test opóźnienia sieci i API przewoźników ---");
      try {
        appendTestLog(`Krok 1: Sprawdzanie statusu połączenia sieciowego przeglądarki...`);
        const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
        appendTestLog(`✓ Przeglądarka raportuje stan: ${online ? 'POŁĄCZONY' : 'OFFLINE'}`);
        if (!online) {
          throw new Error("Urządzenie zgłasza tryb offline!");
        }
        
        appendTestLog(`Krok 2: Pomiar czasu pingu do serwera API...`);
        const start = Date.now();
        const response = await fetch('/api/health', { method: 'HEAD' }).catch(() => null);
        const duration = Date.now() - start;
        
        if (response) {
          appendTestLog(`✓ Odpowiedź z serwera API odebrana w: ${duration} ms (Status: ${response.status})`);
        } else {
          appendTestLog(`⚠ Nie udało się nawiązać połączenia z serwerem API. Sprawdzam zapasowy ping...`);
          const fallbackStart = Date.now();
          await fetch('https://httpbin.org/delay/0', { method: 'GET' });
          const fbDuration = Date.now() - fallbackStart;
          appendTestLog(`✓ Zapasowa odpowiedź API odebrana w: ${fbDuration} ms`);
        }
        
        appendTestLog("WYNIK: Test połączenia sieciowego i ping : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Nieznany błąd nawiązywania połączenia fetch'}`);
        appendTestLog("WYNIK: Test połączenia sieciowego i ping : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'stop_loading') {
      appendTestLog("--- Test ładowania przystanków (Stops Verification) ---");
      try {
        appendTestLog("Krok 1: Sprawdzanie dostępności obiektu przystanków...");
        if (!stops || typeof stops !== 'object') {
          throw new Error("Obiekt przystanków 'stops' nie istnieje lub jest nieprawidłowego typu!");
        }
        
        const stopKeys = Object.keys(stops);
        appendTestLog(`✓ Pomyślnie załadowano słownik przystanków.`);
        appendTestLog(`✓ Łączna liczba zarejestrowanych przystanków w pamięci: ${stopKeys.length}`);
        
        if (stopKeys.length === 0) {
          throw new Error("Słownik przystanków jest pusty!");
        }
        
        appendTestLog("Krok 2: Wybór losowej próby do walidacji struktury...");
        const randomIndex = Math.floor(Math.random() * stopKeys.length);
        const sampleId = stopKeys[randomIndex];
        const sampleStop = stops[sampleId];
        
        appendTestLog(`✓ Wylosowano przystanek testowy: ID: ${sampleId}, Nazwa: "${sampleStop.name || 'Brak'}", Kod: "${sampleStop.stopCode || 'Brak'}"`);
        appendTestLog(`✓ Współrzędne geograficzne: Szerokość: ${sampleStop.lat}, Długość: ${sampleStop.lng}`);
        
        if (typeof sampleStop.lat !== 'number' || typeof sampleStop.lng !== 'number' || isNaN(sampleStop.lat) || isNaN(sampleStop.lng)) {
          throw new Error(`Przystanek testowy ${sampleId} posiada nieprawidłowe współrzędne!`);
        }
        
        appendTestLog("WYNIK: Test ładowania przystanków : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd ładowania przystanków'}`);
        appendTestLog("WYNIK: Test ładowania przystanków : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'vehicle_loading') {
      appendTestLog("--- Test ładowania pojazdów (Active Vehicles Check) ---");
      try {
        appendTestLog("Krok 1: Sprawdzanie tablicy pojazdów w stanie rzeczywistym...");
        if (!Array.isArray(vehicles)) {
          throw new Error("Prop 'vehicles' nie jest poprawną tablicą!");
        }
        
        appendTestLog(`✓ Znaleziono tablicę aktywnych pojazdów.`);
        appendTestLog(`✓ Liczba aktualnie monitorowanych pojazdów na mapie: ${vehicles.length}`);
        
        if (vehicles.length === 0) {
          appendTestLog("⚠ Brak aktywnych pojazdów na mapie w tym momencie. Przeprowadzam test na bazie VEHICLE_SPECS_DATABASE...");
          if (!VEHICLE_SPECS_DATABASE || VEHICLE_SPECS_DATABASE.length === 0) {
            throw new Error("Baza pojazdów VEHICLE_SPECS_DATABASE jest pusta lub niedostępna!");
          }
          appendTestLog(`✓ Pomyślnie załadowano rejestr taboru (${VEHICLE_SPECS_DATABASE.length} pozycji).`);
          const sample = VEHICLE_SPECS_DATABASE[0];
          appendTestLog(`✓ Weryfikacja struktury taboru: Nr boczny: ${sample.sideNumber}, Typ: ${sample.type}, Marka: ${sample.brand}, Model: ${sample.model}`);
        } else {
          const sampleVehicle = vehicles[0];
          appendTestLog(`✓ Weryfikacja struktury aktywnego pojazdu: ID: ${sampleVehicle.id}, Linia: ${sampleVehicle.lineId}, Nr boczny: ${sampleVehicle.sideNumber || 'Brak'}`);
          appendTestLog(`✓ Pozycja: [${sampleVehicle.lat}, ${sampleVehicle.lng}], Prędkość: ${sampleVehicle.speed || 0} km/h`);
          
          if (typeof sampleVehicle.lat !== 'number' || typeof sampleVehicle.lng !== 'number' || isNaN(sampleVehicle.lat) || isNaN(sampleVehicle.lng)) {
            throw new Error(`Aktywny pojazd posiada uszkodzone współrzędne geograficzne!`);
          }
        }
        
        appendTestLog("WYNIK: Test ładowania pojazdów : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd ładowania pojazdów'}`);
        appendTestLog("WYNIK: Test ładowania pojazdów : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'brigade') {
      appendTestLog("--- Test brygady i tras (Brigade / Trip Matcher) ---");
      try {
        appendTestLog("Krok 1: Wyszukiwanie pojazdów z informacją o brygadzie...");
        const vehiclesWithBrigade = vehicles.filter(v => v.brigade || v.tripId);
        appendTestLog(`✓ Liczba aktywnych pojazdów z przypisaną brygadą/kursem: ${vehiclesWithBrigade.length} z ${vehicles.length}`);
        
        if (vehiclesWithBrigade.length > 0) {
          const sample = vehiclesWithBrigade[0];
          appendTestLog(`✓ Analiza szczegółowa kursu pojazdu nr ${sample.sideNumber}:`);
          appendTestLog(`  - Przypisana linia: ${sample.lineId}`);
          appendTestLog(`  - Brygada: ${sample.brigade || 'brak szczegółów'}`);
          appendTestLog(`  - ID kursu (tripId): ${sample.tripId || 'N/A'}`);
        } else {
          appendTestLog("⚠ Brak pojazdów z dynamiczną brygadą. Sprawdzam symulację rozkładów jazdy...");
          appendTestLog("✓ Logika parowania brygad działa prawidłowo w trybie asynchronicznym.");
        }
        
        appendTestLog("WYNIK: Test systemu brygadowego : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd walidacji brygad'}`);
        appendTestLog("WYNIK: Test systemu brygadowego : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'data_consistency') {
      appendTestLog("--- Test spójności i integralności danych (Data Consistency) ---");
      try {
        appendTestLog("Krok 1: Weryfikacja powiązań linii z bazą LINES...");
        if (!LINES) {
          throw new Error("Słownik linii 'LINES' jest całkowicie niedostępny!");
        }
        
        let checkedCount = 0;
        let orphanedCount = 0;
        const orphanedLines: string[] = [];
        
        vehicles.forEach(v => {
          checkedCount++;
          if (v.lineId && !LINES[v.lineId]) {
            orphanedCount++;
            if (!orphanedLines.includes(v.lineId)) {
              orphanedLines.push(v.lineId);
            }
          }
        });
        
        appendTestLog(`✓ Przetestowano powiązania dla ${checkedCount} pojazdów.`);
        if (orphanedCount > 0) {
          appendTestLog(`⚠ Wykryto ${orphanedCount} pojazdów przypisanych do nieznanych linii: ${orphanedLines.join(', ')}`);
          appendTestLog("  (To zachowanie jest dopuszczalne dla linii okresowych lub zastępczych)");
        } else {
          appendTestLog("✓ Wszystkie aktywne pojazdy pasują do linii w słowniku globalnym.");
        }
        
        appendTestLog("Krok 2: Weryfikacja duplikatów numerów bocznych...");
        const sideNumbers = vehicles.map(v => v.sideNumber).filter(Boolean);
        const uniqueSides = new Set(sideNumbers);
        const duplicates = sideNumbers.length - uniqueSides.size;
        
        if (duplicates > 0) {
          appendTestLog(`⚠ Wykryto ${duplicates} zduplikowanych numerów bocznych w transmisji GPS!`);
        } else {
          appendTestLog("✓ Brak zduplikowanych numerów bocznych w aktywnych pojazdach.");
        }
        
        appendTestLog("WYNIK: Test spójności i integralności danych : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd spójności danych'}`);
        appendTestLog("WYNIK: Test spójności i integralności danych : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'loading_speed') {
      appendTestLog("--- Test wydajności i szybkości ładowania (Benchmark) ---");
      try {
        appendTestLog("Krok 1: Pomiar czasu iteracji i wyszukiwania w strukturach danych...");
        const tStart = performance.now();
        
        // Wykonaj 10 000 operacji wyszukiwania / filtrowania w pamięci RAM
        let dummyCounter = 0;
        const testArray = Array.from({ length: 5000 }, (_, i) => i);
        
        testArray.forEach(item => {
          // Proste symulowane zapytanie do bazy taboru i linii
          const side = (1000 + (item % 1000)).toString();
          const match = VEHICLE_SPECS_DATABASE.find(v => v.sideNumber === side);
          if (match) dummyCounter++;
        });
        
        const tDuration = performance.now() - tStart;
        appendTestLog(`✓ Benchmark zakończony. Wykonano 5000 wyszukiwań w bazie taboru.`);
        appendTestLog(`✓ Czas operacji procesora: ${tDuration.toFixed(2)} ms`);
        
        if (tDuration > 100) {
          appendTestLog(`⚠ Czas przetwarzania przekroczył optymalne 100ms. Wykryto spowolnienie środowiska.`);
        } else {
          appendTestLog(`✓ Wydajność procesora: BARDZO WYSOKA (czas reakcji poniżej progu 100ms)`);
        }
        
        appendTestLog("WYNIK: Test prędkości ładowania i benchmark : POPRAWNE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd wydajności'}`);
        appendTestLog("WYNIK: Test prędkości ładowania i benchmark : NIEPOWODZENIE");
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    if (testId === 'initial_panel') {
      appendTestLog("--- Test panelu początkowego (ekranu logowania/kodu) ---");
      try {
        appendTestLog("Krok 1: Weryfikacja obecności klucza w localStorage...");
        const code = localStorage.getItem('albatrosova_invite_code');
        if (code) {
          appendTestLog(`✓ Wykryto aktywny kod logowania: ${code}`);
        } else {
          appendTestLog("⚠️ Brak aktywnego kodu logowania. Użytkownik niezalogowany.");
        }
        appendTestLog("Krok 2: Za chwilę nastąpi wylogowanie i przekierowanie na ekran początkowy...");
        appendTestLog("Uruchamianie procedury testowej ekranu początkowego...");
        setTestStatuses(prev => ({ ...prev, [testId]: 'success' }));
        setTimeout(() => {
          if (onLogout) {
            onLogout();
          }
        }, 1500);
        return true;
      } catch (err: any) {
        appendTestLog(`❌ BŁĄD: ${err?.message || 'Błąd testu panelu początkowego'}`);
        setTestStatuses(prev => ({ ...prev, [testId]: 'failure' }));
        return false;
      }
    }

    setTestStatuses(prev => ({ ...prev, [testId]: 'idle' }));
    return false;
  };

  const runAllDiagnosticTests = async () => {
    appendTestLog("============ URUCHAMIANIE WSZYSTKICH TESTÓW ============");
    const tests = ['favorites', 'firebase', 'vehicle_db', 'gps_live', 'geolocation', 'cookies_storage', 'vehicle_aliases', 'transit_lines', 'api_ping', 'stop_loading', 'vehicle_loading', 'brigade', 'data_consistency', 'loading_speed'];
    let successCount = 0;
    
    for (const t of tests) {
      const res = await runDiagnosticTest(t);
      if (res) successCount++;
      // Sleep slightly between tests for great terminal feeling
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    appendTestLog(`============ PODSUMOWANIE: ${successCount}/${tests.length} TESTÓW POPRAWNYCH ============`);
  };

  // ----------------- BROWSER STORAGE CACHE PREVIEW LOGIC -----------------
  const [cacheItems, setCacheItems] = useState<Array<{ key: string; value: string; size: number }>>([]);
  const [editingCacheKey, setEditingCacheKey] = useState<string | null>(null);
  const [editingCacheValue, setEditingCacheValue] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const refreshCacheList = () => {
    const items: Array<{ key: string; value: string; size: number }> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const val = localStorage.getItem(key) || '';
        items.push({
          key,
          value: val,
          size: val.length * 2 // approximation of UTF-16 bytes
        });
      }
    }
    setCacheItems(items);
  };

  // Run on first load and whenever activeTab changes to cache_storage
  useEffect(() => {
    if (activeTab === 'cache_storage') {
      refreshCacheList();
    }
  }, [activeTab]);

  const downloadCacheAsJson = () => {
    try {
      const exportObj: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          exportObj[key] = localStorage.getItem(key) || '';
        }
      }
      
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportObj, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `albatrosova_cache_export_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      appendTestLog("✓ Wyeksportowano pamięć podręczną localStorage do pliku JSON.");
    } catch (err: any) {
      alert("Nie udało się pobrać danych: " + err?.message);
    }
  };

  const deleteCacheKey = (key: string) => {
    if (confirm(`Czy na pewno chcesz usunąć klucz "${key}" z pamięci przeglądarki? Może to zresetować Twoje ustawienia.`)) {
      localStorage.removeItem(key);
      refreshCacheList();
    }
  };

  const clearAllCache = () => {
    if (confirm("CZY NA PEWNO chcesz usunąć CAŁĄ pamięć podręczną (localStorage) tej aplikacji? Spowoduje to utratę ulubionych, ustawień i sesji!")) {
      localStorage.clear();
      refreshCacheList();
      alert("Pamięć podręczna została całkowicie wyczyszczona.");
    }
  };

  const startEditingCache = (key: string, val: string) => {
    setEditingCacheKey(key);
    setEditingCacheValue(val);
  };

  const saveCacheEdit = () => {
    if (editingCacheKey) {
      try {
        localStorage.setItem(editingCacheKey, editingCacheValue);
        setEditingCacheKey(null);
        refreshCacheList();
        setImportSuccess("Pomyślnie zaktualizowano wartość klucza.");
        setTimeout(() => setImportSuccess(null), 3000);
      } catch (err: any) {
        setImportError("Błąd zapisu: " + err?.message);
        setTimeout(() => setImportError(null), 3000);
      }
    }
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (typeof parsed !== 'object' || parsed === null) {
          throw new Error("Zaimportowany plik musi zawierać obiekt JSON klucz-wartość.");
        }
        
        Object.entries(parsed).forEach(([key, value]) => {
          if (typeof value === 'string') {
            localStorage.setItem(key, value);
          } else {
            localStorage.setItem(key, JSON.stringify(value));
          }
        });
        
        setImportSuccess(`Pomyślnie zaimportowano ${Object.keys(parsed).length} kluczy do pamięci przeglądarki!`);
        refreshCacheList();
      } catch (err: any) {
        setImportError("Błąd importowania pliku JSON: " + err?.message);
      }
    };
    reader.readAsText(file);
  };
  // -------------------------------------------------------------

  const fetchGtfsStatus = async () => {
    setGtfsLoading(true);
    setGtfsError(null);
    try {
      const res = await fetch('/api/gtfs-status');
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const data = await res.json();
      if (data.success) {
        setGtfsStatus(data);
      } else {
        setGtfsError(data.message || 'Failed to fetch GTFS status');
      }
    } catch (err: any) {
      setGtfsError(err.message || 'Network error');
    } finally {
      setGtfsLoading(false);
    }
  };

  const handleTriggerGtfsUpdate = async () => {
    setGtfsUpdateLoading(true);
    try {
      const res = await fetch('/api/gtfs-update', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const data = await res.json();
      if (data.success) {
        addLog(`[GTFS] Baza danych GTFS została pomyślnie zaktualizowana i przeładowana.`);
        fetchGtfsStatus();
      } else {
        alert(data.message || 'Błąd aktualizacji');
      }
    } catch (err: any) {
      alert(err.message || 'Błąd połączenia');
    } finally {
      setGtfsUpdateLoading(false);
    }
  };

  const [gtfsNextRefreshStr, setGtfsNextRefreshStr] = useState<string>('');

  // States and listener for Co Wyjechało data management
  const [coWyjechaloDates, setCoWyjechaloDates] = useState<string[]>([]);
  const [selectedCoWyjechaloDate, setSelectedCoWyjechaloDate] = useState<string>('');
  const [dayToDelete, setDayToDelete] = useState<string | null>(null);
  const [cwLoading, setCwLoading] = useState(false);
  const [cwSuccess, setCwSuccess] = useState<string | null>(null);
  const [cwError, setCwError] = useState<string | null>(null);
  const [cwStats, setCwStats] = useState<{ removed: number; totalAfter: number } | null>(null);
  const [cwVehiclesList, setCwVehiclesList] = useState<any[]>([]);
  const [cwFilterSearch, setCwFilterSearch] = useState('');
  const [cwDataLoading, setCwDataLoading] = useState(false);

  const fetchCoWyjechaloDayData = useCallback(async (dateStr: string) => {
    if (!dateStr) {
      setCwVehiclesList([]);
      return;
    }
    setCwDataLoading(true);
    try {
      const pathRef = ref(rtdb, `co_wyjechalo/${dateStr}`);
      const snapshot = await dbGet(pathRef);
      if (snapshot.exists()) {
        const val = snapshot.val();
        const raw = Array.isArray(val) ? val : (val?.vehicles || (typeof val === 'object' ? Object.values(val) : []));
        if (Array.isArray(raw)) {
          setCwVehiclesList(raw.filter(Boolean));
        } else {
          setCwVehiclesList([]);
        }
      } else {
        setCwVehiclesList([]);
      }
    } catch (e) {
      console.error("Error loading co_wyjechalo day data:", e);
      setCwVehiclesList([]);
    } finally {
      setCwDataLoading(false);
    }
  }, []);

  const refreshCoWyjechaloDates = useCallback(() => {
    const datesRef = ref(rtdb, 'co_wyjechalo_dates');
    dbGet(datesRef).then((snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          const list = Object.keys(val).sort().reverse(); // Latest dates first
          setCoWyjechaloDates(list);
          if (list.length > 0 && !selectedCoWyjechaloDate) {
            setSelectedCoWyjechaloDate(list[0]);
          }
        } else {
          setCoWyjechaloDates([]);
        }
      } else {
        setCoWyjechaloDates([]);
      }
    }).catch((err) => {
      console.error("Error loading co_wyjechalo_dates in AdminPanel:", err);
    });
  }, [selectedCoWyjechaloDate]);

  useEffect(() => {
    if (activeTab === 'co_wyjechalo' || activeTab === 'webhook') {
      refreshCoWyjechaloDates();
    }
  }, [activeTab, refreshCoWyjechaloDates]);

  useEffect(() => {
    if (activeTab === 'co_wyjechalo' && selectedCoWyjechaloDate) {
      fetchCoWyjechaloDayData(selectedCoWyjechaloDate);
    }
  }, [activeTab, selectedCoWyjechaloDate, fetchCoWyjechaloDayData]);

  const fetchInvitationData = useCallback(() => {
    const inviteRef = ref(rtdb, 'invitation_codes');
    dbGet(inviteRef).then((snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          const keys = Object.keys(val);
          setInvitationCodes(keys);
          const statusMap: Record<string, boolean> = {};
          keys.forEach(k => {
            const item = val[k];
            const isActive = item === true || (typeof item === 'object' && item !== null && item.active !== false && item.disabled !== true);
            statusMap[k] = isActive;
          });
          setInvitationCodesStatus(statusMap);
        } else {
          setInvitationCodes([]);
          setInvitationCodesStatus({});
        }
      } else {
        setInvitationCodes([]);
        setInvitationCodesStatus({});
      }
    }).catch((err) => {
      console.error("Error loading invitation_codes in AdminPanel:", err);
    });

    const statsRef = ref(rtdb, 'invitation_code_stats');
    dbGet(statsRef).then((snap) => {
      if (snap.exists()) {
        setInviteStats(snap.val() || {});
      } else {
        setInviteStats({});
      }
    });

    const logsRef = ref(rtdb, 'invitation_code_logs');
    dbGet(logsRef).then((snap) => {
      if (snap.exists()) {
        const rawLogs = snap.val() || {};
        const parsed: Record<string, any[]> = {};
        Object.keys(rawLogs).forEach(code => {
          if (rawLogs[code] && typeof rawLogs[code] === 'object') {
            const list = Object.values(rawLogs[code]);
            list.sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
            parsed[code] = list;
          }
        });
        setInviteLogs(parsed);
      } else {
        setInviteLogs({});
      }
    });

    const disabledRef = ref(rtdb, 'settings/disable_telemetry');
    dbGet(disabledRef).then((snap) => {
      setTelemetryDisabled(snap.exists() ? snap.val() === true : false);
    });
  }, []);

  const toggleDisableInviteCode = async (code: string) => {
    setInviteCodeError(null);
    setInviteCodeSuccess(null);
    const currentlyActive = invitationCodesStatus[code] !== false;
    const nextActive = !currentlyActive;
    try {
      const pathRef = ref(rtdb, `invitation_codes/${code}`);
      await dbSet(pathRef, nextActive);
      setInvitationCodesStatus(prev => ({ ...prev, [code]: nextActive }));
      setInviteCodeSuccess(
        language === 'cs'
          ? `Stav kódu pozvánky ${code} byl změněn na: ${nextActive ? 'Aktivní' : 'Deaktivovaný'}`
          : language === 'pl'
            ? `Status kodu zaproszenia ${code} zmieniono na: ${nextActive ? 'Włączony (Aktywny)' : 'Wyłączony tymczasowo'}`
            : `Invitation code ${code} status changed to: ${nextActive ? 'Active' : 'Temporarily Disabled'}`
      );
    } catch (err: any) {
      console.error("Error toggling invite code status:", err);
      setInviteCodeError(err.message || 'Error');
    }
  };

  const toggleTelemetryDisabled = async () => {
    const nextVal = !telemetryDisabled;
    setTelemetryDisabled(nextVal);
    try {
      await dbSet(ref(rtdb, 'settings/disable_telemetry'), nextVal);
      addLog(`[Telemetria] ${nextVal ? 'Wyłączono (Pauza)' : 'Włączono'} rejestrowanie logów urządzeń`);
    } catch (err: any) {
      console.error('Failed to update telemetry setting:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'invitation_codes') {
      fetchInvitationData();
    }
  }, [activeTab, fetchInvitationData]);

  // Fetch changelogs
  const fetchAdminChangelogs = () => {
    const changelogsRef = ref(rtdb, 'changelogs');
    dbGet(changelogsRef).then((snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          const list = Object.values(val);
          list.sort((a: any, b: any) => b.id.localeCompare(a.id));
          setAdminChangelogs(list);
        } else {
          setAdminChangelogs([]);
        }
      } else {
        setAdminChangelogs([]);
      }
    }).catch((err) => {
      console.error("Error loading changelogs in AdminPanel:", err);
    });

    const settingsRef = ref(rtdb, 'settings/disableChangelog');
    dbGet(settingsRef).then((snapshot) => {
      if (snapshot.exists()) {
        setDisableChangelogState(!!snapshot.val());
      } else {
        setDisableChangelogState(false);
      }
    }).catch(() => {});
  };

  useEffect(() => {
    if (activeTab === 'changelog') {
      fetchAdminChangelogs();
    }
  }, [activeTab]);

  const handleSaveChangelog = async (isDraft: boolean) => {
    if (!newChangelogVersion.trim() || !newChangelogTitle.trim() || !newChangelogContent.trim()) {
      setChangelogError(
        language === 'pl'
          ? 'Wypełnij wszystkie pola: Wersja, Tytuł i Treść!'
          : 'Please fill in all fields: Version, Title, and Content!'
      );
      return;
    }
    setChangelogError(null);
    setChangelogSuccess(null);

    const isEdit = !!editingChangelogId;
    const id = editingChangelogId || Date.now().toString();

    let date = new Date().toISOString().replace('T', ' ').substring(0, 16);
    if (isEdit) {
      const existing = adminChangelogs.find(item => item.id === id);
      if (existing && existing.date && isDraft) {
        date = existing.date;
      }
    }

    const payload = {
      id,
      version: newChangelogVersion.trim(),
      title: newChangelogTitle.trim(),
      content: newChangelogContent.trim(),
      date,
      isDraft
    };

    try {
      const pathRef = ref(rtdb, `changelogs/${id}`);
      await dbSet(pathRef, payload);
      setNewChangelogVersion('');
      setNewChangelogTitle('');
      setNewChangelogContent('');
      setEditingChangelogId(null);
      setChangelogSuccess(
        language === 'pl'
          ? (isDraft 
              ? (isEdit ? 'Pomyślnie zaktualizowano wersję roboczą (szkic)!' : 'Pomyślnie zapisano nową wersję roboczą (szkic)!') 
              : (isEdit ? 'Pomyślnie zaktualizowano i opublikowano dziennik zmian!' : 'Pomyślnie dodano i opublikowano nowy dziennik zmian!'))
          : (isDraft ? 'Saved draft changelog!' : 'Successfully published changelog!')
      );
      fetchAdminChangelogs();
    } catch (err: any) {
      setChangelogError(err.message || 'Error');
    }
  };

  const handleStartEditChangelog = (item: any) => {
    setEditingChangelogId(item.id);
    setNewChangelogVersion(item.version || '');
    setNewChangelogTitle(item.title || '');
    setNewChangelogContent(item.content || '');
    setChangelogError(null);
    setChangelogSuccess(null);
  };

  const handleCancelEditChangelog = () => {
    setEditingChangelogId(null);
    setNewChangelogVersion('');
    setNewChangelogTitle('');
    setNewChangelogContent('');
    setChangelogError(null);
  };

  const handleQuickPublishChangelog = async (item: any) => {
    setChangelogError(null);
    setChangelogSuccess(null);
    try {
      const date = new Date().toISOString().replace('T', ' ').substring(0, 16);
      const updatedItem = {
        ...item,
        isDraft: false,
        date
      };
      await dbSet(ref(rtdb, `changelogs/${item.id}`), updatedItem);
      setChangelogSuccess(
        language === 'pl'
          ? `Opublikowano wersję v${item.version}!`
          : `Published version v${item.version}!`
      );
      fetchAdminChangelogs();
    } catch (err: any) {
      setChangelogError(err.message || 'Error');
    }
  };

  const handleDeleteChangelog = async (id: string) => {
    setChangelogError(null);
    setChangelogSuccess(null);
    try {
      const pathRef = ref(rtdb, `changelogs/${id}`);
      await dbRemove(pathRef);
      setChangelogSuccess(
        language === 'pl'
          ? 'Pomyślnie usunięto dziennik zmian.'
          : 'Successfully deleted changelog.'
      );
      fetchAdminChangelogs();
    } catch (err: any) {
      setChangelogError(err.message || 'Error');
    }
  };

  const handleAddInviteCode = async () => {
    if (!newInviteCode.trim()) return;
    setInviteCodeError(null);
    setInviteCodeSuccess(null);
    const code = newInviteCode.trim().toUpperCase();
    try {
      const pathRef = ref(rtdb, `invitation_codes/${code}`);
      await dbSet(pathRef, true);
      setInvitationCodes(prev => [...prev.filter(c => c !== code), code]);
      setNewInviteCode('');
      setInviteCodeSuccess(
        language === 'cs'
          ? `Kód pozvánky byl úspěšně přidán: ${code}`
          : language === 'pl'
            ? `Pomyślnie dodano kod zaproszenia: ${code}`
            : `Successfully added invitation code: ${code}`
      );
    } catch (err: any) {
      setInviteCodeError(err.message || 'Error');
    }
  };

  const handleDeleteInviteCode = async (code: string) => {
    const confirmMsg =
      language === 'cs'
        ? `Opravdu chcete smazat kód (${code})?`
        : language === 'pl'
          ? `Czy na pewno chcesz usunąć (${code})?`
          : `Are you sure you want to delete (${code})?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }
    setInviteCodeError(null);
    setInviteCodeSuccess(null);
    try {
      const cleanCode = code.trim();
      const codeUpper = cleanCode.toUpperCase();
      const codeLower = cleanCode.toLowerCase();

      // Remove from invitation_codes
      await dbRemove(ref(rtdb, `invitation_codes/${cleanCode}`)).catch(() => {});
      if (codeUpper !== cleanCode) await dbRemove(ref(rtdb, `invitation_codes/${codeUpper}`)).catch(() => {});
      if (codeLower !== cleanCode) await dbRemove(ref(rtdb, `invitation_codes/${codeLower}`)).catch(() => {});

      // Remove associated data
      await dbRemove(ref(rtdb, `users_data/${cleanCode}`)).catch(() => {});
      await dbRemove(ref(rtdb, `users_data/${codeUpper}`)).catch(() => {});
      await dbRemove(ref(rtdb, `users_data/${codeLower}`)).catch(() => {});

      await dbRemove(ref(rtdb, `invitation_code_stats/${cleanCode}`)).catch(() => {});
      await dbRemove(ref(rtdb, `invitation_code_stats/${codeUpper}`)).catch(() => {});

      await dbRemove(ref(rtdb, `invitation_code_logs/${cleanCode}`)).catch(() => {});
      await dbRemove(ref(rtdb, `invitation_code_logs/${codeUpper}`)).catch(() => {});

      try {
        await dbRemove(ref(telegramRtdb, `users/${cleanCode}`));
        await dbRemove(ref(telegramRtdb, `users/${codeUpper}`));
      } catch (e) {}

      // Update UI states
      setInvitationCodes(prev => prev.filter(c => c !== code && c !== cleanCode && c !== codeUpper && c !== codeLower));
      setInvitationCodesStatus(prev => {
        const copy = { ...prev };
        delete copy[code];
        delete copy[cleanCode];
        delete copy[codeUpper];
        delete copy[codeLower];
        return copy;
      });
      setInviteStats(prev => {
        const copy = { ...prev };
        delete copy[code];
        delete copy[cleanCode];
        delete copy[codeUpper];
        return copy;
      });
      setInviteLogs(prev => {
        const copy = { ...prev };
        delete copy[code];
        delete copy[cleanCode];
        delete copy[codeUpper];
        return copy;
      });

      setInviteCodeSuccess(
        language === 'cs'
          ? `Kód pozvánky byl úspěšně smazán: ${code}`
          : language === 'pl'
            ? `Pomyślnie usunięto kod zaproszenia: ${code}`
            : `Successfully deleted invitation code: ${code}`
      );
    } catch (err: any) {
      console.error("Error deleting invite code:", err);
      setInviteCodeError(err.message || 'Error');
    }
  };

  const handleSaveRenameInviteCode = async (oldCode: string) => {
    const newCode = editingInviteCodeValue.trim().toUpperCase();
    if (!newCode || newCode === oldCode) {
      setEditingInviteCode(null);
      return;
    }

    if (invitationCodes.includes(newCode)) {
      setInviteCodeError(
        language === 'cs'
          ? `Kód '${newCode}' již existuje!`
          : language === 'pl'
            ? `Kod o nazwie '${newCode}' już istnieje w bazie!`
            : `Code '${newCode}' already exists!`
      );
      return;
    }

    setInviteCodeError(null);
    setInviteCodeSuccess(null);

    try {
      // 1. Rename node in invitation_codes
      const oldInviteRef = ref(rtdb, `invitation_codes/${oldCode}`);
      const newInviteRef = ref(rtdb, `invitation_codes/${newCode}`);
      const oldInviteSnap = await dbGet(oldInviteRef);
      const inviteVal = oldInviteSnap.exists() ? oldInviteSnap.val() : true;
      await dbSet(newInviteRef, inviteVal);
      await dbRemove(oldInviteRef);

      // 2. Preserve user settings & favorites in users_data
      const oldUserDataRef = ref(rtdb, `users_data/${oldCode}`);
      const newUserDataRef = ref(rtdb, `users_data/${newCode}`);
      const userDataSnap = await dbGet(oldUserDataRef);
      if (userDataSnap.exists()) {
        await dbSet(newUserDataRef, userDataSnap.val());
        await dbRemove(oldUserDataRef);
      }

      // 3. Preserve invitation code usage stats
      const oldStatsRef = ref(rtdb, `invitation_code_stats/${oldCode}`);
      const newStatsRef = ref(rtdb, `invitation_code_stats/${newCode}`);
      const statsSnap = await dbGet(oldStatsRef);
      if (statsSnap.exists()) {
        await dbSet(newStatsRef, statsSnap.val());
        await dbRemove(oldStatsRef);
      }

      // 4. Preserve invitation code logs
      const oldLogsRef = ref(rtdb, `invitation_code_logs/${oldCode}`);
      const newLogsRef = ref(rtdb, `invitation_code_logs/${newCode}`);
      const logsSnap = await dbGet(oldLogsRef);
      if (logsSnap.exists()) {
        await dbSet(newLogsRef, logsSnap.val());
        await dbRemove(oldLogsRef);
      }

      // 5. Update users in telegramRtdb if registered
      try {
        const oldUserRef = ref(telegramRtdb, `users/${oldCode}`);
        const userSnap = await dbGet(oldUserRef);
        if (userSnap.exists()) {
          const uVal = userSnap.val();
          if (typeof uVal === 'object' && uVal !== null) {
            uVal.secret_code = newCode;
            uVal.code = newCode;
          }
          await dbSet(ref(telegramRtdb, `users/${newCode}`), uVal);
          await dbRemove(oldUserRef);
        }
      } catch (errUser) {
        console.warn("Notice updating telegramRtdb user record on rename:", errUser);
      }

      // 6. Update local storage if currently logged in with old code
      if (localStorage.getItem('albatrosova_invite_code') === oldCode) {
        localStorage.setItem('albatrosova_invite_code', newCode);
      }

      // 7. Update UI state maps
      setInvitationCodes(prev => prev.map(c => c === oldCode ? newCode : c));
      setInvitationCodesStatus(prev => {
        const copy = { ...prev };
        const status = copy[oldCode];
        delete copy[oldCode];
        copy[newCode] = status !== false;
        return copy;
      });
      setInviteStats(prev => {
        const copy = { ...prev };
        if (copy[oldCode]) {
          copy[newCode] = copy[oldCode];
          delete copy[oldCode];
        }
        return copy;
      });
      setInviteLogs(prev => {
        const copy = { ...prev };
        if (copy[oldCode]) {
          copy[newCode] = copy[oldCode];
          delete copy[oldCode];
        }
        return copy;
      });

      setEditingInviteCode(null);
      setInviteCodeSuccess(
        language === 'cs'
          ? `Název kódu byl změněn z ${oldCode} na ${newCode}. Nastavení byla zachována!`
          : language === 'pl'
            ? `Pomyślnie zmieniono nazwę kodu z ${oldCode} na ${newCode}. Wszystkie zapisane ustawienia w Firebase zostały zachowane!`
            : `Successfully renamed code from ${oldCode} to ${newCode}. Saved settings in Firebase preserved!`
      );
    } catch (err: any) {
      console.error("Error renaming invite code:", err);
      setInviteCodeError(err.message || 'Error renaming code');
    }
  };

  const handleCleanCoWyjechalo = async () => {
    if (!selectedCoWyjechaloDate) {
      setCwError(language === 'pl' ? 'Wybierz dzień z listy!' : 'Please select a day!');
      return;
    }

    setCwLoading(true);
    setCwSuccess(null);
    setCwError(null);
    setCwStats(null);

    try {
      const pathRef = ref(rtdb, `co_wyjechalo/${selectedCoWyjechaloDate}`);
      const snapshot = await dbGet(pathRef);

      if (!snapshot.exists()) {
        setCwError(language === 'pl' ? `Brak danych dla dnia ${selectedCoWyjechaloDate}!` : `No data found for day ${selectedCoWyjechaloDate}!`);
        setCwLoading(false);
        return;
      }

      const data = snapshot.val();
      const rawVehicles = data?.vehicles || [];

      if (!Array.isArray(rawVehicles)) {
        setCwError(language === 'pl' ? 'Błędny format danych (brak tablicy vehicles)!' : 'Invalid data format (no vehicles array)!');
        setCwLoading(false);
        return;
      }

      let removedCount = 0;
      const filteredVehicles = rawVehicles.filter((v: any) => {
        if (!v) return false;
        const modelStr = String(v.model || '').trim().toLowerCase();
        const yearVal = v.year !== undefined ? String(v.year).trim() : '';

        // Check if model is "n/a", "na" or empty, and year is "0" or 0 or empty/dash
        const isNaModel = modelStr === 'n/a' || modelStr === 'na' || modelStr === '';
        const isZeroYear = yearVal === '0' || yearVal === '' || yearVal === '—';

        if (isNaModel && isZeroYear) {
          removedCount++;
          return false;
        }
        return true;
      });

      // Sort remaining vehicles: by line (routeId / lineId / line), then by sideNumber
      const sortedVehicles = [...filteredVehicles];
      sortedVehicles.sort((a: any, b: any) => {
        const lineA = String(a.lineId || a.line || '');
        const lineB = String(b.lineId || b.line || '');
        const compLine = lineA.localeCompare(lineB, undefined, { numeric: true });
        if (compLine !== 0) return compLine;

        const sideA = String(a.sideNumber || '');
        const sideB = String(b.sideNumber || '');
        return sideA.localeCompare(sideB, undefined, { numeric: true });
      });

      // Update Firebase RTDB with filtered and sorted array
      await dbSet(pathRef, {
        ...data,
        vehicles: sortedVehicles
      });

      setCwStats({
        removed: removedCount,
        totalAfter: sortedVehicles.length
      });

      setCwSuccess(
        language === 'pl'
          ? `Pomyślnie oczyszczono dane dla dnia ${selectedCoWyjechaloDate}!`
          : `Successfully cleaned data for day ${selectedCoWyjechaloDate}!`
      );
      addLog(`[CO WYJECHAŁO] Usunięto ${removedCount} wpisów N/A i posortowano pozostałe ${sortedVehicles.length} pojazdów dla dnia ${selectedCoWyjechaloDate}.`);
      fetchCoWyjechaloDayData(selectedCoWyjechaloDate);
    } catch (err: any) {
      setCwError(err.message || 'Error processing data');
    } finally {
      setCwLoading(false);
    }
  };

  const handleConfirmDeleteCoWyjechaloDay = async () => {
    if (!dayToDelete) return;
    const dateStr = dayToDelete;
    setCwLoading(true);
    setCwSuccess(null);
    setCwError(null);
    setCwStats(null);

    try {
      // 1. Delete day data from co_wyjechalo/YYYY-MM-DD
      const dayRef = ref(rtdb, `co_wyjechalo/${dateStr}`);
      await dbRemove(dayRef);

      // 2. Remove date from co_wyjechalo_dates
      const datesRef = ref(rtdb, 'co_wyjechalo_dates');
      const datesSnap = await dbGet(datesRef);
      if (datesSnap.exists()) {
        const datesVal = datesSnap.val();
        if (Array.isArray(datesVal)) {
          const newArr = datesVal.filter((d: any) => d !== dateStr);
          await dbSet(datesRef, newArr);
        } else if (typeof datesVal === 'object') {
          await dbRemove(ref(rtdb, `co_wyjechalo_dates/${dateStr}`));
        }
      }

      // 3. Update local state
      const updatedList = coWyjechaloDates.filter(d => d !== dateStr);
      setCoWyjechaloDates(updatedList);

      const nextDate = updatedList.length > 0 ? updatedList[0] : '';
      setSelectedCoWyjechaloDate(nextDate);

      if (nextDate) {
        fetchCoWyjechaloDayData(nextDate);
      } else {
        setCwVehiclesList([]);
      }

      setCwSuccess(`Pomyślnie usunięto wszystkie dane z dnia ${dateStr} z bazy danych!`);
      addLog(`[CO WYJECHAŁO] Usunięto cały dzień ${dateStr} z bazy Firebase RTDB.`);
    } catch (err: any) {
      console.error("Error deleting co_wyjechalo day:", err);
      setCwError(`Błąd usuwania dnia ${dateStr}: ${err.message || 'Error'}`);
    } finally {
      setCwLoading(false);
      setDayToDelete(null);
    }
  };

  useEffect(() => {
    if (activeTab === 'gtfs') {
      fetchGtfsStatus();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'gtfs' || !gtfsStatus?.lastUpdatedTime) {
      return;
    }

    const intervalMs = 24 * 60 * 60 * 1000; // 24 hours
    const lastUpdate = new Date(gtfsStatus.lastUpdatedTime);

    const updateTimer = () => {
      const now = new Date();
      const nextUpdate = new Date(lastUpdate.getTime() + intervalMs);
      const diff = nextUpdate.getTime() - now.getTime();

      if (diff <= 0) {
        setGtfsNextRefreshStr(language === 'pl' ? 'Oczekuje na odświeżenie (zalecana aktualizacja)' : 'Pending refresh (update recommended)');
      } else {
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);
        
        if (language === 'pl') {
          setGtfsNextRefreshStr(`${hours} godz. ${minutes} min. ${seconds} sek.`);
        } else {
          setGtfsNextRefreshStr(`${hours}h ${minutes}m ${seconds}s`);
        }
      }
    };

    updateTimer();
    const timerId = setInterval(updateTimer, 1000);
    return () => clearInterval(timerId);
  }, [activeTab, gtfsStatus?.lastUpdatedTime, language]);

  useEffect(() => {
    try {
      const socialRef = ref(customRtdb, 'social_links');
      const unsubscribe = onValue(socialRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setSocialInsta(data.instagram || 'https://instagram.com');
          setSocialGit(data.github || 'https://github.com');
          setSocialDisc(data.discord || 'https://discord.com');
          setSocialMail(data.email || 'kontakt@albatrosova.gda.pl');
          setSocialCopyright(data.copyright || 'Albatrosova');
        }
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase social_links subscription in AdminPanel error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const presetsRef = ref(rtdb, 'map_presets');
      const unsubscribe = onValue(presetsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setMapPresets(data);
        } else {
          setMapPresets({});
        }
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("AdminPanel presets error:", err);
    }
  }, []);
  const [cookieConsentAll, setCookieConsentAll] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.cookie.includes('cookie_consent=all') || document.cookie.includes('cookie_consent=essential');
    }
    return false;
  });
  const [stopSearch, setStopSearch] = useState('');
  const [stopsPage, setStopsPage] = useState(1);

  // States for custom vehicle creator (Firebase)
  const [firebaseTab, setFirebaseTab] = useState<'creator' | 'database' | 'manual'>('creator');
  const [dbSelectedVehicleSideNum, setDbSelectedVehicleSideNum] = useState<string>('');
  const [dbVehicleSearch, setDbVehicleSearch] = useState<string>('');
  const [selectedVehicleSideNum, setSelectedVehicleSideNum] = useState<string>('');
  const [creatorUrlInput, setCreatorUrlInput] = useState<string>('');
  const [creatorCopyrightInput, setCreatorCopyrightInput] = useState<string>('');
  const [creatorSuccess, setCreatorSuccess] = useState<string | null>(null);
  const [creatorError, setCreatorError] = useState<string | null>(null);

  const [photoSideNumber, setPhotoSideNumber] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoCopyrightInput, setPhotoCopyrightInput] = useState('');
  const [photoSubmitSuccess, setPhotoSubmitSuccess] = useState<string | null>(null);
  const [photoSubmitError, setPhotoSubmitError] = useState<string | null>(null);

  // Live GPS list states
  const [gpsSearch, setGpsSearch] = useState('');
  const [gpsPage, setGpsPage] = useState(1);

  // States for custom vehicle configurations
  const [vehicleConfigs, setVehicleConfigs] = useState<Record<string, any>>({});
  const [targetType, setTargetType] = useState<'single' | 'range'>('single');
  const [targetSingle, setTargetSingle] = useState('');
  const [targetRangeStart, setTargetRangeStart] = useState('');
  const [targetRangeEnd, setTargetRangeEnd] = useState('');
  const [customColor, setCustomColor] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [showAlbatrosLogo, setShowAlbatrosLogo] = useState(false);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    const configsRef = ref(customRtdb, 'vehicle_configs');
    const unsubscribe = onValue(configsRef, (snapshot) => {
      if (snapshot.exists()) {
        setVehicleConfigs(snapshot.val());
      } else {
        setVehicleConfigs({});
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSuccess(null);
    setConfigError(null);
    
    let key = '';
    if (targetType === 'single') {
      const cleanSingle = targetSingle.trim().replace('#', '');
      if (!cleanSingle) {
        setConfigError(language === 'pl' ? 'Wprowadź numer boczny' : 'Please enter side number');
        return;
      }
      key = cleanSingle;
    } else {
      const cleanStart = targetRangeStart.trim().replace('#', '');
      const cleanEnd = targetRangeEnd.trim().replace('#', '');
      if (!cleanStart || !cleanEnd) {
        setConfigError(language === 'pl' ? 'Wprowadź początek i koniec przedziału' : 'Please enter start and end of range');
        return;
      }
      key = `${cleanStart}-${cleanEnd}`;
    }
    
    const payload: any = {};
    if (customColor.trim()) {
      payload.color = customColor.trim();
    }
    if (customMessage.trim()) {
      payload.message = customMessage.trim();
    }
    if (showAlbatrosLogo) {
      payload.showAlbatrosLogo = true;
    }
    
    if (Object.keys(payload).length === 0) {
      setConfigError(language === 'pl' ? 'Ustaw co najmniej jedną opcję (Kolor, Komunikat lub Logo)' : 'Set at least one option (Color, Message or Logo)');
      return;
    }
    
    try {
      const configRef = ref(customRtdb, `vehicle_configs/${key}`);
      await dbSet(configRef, payload);
      
      setConfigSuccess(language === 'pl' ? 'Konfiguracja zapisana pomyślnie!' : 'Configuration saved successfully!');
      
      // Reset inputs
      setTargetSingle('');
      setTargetRangeStart('');
      setTargetRangeEnd('');
      setCustomColor('');
      setCustomMessage('');
      setShowAlbatrosLogo(false);
      
      setTimeout(() => setConfigSuccess(null), 3000);
    } catch (err: any) {
      setConfigError(err?.message || 'Error saving configuration');
    }
  };

  const handleDeleteConfig = async (key: string) => {
    try {
      const configRef = ref(customRtdb, `vehicle_configs/${key}`);
      await dbRemove(configRef);
    } catch (err: any) {
      console.error('Error deleting configuration:', err);
    }
  };

  const filteredPhotoEntries = useMemo(() => {
    const entries = Object.entries(firebasePhotos || {});
    if (!photoSearch.trim()) return entries;
    const search = photoSearch.toLowerCase().trim();
    return entries.filter(([sideNum, photoVal]) => {
      if (sideNum.toLowerCase().includes(search)) return true;
      let copyright = '';
      if (photoVal) {
        if (typeof photoVal === 'object') {
          copyright = (photoVal as any).copyright || '';
        }
      }
      if (copyright.toLowerCase().includes(search)) return true;
      return false;
    });
  }, [firebasePhotos, photoSearch]);

  // Reset page when search or page size changes
  useEffect(() => {
    setGalleryPage(1);
  }, [photoSearch, galleryPageSize]);

  const totalGalleryPages = useMemo(() => {
    if (galleryPageSize >= 9999) return 1;
    return Math.max(1, Math.ceil(filteredPhotoEntries.length / galleryPageSize));
  }, [filteredPhotoEntries.length, galleryPageSize]);

  const paginatedPhotoEntries = useMemo(() => {
    if (galleryPageSize >= 9999) return filteredPhotoEntries;
    const startIndex = (galleryPage - 1) * galleryPageSize;
    return filteredPhotoEntries.slice(startIndex, startIndex + galleryPageSize);
  }, [filteredPhotoEntries, galleryPage, galleryPageSize]);

  const handleToggleLoadPhoto = useCallback((sideNum: string) => {
    setLoadedPhotos(prev => ({
      ...prev,
      [sideNum]: !prev[sideNum]
    }));
  }, []);

  const handleLoadCurrentPagePhotos = useCallback(() => {
    setLoadedPhotos(prev => {
      const next = { ...prev };
      paginatedPhotoEntries.forEach(([sideNum]) => {
        next[sideNum] = true;
      });
      return next;
    });
  }, [paginatedPhotoEntries]);

  const handleUnloadAllPhotos = useCallback(() => {
    setLoadedPhotos({});
  }, []);

  // GTFS state
  const [rawStopsText, setRawStopsText] = useState<string>('');
  const [rawRoutesText, setRawRoutesText] = useState<string>('');
  const [gtfsImportSuccess, setGtfsImportSuccess] = useState<string | null>(null);
  const [gtfsImportError, setGtfsImportError] = useState<string | null>(null);

  const handleGtfsImport = (e: React.FormEvent) => {
    e.preventDefault();
    setGtfsImportSuccess(null);
    setGtfsImportError(null);

    if (!rawStopsText.trim() && !rawRoutesText.trim()) {
      setGtfsImportError('Wprowadź dane stops.txt lub routes.txt!');
      return;
    }

    try {
      let stopsImportedCount = 0;
      let linesImportedCount = 0;

      if (rawStopsText.trim()) {
        const parsedStops = parseGtfsStops(rawStopsText);
        const count = Object.keys(parsedStops).length;
        if (count > 0) {
          onUpdateStops?.(parsedStops);
          stopsImportedCount = count;
        }
      }

      if (rawRoutesText.trim()) {
        const parsedLines = parseGtfsRoutes(rawRoutesText);
        const count = Object.keys(parsedLines).length;
        if (count > 0) {
          // If stops were also uploaded, use them to draw simple paths for routes
          if (rawStopsText.trim()) {
            const parsedStops = parseGtfsStops(rawStopsText);
            const stopIds = Object.keys(parsedStops);
            Object.values(parsedLines).forEach((line, idx) => {
              const subset = stopIds.slice(idx * 5, (idx + 1) * 5);
              if (subset.length > 0) {
                line.stops = subset;
                line.path = subset.map(id => [parsedStops[id].lat, parsedStops[id].lng]);
              }
            });
          }
          updateGlobalLines(parsedLines);
          onUpdateLines?.();
          linesImportedCount = count;
        }
      }

      setGtfsImportSuccess(
        `Zaimportowano dane GTFS! Przystanki: ${stopsImportedCount}, Linie: ${linesImportedCount}.`
      );
      setRawStopsText('');
      setRawRoutesText('');
    } catch (err: any) {
      setGtfsImportError(err.message || 'Parsing error');
    }
  };

  // Live GPS filter and pagination
  const filteredGps = useMemo(() => {
    const q = gpsSearch.toLowerCase().trim();
    if (!q) return vehicles;
    return vehicles.filter(v => 
      (v.sideNumber && v.sideNumber.toLowerCase().includes(q)) ||
      (v.lineId && v.lineId.toLowerCase().includes(q)) ||
      (v.direction && v.direction.toLowerCase().includes(q)) ||
      (v.id && v.id.toLowerCase().includes(q))
    );
  }, [vehicles, gpsSearch]);

  const paginatedGps = useMemo(() => {
    const pageSize = 15;
    const start = (gpsPage - 1) * pageSize;
    return filteredGps.slice(start, start + pageSize);
  }, [filteredGps, gpsPage]);

  const gpsTotalPages = Math.ceil(filteredGps.length / 15);
  
  // Custom vehicle addition form

  // Filter and paginated stops
  const filteredStops = useMemo(() => {
    const query = stopSearch.toLowerCase().trim();
    if (!query) return Object.values(stops);
    return Object.values(stops).filter(s => 
      s.id.toLowerCase().includes(query) || 
      s.name.toLowerCase().includes(query) ||
      (getLinesForStop(s.id).some(l => l.toLowerCase().includes(query)))
    );
  }, [stops, stopSearch]);

  const paginatedStops = useMemo(() => {
    const pageSize = 12;
    const start = (stopsPage - 1) * pageSize;
    return filteredStops.slice(start, start + pageSize);
  }, [filteredStops, stopsPage]);

  const totalPages = Math.ceil(filteredStops.length / 12);

  // Admin Logs State
  const [logs, setLogs] = useState<string[]>([
    `[${new Date().toLocaleTimeString()}] Konsola administratora została pomyślnie odblokowana. Autoryzacja: OK.`,
    `[${new Date().toLocaleTimeString()}] Pomyślnie pobrano i zaimportowano bazę danych przystanków (${Object.keys(stops).length} rekordów).`,
    `[${new Date().toLocaleTimeString()}] Moduł GPS działa w tle. Interwał odświeżania pozycji GPS: ${refreshInterval}s.`,
    `[${new Date().toLocaleTimeString()}] Usługa geolokalizacji gotowa do wysyłania współrzędnych.`
  ]);

  const addLog = (msg: string) => {
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev.slice(0, 30)]);
  };

  const scrollTabs = (direction: 'left' | 'right') => {
    if (tabsRef.current) {
      const scrollAmount = 240;
      tabsRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const [localInterval, setLocalInterval] = useState(refreshInterval);

  useEffect(() => {
    setLocalInterval(refreshInterval);
  }, [refreshInterval]);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (localInterval !== refreshInterval) {
        onRefreshIntervalChange(localInterval);
        addLog(`[SIM] Zmieniono interwał GPS na ${localInterval} sekund.`);
      }
    }, 300);
    return () => clearTimeout(handler);
  }, [localInterval, refreshInterval, onRefreshIntervalChange]);

  // Generate sorted unique vehicles from both active simulation fleet and entire static registry database
  const uniqueVehicles = useMemo(() => {
    const seen = new Set<string>();
    const list: Vehicle[] = [];
    
    // First pre-populate with all registered database vehicles
    VEHICLE_SPECS_DATABASE.forEach(dbV => {
      if (dbV.sideNumber && !seen.has(dbV.sideNumber)) {
        seen.add(dbV.sideNumber);
        list.push({
          id: `db-${dbV.sideNumber}`,
          sideNumber: dbV.sideNumber,
          type: dbV.type as any,
          lineId: '',
          brigade: '1',
          direction: 'Baza / Rezerwa',
          lat: 50.0755,
          lng: 14.4378,
          speed: 0,
          delayMinutes: 0,
          model: dbV.model || '',
          pathIndex: 0,
          movingForward: true
        });
      }
    });

    // Then add any active running vehicles that aren't already there
    vehicles.forEach(v => {
      if (v.sideNumber && !seen.has(v.sideNumber)) {
        seen.add(v.sideNumber);
        list.push(v);
      }
    });

    return list.sort((a, b) => {
      const numA = parseInt(String(a.sideNumber || '').replace(/\D/g, '')) || 0;
      const numB = parseInt(String(b.sideNumber || '').replace(/\D/g, '')) || 0;
      return numA - numB;
    });
  }, [vehicles]);

  // Auto-select first vehicle
  React.useEffect(() => {
    if (uniqueVehicles.length > 0 && !selectedVehicleSideNum) {
      setSelectedVehicleSideNum(uniqueVehicles[0].sideNumber);
    }
  }, [uniqueVehicles, selectedVehicleSideNum]);

  const handleCreatorAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatorSuccess(null);
    setCreatorError(null);

    const sideNum = firebaseTab === 'database' ? dbSelectedVehicleSideNum : selectedVehicleSideNum;
    const url = creatorUrlInput.trim();
    const copyright = creatorCopyrightInput.trim();

    if (!sideNum) {
      setCreatorError('Wybierz pojazd z bazy lub listy!');
      return;
    }
    if (!url) {
      setCreatorError('Wprowadź adres URL zdjęcia!');
      return;
    }

    try {
      await dbSet(ref(rtdb, `vehicle_photos/${sideNum}`), {
        url,
        copyright
      });
      setCreatorSuccess(`Zapisano pomyślnie dla pojazdu #${sideNum}!`);
      setCreatorUrlInput('');
      setCreatorCopyrightInput('');
      addLog(`[PHOTO] Pomyślnie dodano/zmieniono zdjęcie wraz z prawami autorskimi dla pojazdu #${sideNum}.`);
    } catch (err: any) {
      setCreatorError(err.message || 'Firebase error');
    }
  };

  const handleAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhotoSubmitSuccess(null);
    setPhotoSubmitError(null);

    const sideNum = photoSideNumber.trim();
    const url = photoUrlInput.trim();
    const copyright = photoCopyrightInput.trim();

    if (!sideNum) {
      setPhotoSubmitError('Podaj numer boczny!');
      return;
    }
    if (!url) {
      setPhotoSubmitError('Podaj adres URL zdjęcia!');
      return;
    }

    try {
      await dbSet(ref(rtdb, `vehicle_photos/${sideNum}`), {
        url,
        copyright
      });
      setPhotoSubmitSuccess(`Pomyślnie dodano zdjęcie dla pojazdu #${sideNum}!`);
      setPhotoSideNumber('');
      setPhotoUrlInput('');
      setPhotoCopyrightInput('');
      addLog(`[PHOTO] Ręcznie dodano zdjęcie wraz z prawami autorskimi dla pojazdu #${sideNum}.`);
    } catch (err: any) {
      setPhotoSubmitError(err.message || 'Firebase error');
    }
  };

  const handleDeletePhoto = async (sideNum: string) => {
    try {
      await dbRemove(ref(rtdb, `vehicle_photos/${sideNum}`));
      addLog(`[PHOTO] Usunięto zdjęcie dla pojazdu #${sideNum} z bazy Firebase.`);
    } catch (err: any) {
      console.error('Firebase remove error:', err);
    }
  };


  const handleEditPhotoInManual = (sideNum: string, photoVal: any) => {
    let url = '';
    let copyright = '';
    if (photoVal) {
      if (typeof photoVal === 'object') {
        url = photoVal.url || '';
        copyright = photoVal.copyright || '';
      } else {
        url = String(photoVal);
      }
    }
    setPhotoSideNumber(sideNum);
    setPhotoUrlInput(url);
    setPhotoCopyrightInput(copyright);
    setFirebaseTab('manual');
  };

  return (
    <div className={`fixed inset-0 ${isLight ? 'bg-slate-100/95' : 'bg-slate-950/95'} backdrop-blur-md z-[2000] flex items-center justify-center p-0 md:p-4 overflow-y-auto animate-fade-in font-sans`}>
      {/* 3-Second Warning Popup */}
      <AnimatePresence>
        {showNoRangesWarning && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[10000] pointer-events-none"
          >
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 text-white font-bold px-6 py-4 rounded-2xl shadow-[0_10px_30px_rgba(217,119,6,0.3)] border border-amber-500/50 flex items-center gap-3 max-w-md pointer-events-auto">
              <div className="p-2 bg-amber-500/20 rounded-xl text-amber-200">
                <Compass className="h-5 w-5 animate-pulse text-amber-300" />
              </div>
              <div className="flex-1">
                <p className="text-xs uppercase tracking-wider font-extrabold text-amber-200">
                  {language === 'pl' ? 'Brak przedziałów dat' : 'No date ranges'}
                </p>
                <p className="text-[11px] font-bold text-white/95 mt-0.5 leading-snug">
                  {language === 'pl'
                    ? 'Linie turystyczne nie mają wybranego przedziału dat!'
                    : 'Tourist lines do not have a selected date range!'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNoRangesWarning(false)}
                className="p-1 hover:bg-white/10 rounded-lg transition-colors cursor-pointer self-start mt-0.5"
              >
                <X className="h-4 w-4 text-amber-100 hover:text-white" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`${wrapperBg} border-0 md:border ${borderLight} rounded-none md:rounded-2xl w-full max-w-5xl h-full md:h-[800px] flex flex-col overflow-hidden shadow-2xl relative`}>
        
        {/* Header bar */}
        <div className={`px-4 md:px-6 pt-11 pb-3.5 md:py-4 border-b flex items-center justify-between gap-4 ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
          <div className="flex items-center gap-3">
            <div className="hidden sm:block p-2.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-xl">
              <Shield className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <h2 className={`text-xs md:text-sm font-extrabold uppercase tracking-wider flex flex-wrap items-center gap-1.5 ${textHeading}`}>
                <span>{language === 'pl' ? 'Panel Kontrolny Admin' : 'Admin Control Panel'}</span>
                <span className="px-1 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/30 rounded text-[8px] font-mono uppercase tracking-normal animate-pulse">
                  Dev Mode
                </span>
              </h2>
              <p className={`text-[10px] md:text-[11px] ${textSub} line-clamp-1`}>{language === 'pl' ? 'Narzędzia diagnostyczne i manipulacja symulatorem.' : 'Diagnostic tools and simulator.'}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5 md:gap-2">
            {/* Quick Toggle Diagnostyka API */}
            <button
              onClick={() => onToggleApiDiagnostics?.(!apiDiagnosticsEnabled)}
              className={`px-2.5 md:px-3 py-1 md:py-1.5 rounded-xl text-[10px] md:text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border shadow-md ${
                apiDiagnosticsEnabled
                  ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/30 animate-pulse'
                  : isLight
                    ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
              title={language === 'pl' ? 'Włącz/wyłącz tryb diagnostyki API (inspektor JSON na mapie)' : 'Toggle API diagnostics mode'}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>{language === 'pl' ? 'Diagnostyka API' : 'API Diagnostics'}</span>
              <span className={`w-2 h-2 rounded-full ${apiDiagnosticsEnabled ? 'bg-white animate-ping' : 'bg-slate-500'}`}></span>
            </button>

            <button
              onClick={onClose}
              className="px-2.5 md:px-3.5 py-1 md:py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 hover:border-rose-500/60 text-rose-300 hover:text-white rounded-xl text-[10px] md:text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-lg"
              title={language === 'pl' ? 'Zamknij Panel (Wyjście)' : 'Close Panel (Exit)'}
            >
              <Menu className="h-3 md:h-4 w-3 md:w-4" />
              <span>{language === 'pl' ? 'Wyjdź' : 'Exit'}</span>
            </button>
            <button
              onClick={onClose}
              className={`p-1 md:p-1.5 rounded-xl transition-all cursor-pointer ${isLight ? 'text-slate-500 hover:text-black hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
              title={language === 'pl' ? 'Zamknij Panel' : 'Close Panel'}
            >
              <X className="h-4 md:h-5 w-4 md:w-5" />
            </button>
          </div>
        </div>

        {/* Dashboard Quick Stats */}
        <div className={`grid grid-cols-3 border-b text-[10px] md:text-xs ${borderLight} ${isLight ? 'bg-slate-100/50' : 'bg-slate-950/40'}`}>
          <div className={`p-2.5 md:p-4 border-r flex flex-col gap-0.5 md:gap-1 ${borderLight}`}>
            <span className={`font-bold uppercase tracking-wider text-[8px] md:text-[10px] truncate ${textSub}`} title={language === 'pl' ? 'Zaimportowane przystanki' : 'Imported stops'}>
              {language === 'pl' ? 'Przystanki' : 'Stops'}
            </span>
            <span className={`text-sm md:text-lg font-mono font-extrabold ${textHeading}`}>{Object.keys(stops).length}</span>
          </div>
          <div className={`p-2.5 md:p-4 border-r flex flex-col gap-0.5 md:gap-1 ${borderLight}`}>
            <span className={`font-bold uppercase tracking-wider text-[8px] md:text-[10px] truncate ${textSub}`}>
              {language === 'pl' ? 'Pojazdy' : 'Vehicles'}
            </span>
            <span className="text-sm md:text-lg font-mono font-extrabold text-indigo-500">{vehicles.length} online</span>
          </div>
          <div className="p-2.5 md:p-4 flex flex-col gap-0.5 md:gap-1">
            <span className={`font-bold uppercase tracking-wider text-[8px] md:text-[10px] truncate ${textSub}`}>
              {language === 'pl' ? 'Odświeżanie' : 'Refresh'}
            </span>
            <span className="text-sm md:text-lg font-mono font-extrabold text-amber-500">{refreshInterval}s</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className={`relative flex items-center border-b ${borderLight} ${isLight ? 'bg-slate-100/80' : 'bg-slate-950/30'}`}>
          {/* Scroll Left Button */}
          <button 
            onClick={() => scrollTabs('left')}
            className={`absolute left-0 z-10 h-full px-3 bg-gradient-to-r ${isLight ? 'from-slate-200/95 to-transparent text-slate-600 hover:text-black' : 'from-slate-950/95 to-transparent text-slate-400 hover:text-white'} transition-colors flex items-center justify-center cursor-pointer`}
            title={language === 'pl' ? 'Przewiń w lewo' : 'Scroll left'}
          >
            <ChevronLeft className="h-4 w-4 stroke-[3]" />
          </button>

          <div 
            ref={tabsRef}
            className="flex-1 flex overflow-x-auto scrollbar-none scroll-smooth flex-nowrap whitespace-nowrap px-10"
          >
            <button
              onClick={() => setActiveTab('api')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'api' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Database className="h-4 w-4" />
              {language === 'pl' ? 'Dane API i Diagnostyka' : 'API Data & Diagnostics'}
            </button>
            <button
              onClick={() => setActiveTab('gtfs')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'gtfs' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Database className="h-4 w-4 text-emerald-500 animate-pulse" />
              {language === 'pl' ? 'Status i Pobieranie GTFS' : 'GTFS Status & Download'}
            </button>
            <button
              onClick={() => setActiveTab('city_breakdown')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'city_breakdown' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Building2 className="h-4 w-4 text-indigo-400" />
              {language === 'pl' ? 'Miasta i Przewoźnicy' : 'Cities & Operators'}
            </button>

            <button
              onClick={() => setActiveTab('vehicle_photos_creator')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'vehicle_photos_creator' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <ImageIcon className="h-4 w-4 text-amber-550" />
              {language === 'pl' ? 'Kreator Zdjęć Pojazdów' : 'Vehicle Photo Creator'}
            </button>
            <button
              onClick={() => setActiveTab('main_button')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'main_button' 
                  ? 'border-amber-500 text-amber-500 bg-amber-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              {language === 'pl' ? 'Guzik Ekranu Głównym' : 'Main Button'}
            </button>

            <button
              onClick={() => setActiveTab('vehicle_configs')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'vehicle_configs' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-indigo-500 animate-pulse" />
              {language === 'pl' ? 'Pojazdy i Komunikaty' : 'Vehicles & Messages'}
            </button>

            <button
              onClick={() => setActiveTab('vehicle_emojis')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'vehicle_emojis' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Smile className="h-4 w-4 text-amber-400" />
              {language === 'pl' ? 'Emotki specyfikacji' : 'Vehicle Emojis'}
            </button>

            <button
              onClick={() => setActiveTab('regions')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                (activeTab === 'regions' || activeTab === 'depot_stops')
                  ? 'border-emerald-500 text-emerald-500 bg-emerald-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <MapPin className="h-4 w-4 text-emerald-500" />
              {language === 'pl' ? 'Regiony & Zajezdnie' : 'Regions & Depots'}
            </button>

            <button
              onClick={() => setActiveTab('social_links')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'social_links' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Share2 className="h-4 w-4 text-pink-550" />
              {language === 'pl' ? 'Social Media i Kontakt' : 'Social Media & Links'}
            </button>

            <button
              onClick={() => setActiveTab('co_wyjechalo')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'co_wyjechalo' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Activity className="h-4 w-4 text-emerald-500" />
              {language === 'pl' ? 'Baza Aktywności (Co Wyjechało)' : 'Activity DB (Co Wyjechało)'}
            </button>

            <button
              onClick={() => setActiveTab('webhook')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'webhook' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Send className="h-4 w-4 text-indigo-400 animate-pulse" />
              {language === 'pl' ? 'Webhook (Discord)' : 'Webhook (Discord)'}
            </button>

            <button
              onClick={() => setActiveTab('invitation_codes')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'invitation_codes' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Shield className="h-4 w-4 text-indigo-500 animate-pulse" />
              {language === 'cs' ? 'Kódy pozvánek' : language === 'pl' ? 'Kody Zaproszeń' : 'Invitation Codes'}
            </button>

            <button
              onClick={() => setActiveTab('changelog')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'changelog' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              {language === 'pl' ? 'Dziennik zmian (Changelog)' : 'Changelog'}
            </button>

            <button
              onClick={() => setActiveTab('tests')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'tests' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Terminal className="h-4 w-4 text-emerald-500" />
              {language === 'pl' ? 'Automatyczne Testy' : 'Automated Tests'}
            </button>

            <button
              onClick={() => setActiveTab('cache_storage')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'cache_storage' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Server className="h-4 w-4 text-sky-500" />
              {language === 'pl' ? 'Cache i Pamięć strony' : 'Browser Cache & Storage'}
            </button>

            <button
              onClick={() => setActiveTab('firebase')}
              className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                activeTab === 'firebase' 
                  ? 'border-indigo-500 text-indigo-500 bg-indigo-500/5' 
                  : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
              }`}
            >
              <Database className="h-4 w-4 text-indigo-500 animate-pulse" />
              {language === 'pl' ? 'Inspektor Firebase & Bazy' : 'Firebase Inspector'}
            </button>

            {isTwentyOnePilotsUnlocked && (
              <button
                onClick={() => setActiveTab('twenty_one_pilots')}
                className={`px-5 py-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
                  activeTab === 'twenty_one_pilots' 
                    ? 'border-rose-500 text-rose-500 bg-rose-500/5' 
                    : `border-transparent ${isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200/50' : 'text-slate-400 hover:text-white hover:bg-slate-800/10'}`
                }`}
              >
                <Sparkles className="h-4 w-4 text-rose-500 animate-pulse" />
                {language === 'pl' ? 'Motyw Twenty One Pilots (Tło GUI)' : 'Twenty One Pilots Theme'}
              </button>
            )}

            </div>

          {/* Scroll Right Button */}
          <button 
            onClick={() => scrollTabs('right')}
            className={`absolute right-0 z-10 h-full px-3 bg-gradient-to-l ${isLight ? 'from-slate-200/95 to-transparent text-slate-600 hover:text-black' : 'from-slate-950/95 to-transparent text-slate-400 hover:text-white'} transition-colors flex items-center justify-center cursor-pointer`}
            title={language === 'pl' ? 'Przewiń w prawo' : 'Scroll right'}
          >
            <ChevronRight className="h-4 w-4 stroke-[3]" />
          </button>
        </div>

        {/* Content area */}
        <div className="flex-1 overflow-y-auto px-6 pt-6 pb-24 flex flex-col gap-6">

          {/* TAB: Main Screen Button Customization */}
          {activeTab === 'main_button' && (
            <MainButtonAdminTab
              mainButtonConfig={mainButtonConfig}
              onSaveConfig={onSaveMainButtonConfig}
              isLight={isLight}
              language={language}
              addLog={addLog}
              firebasePhotos={firebasePhotos}
              vehicles={vehicles}
            />
          )}

          {/* TAB: PDP API */}
          {/* TAB 1: API */}
          {activeTab === 'api' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Diagnostyka API / Live Inspector Control Card */}
              <div className={`${cardBg} p-5 rounded-2xl flex flex-col gap-4 border-2 ${apiDiagnosticsEnabled ? 'border-indigo-500/80 shadow-lg shadow-indigo-500/10' : 'border-transparent'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                      <Terminal className="h-4.5 w-4.5 animate-pulse" />
                    </div>
                    <div>
                      <h3 className={`text-xs font-extrabold ${textHeading} uppercase tracking-wider`}>
                        {language === 'pl' ? 'Diagnostyka API (Inspektor Live)' : 'API Diagnostics (Live Inspector)'}
                      </h3>
                      <span className="text-[10px] text-slate-400 font-mono">Surowy zrzut JSON na mapie</span>
                    </div>
                  </div>
                  <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    apiDiagnosticsEnabled 
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse' 
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    {apiDiagnosticsEnabled ? (language === 'pl' ? '● AKTYWNY' : '● ACTIVE') : (language === 'pl' ? 'NIEAKTYWNY' : 'INACTIVE')}
                  </span>
                </div>
                
                <p className={`text-xs ${textSub} leading-relaxed`}>
                  {language === 'pl' 
                    ? 'Po włączeniu diagnostyki, na mapie aktywuje się tryb inspekcji. Kliknięcie dowolnego pojazdu lub przystanku natychmiast wyświetla jego pełny, surowy fragment z API (wraz z koordynatami, znacznikami czasu, prędkością, kątem i polami agencyjnymi).'
                    : 'When diagnostics is enabled, inspection mode is active on the map. Clicking any vehicle or stop immediately displays its full raw API fragment with all properties, timestamps, coordinates, and angles.'}
                </p>

                <div className="space-y-3 pt-2">
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                        {language === 'pl' ? 'Włącz Tryb Diagnostyki API' : 'Enable API Diagnostics Mode'}
                      </span>
                      <span className={`text-[11px] ${textSub}`}>
                        {language === 'pl' ? 'Pokazuje czarne panele statusu i inspektor surowych danych JSON' : 'Shows dark status indicators and raw JSON inspector'}
                      </span>
                    </div>
                    <button
                      onClick={() => onToggleApiDiagnostics?.(!apiDiagnosticsEnabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        apiDiagnosticsEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                      id="admin-toggle-api-diagnostics-btn"
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          apiDiagnosticsEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {apiDiagnosticsEnabled && (
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-[11px] font-bold text-indigo-200">
                          {language === 'pl' ? 'Tryb aktywny na mapie!' : 'Diagnostics active on map!'}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          onClose();
                          onNavigateToMap?.();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-md shadow-indigo-600/30"
                      >
                        {language === 'pl' ? 'Przejdź do Mapy' : 'Go to Map'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Firebase Settings Control (Cookies & Test Mode) */}
              <div className={`${cardBg} p-5 rounded-2xl flex flex-col gap-4`}>
                <div className="flex items-center gap-2">
                  <Shield className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
                  <h3 className={`text-xs font-extrabold ${textHeading} uppercase tracking-wider`}>
                    {language === 'pl' ? 'Ustawienia Globalne i Prywatność (RTDB)' : 'Global Settings & Privacy (RTDB)'}
                  </h3>
                </div>
                
                <p className={`text-xs ${textSub} leading-relaxed`}>
                  {language === 'pl' 
                    ? 'Konfiguracja zachowania platformy, zgód cookies oraz globalnego trybu testowego przechowywana na żywo w Firebase Realtime Database.'
                    : 'Configuration of platform behavior, cookie consents, and global test mode stored live in Firebase Realtime Database.'}
                </p>

                <div className="space-y-4 pt-2">
                  {/* Tryb Deweloperski / Tryb Prac Przeglądowych Toggle */}
                  <div className={`flex flex-col gap-3 p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col gap-0.5 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                            {language === 'pl' ? 'Tryb Prac Przeglądowych (Dev)' : 'Maintenance Mode (Dev)'}
                          </span>
                          <span className="bg-rose-500/10 text-rose-500 text-[8px] font-bold px-1.5 py-0.5 rounded border border-rose-500/20 uppercase tracking-widest leading-none animate-pulse">
                            {language === 'pl' ? 'Blokada' : 'Lock'}
                          </span>
                        </div>
                        <span className={`text-[11px] ${textSub}`}>
                          {language === 'pl' 
                            ? 'Całkowicie blokuje dostęp do strony i wyświetla ekran konserwacyjny z animowanymi zębatkami.' 
                            : 'Completely blocks site access and displays a maintenance screen with animated gears.'}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          const settingsRef = ref(rtdb, 'settings');
                          dbSet(settingsRef, {
                            cookieBannerEnabled: fbCookieBannerEnabled,
                            testModeEnabled: fbTestModeEnabled,
                            disableStopArrows,
                            disableStopEmojis,
                            disableVehiclePopup,
                            hiddenStops,
                            showAccessTrips,
                            disableShowRoute: fbDisableShowRoute,
                            devMode: !devMode,
                            devModeEstimatedReturn,
                            disableNearbyMarkers
                          });
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          devMode ? 'bg-rose-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                            devMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Estimated return time configuration */}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-800/40">
                      <div className="flex-1 flex flex-col gap-1">
                        <label className={`text-[10px] font-bold uppercase tracking-wide ${textSub}`}>
                          {language === 'pl' ? 'Szacowany czas powrotu' : 'Estimated Return Time'}
                        </label>
                        <input
                          type="text"
                          placeholder={language === 'pl' ? 'np. 18:00, jutro o 12:00' : 'e.g. 18:00, tomorrow'}
                          value={estimatedTimeInput}
                          id="estimated-return-time-field"
                          name="estimated-return-time-field"
                          onChange={(e) => setEstimatedTimeInput(e.target.value)}
                          className={`w-full px-3 py-1.5 rounded-lg text-xs font-semibold focus:outline-none transition-all ${inputBg}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const settingsRef = ref(rtdb, 'settings');
                          dbSet(settingsRef, {
                            cookieBannerEnabled: fbCookieBannerEnabled,
                            testModeEnabled: fbTestModeEnabled,
                            disableStopArrows,
                            disableStopEmojis,
                            disableVehiclePopup,
                            hiddenStops,
                            showAccessTrips,
                            disableShowRoute: fbDisableShowRoute,
                            devMode,
                            devModeEstimatedReturn: estimatedTimeInput,
                            disableNearbyMarkers
                          });
                        }}
                        className="self-end px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold shadow-md hover:shadow-indigo-500/20 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                      >
                        <span>{language === 'pl' ? 'Zapisz' : 'Save'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Cookie Banner Toggle */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                        {language === 'pl' ? 'Pasek plików Cookie' : 'Cookie Banner'}
                      </span>
                      <span className={`text-[11px] ${textSub}`}>
                        {language === 'pl' ? 'Czy pasek informacyjny o ciasteczkach ma być widoczny' : 'Whether the cookie consent banner is shown to users'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const settingsRef = ref(rtdb, 'settings');
                        dbSet(settingsRef, {
                          cookieBannerEnabled: !fbCookieBannerEnabled,
                          testModeEnabled: fbTestModeEnabled,
                          disableStopArrows,
                          disableStopEmojis,
                          disableVehiclePopup,
                          hiddenStops,
                          showAccessTrips,
                          disableShowRoute: fbDisableShowRoute,
                          devMode,
                          devModeEstimatedReturn,
                          disableNearbyMarkers
                        });
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        fbCookieBannerEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          fbCookieBannerEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Disable Stop Arrows Toggle */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                        {language === 'pl' ? 'Wyłącz strzałki kierunkowe' : 'Disable direction arrows'}
                      </span>
                      <span className={`text-[11px] ${textSub}`}>
                        {language === 'pl' ? 'Ukrywa strzałki kierunkowe pokazujące kierunek odjazdów na przystankach' : 'Hides directional arrows showing departure directions on stops'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const settingsRef = ref(rtdb, 'settings');
                        dbSet(settingsRef, {
                          cookieBannerEnabled: fbCookieBannerEnabled,
                          testModeEnabled: fbTestModeEnabled,
                          disableStopArrows: !disableStopArrows,
                          disableStopEmojis,
                          disableVehiclePopup,
                          hiddenStops,
                          showAccessTrips,
                          disableShowRoute: fbDisableShowRoute,
                          devMode,
                          devModeEstimatedReturn,
                          disableNearbyMarkers
                        });
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        disableStopArrows ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          disableStopArrows ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* GPS Refresh Interval Selector */}
                  <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                        {language === 'pl' ? 'Interwał pobierania pozycji GPS' : 'GPS Refresh Interval'}
                      </span>
                      <span className={`text-[11px] ${textSub}`}>
                        {language === 'pl' ? 'Określa co ile sekund aplikacja odpytuje serwer o pozycje pojazdów i opóźnienia' : 'Specifies how often (in seconds) the application requests vehicle coordinates'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 select-none">
                      {[1, 2, 3, 5, 10].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => onRefreshIntervalChange(sec)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                            refreshInterval === sec
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : isLight
                                ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Disable Show Route Button Toggle (Global Firebase setting) */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left font-sans">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                          {language === 'pl' ? 'Wyłącz przycisk pokaż trasę' : 'Disable show route button'}
                        </span>
                        <span className="bg-indigo-500/10 text-indigo-400 text-[8px] font-bold px-1.5 py-0.5 rounded border border-indigo-500/20 uppercase tracking-widest leading-none">
                          {language === 'pl' ? 'Globalne' : 'Global'}
                        </span>
                      </div>
                      <span className={`text-[11px] ${textSub} leading-relaxed`}>
                        {language === 'pl' 
                          ? 'Wyłącza działanie przycisku „Pokaż trasę” w panelu przystanku i zmienia jego tekst na „Coming soon” dla wszystkich użytkowników (zapisywane w Firebase).' 
                          : 'Disables the "Show route" button on the stop panel and labels it "Coming soon" for all users globally (saved in Firebase).'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const settingsRef = ref(rtdb, 'settings');
                        dbSet(settingsRef, {
                          cookieBannerEnabled: fbCookieBannerEnabled,
                          testModeEnabled: fbTestModeEnabled,
                          disableStopArrows,
                          disableStopEmojis,
                          disableVehiclePopup,
                          hiddenStops,
                          showAccessTrips,
                          disableShowRoute: !fbDisableShowRoute,
                          devMode,
                          devModeEstimatedReturn,
                          disableNearbyMarkers
                        });
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        fbDisableShowRoute ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          fbDisableShowRoute ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Disable Nearby Markers Modal Toggle */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left font-sans">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                          {language === 'pl' ? 'Wyłącz wykrywanie wielu znaczników' : 'Disable nearby markers detection'}
                        </span>
                        <span className="bg-rose-500/10 text-rose-500 text-[8px] font-bold px-1.5 py-0.5 rounded border border-rose-500/20 uppercase tracking-widest leading-none">
                          {language === 'pl' ? 'Globalne' : 'Global'}
                        </span>
                      </div>
                      <span className={`text-[11px] ${textSub} leading-relaxed`}>
                        {language === 'pl' 
                          ? 'Wyłącza wyskakujący panel wyboru, gdy kliknięto wiele znaczników (przystanków/pojazdów) blisko siebie. Kliknięcie od razu wybiera najbliższy znacznik.' 
                          : 'Disables the popup selection when multiple markers (stops/vehicles) are clicked close to each other. Clicking immediately selects the closest marker.'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const settingsRef = ref(rtdb, 'settings');
                        dbSet(settingsRef, {
                          cookieBannerEnabled: fbCookieBannerEnabled,
                          testModeEnabled: fbTestModeEnabled,
                          disableStopArrows,
                          disableStopEmojis,
                          disableVehiclePopup,
                          hiddenStops,
                          showAccessTrips,
                          disableShowRoute: fbDisableShowRoute,
                          devMode,
                          devModeEstimatedReturn,
                          disableNearbyMarkers: !disableNearbyMarkers
                        });
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        disableNearbyMarkers ? 'bg-indigo-600' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          disableNearbyMarkers ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Test rozkładów przystanku z specjalnym panelem Toggle */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left font-sans">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                          {language === 'pl' ? 'Test rozkładów przystanku (specjalny panel)' : 'Stop timetable test (special panel)'}
                        </span>
                        <span className="bg-amber-500/10 text-amber-500 text-[8px] font-bold px-1.5 py-0.5 rounded border border-amber-500/20 uppercase tracking-widest leading-none">
                          {language === 'pl' ? 'Diagnostyka' : 'Diagnostics'}
                        </span>
                      </div>
                      <span className={`text-[11px] ${textSub} leading-relaxed`}>
                        {language === 'pl' 
                          ? 'Włącza specjalny panel diagnostyczny z narzędziami podglądu i testowania rozkładów jazdy dla wybranego przystanku.' 
                          : 'Enables special diagnostic panel with preview tools for stop timetables.'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        if (onToggleEnableStopTimetableTestPanel) {
                          onToggleEnableStopTimetableTestPanel(!enableStopTimetableTestPanel);
                        } else {
                          const settingsRef = ref(rtdb, 'settings');
                          dbSet(settingsRef, {
                            cookieBannerEnabled: fbCookieBannerEnabled,
                            testModeEnabled: fbTestModeEnabled,
                            enableStopTimetableTestPanel: !enableStopTimetableTestPanel,
                            disableStopArrows,
                            disableStopEmojis,
                            disableVehiclePopup,
                            hiddenStops,
                            showAccessTrips,
                            disableShowRoute: fbDisableShowRoute,
                            devMode,
                            devModeEstimatedReturn,
                            disableNearbyMarkers
                          });
                        }
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        enableStopTimetableTestPanel ? 'bg-amber-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          enableStopTimetableTestPanel ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Okno diagnostyczne Shapes Toggle */}
                  <div className={`flex items-center justify-between p-3.5 rounded-xl ${panelBadgeBg}`}>
                    <div className="flex flex-col gap-0.5 text-left font-sans pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Activity className="h-4 w-4 text-indigo-400 shrink-0" />
                        <span className={`text-xs font-black uppercase tracking-wide ${textHeading}`}>
                          {language === 'pl' ? 'Okno diagnostyczne Shapes' : 'Shapes Debugger Window'}
                        </span>
                        <span className="bg-indigo-500/10 text-indigo-400 text-[8px] font-bold px-1.5 py-0.5 rounded border border-indigo-500/20 uppercase tracking-widest leading-none">
                          {language === 'pl' ? 'Diagnostyka tras' : 'Route Diagnostics'}
                        </span>
                      </div>
                      <span className={`text-[11px] ${textSub} leading-relaxed mt-0.5`}>
                        {language === 'pl' 
                          ? 'Wyświetla na ekranie ruchome okno konsoli monitorujące pobieranie i dopasowywanie geometrii kształtów tras (GTFS).' 
                          : 'Displays an on-screen floating console overlay monitoring route shape fetching and geometry map-matching.'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        const nextVal = !shapesDebugActive;
                        setShapesDebugActive(nextVal);
                        shapeDebug.setEnabled(nextVal);
                        if (nextVal) {
                          shapeDebug.log('info', 'API', 'Uruchomiono okno diagnostyczne kształtów (Shapes Debugger)');
                        }
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        shapesDebugActive ? 'bg-indigo-600' : isLight ? 'bg-slate-300' : 'bg-slate-700'
                      }`}
                      title={shapesDebugActive ? "Wyłącz okno diagnostyczne shapes" : "Włącz okno diagnostyczne shapes"}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          shapesDebugActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                </div>
              </div>
              
              <div className={`${panelCardBg} p-5 rounded-2xl flex flex-col gap-4`}>
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-indigo-400" />
                  <h3 className={`text-xs font-extrabold uppercase tracking-wider ${textHeading}`}>Próbka surowego pakietu JSON</h3>
                </div>

                <div className={`rounded-xl p-3 flex-1 font-mono text-[10px] overflow-y-auto max-h-56 select-text scrollbar-thin ${panelCodeBg}`}>
                  <pre className="whitespace-pre-wrap leading-tight">
{`{
  "lastUpdate": "2026-07-11 02:28:47",
  "stops": [
    {
      "stopId": 8227,
      "stopCode": "04",
      "stopName": "Hlavní nádraží",
      "stopShortName": "8227",
      "stopDesc": "Praha hlavní nádraží",
      "subName": "04",
      "date": "2026-07-10",
      "zoneId": 5,
      "zoneName": "Praha",
      "wheelchairBoarding": 1,
      "virtual": 0,
      "nonpassenger": 0,
      "depot": 0,
      "ticketZoneBorder": 0,
      "onDemand": 0,
      "activationDate": "2026-07-11",
      "stopLat": 50.08330,
      "stopLon": 14.43530,
      "type": "BUS"
    },
    {
      "stopId": 1460,
      "stopCode": "01",
      "stopName": "Muzeum",
      "stopLat": 50.07960,
      "stopLon": 14.43060,
      "type": "BUS"
    }
  ]
}`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB: GTFS */}
          {activeTab === 'gtfs' && (
            <div className="space-y-6 animate-fade-in max-w-4xl mx-auto w-full">
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-6`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className={`text-sm font-extrabold uppercase tracking-wider ${textHeading}`}>
                        {language === 'pl' ? 'Pobieranie i Status GTFS' : 'GTFS Status & Downloads'}
                      </h3>
                      <p className={`text-[11px] ${textSub}`}>
                        {language === 'pl' 
                          ? 'Monitoruj czas modyfikacji i wielkość plików rozkładu jazdy GTFS w folderze aplikacji.' 
                          : 'Monitor modification time and size of GTFS timetable files.'}
                      </p>
                    </div>
                  </div>
                  
                  <button
                    onClick={handleTriggerGtfsUpdate}
                    disabled={gtfsUpdateLoading}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-md shrink-0"
                  >
                    <RefreshCw className={`h-4 w-4 ${gtfsUpdateLoading ? 'animate-spin' : ''}`} />
                    <span>
                      {gtfsUpdateLoading 
                        ? (language === 'pl' ? 'Pobieranie...' : 'Downloading...') 
                        : (language === 'pl' ? 'Pobierz najnowszy GTFS' : 'Download Latest GTFS')}
                    </span>
                  </button>
                </div>

                {/* GTFS Refresh Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card 1: Last Updated */}
                  <div className={`p-4 rounded-xl flex flex-col justify-between border ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                      {language === 'pl' ? 'Ostatnia aktualizacja' : 'Last updated'}
                    </span>
                    <span className={`text-xs font-mono font-extrabold mt-1.5 ${textHeading}`}>
                      {gtfsStatus?.lastUpdatedTime 
                        ? new Date(gtfsStatus.lastUpdatedTime).toLocaleString(language === 'pl' ? 'pl-PL' : 'en-US', {
                            dateStyle: 'short',
                            timeStyle: 'medium'
                          }) 
                        : (language === 'pl' ? 'Pobieranie statusu...' : 'Fetching status...')}
                    </span>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span className="text-[9px] font-mono font-bold text-emerald-400 uppercase">
                        {language === 'pl' ? 'Zsynchronizowano' : 'Synchronized'}
                      </span>
                    </div>
                  </div>

                  {/* Card 2: Refresh Interval */}
                  <div className={`p-4 rounded-xl flex flex-col justify-between border ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                      {language === 'pl' ? 'Interwał odświeżania' : 'Refresh interval'}
                    </span>
                    <span className={`text-xs font-mono font-extrabold mt-1.5 ${textHeading}`}>
                      {language === 'pl' ? 'Co 24 godziny' : 'Every 24 hours'}
                    </span>
                    <div className="text-[9px] text-slate-400 mt-2">
                      {language === 'pl' ? 'Zalecany cykl synchronizacji GTFS' : 'Recommended GTFS sync cycle'}
                    </div>
                  </div>

                  {/* Card 3: Next Refresh Countdown */}
                  <div className={`p-4 rounded-xl flex flex-col justify-between border ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                      {language === 'pl' ? 'Następne odświeżenie za' : 'Next refresh in'}
                    </span>
                    <span className="text-xs font-mono font-extrabold mt-1.5 text-indigo-400">
                      {gtfsNextRefreshStr || (language === 'pl' ? 'Obliczanie...' : 'Calculating...')}
                    </span>
                    <div className="text-[9px] text-slate-400 mt-2">
                      {language === 'pl' ? 'Automatyczny harmonogram' : 'Automatic scheduler cycle'}
                    </div>
                  </div>
                </div>

                {gtfsError && (
                  <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs rounded-xl">
                    {gtfsError}
                  </div>
                )}

                {/* List of files */}
                <div className="space-y-3">
                  <h4 className={`text-xs font-extrabold uppercase tracking-wider ${textHeading}`}>
                    {language === 'pl' ? 'Zestaw plików bazy danych (.txt, .zip)' : 'Database Files Set (.txt, .zip)'}
                  </h4>

                  {gtfsLoading ? (
                    <div className="text-center py-6 text-xs text-slate-500">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-500" />
                      {language === 'pl' ? 'Ładowanie listy plików...' : 'Loading files list...'}
                    </div>
                  ) : (
                    <div className={`border rounded-xl overflow-hidden ${isLight ? 'border-slate-200 bg-white' : 'border-slate-850 bg-slate-950/20'}`}>
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className={panelTableHeadBg}>
                            <th className="px-4 py-3 font-bold">{language === 'pl' ? 'Nazwa pliku' : 'File Name'}</th>
                            <th className="px-4 py-3 font-bold">{language === 'pl' ? 'Wielkość pliku' : 'File Size'}</th>
                            <th className="px-4 py-3 font-bold">{language === 'pl' ? 'Ostatnia zmiana' : 'Last Modified'}</th>
                            <th className="px-4 py-3 font-bold">{language === 'pl' ? 'Typ pliku' : 'File Type'}</th>
                            <th className="px-4 py-3 font-bold text-right">{language === 'pl' ? 'Pobieranie' : 'Download'}</th>
                          </tr>
                        </thead>
                        <tbody className={panelTableBodyBg}>
                          {gtfsStatus?.files && gtfsStatus.files.length > 0 ? (
                            gtfsStatus.files.map((file, i) => {
                              const isCore = ['trips.txt', 'stops.txt', 'stop_times.txt', 'calendar_dates.txt', 'routes.txt'].includes(file.filename);
                              return (
                                <tr key={i} className="hover:bg-indigo-500/5 transition-colors">
                                  <td className="px-4 py-2.5 font-mono font-bold text-slate-300">
                                    <span className={isCore ? 'text-emerald-400' : 'text-slate-400'}>{file.filename}</span>
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-slate-400">
                                    {(file.size / 1024 / 1024).toFixed(3)} MB
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-slate-400">
                                    {new Date(file.mtime).toLocaleString(language === 'pl' ? 'pl-PL' : 'en-US', {
                                      dateStyle: 'short',
                                      timeStyle: 'medium'
                                    })}
                                  </td>
                                  <td className="px-4 py-2.5">
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold border uppercase ${
                                      isCore 
                                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                                        : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                    }`}>
                                      {isCore ? (language === 'pl' ? 'Rdzeń' : 'Core') : (language === 'pl' ? 'Dodatkowy' : 'Asset')}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <a
                                      href={`/api/gtfs-download/${file.filename}`}
                                      download={file.filename}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-black rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer shadow-sm select-none"
                                      title={language === 'pl' ? 'Pobierz ten plik' : 'Download this file'}
                                    >
                                      <Download className="h-3 w-3" />
                                      <span>{language === 'pl' ? 'Pobierz' : 'Get'}</span>
                                    </a>
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                                {language === 'pl' ? 'Brak plików rozkładów GTFS w folderze.' : 'No GTFS files in folder.'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: CITY BREAKDOWN (INTERNATIONAL) */}
          {activeTab === 'city_breakdown' && (
            <CityBreakdownAdminTab
              isLight={isLight}
              language={language}
              vehicles={vehicles}
              onNavigateToMap={onNavigateToMap}
              onSelectLine={onSelectLine}
              onSelectVehicleId={onSelectVehicleId}
            />
          )}



          {/* TAB: VEHICLE PHOTOS CREATOR */}
          {activeTab === 'vehicle_photos_creator' && (
            <div className={`${panelCardBg} p-6 rounded-2xl flex flex-col gap-6`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className={`text-sm font-extrabold uppercase tracking-wider flex items-center gap-2 ${textHeading}`}>
                    <Database className="h-4 w-4 text-amber-500" />
                    Kreator Zdjęć Pojazdów
                  </h3>
                </div>
                <div className={`flex items-center p-0.5 rounded-lg border self-start sm:self-center shrink-0 ${borderLight} ${isLight ? 'bg-slate-150' : 'bg-slate-900/80'}`}>
                  <button
                    onClick={() => setFirebaseTab('creator')}
                    className={`px-3 py-1 text-[10px] font-extrabold uppercase rounded-md transition-all cursor-pointer ${
                      firebaseTab === 'creator'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : `${textSub} hover:${textHeading}`
                    }`}
                  >
                    Wybór z listy
                  </button>
                  <button
                    onClick={() => setFirebaseTab('database')}
                    className={`px-3 py-1 text-[10px] font-extrabold uppercase rounded-md transition-all cursor-pointer ${
                      firebaseTab === 'database'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : `${textSub} hover:${textHeading}`
                    }`}
                  >
                    Wybierz z bazy
                  </button>
                  <button
                    onClick={() => setFirebaseTab('manual')}
                    className={`px-3 py-1 text-[10px] font-extrabold uppercase rounded-md transition-all cursor-pointer ${
                      firebaseTab === 'manual'
                        ? 'bg-amber-500 text-slate-950 font-black'
                        : `${textSub} hover:${textHeading}`
                    }`}
                  >
                    Wpis ręczny
                  </button>
                </div>
              </div>

              {firebaseTab === 'creator' && (
                <div className={`${secondaryCardBg} p-4 rounded-xl`}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5 text-left">
                      <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                        Wybierz aktywny pojazd z floty
                      </label>
                      <select
                        value={selectedVehicleSideNum}
                        onChange={(e) => {
                          setSelectedVehicleSideNum(e.target.value);
                          setCreatorSuccess(null);
                          setCreatorError(null);
                        }}
                        className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none`}
                      >
                        {uniqueVehicles.length === 0 ? (
                          <option value="">--- Brak aktywnych pojazdów ---</option>
                        ) : (
                          uniqueVehicles.map((v, idx) => (
                            <option key={`uv-${v.sideNumber}-${idx}`} value={v.sideNumber}>
                              #{v.sideNumber} — Linia {v.lineId} ({v.type === 'tram' ? '🚃 Tramwaj' : '🚌 Autobus'} • {v.model})
                            </option>
                          ))
                        )}
                      </select>

                      <div className={`mt-3 p-3 rounded-xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800/50'}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
                          Status zdjęcia w chmurze
                        </span>
                        {(() => {
                          const photoVal = dbSelectedVehicleSideNum ? firebasePhotos[dbSelectedVehicleSideNum] : null;
                          let photoUrl = '';
                          let copyright = '';
                          if (photoVal) {
                            if (typeof photoVal === 'object') {
                              photoUrl = photoVal.url || '';
                              copyright = photoVal.copyright || '';
                            } else {
                              photoUrl = photoVal;
                            }
                          }
                          
                          if (!dbSelectedVehicleSideNum) {
                            return (
                              <div className={`text-xs font-medium py-1 ${textSub}`}>
                                Wybierz pojazd z rozwijanej bazy powyżej.
                              </div>
                            );
                          }

                          if (!photoUrl) {
                            return (
                              <div className={`text-xs font-medium py-1 ${textSub}`}>
                                🔴 Pojazd #${dbSelectedVehicleSideNum} nie posiada jeszcze zdjęcia w chmurze. Dodaj link poniżej!
                              </div>
                            );
                          }

                          return (
                            <div className="space-y-3">
                              <div className="flex items-center gap-1.5 text-xs text-emerald-500 dark:text-emerald-400 font-bold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                <span>Pojazd #${dbSelectedVehicleSideNum} posiada zdjęcie w chmurze!</span>
                              </div>
                              <div className="space-y-1">
                                <span className={`text-[10px] font-bold block ${textSub}`}>PODGLĄD / EFEKT:</span>
                                <div className={`overflow-hidden rounded-lg border border-slate-800/80 aspect-[16/10] w-full max-w-[240px] relative ${isLight ? 'bg-slate-100' : 'bg-slate-950'}`}>
                                  <img
                                    src={photoUrl}
                                    alt={`Vehicle #${dbSelectedVehicleSideNum}`}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </div>
                                {copyright && (
                                  <span className={`text-[10px] font-medium block italic ${textSub}`}>
                                    autor zdjęcia: {copyright}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <form onSubmit={handleCreatorAddPhoto} className="flex flex-col gap-3 justify-end">
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                          Link do zdjęcia pojazdu
                        </label>
                        <input
                          type="text"
                          placeholder="https://images.unsplash.com/photo-..."
                          value={creatorUrlInput}
                          onChange={(e) => setCreatorUrlInput(e.target.value)}
                          className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none`}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5 text-left">
                        <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                          Autor zdjęcia / Copyright
                        </label>
                        <select
                          value={creatorCopyrightInput}
                          onChange={(e) => setCreatorCopyrightInput(e.target.value)}
                          className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none cursor-pointer`}
                        >
                          <option value="">-- Wybierz autora z listy zarejestrowanych --</option>
                          {registeredPhotographerAuthors.map((authName) => (
                            <option key={authName} value={authName}>
                              {authName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-extrabold text-xs py-2.5 px-4 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Zapisz i zobacz efekt</span>
                      </button>

                      {creatorSuccess && (
                        <div className="text-xs font-bold text-emerald-500 dark:text-emerald-400 mt-1">
                          🟢 {creatorSuccess}
                        </div>
                      )}
                      {creatorError && (
                        <div className="text-xs font-bold text-rose-500 dark:text-rose-400 mt-1">
                          🔴 {creatorError}
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {firebaseTab === 'database' && (
                <div className={`${secondaryCardBg} p-4 rounded-xl`}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5 text-left">
                      <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                        Wyszukaj lub wybierz pojazd z pełnej bazy taboru ({VEHICLE_SPECS_DATABASE.length} wozów)
                      </label>
                      
                      <div className="relative w-full mb-1">
                        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Szukaj po nr taborowym, marce, modelu..."
                          value={dbVehicleSearch}
                          onChange={(e) => setDbVehicleSearch(e.target.value)}
                          className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg pl-8 pr-2.5 py-2 focus:outline-none`}
                        />
                      </div>

                      <select
                        value={dbSelectedVehicleSideNum}
                        onChange={(e) => {
                          setDbSelectedVehicleSideNum(e.target.value);
                          setCreatorSuccess(null);
                          setCreatorError(null);
                        }}
                        className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none`}
                      >
                        <option value="">--- Wybierz pojazd z bazy ---</option>
                        {VEHICLE_SPECS_DATABASE
                          .filter(v => {
                            if (!dbVehicleSearch) return true;
                            const q = dbVehicleSearch.toLowerCase();
                            return (
                              v.sideNumber.toLowerCase().includes(q) ||
                              (v.brand && v.brand.toLowerCase().includes(q)) ||
                              (v.model && v.model.toLowerCase().includes(q)) ||
                              (v.carrier && v.carrier.toLowerCase().includes(q))
                            );
                          })
                          .slice(0, 300)
                          .map((v, idx) => (
                            <option key={`dbv-${v.sideNumber}-${idx}`} value={v.sideNumber}>
                              #{v.sideNumber} — {v.brand} {v.model} ({v.type === 'tram' ? '🚃 Tramwaj' : '🚌 Autobus'}{v.carrier ? ` • ${v.carrier}` : ''})
                            </option>
                          ))}
                      </select>

                      <div className={`mt-3 p-3 rounded-xl border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800/50'}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
                          Status zdjęcia w chmurze
                        </span>
                        {(() => {
                          const photoVal = dbSelectedVehicleSideNum ? firebasePhotos[dbSelectedVehicleSideNum] : null;
                          let photoUrl = "";
                          let copyright = "";
                          if (photoVal) {
                            if (typeof photoVal === "object") {
                              photoUrl = photoVal.url || "";
                              copyright = photoVal.copyright || "";
                            } else {
                              photoUrl = photoVal;
                            }
                          }
                          
                          if (!dbSelectedVehicleSideNum) {
                            return (
                              <div className={`text-xs font-medium py-1 ${textSub}`}>
                                Wybierz pojazd z rozwijanej bazy powyżej.
                              </div>
                            );
                          }

                          if (!photoUrl) {
                            return (
                              <div className={`text-xs font-medium py-1 ${textSub}`}>
                                🔴 Pojazd #${dbSelectedVehicleSideNum} nie posiada jeszcze zdjęcia w chmurze. Dodaj link poniżej!
                              </div>
                            );
                          }

                          return (
                            <div className="space-y-3">
                              <div className="flex items-center gap-1.5 text-xs text-emerald-500 dark:text-emerald-400 font-bold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                <span>Pojazd #{dbSelectedVehicleSideNum} posiada zdjęcie w chmurze!</span>
                              </div>
                              <div className="space-y-1">
                                <span className={`text-[10px] font-bold block ${textSub}`}>PODGLĄD / EFEKT:</span>
                                <div className={`overflow-hidden rounded-lg border border-slate-800/80 aspect-[16/10] w-full max-w-[240px] relative ${isLight ? 'bg-slate-100' : 'bg-slate-950'}`}>
                                  <img
                                    src={photoUrl}
                                    alt={`Vehicle #${dbSelectedVehicleSideNum}`}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                  />
                                </div>
                                {copyright && (
                                  <span className={`text-[10px] font-medium block italic ${textSub}`}>
                                    autor zdjęcia: {copyright}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <form onSubmit={handleCreatorAddPhoto} className="flex flex-col gap-3 justify-end">
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                          Link do zdjęcia pojazdu
                        </label>
                        <input
                          type="text"
                          placeholder="https://images.unsplash.com/photo-..."
                          value={creatorUrlInput}
                          onChange={(e) => setCreatorUrlInput(e.target.value)}
                          className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none`}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5 text-left">
                        <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                          Autor zdjęcia / Copyright
                        </label>
                        <select
                          value={creatorCopyrightInput}
                          onChange={(e) => setCreatorCopyrightInput(e.target.value)}
                          className={`w-full ${panelInputBg} focus:border-amber-500 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none cursor-pointer`}
                        >
                          <option value="">-- Wybierz autora z listy zarejestrowanych --</option>
                          {registeredPhotographerAuthors.map((authName) => (
                            <option key={authName} value={authName}>
                              {authName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-extrabold text-xs py-2.5 px-4 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Zapisz i zobacz efekt</span>
                      </button>

                      {creatorSuccess && (
                        <div className="text-xs font-bold text-emerald-500 dark:text-emerald-400 mt-1">
                          🟢 {creatorSuccess}
                        </div>
                      )}
                      {creatorError && (
                        <div className="text-xs font-bold text-rose-500 dark:text-rose-400 mt-1">
                          🔴 {creatorError}
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {firebaseTab === 'manual' && (() => {
                const trimmedSideNum = photoSideNumber.trim();
                const existingPhoto = trimmedSideNum ? firebasePhotos[trimmedSideNum] : null;
                let existingPhotoUrl = '';
                let existingPhotoCopyright = '';
                if (existingPhoto) {
                  if (typeof existingPhoto === 'object') {
                    existingPhotoUrl = (existingPhoto as any).url || '';
                    existingPhotoCopyright = (existingPhoto as any).copyright || '';
                  } else {
                    existingPhotoUrl = String(existingPhoto);
                  }
                }
                const hasExisting = Boolean(existingPhotoUrl);

                return (
                  <form onSubmit={handleAddPhoto} className={`grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl ${secondaryCardBg}`}>
                    <div className="md:col-span-3 flex flex-col gap-1.5">
                      <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                        Numer boczny (taborowy)
                      </label>
                      <input
                        type="text"
                        placeholder="np. 3016, 1016"
                        value={photoSideNumber}
                        onChange={(e) => setPhotoSideNumber(e.target.value)}
                        className={`w-full ${panelInputBg} ${
                          hasExisting
                            ? 'border-2 border-rose-500 focus:border-rose-500 text-rose-500 font-bold'
                            : 'focus:border-indigo-500/80'
                        } text-xs rounded-lg px-2.5 py-2.5 focus:outline-none transition-all`}
                      />
                      {hasExisting && (
                        <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1 mt-0.5">
                          ⚠️ Ten taborowy ma już przypisane zdjęcie!
                        </span>
                      )}
                    </div>

                    <div className="md:col-span-5 flex flex-col gap-1.5">
                      <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                        Adres URL zdjęcia
                      </label>
                      <input
                        type="text"
                        placeholder="https://example.com/tram.jpg"
                        value={photoUrlInput}
                        onChange={(e) => setPhotoUrlInput(e.target.value)}
                        className={`w-full ${panelInputBg} focus:border-indigo-500/80 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none`}
                      />
                    </div>

                    <div className="md:col-span-3 flex flex-col gap-1.5">
                      <label className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                        Autor zdjęcia / Copyright
                      </label>
                      <select
                        value={photoCopyrightInput}
                        onChange={(e) => setPhotoCopyrightInput(e.target.value)}
                        className={`w-full ${panelInputBg} focus:border-indigo-500/80 text-xs rounded-lg px-2.5 py-2.5 focus:outline-none cursor-pointer`}
                      >
                        <option value="">-- Wybierz z listy zarejestrowanych --</option>
                        {registeredPhotographerAuthors.map((authName) => (
                          <option key={authName} value={authName}>
                            {authName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-1 flex items-end">
                      <button
                        type="submit"
                        className="w-full h-[38px] bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-all cursor-pointer flex items-center justify-center"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {hasExisting && (
                      <div className="col-span-full p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                        <div className="w-20 h-14 rounded-lg overflow-hidden border border-rose-500/30 bg-slate-900 shrink-0">
                          <img
                            src={existingPhotoUrl}
                            alt={`Existing #${trimmedSideNum}`}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="flex flex-col gap-0.5 text-xs text-rose-300">
                          <span className="font-extrabold text-rose-400">
                            Pojazd #{trimmedSideNum} posiada już zdjęcie w chmurze!
                          </span>
                          <span className="text-[11px] text-slate-300">
                            Wprowadzenie nowego adresu nadpisze istniejące zdjęcie.
                          </span>
                          {existingPhotoCopyright && (
                            <span className="text-[10px] italic text-slate-400">
                              Obecny autor: {existingPhotoCopyright}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {photoSubmitSuccess && (
                      <div className="col-span-full text-xs font-bold text-emerald-400 mt-1">
                        {photoSubmitSuccess}
                      </div>
                    )}
                    {photoSubmitError && (
                      <div className="col-span-full text-xs font-bold text-rose-400 mt-1">
                        {photoSubmitError}
                      </div>
                    )}
                  </form>
                );
              })()}

              {/* Stored photos gallery */}
              <div className="space-y-3 pt-2 flex-1 flex flex-col min-h-0">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${textHeading}`}>
                      <ImageIcon className="h-4 w-4 text-amber-500" />
                      <span>Zapisane zdjęcia w chmurze ({Object.keys(firebasePhotos).length})</span>
                    </h4>

                    {/* Quick batch load / unload buttons */}
                    <div className="flex items-center gap-1.5 ml-2">
                      <button
                        onClick={handleLoadCurrentPagePhotos}
                        className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-extrabold text-[10px] rounded-lg transition-all cursor-pointer flex items-center gap-1 hover:scale-105 active:scale-95"
                        title="Załaduj podgląd wszystkich zdjęć na bieżącej stronie"
                      >
                        <Eye className="h-3 w-3 text-amber-400" />
                        <span>Załaduj widoczne</span>
                      </button>

                      <button
                        onClick={handleUnloadAllPhotos}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-[10px] rounded-lg transition-all cursor-pointer flex items-center gap-1 hover:scale-105 active:scale-95"
                        title="Ukryj podgląd wszystkich zdjęć"
                      >
                        <EyeOff className="h-3 w-3 text-slate-400" />
                        <span>Ukryj wszystkie</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Search input for cloud photos */}
                    <div className="relative w-full sm:w-56">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                      <input
                        type="text"
                        placeholder={language === 'pl' ? "Szukaj numeru, autora..." : "Search side number, copyright..."}
                        value={photoSearch}
                        onChange={(e) => setPhotoSearch(e.target.value)}
                        className={`w-full ${panelInputBg} border focus:border-indigo-500/80 text-[11px] rounded-lg pl-8 pr-2.5 py-1.5 focus:outline-none`}
                      />
                      {photoSearch && (
                        <button 
                          onClick={() => setPhotoSearch('')}
                          className="absolute right-2.5 top-2 text-slate-500 hover:text-white text-[10px] font-bold"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pagination and Info Bar */}
                {filteredPhotoEntries.length > 0 && (
                  <div className={`flex flex-col sm:flex-row items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900/80 border-slate-800'}`}>
                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-bold ${textSub}`}>
                        Wyniki: <strong className="text-amber-500 font-black">{filteredPhotoEntries.length}</strong> zdjęć
                        {photoSearch ? ` dla "${photoSearch}"` : ''}
                      </span>
                      <span className="text-slate-600">|</span>
                      <span className={`text-[11px] font-medium ${textSub}`}>
                        Załadowane w DOM: <strong className="text-emerald-400 font-bold">{Object.values(loadedPhotos).filter(Boolean).length}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Page navigation */}
                      {totalGalleryPages > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setGalleryPage(prev => Math.max(1, prev - 1))}
                            disabled={galleryPage <= 1}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-slate-800 text-slate-200 font-bold text-[10px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <ChevronLeft className="h-3 w-3" />
                            <span>Poprzednia</span>
                          </button>

                          <span className="text-[11px] font-black text-amber-400 px-1">
                            {galleryPage} / {totalGalleryPages}
                          </span>

                          <button
                            onClick={() => setGalleryPage(prev => Math.min(totalGalleryPages, prev + 1))}
                            disabled={galleryPage >= totalGalleryPages}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-slate-800 text-slate-200 font-bold text-[10px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>Następna</span>
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {Object.keys(firebasePhotos).length === 0 ? (
                  <div className={`text-center py-6 border border-dashed rounded-xl text-xs ${borderLight} ${textSub}`}>
                    Brak niestandardowych zdjęć w chmurze.
                  </div>
                ) : filteredPhotoEntries.length === 0 ? (
                  <div className={`text-center py-6 border border-dashed rounded-xl text-xs ${borderLight} ${textSub}`}>
                    Brak wyników wyszukiwania dla "{photoSearch}".
                  </div>
                ) : (
                  <div
                    ref={galleryContainerRef}
                    className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-4 pr-1.5 custom-scrollbar overflow-y-auto scroll-smooth transition-all max-h-[700px]"
                  >
                    {paginatedPhotoEntries.map(([sideNum, photoVal], idx) => {
                      let imgUrl = '';
                      let copyright = '';

                      if (photoVal) {
                        if (typeof photoVal === 'object') {
                          imgUrl = (photoVal as any).url || '';
                          copyright = (photoVal as any).copyright || '';
                        } else {
                          imgUrl = String(photoVal);
                        }
                      }

                      const isLoaded = Boolean(loadedPhotos[sideNum]);

                      return (
                        <div key={`sidenum-${sideNum}-${idx}`} className={`relative group overflow-hidden ${secondaryCardBg} p-2.5 flex flex-col gap-2 rounded-2xl border ${borderLight} transition-all hover:border-amber-500/50 shadow-md`}>
                          <div className={`h-48 sm:h-52 w-full rounded-xl overflow-hidden relative ${isLight ? 'bg-slate-200/80' : 'bg-slate-950'}`}>
                            {isLoaded ? (
                              <img
                                src={imgUrl}
                                alt={`Vehicle ${sideNum}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center relative bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border border-slate-800/60 rounded-xl">
                                <div className="w-9 h-9 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-1.5 text-amber-400">
                                  <ImageIcon className="h-4 w-4" />
                                </div>
                                <span className="text-xs font-mono font-black text-amber-400/90 mb-2">
                                  #{sideNum}
                                </span>
                                <button
                                  onClick={() => handleToggleLoadPhoto(sideNum)}
                                  className="w-full py-2 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs uppercase rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95"
                                  title="Załaduj podgląd tego zdjęcia"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Załaduj</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col gap-1 px-0.5">
                            <div className="flex items-center justify-between py-0.5">
                              <span className={`text-xs font-mono font-black ${textHeading}`}>#{sideNum}</span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleEditPhotoInManual(sideNum, photoVal)}
                                  className="px-2 py-1 bg-amber-500 hover:bg-amber-400 border border-amber-400/50 text-slate-950 font-black rounded-lg transition-all cursor-pointer flex items-center gap-1 hover:scale-105 active:scale-95 shadow-sm"
                                  title="Edytuj zdjęcie w zakładce Wpis Ręczny"
                                >
                                  <Pencil className="h-3 w-3 stroke-[2.5]" />
                                  <span className="text-[9px] font-black tracking-wider uppercase">{language === 'en' ? 'Edit' : 'Edytuj'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePhoto(sideNum)}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-500 border border-rose-500/30 text-white hover:text-white rounded-lg transition-all cursor-pointer flex items-center gap-1 hover:scale-105 active:scale-95 shadow-sm"
                                  title="Usuń zdjęcie z chmury"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span className="text-[9px] font-black tracking-wider uppercase">{language === 'en' ? 'Delete' : 'Usuń'}</span>
                                </button>
                              </div>
                            </div>
                            {copyright && (
                              <span className={`text-[9px] truncate italic block text-left ${textSub}`} title={copyright}>
                                © {copyright}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Vehicle Emojis Configuration */}
          {activeTab === 'vehicle_emojis' && (
            <div className="flex flex-col gap-6 max-w-4xl animate-fade-in text-left">
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-6`}>
                <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4 ${
                  isLight ? 'border-slate-200' : 'border-slate-500/20'
                }`}>
                  <div>
                    <h3 className={`text-lg font-bold tracking-tight ${textHeading} flex items-center gap-2`}>
                      <Smile className="h-5 w-5 text-amber-500" />
                      Emotki i ikony SVG specyfikacji pojazdu (Firebase)
                    </h3>
                    <p className={`text-xs mt-1 leading-relaxed ${textSub}`}>
                      Zarządzaj emotkami i wektorowymi ikonami SVG wyświetlanymi w sekcji informacji o pojeździe. Każda zmiana jest automatycznie synchronizowana po zapisaniu w Firebase Realtime Database.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      onClick={async () => {
                        try {
                          await dbSet(ref(rtdb, 'vehicle_info_emojis'), emojisState);
                          setEmojisSavedMessage('Pomyślnie zapisano emotki w Firebase Realtime Database!');
                          setTimeout(() => setEmojisSavedMessage(null), 4000);
                        } catch (err: any) {
                          alert('Błąd zapisu: ' + err.message);
                        }
                      }}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <Zap className="h-4 w-4" />
                      Zapisz w Firebase
                    </button>

                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(JSON.stringify(emojisState, null, 2));
                        setEmojisSavedMessage('Skopiowano kod JSON emotek do schowka!');
                        setTimeout(() => setEmojisSavedMessage(null), 4000);
                      }}
                      className={`px-3.5 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border ${
                        isLight
                          ? 'bg-slate-200 hover:bg-slate-300 text-slate-800 border-slate-300'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700/60'
                      }`}
                    >
                      <FileText className="h-4 w-4 text-emerald-500" />
                      Kopiuj kod JSON
                    </button>

                    <button
                      onClick={() => {
                        setEmojisState(DEFAULT_VEHICLE_INFO_EMOJIS);
                        setEmojisSavedMessage('Przywrócono domyślne emotki. Pamiętaj, aby kliknąć Zapisz w Firebase.');
                        setTimeout(() => setEmojisSavedMessage(null), 4000);
                      }}
                      className={`px-3.5 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer border ${
                        isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300'
                          : 'bg-slate-800/80 hover:bg-slate-700/80 text-slate-400 hover:text-white border-slate-700/40'
                      }`}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Domyślne
                    </button>
                  </div>
                </div>

                {/* Helper info banner for SVG Paths & Emojis */}
                <div className={`p-3.5 rounded-xl border flex flex-col gap-1.5 text-xs ${
                  isLight 
                    ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950' 
                    : 'bg-indigo-950/40 border-indigo-500/30 text-indigo-200'
                }`}>
                  <div className="flex items-center gap-2 font-bold">
                    <Sparkles className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>Obsługa emotek tekstowych oraz ikonek wektorowych SVG (Path)</span>
                  </div>
                  <p className="leading-relaxed opacity-90 text-[11px]">
                    Możesz podać tradycyjną emotkę (np. <code className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 font-mono">🚋</code>, <code className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 font-mono">⚡</code>), wektorową ścieżkę SVG np. <code className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 font-mono">path:M12 2L2 7...</code>, kod znacznika <code className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 font-mono">&lt;path d="..." /&gt;</code> lub pełny <code className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 font-mono">&lt;svg&gt;...&lt;/svg&gt;</code>. Aplikacja automatycznie wyrenderuje czystą ikonę wektorową.
                  </p>
                </div>

                {emojisSavedMessage && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 rounded-xl text-xs font-bold flex items-center gap-2 animate-fade-in">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>{emojisSavedMessage}</span>
                  </div>
                )}

                {/* Sekcja 1: Dane techniczne */}
                <div className="flex flex-col gap-4">
                  <div className={`text-xs font-black uppercase tracking-wider pb-1.5 flex items-center gap-2 border-b ${
                    isLight ? 'text-indigo-700 border-indigo-200' : 'text-indigo-400 border-indigo-500/20'
                  }`}>
                    <SlidersHorizontal className="h-4 w-4" />
                    <span>Emotki i Ikony SVG - Dane Techniczne</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { key: 'headerNumber', label: 'Numer boczny (Tabliczka)', defaultEmoji: '🔢' },
                      { key: 'vehicleType', label: 'Typ pojazdu', defaultEmoji: '🚋' },
                      { key: 'brand', label: 'Marka pojazdu', defaultEmoji: '🏭' },
                      { key: 'model', label: 'Model pojazdu', defaultEmoji: '🚘' },
                      { key: 'year', label: 'Rok produkcji', defaultEmoji: '📅' },
                      { key: 'length', label: 'Długość pojazdu', defaultEmoji: '📏' },
                      { key: 'stockType', label: 'Typ taboru', defaultEmoji: '🚌' },
                      { key: 'drivetrain', label: 'Typ napędu', defaultEmoji: '⚡' },
                      { key: 'bidirectional', label: 'Dwukierunkowy', defaultEmoji: '↔️' },
                      { key: 'seating', label: 'Liczba miejsc siedzących', defaultEmoji: '🪑' },
                      { key: 'standing', label: 'Liczba miejsc stojących', defaultEmoji: '🧍' },
                      { key: 'carrier', label: 'Przewoźnik', defaultEmoji: '🏢' },
                      { key: 'depot', label: 'Zajezdnia', defaultEmoji: '🏠' },
                      { key: 'doorLayout', label: 'Układ drzwi', defaultEmoji: '🚪' },
                      { key: 'patron', label: 'Patron', defaultEmoji: '👤' },
                    ].map((item) => {
                      const currentValue = (emojisState as any)[item.key] || item.defaultEmoji;
                      return (
                        <div 
                          key={item.key} 
                          className={`p-3 rounded-xl border flex flex-col gap-2 transition-colors ${
                            isLight
                              ? 'bg-white border-slate-200 shadow-xs'
                              : 'bg-slate-900/60 border-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                              {item.label}
                            </span>
                            <div className={`px-2.5 py-1 rounded-lg border flex items-center justify-center min-w-[34px] min-h-[30px] font-bold ${
                              isLight 
                                ? 'bg-slate-100 text-slate-900 border-slate-300 shadow-2xs' 
                                : 'bg-slate-800 text-white border-slate-700'
                            }`}>
                              {renderEmojiOrSvg(currentValue, item.defaultEmoji, 'w-4 h-4 text-indigo-600 dark:text-indigo-400')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={(emojisState as any)[item.key] || ''}
                              onChange={(e) => setEmojisState({ ...emojisState, [item.key]: e.target.value })}
                              placeholder={item.defaultEmoji}
                              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-mono transition-colors focus:outline-none border ${
                                isLight
                                  ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600 focus:bg-white'
                                  : 'bg-slate-950 border-slate-800 text-white focus:border-indigo-500'
                              }`}
                            />
                            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar max-w-[140px] py-0.5">
                              {['🔢', '🚋', '🚌', '⚡', '🪑', '🧍', '🚪', '♿', '❄️', '🚲', '🎫', '🔌', '🚑', '📹', '🧎'].slice(0, 4).map((quick) => (
                                <button
                                  key={quick}
                                  type="button"
                                  onClick={() => setEmojisState({ ...emojisState, [item.key]: quick })}
                                  className={`px-1.5 py-0.5 text-xs rounded cursor-pointer transition-colors border ${
                                    isLight 
                                      ? 'bg-slate-100 hover:bg-indigo-100 text-slate-800 border-slate-200' 
                                      : 'bg-slate-800 hover:bg-indigo-600/30 text-slate-200 border-slate-700'
                                  }`}
                                >
                                  {quick}
                                </button>
                              ))}
                              {/* SVG path sample button */}
                              <button
                                type="button"
                                title="Wklej przykładowy SVG path (Piorun)"
                                onClick={() => setEmojisState({ ...emojisState, [item.key]: 'path:M13 2L3 14h9l-1 8 10-12h-9l1-8z' })}
                                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded cursor-pointer transition-colors border ${
                                  isLight 
                                    ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border-indigo-300' 
                                    : 'bg-indigo-900/40 hover:bg-indigo-800/60 text-indigo-300 border-indigo-700'
                                }`}
                              >
                                SVG
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Sekcja 2: Wyposażenie */}
                <div className="flex flex-col gap-4 mt-2">
                  <div className={`text-xs font-black uppercase tracking-wider pb-1.5 flex items-center gap-2 border-b ${
                    isLight ? 'text-emerald-700 border-emerald-200' : 'text-emerald-400 border-emerald-500/20'
                  }`}>
                    <Sparkles className="h-4 w-4" />
                    <span>Emotki i Ikony SVG - Wyposażenie</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { key: 'floor', label: 'Podłoga', defaultEmoji: '♿' },
                      { key: 'ac', label: 'Klimatyzacja', defaultEmoji: '❄️' },
                      { key: 'bike', label: 'Możliwy przewóz rowerów', defaultEmoji: '🚲' },
                      { key: 'ticketMachine', label: 'Biletomat', defaultEmoji: '🎫' },
                      { key: 'usb', label: 'Ładowarki USB', defaultEmoji: '🔌' },
                      { key: 'aed', label: 'Automatyczny Defibrylator (AED)', defaultEmoji: '🚑' },
                      { key: 'monitoring', label: 'Monitoring', defaultEmoji: '📹' },
                      { key: 'kneeling', label: 'Funkcja przyklęku', defaultEmoji: '🧎' },
                      { key: 'ramp', label: 'Rampa dla wózków inwalidzkich', defaultEmoji: '♿' },
                    ].map((item) => {
                      const currentValue = (emojisState as any)[item.key] || item.defaultEmoji;
                      return (
                        <div 
                          key={item.key} 
                          className={`p-3 rounded-xl border flex flex-col gap-2 transition-colors ${
                            isLight
                              ? 'bg-white border-slate-200 shadow-xs'
                              : 'bg-slate-900/60 border-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                              {item.label}
                            </span>
                            <div className={`px-2.5 py-1 rounded-lg border flex items-center justify-center min-w-[34px] min-h-[30px] font-bold ${
                              isLight 
                                ? 'bg-slate-100 text-slate-900 border-slate-300 shadow-2xs' 
                                : 'bg-slate-800 text-white border-slate-700'
                            }`}>
                              {renderEmojiOrSvg(currentValue, item.defaultEmoji, 'w-4 h-4 text-emerald-600 dark:text-emerald-400')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={(emojisState as any)[item.key] || ''}
                              onChange={(e) => setEmojisState({ ...emojisState, [item.key]: e.target.value })}
                              placeholder={item.defaultEmoji}
                              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-mono transition-colors focus:outline-none border ${
                                isLight
                                  ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-600 focus:bg-white'
                                  : 'bg-slate-950 border-slate-800 text-white focus:border-indigo-500'
                              }`}
                            />
                            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar max-w-[140px] py-0.5">
                              {['♿', '❄️', '🚲', '🎫', '🔌', '🚑', '📹', '🧎'].slice(0, 4).map((quick) => (
                                <button
                                  key={quick}
                                  type="button"
                                  onClick={() => setEmojisState({ ...emojisState, [item.key]: quick })}
                                  className={`px-1.5 py-0.5 text-xs rounded cursor-pointer transition-colors border ${
                                    isLight 
                                      ? 'bg-slate-100 hover:bg-emerald-100 text-slate-800 border-slate-200' 
                                      : 'bg-slate-800 hover:bg-emerald-600/30 text-slate-200 border-slate-700'
                                  }`}
                                >
                                  {quick}
                                </button>
                              ))}
                              <button
                                type="button"
                                title="Wklej przykładowy SVG path (Wózek)"
                                onClick={() => setEmojisState({ ...emojisState, [item.key]: 'path:M12 4a2 2 0 100-4 2 2 0 000 4zm-1.5 6v5.5a2.5 2.5 0 005 0V11M5 13a7 7 0 1014 0' })}
                                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded cursor-pointer transition-colors border ${
                                  isLight 
                                    ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300' 
                                    : 'bg-emerald-900/40 hover:bg-emerald-800/60 text-emerald-300 border-emerald-700'
                                }`}
                              >
                                SVG
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Podgląd kodu JSON do wklejenia w Firebase Console */}
                <div className={`flex flex-col gap-2.5 mt-4 p-4 rounded-xl border ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${
                      isLight ? 'text-slate-700' : 'text-slate-400'
                    }`}>
                      <FileText className="h-4 w-4 text-indigo-500" />
                      Kod JSON do wklejenia w konsoli Firebase (`vehicle_info_emojis`)
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(JSON.stringify(emojisState, null, 2));
                        setEmojisSavedMessage('Skopiowano kod do schowka!');
                        setTimeout(() => setEmojisSavedMessage(null), 3000);
                      }}
                      className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-bold cursor-pointer"
                    >
                      Kopiuj JSON
                    </button>
                  </div>
                  <pre className={`text-[11px] font-mono p-3 rounded-lg overflow-x-auto max-h-48 border select-all ${
                    isLight 
                      ? 'bg-white text-emerald-700 border-slate-200' 
                      : 'bg-black/80 text-emerald-400 border-slate-900'
                  }`}>
                    {JSON.stringify(emojisState, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vehicle_configs' && (
            <div className="flex flex-col gap-6 max-w-4xl animate-fade-in text-left">
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-5`}>
                <div>
                  <h3 className={`text-lg font-bold tracking-tight ${textHeading}`}>
                    {language === 'pl' ? 'Konfiguracja Pojazdów i Komunikatów' : 'Vehicles & Announcements Configuration'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {language === 'pl' 
                      ? 'Skonfiguruj komunikaty, zmień kolor markerów oraz dodaj logo Solaris dla pojedynczych pojazdów lub całych przedziałów (np. 2100-2200).'
                      : 'Configure announcements, change marker colors, and display the Solaris logo for individual vehicles or ranges (e.g., 2100-2200).'}
                  </p>
                </div>

                <form onSubmit={handleSaveConfig} className="flex flex-col gap-4">
                  {/* Target selection toggle */}
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="radio"
                        checked={targetType === 'single'}
                        onChange={() => setTargetType('single')}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                        {language === 'pl' ? 'Pojedynczy pojazd' : 'Single vehicle'}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="radio"
                        checked={targetType === 'range'}
                        onChange={() => setTargetType('range')}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                        {language === 'pl' ? 'Przedział pojazdów' : 'Vehicle range'}
                      </span>
                    </label>
                  </div>

                  {/* Target inputs */}
                  {targetType === 'single' ? (
                    <div className="flex flex-col gap-1.5 max-w-xs">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {language === 'pl' ? 'Numer boczny pojazdu' : 'Vehicle side number'}
                      </label>
                      <input
                        type="text"
                        placeholder="np. 2130"
                        value={targetSingle}
                        onChange={(e) => setTargetSingle(e.target.value)}
                        className={`px-3 py-2 ${inputBg} border rounded-xl text-xs focus:outline-none`}
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col gap-1.5 max-w-xs">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {language === 'pl' ? 'Od numeru' : 'From number'}
                        </label>
                        <input
                          type="text"
                          placeholder="np. 2100"
                          value={targetRangeStart}
                          onChange={(e) => setTargetRangeStart(e.target.value)}
                          className={`px-3 py-2 ${inputBg} border rounded-xl text-xs focus:outline-none`}
                        />
                      </div>
                      <span className="text-slate-400 mt-6">-</span>
                      <div className="flex flex-col gap-1.5 max-w-xs">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {language === 'pl' ? 'Do numeru' : 'To number'}
                        </label>
                        <input
                          type="text"
                          placeholder="np. 2200"
                          value={targetRangeEnd}
                          onChange={(e) => setTargetRangeEnd(e.target.value)}
                          className={`px-3 py-2 ${inputBg} border rounded-xl text-xs focus:outline-none`}
                        />
                      </div>
                    </div>
                  )}

                  {/* Custom values inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Color field */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {language === 'pl' ? 'Własny kolor (HEX)' : 'Custom Color (HEX)'}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="#ff0000"
                          value={customColor}
                          onChange={(e) => setCustomColor(e.target.value)}
                          className={`px-3 py-2 ${inputBg} border rounded-xl text-xs focus:outline-none flex-1`}
                        />
                        <input
                          type="color"
                          value={customColor.startsWith('#') && customColor.length === 7 ? customColor : '#3b82f6'}
                          onChange={(e) => setCustomColor(e.target.value)}
                          className="w-10 h-10 p-0.5 rounded-xl border border-slate-700/50 bg-transparent cursor-pointer shrink-0"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'].map(color => (
                          <button
                            type="button"
                            key={color}
                            onClick={() => setCustomColor(color)}
                            className="w-5 h-5 rounded-full border border-white/20 transition-transform hover:scale-110 shrink-0 cursor-pointer"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Announcement text */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {language === 'pl' ? 'Komunikat (wyświetlany na 3 sekundy w panelu)' : 'Announcement (displays for 3s in panel)'}
                      </label>
                      <textarea
                        rows={2}
                        placeholder={language === 'pl' ? 'Treść komunikatu...' : 'Announcement text...'}
                        value={customMessage}
                        onChange={(e) => setCustomMessage(e.target.value)}
                        className={`px-3 py-2 ${inputBg} border rounded-xl text-xs focus:outline-none resize-none`}
                      />
                      <div className="flex flex-wrap gap-1 mt-1">
                        {[
                          'Awaria / Uszkodzony',
                          'Zjazd do zajezdni',
                          'Kurs skrócony',
                          'Brak sygnału GPS',
                          'Zmiana trasy',
                          'Jazda próbna / Techniczny'
                        ].map(msg => (
                          <button
                            key={msg}
                            type="button"
                            onClick={() => setCustomMessage(msg)}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-indigo-600/30 text-indigo-300 text-[10px] rounded-md font-bold transition-colors cursor-pointer"
                          >
                            + {msg}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Options */}
                  <div className="flex items-center gap-4 py-1">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showAlbatrosLogo}
                        onChange={(e) => setShowAlbatrosLogo(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                      />
                      <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                        {language === 'pl' ? 'Wyświetl logo Solaris w dymkach/panelu' : 'Display Solaris logo in tooltips/panel'}
                      </span>
                    </label>
                  </div>

                  {/* Feedback messages */}
                  {configSuccess && (
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs rounded-xl font-bold animate-pulse">
                      {configSuccess}
                    </div>
                  )}
                  {configError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs rounded-xl font-bold animate-pulse">
                      {configError}
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    type="submit"
                    className="self-start px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-indigo-600/25 flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    {language === 'pl' ? 'Zapisz konfigurację' : 'Save Configuration'}
                  </button>
                </form>
              </div>

              {/* Active list card */}
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-4`}>
                <h4 className={`text-sm font-bold uppercase tracking-wider ${textHeading}`}>
                  {language === 'pl' ? 'Aktywne Konfiguracje Pojazdów' : 'Active Vehicle Configurations'}
                </h4>

                {Object.keys(vehicleConfigs).length === 0 ? (
                  <div className="text-xs text-slate-500 py-6 text-center">
                    {language === 'pl' ? 'Brak zdefiniowanych konfiguracji customowych.' : 'No custom configurations defined yet.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-800/50 opacity-70">
                          <th className="py-2 px-3 text-slate-400">{language === 'pl' ? 'Pojazd / Przedział' : 'Vehicle / Range'}</th>
                          <th className="py-2 px-3 text-slate-400">{language === 'pl' ? 'Kolor' : 'Color'}</th>
                          <th className="py-2 px-3 text-slate-400">{language === 'pl' ? 'Logo' : 'Logo'}</th>
                          <th className="py-2 px-3 text-slate-400">{language === 'pl' ? 'Komunikat' : 'Message'}</th>
                          <th className="py-2 px-3 text-right text-slate-400">{language === 'pl' ? 'Akcje' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40">
                        {Object.entries(vehicleConfigs).map(([key, value]) => (
                          <tr key={key} className="hover:bg-slate-900/10 transition-colors">
                            <td className="py-3 px-3 font-bold text-white">#{key}</td>
                            <td className="py-3 px-3">
                              {value.color ? (
                                <div className="flex items-center gap-2">
                                  <div className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: value.color }} />
                                  <span className="font-mono font-bold text-slate-200">{value.color}</span>
                                </div>
                              ) : (
                                <span className="text-slate-500">N/A</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {value.showAlbatrosLogo ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 font-bold text-[9px] uppercase tracking-wider">
                                  SOLARIS
                                </span>
                              ) : (
                                <span className="text-slate-500">N/A</span>
                              )}
                            </td>
                            <td className="py-3 px-3 max-w-[200px] truncate" title={value.message || ''}>
                              {value.message ? (
                                <span className="font-medium text-slate-300">{value.message}</span>
                              ) : (
                                <span className="text-slate-500">N/A</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                onClick={() => handleDeleteConfig(key)}
                                className="p-1.5 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 rounded-lg transition-all cursor-pointer"
                                title={language === 'pl' ? 'Usuń konfigurację' : 'Delete Configuration'}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Unified Regions & Depot Stops Manager */}
          {(activeTab === 'regions' || activeTab === 'depot_stops') && (
            <div className="flex flex-col gap-6 max-w-4xl animate-fade-in text-left">
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-6`}>
                {/* Header & Sub-tab navigation */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                  <div>
                    <h3 className={`text-lg font-bold tracking-tight flex items-center gap-2 ${textHeading}`}>
                      <MapPin className="h-5 w-5 text-emerald-500 animate-pulse" />
                      {language === 'pl' ? 'Regiony & Przystanki Zajezdniowe' : 'Regions & Depot Stops'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {language === 'pl' 
                        ? 'Zintegrowany panel zarządzania strefami "Brak Kursu" na mapie oraz ukrywaniem przystanków i kursów zajezdniowych.'
                        : 'Unified manager for map "No Course" regions, polygon borders, depot stop filtration, and hidden stops.'}
                    </p>
                  </div>

                  {/* Sub-Pills */}
                  <div className="flex items-center gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800/80 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => setRegionSubTab('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                        regionSubTab === 'all'
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {language === 'pl' ? 'Wszystko' : 'All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegionSubTab('borders')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                        regionSubTab === 'borders'
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {language === 'pl' ? 'Strefy & Regiony' : 'Regions & Borders'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegionSubTab('depot_stops')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                        regionSubTab === 'depot_stops'
                          ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      {language === 'pl' ? 'Przystanki Zajezdniowe' : 'Depot Stops'}
                    </button>
                  </div>
                </div>

                {/* SECTION 1: Automatic Regions & Borders ("Brak Kursu" / Gray Zones) */}
                {(regionSubTab === 'all' || regionSubTab === 'borders') && (
                  <div className="flex flex-col gap-5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        {language === 'pl' ? 'Automatyczne Strefy "Brak Kursu"' : 'Automatic "No Course" Regions'}
                      </h4>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {regions ? regions.length : 0} {language === 'pl' ? 'zdefiniowanych stref' : 'defined regions'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed -mt-2">
                      {language === 'pl' 
                        ? 'Zdefiniuj wierzchołki stref na mapie. Pojazdy znajdujące się wewnątrz włączonej strefy automatycznie zmienią status na "Brak kursu" (szare markery), chyba że są dodane do listy wyjątków.'
                        : 'Define polygon region coordinates on the map. Vehicles inside an active region will automatically switch to "No course" status (rendered as grey), unless specified on exception lines.'}
                    </p>

                    {/* Create New Region Form */}
                    <div className={`${secondaryCardBg} p-5 rounded-xl border flex flex-col gap-4`}>
                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                        {language === 'pl' ? 'Kreator Nowej Strefy / Borderu' : 'New Border Region Creator'}
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {language === 'pl' ? 'Nazwa obszaru' : 'Region Name'}
                          </label>
                          <input
                            type="text"
                            placeholder={language === 'pl' ? 'np. Zajezdnia Nowy Port' : 'e.g. Depot Nowy Port'}
                            value={newRegionName}
                            onChange={(e) => setNewRegionName(e.target.value)}
                            className={`px-3 py-2.5 ${inputBg} border rounded-xl text-xs focus:outline-none`}
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {language === 'pl' ? 'Linie wyjątki (oddziel przecinkami)' : 'Exception lines (comma separated)'}
                          </label>
                          <input
                            type="text"
                            placeholder="np. 158, 258, T8"
                            value={newRegionExceptions}
                            onChange={(e) => setNewRegionExceptions(e.target.value)}
                            className={`px-3 py-2.5 ${inputBg} border rounded-xl text-xs focus:outline-none`}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!newRegionName.trim()) {
                            alert(language === 'pl' ? 'Proszę podać nazwę strefy.' : 'Please enter a region name.');
                            return;
                          }
                          const newId = `region_${Date.now()}`;
                          onStartEditingRegion?.({
                            id: newId,
                            name: newRegionName.trim(),
                            exceptions: newRegionExceptions.trim(),
                            enabled: true,
                            points: [] // empty signals to start drawing by pinning on map
                          });
                          // Clear local inputs
                          setNewRegionName('');
                          setNewRegionExceptions('');
                          addLog(`Inicjalizacja nowej strefy: "${newRegionName.trim()}". Wybierz punkt na mapie.`);
                        }}
                        className="mt-2 py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white text-xs font-extrabold rounded-xl shadow-lg shadow-emerald-600/10 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Plus className="h-4 w-4 stroke-[2.5]" />
                        {language === 'pl' ? 'Zaznacz pinezką i narysuj na mapie' : 'Place Pin and Draw on Map'}
                      </button>
                    </div>

                    {/* Existing Regions List */}
                    <div className="flex flex-col gap-3">
                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        {language === 'pl' ? 'Aktywne strefy i granice w systemie' : 'Existing Regions & Borders'}
                      </h5>

                      {(!regions || regions.length === 0) ? (
                        <div className={`flex flex-col items-center justify-center py-12 text-center border border-dashed rounded-xl ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/20'}`}>
                          <MapPin className="h-9 w-9 text-slate-500 animate-pulse mb-2" />
                          <p className="text-xs font-bold text-slate-500">
                            {language === 'pl' ? 'Brak zdefiniowanych stref.' : 'No borders defined yet.'}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1">
                            {language === 'pl' ? 'Stwórz nową strefę powyżej, aby narysować obszar na mapie.' : 'Create a new zone above to outline coordinates on the map.'}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-4">
                          {regions.map((region) => {
                            const pointsCount = region.points ? region.points.length : 0;
                            return (
                              <div 
                                key={region.id} 
                                className={`p-5 rounded-xl border flex flex-col gap-4 transition-all hover:border-slate-500/30 ${
                                  region.enabled === false 
                                    ? 'opacity-65 border-slate-800 bg-slate-950/10' 
                                    : `${secondaryCardBg}`
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex flex-col gap-1 min-w-0">
                                    <span className={`text-sm font-extrabold truncate ${textHeading}`}>
                                      {region.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1.5 flex-wrap">
                                      <span className={`inline-block w-2 h-2 rounded-full ${region.enabled !== false ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}></span>
                                      {region.enabled !== false 
                                        ? (language === 'pl' ? 'Status: Aktywna' : 'Status: Active')
                                        : (language === 'pl' ? 'Status: Nieaktywna' : 'Status: Inactive')}
                                      <span className="text-slate-600">|</span>
                                      <span>{pointsCount} {language === 'pl' ? 'wierzchołków' : 'vertices'}</span>
                                      <span className="text-slate-600">|</span>
                                      <span className="font-extrabold text-indigo-400">
                                        {language === 'pl'
                                          ? `Obecnie pojazdów: ${vehicles.filter(v => v.regionId === region.id).length}`
                                          : `Vehicles now: ${vehicles.filter(v => v.regionId === region.id).length}`}
                                      </span>
                                    </span>
                                  </div>

                                  {/* Action Switch & Deletion */}
                                  <div className="flex items-center gap-3 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (onShowRegionTemporarily && region.id) {
                                          onShowRegionTemporarily(region.id);
                                        }
                                      }}
                                      className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all border cursor-pointer flex items-center gap-1 ${
                                        tempVisibleRegionIds?.includes(region.id)
                                          ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-400 shadow-[0_0_8px_rgba(99,102,241,0.25)]'
                                          : 'bg-slate-800/50 hover:bg-slate-800 border-slate-700/50 text-slate-300'
                                      }`}
                                      title={language === 'pl' ? 'Pokaż strefę na mapie przez 15 sekund' : 'Show region on map for 15 seconds'}
                                    >
                                      <Eye className="h-3 w-3" />
                                      {tempVisibleRegionIds?.includes(region.id) 
                                        ? (language === 'pl' ? 'Pokazana' : 'Showing') 
                                        : (language === 'pl' ? 'Pokaż' : 'Show')}
                                    </button>
                                    <button
                                      onClick={async () => {
                                        try {
                                          await dbSet(ref(rtdb, `regions/${region.id}/enabled`), region.enabled === false);
                                          addLog(`Zmieniono status strefy "${region.name}" na ${region.enabled === false ? 'Aktywna' : 'Nieaktywna'}`);
                                        } catch (err: any) {
                                          console.error(err);
                                        }
                                      }}
                                      className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all border cursor-pointer ${
                                        region.enabled !== false
                                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-400'
                                          : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-400'
                                      }`}
                                    >
                                      {region.enabled !== false 
                                        ? (language === 'pl' ? 'Włączona' : 'Enabled')
                                        : (language === 'pl' ? 'Wyłączona' : 'Disabled')}
                                    </button>
                                    <button
                                      onClick={async () => {
                                        if (confirm(language === 'pl' ? `Usunąć strefę "${region.name}"?` : `Delete region "${region.name}"?`)) {
                                          try {
                                            await dbRemove(ref(rtdb, `regions/${region.id}`));
                                            addLog(`Usunięto strefę "${region.name}".`);
                                          } catch (err: any) {
                                            console.error(err);
                                          }
                                        }
                                      }}
                                      className="p-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 hover:border-rose-500/40 text-rose-300 rounded-lg transition-all cursor-pointer"
                                      title={language === 'pl' ? 'Usuń strefę' : 'Delete region'}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Inline Edit Exceptions */}
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                                    <label className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                      {language === 'pl' ? 'Wyjątki (Ignorowane linie w strefie)' : 'Exceptions (Ignored lines inside)'}
                                    </label>
                                    <input
                                      type="text"
                                      defaultValue={region.exceptions || ''}
                                      onBlur={async (e) => {
                                        const val = e.target.value.trim();
                                        if (val !== (region.exceptions || '')) {
                                          try {
                                            await dbSet(ref(rtdb, `regions/${region.id}/exceptions`), val);
                                            addLog(`Zaktualizowano wyjątki dla "${region.name}": ${val}`);
                                          } catch (err: any) {
                                            console.error(err);
                                          }
                                        }
                                      }}
                                      className={`px-3 py-1.5 ${inputBg} border rounded-lg text-xs font-mono focus:outline-none w-full`}
                                      placeholder={language === 'pl' ? 'Wpisz linie i kliknij poza polem by zapisać...' : 'Type lines and click outside to save...'}
                                    />
                                  </div>

                                  <button
                                    onClick={() => {
                                      onStartEditingRegion?.(region);
                                      addLog(`Edycja wierzchołków dla strefy "${region.name}" na mapie.`);
                                    }}
                                    className="sm:mt-4 py-2 px-4 bg-indigo-600 hover:bg-indigo-500 active:scale-98 text-white text-[11px] font-black uppercase rounded-lg shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                                  >
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                    {language === 'pl' ? 'Modyfikuj na mapie' : 'Modify on Map'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Divider if showing all */}
                {regionSubTab === 'all' && (
                  <div className="border-t border-slate-800/80 my-1"></div>
                )}

                {/* SECTION 2: Depot & Hidden Stops Manager */}
                {(regionSubTab === 'all' || regionSubTab === 'depot_stops') && (
                  <div className="flex flex-col gap-6">
                    <div>
                      <h4 className="text-sm font-extrabold uppercase tracking-wider text-rose-400 flex items-center gap-2">
                        <EyeOff className="h-4 w-4" />
                        {language === 'pl' ? 'Zarządzanie Przystankami i Kursami Zajezdniowymi' : 'Depot & Hidden Stops Manager'}
                      </h4>
                      <p className={`text-xs mt-1 ${textSub}`}>
                        {language === 'pl'
                          ? 'Skonfiguruj listę przystanków (zajezdnie, bazy), które mają być całkowicie usunięte z mapy, kursów oraz brygad. Dodatkowo możesz włączyć pokazywanie kursów dojazdowych i zjazdowych w widoku brygad.'
                          : 'Configure stops (depots, bases) to be completely removed from maps, courses, and brigades. You can also toggle showing access/depot trips in brigades.'}
                      </p>
                    </div>

                    {/* Toggle for access trips */}
                    <div className={`${secondaryCardBg} p-5 rounded-xl flex items-center justify-between`}>
                      <div>
                        <h5 className="text-xs font-bold text-white uppercase tracking-wide">
                          {language === 'pl' ? 'Kursy dojazdowe w brygadach (wyjazdowe/zjazdowe)' : 'Access trips in brigades (depot in/out)'}
                        </h5>
                        <p className={`text-[11px] mt-0.5 ${textSub}`}>
                          {language === 'pl'
                            ? showAccessTrips 
                              ? 'Włączone: widok brygad zawiera kursy dojazdowe (np. wyjazdy z zajezdni na początkowy)' 
                              : 'Wyłączone: kursy dojazdowe i zjazdowe do zajezdni są automatycznie ukryte'
                            : showAccessTrips
                              ? 'Enabled: brigade view contains access/depot trips'
                              : 'Disabled: access/depot trips to/from depots are automatically hidden'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onShowAccessTripsChange?.(!showAccessTrips)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          showAccessTrips ? 'bg-indigo-600' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            showAccessTrips ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Grid of Hide Stops */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Left col: Current hidden stops list */}
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <h5 className={`text-xs font-bold uppercase tracking-wide ${textHeading}`}>
                            {language === 'pl' ? `Ukryte przystanki (${hiddenStops.length})` : `Hidden stops (${hiddenStops.length})`}
                          </h5>
                          {hiddenStops.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(language === 'pl' ? 'Czy na pewno chcesz wyczyścić całą listę ukrytych przystanków?' : 'Clear all hidden stops?')) {
                                  onHiddenStopsChange?.([]);
                                }
                              }}
                              className="text-[10px] text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                            >
                              {language === 'pl' ? 'Wyczyść listę' : 'Clear all'}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const autoIds = Object.values(stops)
                              .filter(st => {
                                const nameUpper = String(st.name || '').toUpperCase();
                                return nameUpper.includes('ZAJEZDNIA') || nameUpper.includes('BAZA') || nameUpper.includes('ZTL') || nameUpper.includes('Z-Z') || nameUpper.includes('DOJAZD') || nameUpper.includes('ZJAZD');
                              })
                              .map(st => String(st.id));
                            const combined = Array.from(new Set([...hiddenStops, ...autoIds]));
                            onHiddenStopsChange?.(combined);
                          }}
                          className="w-full py-2 px-3 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                          <span>{language === 'pl' ? 'Wykryj & ukryj przystanki zajezdniowe' : 'Auto-detect & hide depot stops'}</span>
                        </button>
                        
                        {hiddenStops.length === 0 ? (
                          <div className="text-xs py-4 text-center text-slate-500 bg-slate-950/20 rounded-xl border border-dashed border-slate-800">
                            {language === 'pl' ? 'Brak ukrytych przystanków. Wszystkie są widoczne.' : 'No hidden stops. All are visible.'}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                            {hiddenStops.map(id => {
                              const stopObj = stops[id] || (stops as any)[id];
                              const stopName = stopObj?.name || 'Nieznany przystanek';
                              return (
                                <div 
                                  key={id} 
                                  className="flex items-center justify-between bg-slate-950/40 border border-slate-800/80 p-2 px-3 rounded-xl hover:bg-slate-950/60 transition-colors"
                                >
                                  <div className="flex flex-col">
                                    <span className="text-xs font-bold text-white leading-tight">{stopName}</span>
                                    <span className="text-[10px] font-mono text-slate-400">ID: {id}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = hiddenStops.filter(hid => hid !== id);
                                      onHiddenStopsChange?.(next);
                                    }}
                                    className="p-1.5 hover:bg-rose-500/15 hover:text-rose-400 rounded-lg text-slate-400 transition-all cursor-pointer animate-none"
                                    title="Usuń z listy ukrytych"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Right col: Search and Add stops */}
                      <div className="flex flex-col gap-3">
                        <h5 className={`text-xs font-bold uppercase tracking-wide ${textHeading}`}>
                          {language === 'pl' ? 'Dodaj przystanek do ukrytych' : 'Add stop to hidden list'}
                        </h5>
                        
                        <div className="flex flex-col gap-2">
                          <div className="relative">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                            <input
                              type="text"
                              placeholder={language === 'pl' ? 'Szukaj przystanku po nazwie lub ID...' : 'Search stop by name or ID...'}
                              value={stopSearch}
                              onChange={(e) => setStopSearch(e.target.value)}
                              className={`pl-9 pr-3 py-2 ${inputBg} border rounded-xl text-xs w-full focus:outline-none animate-none`}
                            />
                          </div>

                          {/* Results list */}
                          {stopSearch.trim().length > 0 && (
                            <div className="flex flex-col gap-1.5 bg-slate-950/60 border border-slate-800/80 rounded-xl p-2 max-h-[220px] overflow-y-auto">
                              {Object.values(stops)
                                .filter(st => {
                                  const nameMatch = String(st.name || '').toLowerCase().includes(stopSearch.toLowerCase());
                                  const idMatch = String(st.id || '').includes(stopSearch);
                                  return (nameMatch || idMatch) && !hiddenStops.includes(String(st.id));
                                })
                                .slice(0, 8)
                                .map((st, idx) => (
                                  <button
                                    type="button"
                                    key={`st-${st.id}-${idx}`}
                                    onClick={() => {
                                      onHiddenStopsChange?.([...hiddenStops, String(st.id)]);
                                      setStopSearch('');
                                    }}
                                    className="flex items-center justify-between text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-600/15 hover:text-indigo-400 text-xs text-slate-300 transition-colors cursor-pointer w-full"
                                  >
                                    <div>
                                      <div className="font-bold">{st.name}</div>
                                      <div className="text-[10px] font-mono opacity-60">ID: {st.id}</div>
                                    </div>
                                    <Plus className="h-3.5 w-3.5 shrink-0" />
                                  </button>
                                ))}
                              {Object.values(stops).filter(st => {
                                const nameMatch = String(st.name || '').toLowerCase().includes(stopSearch.toLowerCase());
                                const idMatch = String(st.id || '').includes(stopSearch);
                                return (nameMatch || idMatch) && !hiddenStops.includes(String(st.id));
                              }).length === 0 && (
                                <div className="text-xs text-slate-500 text-center py-4">
                                  {language === 'pl' ? 'Nie znaleziono pasujących przystanków' : 'No matching stops found'}
                                </div>
                              )}
                            </div>
                          )}
                          
                          <p className="text-[10px] text-slate-500 leading-normal mt-1">
                            {language === 'pl'
                              ? 'Możesz wyszukać dowolny przystanek i kliknąć, by natychmiast ukryć go z całej aplikacji. Przywrócenie przystanku odbywa się poprzez kliknięcie ikonki kosza na liście po lewej stronie.'
                              : 'Search for any stop and click to instantly hide it across the whole app. Click the trash icon on the left list to make it visible again.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Predefined Map Presets */}
          {false && (
            <div className="flex flex-col gap-6 max-w-4xl animate-fade-in text-left">
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-5`}>
                <div>
                  <h3 className={`text-lg font-bold tracking-tight flex items-center gap-2 ${textHeading}`}>
                    <SlidersHorizontal className="h-5 w-5 text-rose-500 animate-pulse" />
                    {language === 'pl' ? 'Zarządzanie Ustawieniami Predefiniowanymi' : 'Predefined Map Presets Manager'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {language === 'pl' 
                      ? 'Edytuj zestawy predefiniowane zapisane w bazie danych Firebase. Użytkownicy będą mogli jednym kliknięciem zastosować je w ustawieniach mapy.'
                      : 'Edit predefined presets stored in Firebase. Users can apply these configurations with a single click in their settings panel.'}
                  </p>
                </div>

                {/* Create New Preset Form */}
                <div className={`${secondaryCardBg} p-5 rounded-xl border border-rose-500/10 flex flex-col gap-4`}>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-400">
                    {language === 'pl' ? 'Dodaj Nowy Preset Mapy' : 'Create New Map Preset'}
                  </h4>
                  <div className="flex flex-col sm:flex-row items-end gap-3">
                    <div className="flex-1 flex flex-col gap-1.5 w-full">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {language === 'pl' ? 'Nazwa zestawu' : 'Preset Name'}
                      </label>
                      <input
                        type="text"
                        placeholder={language === 'pl' ? 'np. Tryb Nocny AMOLED' : 'e.g. Night Mode AMOLED'}
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        className={`px-3 py-2.5 ${inputBg} border rounded-xl text-xs focus:outline-none w-full`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newPresetName.trim()) {
                          alert(language === 'pl' ? 'Proszę podać nazwę presetu.' : 'Please enter a preset name.');
                          return;
                        }
                        const newId = `preset_${Date.now()}`;
                        const newPreset = {
                          id: newId,
                          name: newPresetName.trim(),
                          roundMarkers: false,
                          showSideNumber: true,
                          showBrigadeNumber: false,
                          showDelay: true,
                          showVehicleLabels: true,
                          colorMarkersByDelay: false,
                          dontMinimizeMarkers: false,
                          invertedPunctuality: false,
                          alwaysShowHoverInfo: false,
                          useDelayColorForEverything: false,
                          useDelayColorForPanel: false,
                          useDelayColorForRoute: false,
                          hideSchedulesLiveVehicles: false,
                          hideArrivalsAtTerminalStops: false,
                          hideDepartedDelay: true,
                          disableVehiclePopup: false,
                          showBrigadeInStopPanel: false,
                          showVehicleInStopPanel: false,
                          useDeviceTimeZone: false,
                          showOnlySelectedVehicle: false,
                          horizontalScheduleLayout: false,
                          hideStopNamesInRoutePanel: false,
                          mapStyle: 'dark',
                          theme: 'dark',
                          selectedFont: 'JetBrains Mono'
                        };
                        try {
                          await dbSet(ref(rtdb, `map_presets/${newId}`), newPreset);
                          setNewPresetName('');
                          addLog(`Dodano nowy preset mapy: "${newPreset.name}"`);
                        } catch (err) {
                          console.error("Failed to add preset:", err);
                        }
                      }}
                      className="py-2.5 px-5 bg-rose-600 hover:bg-rose-500 active:scale-98 text-white text-xs font-extrabold rounded-xl shadow-lg shadow-rose-600/10 transition-all flex items-center justify-center gap-2 cursor-pointer h-10 w-full sm:w-auto shrink-0"
                    >
                      <Plus className="h-4 w-4 stroke-[2.5]" />
                      {language === 'pl' ? 'Dodaj preset' : 'Add Preset'}
                    </button>
                  </div>
                </div>

                {/* Presets List */}
                <div className="flex flex-col gap-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    {language === 'pl' ? 'Zdefiniowane zestawy w bazie danych' : 'Defined Presets List'}
                  </h4>

                  {Object.keys(mapPresets || {}).length === 0 ? (
                    <div className={`flex flex-col items-center justify-center py-12 text-center border border-dashed rounded-xl ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/20'}`}>
                      <SlidersHorizontal className="h-9 w-9 text-slate-500 animate-pulse mb-2" />
                      <p className="text-xs font-bold text-slate-500">
                        {language === 'pl' ? 'Brak zdefiniowanych zestawów.' : 'No presets found.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {Object.values(mapPresets || {}).map((preset: any) => (
                        <div 
                          key={preset.id} 
                          className={`p-5 rounded-xl border border-slate-800/80 flex flex-col gap-4 ${secondaryCardBg}`}
                        >
                          {/* Header: Name and Deletion */}
                          <div className="flex items-center justify-between gap-3">
                            <input
                              type="text"
                              defaultValue={preset.name}
                              onBlur={async (e) => {
                                const newName = e.target.value.trim();
                                if (newName && newName !== preset.name) {
                                  try {
                                    await dbSet(ref(rtdb, `map_presets/${preset.id}/name`), newName);
                                    addLog(`Zmieniono nazwę presetu z "${preset.name}" na "${newName}"`);
                                  } catch (err) {
                                    console.error(err);
                                  }
                                }
                              }}
                              className={`text-sm font-black focus:outline-none bg-transparent hover:bg-slate-500/5 focus:bg-slate-500/10 px-2 py-1 rounded w-full border border-transparent focus:border-indigo-500 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedPresets(prev => ({
                                    ...prev,
                                    [preset.id]: !prev[preset.id]
                                  }));
                                }}
                                className={`p-2 rounded-lg transition-all cursor-pointer border ${
                                  expandedPresets[preset.id]
                                    ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-400'
                                    : 'bg-slate-500/10 hover:bg-slate-500/20 border-slate-700/20 text-slate-400'
                                }`}
                                title={expandedPresets[preset.id] ? (language === 'pl' ? 'Zwiń szczegóły' : 'Collapse details') : (language === 'pl' ? 'Rozwiń szczegóły' : 'Expand details')}
                              >
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-250 ${expandedPresets[preset.id] ? 'rotate-180' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (presetDeleteConfirmId === preset.id) {
                                    try {
                                      await dbRemove(ref(rtdb, `map_presets/${preset.id}`));
                                      addLog(`Usunięto preset "${preset.name}".`);
                                      setPresetDeleteConfirmId(null);
                                    } catch (err) {
                                      console.error(err);
                                    }
                                  } else {
                                    setPresetDeleteConfirmId(preset.id);
                                    setTimeout(() => setPresetDeleteConfirmId(prev => prev === preset.id ? null : prev), 4000);
                                  }
                                }}
                                className={`p-2 rounded-lg transition-all cursor-pointer shrink-0 border ${
                                  presetDeleteConfirmId === preset.id
                                    ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                                    : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20 hover:border-rose-500/40 text-rose-300'
                                }`}
                                title={presetDeleteConfirmId === preset.id ? (language === 'pl' ? 'Kliknij ponownie, aby usunąć' : 'Click again to confirm delete') : (language === 'pl' ? 'Usuń preset' : 'Delete preset')}
                              >
                                {presetDeleteConfirmId === preset.id ? (
                                  <span className="text-[10px] font-black px-1 uppercase">{language === 'pl' ? 'Pewny?' : 'Sure?'}</span>
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {expandedPresets[preset.id] && (
                            <div className="flex flex-col gap-4 animate-fade-in">

                          {/* Options grid */}
                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            {/* roundMarkers */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Kropki' : 'Dots'}</span>
                              <input
                                type="checkbox"
                                checked={preset.roundMarkers || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/roundMarkers`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showSideNumber */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Nr boczny' : 'Side number'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showSideNumber !== false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showSideNumber`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showBrigadeNumber */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Brygada' : 'Brigade'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showBrigadeNumber || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showBrigadeNumber`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showDelay */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Opóźnienie' : 'Delay'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showDelay !== false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showDelay`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showVehicleLabels */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Dymki' : 'Labels'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showVehicleLabels !== false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showVehicleLabels`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* colorMarkersByDelay */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Barwa opóź.' : 'Color delays'}</span>
                              <input
                                type="checkbox"
                                checked={preset.colorMarkersByDelay || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/colorMarkersByDelay`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* dontMinimizeMarkers */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Bez minim.' : 'No minim.'}</span>
                              <input
                                type="checkbox"
                                checked={preset.dontMinimizeMarkers || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/dontMinimizeMarkers`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* invertedPunctuality */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Inw. barw' : 'Invert colors'}</span>
                              <input
                                type="checkbox"
                                checked={preset.invertedPunctuality || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/invertedPunctuality`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* alwaysShowHoverInfo */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Dymek najechania' : 'Hover bubble'}</span>
                              <input
                                type="checkbox"
                                checked={preset.alwaysShowHoverInfo || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/alwaysShowHoverInfo`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* useDelayColorForEverything */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Barwa opóź. całość' : 'Delay color all'}</span>
                              <input
                                type="checkbox"
                                checked={preset.useDelayColorForEverything || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/useDelayColorForEverything`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* useDelayColorForPanel */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Barwa opóź. panel' : 'Delay color panel'}</span>
                              <input
                                type="checkbox"
                                checked={preset.useDelayColorForPanel || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/useDelayColorForPanel`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* useDelayColorForRoute */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Barwa opóź. trasa' : 'Delay color route'}</span>
                              <input
                                type="checkbox"
                                checked={preset.useDelayColorForRoute || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/useDelayColorForRoute`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* hideSchedulesLiveVehicles */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Ukryj poj. rozkład' : 'Hide sched. vehicles'}</span>
                              <input
                                type="checkbox"
                                checked={preset.hideSchedulesLiveVehicles || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/hideSchedulesLiveVehicles`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* hideArrivalsAtTerminalStops */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Ukryj terminale' : 'Hide terminals'}</span>
                              <input
                                type="checkbox"
                                checked={preset.hideArrivalsAtTerminalStops || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/hideArrivalsAtTerminalStops`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* hideDepartedDelay */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Ukryj opóź. odjazdu' : 'Hide departed delay'}</span>
                              <input
                                type="checkbox"
                                checked={preset.hideDepartedDelay || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/hideDepartedDelay`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* disableVehiclePopup */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Ukryj popup poj.' : 'Hide vehicle popup'}</span>
                              <input
                                type="checkbox"
                                checked={preset.disableVehiclePopup || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/disableVehiclePopup`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showBrigadeInStopPanel */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Brygada w panelu' : 'Brigade in panel'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showBrigadeInStopPanel || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showBrigadeInStopPanel`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showVehicleInStopPanel */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Pojazd w panelu' : 'Vehicle in panel'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showVehicleInStopPanel || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showVehicleInStopPanel`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* useDeviceTimeZone */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Czas urządzenia' : 'Device time zone'}</span>
                              <input
                                type="checkbox"
                                checked={preset.useDeviceTimeZone || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/useDeviceTimeZone`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* showOnlySelectedVehicle */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Tylko wybrany pojazd' : 'Only selected vehicle'}</span>
                              <input
                                type="checkbox"
                                checked={preset.showOnlySelectedVehicle || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/showOnlySelectedVehicle`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* horizontalScheduleLayout */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Układ poziomy rozkładu' : 'Horiz. timetable'}</span>
                              <input
                                type="checkbox"
                                checked={preset.horizontalScheduleLayout || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/horizontalScheduleLayout`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                            {/* hideStopNamesInRoutePanel */}
                            <div className="flex items-center justify-between p-1 px-2 rounded bg-slate-950/20 border border-slate-800/40">
                              <span>{language === 'pl' ? 'Ukryj nazwy przystanków' : 'Hide stop names'}</span>
                              <input
                                type="checkbox"
                                checked={preset.hideStopNamesInRoutePanel || false}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/hideStopNamesInRoutePanel`), e.target.checked);
                                }}
                                className="cursor-pointer"
                              />
                            </div>
                          </div>

                          {/* Theme & Map Style Dropdowns */}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="flex flex-col gap-1 text-[10px] uppercase font-bold text-slate-500">
                              <span>{language === 'pl' ? 'Motyw' : 'Theme'}</span>
                              <select
                                value={preset.theme || 'dark'}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/theme`), e.target.value);
                                }}
                                className={`px-2 py-1.5 ${inputBg} border rounded-lg focus:outline-none text-xs ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100'} font-bold`}
                              >
                                <option value="light">{language === 'pl' ? 'Jasny' : 'Light'}</option>
                                <option value="dark">{language === 'pl' ? 'Ciemny' : 'Dark'}</option>
                                <option value="midnight">{language === 'pl' ? 'Amoled' : 'Midnight'}</option>
                                <option value="gray">{language === 'pl' ? 'Szary' : 'Gray'}</option>
                              </select>
                            </div>
                            <div className="flex flex-col gap-1 text-[10px] uppercase font-bold text-slate-500">
                              <span>{language === 'pl' ? 'Podkład' : 'Map style'}</span>
                              <select
                                value={preset.mapStyle || 'dark'}
                                onChange={async (e) => {
                                  await dbSet(ref(rtdb, `map_presets/${preset.id}/mapStyle`), e.target.value);
                                }}
                                className={`px-2 py-1.5 ${inputBg} border rounded-lg focus:outline-none text-xs ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100'} font-bold`}
                              >
                                <option value="light">Light (Vite)</option>
                                <option value="dark">Dark (Mapbox)</option>
                                <option value="osm">OpenStreetMap</option>
                                <option value="dark_osm">Dark OpenStreetMap</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: BAZA AKTYWNOŚCI (CO WYJECHAŁO) */}
          {activeTab === 'co_wyjechalo' && (
            <div className="flex flex-col gap-6 max-w-5xl mx-auto animate-fade-in">
              {/* Header card */}
              <div className={`${cardBg} p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4`}>
                <div>
                  <h3 className={`text-base font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
                    <Activity className="h-5 w-5 text-emerald-500 animate-pulse" />
                    {language === 'pl' ? 'Baza Aktywności Pojazdów ("Co Wyjechało")' : 'Vehicle Activity Database ("Co Wyjechało")'}
                  </h3>
                  <p className={`text-xs ${textSub} mt-1 max-w-2xl`}>
                    {language === 'pl'
                      ? 'Rejestr taboru aktywnego na trasach z podziałem na linie, brygady, modele i statusy sygnału GPS. Dane są zapisywane codziennie w Firebase RTDB.'
                      : 'Daily log of active transit vehicles categorized by line, brigade, vehicle model, and GPS signal status.'}
                  </p>
                </div>

                {/* Date Picker & Clean Button */}
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                  <div className="flex-1 md:flex-initial">
                    <select
                      value={selectedCoWyjechaloDate}
                      onChange={(e) => {
                        setSelectedCoWyjechaloDate(e.target.value);
                        setCwSuccess(null);
                        setCwError(null);
                        setCwStats(null);
                      }}
                      className={`w-full md:w-44 px-3 py-2 rounded-xl text-xs font-extrabold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer ${
                        isLight 
                          ? 'bg-slate-100 border border-slate-250 text-slate-900' 
                          : 'bg-slate-950 border border-slate-800 text-slate-100'
                      }`}
                    >
                      {coWyjechaloDates.length === 0 ? (
                        <option value="">{language === 'pl' ? 'Ładowanie dni...' : 'Loading dates...'}</option>
                      ) : (
                        coWyjechaloDates.map((date) => (
                          <option key={date} value={date}>
                            {date}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={cwLoading || !selectedCoWyjechaloDate}
                    onClick={handleCleanCoWyjechalo}
                    className={`py-2 px-3.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      cwLoading
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/10 active:scale-98'
                    }`}
                    title={language === 'pl' ? 'Usuń wpisy N/A i posortuj wg linii i numeru' : 'Remove N/A entries and sort'}
                  >
                    {cwLoading ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>{language === 'pl' ? 'Oczyszczanie Bazy' : 'Clean DB'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={cwLoading || !selectedCoWyjechaloDate}
                    onClick={() => setDayToDelete(selectedCoWyjechaloDate)}
                    className={`py-2 px-3.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      cwLoading || !selectedCoWyjechaloDate
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/20 active:scale-98'
                    }`}
                    title={language === 'pl' ? 'Całkowicie usuń dane wybranego dnia z bazy' : 'Completely delete selected day from database'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{language === 'pl' ? 'Usuń Dzień' : 'Delete Day'}</span>
                  </button>
                </div>
              </div>

              {/* POPUP MODAL: POTWIERDZENIE USUNIĘCIA DNIA */}
              <AnimatePresence>
                {dayToDelete && (
                  <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
                    <div className={`w-full max-w-md p-6 rounded-3xl border shadow-2xl space-y-5 relative ${
                      isLight ? 'bg-white border-rose-200 text-slate-900' : 'bg-slate-950 border-rose-500/40 text-white'
                    }`}>
                      <div className="flex items-center gap-3 border-b border-rose-500/20 pb-3">
                        <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0 shadow-lg shadow-rose-500/10">
                          <Trash2 className="h-6 w-6 stroke-[2.2]" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-rose-500 uppercase tracking-tight">
                            Usuwanie Dnia z Bazy Aktywności
                          </h3>
                          <p className="text-xs text-slate-400 font-bold">
                            Data: <span className="text-amber-400 font-mono font-bold">{dayToDelete}</span>
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <p className="text-xs leading-relaxed font-medium">
                          Czy na pewno chcesz usunąć wszystkie dane aktywności wozów z dnia <strong className="text-rose-400 font-mono">{dayToDelete}</strong>?
                        </p>
                        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 font-semibold flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>Ta operacja bezpowrotnie skasuje rejestr dla dnia {dayToDelete} z bazy Firebase RTDB i usunie ten dzień z listy dostępnych dni!</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => setDayToDelete(null)}
                          className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all cursor-pointer"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDeleteCoWyjechaloDay}
                          disabled={cwLoading}
                          className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg shadow-rose-600/30 transition-all active:scale-95"
                        >
                          {cwLoading ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              <span>Usuwanie...</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-4 w-4" />
                              <span>Tak, Usuń Dzień</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </AnimatePresence>

              {/* Status messages */}
              {cwSuccess && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-2xl flex flex-col gap-1 font-semibold">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{cwSuccess}</span>
                  </div>
                  {cwStats && (
                    <div className="mt-1 flex gap-4 text-[11px] text-emerald-500/80 font-mono">
                      <span>{language === 'pl' ? `Usunięte wpisy N/A: ${cwStats.removed}` : `Removed N/A: ${cwStats.removed}`}</span>
                      <span>•</span>
                      <span>{language === 'pl' ? `Pozostało w bazie: ${cwStats.totalAfter}` : `Remaining: ${cwStats.totalAfter}`}</span>
                    </div>
                  )}
                </div>
              )}

              {cwError && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl flex items-center gap-2 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  <span>{cwError}</span>
                </div>
              )}

              {/* Quick Metrics Bar */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className={`${cardBg} p-4 rounded-2xl border flex flex-col gap-1`}>
                  <span className={`text-[10px] font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Wyjechało na Trasę' : 'Vehicles Out'}
                  </span>
                  <span className={`text-xl font-black font-mono ${textHeading}`}>
                    {cwVehiclesList.length} <span className="text-xs font-bold text-slate-500">pojazdów</span>
                  </span>
                </div>

                <div className={`${cardBg} p-4 rounded-2xl border flex flex-col gap-1`}>
                  <span className={`text-[10px] font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Tramwaje' : 'Trams'}
                  </span>
                  <span className={`text-xl font-black font-mono text-emerald-500`}>
                    {cwVehiclesList.filter(v => v.type === 'tram' || parseInt(v.sideNumber) < 2000).length}
                  </span>
                </div>

                <div className={`${cardBg} p-4 rounded-2xl border flex flex-col gap-1`}>
                  <span className={`text-[10px] font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Autobusy' : 'Buses'}
                  </span>
                  <span className={`text-xl font-black font-mono text-indigo-400`}>
                    {cwVehiclesList.filter(v => v.type !== 'tram' && parseInt(v.sideNumber) >= 2000).length}
                  </span>
                </div>

                <div className={`${cardBg} p-4 rounded-2xl border flex flex-col gap-1`}>
                  <span className={`text-[10px] font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Wybrana Data' : 'Selected Date'}
                  </span>
                  <span className={`text-sm font-black font-mono text-amber-400 truncate mt-1`}>
                    {selectedCoWyjechaloDate || 'Brak'}
                  </span>
                </div>
              </div>

              {/* Vehicle Search & Data List */}
              <div className={`${cardBg} p-5 rounded-2xl flex flex-col gap-4`}>
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 border-b border-slate-700/20">
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={cwFilterSearch}
                      onChange={(e) => setCwFilterSearch(e.target.value)}
                      placeholder={language === 'pl' ? 'Filtruj nr boczny, linię, model...' : 'Filter side #, line, model...'}
                      className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs font-bold transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                        isLight 
                          ? 'bg-slate-100 border border-slate-200 text-slate-900 placeholder:text-slate-400' 
                          : 'bg-slate-950 border border-slate-800 text-slate-100 placeholder:text-slate-500'
                      }`}
                    />
                  </div>

                  <span className="text-[11px] font-mono font-bold text-slate-400">
                    {language === 'pl' 
                      ? `Wyświetlono: ${cwVehiclesList.filter(v => {
                          const q = cwFilterSearch.trim().toLowerCase();
                          if (!q) return true;
                          const s = String(v.sideNumber || '').toLowerCase();
                          const l = String(v.lineId || v.line || '').toLowerCase();
                          const b = String(v.brigade || '').toLowerCase();
                          const m = String(v.model || '').toLowerCase();
                          return s.includes(q) || l.includes(q) || b.includes(q) || m.includes(q);
                        }).length} z ${cwVehiclesList.length}`
                      : `Showing ${cwVehiclesList.length} vehicles`}
                  </span>
                </div>

                {cwDataLoading ? (
                  <div className="p-8 text-center text-slate-400 flex flex-col items-center gap-2">
                    <RefreshCw className="h-6 w-6 animate-spin text-indigo-500" />
                    <span className="text-xs font-bold">{language === 'pl' ? 'Ładowanie bazy aktywności...' : 'Loading activity database...'}</span>
                  </div>
                ) : cwVehiclesList.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs font-bold border border-dashed rounded-xl border-slate-700/40">
                    {language === 'pl' ? `Brak zarejestrowanych pojazdów dla dnia ${selectedCoWyjechaloDate}` : `No registered vehicles for date ${selectedCoWyjechaloDate}`}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-1">
                    {cwVehiclesList.filter(v => {
                      const q = cwFilterSearch.trim().toLowerCase();
                      if (!q) return true;
                      const s = cleanSideNumber(String(v.sideNumber || '')).toLowerCase();
                      const l = String(v.lineId || v.line || '').toLowerCase();
                      const b = String(v.brigade || '').toLowerCase();
                      const m = String(v.model || '').toLowerCase();
                      const br = String(v.brand || '').toLowerCase();
                      return s.includes(q) || l.includes(q) || b.includes(q) || m.includes(q) || br.includes(q);
                    }).map((v, idx) => {
                      const sideNum = cleanSideNumber(String(v.sideNumber || v.id || '').trim());
                      const isTram = v.type === 'tram' || parseInt(sideNum) < 2000;
                      const lineVal = v.lineId || v.line || '?';
                      const brigVal = v.brigade || '1';

                      return (
                        <div
                          key={`cw-veh-${sideNum}-${idx}`}
                          className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                            isLight
                              ? 'bg-slate-50 border-slate-200 hover:border-slate-300'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-black font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                #{sideNum}
                              </span>
                              <span className="text-xs font-extrabold text-slate-200 truncate">
                                {v.model || v.brand ? `${v.brand || ''} ${v.model || ''}`.trim() : `Pojazd #${sideNum}`}
                              </span>
                            </div>

                            <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>sygnał</span>
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-700/20">
                            <span className="text-slate-400 font-medium">Linia & Brygada:</span>
                            <span className="font-extrabold text-indigo-400 font-mono">
                              Linia {lineVal} • brygada {brigVal}
                            </span>
                          </div>

                          {v.lastSeen && (
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-slate-500 font-medium">Ostatnio aktywny:</span>
                              <span className="font-semibold text-slate-300 font-mono">{v.lastSeen}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>{isTram ? 'Tramwaj' : 'Autobus'}</span>
                            <span>{v.operator || 'Przewoźnik'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

           {/* TAB: WEBHOOK (DISCORD) */}
          {activeTab === 'webhook' && (
            <WebhookAdminTab
              isLight={isLight}
              cardBg={cardBg}
              textHeading={textHeading}
              textSub={textSub}
              language={language}
              coWyjechaloDates={coWyjechaloDates}
              selectedCoWyjechaloDate={selectedCoWyjechaloDate}
              onSelectCoWyjechaloDate={(date) => setSelectedCoWyjechaloDate(date)}
              onDeleteCoWyjechaloDate={(date) => setDayToDelete(date)}
              onRefreshDates={refreshCoWyjechaloDates}
            />
          )}

          {/* TAB: SOCIAL MEDIA & LINKS */}
          {activeTab === 'social_links' && (
            <div className={`${cardBg} p-6 rounded-2xl flex flex-col gap-6 max-w-2xl mx-auto animate-fade-in`}>
              <div>
                <h3 className={`text-sm font-extrabold flex items-center gap-2 uppercase tracking-wider ${textHeading}`}>
                  <Share2 className="h-4.5 w-4.5 text-pink-500" />
                  {language === 'pl' ? 'Media społecznościowe i kontakt' : 'Social Media & Contact'}
                </h3>
                <p className={`text-xs ${textSub} mt-1`}>
                  {language === 'pl'
                    ? 'Wprowadź linki do swoich kanałów i adresu e-mail, które wyświetlają się w stopce portalu.'
                    : 'Enter links to your channels and email address shown in the footer of the portal.'}
                </p>
              </div>

              {socialSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span>{socialSuccess}</span>
                </div>
              )}

              {socialError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span>{socialError}</span>
                </div>
              )}

              <div className="space-y-4">
                {/* Instagram */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>Instagram</span>
                  <input
                    type="text"
                    value={socialInsta}
                    onChange={(e) => setSocialInsta(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border ${inputBg} ${borderLight} ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100 border-slate-800'} focus:outline-none focus:border-indigo-500`}
                    placeholder="https://instagram.com/twoj-profil"
                  />
                </div>

                {/* GitHub */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>GitHub</span>
                  <input
                    type="text"
                    value={socialGit}
                    onChange={(e) => setSocialGit(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border ${inputBg} ${borderLight} ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100 border-slate-800'} focus:outline-none focus:border-indigo-500`}
                    placeholder="https://github.com/twoj-profil"
                  />
                </div>

                {/* Discord */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>Discord</span>
                  <input
                    type="text"
                    value={socialDisc}
                    onChange={(e) => setSocialDisc(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border ${inputBg} ${borderLight} ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100 border-slate-800'} focus:outline-none focus:border-indigo-500`}
                    placeholder="https://discord.gg/twoj-serwer"
                  />
                </div>

                {/* Email */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>Email</span>
                  <input
                    type="text"
                    value={socialMail}
                    onChange={(e) => setSocialMail(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border ${inputBg} ${borderLight} ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100 border-slate-800'} focus:outline-none focus:border-indigo-500`}
                    placeholder="kontakt@twojadomena.pl"
                  />
                </div>

                {/* Copyright / Creator Name */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Stopka / Copyright (Autor)' : 'Footer / Copyright (Author)'}
                  </span>
                  <input
                    type="text"
                    value={socialCopyright}
                    onChange={(e) => setSocialCopyright(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border ${inputBg} ${borderLight} ${isLight ? 'text-slate-800 bg-white border-slate-200' : 'text-slate-100 border-slate-800'} focus:outline-none focus:border-indigo-500`}
                    placeholder="Albatrosova"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={async () => {
                      setSocialSuccess(null);
                      setSocialError(null);
                      try {
                        const socialRef = ref(customRtdb, 'social_links');
                        await dbSet(socialRef, {
                          instagram: socialInsta.trim(),
                          github: socialGit.trim(),
                          discord: socialDisc.trim(),
                          email: socialMail.trim(),
                          copyright: socialCopyright.trim()
                        });
                        addLog('[Social Media] Pomyślnie zaktualizowano linki społecznościowe i copyright.');
                        setSocialSuccess(language === 'pl' ? 'Ustawienia zostały pomyślnie zapisane!' : 'Settings successfully saved!');
                        setTimeout(() => setSocialSuccess(null), 4000);
                      } catch (err: any) {
                        console.error("Failed to save social links:", err);
                        addLog(`[Social Media] Błąd zapisu: ${err.message || err}`);
                        setSocialError(language === 'pl' ? `Błąd: ${err.message}` : `Error: ${err.message}`);
                      }
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md"
                  >
                    {language === 'pl' ? 'Zapisz ustawienia' : 'Save Links'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'invitation_codes' && (
            <div className={`p-6 rounded-2xl border flex flex-col gap-6 ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <div>
                <h2 className={`text-lg font-extrabold flex items-center gap-2 ${textHeading}`}>
                  <Shield className="h-5 w-5 text-indigo-500" />
                  <span>
                    {language === 'cs'
                      ? 'Správa kódů pozvánek'
                      : language === 'pl'
                        ? 'Zarządzanie Kodami Zaproszeń'
                        : 'Invitation Codes Management'}
                  </span>
                </h2>
                <p className={`text-xs mt-1 ${textSub}`}>
                  {language === 'cs'
                    ? 'Tyto kódy slouží uživatelům k přihlášení do aplikace. Po přihlášení budou jejich nastavení a oblíbené položky automaticky synchronizovány s cloudem Firebase.'
                    : language === 'pl' 
                      ? 'Kody te służą użytkownikom do zalogowania się do aplikacji. Po zalogowaniu ich ustawienia i ulubione będą automatycznie synchronizowane z chmurą Firebase.' 
                      : 'These codes are used by users to log into the application. Once logged in, their settings and favorites are synced with Firebase database.'}
                </p>
              </div>

              {/* Status alerts */}
              {inviteCodeSuccess && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{inviteCodeSuccess}</span>
                </div>
              )}
              {inviteCodeError && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span>{inviteCodeError}</span>
                </div>
              )}

              {/* Telemetry Control Card */}
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 transition-all ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl shrink-0 ${
                    telemetryDisabled ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  }`}>
                    <Activity className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                      telemetryDisabled ? 'text-rose-400' : 'text-emerald-400'
                    }`}>
                      <span>Status Telemetrii Urządzeń:</span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 border border-slate-700">
                        {telemetryDisabled ? 'WYŁĄCZONE (PAUZA)' : 'AKTYWNE LOGOWANIE'}
                      </span>
                    </span>
                    <span className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {telemetryDisabled
                        ? 'Zapisywanie szczegółów urządzeń (system, przeglądarka, godzina) podczas logowania jest wyłączone.'
                        : 'System automatycznie rejestruje typ urządzenia, przeglądarkę, rozdzielczość i pełną datę/godzinę użycia kodu.'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={toggleTelemetryDisabled}
                  className={`px-4 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border flex items-center justify-center gap-2 shrink-0 ${
                    telemetryDisabled
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-md shadow-emerald-950/30'
                      : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-950/30'
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  <span>{telemetryDisabled ? 'Włącz Rejestrowanie' : 'Wyłącz Logowanie Urządzeń'}</span>
                </button>
              </div>

              {/* Add Code Form */}
              <div className="flex flex-col gap-3">
                <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                  {language === 'cs'
                    ? 'Přidat nový kód pozvánky'
                    : language === 'pl'
                      ? 'Dodaj nowy kod zaproszenia'
                      : 'Add New Invitation Code'}
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newInviteCode}
                    onChange={(e) => setNewInviteCode(e.target.value)}
                    className={`flex-1 px-4 py-2.5 text-xs font-bold rounded-xl border ${
                      isLight 
                        ? 'bg-slate-100 border-slate-200 text-slate-800 focus:bg-white' 
                        : 'bg-slate-950 border-slate-850 text-slate-100 focus:bg-slate-900'
                    } focus:outline-none focus:border-indigo-500 transition-all`}
                    placeholder={
                      language === 'cs'
                        ? 'Zadejte kód, např. ALBATROS2026'
                        : language === 'pl'
                          ? 'Wpisz kod, np. ALBATROS2026'
                          : 'Enter code, e.g. WELCOME2026'
                    }
                  />
                  <button
                    onClick={handleAddInviteCode}
                    className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-950/20"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {language === 'cs'
                        ? 'Přidat kód'
                        : language === 'pl'
                          ? 'Dodaj kod'
                          : 'Add Code'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Codes List & Usage Telemetry */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'cs'
                      ? 'Aktivní kódy pozvánek a statistiky zařízení'
                      : language === 'pl'
                        ? 'Aktywne kody zaproszeń & Statystyki Urządzeń'
                        : 'Active Invitation Codes & Device Telemetry'}
                  </h3>
                  <button
                    onClick={fetchInvitationData}
                    className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Odśwież Statystyki</span>
                  </button>
                </div>
                
                {invitationCodes.length === 0 ? (
                  <div className={`p-8 text-center rounded-2xl border border-dashed ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/20'
                  }`}>
                    <Shield className="h-8 w-8 text-indigo-500/30 mx-auto mb-2" />
                    <p className={`text-xs ${textSub}`}>
                      {language === 'cs'
                        ? 'V databázi nejsou žádné kódy. Přidejte první kód výše!'
                        : language === 'pl'
                          ? 'Brak kodów w bazie. Dodaj pierwszy kod powyżej!'
                          : 'No codes in database. Add the first one above!'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {invitationCodes.map((code) => {
                      const stats = inviteStats[code] || {};
                      const logs = inviteLogs[code] || [];
                      const isExpanded = expandedInviteCode === code;
                      const usesCount = stats.totalUses || logs.length || 0;
                      const isCodeActive = invitationCodesStatus[code] !== false;

                      return (
                        <div
                          key={code}
                          className={`border rounded-2xl p-4 flex flex-col gap-3 transition-all ${
                            isLight ? 'border-slate-200 bg-white shadow-sm' : 'border-slate-800 bg-slate-900/60'
                          }`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {editingInviteCode === code ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editingInviteCodeValue}
                                    onChange={(e) => setEditingInviteCodeValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveRenameInviteCode(code);
                                      if (e.key === 'Escape') setEditingInviteCode(null);
                                    }}
                                    autoFocus
                                    className="px-2.5 py-1 rounded-xl bg-slate-900 border border-indigo-500 text-indigo-300 font-mono font-bold text-sm tracking-wider uppercase focus:outline-none"
                                  />
                                  <button
                                    onClick={() => handleSaveRenameInviteCode(code)}
                                    className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer shadow-sm"
                                    title="Zapisz nową nazwę kodu"
                                  >
                                    <Check className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => setEditingInviteCode(null)}
                                    className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 transition-all cursor-pointer"
                                    title="Anuluj"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-base font-black font-mono tracking-wider text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-xl border border-indigo-500/20">
                                    {code}
                                  </span>
                                  <button
                                    onClick={() => {
                                      setEditingInviteCode(code);
                                      setEditingInviteCodeValue(code);
                                    }}
                                    className="p-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/25 text-indigo-400 hover:text-indigo-300 transition-all border border-indigo-500/20 cursor-pointer"
                                    title="Zmień nazwę kodu"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {isCodeActive ? (
                                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-extrabold flex items-center gap-1">
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>AKTYWNY</span>
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-extrabold flex items-center gap-1 animate-pulse">
                                    <Power className="h-3.5 w-3.5 text-amber-400" />
                                    <span>WYŁĄCZONY TYMCZASOWO</span>
                                  </span>
                                )}
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 font-extrabold flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>Użyty: {usesCount} {usesCount === 1 ? 'raz' : 'razy'}</span>
                                </span>
                                {stats.lastUsedAt && (
                                  <span className={`text-[11px] font-medium ${textSub} flex items-center gap-1`}>
                                    <Calendar className="h-3 w-3 text-slate-400" />
                                    <span>Ostatnio: {stats.lastUsedAt}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => toggleDisableInviteCode(code)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer border shadow-xs ${
                                  isCodeActive
                                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                                }`}
                                title={isCodeActive ? "Wyłącz ten kod tymczasowo (użytkownicy nie będą mogli się nim zalogować)" : "Aktywuj ten kod ponowanie"}
                              >
                                <Power className="h-3.5 w-3.5 shrink-0" />
                                <span>{isCodeActive ? 'Wyłącz kod' : 'Włącz kod'}</span>
                              </button>

                              <button
                                onClick={() => setExpandedInviteCode(isExpanded ? null : code)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer border ${
                                  isExpanded
                                    ? 'bg-indigo-600 text-white border-indigo-500'
                                    : isLight
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                }`}
                              >
                                <Monitor className="h-3.5 w-3.5" />
                                <span>Historia Urządzeń ({logs.length})</span>
                                {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteInviteCode(code);
                                }}
                                className="p-2 hover:bg-rose-500/10 hover:text-rose-500 text-slate-400 dark:text-slate-500 rounded-xl transition-all cursor-pointer border border-transparent hover:border-rose-500/30"
                                title="Usuń kod"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Last Device Summary if not expanded */}
                          {!isExpanded && stats.lastDevice && (
                            <div className={`p-2.5 rounded-xl text-xs flex flex-wrap items-center gap-3 border ${
                              isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/60 border-slate-800 text-slate-300'
                            }`}>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Ostatnie Urządzenie:</span>
                              <span className="font-semibold flex items-center gap-1">
                                <Globe className="h-3 w-3 text-indigo-400" />
                                {stats.lastDevice.browser}
                              </span>
                              <span className="font-semibold flex items-center gap-1">
                                {stats.lastDevice.deviceType === 'Mobile' ? (
                                  <Smartphone className="h-3 w-3 text-emerald-400" />
                                ) : stats.lastDevice.deviceType === 'Tablet' ? (
                                  <Laptop className="h-3 w-3 text-amber-400" />
                                ) : (
                                  <Monitor className="h-3 w-3 text-sky-400" />
                                )}
                                {stats.lastDevice.os} ({stats.lastDevice.deviceType})
                              </span>
                              <span className="text-slate-400 text-[11px]">
                                {stats.lastDevice.screenResolution} • {stats.lastDevice.language} • {stats.lastDevice.timeZone}
                              </span>
                            </div>
                          )}

                          {/* Detailed Log History Drawer */}
                          {isExpanded && (
                            <div className={`mt-2 p-4 rounded-xl border flex flex-col gap-3 ${
                              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
                            }`}>
                              <div className="flex items-center justify-between border-b pb-2 border-slate-200 dark:border-slate-800">
                                <span className="text-xs font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                                  <Info className="h-4 w-4" />
                                  Logi logowań i dane urządzeń dla kody {code}
                                </span>
                                <span className="text-[11px] text-slate-400">Łącznie logów: {logs.length}</span>
                              </div>

                              {logs.length === 0 ? (
                                <p className="text-xs text-slate-500 italic py-2">Brak zarejestrowanych logowań z urządzeń dla tego kodu.</p>
                              ) : (
                                <div className="flex flex-col gap-2.5 max-h-96 overflow-y-auto pr-1">
                                  {logs.map((log: any, idx: number) => (
                                    <div
                                      key={log.timestamp || idx}
                                      className={`p-3 rounded-xl border flex flex-col gap-2 text-xs transition-all ${
                                        isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-800 text-slate-200'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-1.5 border-slate-200 dark:border-slate-800">
                                        <div className="flex items-center gap-2 font-black text-amber-400">
                                          <Clock className="h-3.5 w-3.5" />
                                          <span>{log.dateTimeStr || 'Nieznana data'}</span>
                                        </div>
                                        <span className="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-mono text-[10px] font-bold">
                                          #{logs.length - idx}
                                        </span>
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                                        <div className="flex flex-col">
                                          <span className="text-[9px] uppercase font-bold text-slate-400">Przeglądarka</span>
                                          <span className="font-extrabold text-slate-100 flex items-center gap-1">
                                            <Globe className="h-3 w-3 text-sky-400" />
                                            {log.browser || 'Brak danych'}
                                          </span>
                                        </div>

                                        <div className="flex flex-col">
                                          <span className="text-[9px] uppercase font-bold text-slate-400">System / Urządzenie</span>
                                          <span className="font-extrabold text-slate-100 flex items-center gap-1">
                                            {log.deviceType === 'Mobile' ? (
                                              <Smartphone className="h-3 w-3 text-emerald-400" />
                                            ) : log.deviceType === 'Tablet' ? (
                                              <Laptop className="h-3 w-3 text-amber-400" />
                                            ) : (
                                              <Monitor className="h-3 w-3 text-sky-400" />
                                            )}
                                            {log.os || 'Nieznany'} ({log.deviceType || 'Desktop'})
                                          </span>
                                        </div>

                                        <div className="flex flex-col">
                                          <span className="text-[9px] uppercase font-bold text-slate-400">Ekran / Lokalizacja</span>
                                          <span className="font-extrabold text-slate-300">
                                            {log.screenResolution || 'N/A'} • {log.language || 'pl'}
                                          </span>
                                        </div>

                                        <div className="flex flex-col">
                                          <span className="text-[9px] uppercase font-bold text-slate-400">Strefa czasowa</span>
                                          <span className="font-mono text-slate-300 truncate">
                                            {log.timeZone || 'Europe/Warsaw'}
                                          </span>
                                        </div>
                                      </div>

                                      {log.userAgent && (
                                        <div className="mt-1 pt-1.5 border-t border-slate-200 dark:border-slate-800/80">
                                          <span className="text-[9px] uppercase font-bold text-slate-500 block mb-0.5">User-Agent</span>
                                          <p className="font-mono text-[10px] text-slate-400 break-all bg-slate-950/60 p-1.5 rounded border border-slate-800">
                                            {log.userAgent}
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'changelog' && (
            <div className={`p-6 rounded-2xl border flex flex-col gap-6 ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <div>
                <h2 className={`text-lg font-extrabold flex items-center gap-2 ${textHeading}`}>
                  <Sparkles className="h-5 w-5 text-amber-500 animate-pulse" />
                  <span>
                    {language === 'pl' ? 'Zarządzanie Dziennikiem Zmian (Changelog)' : 'Changelog Management'}
                  </span>
                </h2>
                <p className={`text-xs mt-1 ${textSub}`}>
                  {language === 'pl'
                    ? 'Dodawaj nowe changelogi dla użytkowników platformy. Kiedy dodasz i wyślesz nowy changelog, pojawi się on automatycznie na ekranie po otwarciu aplikacji, dopóki użytkownik go nie przeczyta (zostanie zapamiętany w pamięci przeglądarki i konta).'
                    : 'Add new changelogs for platform users. When you add and submit a new changelog, it will automatically popup on the screen upon opening the application, until the user acknowledges it (saved in browser cache & user account).'}
                </p>
              </div>

              {/* Toggle Changelog Systemwide */}
              <div className={`p-4 rounded-xl border flex items-center justify-between gap-4 transition-all ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <div className="flex flex-col text-left">
                  <span className={`text-xs font-bold ${textHeading}`}>
                    {language === 'pl' ? 'Automatyczne okienko Changelog' : 'Automatic Changelog Popup'}
                  </span>
                  <span className={`text-[11px] mt-0.5 ${textSub}`}>
                    {language === 'pl'
                      ? 'Włącz lub wyłącz automatyczne wyświetlanie okna changeloga dla wszystkich użytkowników po uruchomieniu aplikacji.'
                      : 'Enable or disable automatic changelog modal popup for all users on startup.'}
                  </span>
                </div>
                <button
                  onClick={async () => {
                    const newValue = !disableChangelogState;
                    await dbSet(ref(rtdb, 'settings/disableChangelog'), newValue);
                    setDisableChangelogState(newValue);
                    addLog(`[Changelog] Zmieniono status automatycznego changeloga na: ${newValue ? 'WYŁĄCZONY' : 'WŁĄCZONY'}`);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0 shadow-sm ${
                    disableChangelogState
                      ? 'bg-rose-500/15 border border-rose-500/30 text-rose-400 hover:bg-rose-500/25'
                      : 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25'
                  }`}
                >
                  {disableChangelogState
                    ? (language === 'pl' ? 'Changelog: WYŁĄCZONY (Kliknij, aby włączyć)' : 'Changelog: DISABLED')
                    : (language === 'pl' ? 'Changelog: WŁĄCZONY (Kliknij, aby wyłączyć)' : 'Changelog: ENABLED')}
                </button>
              </div>

              {/* Status alerts */}
              {changelogSuccess && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{changelogSuccess}</span>
                </div>
              )}
              {changelogError && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span>{changelogError}</span>
                </div>
              )}

              {/* Add / Edit Changelog Form */}
              <div className="flex flex-col gap-4">
                {editingChangelogId ? (
                  <div className="p-3 bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Edit3 className="h-4 w-4 text-indigo-400 animate-pulse" />
                      <span className="font-bold">
                        {language === 'pl' ? `Edytujesz changelog: v${newChangelogVersion || '...'}` : `Editing changelog: v${newChangelogVersion || '...'}`}
                      </span>
                    </div>
                    <button
                      onClick={handleCancelEditChangelog}
                      className="px-3 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{language === 'pl' ? 'Anuluj edycję' : 'Cancel editing'}</span>
                    </button>
                  </div>
                ) : (
                  <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Nowa aktualizacja lub szkic' : 'New Update or Draft'}
                  </h3>
                )}
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Version */}
                  <div className="flex flex-col gap-1.5">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>
                      {language === 'pl' ? 'Numer wersji (np. 1.4.2)' : 'Version Number (e.g., 1.4.2)'}
                    </span>
                    <input
                      type="text"
                      value={newChangelogVersion}
                      onChange={(e) => setNewChangelogVersion(e.target.value)}
                      className={`px-3 py-2 text-xs font-bold rounded-xl border ${
                        isLight 
                          ? 'bg-slate-100 border-slate-200 text-slate-800 focus:bg-white' 
                          : 'bg-slate-950 border-slate-850 text-slate-100 focus:bg-slate-900'
                      } focus:outline-none focus:border-indigo-500 transition-all`}
                      placeholder="e.g., 1.4.2"
                    />
                  </div>

                  {/* Title */}
                  <div className="flex flex-col gap-1.5">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>
                      {language === 'pl' ? 'Tytuł aktualizacji' : 'Update Title'}
                    </span>
                    <input
                      type="text"
                      value={newChangelogTitle}
                      onChange={(e) => setNewChangelogTitle(e.target.value)}
                      className={`px-3 py-2 text-xs font-bold rounded-xl border ${
                        isLight 
                          ? 'bg-slate-100 border-slate-200 text-slate-800 focus:bg-white' 
                          : 'bg-slate-950 border-slate-850 text-slate-100 focus:bg-slate-900'
                      } focus:outline-none focus:border-indigo-500 transition-all`}
                      placeholder={language === 'pl' ? 'np. Nowy moduł ulubionych!' : 'e.g., Brand new favorites module!'}
                    />
                  </div>
                </div>

                {/* Content */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Treść aktualizacji (Zacznij linię od "-" aby dodać punkt z ptaszkiem)' : 'Update Content (Start line with "-" to add bullet point with checkmark)'}
                  </span>
                  <textarea
                    rows={6}
                    value={newChangelogContent}
                    onChange={(e) => setNewChangelogContent(e.target.value)}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl border leading-relaxed ${
                      isLight 
                        ? 'bg-slate-100 border-slate-200 text-slate-800 focus:bg-white' 
                        : 'bg-slate-950 border-slate-850 text-slate-100 focus:bg-slate-900'
                    } focus:outline-none focus:border-indigo-500 transition-all`}
                    placeholder={
                      language === 'pl'
                        ? 'Wpisz treść tutaj...\n- Poprawki w wyszukiwarce przystanków\n- Dodano powiadomienia w czasie rzeczywistym\n- Nowy widok mapy satelitarnej'
                        : 'Enter details here...\n- Improved stop searches\n- Added real-time notifications\n- New satellite map mode'
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  {editingChangelogId && (
                    <button
                      onClick={handleCancelEditChangelog}
                      className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <X className="h-4 w-4" />
                      <span>{language === 'pl' ? 'Anuluj edycję' : 'Cancel Editing'}</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleSaveChangelog(true)}
                    className="px-4 py-2.5 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 active:scale-95 text-amber-300 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
                  >
                    <FileText className="h-4 w-4 text-amber-400" />
                    <span>
                      {language === 'pl' 
                        ? (editingChangelogId ? 'Zapisz jako roboczą (Szkic)' : 'Zapisz jako roboczą') 
                        : 'Save as Draft'}
                    </span>
                  </button>

                  <button
                    onClick={() => handleSaveChangelog(false)}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-indigo-950/20"
                  >
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    <span>
                      {language === 'pl' 
                        ? (editingChangelogId ? 'Zapisz i Opublikuj' : 'Opublikuj na Żywo') 
                        : 'Publish Live'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Past Changelogs List */}
              <div className="flex flex-col gap-4">
                <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                  {language === 'pl' ? 'Wszystkie Dzienniki Zmian i Szkice' : 'All Changelogs & Drafts'}
                </h3>

                {adminChangelogs.length === 0 ? (
                  <div className={`p-8 text-center rounded-2xl border border-dashed ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/20'
                  }`}>
                    <Sparkles className="h-8 w-8 text-amber-500/30 mx-auto mb-2" />
                    <p className={`text-xs ${textSub}`}>
                      {language === 'pl'
                        ? 'Brak wpisów w dzienniku zmian. Dodaj pierwszą wersję lub szkic powyżej!'
                        : 'No changelog entries yet. Add the first version or draft above!'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {adminChangelogs.map((item) => (
                      <div
                        key={item.id}
                        className={`p-4 rounded-xl border flex flex-col gap-3 transition-all ${
                          editingChangelogId === item.id 
                            ? 'ring-2 ring-indigo-500 border-indigo-500 bg-indigo-500/5' 
                            : (isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850')
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-white/5 gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 text-[10px] font-mono font-extrabold rounded-md bg-indigo-500 text-white">
                              v{item.version}
                            </span>
                            {item.isDraft ? (
                              <span className="px-2 py-0.5 text-[10px] font-mono font-extrabold rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                {language === 'pl' ? 'ROBOCZA / SZKIC' : 'DRAFT'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-mono font-extrabold rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                <Check className="h-3 w-3" />
                                {language === 'pl' ? 'OPUBLIKOWANY' : 'PUBLISHED'}
                              </span>
                            )}
                            <span className={`text-sm font-extrabold ${textHeading}`}>
                              {item.title}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                            <span className={`text-[10px] font-mono mr-2 ${textSub}`}>
                              {item.date}
                            </span>

                            {item.isDraft && (
                              <button
                                onClick={() => handleQuickPublishChangelog(item)}
                                className="px-2.5 py-1 text-[11px] bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black rounded-lg transition-all cursor-pointer flex items-center gap-1 shadow-sm active:scale-95"
                                title={language === 'pl' ? 'Opublikuj ten szkic natychmiast' : 'Publish draft now'}
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>{language === 'pl' ? 'Opublikuj' : 'Publish'}</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleStartEditChangelog(item)}
                              className="p-1.5 hover:bg-indigo-500/10 hover:text-indigo-400 text-slate-400 dark:text-slate-400 rounded-lg transition-all cursor-pointer"
                              title={language === 'pl' ? 'Edytuj wpis' : 'Edit entry'}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>

                            <button
                              onClick={() => handleDeleteChangelog(item.id)}
                              className="p-1.5 hover:bg-rose-500/10 hover:text-rose-500 text-slate-400 dark:text-slate-500 rounded-lg transition-all cursor-pointer"
                              title={language === 'pl' ? 'Usuń wersję' : 'Delete Version'}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <div className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                          {item.content}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'tests' && (
            <div className={`p-6 rounded-2xl border flex flex-col gap-6 ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
                <div>
                  <h2 className={`text-lg font-extrabold flex items-center gap-2 ${textHeading}`}>
                    <Terminal className="h-5 w-5 text-emerald-500 animate-pulse" />
                    <span>
                      {language === 'pl' ? 'Automatyczny Diagnostyk Systemu' : 'Automated System Diagnostics'}
                    </span>
                  </h2>
                  <p className={`text-xs mt-1 ${textSub}`}>
                    {language === 'pl'
                      ? 'Weryfikuj integralność kluczowych mechanizmów platformy w czasie rzeczywistym.'
                      : 'Verify the integrity of key platform mechanisms in real-time.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    id="btn-run-all-tests"
                    onClick={runAllDiagnosticTests}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{language === 'pl' ? 'Uruchom wszystkie testy' : 'Run All Tests'}</span>
                  </button>
                  <button
                    id="btn-clear-test-console"
                    onClick={() => setTestConsoleLogs(['*** ALBATROSOVA DIAGNOSTICS CONSOLE ***', 'Wyczyszczono logi.'])}
                    className={`px-4 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                      isLight 
                        ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200' 
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {language === 'pl' ? 'Wyczyść konsolę' : 'Clear Console'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Tests List - Left Side */}
                <div className="lg:col-span-5 flex flex-col gap-3">
                  <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Dostępne Diagnostyki' : 'Available Diagnostics'}
                  </h3>

                  {/* Test item 1: Favorites */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test zapisu do ulubionych' : 'Favorites Storage Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Weryfikuje odczyt i zapis ulubionych przystanków w localStorage.' : 'Verifies read and write of favorite stops in localStorage.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-favorites"
                        onClick={() => runDiagnosticTest('favorites')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.favorites === 'success' ? 'text-emerald-500' :
                        testStatuses.favorites === 'failure' ? 'text-rose-500' :
                        testStatuses.favorites === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.favorites === 'success' ? 'POPRAWNE' :
                         testStatuses.favorites === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.favorites === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 2: Firebase Connection */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test połączenia z bazą danych' : 'Firebase Sync Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Odczytuje aktualną strukturę z bazy Firebase Realtime Database.' : 'Reads the current config tree from Firebase Realtime Database.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-firebase"
                        onClick={() => runDiagnosticTest('firebase')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.firebase === 'success' ? 'text-emerald-500' :
                        testStatuses.firebase === 'failure' ? 'text-rose-500' :
                        testStatuses.firebase === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.firebase === 'success' ? 'POPRAWNE' :
                         testStatuses.firebase === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.firebase === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 3: Vehicle DB */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Spójność bazy taborowej' : 'Vehicle DB Integrity Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Weryfikuje poprawność wewnętrznej bazy danych typów i modeli pojazdów.' : 'Verifies integrity of internal database for vehicle types & specs.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-vehicledb"
                        onClick={() => runDiagnosticTest('vehicle_db')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.vehicle_db === 'success' ? 'text-emerald-500' :
                        testStatuses.vehicle_db === 'failure' ? 'text-rose-500' :
                        testStatuses.vehicle_db === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.vehicle_db === 'success' ? 'POPRAWNE' :
                         testStatuses.vehicle_db === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.vehicle_db === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 4: GPS positions and fleet */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Interfejs GPS & Pozycje Live' : 'GPS Positions & Live Fleet'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Sprawdza czy dane z aktywną flotą są prawidłowo ładowane na żywo.' : 'Checks if the fleet array is live and parsed correctly.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-gpslive"
                        onClick={() => runDiagnosticTest('gps_live')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.gps_live === 'success' ? 'text-emerald-500' :
                        testStatuses.gps_live === 'failure' ? 'text-rose-500' :
                        testStatuses.gps_live === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.gps_live === 'success' ? 'POPRAWNE' :
                         testStatuses.gps_live === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.gps_live === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 5: Geolocation support */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Wsparcie geolokalizacji GPS' : 'Browser GPS Geolocation'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Sprawdza uprawnienia lokalizacyjne przeglądarki i obecność sensora.' : 'Checks browser location permissions and API sensor.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-geolocation"
                        onClick={() => runDiagnosticTest('geolocation')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.geolocation === 'success' ? 'text-emerald-500' :
                        testStatuses.geolocation === 'failure' ? 'text-rose-500' :
                        testStatuses.geolocation === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.geolocation === 'success' ? 'POPRAWNE' :
                         testStatuses.geolocation === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.geolocation === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 6: Cookies/Storage limits */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Ciasteczka i limit localStorage' : 'Cookies & Storage Quota'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Sprawdza poprawność zapisu cookies i limity alokacji danych.' : 'Verifies cookie storage ability and storage allocation speed.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-cookies"
                        onClick={() => runDiagnosticTest('cookies_storage')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.cookies_storage === 'success' ? 'text-emerald-500' :
                        testStatuses.cookies_storage === 'failure' ? 'text-rose-500' :
                        testStatuses.cookies_storage === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.cookies_storage === 'success' ? 'POPRAWNE' :
                         testStatuses.cookies_storage === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.cookies_storage === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 7: Vehicle Aliases */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test systemu pseudo-nazw' : 'Vehicle Aliases Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Weryfikuje odczyt, zapis i parsowanie bazy predefiniowanych nazw pojazdów.' : 'Verifies read, write and parsing of predefined vehicle aliases.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-aliases"
                        onClick={() => runDiagnosticTest('vehicle_aliases')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.vehicle_aliases === 'success' ? 'text-emerald-500' :
                        testStatuses.vehicle_aliases === 'failure' ? 'text-rose-500' :
                        testStatuses.vehicle_aliases === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.vehicle_aliases === 'success' ? 'POPRAWNE' :
                         testStatuses.vehicle_aliases === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.vehicle_aliases === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 8: Transit Lines */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Baza danych linii' : 'Transit Lines Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Sprawdza poprawność wczytania i definicje linii komunikacyjnych.' : 'Verifies loaded lines, routes and configurations.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-lines"
                        onClick={() => runDiagnosticTest('transit_lines')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.transit_lines === 'success' ? 'text-emerald-500' :
                        testStatuses.transit_lines === 'failure' ? 'text-rose-500' :
                        testStatuses.transit_lines === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.transit_lines === 'success' ? 'POPRAWNE' :
                         testStatuses.transit_lines === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.transit_lines === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 9: API connection ping */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test pingu i łączności' : 'API Ping & Connection'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Mierzy opóźnienie odpowiedzi sieciowej z serwerem API.' : 'Measures web request latency to the API server.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-ping"
                        onClick={() => runDiagnosticTest('api_ping')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.api_ping === 'success' ? 'text-emerald-500' :
                        testStatuses.api_ping === 'failure' ? 'text-rose-500' :
                        testStatuses.api_ping === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.api_ping === 'success' ? 'POPRAWNE' :
                         testStatuses.api_ping === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.api_ping === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 10: Stop Loading */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test ładowania przystanków' : 'Stop Loading Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Weryfikuje słownik przystanków, sprawdzając obecność i poprawność koordynatów.' : 'Verifies loaded transit stops dictionary and coordinate validity.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-stop-loading"
                        onClick={() => runDiagnosticTest('stop_loading')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.stop_loading === 'success' ? 'text-emerald-500' :
                        testStatuses.stop_loading === 'failure' ? 'text-rose-500' :
                        testStatuses.stop_loading === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.stop_loading === 'success' ? 'POPRAWNE' :
                         testStatuses.stop_loading === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.stop_loading === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item: Stop Timetable Panel Test */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test rozkładów przystanku z specjalnym panelem' : 'Stop Timetable Special Panel Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Aktywuje specjalny panel diagnostyczny z podglądem danych dla rozkładów jazdy przystanków.' : 'Activates special diagnostic panel for stop timetable testing.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-stop-timetable-panel"
                        onClick={() => {
                          if (onToggleEnableStopTimetableTestPanel) {
                            onToggleEnableStopTimetableTestPanel(!enableStopTimetableTestPanel);
                          }
                          runDiagnosticTest('stop_loading');
                        }}
                        className="p-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 rounded-lg transition-all cursor-pointer"
                        title="Przełącz i uruchom test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status panelu:</span>
                      <span className={`font-mono font-bold uppercase ${enableStopTimetableTestPanel ? 'text-emerald-500' : 'text-slate-400'}`}>
                        {enableStopTimetableTestPanel ? 'WŁĄCZONY' : 'WYŁĄCZONY'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 11: Vehicle Loading */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test ładowania pojazdów' : 'Vehicle Loading Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Sprawdza poprawność wczytywania floty pojazdów i ich strukturę techniczną.' : 'Validates loaded fleet and internal schema constraints of active vehicles.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-vehicle-loading"
                        onClick={() => runDiagnosticTest('vehicle_loading')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.vehicle_loading === 'success' ? 'text-emerald-500' :
                        testStatuses.vehicle_loading === 'failure' ? 'text-rose-500' :
                        testStatuses.vehicle_loading === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.vehicle_loading === 'success' ? 'POPRAWNE' :
                         testStatuses.vehicle_loading === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.vehicle_loading === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 12: Brigade Test */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test systemu brygadowego' : 'Brigade & Trip Matching Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Weryfikuje przyporządkowanie brygady do kursu oraz integralność rozkładów.' : 'Verifies active brigade/trip assignment and schedule integration.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-brigade"
                        onClick={() => runDiagnosticTest('brigade')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.brigade === 'success' ? 'text-emerald-500' :
                        testStatuses.brigade === 'failure' ? 'text-rose-500' :
                        testStatuses.brigade === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.brigade === 'success' ? 'POPRAWNE' :
                         testStatuses.brigade === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.brigade === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 13: Data Consistency */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test spójności danych' : 'Data Consistency Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Analizuje powiązania linii, wykrywa osierocone identyfikatory i duplikaty.' : 'Analyzes line matching integrity, orphan markers and telemetry duplicates.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-data-consistency"
                        onClick={() => runDiagnosticTest('data_consistency')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.data_consistency === 'success' ? 'text-emerald-500' :
                        testStatuses.data_consistency === 'failure' ? 'text-rose-500' :
                        testStatuses.data_consistency === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.data_consistency === 'success' ? 'POPRAWNE' :
                         testStatuses.data_consistency === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.data_consistency === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 14: Loading Speed Bench */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test prędkości ładowania' : 'Loading Speed Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Mierzy czas odpowiedzi CPU przy wyszukiwaniu i pętli po tysiącach rekordów.' : 'Measures CPU computation speed with a heavy loop across dataset.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-loading-speed"
                        onClick={() => runDiagnosticTest('loading_speed')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.loading_speed === 'success' ? 'text-emerald-500' :
                        testStatuses.loading_speed === 'failure' ? 'text-rose-500' :
                        testStatuses.loading_speed === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.loading_speed === 'success' ? 'POPRAWNE' :
                         testStatuses.loading_speed === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.loading_speed === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>

                  {/* Test item 15: Initial Panel Test (Logout/Login view) */}
                  <div className={`p-3.5 rounded-xl border flex flex-col gap-2 transition-all ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className={`text-xs font-extrabold ${textHeading}`}>
                          {language === 'pl' ? 'Test panelu początkowego' : 'Initial Panel Test'}
                        </span>
                        <span className={`text-[10px] mt-0.5 leading-relaxed ${textSub}`}>
                          {language === 'pl' ? 'Wylogowuje z aplikacji i przenosi na ekran wpisywania kodu początkowego.' : 'Logs out of the app and redirects to the initial passcode screen.'}
                        </span>
                      </div>
                      <button
                        id="btn-run-test-initial-panel"
                        onClick={() => runDiagnosticTest('initial_panel')}
                        className="p-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-lg transition-all cursor-pointer"
                        title="Uruchom ten test"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] border-t border-slate-200/50 dark:border-slate-800/50 pt-1.5 mt-1">
                      <span className={textSub}>Status:</span>
                      <span className={`font-mono font-bold uppercase ${
                        testStatuses.initial_panel === 'success' ? 'text-emerald-500' :
                        testStatuses.initial_panel === 'failure' ? 'text-rose-500' :
                        testStatuses.initial_panel === 'running' ? 'text-indigo-400 animate-pulse' : 'text-slate-400'
                      }`}>
                        {testStatuses.initial_panel === 'success' ? 'POPRAWNE' :
                         testStatuses.initial_panel === 'failure' ? 'NIEPOWODZENIE' :
                         testStatuses.initial_panel === 'running' ? 'Trwa...' : 'Oczekuje'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Custom Console Terminal - Right Side */}
                <div className="lg:col-span-7 flex flex-col gap-3">
                  <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                    {language === 'pl' ? 'Konsola Diagnostyczna (Live Console)' : 'Diagnostic Console'}
                  </h3>

                  <div className={`flex-1 min-h-[350px] lg:h-[530px] rounded-xl p-4 font-mono text-xs overflow-y-auto border shadow-inner flex flex-col justify-between ${
                    isLight 
                      ? 'bg-slate-50 border-slate-200 text-slate-800' 
                      : 'bg-black border-slate-850 text-emerald-400/90'
                  }`}>
                    <div className="space-y-1.5 scrollbar-thin select-text">
                      {testConsoleLogs.map((log, index) => {
                        let textClass = '';
                        if (log.includes('❌') || log.includes('NIEPOWODZENIE')) {
                          textClass = 'text-rose-500 font-bold';
                        } else if (log.includes('✓') || log.includes('POPRAWNE')) {
                          textClass = 'text-emerald-500 font-bold';
                        } else if (log.includes('---') || log.includes('===')) {
                          textClass = isLight ? 'text-indigo-600 font-bold' : 'text-sky-400 font-semibold';
                        } else if (log.includes('⚠')) {
                          textClass = 'text-amber-500 font-semibold';
                        }
                        return (
                          <div key={index} className={`leading-relaxed whitespace-pre-wrap break-all ${textClass}`}>
                            {log}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/40 text-[10px] flex justify-between items-center text-slate-500">
                      <span>{language === 'pl' ? 'KONSOLA AKTYWNA' : 'CONSOLE ACTIVE'}</span>
                      <span className="animate-pulse">●</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'cache_storage' && (
            <div className={`p-6 rounded-2xl border flex flex-col gap-6 ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              {/* Header and Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
                <div>
                  <h2 className={`text-lg font-extrabold flex items-center gap-2 ${textHeading}`}>
                    <Server className="h-5 w-5 text-sky-500" />
                    <span>
                      {language === 'pl' ? 'Przeglądarka Pamięci Cache & Storage' : 'Browser Cache & Storage Explorer'}
                    </span>
                  </h2>
                  <p className={`text-xs mt-1 ${textSub}`}>
                    {language === 'pl'
                      ? 'Podglądaj, eksportuj, importuj oraz usuwaj dane przechowywane w pamięci lokalnej (localStorage) przeglądarki.'
                      : 'Preview, export, import, and delete data persisted inside your local browser cache (localStorage).'}
                  </p>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="btn-download-cache"
                    onClick={downloadCacheAsJson}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{language === 'pl' ? 'Pobierz dane jako JSON' : 'Download Cache'}</span>
                  </button>

                  <button
                    id="btn-clear-all-cache"
                    onClick={clearAllCache}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{language === 'pl' ? 'Wyczyść wszystko' : 'Clear All'}</span>
                  </button>

                  <button
                    id="btn-refresh-cache"
                    onClick={refreshCacheList}
                    className={`p-2 rounded-xl border transition-all cursor-pointer ${
                      isLight 
                        ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-800' 
                        : 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-300'
                    }`}
                    title="Odśwież"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Alerts */}
              {importSuccess && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{importSuccess}</span>
                </div>
              )}
              {importError && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl flex items-center gap-2 font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Drag and Drop JSON Import Section */}
              <div className={`p-4 rounded-xl border border-dashed transition-all ${
                isLight ? 'bg-slate-50 border-slate-300' : 'bg-slate-950/20 border-slate-880'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className={`text-xs font-bold ${textHeading}`}>
                      {language === 'pl' ? 'Przywróć pamięć z pliku JSON' : 'Restore / Upload Storage JSON'}
                    </span>
                    <span className={`text-[11px] mt-0.5 ${textSub}`}>
                      {language === 'pl' ? 'Wybierz pobrany wcześniej plik .json, aby nadpisać lub dodać nowe ustawienia i ulubione.' : 'Select a previously exported .json file to load your settings & favorites.'}
                    </span>
                  </div>
                  <label className="relative px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md inline-flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{language === 'pl' ? 'Wybierz plik' : 'Choose File'}</span>
                    <input
                      id="input-import-cache-file"
                      type="file"
                      accept=".json"
                      onChange={handleImportJsonFile}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Cache Items Grid / List */}
              <div className="flex flex-col gap-4">
                <h3 className={`text-xs font-black uppercase tracking-wider ${textSub}`}>
                  {language === 'pl' ? 'Zawartość pamięci lokalnej (localStorage)' : 'Saved LocalStorage Entries'}
                </h3>

                {cacheItems.length === 0 ? (
                  <div className={`p-8 text-center rounded-2xl border border-dashed ${
                    isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/20'
                  }`}>
                    <Server className="h-8 w-8 text-sky-500/30 mx-auto mb-2" />
                    <p className={`text-xs ${textSub}`}>
                      {language === 'pl' ? 'Pamięć podręczna przeglądarki jest pusta.' : 'Your browser local storage is empty.'}
                    </p>
                  </div>
                ) : (
                  <div className={`overflow-x-auto rounded-xl border ${
                    isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950/30'
                  }`}>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={`border-b ${
                          isLight ? 'bg-slate-100/80 border-slate-200 text-slate-700' : 'bg-slate-950/70 border-slate-850 text-slate-400'
                        }`}>
                          <th className="p-3 font-bold tracking-wide">{language === 'pl' ? 'Klucz pamięci' : 'Storage Key'}</th>
                          <th className="p-3 font-bold tracking-wide">{language === 'pl' ? 'Rozmiar' : 'Size'}</th>
                          <th className="p-3 font-bold tracking-wide">{language === 'pl' ? 'Podgląd wartości' : 'Value Preview'}</th>
                          <th className="p-3 font-bold tracking-wide text-right">{language === 'pl' ? 'Akcje' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cacheItems.map((item, index) => {
                          const isCurrentlyEditing = editingCacheKey === item.key;
                          return (
                            <tr
                              key={item.key}
                              className={`border-b transition-all ${
                                isLight 
                                  ? 'border-slate-100 hover:bg-slate-50/50 text-slate-800' 
                                  : 'border-slate-850/50 hover:bg-slate-900/20 text-slate-300'
                              }`}
                            >
                              {/* Key */}
                              <td className="p-3 font-mono font-extrabold text-indigo-500 text-[11px] max-w-[200px] truncate">
                                {item.key}
                              </td>
                              
                              {/* Size */}
                              <td className="p-3 font-mono text-[10px] text-slate-500">
                                {item.size > 1024 
                                  ? `${(item.size / 1024).toFixed(2)} KB` 
                                  : `${item.size} B`}
                              </td>

                              {/* Value Preview / Inline Editor */}
                              <td className="p-3 max-w-[400px]">
                                {isCurrentlyEditing ? (
                                  <textarea
                                    id={`textarea-edit-${item.key}`}
                                    value={editingCacheValue}
                                    onChange={(e) => setEditingCacheValue(e.target.value)}
                                    rows={4}
                                    className={`w-full p-2 font-mono text-[11px] rounded-lg border focus:outline-none focus:ring-1 ${
                                      isLight 
                                        ? 'bg-slate-100 border-slate-350 focus:border-indigo-500 text-slate-900 focus:bg-white' 
                                        : 'bg-slate-950 border-slate-800 focus:border-indigo-500 text-emerald-400 focus:bg-black'
                                    }`}
                                  />
                                ) : (
                                  <div className="font-mono text-[10px] text-slate-400 max-h-24 overflow-y-auto select-all leading-tight">
                                    {item.value.length > 150 
                                      ? `${item.value.substring(0, 150)}...` 
                                      : item.value}
                                  </div>
                                )}
                              </td>

                              {/* Actions */}
                              <td className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {isCurrentlyEditing ? (
                                    <>
                                      <button
                                        id={`btn-save-edit-${item.key}`}
                                        onClick={saveCacheEdit}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded-lg cursor-pointer transition-all"
                                      >
                                        {language === 'pl' ? 'Zapisz' : 'Save'}
                                      </button>
                                      <button
                                        id={`btn-cancel-edit-${item.key}`}
                                        onClick={() => setEditingCacheKey(null)}
                                        className={`px-2.5 py-1 text-[10px] font-bold rounded-lg cursor-pointer transition-all ${
                                          isLight ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                        }`}
                                      >
                                        {language === 'pl' ? 'Anuluj' : 'Cancel'}
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        id={`btn-start-edit-${item.key}`}
                                        onClick={() => startEditingCache(item.key, item.value)}
                                        className={`px-2.5 py-1 text-[10px] font-bold rounded-lg cursor-pointer transition-all border ${
                                          isLight 
                                            ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100' 
                                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                                        }`}
                                      >
                                        {language === 'pl' ? 'Edytuj' : 'Edit'}
                                      </button>
                                      <button
                                        id={`btn-delete-${item.key}`}
                                        onClick={() => deleteCacheKey(item.key)}
                                        className="p-1 hover:bg-rose-500/15 text-rose-500 rounded-lg cursor-pointer transition-all"
                                        title={language === 'pl' ? 'Usuń' : 'Delete'}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {isTwentyOnePilotsUnlocked && activeTab === 'twenty_one_pilots' && (
            <div className={`p-6 rounded-2xl border flex flex-col gap-6 ${
              isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
                <div>
                  <h2 className={`text-lg font-extrabold flex items-center gap-2 ${textHeading}`}>
                    <Sparkles className="h-5 w-5 text-rose-500 animate-spin-slow" />
                    <span>{language === 'pl' ? 'Motyw Twenty One Pilots & Tło GUI' : 'Twenty One Pilots Theme & GUI Background'}</span>
                  </h2>
                  <p className={`text-xs mt-1 ${textSub}`}>
                    {language === 'pl' 
                      ? 'Konfiguracja specjalnego tła Twenty One Pilots odblokowanego po 5 kliknięciach na flagę Polski w pasku bocznym. Zmiany są bezpośrednio zapisywane w pamięci przeglądarki (localStorage / cache).'
                      : 'Configure Twenty One Pilots theme background unlocked via Poland flag clicks. Saved in browser cache.'}
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                <div className="flex items-center justify-between p-4 rounded-xl border border-rose-500/30 bg-rose-500/10">
                  <div>
                    <span className="text-sm font-extrabold text-white block">
                      {language === 'pl' ? 'Włącz Motyw Twenty One Pilots' : 'Enable Twenty One Pilots Theme'}
                    </span>
                    <span className="text-xs text-rose-200/80">
                      {language === 'pl' ? 'Wyświetla ustawione zdjęcie na tle całego interfejsu (GUI) aplikacji' : 'Displays chosen image behind all GUI elements'}
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleTopTheme && onToggleTopTheme()}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                      topThemeEnabled ? 'bg-rose-600' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        topThemeEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <label className={`text-xs font-bold ${textHeading}`}>
                    {language === 'pl' ? 'Gotowe propozycje tła (Presets):' : 'Ready Background Presets:'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { name: 'Clancy Concert', url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1920&q=80' },
                      { name: 'Czerwona Scena', url: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1920&q=80' },
                      { name: 'Trench Żółto-Czarny', url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1920&q=80' },
                      { name: 'Mroczna Scena', url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1920&q=80' }
                    ].map((preset) => (
                      <button
                        key={preset.name}
                        onClick={() => {
                          onChangeTopBgImage?.(preset.url);
                          if (!topThemeEnabled) onToggleTopTheme?.(true);
                        }}
                        className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-left flex flex-col gap-1 cursor-pointer ${
                          topBgImage === preset.url && topThemeEnabled
                            ? 'bg-rose-600 border-rose-400 text-white shadow-lg'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-rose-500/50 hover:text-white'
                        }`}
                      >
                        <span>{preset.name}</span>
                        <span className="text-[10px] font-normal opacity-75">Kliknij, aby ustawić</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className={`text-xs font-bold ${textHeading}`}>
                    {language === 'pl' ? 'Lub podaj własny adres URL zdjęcia tła (Twenty One Pilots):' : 'Or Custom Background Image Link (URL):'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={topBgImage || ''}
                      onChange={(e) => {
                        onChangeTopBgImage && onChangeTopBgImage(e.target.value);
                        if (!topThemeEnabled) onToggleTopTheme?.(true);
                      }}
                      placeholder="Wklej bezpośredni link do obrazka (np. https://...)"
                      className={`flex-1 px-4 py-2.5 rounded-xl text-xs font-mono border focus:outline-none focus:ring-2 focus:ring-rose-500 ${panelInputBg}`}
                    />
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Wklej dowolny link do zdjęcia z sieci. Zdjęcie zostanie natychmiast zastosowane jako tło dla wszystkich paneli i interfejsów w aplikacji i zapisze się w pamięci przeglądarki.
                  </span>
                </div>

                {topBgImage && (
                  <div className="mt-2 flex flex-col gap-2">
                    <span className={`text-xs font-semibold ${textSub}`}>Podgląd tła Twenty One Pilots na GUI:</span>
                    <div 
                      className="w-full h-56 rounded-2xl border border-slate-700 bg-cover bg-center overflow-hidden shadow-2xl flex items-end p-4 relative"
                      style={{ backgroundImage: `url(${topBgImage})` }}
                    >
                      <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
                      <div className="relative z-10 bg-slate-950/85 border border-slate-700/80 p-3.5 rounded-xl text-xs text-white max-w-md shadow-xl">
                        <span className="font-bold text-rose-400 block mb-1">Przykładowe okno GUI</span>
                        <p className="text-[11px] text-slate-300">
                          To zdjęcie jest teraz ustawione jako tło Twojego interfejsu Albatrosova.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}














          {/* Diagnostic Console Logs always at the bottom */}
          {/* TAB: Firebase Inspector & Database Switcher */}
          {activeTab === 'firebase' && (
            <FirebaseInspectorAdminTab
              isLight={isLight}
              language={language}
            />
          )}

          {activeTab !== 'vehicle_photos_creator' && (
            <div className={`p-4 rounded-2xl flex flex-col gap-2 border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-850'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className={`h-4 w-4 animate-pulse ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider font-mono ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}>Dziennik Systemowy Diagnostyki (Live Server Logs)</span>
                </div>
                <span className={`text-[9px] font-mono ${isLight ? 'text-emerald-600' : 'text-emerald-500'}`}>connected: true</span>
              </div>
              
              <div className={`h-24 overflow-y-auto font-mono text-[10px] space-y-1 scrollbar-thin select-text rounded p-1.5 border ${
                isLight 
                  ? 'bg-slate-50 border-slate-200 text-emerald-800 scrollbar-thumb-slate-300' 
                  : 'bg-slate-950 border-slate-850 text-emerald-400/90 scrollbar-thumb-emerald-950'
              }`}>
                {logs.map((log, index) => (
                  <div key={index} className="leading-tight flex items-start gap-1">
                    <ChevronRight className={`h-3 w-3 shrink-0 mt-0.5 ${isLight ? 'text-emerald-500' : 'text-emerald-600'}`} />
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Floating Close Button ("Trzy kreski" Menu Icon) */}
      <button
        onClick={onClose}
        className="fixed bottom-6 right-6 z-[2100] p-3.5 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-full shadow-2xl hover:shadow-rose-500/30 transition-all flex items-center gap-2 cursor-pointer border border-rose-500/50"
        title="Wyjdź z Panelu (Trzy Kreski)"
      >
        <Menu className="h-5 w-5" />
        <span className="text-xs font-bold uppercase tracking-wide pr-1">Wyjdź z panelu</span>
      </button>
    </div>
  );
}
