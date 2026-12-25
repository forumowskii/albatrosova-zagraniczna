/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LINES,
  Vehicle,
  TransitStop,
  TransitLine,
  updateGlobalLines,
  applyTransitColors,
  formatLineName,
  normalizeLineId,
  formatVehicleBrandModel,
  registerCustomVehicles,
  VehicleInfoEmojis,
  DEFAULT_VEHICLE_INFO_EMOJIS,
  STOPS
} from './data/transitData';
import { getStopObject, getStopName, cleanStopNameAndCode, findMatchingStopForMerge } from './utils/stopUtils';
import { VIENNA_STOPS, VIENNA_LINES } from './data/viennaTransitData';
import { PolandFlag, CzechFlag, UKFlag, ItalyFlag, AustriaFlag, SpainFlag } from './components/VectorFlags';
import { recordInviteCodeUsage } from './utils/deviceTelemetry';
import LiveMap from './components/LiveMap';
import Schedules from './components/Schedules';
import CoWyjechalo from './components/CoWyjechalo';
import Delays from './components/Delays';
import Ustawienia from './components/Ustawienia';
import AdminPanel from './components/AdminPanel';
import { CustomMainButtonConfig, DEFAULT_MAIN_BUTTON_CONFIG } from './types/mainButton';
type CustomDummyStop = any;
type CustomDummyRoute = any;
import MaintenanceScreen from './components/MaintenanceScreen';
import { OfflineBanner } from './components/OfflineBanner';
import { ShapesDebugOverlay } from './components/ShapesDebugOverlay';
import { shapeDebug } from './utils/shapeDebug';
import ChangelogModal, { Changelog } from './components/ChangelogModal';
import { GlowingPipesBackground } from './components/GlowingPipesBackground';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { TelegramUserPortal } from './components/TelegramUserPortal';
import { rtdb, customRtdb, telegramRtdb } from './firebase';
import { ref, onValue, set, get, remove } from 'firebase/database';
import { 
  Calendar, 
  History, 
  MapPin, 
  Newspaper, 
  Settings as SettingsIcon, 
  ChevronDown, 
  ChevronLeft,
  ChevronRight,
  X, 
  Menu, 
  Bus, 
  Instagram, 
  Github, 
  Mail,
  Compass,
  BellRing,
  Clock,
  Shield,
  ArrowLeft,
  AlertTriangle,
  Ban,
  Wifi,
  Database,
  SlidersHorizontal,
  Sparkles,
  Bell,
  Lock,
  Unlock,
  ExternalLink,
  MessageSquare,
  Info,
  Check,
  Cloud,
  Upload,
  Train
} from 'lucide-react';

function getCookie(name: string): string | null {
  const nameLenPlus = (name.length + 1);
  return document.cookie
    .split(';')
    .map(c => c.trim())
    .filter(cookie => {
      return cookie.substring(0, nameLenPlus) === `${name}=`;
    })
    .map(cookie => {
      return decodeURIComponent(cookie.substring(nameLenPlus));
    })[0] || null;
}

function setCookie(name: string, value: string, days = 365) {
  const d = new Date();
  d.setTime(d.getTime() + (days * 24 * 60 * 60 * 1000));
  const expires = "expires=" + d.toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)};${expires};path=/;SameSite=Lax`;
}

export function deduplicateAndSanitizeStops(stopsDict: Record<string, TransitStop>): Record<string, TransitStop> {
  if (!stopsDict) return {};
  const result: Record<string, TransitStop> = {};

  Object.entries(stopsDict).forEach(([key, s]) => {
    if (!s) return;
    const lat = Number(s.lat);
    const lng = Number(s.lng);
    if (isNaN(lat) || isNaN(lng)) return;
    const sId = String(s.id || key).trim();
    if (!sId) return;
    const rawName = String(s.name || '').trim();
    const { name: cleanName, stopCode: extractedCode } = cleanStopNameAndCode(rawName, s.stopCode);
    
    const sanitized: TransitStop = {
      ...s,
      id: sId,
      lat,
      lng,
      name: cleanName || rawName || sId,
      stopCode: extractedCode || s.stopCode
    };

    if (!result[sId]) {
      result[sId] = sanitized;
    } else {
      const existing = result[sId];
      const dist = Math.hypot((lat - existing.lat) * 111320, (lng - existing.lng) * 40075000 * Math.cos((lat + existing.lat) * Math.PI / 360) / 360);
      if (dist < 100) {
        result[sId] = {
          ...existing,
          ...sanitized,
          name: sanitized.name || existing.name,
          stopCode: sanitized.stopCode || existing.stopCode
        };
      } else if (key && key !== sId) {
        result[key] = sanitized;
      }
    }

    if (key && key !== sId && !result[key]) {
      result[key] = result[sId] || sanitized;
    }
  });

  return result;
}

const DYNAMIC_TRANSLATIONS = {
  pl: {
    welcomeTitle: "Albatrosova",
    welcomeSubtitle: "Wybierz zagraniczne miasto, w którym chcesz śledzić transport publiczny.",
    welcomeTitleMain: "Witamy na stronie Albatrosova.",
    welcomeSubtitleMain: "Wybierz zagraniczne miasto, aby śledzić transport publiczny na żywo.",
    international: "Zagranica",
    czechia: "Czechy",
    italy: "Włochy",
    austria: "Austria",
    spain: "Hiszpania",
    barcelona: "Barcelona",
    praga: "Praga",
    ostrawa: "Ostrawa",
    wieden: "Wiedeń",
    rzym: "Rzym",
    mediolan: "Mediolan",
    bolonia: "Bolonia",
    nowe: "NOWE",
    wkrotce: "WKRÓTCE",
    soon: "BĘDZIE DOSTĘPNA",
    cookieTitle: "Ta strona używa plików cookie",
    cookieDesc: "Używamy plików cookie w celu optymalizacji działania strony, zapisywania preferencji językowych i stylu mapy.",
    cookieAcceptAll: "Akceptuj wszystkie",
    cookieNecessary: "Ogranicz do niezbędnych",
    comingSoonToast: "będzie dostępna wkrótce!",
    close: "Zamknij"
  },
  en: {
    welcomeTitle: "Albatrosova",
    welcomeSubtitle: "Choose an international city to track public transport.",
    welcomeTitleMain: "Welcome to Albatrosova.",
    welcomeSubtitleMain: "Select an international city to track live public transport.",
    international: "International",
    czechia: "Czech Republic",
    italy: "Italy",
    austria: "Austria",
    spain: "Spain",
    barcelona: "Barcelona",
    praga: "Prague",
    ostrawa: "Ostrava",
    wieden: "Vienna",
    rzym: "Rome",
    mediolan: "Milan",
    bolonia: "Bologna",
    nowe: "NEW",
    wkrotce: "SOON",
    soon: "COMING SOON",
    cookieTitle: "This website uses cookies",
    cookieDesc: "We use cookies to optimize website operation, save language preferences, and map styles.",
    cookieAcceptAll: "Accept all",
    cookieNecessary: "Limit to necessary",
    comingSoonToast: "will be available soon!",
    close: "Close"
  },
  cs: {
    welcomeTitle: "Albatrosova",
    welcomeSubtitle: "Vyberte zahraniční město pro sledování veřejné dopravy.",
    welcomeTitleMain: "Vítejte na stránkách Albatrosova.",
    welcomeSubtitleMain: "Vyberte zahraniční město pro sledování veřejné dopravy naživo.",
    international: "Zahraničí",
    czechia: "Česko",
    italy: "Itálie",
    austria: "Rakousko",
    spain: "Španělsko",
    barcelona: "Barcelona",
    praga: "Praha",
    ostrawa: "Ostrava",
    wieden: "Vídeň",
    rzym: "Řím",
    mediolan: "Milán",
    bolonia: "Boloňa",
    nowe: "NOVÉ",
    wkrotce: "BRZY",
    soon: "BUDE DOSTUPNÁ",
    cookieTitle: "Tato stránka používá soubory cookie",
    cookieDesc: "Používáme soubory cookie k optimalizaci provozu webu, ukládání jazykowych preferencí a stylů mapy.",
    cookieAcceptAll: "Přijmout vše",
    cookieNecessary: "Omezit na nezbytné",
    comingSoonToast: "bude brzy k dispozici!",
    close: "Zavřít"
  }
};

const TRANSLATIONS = {
  pl: {
    mapa: 'mapa',
    rozklady: 'rozkłady',
    opoznienia: 'opóźnienia',
    cowyjechalo: 'co wyjechało',
    oldcowyjechalo: 'OLD co wyjechało',
    ustawienia: 'ustawienia',
    pojazdowOnline: 'Pojazdów online',
    polityka: 'Polityka prywatności',
    dane: 'Dane: PID / DPO / ATAC / ATM / Wiener Linien / Renfe / FGC / AMB',
    panelAdmina: 'PANEL ADMINA',
  },
  en: {
    mapa: 'map',
    rozklady: 'schedules',
    opoznienia: 'delays',
    cowyjechalo: 'fleet list',
    oldcowyjechalo: 'OLD fleet list',
    ustawienia: 'settings',
    pojazdowOnline: 'Vehicles online',
    polityka: 'Privacy policy',
    dane: 'Data: PID / DPO / ATAC / ATM / Wiener Linien / Renfe / FGC / AMB',
    panelAdmina: 'ADMIN PANEL',
  },
  cs: {
    mapa: 'mapa',
    rozklady: 'jízdní řády',
    opoznienia: 'zpoždění',
    cowyjechalo: 'vypravenost',
    oldcowyjechalo: 'OLD vypravenost',
    ustawienia: 'nastavení',
    pojazdowOnline: 'Vozidel online',
    polityka: 'Zásady ochrany osobních údajů',
    dane: 'Data: PID / DPO / ATAC / ATM / Wiener Linien / Renfe / FGC / AMB',
    panelAdmina: 'ADMINISTRAČNÍ PANEL',
  }
};

const DEFAULT_HISTORIC_VEHICLES = [
  { id: '1', line: '2', brigade: '1' },
  { id: '2', line: '2', brigade: '2' },
  { id: '3', line: '6', brigade: '1' }
];

export function isPointInPolygon(point: { lat: number; lng: number }, vs: any[]) {
  if (!point || !vs || vs.length < 3) return false;
  const x = Number(point.lng); // longitude (horizontal X-axis)
  const y = Number(point.lat); // latitude (vertical Y-axis)
  if (isNaN(x) || isNaN(y)) return false;

  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const ptI = vs[i];
    const ptJ = vs[j];
    if (!ptI || !ptJ) continue;

    const xi = Number(ptI.lng ?? ptI.longitude ?? (Array.isArray(ptI) ? ptI[1] : NaN));
    const yi = Number(ptI.lat ?? ptI.latitude ?? (Array.isArray(ptI) ? ptI[0] : NaN));
    const xj = Number(ptJ.lng ?? ptJ.longitude ?? (Array.isArray(ptJ) ? ptJ[1] : NaN));
    const yj = Number(ptJ.lat ?? ptJ.latitude ?? (Array.isArray(ptJ) ? ptJ[0] : NaN));

    if (isNaN(xi) || isNaN(yi) || isNaN(xj) || isNaN(yj)) continue;

    const intersect = ((yi > y) !== (yj > y))
        && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// URL path routing helpers
const getTabFromPath = (path: string): 'map' | 'schedules' | 'new_schedules' | 'delays' | 'cowyjechalo' | 'settings' => {
  const p = path.toLowerCase().replace(/\/$/, '');
  if (p === '/departures' || p === '/odjazdy' || p === '/schedules') return 'schedules';
  if (p === '/lines' || p === '/linie' || p === '/new_schedules') return 'new_schedules';
  if (p === '/delays' || p === '/opoznienia') return 'delays';
  if (p === '/co-wyjechalo' || p === '/cowyjechalo' || p === '/live') return 'cowyjechalo';
  if (p === '/settings' || p === '/ustawienia') return 'settings';
  return 'map';
};

const getPathFromTab = (tab: string): string => {
  switch (tab) {
    case 'schedules': return '/departures';
    case 'new_schedules': return '/lines';
    case 'delays': return '/delays';
    case 'cowyjechalo': return '/co-wyjechalo';
    case 'settings': return '/settings';
    default: return '/map';
  }
};

export default function App() {
  // Navigation & UI tabs
  const [activeTab, setActiveTabState] = useState<'map' | 'schedules' | 'new_schedules' | 'delays' | 'cowyjechalo' | 'settings'>(() => {
    return getTabFromPath(window.location.pathname);
  });

  const setActiveTab = React.useCallback((tab: 'map' | 'schedules' | 'new_schedules' | 'delays' | 'cowyjechalo' | 'settings') => {
    setActiveTabState(tab);
    const targetPath = getPathFromTab(tab);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setActiveTabState(getTabFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [historicOpen, setHistoricOpen] = useState(false);
  const [selectedCity, setSelectedCity] = useState<'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | 'Barcelona'>(() => {
    const saved = localStorage.getItem('selectedCity');
    if (saved === 'Praha' || saved === 'Roma' || saved === 'Milano' || saved === 'Ostrawa' || saved === 'Wiedeń' || saved === 'Barcelona') {
      return saved as any;
    }
    return 'Ostrawa';
  });
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [modalCountryTab, setModalCountryTab] = useState<'all' | 'cz' | 'it' | 'at' | 'es'>('all');
  const [pragueVehicles, setPragueVehicles] = useState<Vehicle[]>([]);
  const [pragueStopsMap, setPragueStopsMap] = useState<Record<string, any>>({});
  const [romeVehicles, setRomeVehicles] = useState<Vehicle[]>([]);
  const [romeStopsMap, setRomeStopsMap] = useState<Record<string, any>>({});
  const [milanoVehicles, setMilanoVehicles] = useState<Vehicle[]>([]);
  const [milanoStopsMap, setMilanoStopsMap] = useState<Record<string, any>>({});
  const [ostravaVehicles, setOstravaVehicles] = useState<Vehicle[]>([]);
  const [ostravaStopsMap, setOstravaStopsMap] = useState<any>({});
  const [viennaVehicles, setViennaVehicles] = useState<Vehicle[]>([]);
  const [viennaStopsMap, setViennaStopsMap] = useState<any>({});
  const [barcelonaVehicles, setBarcelonaVehicles] = useState<Vehicle[]>([]);
  // Barcelona stage 1 source mix: trains GPS, AMB buses estimated, TMB absent.
  const [barcelonaMeta, setBarcelonaMeta] = useState<{ gpsCount: number; estimatedCount: number } | null>(null);
  // Mediolan i Wiedeń nie mają GPS pojazdów: pokazujemy tylko czasy odjazdów.
  const [noGpsCity, setNoGpsCity] = useState<boolean>(false);
  // Flaga z serwera: dane z kopii zapasowej (cached/stale)
  const [dataStale, setDataStale] = useState<boolean>(false);

  // Global Regions State
  const [regions, setRegions] = useState<any[]>([]);
  const [editingRegion, setEditingRegion] = useState<any | null>(null);
  const [tempVisibleRegionIds, setTempVisibleRegionIds] = useState<string[]>([]);

  const handleShowRegionTemporarily = (regionId: string) => {
    setTempVisibleRegionIds(prev => [...prev, regionId]);
    setTimeout(() => {
      setTempVisibleRegionIds(prev => prev.filter(id => id !== regionId));
    }, 15000); // Display for 15 seconds then fade/hide
  };

  // Load Regions from RTDB
  useEffect(() => {
    const regionsRef = ref(rtdb, 'regions');
    const unsubscribe = onValue(regionsRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        const list = Object.keys(val).map(key => ({
          id: key,
          ...val[key]
        }));
        setRegions(list);
      } else {
        setRegions([]);
      }
    }, (error) => {
      console.error("Failed to load regions:", error);
    });
    return () => unsubscribe();
  }, []);

  // Stop Arrows Custom Data
  const [firebaseStopArrows, setFirebaseStopArrows] = useState<Record<string, { stopId: string; stopDirection?: number | null }>>({});
  const [arrowModeEnabled, setArrowModeEnabled] = useState(false);
  const [arrowModeOnlySelected, setArrowModeOnlySelected] = useState(false);
  const [editingStopAngle, setEditingStopAngle] = useState<number>(0);
  const [showFinishedCheckmarks, setShowFinishedCheckmarks] = useState(false);
  const [clientCheckedStops, setClientCheckedStops] = useState<string[]>([]);
  const [disableNearbyMarkers, setDisableNearbyMarkers] = useState(false);

  // API Diagnostics Mode
  const [apiDiagnosticsEnabled, setApiDiagnosticsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('albatrosova_api_diagnostics') === 'true';
    }
    return false;
  });

  const handleToggleApiDiagnostics = useCallback((val?: boolean) => {
    setApiDiagnosticsEnabled(prev => {
      const next = val !== undefined ? val : !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('albatrosova_api_diagnostics', String(next));
      }
      return next;
    });
  }, []);

  // Load Stop Arrows from RTDB
  useEffect(() => {
    const arrowsRef = ref(rtdb, 'stop_arrows');
    const unsubscribe = onValue(arrowsRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        setFirebaseStopArrows(val);
      } else {
        setFirebaseStopArrows({});
      }
    }, (error) => {
      console.error("Failed to load stop_arrows:", error);
    });
    return () => unsubscribe();
  }, []);

  // Fetch Prague Live Vehicles from Golemio API
  useEffect(() => {
    let isMounted = true;
    const fetchPragueVehicles = async () => {
      try {
        const res = await fetch('/api/golemio/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data && Array.isArray(data.vehicles)) {
          setPragueVehicles(data.vehicles);
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 60)));
          setNoGpsCity(Boolean(data.noGps || data.gps === false));
          const pNow = new Date();
          setLastGpsCheckTime(pNow);
          setHasFetchedGpsOnce(true);
          const onlineTrams = data.vehicles.filter((v: any) => (v.type === 'tram' || v.vehicleType === 'tram') && !v.isOffline);
          const onlineBuses = data.vehicles.filter((v: any) => v.type !== 'tram' && v.vehicleType !== 'tram' && !v.isOffline);
          if (onlineTrams.length > 0) setLastTramGpsTime(pNow);
          if (onlineBuses.length > 0) setLastBusGpsTime(pNow);
          if (onlineTrams.length > 0 || onlineBuses.length > 0) {
            setGpsNoticeDismissed(false);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Failed to fetch Prague vehicles:', err);
        }
      }
    };

    if (selectedCity === 'Praha') {
      fetchPragueVehicles();
      const interval = setInterval(fetchPragueVehicles, 4000);
      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    } else {
      setPragueVehicles([]);
    }
  }, [selectedCity]);

  // Fetch Rome Live Vehicles from ATAC / Roma Mobilità GTFS-RT feed
  useEffect(() => {
    let isMounted = true;
    const fetchRomeVehicles = async () => {
      try {
        const res = await fetch('/api/rome/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data && Array.isArray(data.vehicles)) {
          setRomeVehicles(data.vehicles);
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 60)));
          setNoGpsCity(Boolean(data.noGps || data.gps === false));
          const rNow = new Date();
          setLastGpsCheckTime(rNow);
          setHasFetchedGpsOnce(true);
          const onlineTrams = data.vehicles.filter((v: any) => (v.type === 'tram' || v.vehicleType === 'tram') && !v.isOffline);
          const onlineBuses = data.vehicles.filter((v: any) => v.type !== 'tram' && v.vehicleType !== 'tram' && !v.isOffline);
          if (onlineTrams.length > 0) setLastTramGpsTime(rNow);
          if (onlineBuses.length > 0) setLastBusGpsTime(rNow);
          if (onlineTrams.length > 0 || onlineBuses.length > 0) {
            setGpsNoticeDismissed(false);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Failed to fetch Rome vehicles:', err);
        }
      }
    };

    if (selectedCity === 'Roma') {
      fetchRomeVehicles();
      const interval = setInterval(fetchRomeVehicles, 4000);
      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    } else {
      setRomeVehicles([]);
    }
  }, [selectedCity]);

  // Mediolan: brak GPS pojazdów — nie pokazujemy markerów, tylko czasy odjazdów.
  // Endpoint zwraca brak pojazdów oraz flagę gps:false/noGps (ew. cached/stale).
  useEffect(() => {
    let isMounted = true;
    const fetchMilanoStatus = async () => {
      try {
        const res = await fetch('/api/milano/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data) {
          setMilanoVehicles([]);
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 60)));
          setNoGpsCity(true);
          setHasFetchedGpsOnce(true);
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Failed to fetch Milano status:', err);
        }
      }
    };

    if (selectedCity === 'Milano') {
      setMilanoVehicles([]);
      setNoGpsCity(true);
      fetchMilanoStatus();
      const interval = setInterval(fetchMilanoStatus, 30000);
      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    } else {
      setMilanoVehicles([]);
    }
  }, [selectedCity]);

  // Fetch Ostrava Live Vehicles
  useEffect(() => {
    let isMounted = true;
    const fetchOstravaVehicles = async () => {
      try {
        const res = await fetch('/api/ostrava/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data && Array.isArray(data.vehicles)) {
          setOstravaVehicles(data.vehicles);
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 60)));
          setNoGpsCity(Boolean(data.noGps || data.gps === false));
          const rNow = new Date();
          setLastGpsCheckTime(rNow);
          setHasFetchedGpsOnce(true);
          const onlineTrams = data.vehicles.filter((v: any) => (v.type === 'tram' || v.vehicleType === 'tram') && !v.isOffline);
          const onlineBuses = data.vehicles.filter((v: any) => v.type !== 'tram' && v.vehicleType !== 'tram' && !v.isOffline);
          if (onlineTrams.length > 0) setLastTramGpsTime(rNow);
          if (onlineBuses.length > 0) setLastBusGpsTime(rNow);
          if (onlineTrams.length > 0 || onlineBuses.length > 0) {
            setGpsNoticeDismissed(false);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Failed to fetch Ostrava vehicles:', err);
        }
      }
    };

    if (selectedCity === 'Ostrawa') {
      fetchOstravaVehicles();
      const interval = setInterval(fetchOstravaVehicles, 4000);
      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    } else {
      setOstravaVehicles([]);
    }
  }, [selectedCity]);

  // Wiedeń: brak GPS pojazdów — nie pokazujemy markerów, tylko czasy odjazdów.
  // Endpoint zwraca brak pojazdów oraz flagę gps:false/noGps (ew. cached/stale).
  useEffect(() => {
    let isMounted = true;
    const fetchViennaStatus = async () => {
      try {
        const res = await fetch('/api/vienna/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data) {
          setViennaVehicles([]);
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 60)));
          setNoGpsCity(true);
          setHasFetchedGpsOnce(true);
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Failed to fetch Vienna status:', err);
        }
      }
    };

    if (selectedCity === 'Wiedeń') {
      setViennaVehicles([]);
      setNoGpsCity(true);
      fetchViennaStatus();
      const interval = setInterval(fetchViennaStatus, 30000);
      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    } else {
      setViennaVehicles([]);
    }
  }, [selectedCity]);

  // Barcelona stage 1: Renfe Rodalies + FGC trains (reported GPS positions),
  // AMB metropolitan buses (estimated from TripUpdates, dashed markers).
  // TMB buses/metro/trams have no public GPS and are not simulated.
  useEffect(() => {
    let isMounted = true;
    const fetchBarcelonaVehicles = async () => {
      try {
        const res = await fetch('/api/barcelona/vehicles');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data && Array.isArray(data.vehicles)) {
          setBarcelonaVehicles(data.vehicles);
          setBarcelonaMeta({ gpsCount: data.gpsCount ?? 0, estimatedCount: data.estimatedCount ?? 0 });
          setDataStale(Boolean(data.stale || (data.cached && (data.dataAgeSeconds ?? 0) > 120)));
          setNoGpsCity(false);
          setLastGpsCheckTime(new Date());
          setHasFetchedGpsOnce(true);
          if (data.vehicles.length > 0) setGpsNoticeDismissed(false);
        }
      } catch (err) {
        if (isMounted) console.warn('Failed to fetch Barcelona vehicles:', err);
      }
    };
    if (selectedCity === 'Barcelona') {
      fetchBarcelonaVehicles();
      const interval = setInterval(fetchBarcelonaVehicles, 15000);
      return () => { isMounted = false; clearInterval(interval); };
    } else {
      setBarcelonaVehicles([]);
      setBarcelonaMeta(null);
    }
  }, [selectedCity]);

  // Automatically reset selected vehicle and stop when changing city
  useEffect(() => {
    setSelectedVehicleId(null);
    setSelectedLineId(null);
    setSelectedStop(null);
    setDataStale(false);
    setNoGpsCity(selectedCity === 'Milano' || selectedCity === 'Wiedeń');
  }, [selectedCity]);

  const allVehicles = useMemo(() => {
    // Mediolan i Wiedeń celowo zwracają pustą listę: brak GPS, tylko czasy odjazdów.
    if (selectedCity === 'Roma') return romeVehicles;
    if (selectedCity === 'Ostrawa') return ostravaVehicles;
    if (selectedCity === 'Praha') return pragueVehicles;
    if (selectedCity === 'Barcelona') return barcelonaVehicles;
    return [];
  }, [pragueVehicles, romeVehicles, ostravaVehicles, barcelonaVehicles, selectedCity]);

  const [customTramColor, setCustomTramColor] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = document.cookie.match(/custom_tram_color=([^;]+)/);
      if (match) return decodeURIComponent(match[1]);
      const ls = localStorage.getItem('custom_tram_color');
      if (ls) return ls;
    }
    return '#F7941F';
  });

  const [customBusColor, setCustomBusColor] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = document.cookie.match(/custom_bus_color=([^;]+)/);
      if (match) return decodeURIComponent(match[1]);
      const ls = localStorage.getItem('custom_bus_color');
      if (ls) return ls;
    }
    return '#bd202e';
  });

  const [customNightColor, setCustomNightColor] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = document.cookie.match(/custom_night_color=([^;]+)/);
      if (match) return decodeURIComponent(match[1]);
      const ls = localStorage.getItem('custom_night_color');
      if (ls) return ls;
    }
    return '#000000';
  });

  const [customSeasonalColor, setCustomSeasonalColor] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = document.cookie.match(/custom_seasonal_color=([^;]+)/);
      if (match) return decodeURIComponent(match[1]);
      const ls = localStorage.getItem('custom_seasonal_color');
      if (ls) return ls;
    }
    return '#38bdf8';
  });

  useEffect(() => {
    applyTransitColors(customTramColor, customBusColor, customNightColor, customSeasonalColor);
  }, [customTramColor, customBusColor, customNightColor, customSeasonalColor, selectedCity]);

  const handleVehicleColorsChange = (tramColor: string, busColor: string, nightColor?: string, seasonalColor?: string) => {
    setCustomTramColor(tramColor);
    setCustomBusColor(busColor);
    const nColor = nightColor || customNightColor;
    setCustomNightColor(nColor);
    const sColor = seasonalColor || customSeasonalColor;
    setCustomSeasonalColor(sColor);
    applyTransitColors(tramColor, busColor, nColor, sColor);
    if (typeof window !== 'undefined') {
      localStorage.setItem('custom_tram_color', tramColor);
      localStorage.setItem('custom_bus_color', busColor);
      localStorage.setItem('custom_night_color', nColor);
      localStorage.setItem('custom_seasonal_color', sColor);
      const d = new Date();
      d.setTime(d.getTime() + (365 * 24 * 60 * 60 * 1000));
      document.cookie = `custom_tram_color=${encodeURIComponent(tramColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_bus_color=${encodeURIComponent(busColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_night_color=${encodeURIComponent(nColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
      document.cookie = `custom_seasonal_color=${encodeURIComponent(sColor)};expires=${d.toUTCString()};path=/;SameSite=Lax`;
    }
  };
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [selectedStop, setSelectedStop] = useState<TransitStop | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [rawStops, setStops] = useState<Record<string, TransitStop>>({});
  const [stopsLoading, setStopsLoading] = useState<boolean>(false);
  const [isBackgroundLoading, setIsBackgroundLoading] = useState<boolean>(false);

  // GPS health monitoring states
  const [hasFetchedGpsOnce, setHasFetchedGpsOnce] = useState<boolean>(false);
  const [lastTramGpsTime, setLastTramGpsTime] = useState<Date | null>(null);
  const [lastBusGpsTime, setLastBusGpsTime] = useState<Date | null>(null);
  const [lastGpsCheckTime, setLastGpsCheckTime] = useState<Date>(() => new Date());
  const [gpsNoticeDismissed, setGpsNoticeDismissed] = useState<boolean>(false);

  const [hiddenStops, setHiddenStops] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('albatrosova_hidden_stops');
      if (saved) {
        let parsed = JSON.parse(saved);
        if (typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsed = Object.values(parsed);
        }
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return ['15095', '15093', '300', '14460', '301', '14740', '14804'];
  });

  const [showAccessTrips, setShowAccessTrips] = useState<boolean>(() => {
    return localStorage.getItem('albatrosova_show_access_trips') === 'true';
  });

  const updateHiddenStops = (newStops: string[]) => {
    setHiddenStops(newStops);
    localStorage.setItem('albatrosova_hidden_stops', JSON.stringify(newStops));
    try {
      set(ref(rtdb, 'settings/hiddenStops'), newStops);
    } catch (err) {
      console.error("Firebase save hiddenStops error:", err);
    }
  };

  const updateShowAccessTrips = (val: boolean) => {
    setShowAccessTrips(val);
    localStorage.setItem('albatrosova_show_access_trips', String(val));
    try {
      set(ref(rtdb, 'settings/showAccessTrips'), val);
    } catch (err) {
      console.error("Firebase save showAccessTrips error:", err);
    }
  };



  const [linesLoaded, setLinesLoaded] = useState<number>(0);

  // Draggable Korektor Strzałek Panel state
  const [korektorPos, setKorektorPos] = useState<{ x: number; y: number } | null>(null);
  const korektorDraggingRef = React.useRef(false);
  const korektorDragStartRef = React.useRef<{ pageX: number; pageY: number; initialX: number; initialY: number }>({ pageX: 0, pageY: 0, initialX: 0, initialY: 0 });

  const handleKorektorPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    korektorDraggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const currentX = korektorPos ? korektorPos.x : 0;
    const currentY = korektorPos ? korektorPos.y : 0;
    korektorDragStartRef.current = {
      pageX: e.clientX,
      pageY: e.clientY,
      initialX: currentX,
      initialY: currentY
    };
  };

  const handleKorektorPointerMove = (e: React.PointerEvent) => {
    if (!korektorDraggingRef.current) return;
    const dx = e.clientX - korektorDragStartRef.current.pageX;
    const dy = e.clientY - korektorDragStartRef.current.pageY;
    setKorektorPos({
      x: korektorDragStartRef.current.initialX + dx,
      y: korektorDragStartRef.current.initialY + dy
    });
  };

  const handleKorektorPointerUp = (e: React.PointerEvent) => {
    if (korektorDraggingRef.current) {
      korektorDraggingRef.current = false;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

  const [socialInstagram, setSocialInstagram] = useState('https://instagram.com');
  const [socialGithub, setSocialGithub] = useState('https://github.com');
  const [socialDiscord, setSocialDiscord] = useState('https://discord.com');
  const [socialEmail, setSocialEmail] = useState('kontakt@albatrosova.gda.pl');
  const [socialCopyright, setSocialCopyright] = useState('Albatrosova');

  // Firebase state & listener
  const [firebasePhotos, setFirebasePhotos] = useState<Record<string, string>>({});
  const [vehicleConfigs, setVehicleConfigs] = useState<Record<string, any>>({});
  const [vehicleInfoEmojis, setVehicleInfoEmojis] = useState<VehicleInfoEmojis>(DEFAULT_VEHICLE_INFO_EMOJIS);
  const [customStops, setCustomStops] = useState<Record<string, CustomDummyStop>>({});
  const [customRoutes, setCustomRoutes] = useState<Record<string, CustomDummyRoute>>({});
  const [dummyVehicleInfo, setDummyVehicleInfo] = useState<Record<string, any>>({});

  useEffect(() => {
    try {
      const dummyInfoRef = ref(customRtdb, 'dummy_vehicle_info');
      const unsubscribeDummy = onValue(dummyInfoRef, (snapshot) => {
        setDummyVehicleInfo(snapshot.val() || {});
      });

      const customStopsRef = ref(customRtdb, 'customStops');
      const unsubscribe1 = onValue(customStopsRef, (snapshot) => {
        setCustomStops(snapshot.val() || {});
      });

      const customRoutesRef = ref(customRtdb, 'customRoutes');
      const unsubscribe2 = onValue(customRoutesRef, (snapshot) => {
        const val = snapshot.val() || {};
        const filtered: Record<string, CustomDummyRoute> = {};
        Object.entries(val).forEach(([k, r]: [string, any]) => {
          const lId = String(r?.lineId || '').toUpperCase().trim();
          const rName = String(r?.name || '').toUpperCase().trim();
          const keyUpper = String(k || '').toUpperCase().trim();
          if (lId !== 'T8' && lId !== '808' && rName !== 'T8' && rName !== '808' && keyUpper !== 'T8' && keyUpper !== '808') {
            filtered[k] = r;
          }
        });
        setCustomRoutes(filtered);
      });

      return () => {
        unsubscribeDummy();
        unsubscribe1();
        unsubscribe2();
      };
    } catch (err) {
      console.error("Firebase customStops/customRoutes subscription error:", err);
    }
  }, []);

  // Combine rawStops (city GTFS stops) with customStops (dummy stops)
  const combinedRawStops = useMemo(() => {
    const result: Record<string, TransitStop> = { ...rawStops };
    if (customStops) {
      Object.values(customStops).forEach(cs => {
        if (cs && cs.id && cs.lat && cs.lng) {
          result[cs.id] = {
            id: cs.id,
            name: cs.name || 'Przystanek Dummy',
            lat: cs.lat,
            lng: cs.lng,
            stopCode: cs.stopCode || '10',
            type: cs.vehicleType === 'tram' ? 'TRAM' : 'BUS',
            zone: '1',
            stopDirection: (cs as any).stopDirection
          } as TransitStop;
        }
      });
    }
    return result;
  }, [rawStops, customStops]);

  // Keep selectedStop synchronized with updated stop names/data
  useEffect(() => {
    if (!selectedStop) return;
    const latest = combinedRawStops[selectedStop.id];
    if (latest && latest.name && latest.name !== selectedStop.name) {
      setSelectedStop(prev => prev ? { ...prev, name: latest.name } : null);
    }
  }, [combinedRawStops, selectedStop?.id, selectedStop?.name]);

  const totalStopsCount = useMemo(() => Object.keys(combinedRawStops).length, [combinedRawStops]);

  const stopsWithFbArrowsCount = useMemo(() => {
    return Object.entries(combinedRawStops).filter(([id, stop]) => {
      const arrow = firebaseStopArrows[id];
      return arrow && arrow.stopDirection !== undefined && arrow.stopDirection !== null;
    }).length;
  }, [combinedRawStops, firebaseStopArrows]);

  const stopsWithoutFbArrowsCount = useMemo(() => {
    return Math.max(0, totalStopsCount - stopsWithFbArrowsCount);
  }, [totalStopsCount, stopsWithFbArrowsCount]);

  const stops = useMemo(() => {
    const result: Record<string, TransitStop> = {};
    Object.entries(combinedRawStops).forEach(([id, stop]) => {
      if (hiddenStops.includes(String(id).trim())) {
        return;
      }
      if (arrowModeEnabled && arrowModeOnlySelected) {
        if (!selectedStop || String(selectedStop.id) !== String(id)) {
          return;
        }
      }

      // Check if this is the currently edited stop in Arrow Mode
      if (arrowModeEnabled && selectedStop && String(selectedStop.id) === String(id)) {
        result[id] = {
          ...stop,
          stopDirection: editingStopAngle
        };
        return;
      }

      // Apply firebase stop direction overlays
      const override = firebaseStopArrows[id];
      if (override && override.stopDirection !== undefined && override.stopDirection !== null && !isNaN(Number(override.stopDirection))) {
        result[id] = {
          ...stop,
          stopDirection: Number(override.stopDirection)
        };
      } else {
        result[id] = { ...stop };
      }
    });
    return result;
  }, [combinedRawStops, hiddenStops, arrowModeEnabled, arrowModeOnlySelected, selectedStop, editingStopAngle, firebaseStopArrows]);

  const sortedStopsList = useMemo(() => {
    return Object.values(combinedRawStops)
      .filter(s => !hiddenStops.includes(String(s.id).trim()))
      .sort((a, b) => {
        const nameA = a.name || '';
        const nameB = b.name || '';
        const comp = nameA.localeCompare(nameB, 'pl');
        if (comp !== 0) return comp;
        return String(a.id).localeCompare(String(b.id));
      });
  }, [combinedRawStops, hiddenStops]);

  // Synchronize editing angle when a stop is selected or updated
  // Modified to preserve the last generated/edited angle instead of resetting to 0
  useEffect(() => {
    if (arrowModeEnabled && selectedStop) {
      const fbVal = firebaseStopArrows[selectedStop.id];
      if (fbVal && fbVal.stopDirection !== undefined && fbVal.stopDirection !== null) {
        setEditingStopAngle(Number(fbVal.stopDirection));
      } else if (selectedStop.stopDirection !== undefined && selectedStop.stopDirection !== null && !isNaN(selectedStop.stopDirection)) {
        setEditingStopAngle(selectedStop.stopDirection);
      } else {
        // Keep the last generated/edited angle instead of starting from zero
      }
    }
  }, [selectedStop, arrowModeEnabled, firebaseStopArrows]);
  const [fbCookieBannerEnabled, setFbCookieBannerEnabled] = useState<boolean>(false);
  const [fbTestModeEnabled, setFbTestModeEnabled] = useState<boolean>(false);
  const [fbEnableStopTimetableTestPanel, setFbEnableStopTimetableTestPanel] = useState<boolean>(() => localStorage.getItem('enableStopTimetableTestPanel') === 'true');
  const [fbDisableShowRoute, setFbDisableShowRoute] = useState<boolean>(false);
  const [disableStopArrows, setDisableStopArrows] = useState<boolean>(false);
  const [disableStopEmojis, setDisableStopEmojis] = useState<boolean>(false);
  const [disableVehiclePopup, setDisableVehiclePopup] = useState<boolean>(false);
  const [hideSchedulesLiveVehicles, setHideSchedulesLiveVehicles] = useState<boolean>(() => localStorage.getItem('hideSchedulesLiveVehicles') === 'true');
  const [hideArrivalsAtTerminalStops, setHideArrivalsAtTerminalStops] = useState<boolean>(() => localStorage.getItem('hideArrivalsAtTerminalStops') === 'true');
  const [hideDepartedDelay, setHideDepartedDelay] = useState<boolean>(() => localStorage.getItem('hideDepartedDelay') !== 'false');

  const handleHideSchedulesLiveVehiclesChange = (val: boolean) => {
    setHideSchedulesLiveVehicles(val);
    localStorage.setItem('hideSchedulesLiveVehicles', String(val));
  };

  const handleHideArrivalsAtTerminalStopsChange = (val: boolean) => {
    setHideArrivalsAtTerminalStops(val);
    localStorage.setItem('hideArrivalsAtTerminalStops', String(val));
  };

  const handleHideDepartedDelayChange = (val: boolean) => {
    setHideDepartedDelay(val);
    localStorage.setItem('hideDepartedDelay', String(val));
  };

  const handleDisableVehiclePopupChange = (val: boolean) => {
    setDisableVehiclePopup(val);
    localStorage.setItem('disableVehiclePopup', String(val));
    try {
      const settingsRef = ref(rtdb, 'settings');
      set(settingsRef, {
        cookieBannerEnabled: fbCookieBannerEnabled,
        testModeEnabled: fbTestModeEnabled,
        disableStopArrows,
        disableStopEmojis,
        disableVehiclePopup: val,
        hiddenStops,
        showAccessTrips,
        disableShowRoute: fbDisableShowRoute,
        devMode,
        devModeEstimatedReturn
      });
    } catch (err) {
      console.error("Failed to save disableVehiclePopup to Firebase settings:", err);
    }
  };

  const handleApplyPreset = (preset: any) => {
    if (!preset) return;
    if (preset.roundMarkers !== undefined) setRoundMarkers(preset.roundMarkers);
    if (preset.showSideNumber !== undefined) setShowSideNumber(preset.showSideNumber);
    if (preset.showBrigadeNumber !== undefined) setShowBrigadeNumber(preset.showBrigadeNumber);
    if (preset.showDelay !== undefined) setShowDelay(preset.showDelay);
    if (preset.showVehicleLabels !== undefined) setShowVehicleLabels(preset.showVehicleLabels);
    if (preset.colorMarkersByDelay !== undefined) setColorMarkersByDelay(preset.colorMarkersByDelay);
    if (preset.dontMinimizeMarkers !== undefined) setDontMinimizeMarkers(preset.dontMinimizeMarkers);
    if (preset.invertedPunctuality !== undefined) setInvertedPunctuality(preset.invertedPunctuality);
    if (preset.mapStyle !== undefined) setMapStyle(preset.mapStyle);
    if (preset.theme !== undefined) setTheme(preset.theme);
    if (preset.selectedFont !== undefined) setSelectedFont(preset.selectedFont);
    if (preset.useDelayColorForEverything !== undefined) setUseDelayColorForEverything(preset.useDelayColorForEverything);
    if (preset.useDelayColorForPanel !== undefined) setUseDelayColorForPanel(preset.useDelayColorForPanel);
    if (preset.useDelayColorForRoute !== undefined) setUseDelayColorForRoute(preset.useDelayColorForRoute);
    if (preset.disableVehiclePopup !== undefined) setDisableVehiclePopup(preset.disableVehiclePopup);
    if (preset.hideSchedulesLiveVehicles !== undefined) setHideSchedulesLiveVehicles(preset.hideSchedulesLiveVehicles);
    if (preset.hideArrivalsAtTerminalStops !== undefined) setHideArrivalsAtTerminalStops(preset.hideArrivalsAtTerminalStops);
    if (preset.hideDepartedDelay !== undefined) setHideDepartedDelay(preset.hideDepartedDelay);
    if (preset.alwaysShowHoverInfo !== undefined) setAlwaysShowHoverInfo(preset.alwaysShowHoverInfo);
    if (preset.showBrigadeInStopPanel !== undefined) setShowBrigadeInStopPanel(preset.showBrigadeInStopPanel);
    if (preset.showVehicleInStopPanel !== undefined) setShowVehicleInStopPanel(preset.showVehicleInStopPanel);
    if (preset.useDeviceTimeZone !== undefined) setUseDeviceTimeZone(preset.useDeviceTimeZone);
    if (preset.showOnlySelectedVehicle !== undefined) setShowOnlySelectedVehicle(preset.showOnlySelectedVehicle);
    if (preset.horizontalScheduleLayout !== undefined) setHorizontalScheduleLayout(preset.horizontalScheduleLayout);
    if (preset.hideStopNamesInRoutePanel !== undefined) setHideStopNamesInRoutePanel(preset.hideStopNamesInRoutePanel);
  };

  const [historicVehicles, setHistoricVehicles] = useState<any[]>(DEFAULT_HISTORIC_VEHICLES);
  const [historicButtonRanges, setHistoricButtonRanges] = useState<any[]>([]);
  const [historicButtonConstants, setHistoricButtonConstants] = useState<{ alwaysSatSunHol: boolean; alwaysWeekdays: boolean }>({
    alwaysSatSunHol: false,
    alwaysWeekdays: false
  });

  const [mainButtonConfig, setMainButtonConfig] = useState<CustomMainButtonConfig>(DEFAULT_MAIN_BUTTON_CONFIG);

  useEffect(() => {
    try {
      const configRef = ref(rtdb, 'main_button_config');
      const unsubscribe = onValue(configRef, (snapshot) => {
        const data = snapshot.val();
        if (data && typeof data === 'object') {
          setMainButtonConfig({
            ...DEFAULT_MAIN_BUTTON_CONFIG,
            ...data,
            customVehicles: Array.isArray(data.customVehicles) ? data.customVehicles : []
          });
        } else {
          setMainButtonConfig(DEFAULT_MAIN_BUTTON_CONFIG);
        }
      }, (error) => {
        console.error("Firebase main_button_config error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase main_button_config subscription error:", err);
    }
  }, []);

  const handleSaveMainButtonConfig = (newConfig: CustomMainButtonConfig) => {
    setMainButtonConfig(newConfig);
    try {
      const configRef = ref(rtdb, 'main_button_config');
      set(configRef, newConfig);
    } catch (err) {
      console.error("Failed to save main_button_config:", err);
    }
  };

  useEffect(() => {
    try {
      const historicRef = ref(rtdb, 'historic_vehicles');
      const unsubscribe = onValue(historicRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          // data can be an array or object
          const arr = Array.isArray(data)
            ? data.filter(Boolean)
            : Object.keys(data).map(k => ({ ...data[k], id: data[k].id || k }));
          setHistoricVehicles(arr);
        } else {
          setHistoricVehicles(DEFAULT_HISTORIC_VEHICLES);
        }
      }, (error) => {
        console.error("Firebase database historic_vehicles error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase historic subscription error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const rangesRef = ref(rtdb, 'historic_button_ranges');
      const unsubscribe = onValue(rangesRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          const arr = Array.isArray(data)
            ? data.filter(Boolean)
            : Object.keys(data).map(k => ({ ...data[k], id: data[k].id || k }));
          setHistoricButtonRanges(arr);
        } else {
          setHistoricButtonRanges([]);
        }
      }, (error) => {
        console.error("Firebase database historic_button_ranges error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase historic button ranges subscription error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const constantsRef = ref(rtdb, 'historic_button_constants');
      const unsubscribe = onValue(constantsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setHistoricButtonConstants({
            alwaysSatSunHol: !!data.alwaysSatSunHol,
            alwaysWeekdays: !!data.alwaysWeekdays
          });
        } else {
          setHistoricButtonConstants({
            alwaysSatSunHol: false,
            alwaysWeekdays: false
          });
        }
      }, (error) => {
        console.error("Firebase database historic_button_constants error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase historic button constants subscription error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const photosRef = ref(rtdb, 'vehicle_photos');
      const unsubscribe = onValue(photosRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setFirebasePhotos(data);
        } else {
          setFirebasePhotos({});
        }
      }, (error) => {
        console.error("Firebase database onValue error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase initialization or connection error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      let pConfigs: any = {}, tConfigs: any = {}, regDb: any = {}, dummyDb: any = {};

      const syncAllVehicleConfigs = () => {
        const merged: Record<string, any> = {
          ...pConfigs,
          ...tConfigs
        };

        if (regDb && typeof regDb === 'object') {
          Object.values(regDb).forEach((cityObj: any) => {
            if (cityObj && typeof cityObj === 'object') {
              Object.entries(cityObj).forEach(([sideNum, item]) => {
                if (item) merged[sideNum] = item;
              });
            }
          });
        }

        if (dummyDb && typeof dummyDb === 'object') {
          Object.entries(dummyDb).forEach(([k, item]: [string, any]) => {
            if (item && (item.brand || item.model || item.photoUrl)) {
              const cleanK = String(k).replace(/^line_/, '').trim();
              if (!merged[cleanK]) {
                merged[cleanK] = item;
              }
            }
          });
        }

        setVehicleConfigs(merged);
        registerCustomVehicles(merged);
      };

      const unsub1 = onValue(ref(rtdb, 'vehicle_configs'), (snap) => {
        pConfigs = snap.val() || {};
        syncAllVehicleConfigs();
      });
      const unsub2 = onValue(ref(customRtdb, 'vehicle_configs'), (snap) => {
        tConfigs = snap.val() || {};
        syncAllVehicleConfigs();
      });
      const unsub4 = onValue(ref(rtdb, 'regional_vehicles_db'), (snap) => {
        regDb = snap.val() || {};
        syncAllVehicleConfigs();
      });
      const unsub5 = onValue(ref(rtdb, 'dummy_vehicle_info'), (snap) => {
        dummyDb = snap.val() || {};
        syncAllVehicleConfigs();
      });

      return () => {
        unsub1(); unsub2(); unsub4(); unsub5();
      };
    } catch (err) {
      console.error("Firebase vehicle_configs subscription error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const emojisRef = ref(rtdb, 'vehicle_info_emojis');
      const unsubscribe = onValue(emojisRef, (snapshot) => {
        const data = snapshot.val();
        if (data && typeof data === 'object') {
          setVehicleInfoEmojis({ ...DEFAULT_VEHICLE_INFO_EMOJIS, ...data });
        } else {
          setVehicleInfoEmojis(DEFAULT_VEHICLE_INFO_EMOJIS);
        }
      }, (error) => {
        console.error("Firebase database vehicle_info_emojis error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase vehicle_info_emojis subscription error:", err);
    }
  }, []);

  // Powiadomienia live modal state
  const [showLiveNotificationsModal, setShowLiveNotificationsModal] = useState<boolean>(false);
  const [liveNotifTab, setLiveNotifTab] = useState<'panel' | 'split' | 'bot'>('panel');
  const [liveNotifPlatform, setLiveNotifPlatform] = useState<'telegram' | 'discord'>('telegram');
  const [telegramChatIdInput, setTelegramChatIdInput] = useState<string>('');
  const [discordWebhookInput, setDiscordWebhookInput] = useState<string>(() => {
    return localStorage.getItem('albatrosova_discord_webhook') || '';
  });
  const isEditingDiscordWebhookRef = React.useRef<boolean>(false);
  const [telegramLoginError, setTelegramLoginError] = useState<string | null>(null);
  const [loggedTelegramChatId, setLoggedTelegramChatId] = useState<string>(() => {
    return localStorage.getItem('albatrosova_telegram_chat_id') || '';
  });

  const handleTelegramLogin = (inputStr: string) => {
    if (!inputStr.trim()) return;
    const cleanInput = inputStr.trim();
    setTelegramLoginError(null);

    // Verify if user or secret_code exists in users node in Firebase 3 (telegramRtdb)
    get(ref(telegramRtdb, 'users')).then((usersSnap) => {
      let foundUserKey: string | null = null;
      let resolvedChatId: string | null = null;

      if (usersSnap.exists()) {
        const usersData = usersSnap.val();
        if (usersData && typeof usersData === 'object') {
          if (usersData[cleanInput]) {
            foundUserKey = cleanInput;
            resolvedChatId = usersData[cleanInput].chat_id ? String(usersData[cleanInput].chat_id) : cleanInput;
          } else {
            const foundKey = Object.keys(usersData).find(k => {
              const u = usersData[k];
              return u && (
                String(u.chat_id) === cleanInput ||
                String(u.secret_code) === cleanInput ||
                String(u.code) === cleanInput
              );
            });
            if (foundKey) {
              foundUserKey = foundKey;
              resolvedChatId = usersData[foundKey].chat_id ? String(usersData[foundKey].chat_id) : foundKey;
            }
          }
        }
      }

      if (foundUserKey && resolvedChatId) {
        // Save to browser cache and log in
        localStorage.setItem('albatrosova_telegram_chat_id', resolvedChatId);
        setLoggedTelegramChatId(resolvedChatId);
        setTelegramLoginError(null);

        // Register active chat in telegram_chats
        set(ref(telegramRtdb, `telegram_chats/${resolvedChatId}`), {
          chatId: resolvedChatId,
          updatedAt: Date.now(),
          platform: 'telegram',
          status: 'active'
        }).catch(err => console.error('Error registering telegram chat:', err));
      } else {
        // User NOT found - do NOT create user record and do NOT log in
        setTelegramLoginError(
          language === 'cs'
            ? 'Účet s zadaným ID nebo Kódem nebyl nalezen v databázi!'
            : language === 'en'
            ? 'Account with the specified ID or Code was not found in the database!'
            : 'Nie znaleziono konta z podanym ID lub Kodem w bazie!'
        );
      }
    }).catch(err => {
      console.error("User lookup error:", err);
      setTelegramLoginError('Błąd połączenia z bazą danych!');
    });
  };

  const handleTelegramLogout = () => {
    localStorage.removeItem('albatrosova_telegram_chat_id');
    setLoggedTelegramChatId('');
  };

  // Live Notifications Firebase 3 (telegramRtdb) listener - active ONLY when Live Notifications panel is open
  useEffect(() => {
    if (!showLiveNotificationsModal) return;

    try {
      const liveNotifRef = ref(telegramRtdb, 'live_notifications');
      const unsubscribe = onValue(liveNotifRef, (snapshot) => {
        const data = snapshot.val();
        if (data && data.discord_webhook && data.discord_webhook.url) {
          if (!isEditingDiscordWebhookRef.current) {
            setDiscordWebhookInput(data.discord_webhook.url);
            localStorage.setItem('albatrosova_discord_webhook', data.discord_webhook.url);
          }
        }
      }, (error) => {
        console.warn("Telegram Firebase 3 live_notifications notice:", error);
      });

      const chatsRef = ref(telegramRtdb, 'telegram_chats');
      const unsubscribeChats = onValue(chatsRef, (snapshot) => {
        const data = snapshot.val();
        if (data && typeof data === 'object') {
          const keys = Object.keys(data);
          if (keys.length > 0 && !telegramChatIdInput) {
            setTelegramChatIdInput(keys[0]);
          }
        }
      }, (error) => {
        console.warn("Telegram Firebase 3 chats notice:", error);
      });

      return () => {
        unsubscribe();
        unsubscribeChats();
      };
    } catch (err) {
      console.warn("Firebase 3 telegramRtdb subscription error:", err);
    }
  }, [showLiveNotificationsModal]);

  useEffect(() => {
    try {
      const settingsRef = ref(rtdb, 'settings');
      const unsubscribe = onValue(settingsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setFbCookieBannerEnabled(data.cookieBannerEnabled ?? false);
          setFbTestModeEnabled(data.testModeEnabled ?? false);
          if (data.enableStopTimetableTestPanel !== undefined) {
            setFbEnableStopTimetableTestPanel(Boolean(data.enableStopTimetableTestPanel));
          }
          setDisableStopArrows(data.disableStopArrows ?? false);
          setDisableStopEmojis(data.disableStopEmojis ?? false);
          setDisableVehiclePopup(data.disableVehiclePopup ?? false);
          setDisableChangelog(data.disableChangelog ?? false);
          setFbDisableShowRoute(data.disableShowRoute ?? false);
          setDevMode(data.devMode ?? false);
          setDevModeEstimatedReturn(data.devModeEstimatedReturn ?? '');
          setDisableNearbyMarkers(data.disableNearbyMarkers ?? false);
          if (data.hiddenStops) {
            let hs = data.hiddenStops;
            if (typeof hs === 'object' && !Array.isArray(hs)) {
              hs = Object.values(hs);
            }
            setHiddenStops(hs);
          }
          if (data.showAccessTrips !== undefined) {
            setShowAccessTrips(data.showAccessTrips);
          }
        } else {
          setFbCookieBannerEnabled(false);
          setFbTestModeEnabled(false);
          setDisableStopArrows(false);
          setDisableStopEmojis(false);
          setDisableVehiclePopup(false);
          setFbDisableShowRoute(false);
          setDevMode(false);
          setDevModeEstimatedReturn('');
          setDisableNearbyMarkers(false);
        }
      }, (error) => {
        console.error("Firebase database settings error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase settings subscription error:", err);
    }
  }, []);

  useEffect(() => {
    try {
      const socialRef = ref(customRtdb, 'social_links');
      const unsubscribe = onValue(socialRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setSocialInstagram(data.instagram || 'https://instagram.com');
          setSocialGithub(data.github || 'https://github.com');
          setSocialDiscord(data.discord || 'https://discord.com');
          setSocialEmail(data.email || 'kontakt@albatrosova.gda.pl');
          setSocialCopyright(data.copyright || 'Albatrosova');
        }
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase social_links subscription error:", err);
    }
  }, []);

  const [mapPresets, setMapPresets] = useState<Record<string, any>>({});

  useEffect(() => {
    try {
      const presetsRef = ref(rtdb, 'map_presets');
      const unsubscribe = onValue(presetsRef, (snapshot) => {
        const data = snapshot.val();
        if (data) {
          setMapPresets(data);
        } else {
          const defaultPresets = {
            'preset-domyslny': {
              id: 'preset-domyslny',
              name: 'Domyślny',
              roundMarkers: false,
              showSideNumber: true,
              showBrigadeNumber: false,
              showDelay: true,
              showVehicleLabels: true,
              colorMarkersByDelay: false,
              dontMinimizeMarkers: false,
              invertedPunctuality: false,
              mapStyle: 'dark',
              theme: 'dark',
              selectedFont: 'JetBrains Mono'
            },
            'preset-minimal': {
              id: 'preset-minimal',
              name: 'Kompaktowe Kropki',
              roundMarkers: true,
              showSideNumber: false,
              showBrigadeNumber: false,
              showDelay: false,
              showVehicleLabels: false,
              colorMarkersByDelay: true,
              dontMinimizeMarkers: false,
              invertedPunctuality: false,
              mapStyle: 'dark_osm',
              theme: 'midnight',
              selectedFont: 'Inter'
            },
            'preset-full': {
              id: 'preset-full',
              name: 'Maksimum Informacji',
              roundMarkers: false,
              showSideNumber: true,
              showBrigadeNumber: true,
              showDelay: true,
              showVehicleLabels: true,
              colorMarkersByDelay: true,
              dontMinimizeMarkers: true,
              invertedPunctuality: false,
              mapStyle: 'osm',
              theme: 'light',
              selectedFont: 'Inter'
            }
          };
          set(presetsRef, defaultPresets);
          setMapPresets(defaultPresets);
        }
      }, (error) => {
        console.error("Firebase database map_presets error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase map_presets subscription error:", err);
    }
  }, []);

  // Invitation Code & Login states
  const [inviteCode, setInviteCode] = useState<string | null>(() => localStorage.getItem('albatrosova_invite_code'));
  const [isLoginVerified, setIsLoginVerified] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginInputCode, setLoginInputCode] = useState<string>('');
  const isSyncingRef = React.useRef(false);

  const [language, setLanguage] = useState<'pl' | 'en' | 'cs'>(() => {
    const ck = getCookie('language');
    if (ck === 'pl' || ck === 'en' || ck === 'cs') return ck;
    return (localStorage.getItem('language') as 'pl' | 'en' | 'cs') || 'pl';
  });

  // 5-click online vehicles invitation code revocation state
  const [onlineVehiclesClicks, setOnlineVehiclesClicks] = useState<number>(0);
  const [revokeInviteModalOpen, setRevokeInviteModalOpen] = useState<boolean>(false);
  const onlineClickTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleOnlineVehiclesClick = React.useCallback(() => {
    if (onlineClickTimeoutRef.current) {
      clearTimeout(onlineClickTimeoutRef.current);
    }
    setOnlineVehiclesClicks(prev => {
      const next = prev + 1;
      if (next >= 5) {
        setRevokeInviteModalOpen(true);
        return 0;
      }
      return next;
    });
    onlineClickTimeoutRef.current = setTimeout(() => {
      setOnlineVehiclesClicks(0);
    }, 3500);
  }, []);

  const handleConfirmRevokeInvite = () => {
    localStorage.removeItem('albatrosova_invite_code');
    setInviteCode(null);
    setIsLoginVerified(false);
    setRevokeInviteModalOpen(false);
    setOnlineVehiclesClicks(0);
    setLoginInputCode('');
    setLoginError(null);
    setCityToast(language === 'pl' ? 'Pomyślnie cofnięto kod zaproszenia.' : 'Invitation code successfully revoked.');
    setTimeout(() => setCityToast(null), 3500);
  };

  const handleAutoLogout = React.useCallback((msg?: string) => {
    localStorage.removeItem('albatrosova_invite_code');
    setInviteCode(null);
    setIsLoginVerified(false);
    setShowAdminPanel(false);
    setLoginInputCode('');
    if (msg) {
      setLoginError(msg);
    }
  }, []);

  // Default fallback changelogs with real timestamps and dates
  const DEFAULT_CHANGELOGS: Changelog[] = [
    {
      id: 'ch_20261225_barcelona',
      version: '2.6.0',
      date: '25.12.2026',
      title: 'Barcelona (etap 1): pociągi GPS, autobusy AMB szacowane',
      content: '- Renfe Rodalies i FGC: pozycje pociągów z GPS\n- Autobusy metropolitalne AMB: pozycja szacowana z prognoz TripUpdates (przerywana obwódka markera), to nie jest GPS\n- Autobusy/metro/tramwaje TMB nie mają publicznego GPS i nie są pokazywane do czasu klucza TMB API'
    },
    {
      id: 'ch_20260808_1430',
      version: '2.5.0',
      date: '08.08.2026, 14:30',
      title: 'Miasta zagraniczne: Praga, Ostrawa, Rzym, Mediolan i Wiedeń',
      content: '- Mapa na żywo z prawdziwym GPS dla Pragi, Ostrawy i Rzymu\n- Mediolan i Wiedeń: brak GPS pojazdów, pokazywane są tylko czasy odjazdów\n- Zaktualizowano Dziennik Zmian (Changelog) o precyzyjne, prawdziwe znaczniki czasu i daty'
    },
    {
      id: 'ch_20260808_1215',
      version: '2.4.8',
      date: '08.08.2026, 12:15',
      title: 'Optymalizacja mapy i odświeżanie wozów na żywo',
      content: '- Przeprojektowano warstwę podkładu kartograficznego CartoDB i OpenStreetMap\n- Zwiększono płynność animacji znaczników pojazdów\n- Poprawiono wyświetlanie statusów opóźnień oraz numerów brygad na przystankach'
    },
    {
      id: 'ch_20260805_1020',
      version: '2.3.5',
      date: '05.08.2026, 10:20',
      title: 'Nawigacja przystankowa i kierunki kursów',
      content: '- Wprowadzono interaktywne strzałki kierunkowe na przystankach w trybie edycji Admina\n- Poprawiono synchronizację opóźnień z rozkładami jazdy'
    }
  ];

  // Changelog systems states - declared early to avoid TDZ
  const [changelogs, setChangelogs] = useState<Changelog[]>(DEFAULT_CHANGELOGS);
  const [changelogModalOpen, setChangelogModalOpen] = useState(false);
  const [privacyPolicyModalOpen, setPrivacyPolicyModalOpen] = useState(false);
  const [disableChangelog, setDisableChangelog] = useState(false);
  const [lastViewedChangelogId, setLastViewedChangelogId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('albatrosova_last_viewed_changelog') || getCookie('albatrosova_last_viewed_changelog') || null;
    }
    return null;
  });


  // Sync settings helper
  const syncSettingsFromFirebase = async (code: string) => {
    if (!code) return;
    const cleanCode = code.trim().toUpperCase();
    isSyncingRef.current = true;
    try {
      const dataRef = ref(rtdb, `users_data/${cleanCode}`);
      const snapshot = await get(dataRef);
      if (snapshot.exists()) {
        const data = snapshot.val();
        if (data && typeof data === 'object') {
          Object.keys(data).forEach(key => {
            const val = data[key];
            if (val === undefined || val === null) return;
            const strVal = String(val);

            localStorage.setItem(key, strVal);
            setCookie(key, strVal);
            
            // Trigger React state updates for loaded keys
            if (key === 'mapStyle' && (val === 'light' || val === 'dark' || val === 'osm' || val === 'dark_osm')) setMapStyle(val as any);
            if (key === 'theme' && (val === 'light' || val === 'dark' || val === 'midnight' || val === 'gray')) setTheme(val as any);
            if (key === 'refreshInterval') setRefreshInterval(Number(val));
            if (key === 'showLinesBar') setShowLinesBar(val === 'true' || val === true);
            if (key === 'language' && (val === 'pl' || val === 'en' || val === 'cs')) setLanguage(val as any);
            if (key === 'roundMarkers') setRoundMarkers(val === 'true' || val === true);
            if (key === 'showSideNumber') setShowSideNumber(val !== 'false' && val !== false);
            if (key === 'showBrigadeNumber') setShowBrigadeNumber(val === 'true' || val === true);
            if (key === 'showDelay') setShowDelay(val !== 'false' && val !== false);
            if (key === 'colorMarkersByDelay') setColorMarkersByDelay(val === 'true' || val === true);
            if (key === 'dontMinimizeMarkers') setDontMinimizeMarkers(val === 'true' || val === true);
            if (key === 'useDeviceTimeZone') setUseDeviceTimeZone(val !== 'false' && val !== false);
            if (key === 'invertedPunctuality') setInvertedPunctuality(val === 'true' || val === true);
            if (key === 'showOnlySelectedVehicle') setShowOnlySelectedVehicle(val === 'true' || val === true);
            if (key === 'alwaysShowHoverInfo') setAlwaysShowHoverInfo(val === 'true' || val === true);
            if (key === 'hideOtherStopsOnSelect') setHideOtherStopsOnSelect(val === 'true' || val === true);
            if (key === 'selectedFont') setSelectedFont(strVal);
            if (key === 'disableRouteLoadingBuffer') setDisableRouteLoadingBuffer(val === 'true' || val === true);
            if (key === 'hideStopNamesInRoutePanel') setHideStopNamesInRoutePanel(val === 'true' || val === true);
            if (key === 'showStopNumbersInRoutePanel') setShowStopNumbersInRoutePanel(val === 'true' || val === true);
            if (key === 'useDelayColorForEverything') setUseDelayColorForEverything(val === 'true' || val === true);
            if (key === 'useDelayColorForPanel') setUseDelayColorForPanel(val === 'true' || val === true);
            if (key === 'useDelayColorForRoute') setUseDelayColorForRoute(val === 'true' || val === true);
            if (key === 'horizontalScheduleLayout') setHorizontalScheduleLayout(val === 'true' || val === true);
            if (key === 'showVehicleLabels') setShowVehicleLabels(val !== 'false' && val !== false);
            if (key === 'showBrigadeInStopPanel') setShowBrigadeInStopPanel(val === 'true' || val === true);
            if (key === 'showVehicleInStopPanel') setShowVehicleInStopPanel(val === 'true' || val === true);
            if (key === 'custom_tram_color') setCustomTramColor(strVal);
            if (key === 'custom_bus_color') setCustomBusColor(strVal);
            if (key === 'custom_night_color') setCustomNightColor(strVal);
            if (key === 'custom_seasonal_color') setCustomSeasonalColor(strVal);
            if (key === 'hideSchedulesLiveVehicles') setHideSchedulesLiveVehicles(val === 'true' || val === true);
            if (key === 'hideArrivalsAtTerminalStops') setHideArrivalsAtTerminalStops(val === 'true' || val === true);
            if (key === 'hideDepartedDelay') setHideDepartedDelay(val !== 'false' && val !== false);
            if (key === 'disableVehiclePopup') setDisableVehiclePopup(val === 'true' || val === true);
            if (key === 'showRouteStopLabels') setShowRouteStopLabels(val !== 'false' && val !== false);
            if (key === 'disableShowRouteInstance') setDisableShowRoute(val === 'true' || val === true);
            if (key === 'enableOfflineShowRoute') setEnableOfflineShowRoute(val === 'true' || val === true);
            if (key === 'enableStopTimetableTestPanel') setFbEnableStopTimetableTestPanel(val === 'true' || val === true);
            if (key === 'cookie_consent' || key === 'cookie_type' || key === 'albatrosova_cookie_consent') {
              if (strVal) setCookieBannerOpen(false);
            }
            if (key === 'albatrosova_last_viewed_changelog' || key === 'lastViewedChangelog') setLastViewedChangelogId(strVal);
          });
        }
      }
    } catch (err: any) {
      console.error("Error syncing settings from Firebase:", err);
      if (err?.code === 'PERMISSION_DENIED' || err?.message?.includes('PERMISSION_DENIED') || err?.message?.includes('permission')) {
        handleAutoLogout(
          language === 'pl'
            ? 'Błąd uprawnień konta. Automatycznie wylogowano.'
            : 'Account permission error. Automatically logged out.'
        );
      }
    } finally {
      isSyncingRef.current = false;
    }
  };

  // Real-time listener for user settings in Firebase under users_data/${cleanCode}
  useEffect(() => {
    const code = localStorage.getItem('albatrosova_invite_code') || inviteCode;
    if (!code || !isLoginVerified) return;

    const cleanCode = code.trim().toUpperCase();
    const userSettingsRef = ref(rtdb, `users_data/${cleanCode}`);

    const unsubscribe = onValue(userSettingsRef, (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.val();
      if (!data || typeof data !== 'object') return;

      isSyncingRef.current = true;
      try {
        Object.entries(data).forEach(([key, val]) => {
          if (val === undefined || val === null) return;
          const strVal = String(val);

          // Update browser cache
          localStorage.setItem(key, strVal);
          setCookie(key, strVal);

          // Trigger React state updates
          if (key === 'mapStyle' && (val === 'light' || val === 'dark' || val === 'osm' || val === 'dark_osm')) setMapStyle(val as any);
          if (key === 'theme' && (val === 'light' || val === 'dark' || val === 'midnight' || val === 'gray')) setTheme(val as any);
          if (key === 'refreshInterval') setRefreshInterval(Number(val));
          if (key === 'showLinesBar') setShowLinesBar(val === 'true' || val === true);
          if (key === 'language' && (val === 'pl' || val === 'en' || val === 'cs')) setLanguage(val as any);
          if (key === 'roundMarkers') setRoundMarkers(val === 'true' || val === true);
          if (key === 'showSideNumber') setShowSideNumber(val !== 'false' && val !== false);
          if (key === 'showBrigadeNumber') setShowBrigadeNumber(val === 'true' || val === true);
          if (key === 'showDelay') setShowDelay(val !== 'false' && val !== false);
          if (key === 'colorMarkersByDelay') setColorMarkersByDelay(val === 'true' || val === true);
          if (key === 'dontMinimizeMarkers') setDontMinimizeMarkers(val === 'true' || val === true);
          if (key === 'useDeviceTimeZone') setUseDeviceTimeZone(val !== 'false' && val !== false);
          if (key === 'invertedPunctuality') setInvertedPunctuality(val === 'true' || val === true);
          if (key === 'showOnlySelectedVehicle') setShowOnlySelectedVehicle(val === 'true' || val === true);
          if (key === 'alwaysShowHoverInfo') setAlwaysShowHoverInfo(val === 'true' || val === true);
          if (key === 'hideOtherStopsOnSelect') setHideOtherStopsOnSelect(val === 'true' || val === true);
          if (key === 'selectedFont') setSelectedFont(strVal);
          if (key === 'disableRouteLoadingBuffer') setDisableRouteLoadingBuffer(val === 'true' || val === true);
          if (key === 'hideStopNamesInRoutePanel') setHideStopNamesInRoutePanel(val === 'true' || val === true);
          if (key === 'showStopNumbersInRoutePanel') setShowStopNumbersInRoutePanel(val === 'true' || val === true);
          if (key === 'useDelayColorForEverything') setUseDelayColorForEverything(val === 'true' || val === true);
          if (key === 'useDelayColorForPanel') setUseDelayColorForPanel(val === 'true' || val === true);
          if (key === 'useDelayColorForRoute') setUseDelayColorForRoute(val === 'true' || val === true);
          if (key === 'horizontalScheduleLayout') setHorizontalScheduleLayout(val === 'true' || val === true);
          if (key === 'showVehicleLabels') setShowVehicleLabels(val !== 'false' && val !== false);
          if (key === 'showBrigadeInStopPanel') setShowBrigadeInStopPanel(val === 'true' || val === true);
          if (key === 'showVehicleInStopPanel') setShowVehicleInStopPanel(val === 'true' || val === true);
          if (key === 'custom_tram_color') setCustomTramColor(strVal);
          if (key === 'custom_bus_color') setCustomBusColor(strVal);
          if (key === 'custom_night_color') setCustomNightColor(strVal);
          if (key === 'custom_seasonal_color') setCustomSeasonalColor(strVal);
          if (key === 'hideSchedulesLiveVehicles') setHideSchedulesLiveVehicles(val === 'true' || val === true);
          if (key === 'hideArrivalsAtTerminalStops') setHideArrivalsAtTerminalStops(val === 'true' || val === true);
          if (key === 'hideDepartedDelay') setHideDepartedDelay(val !== 'false' && val !== false);
          if (key === 'disableVehiclePopup') setDisableVehiclePopup(val === 'true' || val === true);
          if (key === 'showRouteStopLabels') setShowRouteStopLabels(val !== 'false' && val !== false);
          if (key === 'disableShowRouteInstance') setDisableShowRoute(val === 'true' || val === true);
          if (key === 'enableOfflineShowRoute') setEnableOfflineShowRoute(val === 'true' || val === true);
          if (key === 'enableStopTimetableTestPanel') setFbEnableStopTimetableTestPanel(val === 'true' || val === true);
          if (key === 'cookie_consent' || key === 'cookie_type' || key === 'albatrosova_cookie_consent') {
            if (strVal) setCookieBannerOpen(false);
          }
          if (key === 'albatrosova_last_viewed_changelog' || key === 'lastViewedChangelog') setLastViewedChangelogId(strVal);
        });
      } catch (err) {
        console.error("Error processing real-time user settings update:", err);
      } finally {
        isSyncingRef.current = false;
      }
    });

    return () => unsubscribe();
  }, [inviteCode, isLoginVerified]);

  // Redefine localStorage.setItem interceptor to auto-sync to browser cache & Firebase users_data
  useEffect(() => {
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = function(key: string, value: string) {
      originalSetItem.apply(this, arguments as any);
      setCookie(key, value);
      if (isSyncingRef.current) return;
      if (
        key.startsWith('albatrosova_') ||
        [
          'selectedCity', 'theme', 'mapStyle', 'refreshInterval',
          'showLinesBar', 'language', 'roundMarkers', 'showSideNumber',
          'showBrigadeNumber', 'showDelay', 'colorMarkersByDelay', 'dontMinimizeMarkers',
          'useDeviceTimeZone', 'invertedPunctuality', 'showOnlySelectedVehicle',
          'hideOtherStopsOnSelect', 'selectedFont',
          'disableRouteLoadingBuffer', 'hideStopNamesInRoutePanel', 'showStopNumbersInRoutePanel',
          'useDelayColorForEverything', 'useDelayColorForPanel', 'useDelayColorForRoute',
          'horizontalScheduleLayout', 'showVehicleLabels', 'showBrigadeInStopPanel',
          'showVehicleInStopPanel', 'disableShowRouteInstance', 'enableOfflineShowRoute',
          'custom_tram_color', 'custom_bus_color', 'custom_night_color', 'custom_seasonal_color',
          'hideSchedulesLiveVehicles', 'hideArrivalsAtTerminalStops', 'hideDepartedDelay',
          'disableVehiclePopup', 'alwaysShowHoverInfo', 'showRouteStopLabels',
          'enableStopTimetableTestPanel', 'cookie_consent', 'cookie_type', 'albatrosova_cookie_consent'
        ].includes(key)
      ) {
        const currentInviteCode = localStorage.getItem('albatrosova_invite_code');
        if (currentInviteCode) {
          const cleanCode = currentInviteCode.trim().toUpperCase();
          set(ref(rtdb, `users_data/${cleanCode}/${key}`), value).catch(err => {
            console.error("Failed to sync setting to Firebase:", err);
            if (err?.code === 'PERMISSION_DENIED' || err?.message?.includes('PERMISSION_DENIED')) {
              handleAutoLogout(
                language === 'pl'
                  ? 'Błąd uprawnień konta podczas zapisu. Automatycznie wylogowano.'
                  : 'Account permission error during save. Automatically logged out.'
              );
            }
          });
        }
      }
    };
    return () => {
      localStorage.setItem = originalSetItem;
    };
  }, [handleAutoLogout, language]);

  // Check login on startup
  const hasCheckedLoginRef = React.useRef(false);
  useEffect(() => {
    if (hasCheckedLoginRef.current) return;
    hasCheckedLoginRef.current = true;

    async function checkLogin() {
      const savedCodeRaw = localStorage.getItem('albatrosova_invite_code');
      if (!savedCodeRaw) {
        setIsLoginVerified(false);
        setIsLoggingIn(false);
        return;
      }

      const savedCodeUpper = savedCodeRaw.trim().toUpperCase();
      const savedCodeLower = savedCodeRaw.trim().toLowerCase();

      // INSTANT UNLOCK: Immediately set verified and hide loading screen for cached login code
      setIsLoginVerified(true);
      setIsLoggingIn(false);

      // Perform background online verification and settings sync asynchronously
      try {
        let inviteRef = ref(rtdb, `invitation_codes/${savedCodeUpper}`);
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000));
        let snap: any = await Promise.race([get(inviteRef), timeoutPromise]).catch(() => null);

        if ((!snap || !snap.exists()) && savedCodeLower !== savedCodeUpper) {
          const inviteRefLower = ref(rtdb, `invitation_codes/${savedCodeLower}`);
          snap = await Promise.race([get(inviteRefLower), timeoutPromise]).catch(() => snap);
        }

        if ((!snap || !snap.exists()) && savedCodeRaw !== savedCodeUpper && savedCodeRaw !== savedCodeLower) {
          const inviteRefRaw = ref(rtdb, `invitation_codes/${savedCodeRaw}`);
          snap = await Promise.race([get(inviteRefRaw), timeoutPromise]).catch(() => snap);
        }

        const val = snap && snap.exists ? snap.val() : null;
        const isActive = val === true || (typeof val === 'object' && val !== null && val.active !== false && val.disabled !== true);
        
        if (snap && snap.exists() && isActive) {
          syncSettingsFromFirebase(savedCodeUpper).catch(() => {});
          if (!sessionStorage.getItem(`logged_telemetry_${savedCodeUpper}`)) {
            sessionStorage.setItem(`logged_telemetry_${savedCodeUpper}`, 'true');
            recordInviteCodeUsage(savedCodeUpper);
          }
        } else if (snap && snap.exists() && !isActive) {
          // Code does exist but was explicitly deactivated
          console.warn("Startup check: Invitation code deactivated. Auto logging out.");
          handleAutoLogout(
            language === 'cs'
              ? 'Tento kód pozvánky byl neplatný nebo byl deaktivován. Byli jste automaticky odhlášeni.'
              : language === 'pl'
                ? 'Błąd konta: Kod zaproszenia jest nieprawidłowy, wyłączony lub usunięty. Automatycznie wylogowano.'
                : 'Account error: Invitation code is invalid, disabled, or deleted. Automatically logged out.'
          );
        }
      } catch (err: any) {
        if (err?.message === 'timeout') {
          console.warn("Background invitation code check timed out or offline, keeping cached login active:", err);
        } else {
          console.error("Account verification error on startup:", err);
        }
      }
    }
    checkLogin();
  }, [handleAutoLogout, language]);

  // Real-time listener for active invitation code status & account errors
  useEffect(() => {
    if (!inviteCode || !isLoginVerified) return;

    const userInviteRef = ref(rtdb, `invitation_codes/${inviteCode}`);
    const unsubscribe = onValue(
      userInviteRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          console.warn("Real-time check: invitation code no longer exists.");
          handleAutoLogout(
            language === 'cs'
              ? 'Kód pozvánky již neexistuje. Byli jste automaticky odhlášeni.'
              : language === 'pl'
                ? 'Kod zaproszenia już nie istnieje. Automatycznie wylogowano z konta.'
                : 'Invitation code no longer exists. Automatically logged out.'
          );
          return;
        }
        const val = snapshot.val();
        const isActive = val === true || (typeof val === 'object' && val !== null && val.active !== false && val.disabled !== true);
        if (!isActive) {
          console.warn("Real-time check: invitation code was disabled.");
          handleAutoLogout(
            language === 'cs'
              ? 'Kód pozvánky byl deaktivován administrátorem. Byli jste automaticky odhlášeni.'
              : language === 'pl'
                ? 'Kod zaproszenia został wyłączony przez administratora. Automatycznie wylogowano.'
                : 'Invitation code was disabled by administrator. Automatically logged out.'
          );
        }
      },
      (error) => {
        console.error("Real-time account listener error:", error);
        handleAutoLogout(
          language === 'cs'
            ? `Chyba účtu: ${error?.message || 'Brat uprawnień'}. Byli jste automaticky odhlášeni.`
            : language === 'pl'
              ? `Błąd konta: ${error?.message || 'Brak uprawnień do konta'}. Automatycznie wylogowano.`
              : `Account error: ${error?.message || 'Permission denied'}. Automatically logged out.`
        );
      }
    );

    return () => unsubscribe();
  }, [inviteCode, isLoginVerified, language, handleAutoLogout]);

// Helper to parse numeric timestamp from changelog ID or date string
const getChangelogTimestamp = (c: { id: string; version?: string; date?: string } | null | undefined): number => {
  if (!c || !c.id) return 0;
  
  if (/^\d+$/.test(c.id)) {
    const num = parseInt(c.id, 10);
    if (!isNaN(num) && num > 1000000000000) return num;
  }
  
  if (c.id.startsWith('ch_') && /^\d+$/.test(c.id.slice(3))) {
    const num = parseInt(c.id.slice(3), 10);
    if (!isNaN(num) && num > 1000000000000) return num;
  }
  
  const match = c.id.match(/^ch_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})$/);
  if (match) {
    const [_, y, m, d, hh, mm] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm)).getTime();
  }

  if (c.date) {
    const dotMatch = c.date.match(/(\d{2})\.(\d{2})\.(\d{4}),?\s*(\d{2}):(\d{2})/);
    if (dotMatch) {
      const [_, d, m, y, hh, mm] = dotMatch;
      return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm)).getTime();
    }
    const isoMatch = c.date.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
    if (isoMatch) {
      const [_, y, m, d, hh, mm] = isoMatch;
      return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm)).getTime();
    }
    const parsed = Date.parse(c.date);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }

  return 0;
};

  const hasCheckedChangelogRef = React.useRef(false);

  useEffect(() => {
    const changelogsRef = ref(rtdb, 'changelogs');
    const unsubscribe = onValue(changelogsRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          const list = (Object.values(val) as Changelog[]).filter(c => !c.isDraft);
          if (list.length > 0) {
            list.sort((a, b) => getChangelogTimestamp(b) - getChangelogTimestamp(a));
            setChangelogs(list);
          } else {
            setChangelogs(DEFAULT_CHANGELOGS);
          }
        } else {
          setChangelogs(DEFAULT_CHANGELOGS);
        }
      } else {
        setChangelogs(DEFAULT_CHANGELOGS);
      }
    });
    return () => unsubscribe();
  }, []);

  // Trigger modal on startup or when new changelog is detected only after verifying user read state
  useEffect(() => {
    if (disableChangelog || changelogs.length === 0) return;

    let isMounted = true;

    const checkChangelogStatus = async () => {
      const validChangelogs = [...changelogs].filter(c => !c.isDraft);
      if (validChangelogs.length === 0) return;

      validChangelogs.sort((a, b) => getChangelogTimestamp(b) - getChangelogTimestamp(a));
      const latest = validChangelogs[0];
      if (!latest) return;

      // 1. Check local cache & cookies & state
      let storedLast =
        localStorage.getItem('albatrosova_last_viewed_changelog') ||
        localStorage.getItem('lastViewedChangelog') ||
        getCookie('albatrosova_last_viewed_changelog') ||
        lastViewedChangelogId;

      // 2. If user is logged in, verify user's Firebase RTDB record before making a decision
      const cleanCode = (inviteCode || localStorage.getItem('albatrosova_invite_code') || '').trim().toUpperCase();
      if (cleanCode && isLoginVerified) {
        try {
          const userChangelogRef = ref(rtdb, `users_data/${cleanCode}/albatrosova_last_viewed_changelog`);
          const snap = await get(userChangelogRef);
          if (snap.exists() && snap.val()) {
            const fbVal = String(snap.val());
            storedLast = fbVal;
            localStorage.setItem('albatrosova_last_viewed_changelog', fbVal);
            localStorage.setItem('lastViewedChangelog', fbVal);
            setCookie('albatrosova_last_viewed_changelog', fbVal);
            if (isMounted) setLastViewedChangelogId(fbVal);
          } else {
            const altRef = ref(rtdb, `users_data/${cleanCode}/lastViewedChangelog`);
            const altSnap = await get(altRef);
            if (altSnap.exists() && altSnap.val()) {
              const fbVal = String(altSnap.val());
              storedLast = fbVal;
              localStorage.setItem('albatrosova_last_viewed_changelog', fbVal);
              localStorage.setItem('lastViewedChangelog', fbVal);
              setCookie('albatrosova_last_viewed_changelog', fbVal);
              if (isMounted) setLastViewedChangelogId(fbVal);
            }
          }
        } catch (e) {
          // Soft failover to local storedLast
        }
      }

      // 3. Evaluate read status cleanly
      let isRead = false;
      if (storedLast) {
        if (storedLast === latest.id || storedLast === latest.version) {
          isRead = true;
        } else {
          const storedTs = getChangelogTimestamp({ id: storedLast });
          const latestTs = getChangelogTimestamp(latest);
          if (storedTs > 0 && latestTs > 0 && storedTs >= latestTs) {
            isRead = true;
          }
        }
      }

      if (!isMounted) return;

      // ONLY OPEN if definitively NOT read
      if (!isRead) {
        setChangelogModalOpen(true);
      } else {
        setChangelogModalOpen(false);
      }
    };

    checkChangelogStatus();

    return () => {
      isMounted = false;
    };
  }, [changelogs, disableChangelog, isLoginVerified, inviteCode]);

  const handleMarkChangelogAsRead = (id: string) => {
    if (!id) return;
    localStorage.setItem('albatrosova_last_viewed_changelog', id);
    localStorage.setItem('lastViewedChangelog', id);
    try {
      setCookie('albatrosova_last_viewed_changelog', id, 365);
    } catch (e) {}
    setLastViewedChangelogId(id);
    setChangelogModalOpen(false);

    try {
      const cleanCode = (inviteCode || localStorage.getItem('albatrosova_invite_code') || '').trim().toUpperCase();
      if (cleanCode) {
        set(ref(rtdb, `users_data/${cleanCode}/albatrosova_last_viewed_changelog`), id);
        set(ref(rtdb, `users_data/${cleanCode}/lastViewedChangelog`), id);
      }
    } catch (e) {
      console.error('Failed to persist lastViewedChangelog to user RTDB:', e);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = loginInputCode.trim();
    if (!rawInput) return;
    setIsLoggingIn(true);
    setLoginError(null);

    const codeUpper = rawInput.toUpperCase();
    const codeLower = rawInput.toLowerCase();

    try {
      let inviteRef = ref(rtdb, `invitation_codes/${codeUpper}`);
      let snap: any = await get(inviteRef);
      let matchedCode = codeUpper;

      if ((!snap || !snap.exists()) && codeLower !== codeUpper) {
        const inviteRefLower = ref(rtdb, `invitation_codes/${codeLower}`);
        const snapLower = await get(inviteRefLower);
        if (snapLower.exists()) {
          snap = snapLower;
          matchedCode = codeLower;
        }
      }

      if ((!snap || !snap.exists()) && rawInput !== codeUpper && rawInput !== codeLower) {
        const inviteRefRaw = ref(rtdb, `invitation_codes/${rawInput}`);
        const snapRaw = await get(inviteRefRaw);
        if (snapRaw.exists()) {
          snap = snapRaw;
          matchedCode = rawInput;
        }
      }

      if (snap && snap.exists()) {
        const val = snap.val();
        const isActive = val === true || (typeof val === 'object' && val !== null && val.active !== false && val.disabled !== true);
        if (isActive) {
          localStorage.setItem('albatrosova_invite_code', matchedCode);
          setInviteCode(matchedCode);
          await syncSettingsFromFirebase(matchedCode).catch(() => {});
          setIsLoginVerified(true);
          sessionStorage.setItem(`logged_telemetry_${matchedCode}`, 'true');
          recordInviteCodeUsage(matchedCode);
        } else {
          setLoginError(
            language === 'cs'
              ? 'Tento kód pozvánky byl dočasně deaktivován operátorem!'
              : language === 'pl'
                ? 'Ten kod zaproszenia został tymczasowo wyłączony przez administratora!'
                : 'This invitation code is temporarily disabled by admin!'
          );
        }
      } else {
        setLoginError(language === 'pl' ? 'Nieprawidłowy kod zaproszenia!' : 'Invalid invitation code!');
      }
    } catch (err: any) {
      setLoginError(language === 'pl' ? `Błąd logowania: ${err.message}` : `Login error: ${err.message}`);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // User Preferences
  const [mapStyle, setMapStyle] = useState<'light' | 'dark' | 'osm' | 'dark_osm'>(() => {
    const cookieStyle = getCookie('mapStyle');
    if (cookieStyle === 'light' || cookieStyle === 'dark' || cookieStyle === 'osm' || cookieStyle === 'dark_osm') return cookieStyle;
    return (localStorage.getItem('mapStyle') as any) || 'dark';
  });
  const [refreshInterval, setRefreshInterval] = useState<number>(() => {
    const val = localStorage.getItem('refreshInterval');
    if (!val || val === '5' || val === '10') return 15;
    return Number(val) || 15;
  }); // seconds
  const [showLinesBar, setShowLinesBar] = useState<boolean>(() => localStorage.getItem('showLinesBar') === 'true');

  // NEW preference states
  const dt = (key: keyof typeof DYNAMIC_TRANSLATIONS.pl) => {
    return DYNAMIC_TRANSLATIONS[language]?.[key] || DYNAMIC_TRANSLATIONS.en[key];
  };
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [cookieBannerOpen, setCookieBannerOpen] = useState(() => {
    const consent = getCookie('cookie_consent') ||
                    getCookie('cookie_type') ||
                    localStorage.getItem('cookie_consent') ||
                    localStorage.getItem('cookie_type') ||
                    localStorage.getItem('albatrosova_cookie_consent');
    return !consent;
  });
  const [cityToast, setCityToast] = useState<string | null>(null);
  const [cityWarningConfirm, setCityWarningConfirm] = useState<{
    city: 'Praha' | 'Ostrawa' | 'Roma';
    cityName: string;
  } | null>(null);

  const handleCitySelectAttempt = (cityKey: 'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | 'Barcelona') => {
    setSelectedCity(cityKey);
    setCityModalOpen(false);
    setSidebarOpen(false);
  };

  const [theme, setTheme] = useState<'light' | 'dark' | 'midnight' | 'gray'>(() => {
    const cookieTheme = getCookie('theme');
    return (cookieTheme as any) || (localStorage.getItem('theme') as any) || 'dark';
  });
  const [roundMarkers, setRoundMarkers] = useState<boolean>(() => localStorage.getItem('roundMarkers') === 'true');
  const [showSideNumber, setShowSideNumber] = useState<boolean>(() => localStorage.getItem('showSideNumber') !== 'false'); // default true
  const [showBrigadeNumber, setShowBrigadeNumber] = useState<boolean>(() => localStorage.getItem('showBrigadeNumber') === 'true'); // default false
  const [showDelay, setShowDelay] = useState<boolean>(() => localStorage.getItem('showDelay') !== 'false'); // default true
  const [colorMarkersByDelay, setColorMarkersByDelay] = useState<boolean>(() => localStorage.getItem('colorMarkersByDelay') === 'true');
  const [dontMinimizeMarkers, setDontMinimizeMarkers] = useState<boolean>(() => localStorage.getItem('dontMinimizeMarkers') === 'true');
  const [useDeviceTimeZone, setUseDeviceTimeZone] = useState<boolean>(() => localStorage.getItem('useDeviceTimeZone') !== 'false'); // default true
  const [invertedPunctuality, setInvertedPunctuality] = useState<boolean>(() => localStorage.getItem('invertedPunctuality') === 'true');
  const [showOnlySelectedVehicle, setShowOnlySelectedVehicle] = useState<boolean>(() => localStorage.getItem('showOnlySelectedVehicle') === 'true');
  const [alwaysShowHoverInfo, setAlwaysShowHoverInfo] = useState<boolean>(() => localStorage.getItem('alwaysShowHoverInfo') === 'true');
  const [hideOtherStopsOnSelect, setHideOtherStopsOnSelect] = useState<boolean>(() => localStorage.getItem('hideOtherStopsOnSelect') === 'true');
  const [selectedFont, setSelectedFont] = useState<string>(() => localStorage.getItem('selectedFont') || 'JetBrains Mono');
  
  const [disableRouteLoadingBuffer, setDisableRouteLoadingBuffer] = useState<boolean>(() => localStorage.getItem('disableRouteLoadingBuffer') === 'true');
  const [hideStopNamesInRoutePanel, setHideStopNamesInRoutePanel] = useState<boolean>(() => localStorage.getItem('hideStopNamesInRoutePanel') === 'true');
  const [showRouteStopLabels, setShowRouteStopLabels] = useState<boolean>(() => localStorage.getItem('showRouteStopLabels') !== 'false');
  const [showStopNumbersInRoutePanel, setShowStopNumbersInRoutePanel] = useState<boolean>(() => localStorage.getItem('showStopNumbersInRoutePanel') === 'true');
  const [useDelayColorForEverything, setUseDelayColorForEverything] = useState<boolean>(() => localStorage.getItem('useDelayColorForEverything') === 'true');
  const [useDelayColorForPanel, setUseDelayColorForPanel] = useState<boolean>(() => localStorage.getItem('useDelayColorForPanel') === 'true');
  const [useDelayColorForRoute, setUseDelayColorForRoute] = useState<boolean>(() => localStorage.getItem('useDelayColorForRoute') === 'true');
  const [horizontalScheduleLayout, setHorizontalScheduleLayout] = useState<boolean>(() => localStorage.getItem('horizontalScheduleLayout') === 'true');
  
  const [showVehicleLabels, setShowVehicleLabels] = useState<boolean>(() => localStorage.getItem('showVehicleLabels') !== 'false'); // default true
  const [showBrigadeInStopPanel, setShowBrigadeInStopPanel] = useState<boolean>(() => localStorage.getItem('showBrigadeInStopPanel') === 'true'); // default false
  const [showVehicleInStopPanel, setShowVehicleInStopPanel] = useState<boolean>(() => localStorage.getItem('showVehicleInStopPanel') === 'true'); // default false
  const [disableShowRoute, setDisableShowRoute] = useState<boolean>(() => localStorage.getItem('disableShowRouteInstance') === 'true');
  const [enableOfflineShowRoute, setEnableOfflineShowRoute] = useState<boolean>(() => localStorage.getItem('enableOfflineShowRoute') === 'true');
  
  // Twenty One Pilots Theme states (Easter Egg via 5 clicks on Poland flag next to Albatrosova in sidebar)
  const [topThemeEnabled, setTopThemeEnabled] = useState<boolean>(() => localStorage.getItem('topThemeEnabled') === 'true');
  const [topBgImage, setTopBgImage] = useState<string>(() => localStorage.getItem('topBgImage') || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1920&q=80');
  const [flagClicks, setFlagClicks] = useState(0);
  const [showSpecialSettingsModal, setShowSpecialSettingsModal] = useState(false);
  const [specialSettingsToast, setSpecialSettingsToast] = useState<string | null>(null);

  const updateSpecialSettingsInFirebase = (enabled: boolean, bgImage: string) => {
    setTopThemeEnabled(enabled);
    setTopBgImage(bgImage);
    localStorage.setItem('topThemeEnabled', String(enabled));
    localStorage.setItem('topBgImage', bgImage);
    try {
      set(ref(rtdb, 'settings/special_settings'), {
        topThemeEnabled: enabled,
        topBgImage: bgImage,
        updatedAt: Date.now()
      });
    } catch (err) {
      console.error("Firebase save special_settings error:", err);
    }
  };

  useEffect(() => {
    try {
      const topSettingsRef = ref(rtdb, 'settings/special_settings');
      const unsubscribe = onValue(topSettingsRef, (snapshot) => {
        const data = snapshot.val();
        if (data && typeof data === 'object') {
          if (typeof data.topThemeEnabled === 'boolean') {
            setTopThemeEnabled(data.topThemeEnabled);
            localStorage.setItem('topThemeEnabled', String(data.topThemeEnabled));
          }
          if (typeof data.topBgImage === 'string' && data.topBgImage.trim().length > 0) {
            setTopBgImage(data.topBgImage);
            localStorage.setItem('topBgImage', data.topBgImage);
          }
        }
      }, (error) => {
        console.error("Firebase special_settings error:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firebase special_settings subscription error:", err);
    }
  }, []);

  // Sync to localStorage and cookies
  useEffect(() => { localStorage.setItem('topThemeEnabled', String(topThemeEnabled)); }, [topThemeEnabled]);
  useEffect(() => { localStorage.setItem('topBgImage', topBgImage); }, [topBgImage]);
  useEffect(() => { localStorage.setItem('disableShowRouteInstance', String(disableShowRoute)); }, [disableShowRoute]);
  useEffect(() => { localStorage.setItem('enableOfflineShowRoute', String(enableOfflineShowRoute)); }, [enableOfflineShowRoute]);
  useEffect(() => { 
    localStorage.setItem('theme', theme); 
    setCookie('theme', theme);
  }, [theme]);

  useEffect(() => { 
    localStorage.setItem('mapStyle', mapStyle); 
    setCookie('mapStyle', mapStyle);
  }, [mapStyle]);
  useEffect(() => { localStorage.setItem('refreshInterval', String(refreshInterval)); }, [refreshInterval]);
  useEffect(() => { localStorage.setItem('showLinesBar', String(showLinesBar)); }, [showLinesBar]);
  useEffect(() => { 
    localStorage.setItem('language', language); 
    setCookie('language', language);
  }, [language]);
  useEffect(() => { localStorage.setItem('roundMarkers', String(roundMarkers)); }, [roundMarkers]);
  useEffect(() => { localStorage.setItem('showSideNumber', String(showSideNumber)); }, [showSideNumber]);
  useEffect(() => { localStorage.setItem('showBrigadeNumber', String(showBrigadeNumber)); }, [showBrigadeNumber]);
  useEffect(() => { localStorage.setItem('showDelay', String(showDelay)); }, [showDelay]);
  useEffect(() => { localStorage.setItem('colorMarkersByDelay', String(colorMarkersByDelay)); }, [colorMarkersByDelay]);
  useEffect(() => { localStorage.setItem('dontMinimizeMarkers', String(dontMinimizeMarkers)); }, [dontMinimizeMarkers]);
  useEffect(() => { localStorage.setItem('useDeviceTimeZone', String(useDeviceTimeZone)); }, [useDeviceTimeZone]);
  useEffect(() => { localStorage.setItem('invertedPunctuality', String(invertedPunctuality)); }, [invertedPunctuality]);
  useEffect(() => { localStorage.setItem('showOnlySelectedVehicle', String(showOnlySelectedVehicle)); }, [showOnlySelectedVehicle]);
  useEffect(() => { localStorage.setItem('alwaysShowHoverInfo', String(alwaysShowHoverInfo)); }, [alwaysShowHoverInfo]);
  useEffect(() => { localStorage.setItem('enableStopTimetableTestPanel', String(fbEnableStopTimetableTestPanel)); }, [fbEnableStopTimetableTestPanel]);
  useEffect(() => { localStorage.setItem('hideOtherStopsOnSelect', String(hideOtherStopsOnSelect)); }, [hideOtherStopsOnSelect]);
  useEffect(() => { localStorage.setItem('selectedFont', selectedFont); }, [selectedFont]);
  useEffect(() => { localStorage.setItem('disableRouteLoadingBuffer', String(disableRouteLoadingBuffer)); }, [disableRouteLoadingBuffer]);
  useEffect(() => { localStorage.setItem('hideStopNamesInRoutePanel', String(hideStopNamesInRoutePanel)); }, [hideStopNamesInRoutePanel]);
  useEffect(() => { localStorage.setItem('showRouteStopLabels', String(showRouteStopLabels)); }, [showRouteStopLabels]);
  useEffect(() => { localStorage.setItem('showStopNumbersInRoutePanel', String(showStopNumbersInRoutePanel)); }, [showStopNumbersInRoutePanel]);
  useEffect(() => { localStorage.setItem('useDelayColorForEverything', String(useDelayColorForEverything)); }, [useDelayColorForEverything]);
  useEffect(() => { localStorage.setItem('useDelayColorForPanel', String(useDelayColorForPanel)); }, [useDelayColorForPanel]);
  useEffect(() => { localStorage.setItem('useDelayColorForRoute', String(useDelayColorForRoute)); }, [useDelayColorForRoute]);
  useEffect(() => { localStorage.setItem('horizontalScheduleLayout', String(horizontalScheduleLayout)); }, [horizontalScheduleLayout]);
  useEffect(() => { localStorage.setItem('showBrigadeInStopPanel', String(showBrigadeInStopPanel)); }, [showBrigadeInStopPanel]);
  useEffect(() => { localStorage.setItem('showVehicleInStopPanel', String(showVehicleInStopPanel)); }, [showVehicleInStopPanel]);
  useEffect(() => { localStorage.setItem('showVehicleLabels', String(showVehicleLabels)); }, [showVehicleLabels]);
  useEffect(() => { localStorage.setItem('hideSchedulesLiveVehicles', String(hideSchedulesLiveVehicles)); }, [hideSchedulesLiveVehicles]);
  useEffect(() => { localStorage.setItem('hideArrivalsAtTerminalStops', String(hideArrivalsAtTerminalStops)); }, [hideArrivalsAtTerminalStops]);
  useEffect(() => { localStorage.setItem('hideDepartedDelay', String(hideDepartedDelay)); }, [hideDepartedDelay]);
  useEffect(() => { localStorage.setItem('disableVehiclePopup', String(disableVehiclePopup)); }, [disableVehiclePopup]);
  useEffect(() => { localStorage.setItem('custom_tram_color', customTramColor); }, [customTramColor]);
  useEffect(() => { localStorage.setItem('custom_bus_color', customBusColor); }, [customBusColor]);
  useEffect(() => { localStorage.setItem('custom_night_color', customNightColor); }, [customNightColor]);
  useEffect(() => { localStorage.setItem('custom_seasonal_color', customSeasonalColor); }, [customSeasonalColor]);

  useEffect(() => {
    localStorage.setItem('selectedCity', selectedCity);
    setSelectedLineId(null);
    setSelectedStop(null);
    setSelectedVehicleId(null);
    
    if (selectedCity === 'Praha') {
      if (activeTab === 'cowyjechalo') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/golemio/stops')
        .then(res => res.json())
        .then(data => {
          if (data && data.stops) {
            const map: Record<string, TransitStop> = {};
            const stopList = Array.isArray(data.stops) ? data.stops : Object.values(data.stops);
            stopList.forEach((s: any) => {
              if (s && s.id) map[String(s.id)] = s;
            });
            setStops(map);
            setPragueStopsMap(map);
          }
        })
        .catch(err => console.warn('Failed to load Prague stops:', err));

      fetch('/api/golemio/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes)) {
            const prgLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              prgLines[r.lineId] = {
                id: r.lineId,
                name: r.name,
                type: r.type === 'metro' ? 'tram' : (r.type === 'trolleybus' ? 'bus' : r.type),
                vehicleType: r.type,
                color: r.color,
                origin: r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Praha',
                destination: r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Praha',
                stops: [],
                path: []
              };
            });
            updateGlobalLines(prgLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => console.warn('Failed to load Prague routes:', err));
    } else if (selectedCity === 'Roma') {
      if (activeTab === 'cowyjechalo') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/rome/stops')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.stops)) {
            const map: Record<string, TransitStop> = {};
            data.stops.forEach((s: any) => {
              if (s && s.id) map[String(s.id)] = s;
            });
            setStops(map);
          }
        })
        .catch(err => console.warn('Failed to load Rome stops:', err));

      fetch('/api/rome/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes)) {
            const rmLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              rmLines[r.lineId || r.id || r.name] = {
                id: r.lineId || r.id || r.name,
                name: r.name,
                type: r.type === 'metro' ? 'tram' : (r.type === 'trolleybus' ? 'bus' : r.type),
                vehicleType: r.type,
                color: r.color,
                origin: r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Roma',
                destination: r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Roma',
                stops: [],
                path: []
              };
            });
            updateGlobalLines(rmLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => console.warn('Failed to load Rome routes:', err));
    } else if (selectedCity === 'Milano') {
      if (activeTab === 'cowyjechalo') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/milano/stops')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.stops)) {
            const map: Record<string, TransitStop> = {};
            data.stops.forEach((s: any) => {
              if (s && s.id) map[String(s.id)] = s;
            });
            setStops(map);
            setMilanoStopsMap(map);
          }
        })
        .catch(err => console.warn('Failed to load Milano stops:', err));

      fetch('/api/milano/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes)) {
            const miLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              miLines[r.lineId || r.id || r.name] = {
                id: r.lineId || r.id || r.name,
                name: r.name,
                type: r.type === 'metro' ? 'tram' : (r.type === 'trolleybus' ? 'bus' : r.type),
                vehicleType: r.type,
                color: r.color,
                origin: r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Milano',
                destination: r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Milano',
                stops: [],
                path: []
              };
            });
            updateGlobalLines(miLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => console.warn('Failed to load Milano routes:', err));
    } else if (selectedCity === 'Ostrawa') {
      if (activeTab === 'cowyjechalo') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/ostrava/stops')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.stops)) {
            const map: Record<string, TransitStop> = {};
            data.stops.forEach((s: any) => {
              if (s && s.id) map[String(s.id)] = s;
            });
            setStops(map);
            setOstravaStopsMap(map);
          }
        })
        .catch(err => console.warn('Failed to load Ostrava stops:', err));

      fetch('/api/ostrava/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes)) {
            const ostLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              ostLines[r.id || r.name] = {
                id: r.id || r.name,
                name: r.name,
                type: r.type,
                vehicleType: r.type,
                color: r.color,
                origin: r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Ostrawa',
                destination: r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Ostrawa',
                stops: [],
                path: []
              };
            });
            updateGlobalLines(ostLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => console.warn('Failed to load Ostrava routes:', err));
    } else if (selectedCity === 'Wiedeń') {
      if (activeTab === 'cowyjechalo') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/vienna/stops')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.stops) && data.stops.length > 0) {
            const map: Record<string, TransitStop> = {};
            data.stops.forEach((s: any) => {
              if (s && s.id) map[String(s.id)] = s;
            });
            setStops(map);
            setViennaStopsMap(data.stops);
          } else {
            setStops(VIENNA_STOPS);
            setViennaStopsMap(VIENNA_STOPS);
          }
        })
        .catch(err => {
          console.warn('Failed to load Vienna stops:', err);
          setStops(VIENNA_STOPS);
          setViennaStopsMap(VIENNA_STOPS);
        });

      fetch('/api/vienna/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes) && data.routes.length > 0) {
            const wienLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              wienLines[r.id || r.name] = {
                id: r.id || r.name,
                name: r.name,
                type: r.type,
                vehicleType: r.type,
                color: r.color,
                origin: r.firstStop || (r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Wiedeń'),
                destination: r.lastStop || (r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Wiedeń'),
                stops: r.stops || [],
                path: r.path || []
              };
            });
            updateGlobalLines(wienLines, false);
            setLinesLoaded(prev => prev + 1);
          } else {
            const wienLines: Record<string, any> = {};
            VIENNA_LINES.forEach((r: any) => {
              wienLines[r.id || r.name] = {
                id: r.id || r.name,
                name: r.name,
                type: r.type,
                vehicleType: r.type,
                color: r.color,
                origin: r.firstStop || 'Wiedeń',
                destination: r.lastStop || 'Wiedeń',
                stops: r.stops || [],
                path: r.path || []
              };
            });
            updateGlobalLines(wienLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => {
          console.warn('Failed to load Vienna routes:', err);
          const wienLines: Record<string, any> = {};
          VIENNA_LINES.forEach((r: any) => {
            wienLines[r.id || r.name] = {
              id: r.id || r.name,
              name: r.name,
              type: r.type,
              vehicleType: r.type,
              color: r.color,
              origin: r.firstStop || 'Wiedeń',
              destination: r.lastStop || 'Wiedeń',
              stops: r.stops || [],
              path: r.path || []
            };
          });
          updateGlobalLines(wienLines, false);
          setLinesLoaded(prev => prev + 1);
        });
    } else if (selectedCity === 'Barcelona') {
      // Stage 1 has no timetable/departure boards yet: map + delays only.
      if (activeTab === 'cowyjechalo' || activeTab === 'schedules' || activeTab === 'new_schedules') {
        setActiveTab('map');
      }
      setShowLiveNotificationsModal(false);
      fetch('/api/barcelona/stops')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.stops)) {
            const map: Record<string, TransitStop> = {};
            data.stops.forEach((st: any) => { if (st && st.id) map[String(st.id)] = st; });
            setStops(map);
          }
        })
        .catch(err => console.warn('Failed to load Barcelona stops:', err));
      fetch('/api/barcelona/routes')
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.routes)) {
            const bcnLines: Record<string, any> = {};
            data.routes.forEach((r: any) => {
              bcnLines[r.lineId || r.id || r.name] = {
                id: r.lineId || r.id || r.name,
                name: r.name,
                type: r.type === 'metro' || r.type === 'train' ? r.type : 'bus',
                vehicleType: r.type,
                color: r.color,
                origin: r.title ? r.title.split(/ - | -|-|➔/)[0]?.trim() : 'Barcelona',
                destination: r.title ? (r.title.split(/ - | -|-|➔/)[1]?.trim() || r.title) : 'Barcelona',
                stops: [],
                path: []
              };
            });
            updateGlobalLines(bcnLines, false);
            setLinesLoaded(prev => prev + 1);
          }
        })
        .catch(err => console.warn('Failed to load Barcelona routes:', err));
    } else {
      setStops({});
    }
  }, [selectedCity]);

  // Admin and Easter Egg states
  const [logoClicks, setLogoClicks] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [isAdminSecretMode, setIsAdminSecretMode] = useState(false);

  // Purge any stale admin password/unlock persistence on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('albatrosova_admin_unlocked');
      localStorage.removeItem('albatrosova_admin_password');
    }
  }, []);

  // Developer / Maintenance Mode states
  const [devMode, setDevMode] = useState(false);
  const [devModeEstimatedReturn, setDevModeEstimatedReturn] = useState('');

  // Hasło admina weryfikuje wyłącznie serwer: POST /api/admin/verify {password} -> {ok}
  const verifyAdminPassword = async (password: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      return Boolean(data && data.ok);
    } catch {
      return false;
    }
  };

  const handleAdminLoginFromMaintenance = async (password: string): Promise<boolean> => {
    const ok = await verifyAdminPassword(password);
    if (ok) {
      setIsAdminUnlocked(true);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('albatrosova_admin_unlocked');
      }
      setShowAdminPanel(true);
      setSidebarOpen(false);
      return true;
    }
    return false;
  };

  const handleFlagClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFlagClicks(prev => {
      const next = prev + 1;
      if (next >= 5) {
        setShowSpecialSettingsModal(true);
        setSidebarOpen(false);
        setSpecialSettingsToast('Odblokowano Ustawienia Specjalne! (Motyw Twenty One Pilots)');
        setTimeout(() => setSpecialSettingsToast(null), 4000);
        return 0;
      }
      return next;
    });
  };

  const handleLogoClick = () => {
    setLogoClicks(prev => {
      const next = prev + 1;
      if (next >= 5) {
        setIsAdminSecretMode(false);
        setSidebarOpen(false);
        setShowPasswordModal(true);
        setPasswordInput('');
        setPasswordError(false);
        return 0;
      }
      return next;
    });
  };

  const handleVerifyPassword = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const ok = await verifyAdminPassword(passwordInput);
    if (ok) {
      setIsAdminUnlocked(true);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('albatrosova_admin_unlocked');
      }
      setShowPasswordModal(false);
      setShowAdminPanel(true);
      setSidebarOpen(false);
      setPasswordError(false);
      setPasswordInput('');
    } else {
      setPasswordError(true);
    }
  };

  const onlineCount = allVehicles.length;

  // Translation helper
  const t = (key: string) => {
    return (TRANSLATIONS as any)[language]?.[key] || (TRANSLATIONS as any)['pl']?.[key] || key;
  };

  // Disabled preloading of seasonal shapes - routes now fetch real-time live shapes on demand

  // Read shared stop, vehicle, or line on initialization, URL change or state updates
  useEffect(() => {
    const parseUrlAndApply = () => {
      let searchStr = window.location.search;
      let hashStr = window.location.hash;
      if (hashStr.startsWith('#')) hashStr = hashStr.substring(1);

      const searchParams = new URLSearchParams(searchStr);
      const hashParams = new URLSearchParams(hashStr.includes('?') ? hashStr.substring(hashStr.indexOf('?')) : hashStr);

      const vehicleParam = searchParams.get('vehicle') || searchParams.get('v') || hashParams.get('vehicle') || hashParams.get('v');
      const stopParam = searchParams.get('stop') || searchParams.get('s') || hashParams.get('stop') || hashParams.get('s');
      const lineParam = searchParams.get('line') || searchParams.get('l') || hashParams.get('line') || hashParams.get('l');

      if (stopParam && Object.keys(stops).length > 0) {
        const cleanStopParam = decodeURIComponent(stopParam).trim();
        const foundStop = 
          stops[cleanStopParam] || 
          Object.values(stops).find((s: any) => 
            String(s.id).toLowerCase() === cleanStopParam.toLowerCase() ||
            String(s.code).toLowerCase() === cleanStopParam.toLowerCase() ||
            String(s.name).toLowerCase() === cleanStopParam.toLowerCase() ||
            s.id === `stop-${cleanStopParam}`
          ) ||
          (customStops ? Object.values(customStops).find((s: any) => s.id === cleanStopParam || s.name?.toLowerCase() === cleanStopParam.toLowerCase()) : null);

        if (foundStop && (!selectedStop || String(selectedStop.id) !== String(foundStop.id))) {
          setSelectedStop(foundStop as any);
          setActiveTab('map');
        }
      }

      if (lineParam) {
        const cleanLineParam = decodeURIComponent(lineParam).trim();
        if (selectedLineId !== cleanLineParam) {
          setSelectedLineId(cleanLineParam);
          setActiveTab('map');
        }
      }

      if (vehicleParam) {
        const cleanVehicleParam = decodeURIComponent(vehicleParam).trim();
        if (selectedVehicleId !== cleanVehicleParam) {
          setSelectedVehicleId(cleanVehicleParam);
          setActiveTab('map');
        }
      }
    };

    parseUrlAndApply();

    const handleUrlChange = () => {
      parseUrlAndApply();
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, [stops, customStops]);

  // Initialize sidebar as closed on startup
  useEffect(() => {
    setSidebarOpen(false);
  }, []);

  // Auto-dismiss GPS warning banner after 5 seconds when triggered
  useEffect(() => {
    const noTrams = hasFetchedGpsOnce && !noGpsCity && allVehicles.filter(v => (v.type === 'tram' || parseInt(v.sideNumber || '0') < 2000) && !v.isOffline).length === 0;
    const noBuses = hasFetchedGpsOnce && !noGpsCity && allVehicles.filter(v => (v.type !== 'tram' && parseInt(v.sideNumber || '0') >= 2000) && !v.isOffline).length === 0;
    const isWarningActive = hasFetchedGpsOnce && !gpsNoticeDismissed && !noGpsCity && (noTrams || noBuses);

    if (isWarningActive) {
      const timer = setTimeout(() => {
        setGpsNoticeDismissed(true);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [hasFetchedGpsOnce, gpsNoticeDismissed, noGpsCity, allVehicles]);

  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';

  const sidebarBgClass = isLight 
    ? 'bg-white border-r border-slate-200 text-slate-800' 
    : isMidnight 
      ? 'bg-[#050505] border-r border-zinc-900 text-zinc-100' 
      : isGray 
        ? 'bg-[#3b4249] border-r border-slate-650 text-white' 
        : 'bg-[#5d6eb3] text-white';

  const sidebarCloseBtnClass = isLight 
    ? 'text-slate-500 hover:text-black hover:bg-slate-100' 
    : isMidnight 
      ? 'text-zinc-400 hover:text-white hover:bg-zinc-900' 
      : isGray 
        ? 'text-slate-300 hover:text-white hover:bg-white/5' 
        : 'text-indigo-200 hover:text-white hover:bg-white/10';

  const logoColorClass = isLight 
    ? 'bg-indigo-50 text-[#5d6eb3]' 
    : 'bg-white text-[#5d6eb3]';

  const appTitleClass = isLight 
    ? 'text-slate-900' 
    : 'text-white';

  const appSubTitleClass = isLight 
    ? 'text-indigo-600 hover:text-indigo-700' 
    : 'text-indigo-100 hover:text-white';

  const getMenuItemClass = (tab: string) => {
    const isActive = activeTab === tab;
    if (isLight) {
      return `w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-slate-200/60 text-slate-950 font-bold'
          : 'text-slate-500 hover:text-slate-950 hover:bg-slate-100/40'
      }`;
    } else if (isMidnight) {
      return `w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-zinc-900 text-white font-bold'
          : 'text-zinc-400 hover:text-white hover:bg-zinc-950/20'
      }`;
    } else if (isGray) {
      return `w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-[#485058] text-white font-bold'
          : 'text-slate-300 hover:text-white hover:bg-white/5'
      }`;
    } else {
      return `w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-white/10 text-white font-bold'
          : 'text-indigo-200/90 hover:text-white hover:bg-white/5'
      }`;
    }
  };

  const getSubMenuItemClass = (tab: string) => {
    const isActive = activeTab === tab;
    if (isLight) {
      return `w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-sans font-medium transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-slate-200/60 text-slate-950 font-bold'
          : 'text-slate-500 hover:text-slate-950 hover:bg-slate-100/40'
      }`;
    } else if (isMidnight) {
      return `w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-sans font-medium transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-zinc-900 text-white font-bold'
          : 'text-zinc-500 hover:text-white hover:bg-zinc-950/20'
      }`;
    } else if (isGray) {
      return `w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-sans font-medium transition-all duration-200 cursor-pointer text-left ${
        isActive
          ? 'bg-[#485058] text-white font-bold'
          : 'text-slate-400 hover:text-white hover:bg-white/5'
      }`;
    } else {
      return `w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-sans font-medium transition-all duration-200 cursor-pointer text-left opacity-75 hover:opacity-100 ${
        isActive
          ? 'bg-white/10 text-white font-bold'
          : 'text-indigo-200/80 hover:text-white hover:bg-white/5'
      }`;
    }
  };

  const footerTextClass = isLight 
    ? 'text-slate-500' 
    : isMidnight 
      ? 'text-zinc-500' 
      : isGray 
        ? 'text-[#abb5be]' 
        : 'text-indigo-200/50';

  const footerSocialsClass = isLight 
    ? 'text-slate-500 hover:text-black hover:bg-slate-100' 
    : isMidnight 
      ? 'text-zinc-400 hover:text-white hover:bg-zinc-900' 
      : isGray 
        ? 'text-slate-300 hover:text-white hover:bg-[#434b53]' 
        : 'text-indigo-200 hover:text-white hover:bg-white/10';

  const activeVehiclesLabelColor = isLight 
    ? 'text-slate-700' 
    : isMidnight 
      ? 'text-zinc-400' 
      : isGray 
        ? 'text-slate-300' 
        : 'text-indigo-100';

  if (devMode && !isAdminUnlocked) {
    return (
      <MaintenanceScreen
        language={language}
        estimatedReturnTime={devModeEstimatedReturn}
        onAdminLogin={handleAdminLoginFromMaintenance}
      />
    );
  }

  if (isLoggingIn && !isLoginVerified) {
    return (
      <div 
        className={`fixed inset-0 z-[10000] flex flex-col items-center justify-center font-sans transition-colors duration-200 ${
          theme === 'light' 
            ? 'bg-slate-100' 
            : theme === 'midnight' 
              ? 'bg-black' 
              : theme === 'gray'
                ? 'bg-[#505962]'
                : 'bg-slate-950'
        }`}
      >
        <div className="flex flex-col items-center space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin" />
          <p className="text-xs font-bold text-slate-400">
            {language === 'cs' ? 'Ověřování relace...' : language === 'pl' ? 'Weryfikacja sesji...' : 'Verifying session...'}
          </p>
        </div>
      </div>
    );
  }

  if (!isLoginVerified) {
    return (
      <div 
        className={`fixed inset-0 z-[10000] flex flex-col items-center justify-center p-4 font-sans select-none transition-colors duration-200 overflow-hidden ${
          theme === 'light' 
            ? 'bg-slate-100 text-slate-900 theme-light' 
            : theme === 'midnight' 
              ? 'bg-black text-slate-100 theme-midnight' 
              : theme === 'gray'
                ? 'bg-[#505962]'
                : 'bg-slate-950 text-slate-100 theme-dark'
        }`}
        style={{ '--custom-app-font': selectedFont } as React.CSSProperties}
      >
        {/* Animated Flowing Light Pipes Background */}
        <GlowingPipesBackground />

        <div className="absolute inset-0 bg-gradient-to-tr from-indigo-950/20 via-transparent to-rose-950/20 pointer-events-none opacity-40 z-0" />

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className={`relative z-10 max-w-sm w-full p-8 rounded-3xl border shadow-2xl overflow-hidden flex flex-col items-center text-center gap-6 backdrop-blur-xl ${
            theme === 'light'
              ? 'bg-white/80 border-white/60 shadow-slate-200/50 text-slate-800'
              : theme === 'midnight'
                ? 'bg-neutral-950/80 border-neutral-800/80 shadow-black/80 text-slate-200'
                : theme === 'gray'
                  ? 'bg-slate-800/80 border-slate-700/80 shadow-slate-950/60 text-slate-100'
                  : 'bg-slate-900/80 border-slate-800/80 shadow-slate-950/80 text-slate-200'
          }`}
        >
          {/* Decorative glowing background */}
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Custom Brand Logo */}
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30 text-white shrink-0 relative overflow-hidden">
            <i className="fa-solid fa-bus-simple text-3xl"></i>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-black tracking-tight bg-gradient-to-r from-indigo-500 to-rose-500 bg-clip-text text-transparent">
              Albatrosova
            </h1>
            <p className={`text-xs font-semibold ${theme === 'light' ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'cs'
                ? 'Systém monitorování městské hromadné dopravy'
                : language === 'pl'
                  ? 'System Monitorowania Komunikacji Miejskiej'
                  : 'Public Transport Monitoring System'}
            </p>
          </div>

          <p className={`text-xs leading-relaxed max-w-sm ${theme === 'light' ? 'text-slate-600' : 'text-slate-400'}`}>
            {language === 'cs'
              ? 'Vítejte! Zadejte svůj osobní kód pozvánky, abyste odemkli přístup k interaktivní živé mapě, oběhům a synchronizaci nastavení v cloudu.'
              : language === 'pl' 
                ? 'Witaj! Wprowadź swój osobisty kod zaproszenia, aby odblokować dostęp do interaktywnej mapy na żywo, rozkładów brygadowych oraz synchronizacji ustawień w chmurze.' 
                : 'Welcome! Enter your personal invitation code to unlock access to the interactive live map, brigade schedules, and cloud-synced preferences.'}
          </p>

          <form onSubmit={handleLoginSubmit} className="w-full flex flex-col gap-4">
            <div className="flex flex-col gap-1.5 text-left">
              <label className={`text-[10px] font-extrabold uppercase tracking-widest ${theme === 'light' ? 'text-slate-400' : 'text-slate-500'}`}>
                {language === 'cs' ? 'Kód pozvánky (Vyžadováno)' : language === 'pl' ? 'Kod zaproszenia (Wymagany)' : 'Invitation Code (Required)'}
              </label>
              <input
                type="text"
                value={loginInputCode}
                onChange={(e) => {
                  setLoginInputCode(e.target.value);
                  if (loginError) setLoginError(null);
                }}
                disabled={isLoggingIn}
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className={`w-full px-4 py-3 text-sm font-extrabold font-mono tracking-wider rounded-xl border text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all ${
                  theme === 'light'
                    ? 'bg-slate-100 border-slate-200 text-slate-800 placeholder-slate-400'
                    : theme === 'midnight'
                      ? 'bg-neutral-900 border-neutral-800 text-white placeholder-neutral-600'
                      : theme === 'gray'
                        ? 'bg-slate-700/60 border-slate-600 text-white placeholder-slate-400'
                        : 'bg-slate-950 border-slate-850 text-white placeholder-slate-600'
                }`}
                placeholder={language === 'cs' ? 'KÓD_POZVÁNKY' : language === 'pl' ? 'KOD_ZAPROSZENIA' : 'INVITATION_CODE'}
              />
            </div>

            {loginError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-xl font-semibold leading-tight text-center">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-lg shadow-indigo-600/20 hover:shadow-indigo-600/30 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              {isLoggingIn ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>{language === 'cs' ? 'Vstoupit do aplikace' : language === 'pl' ? 'Wejdź do aplikacji' : 'Enter Application'}</span>
                  <ChevronRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Language & Theme selector in login overlay */}
          <div className="flex flex-col gap-3 border-t pt-4 border-slate-850/10 dark:border-slate-800/50 w-full justify-center text-xs shrink-0">
            <div className="flex items-center gap-3 justify-center">
              <button
                type="button"
                onClick={() => { setLanguage('pl'); setCookie('language', 'pl'); }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${language === 'pl' ? 'bg-indigo-500/15 text-indigo-400 font-extrabold' : 'opacity-60 hover:opacity-100'}`}
              >
                <PolandFlag className="w-4 h-3.5 rounded-sm" />
                <span>PL</span>
              </button>
              <button
                type="button"
                onClick={() => { setLanguage('en'); setCookie('language', 'en'); }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${language === 'en' ? 'bg-indigo-500/15 text-indigo-400 font-extrabold' : 'opacity-60 hover:opacity-100'}`}
              >
                <UKFlag className="w-4 h-3.5 rounded-sm" />
                <span>EN</span>
              </button>
              <button
                type="button"
                onClick={() => { setLanguage('cs'); setCookie('language', 'cs'); }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${language === 'cs' ? 'bg-indigo-500/15 text-indigo-400 font-extrabold' : 'opacity-60 hover:opacity-100'}`}
              >
                <CzechFlag className="w-4 h-3.5 rounded-sm" />
                <span>CS</span>
              </button>
            </div>


          </div>
        </motion.div>
      </div>
    );
  }

  // Computed values for GPS warning banner popup (only shown when total GPS active vehicles = 0)
  const totalActiveVehicles = (selectedCity === 'Roma' ? romeVehicles : (selectedCity === 'Praha' ? pragueVehicles : allVehicles)).filter(v => !v.isOffline).length;
  const noGpsSignal = hasFetchedGpsOnce && !noGpsCity && totalActiveVehicles === 0;

  const showGpsWarning = hasFetchedGpsOnce && !gpsNoticeDismissed && !noGpsCity && noGpsSignal;

  const gpsWarningTitle = language === 'pl' ? 'BRAK SYGNAŁU GPS!' : language === 'cs' ? 'BEZ SIGNÁLU GPS!' : 'NO GPS SIGNAL!';
  const targetGpsTime: Date | null = lastTramGpsTime || lastBusGpsTime || lastGpsCheckTime;

  const formatGpsTimestamp = (d: Date | null): string => {
    if (!d) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    const YYYY = d.getFullYear();
    const MM = pad(d.getMonth() + 1);
    const DD = pad(d.getDate());
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    const ss = pad(d.getSeconds());
    return `${YYYY}-${MM}-${DD} ${hh}:${mm}:${ss}`;
  };

  const getMinutesAgoText = (d: Date | null, checkTime: Date, lang: 'pl' | 'en' | 'cs'): string => {
    if (!d) return lang === 'pl' ? 'Brak danych' : 'No data';
    const diffMs = Math.max(0, checkTime.getTime() - d.getTime());
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin === 0) return lang === 'pl' ? 'przed chwilą' : 'just now';
    if (lang === 'pl') {
      if (diffMin === 1) return '1 minutę temu';
      if (diffMin >= 2 && diffMin <= 4) return `${diffMin} minuty temu`;
      return `${diffMin} minut temu`;
    } else if (lang === 'cs') {
      return `před ${diffMin} min.`;
    } else {
      return `${diffMin} min ago`;
    }
  };

  return (
    <div 
      id="albatrosova_app" 
      style={{ '--custom-app-font': selectedFont } as React.CSSProperties}
      className={`flex h-screen w-screen overflow-hidden font-sans select-none transition-colors duration-200 relative ${
        topThemeEnabled ? 'theme-top-active' : ''
      } ${
        theme === 'light' 
          ? 'bg-slate-100 text-slate-900 theme-light' 
          : theme === 'midnight' 
            ? 'bg-black text-slate-100 theme-midnight' 
            : theme === 'gray'
              ? 'bg-[#505962] text-slate-100 theme-gray'
              : 'bg-slate-950 text-slate-100 theme-dark'
      }`}
    >
      
      {/* Twenty One Pilots Theme Background Overlay */}
      {topThemeEnabled && topBgImage && (
        <>
          <div 
            className="fixed inset-0 pointer-events-none z-[10] bg-cover bg-center bg-no-repeat opacity-40 transition-all duration-500"
            style={{ backgroundImage: `url("${topBgImage}")` }}
          />
          <style>{`
            #albatrosova_app.theme-top-active {
              background-image: linear-gradient(rgba(10, 14, 22, 0.75), rgba(10, 14, 22, 0.75)), url("${topBgImage}") !important;
              background-size: cover !important;
              background-position: center !important;
              background-repeat: no-repeat !important;
              background-attachment: fixed !important;
            }
            .theme-top-active aside#sidebar,
            .theme-top-active .leaflet-container,
            .theme-top-active [class*="bg-slate-"],
            .theme-top-active [class*="bg-gray-"],
            .theme-top-active [class*="bg-[#"],
            .theme-top-active [class*="bg-black"] {
              background-image: linear-gradient(rgba(15, 20, 32, 0.80), rgba(15, 20, 32, 0.80)), url("${topBgImage}") !important;
              background-size: cover !important;
              background-position: center !important;
              background-repeat: no-repeat !important;
              background-attachment: fixed !important;
            }
          `}</style>
        </>
      )}

      {/* Special Settings Toast Notification */}
      {specialSettingsToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[10001] px-5 py-3 rounded-2xl bg-rose-600 text-white text-xs font-black shadow-2xl border border-rose-400 flex items-center gap-2 animate-bounce">
          <Sparkles className="w-4 h-4 text-amber-300 animate-spin" />
          <span>{specialSettingsToast}</span>
        </div>
      )}
      
      {/* Loading Overlay for Stops */}
      {stopsLoading && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[9999] flex flex-col items-center justify-center">
          <div className="flex flex-col items-center space-y-4 p-8 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl max-w-sm w-full mx-4">
            <div className="relative w-16 h-16">
              <div className="absolute inset-0 border-4 border-slate-800 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-t-red-600 border-r-red-600 rounded-full animate-spin"></div>
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-slate-100 tracking-tight">Trwa ładowanie...</h3>
              <p className="text-xs text-slate-400">Pobieranie aktualnych przystanków transportu publicznego</p>
            </div>
          </div>
        </div>
      )}


      
      {/* Sliding sidebar overlay backdrop */}
      {sidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/40 z-[100050] transition-opacity duration-300 backdrop-blur-[1px]"
        />
      )}

      {/* Sidebar Component matching reference image design - now as sliding drawer */}
      <aside
        id="sidebar"
        style={{ 
          paddingTop: 'calc(env(safe-area-inset-top, 24px) + 12px)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 12px) + 12px)'
        }}
        className={`fixed inset-y-0 left-0 w-[240px] z-[100060] shadow-2xl transition-transform duration-300 flex flex-col justify-between shrink-0 overflow-y-auto custom-scrollbar ${sidebarBgClass} ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Header section */}
        <div className="p-4.5 relative">
          {/* Close button - visible on all screens as drawer closes */}
          <button
            onClick={() => setSidebarOpen(false)}
            className={`absolute top-4 right-4 p-1 rounded-lg transition-colors cursor-pointer ${sidebarCloseBtnClass}`}
          >
            <X className="h-4.5 w-4.5" />
          </button>

          {/* Logo & Application title */}
          <div className="flex items-center gap-3 mt-1.5">
            <div 
              onClick={handleLogoClick}
              className={`w-11 h-11 rounded-full flex items-center justify-center shadow-xl cursor-pointer active:scale-95 transition-all duration-200 ${logoColorClass}`}
            >
              <i className="fa-solid fa-bus-simple text-lg"></i>
            </div>
            
            <div className="relative">
              <h1 className={`text-lg font-display font-extrabold tracking-wide leading-tight flex items-center gap-1.5 ${appTitleClass}`}>
                Albatrosova 
                <button
                  type="button"
                  onClick={handleFlagClick}
                  className="focus:outline-none cursor-pointer hover:scale-125 active:scale-90 transition-transform inline-flex items-center p-0.5 rounded"
                  title={
                    selectedCity === 'Roma' || selectedCity === 'Milano' ? 'Italia' :
                    selectedCity === 'Praha' || selectedCity === 'Ostrawa' ? 'Česká republika' :
                    selectedCity === 'Barcelona' ? 'España' :
                    'Österreich'
                  }
                >
                  {selectedCity === 'Roma' || selectedCity === 'Milano' ? (
                    <ItalyFlag className="w-4 h-2.5 shadow-sm rounded-[1px]" />
                  ) : selectedCity === 'Praha' || selectedCity === 'Ostrawa' ? (
                    <CzechFlag className="w-4 h-2.5 shadow-sm rounded-[1px]" />
                  ) : selectedCity === 'Barcelona' ? (
                    <SpainFlag className="w-4 h-2.5 shadow-sm rounded-[1px]" />
                  ) : (
                    <AustriaFlag className="w-4 h-2.5 shadow-sm rounded-[1px]" />
                  )}
                </button>
              </h1>
              
              {/* City Selection Modal Trigger */}
              <div className="relative">
                <button
                  onClick={() => {
                    setCityModalOpen(true);
                    setSidebarOpen(false);
                  }}
                  className={`flex items-center gap-1.5 font-semibold text-[11px] py-0.5 transition-all cursor-pointer ${appSubTitleClass}`}
                >
                  <span className="flex items-center gap-1">
                    {selectedCity === 'Roma' || selectedCity === 'Milano' ? (
                      <ItalyFlag className="w-3.5 h-2.5 rounded-[1px]" />
                    ) : selectedCity === 'Praha' || selectedCity === 'Ostrawa' ? (
                      <CzechFlag className="w-3.5 h-2.5 rounded-[1px]" />
                    ) : selectedCity === 'Barcelona' ? (
                      <SpainFlag className="w-3.5 h-2.5 rounded-[1px]" />
                    ) : (
                      <AustriaFlag className="w-3.5 h-2.5 rounded-[1px]" />
                    )}
                    <span>
                      {selectedCity === 'Roma' ? 'Roma (ATAC)' :
                       selectedCity === 'Milano' ? 'Milano (ATM)' :
                       selectedCity === 'Ostrawa' ? 'Ostrawa (DPO)' :
                       selectedCity === 'Praha' ? 'Praha (PID)' :
                       selectedCity === 'Wiedeń' ? 'Wiedeń (Wiener Linien)' :
                       selectedCity === 'Barcelona' ? 'Barcelona (Renfe/FGC/AMB)' :
                       selectedCity}
                    </span>
                    {(selectedCity === 'Milano' || selectedCity === 'Wiedeń') && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500 text-slate-950">
                        {language === 'pl' ? 'brak GPS' : language === 'cs' ? 'bez GPS' : 'no GPS'}
                      </span>
                    )}
                    {selectedCity === 'Barcelona' && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-sky-500 text-white" title={language === 'pl' ? 'Pociągi Renfe/FGC: GPS. Autobusy AMB: pozycja szacowana. TMB: brak GPS.' : 'Renfe/FGC trains: GPS. AMB buses: estimated position. TMB: no GPS.'}>
                        {language === 'pl' ? 'GPS + szacowane' : language === 'cs' ? 'GPS + odhad' : 'GPS + estimated'}
                      </span>
                    )}
                  </span>
                  <ChevronDown className="h-3 w-3 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>

          {/* Sidebar Menu Item Buttons */}
          <nav className="space-y-1 mt-6">
            <button
              onClick={() => {
                setActiveTab('map');
                setSidebarOpen(false);
                setShowLiveNotificationsModal(false);
              }}
              className={activeTab === 'map' ? getMenuItemClass('map') : (
                isLight ? 'w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left text-slate-500 hover:text-slate-950 hover:bg-slate-100/40' :
                isMidnight ? 'w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left text-zinc-400 hover:text-white hover:bg-zinc-950/20' :
                isGray ? 'w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left text-slate-300 hover:text-white hover:bg-white/5' :
                'w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-[16px] font-sans font-semibold transition-all duration-200 cursor-pointer text-left text-indigo-200/90 hover:text-white hover:bg-white/5'
              )}
            >
              <MapPin className="h-5 w-5 shrink-0 stroke-[2.2]" />
              {t('mapa')}
            </button>

            {selectedCity !== 'Barcelona' && (
            <button
              onClick={() => {
                setActiveTab('schedules');
                setSidebarOpen(false);
                setShowLiveNotificationsModal(false);
              }}
              className={getMenuItemClass('schedules')}
            >
              <Calendar className="h-5 w-5 shrink-0 stroke-[2.2]" />
              {language === 'pl' ? 'Rozkłady' : 'Schedules'}
            </button>

            )}
            <button
              onClick={() => {
                setActiveTab('delays');
                setSidebarOpen(false);
                setShowLiveNotificationsModal(false);
              }}
              className={getMenuItemClass('delays')}
            >
              <Clock className="h-5 w-5 shrink-0 stroke-[2.2]" />
              {t('opoznienia')}
            </button>

            {selectedCity !== 'Praha' && selectedCity !== 'Roma' && selectedCity !== 'Milano' && selectedCity !== 'Wiedeń' && selectedCity !== 'Barcelona' && (
              <button
                onClick={() => {
                  setActiveTab('cowyjechalo');
                  setSidebarOpen(false);
                  setShowLiveNotificationsModal(false);
                }}
                className={getMenuItemClass('cowyjechalo')}
              >
                <History className="h-5 w-5 shrink-0 stroke-[2.2]" />
                {t('cowyjechalo')}
              </button>
            )}

            <button
              onClick={() => {
                setActiveTab('settings');
                setSidebarOpen(false);
                setShowLiveNotificationsModal(false);
              }}
              className={getMenuItemClass('settings')}
            >
              <SettingsIcon className="h-5 w-5 shrink-0 stroke-[2.2]" />
              {t('ustawienia')}
            </button>

            {isAdminUnlocked && (
              <button
                onClick={() => {
                  setShowAdminPanel(true);
                  setSidebarOpen(false);
                  setShowLiveNotificationsModal(false);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl font-black text-xs bg-gradient-to-r from-amber-500/20 to-amber-600/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition-all cursor-pointer shadow-md my-1"
              >
                <Shield className="h-5 w-5 shrink-0 stroke-[2.2] text-amber-400" />
                <span>Panel Admina</span>
              </button>
            )}
          </nav>
        </div>

        {/* Bottom Section: Counters, Socials & Credits */}
        <div className={`border-t ${isLight ? 'border-slate-100' : isMidnight ? 'border-zinc-900' : isGray ? 'border-slate-650' : 'border-white/10'}`}>
          {/* Dynamic Active Vehicles counter with 5-click revocation feature */}
          <button
            type="button"
            onClick={handleOnlineVehiclesClick}
            className={`w-full text-left px-4.5 py-3 flex items-center justify-between transition-all rounded-xl cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 active:scale-[0.98] select-none ${activeVehiclesLabelColor}`}
            title={language === 'pl' ? 'Pojazdów online' : 'Vehicles online'}
          >
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-bus-simple text-xs"></i>
              <span className="text-xs font-bold">
                {t('pojazdowOnline')}: {onlineCount}
              </span>
            </div>
            {onlineVehiclesClicks > 0 && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 animate-pulse">
                {onlineVehiclesClicks}/5
              </span>
            )}
          </button>

          {/* Social icons row */}
          <div className="px-4.5 pb-2 flex items-center justify-between">
            <a 
              href={socialInstagram} 
              target="_blank" 
              rel="noreferrer" 
              className={`transition-colors cursor-pointer p-1 rounded-lg ${footerSocialsClass}`}
              title="Instagram"
            >
              <Instagram className="h-5 w-5 stroke-[2.3]" />
            </a>
            <a 
              href={socialGithub} 
              target="_blank" 
              rel="noreferrer" 
              className={`transition-colors cursor-pointer p-1 rounded-lg ${footerSocialsClass}`}
              title="GitHub"
            >
              <Github className="h-5 w-5 stroke-[2.3]" />
            </a>
            <a 
              href={socialDiscord} 
              target="_blank" 
              rel="noreferrer" 
              className={`transition-colors cursor-pointer p-1 rounded-lg ${footerSocialsClass}`}
              title="Discord"
            >
              <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
                <path d="M19.952,5.672c-1.904-1.531-4.916-1.79-5.044-1.801c-0.201-0.017-0.392,0.097-0.474,0.281 c-0.006,0.012-0.072,0.163-0.145,0.398c1.259,0.212,2.806,0.64,4.206,1.509c0.224,0.139,0.293,0.434,0.154,0.659 c-0.09,0.146-0.247,0.226-0.407,0.226c-0.086,0-0.173-0.023-0.252-0.072C15.584,5.38,12.578,5.305,12,5.305S8.415,5.38,6.011,6.872 c-0.225,0.14-0.519,0.07-0.659-0.154c-0.14-0.225-0.07-0.519,0.154-0.659c1.4-0.868,2.946-1.297,4.206-1.509 c-0.074-0.236-0.14-0.386-0.145-0.398C9.484,3.968,9.294,3.852,9.092,3.872c-0.127,0.01-3.139,0.269-5.069,1.822 C3.015,6.625,1,12.073,1,16.783c0,0.083,0.022,0.165,0.063,0.237c1.391,2.443,5.185,3.083,6.05,3.111c0.005,0,0.01,0,0.015,0 c0.153,0,0.297-0.073,0.387-0.197l0.875-1.202c-2.359-0.61-3.564-1.645-3.634-1.706c-0.198-0.175-0.217-0.477-0.042-0.675 c0.175-0.198,0.476-0.217,0.674-0.043c0.029,0.026,2.248,1.909,6.612,1.909c4.372,0,6.591-1.891,6.613-1.91 c0.198-0.172,0.5-0.154,0.674,0.045c0.174,0.198,0.155,0.499-0.042,0.673c-0.07,0.062-1.275,1.096-3.634,1.706l0.875,1.202 c0.09,0.124,0.234,0.197,0.387,0.197c0.005,0,0.01,0,0.015,0c0.865-0.027,4.659-0.667,6.05-3.111 C22.978,16.947,23,16.866,23,16.783C23,12.073,20.985,6.625,19.952,5.672z M8.891,14.87c-0.924,0-1.674-0.857-1.674-1.913 s0.749-1.913,1.674-1.913s1.674,0.857,1.674,1.913S9.816,14.87,8.891,14.87z M15.109,14.87c-0.924,0-1.674-0.857-1.674-1.913 s0.749-1.913,1.674-1.913c0.924,0,1.674,0.857,1.674,1.913S16.033,14.87,15.109,14.87z" />
              </svg>
            </a>
            <a 
              href={socialEmail.startsWith('mailto:') ? socialEmail : `mailto:${socialEmail}`} 
              className={`transition-colors cursor-pointer p-1 rounded-lg ${footerSocialsClass}`}
              title="Email"
            >
              <Mail className="h-5 w-5 stroke-[2.3]" />
            </a>
          </div>

          {/* Footer informational lines */}
          <div className={`px-4.5 pb-4.5 pt-2 space-y-0.5 text-[9px] font-medium ${isLight ? 'text-slate-400' : isMidnight ? 'text-zinc-600' : isGray ? 'text-slate-350' : 'text-indigo-200/50'}`}>
            <button 
              type="button"
              onClick={() => {
                setPrivacyPolicyModalOpen(true);
                setSidebarOpen(false);
              }}
              className={`transition-colors block text-left cursor-pointer ${isLight ? 'hover:text-black' : 'hover:text-white'}`}
            >
              {t('polityka')}
            </button>
            <p>© OpenStreetMap contributors</p>
            <p>{t('dane')}</p>
          </div>

        </div>
      </aside>

      {/* Main Panel content display matching the selected sidebar tab */}
      <main className={`flex-1 h-full relative overflow-hidden flex flex-col ${activeTab !== 'map' ? 'pt-[max(env(safe-area-inset-top,0px),26px)]' : 'pt-0'}`}>
        
        {/* Mobile Safe Area Glass Backdrop for non-map categories */}
        {activeTab !== 'map' && (
          <div 
            className="absolute top-0 left-0 right-0 z-[1005] md:hidden pointer-events-none backdrop-blur-md border-b flex items-center justify-center overflow-hidden"
            style={{ 
              height: 'max(env(safe-area-inset-top, 0px), 26px)',
              backgroundColor: theme === 'light' 
                ? 'rgba(255, 255, 255, 0.95)' 
                : theme === 'midnight' 
                  ? 'rgba(0, 0, 0, 0.95)' 
                  : theme === 'gray' 
                    ? 'rgba(72, 80, 88, 0.95)' 
                    : 'rgba(15, 23, 42, 0.95)',
              borderColor: theme === 'light' 
                ? 'rgba(226, 232, 240, 0.5)' 
                : theme === 'midnight' 
                  ? 'rgba(24, 24, 27, 0.5)' 
                  : theme === 'gray' 
                    ? 'rgba(95, 103, 112, 0.5)' 
                    : 'rgba(30, 41, 59, 0.5)'
            }}
          >
            <div className="flex items-center justify-center gap-1.5 pointer-events-auto select-none py-1">
              <Bus className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className={`text-[11px] font-black tracking-widest lowercase font-mono ${theme === 'light' ? 'text-slate-900' : 'text-slate-100'}`}>
                albatrosova
              </span>
            </div>
          </div>
        )}

        {/* Offline notification banner & popup */}
        <OfflineBanner onRetryConnection={() => window.location.reload()} />

        {/* Persistent Floating Admin Panel Button when Unlocked */}
        {isAdminUnlocked && !showAdminPanel && (
          <button
            onClick={() => setShowAdminPanel(true)}
            className="fixed top-3.5 right-16 md:right-20 z-[9990] px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs shadow-xl flex items-center gap-1.5 border border-amber-400/60 cursor-pointer active:scale-95 transition-all"
            title="Otwórz Panel Admina"
          >
            <Shield className="h-4 w-4 stroke-[2.5]" />
            <span className="hidden sm:inline">Panel Admina</span>
          </button>
        )}

        <div className="w-full h-full relative flex-1 overflow-hidden">
          {/* Base LiveMap layer permanently mounted */}
          <LiveMap
            vehicles={allVehicles}
            noGps={noGpsCity}
            dataStale={dataStale}
            selectedLineId={selectedLineId}
            onSelectLine={setSelectedLineId}
            selectedStop={selectedStop}
            onSelectStop={setSelectedStop}
            mapStyle={mapStyle}
            stops={stops}
                sidebarOpen={sidebarOpen}
                onToggleSidebar={setSidebarOpen}
                onNavigateToSchedules={() => setActiveTab('schedules')}
                showLinesBar={showLinesBar}
                onToggleLinesBar={setShowLinesBar}
                selectedVehicleId={selectedVehicleId}
                onSelectVehicleId={setSelectedVehicleId}
                customTramColor={customTramColor}
                customBusColor={customBusColor}
                customNightColor={customNightColor}
                customSeasonalColor={customSeasonalColor}
                dummyVehicleInfo={dummyVehicleInfo}
                
                // NEW preference props
                language={language}
                theme={theme}
                roundMarkers={roundMarkers}
                showSideNumber={showSideNumber}
                onShowSideNumberChange={setShowSideNumber}
                showBrigadeNumber={showBrigadeNumber}
                onShowBrigadeNumberChange={setShowBrigadeNumber}
                showBrigadeInStopPanel={showBrigadeInStopPanel}
                onShowBrigadeInStopPanelChange={setShowBrigadeInStopPanel}
                showVehicleInStopPanel={showVehicleInStopPanel}
                onShowVehicleInStopPanelChange={setShowVehicleInStopPanel}
                showVehicleLabels={showVehicleLabels}
                onShowVehicleLabelsChange={setShowVehicleLabels}
                showDelay={showDelay}
                onShowDelayChange={setShowDelay}
                colorMarkersByDelay={colorMarkersByDelay}
                onColorMarkersByDelayChange={setColorMarkersByDelay}
                useDelayColorForPanel={useDelayColorForPanel}
                onUseDelayColorForPanelChange={setUseDelayColorForPanel}
                dontMinimizeMarkers={dontMinimizeMarkers}
                useDeviceTimeZone={useDeviceTimeZone}
                invertedPunctuality={invertedPunctuality}
                showOnlySelectedVehicle={showOnlySelectedVehicle}
                alwaysShowHoverInfo={alwaysShowHoverInfo}
                horizontalScheduleLayout={horizontalScheduleLayout}
                linesLoaded={linesLoaded}
                firebasePhotos={firebasePhotos}
                vehicleInfoEmojis={vehicleInfoEmojis}
                historicVehicles={historicVehicles}
                historicButtonRanges={historicButtonRanges}
                historicButtonConstants={historicButtonConstants}
                mainButtonConfig={mainButtonConfig}
                onSaveMainButtonConfig={handleSaveMainButtonConfig}
                vehicleConfigs={vehicleConfigs}
                selectedCity={selectedCity}
                onSelectCity={handleCitySelectAttempt}
                historicOpen={historicOpen}
                onToggleHistoric={setHistoricOpen}
                disableRouteLoadingBuffer={disableRouteLoadingBuffer}
                hideStopNamesInRoutePanel={hideStopNamesInRoutePanel}
                showRouteStopLabels={showRouteStopLabels}
                showStopNumbersInRoutePanel={showStopNumbersInRoutePanel}
                useDelayColorForEverything={useDelayColorForEverything}
                enableStopTimetableTestPanel={fbEnableStopTimetableTestPanel}
                useDelayColorForRoute={useDelayColorForRoute}
                disableShowRoute={disableShowRoute || fbDisableShowRoute}
                enableOfflineShowRoute={enableOfflineShowRoute}
                hiddenStops={hiddenStops}
                showAccessTrips={showAccessTrips}
                hideArrivalsAtTerminalStops={hideArrivalsAtTerminalStops}
                onHideArrivalsAtTerminalStopsChange={handleHideArrivalsAtTerminalStopsChange}
                hideDepartedDelay={hideDepartedDelay}
                disableStopArrows={disableStopArrows}
                disableStopEmojis={disableStopEmojis}
                disableVehiclePopup={disableVehiclePopup}
                apiDiagnosticsEnabled={apiDiagnosticsEnabled}
                onToggleApiDiagnostics={handleToggleApiDiagnostics}
                onOpenPhotographersModal={() => {}}
                onOpenAdminSecretMode={() => {
                  setIsAdminSecretMode(true);
                  setSidebarOpen(false);
                  const isUnlocked = isAdminUnlocked || (typeof window !== 'undefined' && localStorage.getItem('albatrosova_admin_unlocked') === 'true');
                  if (isUnlocked) {
                    setIsAdminUnlocked(true);
                    setShowAdminPanel(true);
                  } else {
                    setShowPasswordModal(true);
                    setPasswordInput('');
                    setPasswordError(false);
                  }
                }}
                regions={regions}
                editingRegion={editingRegion}
                tempVisibleRegionIds={tempVisibleRegionIds}
                onCancelEditingRegion={() => {
                  setEditingRegion(null);
                  setShowAdminPanel(true);
                }}
                onSaveEditingRegion={async (id, points, name, exceptions, enabled) => {
                  try {
                    await set(ref(rtdb, `regions/${id}`), {
                      name,
                      enabled,
                      exceptions: exceptions || '',
                      points
                    });
                    setEditingRegion(null);
                    setShowAdminPanel(true);
                  } catch (err) {
                    console.error("Firebase save error:", err);
                  }
                }}
                copyrightName={socialCopyright}
                arrowModeEnabled={arrowModeEnabled}
                firebaseStopArrows={firebaseStopArrows}
                showFinishedCheckmarks={showFinishedCheckmarks}
                disableNearbyMarkers={disableNearbyMarkers}
                clientCheckedStops={clientCheckedStops}
                isAdminSecretMode={isAdminSecretMode}
                customStops={customStops}
                customRoutes={customRoutes}
              />

            {activeTab === 'map' && arrowModeEnabled && (
              <>
                {/* Desktop-only Stats Panel in top-left corner */}
                <div className="hidden md:flex flex-col gap-3.5 fixed top-20 left-4 w-[280px] bg-slate-950/95 border border-sky-500/40 rounded-2xl p-4 shadow-2xl z-[9999] text-slate-100 font-sans">
                  {/* Header */}
                  <div className="flex items-center gap-2 border-b border-slate-850 pb-2">
                    <SlidersHorizontal className="h-4.5 w-4.5 text-sky-400" />
                    <span className="text-xs font-black uppercase tracking-wider text-sky-400">
                      {language === 'pl' ? 'Korektor - Postęp' : 'Arrow Progress'}
                    </span>
                  </div>

                  {/* Info Row */}
                  <div className="space-y-2 text-left">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">{language === 'pl' ? 'Wgrane w Firebase:' : 'Saved in Firebase:'}</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {stopsWithFbArrowsCount}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">{language === 'pl' ? 'Brak w Firebase:' : 'Missing in Firebase:'}</span>
                      <span className="font-mono font-bold text-rose-400">
                        {stopsWithoutFbArrowsCount}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs border-t border-slate-900 pt-1.5">
                      <span className="text-slate-400">{language === 'pl' ? 'Razem przystanków:' : 'Total stops:'}</span>
                      <span className="font-mono font-bold text-slate-300">
                        {Object.keys(combinedRawStops).length}
                      </span>
                    </div>
                  </div>

                  {/* Action Toggles */}
                  <div className="flex flex-col gap-2 pt-1">
                    {/* Toggle big green checkmarks for saved stops */}
                    <button
                      onClick={() => setShowFinishedCheckmarks(!showFinishedCheckmarks)}
                      className={`w-full py-2 px-3 text-xs font-bold rounded-xl border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        showFinishedCheckmarks
                          ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-600/10'
                          : 'bg-slate-900 border-slate-850 text-slate-300 hover:text-white hover:bg-slate-850'
                      }`}
                    >
                      <span>
                        {language === 'pl' 
                          ? (showFinishedCheckmarks ? 'Ukryj zielone ptaszki' : 'Zaznacz gotowe na zielono') 
                          : (showFinishedCheckmarks ? 'Hide green checkmarks' : 'Mark finished green')}
                      </span>
                    </button>

                    {/* Client-side mark as checked button for selected stop */}
                    {selectedStop && (
                      <button
                        onClick={() => {
                          if (clientCheckedStops.includes(selectedStop.id)) {
                            setClientCheckedStops(prev => prev.filter(id => id !== selectedStop.id));
                          } else {
                            setClientCheckedStops(prev => [...prev, selectedStop.id]);
                          }
                        }}
                        className={`w-full py-2 px-3 text-xs font-bold rounded-xl border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          clientCheckedStops.includes(selectedStop.id)
                            ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/10'
                            : 'bg-slate-900 border-slate-850 text-slate-300 hover:text-white hover:bg-slate-850'
                        }`}
                      >
                        <span>
                          {language === 'pl'
                            ? (clientCheckedStops.includes(selectedStop.id) ? 'Odznacz lokalnie (ptaszek)' : 'Zaznacz lokalnie (ptaszek)')
                            : (clientCheckedStops.includes(selectedStop.id) ? 'Uncheck local (checkmark)' : 'Check local (checkmark)')}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div 
                  className="fixed bottom-14 md:bottom-6 left-1/2 -translate-x-1/2 w-[350px] max-w-[95vw] bg-slate-950/95 border border-sky-500/40 rounded-2xl p-4.5 shadow-2xl z-[9999] text-slate-100 flex flex-col gap-3.5 select-none"
                  style={{ 
                    contentVisibility: 'auto',
                    transform: korektorPos ? `translate(calc(-50% + ${korektorPos.x}px), ${korektorPos.y}px)` : 'translateX(-50%)',
                    touchAction: 'none'
                  }}
                >
                {/* Header (Drag Handle) */}
                <div 
                  onPointerDown={handleKorektorPointerDown}
                  onPointerMove={handleKorektorPointerMove}
                  onPointerUp={handleKorektorPointerUp}
                  className="flex items-center justify-between border-b border-slate-800 pb-2 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2">
                    <Compass className="h-4.5 w-4.5 text-sky-400 animate-spin-slow shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider text-sky-400">
                      {language === 'pl' ? 'Korektor Strzałek' : 'Arrow Correction'}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 font-mono font-bold">
                      {language === 'pl' ? 'Przesuń' : 'Drag'}
                    </span>
                  </div>
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setArrowModeEnabled(false);
                      setArrowModeOnlySelected(false);
                    }}
                    className="p-1 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title={language === 'pl' ? 'Wyłącz tryb' : 'Disable mode'}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Selected Stop Status */}
                <div>
                  {selectedStop ? (
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-left">
                          <p className="text-xs font-bold text-white line-clamp-1">
                            {selectedStop.name}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400">
                            ID: {selectedStop.id} {selectedStop.stopCode ? `• Kod: ${selectedStop.stopCode}` : ''}
                          </p>
                        </div>
                        {/* Status Label */}
                        <div className="shrink-0">
                          {firebaseStopArrows[selectedStop.id]?.stopDirection !== undefined && firebaseStopArrows[selectedStop.id]?.stopDirection !== null ? (
                            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                              {language === 'pl' ? 'Wgrana' : 'Saved'}
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30">
                              {language === 'pl' ? 'Wyliczana' : 'Calculated'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Info description */}
                      <p className="text-[10px] text-slate-300 leading-relaxed text-left">
                        {firebaseStopArrows[selectedStop.id]?.stopDirection !== undefined && firebaseStopArrows[selectedStop.id]?.stopDirection !== null ? (
                          <span className="text-emerald-400 font-bold">
                            {language === 'pl' 
                              ? `Przystanek posiada strzałkę w Firebase (${firebaseStopArrows[selectedStop.id].stopDirection}°)` 
                              : `Stop has arrow in Firebase (${firebaseStopArrows[selectedStop.id].stopDirection}°)`}
                          </span>
                        ) : (
                          <span className="text-rose-400 font-bold">
                            {language === 'pl' 
                              ? 'Przystanek NIE posiada strzałki w Firebase' 
                              : 'Stop does NOT have arrow in Firebase'}
                          </span>
                        )}
                      </p>

                      {/* Slider & Angle controls */}
                      <div className="pt-1 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-slate-400">
                            {language === 'pl' ? 'Kąt obrotu:' : 'Rotation angle:'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              max="359"
                              value={editingStopAngle}
                              onChange={(e) => {
                                let val = parseInt(e.target.value) || 0;
                                val = Math.max(0, Math.min(359, val));
                                setEditingStopAngle(val);
                              }}
                              className="w-12 px-1 py-0.5 bg-slate-900 border border-slate-800 rounded text-center text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                            />
                            <span className="text-xs text-slate-400">°</span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min="0"
                          max="359"
                          value={editingStopAngle}
                          onChange={(e) => setEditingStopAngle(parseInt(e.target.value))}
                          className="w-full accent-sky-500 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                        />

                        {/* Quick Rotate Buttons */}
                        <div className="grid grid-cols-6 gap-1 pt-1">
                          {[0, 90, 180, 270].map((deg) => (
                            <button
                              key={deg}
                              onClick={() => setEditingStopAngle(deg)}
                              className="px-1 py-0.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-[9px] font-mono text-slate-300 transition-colors cursor-pointer"
                            >
                              {deg}°
                            </button>
                          ))}
                          <button
                            onClick={() => setEditingStopAngle(prev => (prev - 10 + 360) % 360)}
                            className="px-1 py-0.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-[9px] font-mono text-slate-300 transition-colors cursor-pointer"
                          >
                            -10°
                          </button>
                          <button
                            onClick={() => setEditingStopAngle(prev => (prev + 10) % 360)}
                            className="px-1 py-0.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-[9px] font-mono text-slate-300 transition-colors cursor-pointer"
                          >
                            +10°
                          </button>
                        </div>

                        {/* Save & Delete Action buttons */}
                        <div className="grid grid-cols-2 gap-2 pt-2.5">
                          <button
                            onClick={async () => {
                              try {
                                await set(ref(rtdb, `stop_arrows/${selectedStop.id}`), {
                                  stopId: selectedStop.id,
                                  stopDirection: editingStopAngle
                                });
                              } catch (err) {
                                console.error("Error saving stop arrow:", err);
                              }
                            }}
                            className="py-1.5 bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/20 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>{language === 'pl' ? 'Zapisz' : 'Save'}</span>
                          </button>
                          <button
                            onClick={async () => {
                              try {
                                await remove(ref(rtdb, `stop_arrows/${selectedStop.id}`));
                                // Re-sync to original calculated angle or 0
                                setEditingStopAngle(0);
                              } catch (err) {
                                console.error("Error deleting stop arrow:", err);
                              }
                            }}
                            disabled={firebaseStopArrows[selectedStop.id]?.stopDirection === undefined}
                            className="py-1.5 bg-rose-600/20 hover:bg-rose-600/40 border border-rose-500/30 text-rose-300 hover:text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <span>{language === 'pl' ? 'Usuń' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center">
                      <p className="text-xs text-slate-400 italic">
                        {language === 'pl' 
                          ? 'Wybierz przystanek klikając go na mapie lub użyj przycisków nawigacji poniżej.' 
                          : 'Select a stop by clicking it on the map or use the navigation buttons.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Filter and View Toggles */}
                <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800/80 pt-3">
                  <button
                    onClick={() => setArrowModeOnlySelected(true)}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      arrowModeOnlySelected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-400 font-extrabold shadow-[0_0_8px_rgba(14,165,233,0.25)]'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {language === 'pl' ? 'Tylko ten przystanek' : 'Only this stop'}
                  </button>
                  <button
                    onClick={() => setArrowModeOnlySelected(false)}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-all cursor-pointer relative overflow-hidden ${
                      !arrowModeOnlySelected
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-400 font-extrabold shadow-[0_0_15px_rgba(16,185,129,0.35)] animate-pulse'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {language === 'pl' ? 'Swobodny wybór' : 'Free selection'}
                    {!arrowModeOnlySelected && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-400 animate-pulse" />
                    )}
                  </button>
                </div>

                {/* Next / Previous Navigation & Random Missing Stop */}
                <div className="flex flex-col gap-2 border-t border-slate-800/80 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        if (sortedStopsList.length === 0) return;
                        const idx = selectedStop 
                          ? sortedStopsList.findIndex(s => String(s.id) === String(selectedStop.id)) 
                          : -1;
                        const prevIdx = idx === -1 ? sortedStopsList.length - 1 : (idx - 1 + sortedStopsList.length) % sortedStopsList.length;
                        setSelectedStop(sortedStopsList[prevIdx]);
                      }}
                      className="py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>{language === 'pl' ? 'Poprzedni' : 'Previous'}</span>
                    </button>
                    <button
                      onClick={() => {
                        if (sortedStopsList.length === 0) return;
                        const idx = selectedStop 
                          ? sortedStopsList.findIndex(s => String(s.id) === String(selectedStop.id)) 
                          : -1;
                        const nextIdx = idx === -1 ? 0 : (idx + 1) % sortedStopsList.length;
                        setSelectedStop(sortedStopsList[nextIdx]);
                      }}
                      className="py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>{language === 'pl' ? 'Kolejny' : 'Next'}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      // Get all stops that do NOT have a custom direction in firebaseStopArrows
                      const missingStops = sortedStopsList.filter(stop => {
                        const fbArrow = firebaseStopArrows[stop.id];
                        return !fbArrow || fbArrow.stopDirection === undefined || fbArrow.stopDirection === null;
                      });
                      
                      if (missingStops.length === 0) {
                        alert(language === 'pl' 
                          ? 'Wszystkie przystanki mają już strzałki w Firebase!' 
                          : 'All stops already have arrows in Firebase!');
                        return;
                      }
                      
                      // Pick a random stop from the missing list
                      const randomIndex = Math.floor(Math.random() * missingStops.length);
                      const randomStop = missingStops[randomIndex];
                      setSelectedStop(randomStop);
                    }}
                    className="w-full py-2 bg-gradient-to-r from-amber-600/35 to-amber-500/35 hover:from-amber-600/45 hover:to-amber-500/45 border border-amber-500/50 text-amber-200 hover:text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-amber-900/15"
                  >
                    <Compass className="h-4 w-4 animate-spin-slow text-amber-400" />
                    <span>{language === 'pl' ? 'Losuj brakujący przystanek' : 'Draw missing stop'}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Overlay Panels for Schedules, Delays, CoWyjechalo, Settings */}
          <AnimatePresence>
            {activeTab !== 'map' && (
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 16, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.99 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className="absolute inset-0 z-[1030] flex flex-col overflow-hidden bg-slate-900/90 backdrop-blur-md"
              >
                {activeTab === 'schedules' && (
                  <Schedules
                    vehicles={allVehicles}
                    stops={stops}
                    selectedStop={selectedStop}
                    onSelectStop={setSelectedStop}
                    onNavigateToMap={() => setActiveTab('map')}
                    onToggleSidebar={() => setSidebarOpen(true)}
                    mode="new"
                    theme={theme}
                    language={language}
                    hideSchedulesLiveVehicles={hideSchedulesLiveVehicles}
                    hideArrivalsAtTerminalStops={hideArrivalsAtTerminalStops}
                    onHideArrivalsAtTerminalStopsChange={handleHideArrivalsAtTerminalStopsChange}
                    linesLoaded={linesLoaded}
                    isAdminUnlocked={isAdminUnlocked}
                    selectedCity={selectedCity}
                    customTramColor={customTramColor}
                    customBusColor={customBusColor}
                    customNightColor={customNightColor}
                    customSeasonalColor={customSeasonalColor}
                    colorMarkersByDelay={colorMarkersByDelay}
                    invertedPunctuality={invertedPunctuality}
                    vehicleConfigs={vehicleConfigs}
                    customStops={customStops}
                    customRoutes={customRoutes}
                    apiDiagnosticsEnabled={apiDiagnosticsEnabled}
                    onToggleApiDiagnostics={handleToggleApiDiagnostics}
                  />
                )}

                {activeTab === 'new_schedules' && (
                  <Schedules
                    vehicles={allVehicles}
                    stops={stops}
                    selectedStop={selectedStop}
                    onSelectStop={setSelectedStop}
                    onNavigateToMap={() => setActiveTab('map')}
                    onToggleSidebar={() => setSidebarOpen(true)}
                    mode="old"
                    theme={theme}
                    language={language}
                    hideSchedulesLiveVehicles={hideSchedulesLiveVehicles}
                    hideArrivalsAtTerminalStops={hideArrivalsAtTerminalStops}
                    onHideArrivalsAtTerminalStopsChange={handleHideArrivalsAtTerminalStopsChange}
                    linesLoaded={linesLoaded}
                    isAdminUnlocked={isAdminUnlocked}
                    selectedCity={selectedCity}
                    customTramColor={customTramColor}
                    customBusColor={customBusColor}
                    customNightColor={customNightColor}
                    customSeasonalColor={customSeasonalColor}
                    colorMarkersByDelay={colorMarkersByDelay}
                    invertedPunctuality={invertedPunctuality}
                    vehicleConfigs={vehicleConfigs}
                    customStops={customStops}
                    customRoutes={customRoutes}
                    apiDiagnosticsEnabled={apiDiagnosticsEnabled}
                    onToggleApiDiagnostics={handleToggleApiDiagnostics}
                  />
                )}

                {activeTab === 'cowyjechalo' && selectedCity !== 'Praha' && selectedCity !== 'Roma' && selectedCity !== 'Milano' && selectedCity !== 'Wiedeń' && selectedCity !== 'Barcelona' && (
                  <CoWyjechalo
                    vehicles={allVehicles}
                    stops={stops}
                    onSelectLine={setSelectedLineId}
                    onSelectVehicleId={setSelectedVehicleId}
                    onNavigateToMap={() => setActiveTab('map')}
                    onToggleSidebar={() => setSidebarOpen(true)}
                    theme={theme}
                    language={language}
                    mode="new"
                    showBrigadeNumber={showBrigadeNumber}
                    selectedCity={selectedCity}
                  />
                )}

                {activeTab === 'delays' && (
                  <Delays
                    vehicles={allVehicles}
                    onSelectLine={setSelectedLineId}
                    onSelectVehicleId={setSelectedVehicleId}
                    onNavigateToMap={() => setActiveTab('map')}
                    onToggleSidebar={() => setSidebarOpen(true)}
                    theme={theme}
                    language={language}
                    colorMarkersByDelay={colorMarkersByDelay}
                    invertedPunctuality={invertedPunctuality}
                    selectedCity={selectedCity}
                  />
                )}

                {activeTab === 'settings' && (
                  <Ustawienia
                    onOpenPhotographersModal={() => {}}
                    mapStyle={mapStyle}
                    onMapStyleChange={setMapStyle}
                    refreshInterval={refreshInterval}
                    onRefreshIntervalChange={setRefreshInterval}
                    onToggleSidebar={() => setSidebarOpen(true)}
                    showLinesBar={showLinesBar}
                    onToggleLinesBar={setShowLinesBar}
                    customTramColor={customTramColor}
                    customBusColor={customBusColor}
                    customNightColor={customNightColor}
                    customSeasonalColor={customSeasonalColor}
                    onVehicleColorsChange={handleVehicleColorsChange}

                    // NEW pref states and setters
                    language={language}
                    onLanguageChange={setLanguage}
                    theme={theme}
                    onThemeChange={setTheme}
                    roundMarkers={roundMarkers}
                    onRoundMarkersChange={setRoundMarkers}
                    showSideNumber={showSideNumber}
                    onShowSideNumberChange={setShowSideNumber}
                    showBrigadeNumber={showBrigadeNumber}
                    onShowBrigadeNumberChange={setShowBrigadeNumber}
                    showBrigadeInStopPanel={showBrigadeInStopPanel}
                    onShowBrigadeInStopPanelChange={setShowBrigadeInStopPanel}
                    showVehicleInStopPanel={showVehicleInStopPanel}
                    onShowVehicleInStopPanelChange={setShowVehicleInStopPanel}
                    showVehicleLabels={showVehicleLabels}
                    onShowVehicleLabelsChange={setShowVehicleLabels}
                    showDelay={showDelay}
                    onShowDelayChange={setShowDelay}
                    colorMarkersByDelay={colorMarkersByDelay}
                    onColorMarkersByDelayChange={setColorMarkersByDelay}
                    dontMinimizeMarkers={dontMinimizeMarkers}
                    onDontMinimizeMarkersChange={setDontMinimizeMarkers}
                    useDeviceTimeZone={useDeviceTimeZone}
                    onUseDeviceTimeZoneChange={setUseDeviceTimeZone}
                    invertedPunctuality={invertedPunctuality}
                    onInvertedPunctualityChange={setInvertedPunctuality}
                    showOnlySelectedVehicle={showOnlySelectedVehicle}
                    onShowOnlySelectedVehicleChange={setShowOnlySelectedVehicle}
                    alwaysShowHoverInfo={alwaysShowHoverInfo}
                    onAlwaysShowHoverInfoChange={setAlwaysShowHoverInfo}
                    horizontalScheduleLayout={horizontalScheduleLayout}
                    onHorizontalScheduleLayoutChange={setHorizontalScheduleLayout}
                    selectedFont={selectedFont}
                    onSelectedFontChange={setSelectedFont}
                    firebasePhotos={firebasePhotos}
                    vehicles={allVehicles}
                    hideStopNamesInRoutePanel={hideStopNamesInRoutePanel}
                    onHideStopNamesInRoutePanelChange={setHideStopNamesInRoutePanel}
                    showRouteStopLabels={showRouteStopLabels}
                    onShowRouteStopLabelsChange={setShowRouteStopLabels}
                    useDelayColorForEverything={useDelayColorForEverything}
                    onUseDelayColorForEverythingChange={setUseDelayColorForEverything}
                    useDelayColorForPanel={useDelayColorForPanel}
                    onUseDelayColorForPanelChange={setUseDelayColorForPanel}
                    useDelayColorForRoute={useDelayColorForRoute}
                    onUseDelayColorForRouteChange={setUseDelayColorForRoute}
                    disableVehiclePopup={disableVehiclePopup}
                    onDisableVehiclePopupChange={handleDisableVehiclePopupChange}
                    hideSchedulesLiveVehicles={hideSchedulesLiveVehicles}
                    onHideSchedulesLiveVehiclesChange={handleHideSchedulesLiveVehiclesChange}
                    hideArrivalsAtTerminalStops={hideArrivalsAtTerminalStops}
                    onHideArrivalsAtTerminalStopsChange={handleHideArrivalsAtTerminalStopsChange}
                    hideDepartedDelay={hideDepartedDelay}
                    onHideDepartedDelayChange={handleHideDepartedDelayChange}
                    mapPresets={mapPresets}
                    onApplyPreset={handleApplyPreset}
                    changelogVersion={changelogs.length > 0 ? changelogs[0].version : null}
                    onOpenChangelog={() => setChangelogModalOpen(true)}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Global Copyright Watermark */}
        <div className="absolute bottom-1 right-1 z-[9999] px-2 py-0.5 text-[9px] font-mono text-zinc-400/90 pointer-events-none select-none uppercase">
          © {socialCopyright || 'Albatrosova'}
        </div>
      </main>

      {/* Password Modal */}
      {showPasswordModal && (
        <div className={`fixed inset-0 backdrop-blur-sm z-[2010] flex items-center justify-center p-4 ${
          theme === 'light'
            ? 'bg-slate-900/40'
            : theme === 'midnight'
              ? 'bg-black/80'
              : 'bg-slate-950/80'
        }`}>
          <div className={`border p-6 rounded-2xl w-full max-w-sm shadow-2xl relative animate-fade-in ${
            theme === 'light'
              ? 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
              : theme === 'midnight'
                ? 'bg-neutral-950 border-neutral-900 text-zinc-100 shadow-black/80'
                : theme === 'gray'
                  ? 'bg-[#3b4249] border-slate-600 text-slate-100 shadow-slate-950/60'
                  : 'bg-slate-900 border-slate-800 text-slate-100 shadow-slate-950/80'
          }`}>
            <button
              onClick={() => setShowPasswordModal(false)}
              className={`absolute top-4 right-4 ${
                theme === 'light' ? 'text-slate-400 hover:text-slate-700' : 'text-slate-400 hover:text-white'
              }`}
            >
              <X className="h-4.5 w-4.5" />
            </button>
            
            <div className="flex flex-col items-center gap-3 text-center mb-5 select-none">
              <div className="w-11 h-11 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500 border border-amber-500/20 shrink-0">
                <Shield className="h-5.5 w-5.5 text-amber-500" />
              </div>
              <h3 className={`text-base font-bold ${
                theme === 'light' ? 'text-slate-900' : theme === 'midnight' ? 'text-zinc-100' : 'text-white'
              }`}>
                Konsola Administratora
              </h3>
              <p className={`text-xs leading-relaxed ${
                theme === 'light' ? 'text-slate-500' : theme === 'midnight' ? 'text-zinc-400' : theme === 'gray' ? 'text-slate-300' : 'text-slate-400'
              }`}>
                Wprowadź hasło, aby odblokować dostęp do bazy danych i symulatora.
              </p>
            </div>

            <form onSubmit={handleVerifyPassword} className="space-y-4">
              <div>
                <input
                  type="password"
                  placeholder="Wprowadź hasło"
                  value={passwordInput}
                  id="admin-password-field"
                  name="admin-password-field"
                  autoComplete="new-password"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setPasswordError(false);
                  }}
                  className={`w-full px-3.5 py-2 rounded-xl border text-center font-mono text-sm tracking-widest focus:outline-none transition-all ${
                    theme === 'light'
                      ? 'bg-slate-100 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-500'
                      : theme === 'midnight'
                        ? 'bg-neutral-900 border-neutral-800 text-white placeholder-zinc-600 focus:border-indigo-500'
                        : theme === 'gray'
                          ? 'bg-slate-700/60 border-slate-600 text-white placeholder-slate-400 focus:border-indigo-400'
                          : 'bg-slate-950 border-slate-800 text-white placeholder-slate-600 focus:border-indigo-500'
                  } ${
                    passwordError 
                      ? '!border-rose-500 focus:!border-rose-500 shadow-lg shadow-rose-950/20' 
                      : ''
                  }`}
                  autoFocus
                />
                <div className="h-5 flex items-center justify-center mt-1">
                  {passwordError && (
                    <p className="text-[11px] text-rose-400 text-center font-semibold animate-fade-in">
                      Nieprawidłowe hasło.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className={`flex-1 py-2 border rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    theme === 'light'
                      ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700'
                      : theme === 'midnight'
                        ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300'
                        : theme === 'gray'
                          ? 'bg-slate-700 border-slate-600 hover:bg-slate-600 text-slate-200'
                          : 'bg-slate-950 border-slate-800 hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold rounded-xl shadow-lg hover:shadow-indigo-500/20 transition-all cursor-pointer"
                >
                  Odblokuj
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Special Settings Modal (Twenty One Pilots Easter Egg) */}
      {showSpecialSettingsModal && (
        <div className={`fixed inset-0 z-[10000] backdrop-blur-md flex items-center justify-center p-4 ${
          theme === 'light' 
            ? 'bg-slate-900/40' 
            : theme === 'midnight' 
              ? 'bg-black/85' 
              : 'bg-black/75'
        }`}>
          <div className={`border-2 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 relative overflow-hidden animate-in fade-in zoom-in-95 duration-200 ${
            theme === 'light'
              ? 'bg-white border-rose-500/50 text-slate-900 shadow-rose-500/10'
              : theme === 'midnight'
                ? 'bg-black border-rose-500/60 text-white shadow-rose-950/80'
                : 'bg-slate-900 border-rose-500/60 text-slate-100 shadow-slate-950/80'
          }`}>
            <button 
              onClick={() => setShowSpecialSettingsModal(false)}
              className={`absolute top-4 right-4 p-2 rounded-full transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-600 to-amber-500 flex items-center justify-center text-white shadow-lg shrink-0">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className={`text-lg font-black tracking-tight ${
                    theme === 'light' ? 'text-slate-900' : 'text-white'
                  }`}>Ustawienia Specjalne</h2>
                  <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-rose-500/20 text-rose-500 border border-rose-500/40 rounded-full">
                    Odblokowane 🇵🇱
                  </span>
                  <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-sky-500/20 text-sky-500 border border-sky-500/30 rounded-full flex items-center gap-1">
                    <Cloud className="w-3 h-3" />
                    Firebase
                  </span>
                </div>
                <p className={`text-xs ${
                  theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                }`}>Motyw Twenty One Pilots & Tło GUI (Zapisywane w Firebase)</p>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border space-y-4 ${
              theme === 'light'
                ? 'bg-rose-50/70 border-rose-200'
                : theme === 'midnight'
                  ? 'bg-zinc-950 border-rose-500/30'
                  : 'bg-rose-500/10 border-rose-500/20'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className={`text-xs font-bold block ${
                    theme === 'light' ? 'text-slate-900' : 'text-white'
                  }`}>Motyw Twenty One Pilots</span>
                  <span className={`text-[11px] ${
                    theme === 'light' ? 'text-rose-900/80' : 'text-rose-200/80'
                  }`}>Włącza zdjęcie w tle na każdym GUI aplikacji</span>
                </div>
                <button
                  onClick={() => updateSpecialSettingsInFirebase(!topThemeEnabled, topBgImage)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                    topThemeEnabled ? 'bg-rose-600' : theme === 'light' ? 'bg-slate-300' : 'bg-slate-800'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                      topThemeEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Ready Presets */}
              <div className={`space-y-2 pt-2 border-t ${
                theme === 'light' ? 'border-rose-200' : 'border-rose-500/20'
              }`}>
                <label className={`text-xs font-bold block ${
                  theme === 'light' ? 'text-slate-800' : 'text-slate-200'
                }`}>
                  Gotowe propozycje tła (Presets):
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { name: 'Clancy Concert', url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1920&q=80' },
                    { name: 'Czerwona Scena', url: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1920&q=80' },
                    { name: 'Trench Żółto-Czarny', url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1920&q=80' },
                    { name: 'Mroczna Scena', url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1920&q=80' }
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() => {
                        updateSpecialSettingsInFirebase(true, preset.url);
                      }}
                      className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition-all text-left flex items-center justify-between cursor-pointer ${
                        topBgImage === preset.url && topThemeEnabled
                          ? 'bg-rose-600 border-rose-400 text-white shadow-md'
                          : theme === 'light'
                            ? 'bg-white border-slate-200 text-slate-800 hover:border-rose-400 hover:bg-rose-100/50'
                            : theme === 'midnight'
                              ? 'bg-black border-zinc-800 text-zinc-300 hover:border-rose-500/50 hover:text-white'
                              : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-rose-500/50 hover:text-white'
                      }`}
                    >
                      <span>{preset.name}</span>
                      {topBgImage === preset.url && topThemeEnabled && (
                        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Upload image file directly to Firebase */}
              <div className={`space-y-2 pt-3 border-t ${
                theme === 'light' ? 'border-rose-200' : 'border-rose-500/20'
              }`}>
                <label className={`text-xs font-bold block ${
                  theme === 'light' ? 'text-slate-800' : 'text-slate-200'
                }`}>
                  Wgraj zdjęcie z urządzenia do Firebase:
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="special-settings-file-input"
                    className={`flex-1 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                      theme === 'light'
                        ? 'bg-white border-rose-300 text-rose-700 hover:bg-rose-100/60'
                        : theme === 'midnight'
                          ? 'bg-black border-rose-500/40 text-rose-300 hover:bg-zinc-900'
                          : 'bg-slate-950 border-rose-500/40 text-rose-300 hover:bg-slate-800'
                    }`}
                  >
                    <Upload className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>Wybierz zdjęcie z pliku</span>
                  </label>
                  <input
                    id="special-settings-file-input"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (file.size > 2 * 1024 * 1024) {
                          alert('Zdjęcie jest za duże. Maksymalny rozmiar pliku to 2MB.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          const result = event.target?.result as string;
                          if (result) {
                            updateSpecialSettingsInFirebase(true, result);
                          }
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                </div>
              </div>

              {/* URL Input */}
              <div className={`space-y-1.5 pt-3 border-t ${
                theme === 'light' ? 'border-rose-200' : 'border-rose-500/20'
              }`}>
                <label className={`text-xs font-bold block ${
                  theme === 'light' ? 'text-slate-800' : 'text-slate-200'
                }`}>
                  Lub wklej własny link do zdjęcia (URL):
                </label>
                <input 
                  type="text"
                  value={topBgImage}
                  onChange={(e) => {
                    updateSpecialSettingsInFirebase(true, e.target.value);
                  }}
                  placeholder="Wklej link do zdjęcia (np. https://...)"
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border focus:outline-none focus:border-rose-500 ${
                    theme === 'light'
                      ? 'bg-white border-rose-300 text-slate-900 placeholder-slate-400'
                      : theme === 'midnight'
                        ? 'bg-black border-rose-500/40 text-white placeholder-zinc-500'
                        : 'bg-slate-950 border-rose-500/30 text-white placeholder-slate-500'
                  }`}
                />
                <p className={`text-[10px] mt-1 ${
                  theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                }`}>
                  Po przesłaniu pliku lub wklejeniu linku, zdjęcie natychmiast zapisuje się w chmurze Firebase i włącza na całej aplikacji.
                </p>
              </div>
            </div>

            {topBgImage && (
              <div className="space-y-1.5">
                <span className={`text-[11px] font-bold ${
                  theme === 'light' ? 'text-slate-600' : 'text-slate-400'
                }`}>Podgląd tła Twenty One Pilots (Firebase ☁️):</span>
                <div 
                  className={`w-full h-36 rounded-xl bg-cover bg-center border shadow-inner overflow-hidden relative flex items-center justify-center p-3 ${
                    theme === 'light' ? 'border-slate-300' : 'border-slate-800'
                  }`}
                  style={{ backgroundImage: `url(${topBgImage})` }}
                >
                  <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px]" />
                  <span className="relative z-10 text-xs font-bold text-white bg-slate-950/85 px-3 py-1.5 rounded-lg border border-slate-700 shadow-lg">
                    Tło wybranego zdjęcia na GUI
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowSpecialSettingsModal(false)}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-lg shadow-rose-600/30 flex items-center gap-2"
              >
                <span>Zapisz w Firebase i Zamknij</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Panel Component */}
      {showAdminPanel && !editingRegion && (
        <AdminPanel
          vehicles={allVehicles}
          stops={rawStops}
          onClose={() => {
            setShowAdminPanel(false);
            setIsAdminUnlocked(false);
            if (typeof window !== 'undefined') {
              localStorage.removeItem('albatrosova_admin_unlocked');
            }
          }}
          onLogout={() => {
            localStorage.removeItem('albatrosova_invite_code');
            setInviteCode(null);
            setIsLoginVerified(false);
            setShowAdminPanel(false);
            setIsAdminUnlocked(false);
            if (typeof window !== 'undefined') {
              localStorage.removeItem('albatrosova_admin_unlocked');
            }
          }}
          refreshInterval={refreshInterval}
          onRefreshIntervalChange={setRefreshInterval}
          onSelectStop={setSelectedStop}
          onSelectLine={setSelectedLineId}
          onSelectVehicleId={setSelectedVehicleId}
          onNavigateToMap={() => setActiveTab('map')}
          showLinesBar={showLinesBar}
          onToggleLinesBar={setShowLinesBar}
          firebasePhotos={firebasePhotos}
          vehicleInfoEmojis={vehicleInfoEmojis}
          historicVehicles={historicVehicles}
          historicButtonRanges={historicButtonRanges}
          historicButtonConstants={historicButtonConstants}
          mainButtonConfig={mainButtonConfig}
          onSaveMainButtonConfig={handleSaveMainButtonConfig}
          vehicleConfigs={vehicleConfigs}
          theme={theme}
          language={language}
          topThemeEnabled={topThemeEnabled}
          onToggleTopTheme={(val) => updateSpecialSettingsInFirebase(val !== undefined ? val : !topThemeEnabled, topBgImage)}
          topBgImage={topBgImage}
          onChangeTopBgImage={(url) => updateSpecialSettingsInFirebase(topThemeEnabled, url)}
          fbCookieBannerEnabled={fbCookieBannerEnabled}
          fbTestModeEnabled={fbTestModeEnabled}
          enableStopTimetableTestPanel={fbEnableStopTimetableTestPanel}
          customStops={customStops}
          customRoutes={customRoutes}
          dummyVehicleInfo={dummyVehicleInfo}
          onToggleEnableStopTimetableTestPanel={(val) => {
            const newVal = val !== undefined ? val : !fbEnableStopTimetableTestPanel;
            setFbEnableStopTimetableTestPanel(newVal);
            localStorage.setItem('enableStopTimetableTestPanel', String(newVal));
            try {
              const settingsRef = ref(rtdb, 'settings');
              set(settingsRef, {
                cookieBannerEnabled: fbCookieBannerEnabled,
                testModeEnabled: fbTestModeEnabled,
                enableStopTimetableTestPanel: newVal,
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
            } catch (err) {
              console.error("Failed to save enableStopTimetableTestPanel to Firebase:", err);
            }
          }}
          fbDisableShowRoute={fbDisableShowRoute}
          devMode={devMode}
          devModeEstimatedReturn={devModeEstimatedReturn}
          disableStopArrows={disableStopArrows}
          disableStopEmojis={disableStopEmojis}
          disableVehiclePopup={disableVehiclePopup}
          disableShowRoute={disableShowRoute}
          onToggleDisableShowRoute={() => setDisableShowRoute(!disableShowRoute)}
          enableOfflineShowRoute={enableOfflineShowRoute}
          onToggleEnableOfflineShowRoute={() => setEnableOfflineShowRoute(!enableOfflineShowRoute)}
          hiddenStops={hiddenStops}
          onHiddenStopsChange={updateHiddenStops}
          showAccessTrips={showAccessTrips}
          onShowAccessTripsChange={updateShowAccessTrips}
          regions={regions}
          tempVisibleRegionIds={tempVisibleRegionIds}
          onShowRegionTemporarily={handleShowRegionTemporarily}
          arrowModeEnabled={arrowModeEnabled}
          setArrowModeEnabled={setArrowModeEnabled}
          arrowModeOnlySelected={arrowModeOnlySelected}
          setArrowModeOnlySelected={setArrowModeOnlySelected}
          disableNearbyMarkers={disableNearbyMarkers}
          selectedCity={selectedCity}
          apiDiagnosticsEnabled={apiDiagnosticsEnabled}
          onToggleApiDiagnostics={handleToggleApiDiagnostics}
          onStartEditingRegion={(region) => {
            setEditingRegion(region);
            setActiveTab('map');
          }}
        />
      )}

      {/* Changelog Modal */}
      {changelogModalOpen && (
        <ChangelogModal
          isOpen={changelogModalOpen}
          onClose={() => {
            const valid = [...changelogs].filter(c => !c.isDraft);
            valid.sort((a, b) => getChangelogTimestamp(b) - getChangelogTimestamp(a));
            if (valid[0]) {
              handleMarkChangelogAsRead(valid[0].id);
            } else {
              setChangelogModalOpen(false);
            }
          }}
          changelogs={changelogs}
          language={language}
          theme={theme}
          onMarkAsRead={handleMarkChangelogAsRead}
        />
      )}

      {/* City Selection Panel Modal */}
      {cityModalOpen && (
        <div className={`fixed inset-0 backdrop-blur-md z-[10000] flex items-center justify-center p-2 sm:p-3 ${
          theme === 'light' ? 'bg-slate-900/40' : 'bg-slate-950/85'
        }`}>
          <div className={`rounded-[28px] sm:rounded-[32px] w-full max-w-md sm:max-w-lg px-3 sm:px-4 py-4 flex flex-col relative animate-fade-in select-none border transition-colors shadow-2xl ${
            theme === 'light'
              ? 'bg-white border-slate-200 text-slate-900 shadow-slate-300/60'
              : theme === 'midnight'
              ? 'bg-[#0b0e17] border-indigo-900/40 text-white shadow-black/80'
              : theme === 'gray'
              ? 'bg-zinc-900 border-zinc-800 text-white shadow-black/80'
              : 'bg-slate-900 border-slate-800 text-white shadow-black/80'
          }`}>
            
            {/* Top Bar: Close button & Language Switcher Pill */}
            <div className="flex items-center justify-between w-full mb-3">
              <button
                onClick={() => setCityModalOpen(false)}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  theme === 'light'
                    ? 'text-slate-400 hover:text-slate-900 hover:bg-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                title={dt('close')}
              >
                <X className="h-5 w-5" />
              </button>

              <div className={`flex items-center gap-1 p-1 rounded-2xl border ${
                theme === 'light'
                  ? 'bg-slate-100 border-slate-200/80'
                  : 'bg-slate-800/80 border-slate-700/80'
              }`}>
                <button
                  onClick={() => setLanguage('pl')}
                  className={`px-3 py-1 text-xs font-black rounded-xl transition-all ${
                    language === 'pl' 
                      ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                      : (theme === 'light' ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                  }`}
                >
                  PL
                </button>
                <button
                  onClick={() => setLanguage('en')}
                  className={`px-3 py-1 text-xs font-black rounded-xl transition-all ${
                    language === 'en' 
                      ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                      : (theme === 'light' ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                  }`}
                >
                  EN
                </button>
                <button
                  onClick={() => setLanguage('cs')}
                  className={`px-3 py-1 text-xs font-black rounded-xl transition-all ${
                    language === 'cs' 
                      ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                      : (theme === 'light' ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                  }`}
                >
                  CS
                </button>
              </div>
            </div>

            {/* Header Illustration & Titles with Albatrosova logo */}
            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-indigo-600 flex items-center justify-center text-white shadow-xl shadow-indigo-600/30 mb-2 relative overflow-hidden group">
                <div className="absolute -top-6 -left-6 w-16 h-16 bg-white/20 rounded-full blur-md pointer-events-none" />
                <i className="fa-solid fa-bus-simple text-3xl sm:text-4xl text-white drop-shadow-md"></i>
              </div>

              <h1 className="text-xl sm:text-2xl font-black tracking-tight bg-gradient-to-r from-indigo-500 via-indigo-600 to-rose-500 bg-clip-text text-transparent font-display">
                Albatrosova
              </h1>

              <h2 className={`text-base sm:text-lg font-black max-w-md leading-snug px-2 mt-1.5 ${
                theme === 'light' ? 'text-slate-900' : 'text-white'
              }`}>
                {dt('welcomeTitleMain')}
              </h2>
              <p className={`text-xs sm:text-sm mt-1.5 font-medium max-w-sm ${
                theme === 'light' ? 'text-slate-500' : 'text-slate-400'
              }`}>
                {dt('welcomeSubtitleMain')}
              </p>
            </div>

            {/* Country Selector Tabs (Wszystkie, Czechy, Włochy, Austria) */}
            <div className={`flex items-center gap-1 p-1 rounded-2xl border mb-3 shrink-0 ${
              theme === 'light' ? 'bg-slate-100/90 border-slate-200/90' : 'bg-slate-800/80 border-slate-700/80'
            }`}>
              <button
                type="button"
                onClick={() => setModalCountryTab('all')}
                className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                  modalCountryTab === 'all'
                    ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                    : (theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                }`}
              >
                <span>{language === 'pl' ? 'Wszystkie' : language === 'cs' ? 'Všechny' : 'All'}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalCountryTab('cz')}
                className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modalCountryTab === 'cz'
                    ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                    : (theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                }`}
              >
                <CzechFlag className="w-3.5 h-2.5 rounded-[1px] shadow-xs" />
                <span>{dt('czechia') || 'Czechy'}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalCountryTab('it')}
                className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modalCountryTab === 'it'
                    ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                    : (theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                }`}
              >
                <ItalyFlag className="w-3.5 h-2.5 rounded-[1px] shadow-xs" />
                <span>{dt('italy') || 'Włochy'}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalCountryTab('at')}
                className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modalCountryTab === 'at'
                    ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                    : (theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                }`}
              >
                <AustriaFlag className="w-3.5 h-2.5 rounded-[1px] shadow-xs" />
                <span>{dt('austria') || 'Austria'}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalCountryTab('es')}
                className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modalCountryTab === 'es'
                    ? (theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'bg-slate-700 text-white shadow-sm')
                    : (theme === 'light' ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-white')
                }`}
              >
                <SpainFlag className="w-3.5 h-2.5 rounded-[1px] shadow-xs" />
                <span>{dt('spain') || 'Hiszpania'}</span>
              </button>
            </div>

            {/* Cities Full-Width List - Foreign Cities Only */}
            <div className="flex flex-col gap-2.5 max-h-[350px] overflow-y-auto pr-1 custom-scrollbar">
              
              {/* CZECHY: Praga (PID) - Active */}
              {(modalCountryTab === 'all' || modalCountryTab === 'cz') && (
                <button
                  type="button"
                  onClick={() => handleCitySelectAttempt('Praha')}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border-2 border-red-500 hover:border-red-600 dark:border-red-500 dark:hover:border-red-400 transition-all text-left group cursor-pointer shadow-xs shadow-red-500/10 ${
                    selectedCity === 'Praha'
                      ? theme === 'light' ? 'bg-rose-50/90 shadow-sm' : 'bg-rose-950/40 shadow-sm'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90'
                        : 'bg-slate-800/70 hover:bg-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <CzechFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('praga') || 'Praga'}
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('czechia') || 'Czechy'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Pražská integrovaná doprava (PID) • DPP
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        Metro (A, B, C), Tramvaje, Trolejbusy, Autobusy miejskie i podmiejskie, Pociągi Esko
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-sm bg-emerald-600">
                      Live
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}

              {/* CZECHY: Ostrawa - Active Live */}
              {(modalCountryTab === 'all' || modalCountryTab === 'cz') && (
                <button
                  type="button"
                  onClick={() => handleCitySelectAttempt('Ostrawa')}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border-2 border-red-500 hover:border-red-600 dark:border-red-500 dark:hover:border-red-400 transition-all text-left group cursor-pointer shadow-xs shadow-red-500/10 ${
                    selectedCity === 'Ostrawa'
                      ? theme === 'light' ? 'bg-indigo-50/90 shadow-sm' : 'bg-indigo-950/40 shadow-sm'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90'
                        : 'bg-slate-800/70 hover:bg-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <CzechFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('ostrawa') || 'Ostrawa'} (Ostrava)
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('czechia') || 'Czechy'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Dopravní podnik Ostrava (DPO)
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        Tramvaje • Trolejbusy • Autobusy miejskie • Stadler Tango NF2
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
                      Live
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}

              {/* WŁOCHY: Rzym (Roma) - Active Live */}
              {(modalCountryTab === 'all' || modalCountryTab === 'it') && (
                <button
                  type="button"
                  onClick={() => handleCitySelectAttempt('Roma')}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border-2 border-red-500 hover:border-red-600 dark:border-red-500 dark:hover:border-red-400 transition-all text-left group cursor-pointer shadow-xs shadow-red-500/10 ${
                    selectedCity === 'Roma'
                      ? theme === 'light' ? 'bg-amber-50/90 shadow-sm' : 'bg-amber-950/40 shadow-sm'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90'
                        : 'bg-slate-800/70 hover:bg-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <ItalyFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('rzym') || 'Rzym'} (Roma)
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('italy') || 'Włochy'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Roma Servizi per la Mobilità • ATAC • Roma TPL
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        Metropolitana (A, B, B1, C) • Tramwaje (2, 3, 5, 8, 14, 19) • Autobusy miejskie • Filobus 74
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
                      Live
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}

              {/* WŁOCHY: Mediolan (Milano) - brak GPS, tylko czasy odjazdów */}
              {(modalCountryTab === 'all' || modalCountryTab === 'it') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCity('Milano');
                    setCityModalOpen(false);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border transition-all text-left group cursor-pointer ${
                    selectedCity === 'Milano'
                      ? 'bg-rose-500/20 border-rose-500/50 shadow-md'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90 border-slate-200/80'
                        : 'bg-slate-800/70 hover:bg-slate-700/70 border-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <ItalyFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('mediolan') || 'Mediolan'} (Milano)
                        </span>
                        <span className={`text-xs font-semibold shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('italy') || 'Włochy'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Azienda Trasporti Milanesi (ATM) • Trenord
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        Metropolitana (M1, M2, M3, M4, M5) • Tramwaje • Trolejbusy • Autobusy
                      </span>
                      <span className="text-[10px] font-bold text-amber-500 leading-tight mt-0.5">
                        {language === 'pl' ? 'Brak GPS pojazdów — pokazywane są tylko czasy odjazdów' : language === 'cs' ? 'Bez GPS vozidel — zobrazují se pouze časy odjezdů' : 'No vehicle GPS — only departure times are shown'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-sm">
                      {language === 'pl' ? 'brak GPS' : language === 'cs' ? 'bez GPS' : 'no GPS'}
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}

              {/* WŁOCHY: Bolonia (Bologna) - soon */}
              {(modalCountryTab === 'all' || modalCountryTab === 'it') && (
                <button
                  type="button"
                  onClick={() => {
                    const label = `${dt('bolonia') || 'Bolonia'} (Bologna) (${dt('italy') || 'Włochy'})`;
                    setCityToast(`${label} ${dt('comingSoonToast')}`);
                    setTimeout(() => setCityToast(null), 3000);
                  }}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border transition-all text-left group cursor-pointer ${
                    theme === 'light'
                      ? 'bg-slate-100/90 hover:bg-slate-200/90 border-slate-200/80'
                      : 'bg-slate-800/70 hover:bg-slate-700/70 border-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <ItalyFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-bold truncate ${
                          theme === 'light' ? 'text-slate-800' : 'text-slate-200'
                        }`}>
                          {dt('bolonia') || 'Bolonia'} (Bologna)
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('italy') || 'Włochy'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Trasporto Passeggeri Emilia-Romagna (TPER)
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        Sieć autobusowa miejska i podmiejska • Crealis / Trolejbusy
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {dt('wkrotce')}
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}

              {/* AUSTRIA: Wiedeń (Wiener Linien) - brak GPS, tylko czasy odjazdów */}
              {(modalCountryTab === 'all' || modalCountryTab === 'at') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCity('Wiedeń');
                    setCityModalOpen(false);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border transition-all text-left group cursor-pointer ${
                    selectedCity === 'Wiedeń'
                      ? theme === 'light' ? 'bg-rose-50/90 border-rose-200 shadow-sm' : 'bg-rose-950/40 border-rose-800/60 shadow-sm'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90 border-slate-200/80'
                        : 'bg-slate-800/70 hover:bg-slate-700/70 border-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <AustriaFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('wieden') || 'Wiedeń'} (Wien)
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('austria') || 'Austria'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Wiener Linien (data.gv.at) • VOR
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        U-Bahn (U1, U2, U3, U4, U6) • Straßenbahn (Tramwaje) • Autobusy miejskie
                      </span>
                      <span className="text-[10px] font-bold text-amber-500 leading-tight mt-0.5">
                        {language === 'pl' ? 'Brak GPS pojazdów — pokazywane są tylko czasy odjazdów' : language === 'cs' ? 'Bez GPS vozidel — zobrazují se pouze časy odjezdů' : 'No vehicle GPS — only departure times are shown'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-sm">
                      {language === 'pl' ? 'brak GPS' : language === 'cs' ? 'bez GPS' : 'no GPS'}
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}
              {/* HISZPANIA: Barcelona - pociągi GPS, autobusy AMB szacowane, TMB brak GPS */}
              {(modalCountryTab === 'all' || modalCountryTab === 'es') && (
                <button
                  type="button"
                  onClick={() => handleCitySelectAttempt('Barcelona')}
                  className={`w-full flex items-center justify-between p-3.5 sm:p-4 rounded-2xl border-2 border-sky-500 hover:border-sky-400 transition-all text-left group cursor-pointer shadow-xs shadow-sky-500/10 ${
                    selectedCity === 'Barcelona'
                      ? theme === 'light' ? 'bg-sky-50/90 shadow-sm' : 'bg-sky-950/40 shadow-sm'
                      : theme === 'light'
                        ? 'bg-slate-100/90 hover:bg-slate-200/90'
                        : 'bg-slate-800/70 hover:bg-slate-700/70'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                    <SpainFlag className="w-5 h-3.5 rounded-[2px] shadow-sm shrink-0 mt-1" />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className={`text-sm sm:text-base font-black truncate ${
                          theme === 'light' ? 'text-slate-900' : 'text-white'
                        }`}>
                          {dt('barcelona') || 'Barcelona'}
                        </span>
                        <span className={`text-xs font-medium shrink-0 ${
                          theme === 'light' ? 'text-slate-500' : 'text-slate-400'
                        }`}>
                          ({dt('spain') || 'Hiszpania'})
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        Renfe Rodalies • FGC • AMB
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal leading-tight mt-0.5">
                        {language === 'pl'
                          ? 'Pociągi Rodalies/FGC z GPS • autobusy metropolitalne AMB (pozycja szacowana)'
                          : language === 'cs'
                            ? 'Vlaky Rodalies/FGC s GPS • metropolitní autobusy AMB (odhadovaná poloha)'
                            : 'Rodalies/FGC trains with GPS • AMB metropolitan buses (estimated position)'}
                      </span>
                      <span className="text-[10px] font-bold text-amber-500 leading-tight mt-0.5">
                        {language === 'pl'
                          ? 'Autobusy/metro/tramwaje TMB: brak publicznego GPS — nie są pokazywane'
                          : language === 'cs'
                            ? 'Autobusy/metro/tramvaje TMB: bez veřejného GPS — nezobrazují se'
                            : 'TMB buses/metro/trams: no public GPS — not shown'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-600 text-white shadow-sm whitespace-nowrap">
                      {language === 'pl' ? 'GPS + szacowane' : language === 'cs' ? 'GPS + odhad' : 'GPS + estimated'}
                    </span>
                    <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors stroke-[2.5]" />
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* City Data Inaccuracy Warning Confirmation Modal (Praha, Ostrawa, Roma) */}
      {cityWarningConfirm && (
        <div className="fixed inset-0 z-[20000] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in select-none">
          <div className={`rounded-3xl p-5 sm:p-6 max-w-sm sm:max-w-md w-full border-2 border-red-500/80 shadow-2xl transition-all ${
            theme === 'light'
              ? 'bg-white text-slate-900 shadow-red-500/15'
              : theme === 'midnight'
              ? 'bg-[#0b0e17] border-red-600/80 text-white shadow-black/90'
              : 'bg-slate-900 border-red-600/80 text-white shadow-black/90'
          }`}>
            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-500 mb-3 shadow-inner">
                <AlertTriangle className="w-7 h-7 text-red-500 animate-pulse" />
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/50 mb-2">
                {cityWarningConfirm.cityName}
              </span>
              <h3 className={`text-base sm:text-lg font-black ${
                theme === 'light' ? 'text-slate-900' : 'text-white'
              }`}>
                {language === 'pl' ? 'Ostrzeżenie o danych' : (language === 'cs' ? 'Upozornění k datům' : 'Data Warning')}
              </h3>
              <p className={`text-xs sm:text-sm mt-2.5 font-medium leading-relaxed ${
                theme === 'light' ? 'text-slate-600' : 'text-slate-300'
              }`}>
                {language === 'pl'
                  ? 'Dane mogą być omylne lub nieprawdziwe. Czy chcesz kontynuować?'
                  : (language === 'cs'
                      ? 'Data mohou být nepřesná nebo nepravdivá. Chcete pokračovat?'
                      : 'The data may be inaccurate or incorrect. Do you want to continue?')}
              </p>

              <div className="flex items-center gap-2.5 w-full mt-5">
                <button
                  type="button"
                  onClick={() => setCityWarningConfirm(null)}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                    theme === 'light'
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {language === 'pl' ? 'Anuluj' : (language === 'cs' ? 'Zrušit' : 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetCity = cityWarningConfirm.city;
                    setCityWarningConfirm(null);
                    setSelectedCity(targetCity);
                    setCityModalOpen(false);
                    setSidebarOpen(false);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-red-600 hover:bg-red-700 text-white transition-colors shadow-md shadow-red-600/30 cursor-pointer"
                >
                  {language === 'pl' ? 'Kontynuuj' : (language === 'cs' ? 'Pokračovat' : 'Continue')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GPS Warning Red Banner Modal */}
      {showGpsWarning && (
        <div className="fixed bottom-16 sm:bottom-6 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto w-[calc(100%-1.5rem)] sm:w-full sm:max-w-lg bg-[#e53935] border border-red-500/50 shadow-[0_15px_40px_rgba(229,57,53,0.45)] rounded-2xl p-4 sm:p-5 z-[99999] text-white flex flex-col gap-2.5 animate-slide-up select-none">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm sm:text-base font-black tracking-wide uppercase font-sans">
              {gpsWarningTitle}
            </h3>
            <div className="text-xs font-medium leading-relaxed space-y-1 opacity-95">
              <p>
                {language === 'pl' ? 'Ostatni sygnał GPS: ' : 'Last GPS signal: '}
                <u className="underline underline-offset-2 font-mono font-bold">
                  {getMinutesAgoText(targetGpsTime, lastGpsCheckTime, language)}
                </u>
                {targetGpsTime ? `, ${formatGpsTimestamp(targetGpsTime)}` : ''}
              </p>
              <p>
                {language === 'pl' ? 'Sprawdzono: ' : 'Checked: '}
                <span className="font-mono font-bold">
                  {formatGpsTimestamp(lastGpsCheckTime)}
                </span>
              </p>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setGpsNoticeDismissed(true)}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 active:bg-white/30 border border-white/25 rounded-xl text-xs font-extrabold uppercase tracking-wider text-white transition-all cursor-pointer shadow-sm active:scale-95"
            >
              {language === 'pl' ? 'ROZUMIEM' : language === 'cs' ? 'ROZUMÍM' : 'UNDERSTOOD'}
            </button>
          </div>
        </div>
      )}

      {/* Styled Temporary City Toasts */}
      {cityToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-indigo-600/90 border border-indigo-400/30 backdrop-blur-md px-6 py-3 rounded-full text-white text-xs font-black shadow-2xl z-[100000] animate-bounce tracking-wide flex items-center gap-2">
          <i className="fa-solid fa-bus-simple text-xs animate-pulse"></i>
          {cityToast}
        </div>
      )}

      {/* Cookie Consent Banner */}
      {cookieBannerOpen && fbCookieBannerEnabled && !fbTestModeEnabled && (
        <div className={`fixed bottom-4 left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto w-[calc(100%-2rem)] sm:w-full sm:max-w-md border backdrop-blur-md shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-2xl p-5 z-[10000] flex flex-col gap-3.5 animate-slide-up ${
          theme === 'light'
            ? 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/50'
            : theme === 'midnight'
              ? 'bg-neutral-950/95 border-neutral-900 text-zinc-100 shadow-black/80'
              : theme === 'gray'
                ? 'bg-[#3b4249]/95 border-slate-600 text-slate-100 shadow-slate-950/60'
                : 'bg-slate-900/95 border-slate-800 text-slate-100'
        }`}>
          <div className="flex items-start gap-3">
            <div className={`p-2 rounded-xl mt-0.5 ${
              theme === 'light'
                ? 'bg-indigo-50 text-indigo-600'
                : theme === 'midnight'
                  ? 'bg-zinc-900 text-indigo-400'
                  : theme === 'gray'
                    ? 'bg-slate-700/50 text-indigo-300'
                    : 'bg-indigo-500/10 text-indigo-400'
            }`}>
              <Shield className="h-5 w-5" />
            </div>
            <div className="flex flex-col text-left">
              <h4 className={`text-xs font-black tracking-wider uppercase ${
                theme === 'light' ? 'text-slate-900' : theme === 'midnight' ? 'text-zinc-100' : 'text-white'
              }`}>
                {dt('cookieTitle')}
              </h4>
              <p className={`text-[11px] leading-relaxed mt-1 ${
                theme === 'light' ? 'text-slate-600' : theme === 'midnight' ? 'text-zinc-400' : theme === 'gray' ? 'text-slate-300' : 'text-slate-400'
              }`}>
                {dt('cookieDesc')}
              </p>
            </div>
          </div>
          <div className="flex gap-2.5 mt-1.5">
            <button
              onClick={() => {
                setCookie('cookie_consent', 'essential', 365);
                setCookie('cookie_type', 'essential', 365);
                localStorage.setItem('cookie_consent', 'essential');
                localStorage.setItem('cookie_type', 'essential');
                localStorage.setItem('albatrosova_cookie_consent', 'essential');
                const cleanCode = (inviteCode || localStorage.getItem('albatrosova_invite_code') || '').trim().toUpperCase();
                if (cleanCode) {
                  set(ref(rtdb, `users_data/${cleanCode}/cookie_consent`), 'essential').catch(() => {});
                  set(ref(rtdb, `users_data/${cleanCode}/cookie_type`), 'essential').catch(() => {});
                  set(ref(rtdb, `users_data/${cleanCode}/albatrosova_cookie_consent`), 'essential').catch(() => {});
                }
                setCookieBannerOpen(false);
              }}
              className={`flex-1 py-2 rounded-xl border text-[11px] font-black tracking-wide uppercase transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700'
                  : theme === 'midnight'
                    ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300'
                    : theme === 'gray'
                      ? 'bg-slate-700 border-slate-600 hover:bg-slate-600 text-slate-200'
                      : 'bg-slate-950 border-slate-800 hover:bg-slate-800 text-slate-300'
              }`}
            >
              {dt('cookieNecessary')}
            </button>
            <button
              onClick={() => {
                setCookie('cookie_consent', 'all', 365);
                setCookie('cookie_type', 'all', 365);
                localStorage.setItem('cookie_consent', 'all');
                localStorage.setItem('cookie_type', 'all');
                localStorage.setItem('albatrosova_cookie_consent', 'all');
                const cleanCode = (inviteCode || localStorage.getItem('albatrosova_invite_code') || '').trim().toUpperCase();
                if (cleanCode) {
                  set(ref(rtdb, `users_data/${cleanCode}/cookie_consent`), 'all').catch(() => {});
                  set(ref(rtdb, `users_data/${cleanCode}/cookie_type`), 'all').catch(() => {});
                  set(ref(rtdb, `users_data/${cleanCode}/albatrosova_cookie_consent`), 'all').catch(() => {});
                }
                setCookieBannerOpen(false);
              }}
              className="flex-1 py-2 rounded-xl bg-[#5d6eb3] hover:bg-indigo-500 text-[11px] font-black text-white tracking-wide uppercase shadow-lg shadow-indigo-950/20 transition-all cursor-pointer"
            >
              {dt('cookieAcceptAll')}
            </button>
          </div>
        </div>
      )}

      {/* Revoke Invitation Code Popup Modal */}
      {revokeInviteModalOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl flex flex-col gap-4 animate-scale-up ${
            theme === 'light'
              ? 'bg-white border-slate-200 text-slate-800'
              : theme === 'midnight'
                ? 'bg-neutral-950 border-neutral-800 text-zinc-100'
                : theme === 'gray'
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-white'
          }`}>
            <div className="flex items-center gap-3 text-rose-500">
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <i className="fa-solid fa-arrow-rotate-left text-xl"></i>
              </div>
              <div>
                <h3 className="text-base font-black tracking-tight">
                  {language === 'cs' ? 'Zrušit kód pozvánky?' : language === 'pl' ? 'Cofnąć kod zaproszenia?' : 'Revoke invitation code?'}
                </h3>
                <p className="text-xs opacity-70 font-semibold">
                  {language === 'cs' ? 'Bezpečnostní akce' : language === 'pl' ? 'Weryfikacja dostępności' : 'Access verification'}
                </p>
              </div>
            </div>

            <div className="text-xs leading-relaxed opacity-90 space-y-2">
              <p>
                {language === 'cs'
                  ? 'Opravdu chcete zrušit svůj osobní kód pozvánky? Budete odhlášeni a vráceni na přihlašovací obrazovku.'
                  : language === 'pl'
                    ? 'Czy na pewno chcesz cofnąć swój kod zaproszenia? Zostaniesz wylogowany i powrócisz do ekranu logowania z kodem.'
                    : 'Are you sure you want to revoke your invitation code? You will be logged out and returned to the invitation code screen.'}
              </p>
              {inviteCode && (
                <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 flex items-center justify-between font-mono text-xs">
                  <span className="opacity-60">{language === 'pl' ? 'Twój obecny kod:' : 'Your current code:'}</span>
                  <span className="font-extrabold text-indigo-400">{inviteCode}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRevokeInviteModalOpen(false)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
              >
                {language === 'cs' ? 'Zrušit' : language === 'pl' ? 'Anuluj' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRevokeInvite}
                className="px-4 py-2.5 rounded-xl text-xs font-black text-white bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-600/20 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
              >
                <i className="fa-solid fa-trash-can text-xs"></i>
                {language === 'cs' ? 'Ano, zrušit kód' : language === 'pl' ? 'Tak, cofnij kod' : 'Yes, revoke code'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Notifications Full-Page Portal View */}
      {showLiveNotificationsModal && (
        <div className="fixed inset-0 z-[90000] bg-slate-950 text-slate-100 flex flex-col overflow-y-auto animate-in fade-in duration-200">
          
          {/* Top-Left Hamburger Menu Button (3 lines) ONLY */}
          <div className="fixed top-4 left-4 z-[90010]">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-3 rounded-2xl bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white transition-all cursor-pointer flex items-center justify-center border border-slate-700/80 shadow-2xl backdrop-blur-md active:scale-95 group"
              title={language === 'cs' ? 'Otevřít postranní nabídku' : language === 'en' ? 'Open sidebar menu' : 'Otwórz menu boczne'}
            >
              <Menu className="w-6 h-6 group-hover:scale-105 transition-transform" />
            </button>
          </div>

          {/* Main Full-Page Content Area */}
          <div className="flex-1 w-full min-h-[calc(100vh-56px)] bg-slate-950 relative flex items-center justify-center p-3 sm:p-6 md:p-8 overflow-y-auto">
            {/* Background Effects */}
            <GlowingPipesBackground />
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/20 via-slate-950/80 to-slate-950 pointer-events-none z-0" />

            {loggedTelegramChatId ? (
              <div className="relative z-10 w-full max-w-6xl my-auto py-4">
                <TelegramUserPortal
                  chatId={loggedTelegramChatId}
                  language={language}
                  onLogout={handleTelegramLogout}
                  onOpenAdmin={() => {
                    setShowLiveNotificationsModal(false);
                    setIsAdminUnlocked(true);
                  }}
                />
              </div>
            ) : (
            /* Central White/Light Styled Card */
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="relative z-10 max-w-xl w-full p-6 sm:p-8 rounded-[32px] bg-white text-slate-900 border border-slate-200/90 shadow-2xl shadow-indigo-900/20 flex flex-col items-center text-center space-y-5 my-auto"
            >
              {/* Logo / Icon */}
              <div className="w-20 h-20 rounded-3xl bg-indigo-600 flex items-center justify-center text-white shadow-xl shadow-indigo-500/30 shrink-0 relative overflow-hidden">
                <i className="fa-solid fa-bus-simple text-4xl"></i>
              </div>

              {/* Title Header */}
              <div className="space-y-1">
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-indigo-500 to-rose-500 bg-clip-text text-transparent">
                  Albatrosowa
                </h1>
                <p className="text-[11px] sm:text-xs font-black tracking-wider text-indigo-600 uppercase">
                  {language === 'cs'
                    ? 'SYSTÉM MONITOROVÁNÍ MEZINÁRODNÍ MĚSTSKÉ DOPRAVY'
                    : language === 'en'
                    ? 'INTERNATIONAL TRANSIT MONITORING SYSTEM'
                    : 'MIĘDZYNARODOWY SYSTEM MONITOROWANIA KOMUNIKACJI MIEJSKIEJ'}
                </p>
              </div>

              {/* Tab Selector: Telegram Bot vs Discord Webhook */}
              <div className="w-full p-1.5 rounded-2xl bg-slate-100 border border-slate-200/80 grid grid-cols-2 gap-1 max-w-md mx-auto">
                <button
                  type="button"
                  onClick={() => setLiveNotifPlatform('telegram')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    liveNotifPlatform === 'telegram'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <span>🧩 TELEGRAM BOT</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLiveNotifPlatform('discord')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    liveNotifPlatform === 'discord'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <span>🎮 DISCORD WEBHOOK</span>
                </button>
              </div>

              {/* Welcome Description */}
              <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed max-w-md">
                {liveNotifPlatform === 'telegram' ? (
                  language === 'cs' ? (
                    <>
                      Vítejte! V tomto panelu můžete změnit nastavení sledování podle <strong className="text-slate-900 font-bold">Chat ID</strong> nebo <strong className="text-slate-900 font-bold">Secret Code</strong> odeslaného v zprávě Telegram. Pro spuštění bota s oznámeními navštivte{' '}
                      <a
                        href="https://web.telegram.org/k/#@Scndg3nbot"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:text-indigo-700 font-bold underline cursor-pointer inline-flex items-center gap-0.5"
                      >
                        https://web.telegram.org/k/#@Scndg3nbot
                      </a>{' '}
                      a zadejte <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-slate-900 border border-slate-200 text-[11px] me-0.5">/start</code>.
                    </>
                  ) : language === 'en' ? (
                    <>
                      Welcome! In this panel you can change tracking settings by <strong className="text-slate-900 font-bold">Chat ID</strong> or <strong className="text-slate-900 font-bold">Secret Code</strong> sent in a Telegram message. To launch the notification bot, go to{' '}
                      <a
                        href="https://web.telegram.org/k/#@Scndg3nbot"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:text-indigo-700 font-bold underline cursor-pointer inline-flex items-center gap-0.5"
                      >
                        https://web.telegram.org/k/#@Scndg3nbot
                      </a>{' '}
                      and enter <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-slate-900 border border-slate-200 text-[11px] me-0.5">/start</code>.
                    </>
                  ) : (
                    <>
                      Witaj! W tym panelu możesz zmienić ustawienia śledzenia po <strong className="text-slate-900 font-bold">Chat ID</strong> lub <strong className="text-slate-900 font-bold">Secret Code</strong> wysłanym w wiadomości Telegram. Aby odpalić bota z powiadomieniami należy wejść na{' '}
                      <a
                        href="https://web.telegram.org/k/#@Scndg3nbot"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:text-indigo-700 font-bold underline cursor-pointer inline-flex items-center gap-0.5"
                      >
                        https://web.telegram.org/k/#@Scndg3nbot
                      </a>{' '}
                      i wpisać <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono font-bold text-slate-900 border border-slate-200 text-[11px] me-0.5">/start</code>.
                    </>
                  )
                ) : (
                  language === 'cs' ? (
                    'Vítejte! V tomto panelu můžete propojit živá oznámení s kanálem Discord pomocí Webhook URL. Každé upozornění na zpoždění nebo nové vozidlo bude automaticky přesměrováno.'
                  ) : language === 'en' ? (
                    'Welcome! In this panel you can connect live notifications to a Discord channel using a Webhook URL. Every delay or new vehicle alert will be automatically forwarded.'
                  ) : (
                    'Witaj! W tym panelu możesz połączyć powiadomienia na żywo z kanałem Discord za pomocą Webhook URL. Każdy alert o opóźnieniu lub nowym pojeździe zostanie automatycznie przesłany.'
                  )
                )}
              </p>

              {/* Information Box */}
              <div className="w-full p-4 rounded-2xl bg-indigo-50/90 border border-indigo-200/80 text-left space-y-2 text-slate-800">
                <div className="flex items-center gap-2 text-indigo-700 font-black text-xs">
                  <span className="p-1 rounded-lg bg-indigo-100 text-indigo-600">
                    <Info className="w-4 h-4 stroke-[2.5]" />
                  </span>
                  <span>
                    {liveNotifPlatform === 'telegram'
                      ? language === 'cs'
                        ? '📌 Jak aktivovat Telegram bota?'
                        : language === 'en'
                        ? '📌 How to activate the Telegram bot?'
                        : '📌 Jak aktywować bota Telegram?'
                      : language === 'cs'
                      ? '📌 Jak nakonfigurovat Discord Webhook?'
                      : language === 'en'
                      ? '📌 How to configure Discord Webhook?'
                      : '📌 Jak skonfigurować Webhook Discord?'}
                  </span>
                </div>
                {liveNotifPlatform === 'telegram' ? (
                  <ol className="text-xs space-y-1.5 text-slate-700 pl-1">
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">1.</span>
                      <span>
                        {language === 'cs' ? 'Otevřete chat bota:' : language === 'en' ? 'Open bot chat:' : 'Otwórz czat bota:'}{' '}
                        <a
                          href="https://web.telegram.org/k/#@Scndg3nbot"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-600 hover:text-indigo-800 font-bold underline"
                        >
                          web.telegram.org/k/#@Scndg3nbot
                        </a>
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">2.</span>
                      <span>
                        {language === 'cs' ? 'Odešlete příkaz' : language === 'en' ? 'Send command' : 'Wyślij komendę'}{' '}
                        <code className="bg-white px-2 py-0.5 rounded font-mono font-bold text-slate-900 border border-indigo-200 shadow-xs text-[11px]">/start</code>.
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">3.</span>
                      <span>
                        {language === 'cs'
                          ? 'Bot získá vaše Chat ID nebo pošle Secret Code – uloží jej automaticky!'
                          : language === 'en'
                          ? 'Bot will get your Chat ID or send a Secret Code – saves automatically!'
                          : 'Bot pobierze Twój Chat ID lub wyśle Secret Code – zapisze go w bazie automatycznie!'}
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="text-xs space-y-1.5 text-slate-700 pl-1">
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">1.</span>
                      <span>
                        {language === 'cs' ? 'Otevřete nastavení svého kanálu Discord.' : language === 'en' ? 'Open your Discord channel settings.' : 'Otwórz ustawienia swojego kanału Discord.'}
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">2.</span>
                      <span>
                        {language === 'cs' ? 'Přejděte na Integrace -> Webhooky a vytvořte nový Webhook.' : language === 'en' ? 'Go to Integrations -> Webhooks and create a new Webhook.' : 'Przejdź do zakładki Integracje -> Webhooki i utwórz nowy Webhook.'}
                      </span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <span className="font-bold text-indigo-600">3.</span>
                      <span>
                        {language === 'cs' ? 'Zkopírujte adresu Webhook URL a vložte ji do pole níže.' : language === 'en' ? 'Copy the Webhook URL address and paste it in the field below.' : 'Skopiuj adres Webhook URL i wklej go w poniższym polu.'}
                      </span>
                    </li>
                  </ol>
                )}
              </div>

              {/* Input Section */}
              <div className="w-full space-y-3">
                <div className="space-y-1 text-center">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 block">
                    {liveNotifPlatform === 'telegram'
                      ? language === 'cs'
                        ? 'TELEGRAM CHAT ID (VYŽADOVÁNO)'
                        : language === 'en'
                        ? 'TELEGRAM CHAT ID (REQUIRED)'
                        : 'TELEGRAM CHAT ID (WYMAGANY)'
                      : language === 'cs'
                      ? 'DISCORD WEBHOOK URL (VYŽADOVÁNO)'
                      : language === 'en'
                      ? 'DISCORD WEBHOOK URL (REQUIRED)'
                      : 'DISCORD WEBHOOK URL (WYMAGANY)'}
                  </label>
                  <input
                    type="text"
                    value={liveNotifPlatform === 'telegram' ? telegramChatIdInput : discordWebhookInput}
                    onFocus={() => {
                      if (liveNotifPlatform === 'discord') {
                        isEditingDiscordWebhookRef.current = true;
                      }
                    }}
                    onChange={(e) => {
                      if (liveNotifPlatform === 'telegram') {
                        setTelegramChatIdInput(e.target.value);
                      } else {
                        isEditingDiscordWebhookRef.current = true;
                        setDiscordWebhookInput(e.target.value);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (liveNotifPlatform === 'telegram' && telegramChatIdInput.trim()) {
                          handleTelegramLogin(telegramChatIdInput);
                        }
                      }
                    }}
                    placeholder={
                      liveNotifPlatform === 'telegram'
                        ? language === 'cs'
                          ? 'ZADAJTE CHAT ID (NAPŘ. 123456789)'
                          : language === 'en'
                          ? 'ENTER CHAT ID (E.G. 123456789)'
                          : 'WPISZ CHAT ID (NP. 123456789)'
                        : language === 'cs'
                        ? 'VLOŽTE DISCORD WEBHOOK URL'
                        : language === 'en'
                        ? 'PASTE DISCORD WEBHOOK URL'
                        : 'WKLEJ DISCORD WEBHOOK URL'
                    }
                    className="w-full py-3.5 px-4 rounded-2xl bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white text-slate-900 font-mono text-center font-bold text-sm tracking-wider uppercase focus:outline-none transition-all placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal placeholder:normal-case shadow-inner"
                  />
                </div>

                {telegramLoginError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center animate-fade-in">
                    ⚠️ {telegramLoginError}
                  </div>
                )}

                {/* Primary CTA Button */}
                <button
                  type="button"
                  onClick={() => {
                    if (liveNotifPlatform === 'telegram') {
                      if (telegramChatIdInput.trim()) {
                        handleTelegramLogin(telegramChatIdInput);
                      } else {
                        alert(
                          language === 'cs'
                            ? 'Zadejte prosím Chat ID nebo Secret Code!'
                            : language === 'en'
                            ? 'Please enter a Chat ID or Secret Code!'
                            : 'Proszę wpisać Chat ID lub Secret Code!'
                        );
                      }
                    } else if (discordWebhookInput.trim()) {
                      const cleanHook = discordWebhookInput.trim();
                      set(ref(telegramRtdb, `live_notifications/discord_webhook`), {
                        url: cleanHook,
                        updatedAt: Date.now(),
                        platform: 'discord'
                      }).catch(err => console.error('Error saving Discord Webhook to Firebase 3:', err));
                      localStorage.setItem('albatrosova_discord_webhook', cleanHook);
                      isEditingDiscordWebhookRef.current = false;
                      alert(
                        language === 'cs'
                          ? 'Webhook URL pro Discord byl uložen do Firebase 3!'
                          : language === 'en'
                          ? 'Discord Webhook URL saved to Firebase 3!'
                          : 'URL Webhooka Discord został zapisany w bazie Firebase 3!'
                      );
                    }
                  }}
                  className="w-full py-4 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-indigo-600/30 cursor-pointer active:scale-98 transition-all"
                >
                  <span>
                    {language === 'cs' ? 'VSTOUPIT DO PANELU' : language === 'en' ? 'ENTER PANEL' : 'WEJDŹ DO PANELU'}
                  </span>
                  <ChevronRight className="w-5 h-5 stroke-[3]" />
                </button>
              </div>

              {/* Bottom Footer Section with Divider and Flags PL, EN, CS */}
              <div className="w-full pt-4 border-t border-slate-200/80 flex flex-col items-center gap-3 text-xs text-slate-500 font-semibold">
                
                {/* Horizontal divider line as requested */}
                <div className="w-full h-px bg-slate-200/80" />

                {/* Language Selector with Vector Flags */}
                <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setLanguage('pl')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 ${
                      language === 'pl' ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <PolandFlag className="w-4 h-2.5 rounded-2xs shadow-2xs shrink-0" />
                    <span>PL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 ${
                      language === 'en' ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <UKFlag className="w-4 h-2.5 rounded-2xs shadow-2xs shrink-0" />
                    <span>EN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('cs')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 ${
                      language === 'cs' ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <CzechFlag className="w-4 h-2.5 rounded-2xs shadow-2xs shrink-0" />
                    <span>CS</span>
                  </button>
                </div>
              </div>
            </motion.div>
            )}
          </div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      <PrivacyPolicyModal
        isOpen={privacyPolicyModalOpen}
        onClose={() => setPrivacyPolicyModalOpen(false)}
        language={language}
        isLight={theme === 'light'}
      />

      {/* Shapes Debug Overlay Console */}
      <ShapesDebugOverlay />

    </div>
  );
}
