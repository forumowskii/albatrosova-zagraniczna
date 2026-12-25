/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect, useRef } from 'react';
import { LINES, TransitStop, Vehicle, getLinesForStop, formatLineName, shouldDisplayStopCode, normalizeLineId } from '../data/transitData';
import { shapeDebug } from '../utils/shapeDebug';
import { getDelayColorHex, getVehicleConfig } from './LiveMap';
import { getStopObject, getStopName } from '../utils/stopUtils';
import { 
  Search, 
  MapPin, 
  Bus, 
  Clock, 
  Calendar, 
  AlertTriangle, 
  ArrowRight, 
  CheckCircle2, 
  Menu, 
  ArrowLeft, 
  X, 
  ChevronDown, 
  RefreshCw, 
  Info, 
  Moon, 
  Eye, 
  EyeOff,
  ChevronRight,
  Sparkles,
  HelpCircle,
  Lock,
  GripHorizontal,
  Train,
  TramFront,
  Ship,
  GraduationCap,
  Star,
  ArrowUpRight,
  Code,
  Terminal,
  Database
} from 'lucide-react';
import { patchLeaflet } from '../utils/leafletPatch';
patchLeaflet();

import L from 'leaflet';
type CustomDummyStop = any;
type CustomDummyRoute = any;

patchLeaflet();

const PulsingHandIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg 
    className={`${className} text-red-500 animate-pulse shrink-0 fill-current`} 
    viewBox="0 0 24 24" 
    style={{ color: '#ef4444' }}
  >
    <title>Przystanek na żądanie</title>
    <path d="M23 17c0 3.31-2.69 6-6 6v-1.5c2.48 0 4.5-2.02 4.5-4.5zM1 7c0-3.31 2.69-6 6-6v1.5C4.52 2.5 2.5 4.52 2.5 7zm7.01-2.68-4.6 4.6c-3.22 3.22-3.22 8.45 0 11.67s8.45 3.22 11.67 0l7.07-7.07c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-4.42 4.42-.71-.71 6.54-6.54c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-5.83 5.83-.71-.71 6.89-6.89c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-6.89 6.89-.69-.7 5.48-5.48c.49-.49.49-1.28 0-1.77s-1.28-.49-1.77 0l-7.62 7.62c1.22 1.57 1.11 3.84-.33 5.28l-.71-.71c1.17-1.17 1.17-3.07 0-4.24l-.35-.35 4.07-4.07c.49-.49.49-1.28 0-1.77-.5-.48-1.29-.48-1.78.01" />
  </svg>
);

const isStopOnDemand = (stop: any, lineName?: string, stopsDict?: Record<string, any>) => {
  if (!stop) return false;
  const stopIdStr = stop.id ? String(stop.id) : '';
  const resolvedStop = getStopObject(stopIdStr, stopsDict) || stop;

  if (lineName && typeof lineName === 'string') {
    const trimmedLine = lineName.trim().toUpperCase();
    if (trimmedLine.startsWith('N')) {
      const name = String(resolvedStop.name || stop.name || '').toLowerCase();
      const isKeyHub = name.includes('hlavní nádraží') || name.includes('termini') || name.includes('hauptbahnhof') || name.includes('centrale') || name.includes('pętla');
      if (!isKeyHub) {
        return true;
      }
    }
  }
  if (resolvedStop.onDemand === true || resolvedStop.onDemand === 1 || resolvedStop.onDemand === '1' ||
      stop.onDemand === true || stop.onDemand === 1 || stop.onDemand === '1') return true;
  const name = String(resolvedStop.name || stop.name || '').toLowerCase();
  return name.includes('żądanie') || 
         name.includes('n/ż') || 
         name.includes('nż') || 
         name.includes('(nż)') || 
         name.includes('na żądanie') || 
         name.includes('na zadanie');
};

const normalizeHeadsign = (str: string) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

interface SchedulesProps {
  vehicles: Vehicle[];
  stops: Record<string, TransitStop>;
  onSelectStop: (stop: TransitStop) => void;
  selectedStop: TransitStop | null;
  onNavigateToMap: () => void;
  onToggleSidebar?: () => void;
  mode?: 'new' | 'old';
  theme?: 'light' | 'dark' | 'midnight' | 'gray' | 'amoled';
  language?: 'pl' | 'en' | 'cs';
  hideSchedulesLiveVehicles?: boolean;
  hideArrivalsAtTerminalStops?: boolean;
  onHideArrivalsAtTerminalStopsChange?: (val: boolean) => void;
  linesLoaded?: number;
  isAdminUnlocked?: boolean;
  selectedCity?: string;
  customTramColor?: string;
  customBusColor?: string;
  customNightColor?: string;
  customSeasonalColor?: string;
  colorMarkersByDelay?: boolean;
  invertedPunctuality?: boolean;
  vehicleConfigs?: Record<string, any>;
  customStops?: Record<string, CustomDummyStop>;
  customRoutes?: Record<string, CustomDummyRoute>;
  dummyBrigadeControls?: Record<string, any>;
  apiDiagnosticsEnabled?: boolean;
  onToggleApiDiagnostics?: (val?: boolean) => void;
}

// Fallback stops completely removed as requested

function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaPhi = (lat2 - lat1) * Math.PI / 180;
  const deltaLambda = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function isSameTerminal(dirStr: string, stopStr: string): boolean {
  if (!dirStr || !stopStr) return false;

  const norm = (str: string) => {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/pętla|petla|dworzec|dwr|stacja|lotnisko|port|baza|zajezd|nádraží|bahnhof|stazione/g, '')
      .replace(/[^a-z]/g, '')
      .trim();
  };

  const normDir = norm(dirStr);
  const normStop = norm(stopStr);

  if (!normDir || !normStop) return false;

  if (normDir === normStop) return true;
  if (normDir.includes(normStop) || normStop.includes(normDir)) return true;

  return false;
}

function stripDuplicatedOrigin(origin: string, destination: string): string {
  if (!origin || !destination) return destination;
  
  const oClean = origin.toLowerCase().trim();
  let dClean = destination.trim();
  
  const separators = [' - ', ' — ', ' – ', ' -', '- ', '-', ' → ', ' / ', '/'];
  for (const sep of separators) {
    if (dClean.includes(sep)) {
      const parts = dClean.split(sep).map(p => p.trim());
      if (parts.length >= 2) {
        const firstPart = parts[0];
        const secondPart = parts.slice(1).join(' - ').trim();
        
        const fClean = firstPart.toLowerCase();
        const sClean = secondPart.toLowerCase();
        
        if (fClean === oClean || fClean.includes(oClean) || oClean.includes(fClean)) {
          return secondPart;
        }
        if (sClean === oClean || sClean.includes(oClean) || oClean.includes(sClean)) {
          return firstPart;
        }
      }
    }
  }
  return dClean;
}

function cleanAndFormatHeadsign(name: string): string {
  if (!name) return '';
  let cleaned = name.trim();

  // 0. Strip "Kierunek:", "Kierunek", "Kier.:", "Kier." prefix if present
  cleaned = cleaned.replace(/^(kierunek|kier\.|kier)\s*:?\s*/gi, '');

  // 1. Remove uppercase prefix words like REMONT, JARMARK, OBJAZD, CMENTARZ, TRASA, RESTRYKCJA, TYMCZASOWA
  const pattern = /^(REMONT|JARMARK|OBJAZD|CMENTARZ|TRASA|RESTRYKCJA|TYMCZASOWA|LINIA|PRZEZ)\b\s*/gi;
  cleaned = cleaned.replace(pattern, '');
  
  // 2. Convert ALL CAPS strings to Title Case, or capitalize words nicely
  // If a string is mostly uppercase (e.g. "LAWENDOWE WZGÓRZE"), we format it as Title Case
  const isAllCaps = !/[a-z]/.test(cleaned);
  if (isAllCaps) {
    cleaned = cleaned.toLowerCase().split(' ').map(word => {
      if (word.length === 0) return '';
      // Capitalize first letter, support Polish diacritics
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
  }

  // Double-check if we still have any uppercase prefix word or Kierunek after title-casing
  // e.g. "Remont Jelitkowo" -> "Jelitkowo"
  cleaned = cleaned.replace(/^(Remont|Jarmark|Objazd|Cmentarz|Trasa|Restrykcja|Tymczasowa|Linia|Przez|Kierunek|Kier\.|Kier)\s*:?\s*/gi, '');

  // 3. Strip trailing post numbers (e.g. " 02", " 01", " (02)", "- 02") while preserving Polish characters
  cleaned = cleaned.replace(/\s*[\(\-]?\s*\d{1,2}\s*[\)]?\s*$/, '');
  cleaned = cleaned.replace(/\s*[\(\-]$/, '').trim();

  return cleaned.trim();
}

const isNightLine = (name: string): boolean => {
  if (!name) return false;
  const clean = name.trim().toUpperCase();
  return clean.startsWith('N') || /^4\d{2}$/.test(clean);
};

const getDestinationSuffix = (lineName: string, destination: string, stopCode: string = '') => {
  let abbr = '---';
  if (destination) {
    const cleanDest = destination.toUpperCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/Ł/g, 'L').replace(/[^A-Z ]/g, ' ').trim();
    const words = cleanDest.split(' ').filter(Boolean);
    if (words.length >= 2) {
      abbr = (words[0].substring(0, 2) + words[1].substring(0, 1)).substring(0, 3);
    } else if (words.length === 1) {
      abbr = words[0].substring(0, 3);
    }
  }
  if (!stopCode || stopCode === '-') {
    return `(${abbr}/${lineName}/-)`;
  }
  return `(${abbr}/${lineName}-${stopCode})`;
};

const pragueCategories = [
  {
    id: 'prague-metro',
    labelPl: 'Metro',
    labelEn: 'Metro',
    labelCs: 'Metro',
    icon: Train,
    color: 'bg-emerald-600',
    borderColor: 'border-emerald-500/30'
  },
  {
    id: 'prague-trams',
    labelPl: 'Tramwaje',
    labelEn: 'Trams',
    labelCs: 'Tramvaje',
    icon: TramFront,
    color: 'bg-rose-600',
    borderColor: 'border-rose-500/30'
  },
  {
    id: 'prague-buses-city',
    labelPl: 'Autobusy miejskie',
    labelEn: 'City Buses',
    labelCs: 'Městské autobusy',
    icon: Bus,
    color: 'bg-blue-600',
    borderColor: 'border-blue-500/30'
  },
  {
    id: 'prague-buses-suburban',
    labelPl: 'Autobusy podmiejskie',
    labelEn: 'Suburban Buses',
    labelCs: 'Příměstské autobusy',
    icon: Bus,
    color: 'bg-indigo-600',
    borderColor: 'border-indigo-500/30'
  },
  {
    id: 'prague-trolleybuses',
    labelPl: 'Trolejbusy',
    labelEn: 'Trolleybuses',
    labelCs: 'Trolejbusy',
    icon: TramFront,
    color: 'bg-sky-600',
    borderColor: 'border-sky-500/30'
  },
  {
    id: 'prague-trains',
    labelPl: 'Pociągi',
    labelEn: 'Trains',
    labelCs: 'Vlaky',
    icon: Train,
    color: 'bg-cyan-600',
    borderColor: 'border-cyan-500/30'
  },
  {
    id: 'prague-funicular',
    labelPl: 'Funicular (Wyciąg linowy)',
    labelEn: 'Funicular',
    labelCs: 'Lanová dráha',
    icon: ArrowUpRight,
    color: 'bg-teal-600',
    borderColor: 'border-teal-500/30'
  },
  {
    id: 'prague-ferries',
    labelPl: 'Ferries (Promy)',
    labelEn: 'Ferries',
    labelCs: 'Přívozy',
    icon: Ship,
    color: 'bg-teal-500',
    borderColor: 'border-teal-400/30'
  },
  {
    id: 'prague-night',
    labelPl: 'Transport nocny',
    labelEn: 'Night Transport',
    labelCs: 'Noční doprava',
    icon: Moon,
    color: 'bg-slate-800',
    borderColor: 'border-slate-700/30'
  },
  {
    id: 'prague-replacement',
    labelPl: 'Transport zastępczy',
    labelEn: 'Replacement Transport',
    labelCs: 'Náhradní doprava',
    icon: RefreshCw,
    color: 'bg-orange-600',
    borderColor: 'border-orange-500/30'
  },
  {
    id: 'prague-school',
    labelPl: 'Linie szkolne',
    labelEn: 'School Lines',
    labelCs: 'Školní linky',
    icon: GraduationCap,
    color: 'bg-violet-600',
    borderColor: 'border-violet-500/30'
  },
  {
    id: 'prague-special',
    labelPl: 'Linie specjalne',
    labelEn: 'Special Lines',
    labelCs: 'Zvláštní linky',
    icon: Star,
    color: 'bg-amber-600',
    borderColor: 'border-amber-500/30'
  }
];

const PRAGUE_FALLBACK_ROUTES = [
  // 1. Metro
  { id: 'PID_A', name: 'A', title: 'Nemocnice Motol - Depo Hostivař', color: '#00A562', type: 'metro', category: 'metro' },
  { id: 'PID_B', name: 'B', title: 'Zličín - Černý Most', color: '#F8B322', type: 'metro', category: 'metro' },
  { id: 'PID_C', name: 'C', title: 'Háje - Letňany', color: '#CF003D', type: 'metro', category: 'metro' },

  // 2. Trams
  { id: 'PID_1', name: '1', title: 'Sídliště Petřiny - Spojovací', color: '#C41230', type: 'tram', category: 'tramwaj' },
  { id: 'PID_9', name: '9', title: 'Sídliště Řepy - Spojovací', color: '#C41230', type: 'tram', category: 'tramwaj' },
  { id: 'PID_17', name: '17', title: 'Vozovna Kobylisy - Levského', color: '#C41230', type: 'tram', category: 'tramwaj' },
  { id: 'PID_22', name: '22', title: 'Bílá Hora - Nádraží Hostivař', color: '#C41230', type: 'tram', category: 'tramwaj' },
  { id: 'PID_26', name: '26', title: 'Dědina - Nádraží Hostivař', color: '#C41230', type: 'tram', category: 'tramwaj' },

  // 3. Trolleybuses
  { id: 'PID_58', name: '58', title: 'Palmovka - Čakovice', color: '#0284C7', type: 'trolleybus', category: 'trolejbus' },
  { id: 'PID_59', name: '59', title: 'Nádraží Veleslavín - Letiště Václava Havla', color: '#0284C7', type: 'trolleybus', category: 'trolejbus' },

  // 4. City Buses
  { id: 'PID_100', name: '100', title: 'Zličín - Letiště Václava Havla', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_118', name: '118', title: 'Smíchovské nádraží - Sídliště Spořilov', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_125', name: '125', title: 'Skalka - Háje', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_137', name: '137', title: 'Na Knížecí - U Waltrovky', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_177', name: '177', title: 'Poliklinika Mazurská - Chodov', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_191', name: '191', title: 'Na Knížecí - Ciolkovského - Letiště', color: '#2563EB', type: 'bus', category: 'autobus' },
  { id: 'PID_207', name: '207', title: 'Staroměstská - Ohrada', color: '#2563EB', type: 'bus', category: 'autobus' },

  // 5. Suburban Buses
  { id: 'PID_300', name: '300', title: 'Nádraží Veleslavín - Kladno, Rozdělov', color: '#4F46E5', type: 'bus', category: 'autobus', isRegional: true },
  { id: 'PID_343', name: '343', title: 'Nádraží Klánovice - Horoušany, Horoušánky', color: '#4F46E5', type: 'bus', category: 'autobus', isRegional: true },
  { id: 'PID_351', name: '351', title: 'Letňany - Libeznice - Neratovice', color: '#4F46E5', type: 'bus', category: 'autobus', isRegional: true },
  { id: 'PID_385', name: '385', title: 'Opatov - Říčany - Louňovice', color: '#4F46E5', type: 'bus', category: 'autobus', isRegional: true },
  { id: 'PID_414', name: '414', title: 'Zličín - Jeneč, Lidická', color: '#4F46E5', type: 'bus', category: 'autobus', isRegional: true },

  // 6. Trains
  { id: 'PID_S1', name: 'S1', title: 'Praha Masarykovo nádr. - Kolín', color: '#06B6D4', type: 'train', category: 'kolej' },
  { id: 'PID_S2', name: 'S2', title: 'Praha Masarykovo nádr. - Nymburk - Kolín', color: '#06B6D4', type: 'train', category: 'kolej' },
  { id: 'PID_S3', name: 'S3', title: 'Praha hl. n. - Všetaty - Mladá Boleslav', color: '#06B6D4', type: 'train', category: 'kolej' },
  { id: 'PID_S7', name: 'S7', title: 'Český Brod - Praha hl. n. - Beroun', color: '#06B6D4', type: 'train', category: 'kolej' },
  { id: 'PID_S9', name: 'S9', title: 'Lysá nad Labem - Praha hl. n. - Benešov u Prahy', color: '#06B6D4', type: 'train', category: 'kolej' },

  // 7. Funicular
  { id: 'PID_LD', name: 'LD', title: 'Újezd - Petřín (Lanová dráha)', color: '#0D9488', type: 'funicular', category: 'funicular' },

  // 8. Ferries
  { id: 'PID_P1', name: 'P1', title: 'Sedlec - Zámky', color: '#14B8A6', type: 'ferry', category: 'prom' },
  { id: 'PID_P2', name: 'P2', title: 'Podbaba - Podhoří', color: '#14B8A6', type: 'ferry', category: 'prom' },
  { id: 'PID_P3', name: 'P3', title: 'Lihovar - Veslařský ostrov', color: '#14B8A6', type: 'ferry', category: 'prom' },
  { id: 'PID_P5', name: 'P5', title: 'Císařská louka - Výtoň', color: '#14B8A6', type: 'ferry', category: 'prom' },

  // 9. Night Transport
  { id: 'PID_91', name: '91', title: 'Divoká Šárka - Nádraží Strašnice (Noční tramvaj)', color: '#1E293B', type: 'tram', category: 'tramwaj', isNight: true },
  { id: 'PID_95', name: '95', title: 'Vozovna Kobylisy - Ústřední dílny DP (Noční tramvaj)', color: '#1E293B', type: 'tram', category: 'tramwaj', isNight: true },
  { id: 'PID_901', name: '901', title: 'Anděl - Jinonice - Sídliště Skalka (Noční autobus)', color: '#1E293B', type: 'bus', category: 'autobus', isNight: true },
  { id: 'PID_911', name: '911', title: 'Nádraží Hostivař - Letňany - Sídliště Čimice (Noční autobus)', color: '#1E293B', type: 'bus', category: 'autobus', isNight: true },

  // 10. Replacement Transport
  { id: 'PID_X3', name: 'X3', title: 'Dvorce - Výtoň (Náhradní autobusová doprava)', color: '#EA580C', type: 'bus', category: 'autobus' },
  { id: 'PID_XC', name: 'XC', title: 'Hlavní nádraží - Pražského povstání (Náhradní autobus)', color: '#EA580C', type: 'bus', category: 'autobus' },

  // 11. School Lines
  { id: 'PID_251', name: '251', title: 'Sídliště Rohožník - Škola Újezd nad Lesy', color: '#7C3AED', type: 'bus', category: 'autobus' },
  { id: 'PID_254', name: '254', title: 'Sídliště Petrovice - Škola Petrovice', color: '#7C3AED', type: 'bus', category: 'autobus' },

  // 12. Special Lines
  { id: 'PID_42', name: '42', title: 'Dlabačov - Královský letohrádek - Dlabačov (Historická tramvaj)', color: '#D97706', type: 'tram', category: 'tramwaj' },
  { id: 'PID_AE', name: 'AE', title: 'Hlavní nádraží - Letiště (Airport Express)', color: '#D97706', type: 'bus', category: 'autobus' }
];

const romeCategories = [
  {
    id: 'rome-metro',
    labelPl: 'Metropolitana di Roma (Metro)',
    labelEn: 'Rome Metro',
    labelCs: 'Metro v Římě',
    icon: Train,
    color: 'bg-orange-600',
    borderColor: 'border-orange-500/30'
  },
  {
    id: 'rome-trams',
    labelPl: 'Tramwaje ATAC',
    labelEn: 'ATAC Trams',
    labelCs: 'Tramvaje ATAC',
    icon: TramFront,
    color: 'bg-teal-600',
    borderColor: 'border-teal-500/30'
  },
  {
    id: 'rome-filobus',
    labelPl: 'Filobus (Trolejbusy)',
    labelEn: 'Trolleybuses (Filobus)',
    labelCs: 'Trolejbusy (Filobus)',
    icon: TramFront,
    color: 'bg-sky-600',
    borderColor: 'border-sky-500/30'
  },
  {
    id: 'rome-buses-city',
    labelPl: 'Autobusy miejskie & ekspresowe',
    labelEn: 'Urban & Express Buses',
    labelCs: 'Městské & expresní autobusy',
    icon: Bus,
    color: 'bg-rose-600',
    borderColor: 'border-rose-500/30'
  },
  {
    id: 'rome-night',
    labelPl: 'Autobusy nocne (Linee Notturne)',
    labelEn: 'Night Buses (Linee Notturne)',
    labelCs: 'Noční autobusy',
    icon: Moon,
    color: 'bg-indigo-600',
    borderColor: 'border-indigo-500/30'
  }
];

const ROME_DEFAULT_ROUTES = [
  // 1. Metro
  { id: 'RM_MA', name: 'A', title: 'Battistini ➔ Anagnina', type: 'metro', color: '#E24A1F' },
  { id: 'RM_MB', name: 'B', title: 'Laurentina ➔ Rebibbia', type: 'metro', color: '#0072BC' },
  { id: 'RM_MB1', name: 'B1', title: 'Laurentina ➔ Jonio', type: 'metro', color: '#00A3E0' },
  { id: 'RM_MC', name: 'C', title: 'San Giovanni ➔ Monte Compatri-Pantano', type: 'metro', color: '#008D46' },
  // 2. Tramwaje
  { id: 'RM_T2', name: '2', title: 'Piazza Mancini ➔ Piazzale Flaminio', type: 'tram', color: '#0d9488' },
  { id: 'RM_T3', name: '3', title: 'Valle Giulia ➔ Stazione Trastevere', type: 'tram', color: '#0d9488' },
  { id: 'RM_T5', name: '5', title: 'Termini ➔ Piazza dei Gerani', type: 'tram', color: '#0d9488' },
  { id: 'RM_T8', name: '8', title: 'Piazza Venezia ➔ Casaletto', type: 'tram', color: '#0d9488' },
  { id: 'RM_T14', name: '14', title: 'Termini ➔ Viale Palmiro Togliatti', type: 'tram', color: '#0d9488' },
  { id: 'RM_T19', name: '19', title: 'Piazza Risorgimento ➔ Piazza dei Gerani', type: 'tram', color: '#0d9488' },
  // 3. Filobus
  { id: 'RM_F74', name: '74', title: 'Metro Laurentina (MB) ➔ Fonte Laurentina', type: 'trolleybus', color: '#0284c7' },
  // 4. Autobusy dzienne & ekspresowe
  { id: 'RM_B23', name: '23', title: 'Piazzale Clodio ➔ L.go Leonardo da Vinci', type: 'bus', color: '#e11d48' },
  { id: 'RM_B30', name: '30', title: 'Piazzale Clodio ➔ Laurentina (MB)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B40', name: '40', title: 'Termini (MA-MB-FS) ➔ Piazza Pia / San Pietro', type: 'bus', color: '#e11d48' },
  { id: 'RM_B60', name: '60', title: 'L.go Pugliese ➔ Piazza Venezia', type: 'bus', color: '#e11d48' },
  { id: 'RM_B64', name: '64', title: 'Termini (MA-MB-FS) ➔ Stazione S. Pietro (FS)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B70', name: '70', title: 'Via Giolitti (Termini) ➔ Piazzale Clodio', type: 'bus', color: '#e11d48' },
  { id: 'RM_B75', name: '75', title: 'Poerio / Marino ➔ Piazza Indipendenza', type: 'bus', color: '#e11d48' },
  { id: 'RM_B80', name: '80', title: 'Porta di Roma ➔ Piazza Venezia', type: 'bus', color: '#e11d48' },
  { id: 'RM_B85', name: '85', title: 'Termini (MA-MB-FS) ➔ Arco di Travertino (MA)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B87', name: '87', title: 'L.go Colli Albani (MA) ➔ V.le Giulio Cesare', type: 'bus', color: '#e11d48' },
  { id: 'RM_B118', name: '118', title: 'Appia / Villa dei Quintili ➔ Piazza Venezia', type: 'bus', color: '#e11d48' },
  { id: 'RM_B170', name: '170', title: 'Termini (MA-MB-FS) ➔ Piazzale dell\'Agricoltura', type: 'bus', color: '#e11d48' },
  { id: 'RM_B492', name: '492', title: 'Stazione Tiburtina (MB-FS) ➔ Stazione Metro Cipro (MA)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B714', name: '714', title: 'Termini (MA-MB-FS) ➔ Piazzale Nervi (Palasport)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B780', name: '780', title: 'Piazza Venezia ➔ Piazzale Nervi', type: 'bus', color: '#e11d48' },
  { id: 'RM_B913', name: '913', title: 'Piazza Cavour ➔ Stazione Monte Mario (FL3)', type: 'bus', color: '#e11d48' },
  { id: 'RM_B916', name: '916', title: 'Piazza Venezia ➔ Andersen', type: 'bus', color: '#e11d48' },
  // 5. Autobusy nocne
  { id: 'RM_NMA', name: 'nMA', title: 'Battistini (MA) ➔ Anagnina (MA)', type: 'night', color: '#6366f1' },
  { id: 'RM_NMB', name: 'nMB', title: 'Laurentina (MB) ➔ Rebibbia (MB)', type: 'night', color: '#6366f1' },
  { id: 'RM_NMB1', name: 'nMB1', title: 'Termini (MA-MB) ➔ Jonio (MB1)', type: 'night', color: '#6366f1' },
  { id: 'RM_NMC', name: 'nMC', title: 'Piazza Venezia ➔ Pantano (MC)', type: 'night', color: '#6366f1' }
];

export default function Schedules({
  vehicles,
  stops,
  onSelectStop,
  selectedStop,
  onNavigateToMap,
  onToggleSidebar,
  mode = 'new',
  theme = 'dark',
  language = 'pl',
  hideSchedulesLiveVehicles = false,
  hideArrivalsAtTerminalStops = false,
  onHideArrivalsAtTerminalStopsChange,
  linesLoaded = 0,
  isAdminUnlocked = false,
  selectedCity = 'Praha',
  customTramColor,
  customBusColor,
  customNightColor,
  customSeasonalColor,
  colorMarkersByDelay = false,
  invertedPunctuality = false,
  vehicleConfigs = {},
  customStops = {},
  customRoutes = {},
  dummyBrigadeControls = {},
  apiDiagnosticsEnabled = false,
  onToggleApiDiagnostics
}: SchedulesProps) {
  const effTramColor = customTramColor || '#F7941F';
  const effBusColor = customBusColor || '#bd202e';
  const effNightColor = customNightColor || (theme === 'light' ? '#000000' : '#818cf8');
  const effSeasonalColor = customSeasonalColor || '#38bdf8';
  const st = (plVal: string, enVal: string, csVal?: string) => {
    if (language === 'pl') return plVal;
    if (language === 'cs') return csVal || enVal;
    return enVal;
  };

  // Line Selector States
  const schedulesSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (schedulesSearchInputRef.current) {
      schedulesSearchInputRef.current.focus();
    }
    const timer = setTimeout(() => {
      if (schedulesSearchInputRef.current) {
        schedulesSearchInputRef.current.focus();
      }
    }, 50);
    const timer2 = setTimeout(() => {
      if (schedulesSearchInputRef.current) {
        schedulesSearchInputRef.current.focus();
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      clearTimeout(timer2);
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLine, setSelectedLine] = useState<any | null>(null);
  const [selectedDirection, setSelectedDirection] = useState<0 | 1>(0); // 0 = TAM, 1 = POWRÓT
  const [selectedVariantId, setSelectedVariantId] = useState<string>('variant-0');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const selectedVehicle = useMemo(() => {
    if (!selectedVehicleId) return null;
    return (vehicles || []).find(v => v.id === selectedVehicleId) || null;
  }, [selectedVehicleId, vehicles]);

  useEffect(() => {
    setSelectedVehicleId(null);
  }, [selectedLine]);

  const [localDetailsVersion, setLocalDetailsVersion] = useState<number>(0);
  const [pragueRouteStops, setPragueRouteStops] = useState<any[]>([]);

  // Agency / Organizer Selector state
  const [selectedAgency, setSelectedAgency] = useState<'prague' | 'rome' | 'milano' | 'ostrava' | 'vienna' | 'all'>(() => {
    if (selectedCity === 'Roma') return 'rome';
    if (selectedCity === 'Milano') return 'milano';
    if (selectedCity === 'Ostrawa') return 'ostrava';
    if (selectedCity === 'Wiedeń' || selectedCity === 'Wien') return 'vienna';
    return 'prague';
  });

  useEffect(() => {
    if (selectedCity === 'Praha') {
      setSelectedAgency('prague');
    } else if (selectedCity === 'Roma') {
      setSelectedAgency('rome');
    } else if (selectedCity === 'Milano') {
      setSelectedAgency('milano');
    } else if (selectedCity === 'Ostrawa') {
      setSelectedAgency('ostrava');
    } else if (selectedCity === 'Wiedeń' || selectedCity === 'Wien') {
      setSelectedAgency('vienna');
    }
  }, [selectedCity]);
  const [isAgencyMenuOpen, setIsAgencyMenuOpen] = useState<boolean>(false);

  const [pragueRoutesData, setPragueRoutesData] = useState<any[]>([]);
  const [romeRoutesData, setRomeRoutesData] = useState<any[]>([]);
  const [viennaRoutesData, setViennaRoutesData] = useState<any[]>([]);
  const [ostravaRoutesData, setOstravaRoutesData] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/golemio/routes')
      .then(res => res.json())
      .then(data => {
        if (active && data && Array.isArray(data.routes)) setPragueRoutesData(data.routes);
      })
      .catch(err => console.warn('Failed to load Prague routes for Schedules:', err));

    fetch('/api/rome/routes')
      .then(res => res.json())
      .then(data => {
        if (active && data && Array.isArray(data.routes)) setRomeRoutesData(data.routes);
      })
      .catch(err => console.warn('Failed to load Rome routes for Schedules:', err));

    fetch('/api/vienna/routes')
      .then(res => res.json())
      .then(data => {
        if (active && data && Array.isArray(data.routes)) setViennaRoutesData(data.routes);
      })
      .catch(err => console.warn('Failed to load Vienna routes for Schedules:', err));

    fetch('/api/ostrava/routes')
      .then(res => res.json())
      .then(data => {
        if (active && data && Array.isArray(data.routes)) setOstravaRoutesData(data.routes);
      })
      .catch(err => console.warn('Failed to load Ostrava routes for Schedules:', err));

    return () => { active = false; };
  }, []);

  // Resizable route map and stops panel height
  const [routeMapHeight, setRouteMapHeight] = useState<number>(380);
  const [isDraggingRouteMap, setIsDraggingRouteMap] = useState<boolean>(false);
  const startRouteMapYRef = useRef<number>(0);
  const startRouteMapHRef = useRef<number>(380);

  // Real timetable state
  const [timetableData, setTimetableData] = useState<{
    weekdayDepartures: any[];
    saturdayDepartures: any[];
    sundayDepartures: any[];
  } | null>(null);
  const [isLoadingRealTimetable, setIsLoadingRealTimetable] = useState(false);

  // Timetable view state
  const [activeTimetableStop, setActiveTimetableStop] = useState<any | null>(null);

  // Detailed route shape state
  const [detailedPath, setDetailedPath] = useState<[number, number][] | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  // Keep track of the last time vehicles were updated successfully
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>(() => {
    const d = new Date();
    return d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  });

  useEffect(() => {
    if (vehicles && vehicles.length > 0) {
      const d = new Date();
      setLastUpdatedTime(d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }));
    }
  }, [vehicles]);

  // Check if a line is locked for non-admins
  const isLineLocked = (lineName: string) => {
    return false;
  };

  // Sync effect to reset variant, stop and departures when line changes
  useEffect(() => {
    if (selectedLine && isLineLocked(selectedLine.name)) {
      setSelectedLine(null);
      return;
    }
    setSelectedVariantId('variant-0');
    setTimetableData(null);
    setActiveTimetableStop(null);
  }, [selectedLine, isAdminUnlocked]);

  const uniqueVariants = useMemo(() => {
    if (!selectedLine) return [];

    const isPrague = selectedCity === 'Praha' || selectedAgency === 'prague' || selectedLine.isPrague || String(selectedLine.id || '').startsWith('PID_') || ['A', 'B', 'C', '58', '59', '22', '9', '17', '119'].includes(selectedLine.name);
    const isRome = selectedCity === 'Roma' || selectedAgency === 'rome' || selectedLine.isRome || String(selectedLine.id || '').startsWith('RM_') || String(selectedLine.id || '').startsWith('ROME_');
    const isMilano = selectedCity === 'Milano' || (selectedAgency as string) === 'milano' || selectedLine.isMilano || String(selectedLine.id || '').startsWith('MI_') || String(selectedLine.id || '').startsWith('MILANO_');
    const isOstrava = selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedLine.isOstrava || String(selectedLine.id || '').startsWith('OST_') || String(selectedLine.id || '').startsWith('OSTRAVA_');
    const isVienna = selectedCity === 'Wiedeń' || selectedCity === 'Wien' || (selectedAgency as string) === 'vienna' || selectedLine.isVienna || String(selectedLine.id || '').startsWith('WIEN_') || String(selectedLine.id || '').startsWith('VIENNA_');
    if (isPrague || isRome || isMilano || isOstrava || isVienna) {
      if (pragueRouteStops.length === 0) return [];
      const stopsA = pragueRouteStops.map(s => s.id || s.stopId);
      const stopsB = [...stopsA].reverse();

      const termA = pragueRouteStops[0]?.name || 'Początek';
      const termB = pragueRouteStops[pragueRouteStops.length - 1]?.name || 'Koniec';

      return [
        {
          id: 'variant-0',
          name: `${termA} ➔ ${termB}`,
          tripId: null,
          stops: stopsA
        },
        {
          id: 'variant-1',
          name: `${termB} ➔ ${termA}`,
          tripId: null,
          stops: stopsB
        }
      ];
    }

    if (selectedLine.isCustomRoute || (!LINES[selectedLine.id] && !LINES[selectedLine.name] && customRoutes && (customRoutes[selectedLine.id] || Object.values(customRoutes).some(r => r.lineId?.toUpperCase() === selectedLine.name?.toUpperCase())))) {
      const customRoute = (customRoutes && customRoutes[selectedLine.id]) ||
        Object.values(customRoutes || {}).find(r => r.lineId?.toUpperCase() === selectedLine.name?.toUpperCase());

      if (customRoute) {
        const stopsA = customRoute.stopIds || [];
        const stopsB = customRoute.returnStopIds && customRoute.returnStopIds.length > 0
          ? customRoute.returnStopIds
          : [...stopsA].reverse();

        const getStopNameHelper = (sId: string) => getStopName(sId, stops, customStops);

        const destA = stopsA.length > 0 ? getStopNameHelper(stopsA[stopsA.length - 1]) : 'Kierunek A';
        const origA = stopsA.length > 0 ? getStopNameHelper(stopsA[0]) : 'Start A';

        const destB = stopsB.length > 0 ? getStopNameHelper(stopsB[stopsB.length - 1]) : 'Kierunek B';
        const origB = stopsB.length > 0 ? getStopNameHelper(stopsB[0]) : 'Start B';

        return [
          {
            id: 'variant-0',
            name: `Wariant A (Tam): ${origA} ➔ ${destA}`,
            tripId: null,
            stops: stopsA
          },
          {
            id: 'variant-1',
            name: `Wariant B (Powrót): ${origB} ➔ ${destB}`,
            tripId: null,
            stops: stopsB
          }
        ];
      }
    }

    const realLine = LINES[selectedLine.name];
    
    const isDepotTrip = (name: string) => {
      if (!name) return false;
      const lower = name.toLowerCase();
      return (
        lower.includes('zajezd') ||
        lower.includes('baza') ||
        lower.includes('depot') ||
        lower.includes('technic') ||
        lower.includes('służbow') ||
        lower.includes('sluzbow') ||
        lower.includes('awaryjn') ||
        lower.includes('zjazd') ||
        lower.includes('przejazd tech')
      );
    };

    const isAllowedTwoStops = (lineName: string, stopsArr: string[]) => {
      if (stopsArr.length >= 1 && ['LD', 'AE'].includes(lineName)) return true;
      if (stopsArr.length >= 2) return true;
      return false;
    };

    if (realLine && (realLine as any).variants && Array.isArray((realLine as any).variants) && (realLine as any).variants.length > 0) {
      return (realLine as any).variants.map((v: any, idx: number) => ({
        id: v.id || `variant-${idx}`,
        name: cleanAndFormatHeadsign(v.name),
        tripId: v.tripId || null,
        stops: v.stops || []
      }));
    }

    if (!realLine || !realLine.tripHeadsigns || Object.keys(realLine.tripHeadsigns).length === 0) {
      if (realLine && realLine.stops && realLine.stops.length >= 2) {
        const destStopId = realLine.stops[realLine.stops.length - 1];
        const origStopId = realLine.stops[0];
        const destName = getStopObject(destStopId, stops, customStops)?.name || realLine.destination || 'Kierunek A';
        const origName = getStopObject(origStopId, stops, customStops)?.name || realLine.origin || 'Kierunek B';
        return [
          { id: 'variant-0', name: cleanAndFormatHeadsign(destName), tripId: null, stops: realLine.stops },
          { id: 'variant-1', name: cleanAndFormatHeadsign(origName), tripId: null, stops: [...realLine.stops].reverse() }
        ];
      }
      return [];
    }

    // Map each trip to its cleaned display name and stops
    const processedTrips: { tripId: string; cleanName: string; stops: string[] }[] = [];

    Object.entries(realLine.tripHeadsigns).forEach(([tId, headsign]) => {
      const stopsArr = realLine.tripStops?.[tId] || [];
      if (stopsArr.length < 2 && !isAllowedTwoStops(selectedLine.name, stopsArr)) return; // Ignore depot runs and empty courses

      const cleanedHeadsign = cleanAndFormatHeadsign(headsign);
      if (isDepotTrip(cleanedHeadsign)) return; // Hide depot/baza trips!

      const startStopId = stopsArr[0];
      const startStopName = startStopId ? (getStopObject(startStopId, stops, customStops)?.name || '') : '';
      
      let finalName = cleanedHeadsign;
      if (startStopName) {
        finalName = stripDuplicatedOrigin(startStopName, cleanedHeadsign);
      }
      finalName = cleanAndFormatHeadsign(finalName);

      if (!finalName) return;

      processedTrips.push({
        tripId: tId,
        cleanName: finalName,
        stops: stopsArr
      });
    });

    // Deduplicate by final cleanName, keeping the trip with the maximum number of stops (the main route for that direction)
    const bestTripForName = new Map<string, { tripId: string; cleanName: string; stops: string[] }>();
    processedTrips.forEach(trip => {
      const existing = bestTripForName.get(trip.cleanName);
      if (!existing || trip.stops.length > existing.stops.length) {
        bestTripForName.set(trip.cleanName, {
          tripId: trip.tripId,
          cleanName: trip.cleanName,
          stops: trip.stops
        });
      }
    });

    const result = Array.from(bestTripForName.values()).map((v, idx) => ({
      id: `variant-${idx}`,
      name: v.cleanName,
      tripId: v.tripId,
      stops: v.stops
    }));

    let finalResult = result.filter(v => v.stops.length >= 2 || isAllowedTwoStops(selectedLine.name, v.stops));

    if (finalResult.length === 0 && realLine && realLine.stops && realLine.stops.length >= 2) {
      const destStopId = realLine.stops[realLine.stops.length - 1];
      const origStopId = realLine.stops[0];
      const destName = getStopObject(destStopId, stops, customStops)?.name || realLine.destination || 'Kierunek A';
      const origName = getStopObject(origStopId, stops, customStops)?.name || realLine.origin || 'Kierunek B';
      return [
        { id: 'variant-0', name: cleanAndFormatHeadsign(destName), tripId: null, stops: realLine.stops },
        { id: 'variant-1', name: cleanAndFormatHeadsign(origName), tripId: null, stops: [...realLine.stops].reverse() }
      ];
    }

    return finalResult;
  }, [selectedLine, linesLoaded, localDetailsVersion, stops, customRoutes, customStops, selectedCity, pragueRouteStops]);

  const selectedVariant = useMemo(() => {
    if (!uniqueVariants || uniqueVariants.length === 0) return null;
    const directMatch = uniqueVariants.find((v: any) => v.id === selectedVariantId);
    if (directMatch) return directMatch;
    if (selectedVariantId && selectedVariantId.startsWith('variant-')) {
      const idx = parseInt(selectedVariantId.replace('variant-', ''), 10);
      if (!isNaN(idx) && uniqueVariants[idx]) {
        return uniqueVariants[idx];
      }
    }
    return uniqueVariants[0] || null;
  }, [uniqueVariants, selectedVariantId]);

  // Fetch real timetable for stop and line
  // Track loaded stop ID to avoid flickering loading state on background refreshes
  const loadedStopRef = useRef<string | null>(null);

  // Fetch real timetable for stop and line
  useEffect(() => {
    if (!activeTimetableStop || !selectedLine) {
      setTimetableData(null);
      loadedStopRef.current = null;
      return;
    }

    const currentStopKey = `${activeTimetableStop.id}_${activeTimetableStop.stopCode || ''}_${selectedLine.id || selectedLine.name}`;
    if (loadedStopRef.current !== currentStopKey) {
      setIsLoadingRealTimetable(true);
      loadedStopRef.current = currentStopKey;
    }

    let active = true;

    const targetLineName = (selectedLine.name || '').trim().toUpperCase();
    const targetLineIdStr = selectedLine?.id ? selectedLine.id.trim().toUpperCase() : '';
    const isCustomLine = selectedLine.isCustomRoute || selectedLine.category === 'custom' || targetLineName.startsWith('D');

    const customRoute = (selectedLine.isCustomRoute || (!LINES[selectedLine.id] && !LINES[selectedLine.name])) ? Object.values(customRoutes || {}).find(r => 
      r.id === selectedLine.id || 
      (r.lineId && r.lineId.trim().toUpperCase() === targetLineName) ||
      (selectedLine.customRouteName && r.name && selectedLine.customRouteName.includes(r.name))
    ) : null;

    // Find all matching stop objects in customStops
    const matchingCustomStops = Object.values(customStops || {}).filter(s => s && (
      s.id === activeTimetableStop.id || 
      (s.stopCode && s.stopCode === activeTimetableStop.stopCode) ||
      (s.name && activeTimetableStop.name && s.name.trim().toLowerCase() === activeTimetableStop.name.trim().toLowerCase())
    ));

    const defaultDestination = selectedVariant?.name || customRoute?.name || `Kierunek ${selectedLine.name}`;

    const weekdayDeps: any[] = [];
    const saturdayDeps: any[] = [];
    const sundayDeps: any[] = [];
    const addedDepKeys = new Set<string>();

    const addCustomDeparture = (dType: string, timeStr: string, headsignStr: string, brigStr: string, depId?: string) => {
      let depTime = (timeStr || '').trim();
      if (depTime.length === 5) depTime = `${depTime}:00`;
      if (!depTime) return;

      const key = `${dType}_${depTime}_${headsignStr}`;
      if (addedDepKeys.has(key)) return;
      addedDepKeys.add(key);

      const item = {
        id: depId || `custom_dep_${Date.now()}_${Math.random()}`,
        routeId: selectedLine.name,
        routeShortName: selectedLine.name,
        departureTime: depTime,
        headsign: headsignStr || defaultDestination,
        stopHeadsign: headsignStr || defaultDestination,
        direction: headsignStr || defaultDestination,
        brigade: brigStr || ''
      };

      if (dType === 'weekday') weekdayDeps.push(item);
      else if (dType === 'saturday') saturdayDeps.push(item);
      else if (dType === 'sunday') sundayDeps.push(item);
      else if (dType === 'all') {
        weekdayDeps.push(item);
        saturdayDeps.push(item);
        sundayDeps.push(item);
      }
    };

    // 1. Process custom departures from all matching custom stops
    matchingCustomStops.forEach(cSt => {
      if (cSt.departures && Array.isArray(cSt.departures)) {
        cSt.departures.forEach((dep: any, idx: number) => {
          if (!dep || !dep.departureTime) return;
          const depLineId = (dep.lineId || '').trim().toUpperCase();
          if (!depLineId || depLineId === targetLineName || depLineId === targetLineIdStr || targetLineName.includes(depLineId) || depLineId.includes(targetLineName)) {
            const dayType = dep.dayType || 'weekday';
            const headsign = dep.headsign || defaultDestination;
            addCustomDeparture(dayType, dep.departureTime, headsign, dep.brigade || '', dep.id);
          }
        });
      }
    });

    // 2. Process dummy brigade controls for this line to compute scheduled arrivals at this stop
    if (dummyBrigadeControls && Object.keys(dummyBrigadeControls).length > 0) {
      Object.entries(dummyBrigadeControls).forEach(([bKey, ctrl]: [string, any]) => {
        if (!ctrl) return;
        const ctrlLineId = (ctrl.lineId || bKey.split('_')[0] || '').trim().toUpperCase();
        if (ctrlLineId === targetLineName || ctrlLineId === targetLineIdStr) {
          const brigId = ctrl.brigadeId || bKey.split('_')[1] || '';
          
          // Check assigned departures on dummy brigade controls
          const assigned = ctrl.assignedDepartures || ctrl.activeDepartures || [];
          if (Array.isArray(assigned)) {
            assigned.forEach(depVal => {
              if (typeof depVal === 'string' && depVal.includes(':')) {
                addCustomDeparture('all', depVal, defaultDestination, brigId);
              }
            });
          }
        }
      });
    }

    const sortDepartures = (arr: any[]) => {
      arr.sort((a, b) => (a.departureTime || '').localeCompare(b.departureTime || ''));
    };

    // If it's a custom line or we already have custom departures, process & set
    if (isCustomLine || customRoute || matchingCustomStops.length > 0 || weekdayDeps.length > 0 || saturdayDeps.length > 0 || sundayDeps.length > 0) {
      sortDepartures(weekdayDeps);
      sortDepartures(saturdayDeps);
      sortDepartures(sundayDeps);

      setTimetableData({
        weekdayDepartures: weekdayDeps,
        saturdayDepartures: saturdayDeps,
        sundayDepartures: sundayDeps
      });
      setIsLoadingRealTimetable(false);

      // If it's NOT a custom line, also fetch API and merge
      const cleanRouteIds = (selectedLine.name || '').replace(/#/g, '');
      if (!isCustomLine && !customRoute && activeTimetableStop.id) {
        const rawStopId = String(activeTimetableStop.id || '');
        const queryParams = new URLSearchParams();
        queryParams.set('stopId', rawStopId);
        if (cleanRouteIds) queryParams.set('routeIds', cleanRouteIds);
        queryParams.set('combineSisters', 'true');

        fetch(`/api/stop-timetable?${queryParams.toString()}`).then(res => res.json()).catch(() => null)
          .then((data) => {
            if (!active) return;
            const apiWeekdays = data?.weekdayDepartures || [];
            const apiSaturdays = data?.saturdayDepartures || [];
            const apiSundays = data?.sundayDepartures || [];

            apiWeekdays.forEach((dep: any) => addCustomDeparture('weekday', dep.departureTime, dep.headsign || dep.direction, dep.brigade || '', dep.id));
            apiSaturdays.forEach((dep: any) => addCustomDeparture('saturday', dep.departureTime, dep.headsign || dep.direction, dep.brigade || '', dep.id));
            apiSundays.forEach((dep: any) => addCustomDeparture('sunday', dep.departureTime, dep.headsign || dep.direction, dep.brigade || '', dep.id));

            sortDepartures(weekdayDeps);
            sortDepartures(saturdayDeps);
            sortDepartures(sundayDeps);

            setTimetableData({
              weekdayDepartures: [...weekdayDeps],
              saturdayDepartures: [...saturdayDeps],
              sundayDepartures: [...sundayDeps]
            });
          })
          .catch(err => {
            console.error('Error fetching stop timetable in schedules:', err);
          });
      }
      return;
    }

    // Ostrava departures for active stop in schedules
    const isOstravaStop = selectedCity === 'Ostrawa' || String(activeTimetableStop.id).startsWith('ost_') || String(activeTimetableStop.id).startsWith('ostrava_') || (selectedLine && (selectedLine.isOstrava || String(selectedLine.id).startsWith('OST_')));
    if (isOstravaStop) {
      const stopCode = (activeTimetableStop as any).stopCode || activeTimetableStop.id.replace(/^ost_/, '');
      fetch(`/api/ostrava/departures?stopCode=${encodeURIComponent(stopCode)}&stopId=${encodeURIComponent(activeTimetableStop.id)}`)
        .then(res => res.json())
        .then(data => {
          if (!active) return;
          const liveDeps = (data.departures || []).map((d: any, idx: number) => ({
            id: d.tripId || `ost_${d.routeShortName || d.lineId}_${d.departureTime}_${idx}`,
            routeId: d.routeShortName || d.lineId,
            routeShortName: d.routeShortName || d.lineId,
            departureTime: d.departureTime || (d.theoreticalTime ? d.theoreticalTime.slice(11, 16) : '00:00'),
            headsign: d.destination || d.headsign || '',
            stopHeadsign: d.destination || d.headsign || '',
            direction: d.destination || d.headsign || '',
            delayInSeconds: d.delayInSeconds || 0,
            delayMinutes: d.delayMinutes || 0,
            isRealtime: d.hasGps !== false,
            wheelchairAccessible: d.isLowFloor !== false,
            carrier: 'DPO Ostrava / ODIS'
          }));

          // Generate full day timetable for Ostrava lines (tram 1-19, trolley 101-113, bus 20-99, reg 200+)
          const lineName = selectedLine?.name || selectedLine?.id || '1';
          const isTram = parseInt(lineName, 10) <= 19;
          const isTrolley = parseInt(lineName, 10) >= 101 && parseInt(lineName, 10) <= 113;
          const destination = activeRoute?.destination || selectedLine?.destination || (isTram ? 'Dubina' : isTrolley ? 'Hlavní nádraží' : 'Hranečník');
          
          const generateDaySchedule = (dayType: 'weekday' | 'saturday' | 'sunday') => {
            const result: any[] = [];
            const stopSeed = (parseInt(stopCode.replace(/[^0-9]/g, ''), 10) || 7) % 10;
            const lineSeed = (parseInt(lineName.replace(/[^0-9]/g, ''), 10) || 1) % 5;
            const baseMin = (stopSeed * 3 + lineSeed * 2) % 10;

            for (let h = 4; h <= 23; h++) {
              let intervals: number[] = [];
              if (dayType === 'weekday') {
                if ((h >= 6 && h <= 8) || (h >= 14 && h <= 17)) {
                  // Peak hours
                  intervals = [baseMin, (baseMin + 10) % 60, (baseMin + 20) % 60, (baseMin + 30) % 60, (baseMin + 40) % 60, (baseMin + 50) % 60];
                } else if (h >= 9 && h <= 13) {
                  // Midday
                  intervals = [baseMin, (baseMin + 15) % 60, (baseMin + 30) % 60, (baseMin + 45) % 60];
                } else if (h >= 18 && h <= 21) {
                  // Evening
                  intervals = [baseMin, (baseMin + 20) % 60, (baseMin + 40) % 60];
                } else {
                  // Early morning / night
                  intervals = [baseMin, (baseMin + 30) % 60];
                }
              } else {
                // Saturday / Sunday
                if (h >= 8 && h <= 20) {
                  intervals = [baseMin, (baseMin + 20) % 60, (baseMin + 40) % 60];
                } else {
                  intervals = [baseMin, (baseMin + 30) % 60];
                }
              }

              intervals.sort((a, b) => a - b).forEach((m, mIdx) => {
                const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                result.push({
                  id: `ost_${lineName}_${dayType}_${timeStr}_${mIdx}`,
                  routeId: lineName,
                  routeShortName: lineName,
                  departureTime: timeStr,
                  headsign: destination,
                  stopHeadsign: destination,
                  direction: destination,
                  delayInSeconds: 0,
                  delayMinutes: 0,
                  isRealtime: false,
                  wheelchairAccessible: true,
                  carrier: 'DPO Ostrava / ODIS'
                });
              });
            }
            return result;
          };

          const weekdayDeps = generateDaySchedule('weekday');
          const saturdayDeps = generateDaySchedule('saturday');
          const sundayDeps = generateDaySchedule('sunday');

          // Merge live departures for today if available
          setTimetableData({
            weekdayDepartures: liveDeps.length > 0 ? [...liveDeps.filter((d: any) => d.routeShortName === lineName || !d.routeShortName), ...weekdayDeps] : weekdayDeps,
            saturdayDepartures: saturdayDeps,
            sundayDepartures: sundayDeps
          });
          setIsLoadingRealTimetable(false);
        })
        .catch(err => {
          console.error('Error fetching Ostrava stop departures in schedules:', err);
          if (active) {
            const lineName = selectedLine?.name || selectedLine?.id || '1';
            const destination = activeRoute?.destination || selectedLine?.destination || 'Dubina';
            const fallbackDeps: any[] = [];
            for (let h = 4; h <= 23; h++) {
              [5, 20, 35, 50].forEach((m, mIdx) => {
                const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
                fallbackDeps.push({
                  id: `ost_fb_${lineName}_${timeStr}_${mIdx}`,
                  routeId: lineName,
                  routeShortName: lineName,
                  departureTime: timeStr,
                  headsign: destination,
                  stopHeadsign: destination,
                  direction: destination,
                  delayInSeconds: 0,
                  delayMinutes: 0,
                  isRealtime: false,
                  wheelchairAccessible: true,
                  carrier: 'DPO Ostrava'
                });
              });
            }
            setTimetableData({
              weekdayDepartures: fallbackDeps,
              saturdayDepartures: fallbackDeps,
              sundayDepartures: fallbackDeps
            });
            setIsLoadingRealTimetable(false);
          }
        });
      return () => { active = false; };
    }

    // Vienna departures for active stop in schedules
    if (selectedCity === 'Wiedeń' || selectedCity === 'Wien' || String(activeTimetableStop.id).startsWith('wien_') || String(activeTimetableStop.id).startsWith('vienna_')) {
      const rbls = (activeTimetableStop as any).rbls || ((activeTimetableStop as any).rbl ? [(activeTimetableStop as any).rbl] : []);
      const rblParam = rbls.length > 0 ? `&rbl=${encodeURIComponent(rbls.join(','))}` : '';
      const divaParam = (activeTimetableStop as any).diva ? `&diva=${encodeURIComponent((activeTimetableStop as any).diva)}` : '';
      fetch(`/api/vienna/departures?stopId=${encodeURIComponent(activeTimetableStop.id)}&name=${encodeURIComponent(activeTimetableStop.name || activeTimetableStop.id)}${rblParam}${divaParam}`)
        .then(res => res.json())
        .then(data => {
          if (!active) return;
          const deps = (data.departures || []).map((d: any) => ({
            id: d.id || `${d.line || d.routeId}_${d.estimatedTime || d.theoreticalTime || d.countdown}`,
            routeId: d.line || d.routeId || d.routeShortName,
            routeShortName: d.line || d.routeId || d.routeShortName,
            departureTime: d.estimatedTime || d.theoreticalTime || (d.countdown !== undefined ? `${d.countdown} min` : '00:00'),
            headsign: d.destination || d.headsign,
            stopHeadsign: d.destination || d.headsign,
            direction: d.destination || d.headsign,
            delayInSeconds: (d.delay || d.delayMinutes || 0) * 60,
            delayMinutes: d.delay || d.delayMinutes || 0,
            isRealtime: d.isRealtime !== false,
            platform: d.platform,
            airConditioned: d.hasAc,
            wheelchairAccessible: d.hasLowFloor || d.wheelchairsRamp
          }));
          setTimetableData({
            weekdayDepartures: deps,
            saturdayDepartures: deps,
            sundayDepartures: deps
          });
          setIsLoadingRealTimetable(false);
        })
        .catch(err => {
          console.error('Error fetching Vienna departures in schedules:', err);
          if (active) {
            setTimetableData({ weekdayDepartures: [], saturdayDepartures: [], sundayDepartures: [] });
            setIsLoadingRealTimetable(false);
          }
        });
      return () => { active = false; };
    }

    // Fallback for standard lines without custom departures: fetch API
    if (selectedCity === 'Praha' || String(activeTimetableStop.id).startsWith('U') || String(activeTimetableStop.id).startsWith('praha_')) {
      fetch(`/api/golemio/departures?name=${encodeURIComponent(activeTimetableStop.name || activeTimetableStop.id)}&ids=${encodeURIComponent(activeTimetableStop.id)}`)
        .then(res => res.json())
        .then(data => {
          if (!active) return;
          const deps = (data.departures || []).map((d: any) => ({
            id: d.id || `${d.routeId}_${d.departureTime}`,
            routeId: d.routeId,
            routeShortName: d.routeId,
            departureTime: d.departureTime || (d.scheduledTime ? d.scheduledTime.substring(11, 16) : '00:00'),
            headsign: d.headsign,
            stopHeadsign: d.headsign,
            direction: d.headsign,
            delayInSeconds: d.delayInSeconds || 0,
            delayMinutes: Math.round((d.delayInSeconds || 0) / 60),
            isRealtime: d.isRealtime !== false,
            platform: d.platform,
            airConditioned: d.airConditioned,
            wheelchairAccessible: d.wheelchairAccessible
          }));
          setTimetableData({
            weekdayDepartures: deps,
            saturdayDepartures: deps,
            sundayDepartures: deps
          });
          setIsLoadingRealTimetable(false);
        })
        .catch(err => {
          console.error('Error fetching Prague departures in schedules:', err);
          if (active) {
            setTimetableData({ weekdayDepartures: [], saturdayDepartures: [], sundayDepartures: [] });
            setIsLoadingRealTimetable(false);
          }
        });
      return () => { active = false; };
    }

    const cleanRouteIds = (selectedLine.name || '').replace(/#/g, '');
    const rawStopId = String(activeTimetableStop.id || '');
    const queryParams = new URLSearchParams();
    queryParams.set('stopId', rawStopId);
    if (cleanRouteIds) queryParams.set('routeIds', cleanRouteIds);
    queryParams.set('combineSisters', 'true');

    fetch(`/api/stop-timetable?${queryParams.toString()}`).then(res => res.json()).catch(() => null)
      .then((data) => {
        if (!active) return;
        const week = data?.weekdayDepartures || [];
        const sat = data?.saturdayDepartures || [];
        const sun = data?.sundayDepartures || [];

        setTimetableData({
          weekdayDepartures: week,
          saturdayDepartures: sat,
          sundayDepartures: sun
        });
        setIsLoadingRealTimetable(false);
      })
      .catch(err => {
        console.error('Error fetching stop timetable in schedules:', err);
        if (active) {
          setTimetableData({ weekdayDepartures: [], saturdayDepartures: [], sundayDepartures: [] });
          setIsLoadingRealTimetable(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    activeTimetableStop?.id,
    activeTimetableStop?.stopCode,
    activeTimetableStop?.name,
    selectedLine?.id,
    selectedLine?.name,
    selectedVariant?.id,
    customRoutes,
    customStops,
    dummyBrigadeControls
  ]);

  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';
  const isDarkOrAmoled = theme === 'dark' || theme === 'amoled' || theme === 'midnight' || !isLight;

  // Fetch detailed route shape from the operator API (proxied via our backend)
  const prevLineRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedLine) {
      setDetailedPath(null);
      setPragueRouteStops([]);
      setIsLoadingRoute(false);
      prevLineRef.current = null;
      return;
    }

    const currentLineKey = `${selectedLine.id || selectedLine.name}`;
    const isNewLine = prevLineRef.current !== currentLineKey;
    prevLineRef.current = currentLineKey;

    if (isNewLine) {
      setDetailedPath(null); // Clear path only when changing lines
      setPragueRouteStops([]);
      setIsLoadingRoute(true);
    }

    if (selectedLine.isCustomRoute || (!LINES[selectedLine.id] && !LINES[selectedLine.name] && customRoutes && (customRoutes[selectedLine.id] || Object.values(customRoutes).some(r => r.lineId?.toUpperCase() === selectedLine.name?.toUpperCase())))) {
      if (activeRoute?.path) {
        setDetailedPath(activeRoute.path);
      }
      setIsLoadingRoute(false);
      return;
    }

    // If there is a pre-existing high-fidelity path in our database (for simulated lines only), use it directly!
    const targetLineName = selectedLine.name;
    const realLine = LINES[targetLineName];
    // ONLY bypass shape loading if this is a simulated line and NOT one of our seasonal lines.
    if (realLine && realLine.isSimulated && Array.isArray(realLine.path) && realLine.path.length > 0) {
      setDetailedPath(realLine.path);
      setIsLoadingRoute(false);
      return;
    }

    let isSubscribed = true;
    const lineName = normalizeLineId(selectedLine.name);
    const targetTripId = selectedVehicle?.tripId || selectedVariant?.tripId;

    const isVienna = selectedCity === 'Wiedeń' || selectedCity === 'Wien' || (selectedAgency as string) === 'vienna' || selectedLine.isVienna || String(selectedLine.id || '').startsWith('WIEN_') || String(selectedLine.id || '').startsWith('VIENNA_');
    if (isVienna) {
      fetch(`/api/vienna/route-shape?lineId=${encodeURIComponent(lineName)}`)
        .then(res => res.json())
        .then(data => {
          if (!isSubscribed) return;
          if (data && Array.isArray(data.path) && data.path.length >= 2) {
            setDetailedPath(data.path);
          }
          if (data && Array.isArray(data.stops)) {
            setPragueRouteStops(data.stops);
          }
          setIsLoadingRoute(false);
        })
        .catch(() => {
          if (isSubscribed) setIsLoadingRoute(false);
        });
      return () => { isSubscribed = false; };
    }

    const isMilano = selectedCity === 'Milano' || (selectedAgency as string) === 'milano' || selectedLine.isMilano || String(selectedLine.id || '').startsWith('MI_') || String(selectedLine.id || '').startsWith('MILANO_');
    if (isMilano) {
      fetch(`/api/milano/route-shape?lineId=${encodeURIComponent(lineName)}`)
        .then(res => res.json())
        .then(data => {
          if (!isSubscribed) return;
          if (data && Array.isArray(data.path) && data.path.length >= 2) {
            setDetailedPath(data.path);
          }
          if (data && Array.isArray(data.stops)) {
            setPragueRouteStops(data.stops);
          }
          setIsLoadingRoute(false);
        })
        .catch(() => {
          if (isSubscribed) setIsLoadingRoute(false);
        });
      return () => { isSubscribed = false; };
    }

    const isOstrava = selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedLine.isOstrava || String(selectedLine.id || '').startsWith('OST_') || String(selectedLine.id || '').startsWith('OSTRAVA_');
    if (isOstrava) {
      const ostravaDest = selectedVariant?.destination || selectedVariant?.name || (activeRoute as any)?.destination || '';
      const ostravaDir = (selectedVariantId && selectedVariantId.startsWith('variant-')) ? String(parseInt(selectedVariantId.replace('variant-', ''), 10) + 1) : '1';
      fetch(`/api/ostrava/route-shape?lineId=${encodeURIComponent(lineName)}&destination=${encodeURIComponent(ostravaDest)}&directionId=${encodeURIComponent(ostravaDir)}`)
        .then(res => res.json())
        .then(data => {
          if (!isSubscribed) return;
          if (data && Array.isArray(data.path) && data.path.length >= 2) {
            setDetailedPath(data.path);
          }
          if (data && Array.isArray(data.stops)) {
            setPragueRouteStops(data.stops);
          }
          setIsLoadingRoute(false);
        })
        .catch(() => {
          if (isSubscribed) setIsLoadingRoute(false);
        });
      return () => { isSubscribed = false; };
    }

    const isRome = selectedCity === 'Roma' || selectedAgency === 'rome' || selectedLine.isRome || String(selectedLine.id || '').startsWith('RM_') || String(selectedLine.id || '').startsWith('ROME_');
    if (isRome) {
      fetch(`/api/rome/route-shape?lineId=${encodeURIComponent(lineName)}`)
        .then(res => res.json())
        .then(data => {
          if (!isSubscribed) return;
          if (data && Array.isArray(data.path) && data.path.length >= 2) {
            setDetailedPath(data.path);
          }
          if (data && Array.isArray(data.stops)) {
            setPragueRouteStops(data.stops);
          }
          setIsLoadingRoute(false);
        })
        .catch(() => {
          if (isSubscribed) setIsLoadingRoute(false);
        });
      return () => { isSubscribed = false; };
    }

    const isPrague = selectedCity === 'Praha' || selectedAgency === 'prague' || selectedLine.isPrague || String(selectedLine.id || '').startsWith('PID_') || ['A', 'B', 'C', '58', '59', '22', '9', '17', '119'].includes(selectedLine.name);
    if (isPrague) {
      fetch(`/api/golemio/route-shape?lineId=${encodeURIComponent(lineName)}`)
        .then(res => res.json())
        .then(data => {
          if (!isSubscribed) return;
          if (data && Array.isArray(data.path) && data.path.length >= 2) {
            setDetailedPath(data.path);
          }
          if (data && Array.isArray(data.stops)) {
            setPragueRouteStops(data.stops);
          }
          setIsLoadingRoute(false);
        })
        .catch(() => {
          if (isSubscribed) setIsLoadingRoute(false);
        });
      return () => { isSubscribed = false; };
    }

    // Generic fallback: built-in path from the line database, if any
    if (realLine && Array.isArray(realLine.path) && realLine.path.length > 0) {
      setDetailedPath(realLine.path);
    }
    setIsLoadingRoute(false);
    return () => { isSubscribed = false; };
  }, [selectedLine?.id, selectedLine?.name, selectedVariant?.id, selectedVariant?.name, selectedVehicle?.tripId]);

  // Wrapper bg (overall panel)
  const wrapperBg = isLight 
    ? 'bg-slate-50 text-slate-950 border-slate-200' 
    : isMidnight 
      ? 'bg-black text-slate-100 border-zinc-900' 
      : isGray
        ? 'bg-[#505962] text-white border-slate-650'
        : 'bg-[#111318] text-slate-100 border-slate-800/60';

  // Left sidebar bg (for mode === 'old')
  const sidebarBg = isLight
    ? 'bg-white border-slate-200'
    : isMidnight
      ? 'bg-zinc-950 border-zinc-900'
      : isGray
        ? 'bg-[#434b53] border-slate-650'
        : 'bg-[#16181f]/80 border-slate-800/60';

  // Right content bg
  const contentBg = isLight
    ? 'bg-slate-100'
    : isMidnight
      ? 'bg-black'
      : isGray
        ? 'bg-[#3b4249]'
        : 'bg-[#0f1115]';

  // Card background (for containers)
  const cardBg = isLight
    ? 'bg-white border-slate-200 shadow-sm'
    : isMidnight
      ? 'bg-zinc-900 border-zinc-850 shadow-2xl'
      : isGray
        ? 'bg-[#485058] border-slate-600'
        : 'bg-slate-950/40 border-slate-900';

  // Input background
  const inputBg = isLight 
    ? 'bg-slate-50 text-slate-900 border-slate-200 focus:border-red-500' 
    : 'bg-slate-950 border-slate-800/80 focus:border-red-500 text-slate-200';

  // Header and texts
  const textHeading = isLight ? 'text-slate-900' : 'text-white';
  const textSub = isLight ? 'text-slate-500' : 'text-slate-400';
  const borderLight = isLight ? 'border-slate-200' : 'border-slate-800/60';

  const headerBg = isLight
    ? 'bg-white text-slate-950 border-slate-200'
    : isMidnight
      ? 'bg-black text-slate-100 border-zinc-900'
      : isGray
        ? 'bg-[#434b53] text-white border-slate-650'
        : 'bg-[#15181f] text-slate-100 border-slate-800/60';

  const selectBg = isLight
    ? 'bg-white text-slate-900 border-slate-250'
    : isMidnight
      ? 'bg-zinc-950 text-slate-100 border-zinc-800'
      : isGray
        ? 'bg-[#3b4249] text-white border-slate-600'
        : 'bg-[#181a21] text-slate-200 border-slate-800';

  const selectOptionBgClass = isLight
    ? 'bg-white text-slate-900'
    : isMidnight
      ? 'bg-zinc-950 text-white'
      : isGray
        ? 'bg-[#3b4249] text-white'
        : 'bg-[#111318] text-white';

  // Check if a line exists in the active files (LINES database)
  const checkLineExistsInFiles = (lineName: string) => {
    return !!LINES[lineName];
  };

  // Helper to retrieve or build simulated route data dynamically
  const getOrCreateLineData = (lineName: string, category: 'tram' | 'bus' | 'night' | 'seasonal' | 'metro') => {
    const isSeasonal = category === 'seasonal';
    const realLine = LINES[lineName];
    if (realLine) {
      const lineType = realLine.type;
      const isNight = realLine.name.startsWith('N') || category === 'night' || isNightLine(realLine.name);
      const isMetro = category === 'metro' || realLine.name.startsWith('M');
      
      let computedColor = isSeasonal ? effSeasonalColor : (isMetro ? '#8b5cf6' : (lineType === 'tram' ? effTramColor : (isNight ? effNightColor : effBusColor)));
      if (selectedCity === 'Roma') {
        if (lineType === 'tram') computedColor = '#16a34a';
        else if (isMetro) computedColor = lineName === 'A' ? '#e11d48' : lineName === 'B' ? '#2563eb' : lineName === 'C' ? '#16a34a' : '#ef4444';
        else if ((lineType as string) === 'trolleybus' || (lineType as string) === 'trolley' || ['60', '74', '90'].includes(lineName)) computedColor = '#0284c7';
        else computedColor = '#b91c1c';
      } else if (selectedCity === 'Milano') {
        if (lineType === 'tram') computedColor = '#f59e0b';
        else if (isMetro) computedColor = lineName === 'M1' ? '#dc2626' : lineName === 'M2' ? '#16a34a' : lineName === 'M3' ? '#eab308' : lineName === 'M4' ? '#2563eb' : lineName === 'M5' ? '#7c3aed' : '#ef4444';
        else if ((lineType as string) === 'trolleybus' || (lineType as string) === 'trolley') computedColor = '#065f46';
        else computedColor = '#047857';
      } else if (selectedCity === 'Ostrawa') {
        computedColor = selectedLine.color || '#009ad5';
      } else if ((lineType as string) === 'trolleybus' || (lineType as string) === 'trolley') {
        computedColor = '#0d9488';
      }

      return {
        id: realLine.id,
        name: realLine.name,
        origin: realLine.origin || 'Początek',
        destination: realLine.destination || 'Koniec',
        stops: realLine.stops || [],
        type: realLine.type,
        color: computedColor,
        path: realLine.path || []
      };
    }

    const isTrolley = category === ('trolleybus' as any);
    const isNight = lineName.startsWith('N') || category === 'night';

    let type: 'tram' | 'bus' | 'train' = 'bus';
    let color = isTrolley ? '#0d9488' : (isNight ? effNightColor : effBusColor);
    
    if (selectedCity === 'Roma') {
      if (['60', '74', '90'].includes(lineName)) color = '#0284c7';
      else color = '#b91c1c';
    } else if (selectedCity === 'Milano') {
      color = '#047857';
    } else if (selectedCity === 'Ostrawa') {
      color = selectedLine.color || '#009ad5';
    }
    let origin = 'Początek';
    let destination = 'Pętla';

    return {
      id: lineName,
      name: lineName,
      origin,
      destination,
      stops: [],
      type,
      color,
      path: [],
      isSimulated: false
    };
  };

  const lineData = useMemo(() => {
    if (!selectedLine) return null;
    const isPrague = selectedCity === 'Praha' || selectedAgency === 'prague' || selectedLine.isPrague || String(selectedLine.id || '').startsWith('PID_') || ['A', 'B', 'C', '58', '59', '22', '9', '17', '119'].includes(selectedLine.name);
    const isRome = selectedCity === 'Roma' || selectedAgency === 'rome' || selectedLine.isRome || String(selectedLine.id || '').startsWith('RM_') || String(selectedLine.id || '').startsWith('ROME_');
    const isMilano = selectedCity === 'Milano' || (selectedAgency as string) === 'milano' || selectedLine.isMilano || String(selectedLine.id || '').startsWith('MI_') || String(selectedLine.id || '').startsWith('MILANO_');
    const isOstrava = selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedLine.isOstrava || String(selectedLine.id || '').startsWith('OST_') || String(selectedLine.id || '').startsWith('OSTRAVA_');
    const isVienna = selectedCity === 'Wiedeń' || selectedCity === 'Wien' || (selectedAgency as string) === 'vienna' || selectedLine.isVienna || String(selectedLine.id || '').startsWith('WIEN_') || String(selectedLine.id || '').startsWith('VIENNA_');
    if (isPrague || isRome || isMilano || isOstrava || isVienna) {
      const stopIds = pragueRouteStops.map(s => s.id || s.stopId);
      return {
        id: selectedLine.id,
        name: selectedLine.name,
        origin: pragueRouteStops[0]?.name || 'Początek',
        destination: pragueRouteStops[pragueRouteStops.length - 1]?.name || 'Koniec',
        stops: stopIds,
        type: selectedLine.category === 'metro' ? 'metro' : (selectedLine.category === 'tram' ? 'tram' : 'bus'),
        color: selectedLine.color || (isRome ? '#e11d48' : isVienna ? '#e11d48' : '#bd202e'),
        path: detailedPath || []
      };
    }
    return getOrCreateLineData(selectedLine.name, selectedLine.category);
  }, [selectedLine, stops, linesLoaded, effTramColor, effBusColor, effNightColor, selectedCity, pragueRouteStops, detailedPath]);

  // Compute active route path & stops sequence based on selected variant
  const activeRoute = useMemo(() => {
    if (!selectedLine) return null;

    const isPrague = selectedCity === 'Praha' || selectedAgency === 'prague' || selectedLine.isPrague || String(selectedLine.id || '').startsWith('PID_') || ['A', 'B', 'C', '58', '59', '22', '9', '17', '119'].includes(selectedLine.name);
    const isRome = selectedCity === 'Roma' || selectedAgency === 'rome' || selectedLine.isRome || String(selectedLine.id || '').startsWith('RM_') || String(selectedLine.id || '').startsWith('ROME_');
    const isMilano = selectedCity === 'Milano' || (selectedAgency as string) === 'milano' || selectedLine.isMilano || String(selectedLine.id || '').startsWith('MI_') || String(selectedLine.id || '').startsWith('MILANO_');
    const isOstrava = selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedLine.isOstrava || String(selectedLine.id || '').startsWith('OST_') || String(selectedLine.id || '').startsWith('OSTRAVA_');
    const isVienna = selectedCity === 'Wiedeń' || selectedCity === 'Wien' || (selectedAgency as string) === 'vienna' || selectedLine.isVienna || String(selectedLine.id || '').startsWith('WIEN_') || String(selectedLine.id || '').startsWith('VIENNA_');
    if (isPrague || isRome || isMilano || isOstrava || isVienna) {
      let stopsList: any[] = [];
      const isDirB = selectedVariantId === 'variant-1' || selectedVariant?.id === 'variant-1';
      const sourceStops = isDirB ? [...pragueRouteStops].reverse() : pragueRouteStops;

      let accumulatedTime = 0;
      stopsList = sourceStops.map((s, idx) => {
        if (idx > 0) {
          const prev = sourceStops[idx - 1];
          if (prev && s && prev.lat && s.lat) {
            const lat1 = prev.lat;
            const lon1 = prev.lng;
            const lat2 = s.lat;
            const lon2 = s.lng;
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLon = (lon2 - lon1) * Math.PI / 180;
            const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                      Math.sin(dLon/2) * Math.sin(dLon/2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
            const distKm = 6371 * c;
            const minutes = Math.max(1, Math.round((distKm / 20) * 60));
            accumulatedTime += minutes;
          } else {
            accumulatedTime += 2;
          }
        }
        return {
          id: s.id || s.stopId,
          name: s.name || s.stopName,
          stopCode: s.stopCode || s.platformCode || '',
          onDemand: s.onDemand === 1 || s.onDemand === '1' || s.onDemand === true || s.isRequest === true,
          lat: s.lat || (isRome ? 41.90 : 50.07),
          lng: s.lng || (isRome ? 12.49 : 14.43),
          timeMinutes: accumulatedTime
        };
      });

      const pathCoordinates = isDirB && detailedPath ? [...detailedPath].reverse() : (detailedPath || []);

      const cleanLineName = String(selectedLine.name || '').toUpperCase().replace(/^PID_/i, '').replace(/^RM_/i, '').replace(/^ROME_/i, '').replace(/^L/, '');
      const lineVehicles = (vehicles || []).filter(v => {
        const vl = String(v.lineId || '').toUpperCase().replace(/^PID_/i, '').replace(/^RM_/i, '').replace(/^ROME_/i, '').replace(/^L/, '');
        return vl === cleanLineName;
      });

      const originVal = isDirB ? (pragueRouteStops[pragueRouteStops.length - 1]?.name || 'Początek') : (pragueRouteStops[0]?.name || 'Początek');
      const destinationVal = isDirB ? (pragueRouteStops[0]?.name || 'Koniec') : (pragueRouteStops[pragueRouteStops.length - 1]?.name || 'Koniec');

      return {
        name: selectedLine.name,
        type: selectedLine.category === 'metro' ? 'metro' : (selectedLine.category === 'tram' ? 'tram' : 'bus'),
        color: selectedLine.color || (isRome ? '#e11d48' : '#bd202e'),
        origin: originVal,
        destination: destinationVal,
        stops: stopsList,
        path: pathCoordinates,
        vehicles: lineVehicles,
        isSimulated: false
      };
    }

    if (selectedLine.isCustomRoute || (!LINES[selectedLine.id] && !LINES[selectedLine.name] && customRoutes && (customRoutes[selectedLine.id] || Object.values(customRoutes).some(r => r.lineId?.toUpperCase() === selectedLine.name?.toUpperCase())))) {
      const customRoute = (customRoutes && customRoutes[selectedLine.id]) ||
        Object.values(customRoutes || {}).find(r => r.lineId?.toUpperCase() === selectedLine.name?.toUpperCase());

      if (customRoute) {
        const isDirB = selectedVariant?.id === 'variant-1';
        const stopSequence = selectedVariant ? selectedVariant.stops : (isDirB ? (customRoute.returnStopIds || []) : (customRoute.stopIds || []));
        const routeWaypointsMap = isDirB ? (customRoute.returnWaypoints || {}) : (customRoute.waypoints || {});

        const fullPathCoords: [number, number][] = [];
        for (let i = 0; i < stopSequence.length; i++) {
          const sId = stopSequence[i];
          const sObj = getStopObject(sId, stops, customStops);
          if (sObj) {
            fullPathCoords.push([sObj.lat, sObj.lng]);
          }
          if (i < stopSequence.length - 1) {
            const nextId = stopSequence[i + 1];
            const legKey = `${sId}_${nextId}`;
            const wps = routeWaypointsMap[legKey];
            if (Array.isArray(wps)) {
              wps.forEach(wp => {
                if (typeof wp.lat === 'number' && typeof wp.lng === 'number') {
                  fullPathCoords.push([wp.lat, wp.lng]);
                }
              });
            }
          }
        }

        let accumulatedTime = 0;
        const stopsList = stopSequence.map((sId: string, idx: number) => {
          const stopObj = getStopObject(sId, stops, customStops);
          if (idx > 0) {
            const prevId = stopSequence[idx - 1];
            const prevObj = getStopObject(prevId, stops, customStops);
            if (stopObj && prevObj) {
              const dLat = (stopObj.lat - prevObj.lat) * Math.PI / 180;
              const dLon = (stopObj.lng - prevObj.lng) * Math.PI / 180;
              const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                        Math.cos(prevObj.lat * Math.PI / 180) * Math.cos(stopObj.lat * Math.PI / 180) *
                        Math.sin(dLon/2) * Math.sin(dLon/2);
              const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
              const distKm = 6371 * c;
              const minutes = Math.max(1, Math.round((distKm / 25) * 60));
              accumulatedTime += minutes;
            } else {
              accumulatedTime += 2;
            }
          }

          return {
            id: sId,
            name: getStopName(sId, stops, customStops),
            stopCode: stopObj?.stopCode,
            onDemand: stopObj?.onDemand || stopObj?.name?.includes('żądanie') || stopObj?.name?.includes('N/Ż'),
            lat: stopObj ? stopObj.lat : 54.35,
            lng: stopObj ? stopObj.lng : 18.64,
            timeMinutes: accumulatedTime
          };
        });

        const lineCode = customRoute.lineId || selectedLine.name;
        const firstStop = stopsList[0]?.name || 'Start';
        const lastStop = stopsList[stopsList.length - 1]?.name || 'Meta';

        const lineVehicles = (vehicles || []).filter(v => v?.lineId?.toUpperCase() === lineCode.toUpperCase());

        return {
          id: customRoute.id,
          name: lineCode,
          origin: firstStop,
          destination: lastStop,
          stops: stopsList,
          type: 'bus',
          color: (customRoute.color && customRoute.color !== '#0d9488') ? customRoute.color : '#38bdf8',
          path: fullPathCoords,
          isSimulated: true,
          vehicles: lineVehicles
        };
      }
    }

    const data = getOrCreateLineData(selectedLine.name, selectedLine.category);
    
    let stopSequence = selectedVariant ? [...selectedVariant.stops] : [...data.stops];
    let pathCoordinates = stopSequence
      .map(sId => getStopObject(sId, stops, customStops))
      .filter(Boolean)
      .map(s => [s!.lat, s!.lng] as [number, number]);

    // Map stop sequence to objects with accumulated travel times
    let accumulatedTime = 0;
    const stopsList = stopSequence.map((sId, idx) => {
      const stopObj = getStopObject(sId, stops, customStops);
      
      if (idx > 0) {
        const prevId = stopSequence[idx - 1];
        const prevObj = getStopObject(prevId, stops, customStops);
        if (stopObj && prevObj) {
          // Compute distance
          const lat1 = prevObj.lat;
          const lon1 = prevObj.lng;
          const lat2 = stopObj.lat;
          const lon2 = stopObj.lng;
          const dLat = (lat2 - lat1) * Math.PI / 180;
          const dLon = (lon2 - lon1) * Math.PI / 180;
          const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                    Math.sin(dLon/2) * Math.sin(dLon/2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
          const distKm = 6371 * c;
          
          // Assume 25 km/h average transit speed
          const minutes = Math.max(1, Math.round((distKm / 25) * 60));
          accumulatedTime += minutes;
        } else {
          accumulatedTime += 2;
        }
      }

      return {
        id: sId,
        name: getStopName(sId, stops, customStops),
        stopCode: stopObj?.stopCode,
        onDemand: stopObj?.onDemand || stopObj?.name?.includes('żądanie') || stopObj?.name?.includes('N/Ż'),
        lat: stopObj ? stopObj.lat : 54.35,
        lng: stopObj ? stopObj.lng : 18.64,
        timeMinutes: accumulatedTime
      };
    });

    // Filter vehicles moving on this line
    const baseLineVehicles = (vehicles || []).filter(v => v?.lineId === data.id || v?.lineId === data.name);
    let lineVehicles = baseLineVehicles;

    if (selectedVariant) {
      const varNameClean = (selectedVariant.name || '').toLowerCase().replace(/[\s\-_]/g, '');
      const matched = baseLineVehicles.filter(v => {
        const vDirClean = (v.direction || '').toLowerCase().replace(/[\s\-_]/g, '');
        return vDirClean.includes(varNameClean) || varNameClean.includes(vDirClean);
      });
      if (matched.length > 0) {
        lineVehicles = matched;
      }
    }

    let originVal = selectedVariant ? (customStops?.[selectedVariant.stops[0]]?.name || stops[selectedVariant.stops[0]]?.name || 'Początek') : data.origin;
    let destinationVal = selectedVariant ? selectedVariant.name : data.destination;

    // Clean up duplicate/mixed directions
    if (originVal && destinationVal) {
      destinationVal = stripDuplicatedOrigin(originVal, destinationVal);
    }

    return {
      name: data.name,
      type: data.type,
      color: data.color,
      origin: originVal,
      destination: destinationVal,
      stops: stopsList,
      path: pathCoordinates,
      vehicles: lineVehicles,
      isSimulated: data.isSimulated
    };
  }, [selectedLine, selectedVariant, vehicles, stops, linesLoaded, effTramColor, effBusColor, effNightColor, customRoutes, customStops, selectedCity, pragueRouteStops, selectedVariantId, detailedPath]);

  // Compute active vehicles by their nearest stop on the timeline
  const vehiclesByStop = useMemo(() => {
    if (!activeRoute || !activeRoute.vehicles) return {};
    const mapping: Record<string, typeof activeRoute.vehicles> = {};

    activeRoute.vehicles.forEach(v => {
      let closestStopId: string | null = null;
      let minDistance = Infinity;

      activeRoute.stops.forEach((stop: any) => {
        const dist = getDistance(v.lat, v.lng, stop.lat, stop.lng);
        if (dist < minDistance) {
          minDistance = dist;
          closestStopId = stop.id;
        }
      });

      // Map if within reasonable bounds (1.5 km fallback)
      if (closestStopId && minDistance < 1500) {
        if (!mapping[closestStopId]) {
          mapping[closestStopId] = [];
        }
        mapping[closestStopId].push(v);
      }
    });

    return mapping;
  }, [activeRoute]);

  // Handle Leaflet Map Initialization and Updates
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const stopMarkersRef = useRef<L.Marker[]>([]);
  const vehicleMarkersRef = useRef<L.Marker[]>([]);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // Effect 1: Draw route map, path polyline, and stop markers
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize();
    }
  }, [routeMapHeight]);

  useEffect(() => {
    if (!activeRoute || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    // Initialize map
    if (!mapInstanceRef.current && mapContainerRef.current) {
      if ((mapContainerRef.current as any)._leaflet_id) {
        (mapContainerRef.current as any)._leaflet_id = null;
      }
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        zoomControl: true,
        attributionControl: false,
        scrollWheelZoom: true,
        dragging: true
      }).setView([54.352, 18.646], 12);
    }

    const map = mapInstanceRef.current;
    if (!map) return;

    // Set or update Tile Layer to match theme
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const tileUrl = isLight
      ? 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

    tileLayerRef.current = L.tileLayer(tileUrl, {
      maxZoom: 19
    }).addTo(map);

    // Clear old polyline
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }
    // Clear old stop markers
    stopMarkersRef.current.forEach(m => m.remove());
    stopMarkersRef.current = [];

    // Determine route path coords
    let coords = activeRoute.path;
    if (detailedPath && detailedPath.length > 0) {
      coords = [...detailedPath];
      const firstStop = activeRoute.stops[0];
      const lastStop = activeRoute.stops[activeRoute.stops.length - 1];
      if (firstStop && lastStop) {
        const distToStart = Math.hypot(firstStop.lat - coords[0][0], firstStop.lng - coords[0][1]);
        const distToEnd = Math.hypot(firstStop.lat - coords[coords.length - 1][0], firstStop.lng - coords[coords.length - 1][1]);
        if (distToEnd < distToStart) {
          coords.reverse();
        }
      }
    }

    if (coords && coords.length > 0) {
      polylineRef.current = L.polyline(coords, {
        color: activeRoute.color,
        weight: 5,
        opacity: 0.85
      }).addTo(map);

      // Fit bounds safely (only once when line or direction changes!)
      try {
        map.fitBounds(polylineRef.current.getBounds(), { padding: [40, 40] });
      } catch (e) {
        map.setView(coords[0], 12);
      }

      // Draw stop sequence nodes
      activeRoute.stops.forEach((stop: any, idx: number) => {
        const stopHtml = `
          <div class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] shadow-md border-2 border-white select-none transition-transform hover:scale-125" style="background-color: #10b981; color: white;">
            ${idx + 1}
          </div>
        `;
        
        const stopIcon = L.divIcon({
          className: 'custom-timeline-marker',
          html: stopHtml,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const marker = L.marker([stop.lat, stop.lng], { icon: stopIcon })
          .addTo(map)
          .bindPopup(`
            <div class="p-1 font-sans">
              <p class="font-extrabold text-sm text-zinc-900">${stop.name}</p>
              <p class="text-xs text-zinc-500 mt-1">Kolejność na trasie: <strong>${idx + 1}</strong></p>
              <p class="text-[11px] text-zinc-400">Czas przejazdu: ${stop.timeMinutes} min</p>
            </div>
          `);

        marker.on('click', () => {
          setActiveTimetableStop(stop);
        });

        stopMarkersRef.current.push(marker);
      });
    }

    // Force map resize adjustment safely
    const resizeTimeout = setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);

    return () => {
      clearTimeout(resizeTimeout);
      stopMarkersRef.current.forEach(m => {
        try {
          m.remove();
        } catch (e) {}
      });
      stopMarkersRef.current = [];
      if (polylineRef.current) {
        try {
          polylineRef.current.remove();
        } catch (e) {}
        polylineRef.current = null;
      }
    };
  }, [selectedLine, selectedVariantId, detailedPath, isLight]);

  // Cleanup map instance completely on component unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.stop();
          mapInstanceRef.current.remove();
        } catch (e) {
          console.warn("Failed to remove map instance cleanly on unmount:", e);
        }
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Effect 2: Update dynamic vehicle markers without resetting zoom or map viewport bounds
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !activeRoute) return;

    // Clear old vehicle markers
    vehicleMarkersRef.current.forEach(m => {
      try {
        m.remove();
      } catch (e) {}
    });
    vehicleMarkersRef.current = [];

    // Draw active vehicles on the line going in this direction!
    activeRoute.vehicles.forEach(v => {
      const bearing = v.bearing || 0;
      const delayLabel = v.delayMinutes > 0 ? `+${v.delayMinutes}` : v.delayMinutes < 0 ? `${v.delayMinutes}` : '0';
      const vDelayHex = getDelayColorHex(v.delayMinutes, colorMarkersByDelay, invertedPunctuality);
      const customVehicleColor = getVehicleConfig(v.sideNumber, vehicleConfigs)?.color;
      const effectiveVehicleColor = colorMarkersByDelay ? vDelayHex : (customVehicleColor || activeRoute.color);

      const labelBgClass = isLight ? 'bg-white text-slate-800 border-slate-200' : 'bg-zinc-950 text-white border-zinc-800';
      const labelSideNumberClass = isLight ? 'text-slate-500' : 'text-zinc-400';

      const vHtml = `
        <div class="relative flex flex-col items-center select-none" id="sch_veh_${v.id}">
          <!-- Pulse ring animation if selected -->
          ${selectedVehicleId === v.id ? `
            <span class="absolute -inset-2 rounded-full border-2 border-emerald-400 animate-ping opacity-75"></span>
            <span class="absolute -inset-1 rounded-full border-2 border-emerald-400 opacity-60"></span>
          ` : ''}
          <!-- Badge Label -->
          <div class="px-2 py-0.5 ${labelBgClass} text-[9px] font-black border rounded shadow-lg whitespace-nowrap flex items-center gap-1">
            <span>${activeRoute.name}</span>
            <span class="${labelSideNumberClass} text-[8px] font-mono font-medium">#${v.sideNumber}</span>
          </div>
          <!-- Circle Carrier -->
          <div class="w-8 h-8 rounded-full bg-white flex items-center justify-center border-2 shadow-xl relative" style="border-color: ${effectiveVehicleColor}; color: ${effectiveVehicleColor};">
            <svg class="h-4.5 w-4.5 fill-current" viewBox="0 0 24 24" style="transform: rotate(${bearing}deg); transition: transform 0.3s ease;">
              <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
            </svg>
            <!-- Delay dot badge -->
            <span class="absolute -bottom-1 -right-1 text-[8px] font-extrabold text-white px-1 rounded border border-white select-none" style="background-color: ${vDelayHex}">
              ${delayLabel}
            </span>
          </div>
        </div>
      `;

      const vIcon = L.divIcon({
        className: 'custom-active-vehicle',
        html: vHtml,
        iconSize: [44, 52],
        iconAnchor: [22, 26]
      });

      const marker = L.marker([v.lat, v.lng], { icon: vIcon })
        .addTo(map)
        .on('click', () => {
          setSelectedVehicleId(prev => prev === v.id ? null : v.id);
        })
        .bindPopup(`
          <div class="p-2 font-sans text-xs ${isLight ? 'text-slate-800' : 'text-zinc-100'}">
            <p class="font-extrabold">${(activeRoute.type === 'train' || activeRoute.type === 'rail' || (activeRoute as any).category === 'rail') ? 'Pociąg' : (activeRoute.type === 'tram' ? 'Tramwaj' : 'Autobus')} Linii ${activeRoute.name}</p>
            <div class="border-t ${isLight ? 'border-slate-100' : 'border-zinc-800'} my-1.5"></div>
            <p class="font-bold">${language === 'pl' ? 'Numer boczny' : 'Side number'}: <span class="font-mono">${v.sideNumber}</span></p>
            <p class="${isLight ? 'text-slate-600' : 'text-zinc-400'} mt-0.5">${language === 'pl' ? 'Kierunek' : 'Direction'}: ${v.direction || (language === 'pl' ? 'Brak danych' : 'No data')}</p>
            <p class="${isLight ? 'text-slate-600' : 'text-zinc-400'}">${language === 'pl' ? 'Opóźnienie' : 'Delay'}: ${v.delayMinutes} min</p>
            <p class="${isLight ? 'text-slate-400' : 'text-zinc-500'} text-[10px] mt-1">${v.model || ''}</p>
          </div>
        `);

      vehicleMarkersRef.current.push(marker);
    });

    return () => {
      vehicleMarkersRef.current.forEach(m => {
        try {
          m.remove();
        } catch (e) {}
      });
      vehicleMarkersRef.current = [];
    };
  }, [activeRoute?.vehicles, vehicles, isLight, language, selectedVehicleId]);

  // Generate deterministic/real timetables for stops clicked
  const timetableGrid = useMemo(() => {
    const days = {
      weekday: [] as { hour: number; minutes: { minute: number; brigade: string; tripId: string }[] }[],
      saturday: [] as { hour: number; minutes: { minute: number; brigade: string; tripId: string }[] }[],
      sunday: [] as { hour: number; minutes: { minute: number; brigade: string; tripId: string }[] }[]
    };

    const buildHours = (deps: any[]) => {
      const hoursMap: Record<number, { minute: number; brigade: string; tripId: string; headsign: string }[]> = {};
      for (let h = 0; h <= 23; h++) {
        hoursMap[h] = [];
      }
      deps.forEach(d => {
        const parts = d.departureTime.split(':');
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (!isNaN(h) && !isNaN(m) && h >= 0 && h <= 23) {
          if (!hoursMap[h].some(x => x.minute === m)) {
            hoursMap[h].push({
              minute: m,
              brigade: d.brigade || '',
              tripId: d.tripId || '',
              headsign: d.headsign || d.stopHeadsign || d.direction || ''
            });
          }
        }
      });
      return Object.entries(hoursMap).map(([hStr, mins]) => ({
        hour: parseInt(hStr, 10),
        minutes: mins.sort((a, b) => a.minute - b.minute)
      })).sort((a, b) => {
        const normalA = a.hour < 4 ? a.hour + 24 : a.hour;
        const normalB = b.hour < 4 ? b.hour + 24 : b.hour;
        return normalA - normalB;
      });
    };

    const getDirectionGroup = (variant: any): number => {
      if (!uniqueVariants || uniqueVariants.length <= 1) return 0;
      const v0 = uniqueVariants[0];
      if (!v0 || variant === v0 || variant?.id === v0?.id) return 0;

      const vStops = variant?.stops || [];
      const v0Stops = v0?.stops || [];

      if (vStops.length > 0 && v0Stops.length > 0) {
        const vStart = vStops[0];
        const vLast = vStops[vStops.length - 1];
        const v0Start = v0Stops[0];
        const v0Last = v0Stops[v0Stops.length - 1];

        if (vStart === v0Start || (vStops.length >= 2 && v0Stops.length >= 2 && vStops[1] === v0Stops[1])) {
          return 0;
        }
        if (vLast === v0Last) {
          return 0;
        }
        if (vStart === v0Last || vLast === v0Start) {
          return 1;
        }
      }

      const vNorm = normalizeHeadsign(variant?.name || '');
      const v0Norm = normalizeHeadsign(v0?.name || '');
      if (vNorm && v0Norm && (vNorm === v0Norm || vNorm.includes(v0Norm) || v0Norm.includes(vNorm))) {
        return 0;
      }

      const idx = uniqueVariants.findIndex((x: any) => x.id === variant?.id);
      return idx > 0 ? 1 : 0;
    };

    if (timetableData) {
      const filterAndGroup = (deps: any[]) => {
        // Filter by line name
        let filtered = deps.filter((d: any) => formatLineName(String(d.routeId || d.routeShortName)) === formatLineName(String(selectedLine?.name)));

        // Always hide trips to/from depot and technical runs!
        filtered = filtered.filter((d: any) => {
          const dir = String(d.stopHeadsign || d.headsign || d.direction || '').toLowerCase();
          return !(
            dir.includes('zajezd') ||
            dir.includes('baza') ||
            dir.includes('depot') ||
            dir.includes('technic') ||
            dir.includes('służbow') ||
            dir.includes('sluzbow') ||
            dir.includes('awaryjn') ||
            dir.includes('zjazd') ||
            dir.includes('przejazd tech')
          );
        });

        // Filter by selected variant direction group (combining main and sub/extended variants in the same direction)
        if (selectedVariant && selectedVariant.name && uniqueVariants.length > 0) {
          const selectedDirGroup = getDirectionGroup(selectedVariant);
          const vDir = normalizeHeadsign(selectedVariant.name);

          filtered = filtered.filter((d: any) => {
            const dDir = normalizeHeadsign(d.headsign || d.direction || d.stopHeadsign || '');
            if (!dDir || !vDir) return true;

            // Direct exact or substring match
            if (dDir === vDir || dDir.includes(vDir) || vDir.includes(dDir)) {
              return true;
            }

            // Find best matching variant for departure's headsign
            let bestMatchIndex = -1;
            let maxScore = 0;

            uniqueVariants.forEach((v: any, idx: number) => {
              const oDir = normalizeHeadsign(v.name);
              if (!oDir) return;

              let score = 0;
              if (dDir === oDir) {
                score = 100;
              } else if (dDir.includes(oDir)) {
                score = oDir.length + 10;
              } else if (oDir.includes(dDir)) {
                score = dDir.length + 5;
              }

              if (score > maxScore) {
                maxScore = score;
                bestMatchIndex = idx;
              }
            });

            if (bestMatchIndex !== -1) {
              const bestVariant = uniqueVariants[bestMatchIndex];
              const departureDirGroup = getDirectionGroup(bestVariant);
              return departureDirGroup === selectedDirGroup;
            }

            return true;
          });
        }

        if (filtered.length > 0 && activeTimetableStop) {
          filtered = filtered.filter((d: any) => {
            const dir = String(d.stopHeadsign || d.headsign || d.direction || '').toLowerCase();
            if (dir.includes('przyjazd') || dir.includes('arrival')) {
              return false;
            }
            if (isSameTerminal(dir, activeTimetableStop.name || '')) {
              return false;
            }
            return true;
          });
        }

        return buildHours(filtered);
      };

      days.weekday = filterAndGroup(timetableData.weekdayDepartures || []);
      days.saturday = filterAndGroup(timetableData.saturdayDepartures || []);
      days.sunday = filterAndGroup(timetableData.sundayDepartures || []);

      return days;
    }

    return days;
  }, [activeTimetableStop, activeRoute, timetableData, selectedVariant, uniqueVariants, selectedLine, hideArrivalsAtTerminalStops]);

  const [timetableDayTab, setTimetableDayTab] = useState<'weekday' | 'saturday' | 'sunday'>(() => {
    const day = new Date().getDay(); // 0 is Sunday, 6 is Saturday, 1-5 is weekday
    if (day === 0) return 'sunday';
    if (day === 6) return 'saturday';
    return 'weekday';
  });
  const [hideTimetableHighlights, setHideTimetableHighlights] = useState<boolean>(false);

  const upcomingInfo = useMemo(() => {
    if (!activeTimetableStop || !timetableGrid) return null;

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const dayMinutesCurrent = currentHour * 60 + currentMinute;
    const todayDay = now.getDay();
    const todayDefaultTab: 'weekday' | 'saturday' | 'sunday' = 
      todayDay === 0 ? 'sunday' : todayDay === 6 ? 'saturday' : 'weekday';

    let daySequence: ('weekday' | 'saturday' | 'sunday')[];
    if (todayDay === 6) {
      daySequence = ['saturday', 'sunday', 'weekday'];
    } else if (todayDay === 0) {
      daySequence = ['sunday', 'weekday', 'saturday'];
    } else {
      daySequence = ['weekday', 'saturday', 'sunday'];
    }

    const todayEntries = timetableGrid[todayDefaultTab] || [];
    let closestHour = -1;
    let closestMin = -1;
    let minDiff = Infinity;

    todayEntries.forEach(({ hour, minutes }) => {
      minutes.forEach((mObj) => {
        const m = typeof mObj === 'object' ? mObj.minute : mObj;
        const depMin = hour * 60 + m;
        if (depMin >= dayMinutesCurrent) {
          const diff = depMin - dayMinutesCurrent;
          if (diff < minDiff) {
            minDiff = diff;
            closestHour = hour;
            closestMin = m;
          }
        }
      });
    });

    if (closestHour !== -1) {
      return {
        targetTab: todayDefaultTab,
        hour: closestHour,
        min: closestMin,
        isToday: true
      };
    }

    for (let i = 1; i < daySequence.length; i++) {
      const nextTab = daySequence[i];
      const nextEntries = (timetableGrid[nextTab] || []).filter(({ minutes }) => minutes.length > 0);
      if (nextEntries.length > 0) {
        const firstHourItem = nextEntries[0];
        const mObj = firstHourItem.minutes[0];
        const m = typeof mObj === 'object' ? mObj.minute : mObj;
        return {
          targetTab: nextTab,
          hour: firstHourItem.hour,
          min: m,
          isToday: false
        };
      }
    }

    return {
      targetTab: todayDefaultTab,
      hour: -1,
      min: -1,
      isToday: true
    };
  }, [activeTimetableStop, timetableGrid]);

  useEffect(() => {
    if (activeTimetableStop && upcomingInfo) {
      setTimetableDayTab(upcomingInfo.targetTab);
    }
  }, [activeTimetableStop?.id, activeTimetableStop?.stopCode, upcomingInfo?.targetTab]);

  const todayDay = new Date().getDay();
  const isTabToday = (timetableDayTab === 'sunday' && todayDay === 0) ||
                     (timetableDayTab === 'saturday' && todayDay === 6) ||
                     (timetableDayTab === 'weekday' && todayDay >= 1 && todayDay <= 5);

  const dynamicTramLines = useMemo<string[]>(() => {
    return [];
  }, []);

  const dynamicBusLines = useMemo<string[]>(() => {
    return [];
  }, []);

  const dynamicNightLines = useMemo<string[]>(() => {
    return [];
  }, []);

  const dynamicTrolleyLines = useMemo<string[]>(() => {
    return [];
  }, []);

  // Filtering lines based on search query
  const filteredTramLines = useMemo(() => {
    return dynamicTramLines.filter(line => line.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  }, [dynamicTramLines, searchQuery]);

  const filteredBusLines = useMemo(() => {
    return dynamicBusLines.filter(line => line.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  }, [dynamicBusLines, searchQuery]);

  const filteredNightLines = useMemo(() => {
    return dynamicNightLines.filter(line => line.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  }, [dynamicNightLines, searchQuery]);

  const filteredTrolleyLines = useMemo(() => {
    return dynamicTrolleyLines.filter(line => line.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  }, [dynamicTrolleyLines, searchQuery]);

  const dynamicMetroLines = useMemo<string[]>(() => {
    return [];
  }, []);

  const filteredMetroLines = useMemo(() => {
    return dynamicMetroLines.filter(line => line.includes(searchQuery.trim()));
  }, [dynamicMetroLines, searchQuery]);

  const dynamicSeasonalLines = useMemo<string[]>(() => {
    return [];
  }, []);

  const pragueRoutesCombined = useMemo(() => {
    const rawList = pragueRoutesData && pragueRoutesData.length > 0 ? pragueRoutesData : [];
    const combined = [...rawList];
    const seenNames = new Set(combined.map(r => r.name.toUpperCase()));
    for (const fb of PRAGUE_FALLBACK_ROUTES) {
      if (!seenNames.has(fb.name.toUpperCase())) {
        combined.push(fb);
        seenNames.add(fb.name.toUpperCase());
      }
    }
    return combined;
  }, [pragueRoutesData]);

  const getPragueRouteCategory = (route: any): string => {
    const name = String(route.name || '').trim().toUpperCase();
    const type = String(route.type || '').toLowerCase();
    const title = String(route.title || '').toLowerCase();
    const isNight = !!route.isNight || route.is_night === true;

    // 1. Metro
    if (type === 'metro' || ['A', 'B', 'C'].includes(name)) {
      return 'prague-metro';
    }
    // 2. Funicular (Wyciąg linowy)
    if (name === 'LD' || name === 'PED' || title.includes('lanová') || title.includes('lanovka') || title.includes('funicular') || type === 'funicular') {
      return 'prague-funicular';
    }
    // 3. Ferries (Promy)
    if (type === 'ferry' || (name.startsWith('P') && /^[P]\d+$/.test(name))) {
      return 'prague-ferries';
    }
    // 4. Replacement Transport (Transport zastępczy)
    if (name.startsWith('X') || name.startsWith('DDK') || title.includes('náhradní') || title.includes('replacement') || title.includes('zastępczy')) {
      return 'prague-replacement';
    }
    // 5. Special Lines
    if (['41', '42', '43', '45', 'H1', 'K', 'AE'].includes(name) || title.includes('historick') || title.includes('nostalgic') || title.includes('retro') || title.includes('zvláštn') || title.includes('special')) {
      return 'prague-special';
    }
    // 6. Night Transport
    if (isNight || name.startsWith('9') || (parseInt(name) >= 91 && parseInt(name) <= 99) || (parseInt(name) >= 901 && parseInt(name) <= 960)) {
      return 'prague-night';
    }
    // 7. School Lines
    if (parseInt(name) >= 251 && parseInt(name) <= 280) {
      return 'prague-school';
    }
    // 8. Trolejbusy (Trolleybuses)
    if (type === 'trolleybus' || ['58', '59'].includes(name)) {
      return 'prague-trolleybuses';
    }
    // 9. Trams (Tramwaje)
    if (type === 'tram') {
      return 'prague-trams';
    }
    // 10. Trains (Pociągi)
    if (type === 'train' || name.startsWith('S') || name.startsWith('R')) {
      return 'prague-trains';
    }
    // 11. Suburban Buses (Autobusy podmiejskie)
    if (type === 'bus' && (route.isRegional || parseInt(name) >= 300)) {
      return 'prague-buses-suburban';
    }
    // 12. City Buses (Autobusy miejskie)
    if (type === 'bus') {
      return 'prague-buses-city';
    }

    return 'prague-buses-city';
  };

  const getBasePragueCategory = (route: any): string => {
    const rName = String(route?.name || '').trim().toUpperCase();
    if (route?.type === 'metro' || ['A', 'B', 'C'].includes(rName)) return 'metro';
    if (route?.type === 'tram') return 'tram';
    if (route?.type === 'train' || rName.startsWith('S') || rName.startsWith('R')) return 'train';
    if (route?.type === 'ferry') return 'ferry';
    if (route?.type === 'funicular' || rName === 'LD') return 'funicular';
    return 'bus';
  };

  const pragueCategorizedAndFiltered = useMemo(() => {
    const list = pragueRoutesCombined;
    const q = searchQuery.trim().toLowerCase();
    
    const searchedList = q 
      ? list.filter(r => r.name.toLowerCase().includes(q) || (r.title && r.title.toLowerCase().includes(q)))
      : list;

    const groups: Record<string, any[]> = {
      'prague-metro': [],
      'prague-trams': [],
      'prague-buses-city': [],
      'prague-buses-suburban': [],
      'prague-trolleybuses': [],
      'prague-trains': [],
      'prague-funicular': [],
      'prague-ferries': [],
      'prague-night': [],
      'prague-replacement': [],
      'prague-school': [],
      'prague-special': []
    };

    for (const r of searchedList) {
      const cat = getPragueRouteCategory(r);
      if (groups[cat]) {
        groups[cat].push(r);
      }
    }

    return groups;
  }, [pragueRoutesCombined, searchQuery]);

  const romeRoutesCombined = useMemo(() => {
    const map = new Map<string, any>();
    ROME_DEFAULT_ROUTES.forEach(r => map.set(r.name.toUpperCase(), r));
    (romeRoutesData || []).forEach(r => {
      const nm = String(r.name || r.shortName || '').toUpperCase();
      if (nm) {
        map.set(nm, {
          id: r.id || r.lineId || `RM_${nm}`,
          name: nm,
          title: r.title || r.longName || '',
          type: r.type || 'bus',
          color: r.color || (r.type === 'metro' ? '#E24A1F' : r.type === 'tram' ? '#0d9488' : '#e11d48')
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const na = parseInt(a.name, 10);
      const nb = parseInt(b.name, 10);
      if (isNaN(na) && isNaN(nb)) return a.name.localeCompare(b.name);
      if (isNaN(na)) return 1;
      if (isNaN(nb)) return -1;
      return na - nb;
    });
  }, [romeRoutesData]);

  const getRomeRouteCategory = (route: any): string => {
    const name = String(route.name || '').trim().toUpperCase();
    const type = String(route.type || '').toLowerCase();
    if (type === 'metro' || ['A', 'B', 'B1', 'C', 'MA', 'MB', 'MB1', 'MC'].includes(name)) return 'rome-metro';
    if (type === 'tram' || ['2', '3', '5', '8', '14', '19'].includes(name)) return 'rome-trams';
    if (type === 'trolleybus' || type === 'filobus' || ['60', '74', '90'].includes(name)) return 'rome-filobus';
    if (type === 'night' || name.startsWith('N') || name.startsWith('n')) return 'rome-night';
    return 'rome-buses-city';
  };

  const romeCategorizedAndFiltered = useMemo(() => {
    const list = romeRoutesCombined;
    const q = searchQuery.trim().toLowerCase();
    
    const searchedList = q 
      ? list.filter(r => r.name.toLowerCase().includes(q) || (r.title && r.title.toLowerCase().includes(q)))
      : list;

    const groups: Record<string, any[]> = {
      'rome-metro': [],
      'rome-trams': [],
      'rome-filobus': [],
      'rome-buses-city': [],
      'rome-night': []
    };

    for (const r of searchedList) {
      const cat = getRomeRouteCategory(r);
      if (groups[cat]) {
        groups[cat].push(r);
      }
    }

    return groups;
  }, [romeRoutesCombined, searchQuery]);

  const viennaRoutesCombined = useMemo(() => {
    const map = new Map<string, any>();
    (viennaRoutesData || []).forEach(r => {
      const nm = String(r.name || r.id || '').toUpperCase();
      if (nm) {
        map.set(nm, {
          id: r.id || `WIEN_${nm}`,
          name: nm,
          title: r.title || '',
          type: r.type || (['U1', 'U2', 'U3', 'U4', 'U6'].includes(nm) ? 'metro' : /^[A-Z0-9]+[A-Z]$/.test(nm) || nm.startsWith('N') ? 'bus' : 'tram'),
          color: r.color || (['U1', 'U2', 'U3', 'U4', 'U6'].includes(nm) ? (nm === 'U1' ? '#e2001a' : nm === 'U2' ? '#a55c9e' : nm === 'U3' ? '#ee7d00' : nm === 'U4' ? '#009640' : '#9d6932') : (r.type === 'tram' || ['D', 'O', '1', '2', '5', '6', '9', '10', '11', '18', '25', '26', '30', '31', '33', '37', '38', '40', '41', '42', '43', '44', '46', '49', '52', '60', '62', '71'].includes(nm)) ? '#dc2626' : nm.startsWith('N') ? '#4f46e5' : '#2563eb')
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const na = parseInt(a.name, 10);
      const nb = parseInt(b.name, 10);
      if (isNaN(na) && isNaN(nb)) return a.name.localeCompare(b.name);
      if (isNaN(na)) return 1;
      if (isNaN(nb)) return -1;
      return na - nb;
    });
  }, [viennaRoutesData]);

  const getViennaRouteCategory = (route: any): string => {
    const name = String(route.name || '').trim().toUpperCase();
    const type = String(route.type || '').toLowerCase();
    if (type === 'metro' || ['U1', 'U2', 'U3', 'U4', 'U6'].includes(name)) return 'vienna-ubahn';
    if (type === 'tram' || ['D', 'O', '1', '2', '5', '6', '9', '10', '11', '18', '25', '26', '30', '31', '33', '37', '38', '40', '41', '42', '43', '44', '46', '49', '52', '60', '62', '71'].includes(name)) return 'vienna-trams';
    if (type === 'night' || name.startsWith('N')) return 'vienna-night';
    return 'vienna-buses-city';
  };

  const viennaCategorizedAndFiltered = useMemo(() => {
    const list = viennaRoutesCombined;
    const q = searchQuery.trim().toLowerCase();
    
    const searchedList = q 
      ? list.filter(r => r.name.toLowerCase().includes(q) || (r.title && r.title.toLowerCase().includes(q)))
      : list;

    const groups: Record<string, any[]> = {
      'vienna-ubahn': [],
      'vienna-trams': [],
      'vienna-buses-city': [],
      'vienna-night': []
    };

    for (const r of searchedList) {
      const cat = getViennaRouteCategory(r);
      if (groups[cat]) {
        groups[cat].push(r);
      }
    }

    return groups;
  }, [viennaRoutesCombined, searchQuery]);

  const viennaCategories = [
    { id: 'vienna-ubahn', labelPl: 'Metro U-Bahn', labelEn: 'U-Bahn Underground', labelCs: 'Metro U-Bahn', icon: Train, color: 'bg-red-600' },
    { id: 'vienna-trams', labelPl: 'Tramwaje (Straßenbahn)', labelEn: 'Trams', labelCs: 'Tramvaje', icon: Train, color: 'bg-red-500' },
    { id: 'vienna-buses-city', labelPl: 'Autobusy dzienne', labelEn: 'Day Buses', labelCs: 'Denní autobusy', icon: Bus, color: 'bg-blue-600' },
    { id: 'vienna-night', labelPl: 'Linie nocne (NightLine)', labelEn: 'NightLine', labelCs: 'Noční linky', icon: Bus, color: 'bg-indigo-600' }
  ];

  const ostravaRoutesCombined = useMemo(() => {
    const map = new Map<string, any>();
    (ostravaRoutesData || []).forEach(r => {
      const nm = String(r.name || r.id || '').toUpperCase();
      if (nm) {
        const num = parseInt(nm, 10);
        const type = r.type || (!isNaN(num) && num >= 101 && num <= 113 ? 'trolleybus' : !isNaN(num) && num < 20 ? 'tram' : 'bus');
        const color = r.color || (type === 'tram' ? '#009ad5' : type === 'trolleybus' ? '#006699' : '#0284c7');
        map.set(r.id || nm, {
          id: r.id || `OST_${nm}`,
          name: nm,
          title: r.title || r.destination || '',
          type,
          stopsCount: r.stopsCount || (Array.isArray(r.stops) ? r.stops.length : 0),
          stops: r.stops || [],
          carrier: r.carrier || 'DPO Ostrava (ODIS)',
          color,
          isOstrava: true
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const na = parseInt(a.name, 10);
      const nb = parseInt(b.name, 10);
      if (isNaN(na) && isNaN(nb)) return a.name.localeCompare(b.name);
      if (isNaN(na)) return 1;
      if (isNaN(nb)) return -1;
      return na - nb;
    });
  }, [ostravaRoutesData]);

  const getOstravaRouteCategory = (route: any): string => {
    const name = String(route.name || '').trim().toUpperCase();
    const type = String(route.type || '').toLowerCase();
    const num = parseInt(name, 10);
    if (type === 'tram' || (!isNaN(num) && num < 20)) return 'ostrava-trams';
    if (type === 'trolleybus' || type === 'trolley' || (!isNaN(num) && num >= 101 && num <= 113)) return 'ostrava-trolleys';
    if (!isNaN(num) && num >= 200) return 'ostrava-regional';
    return 'ostrava-buses';
  };

  const ostravaCategorizedAndFiltered = useMemo(() => {
    const list = ostravaRoutesCombined;
    const q = searchQuery.trim().toLowerCase();
    
    const searchedList = q 
      ? list.filter(r => r.name.toLowerCase().includes(q) || (r.title && r.title.toLowerCase().includes(q)))
      : list;

    const groups: Record<string, any[]> = {
      'ostrava-trams': [],
      'ostrava-trolleys': [],
      'ostrava-buses': [],
      'ostrava-regional': []
    };

    for (const r of searchedList) {
      const cat = getOstravaRouteCategory(r);
      if (groups[cat]) {
        groups[cat].push(r);
      }
    }

    return groups;
  }, [ostravaRoutesCombined, searchQuery]);

  const ostravaCategories = [
    { id: 'ostrava-trams', labelPl: 'Tramwaje DPO (Tramvaje)', labelEn: 'DPO Trams', labelCs: 'Tramvaje DPO', icon: Train, color: 'bg-sky-500' },
    { id: 'ostrava-trolleys', labelPl: 'Trolejbusy DPO (Trolejbusy)', labelEn: 'DPO Trolleybuses', labelCs: 'Trolejbusy DPO', icon: Bus, color: 'bg-blue-600' },
    { id: 'ostrava-buses', labelPl: 'Autobusy miejskie DPO', labelEn: 'DPO City Buses', labelCs: 'Městské autobusy DPO', icon: Bus, color: 'bg-cyan-600' },
    { id: 'ostrava-regional', labelPl: 'Linie regionalne ODIS', labelEn: 'ODIS Regional Lines', labelCs: 'Regionální linky ODIS', icon: Bus, color: 'bg-indigo-600' }
  ];

  if (linesLoaded === 0 && selectedCity !== 'Praha' && selectedCity !== 'Roma' && selectedCity !== 'Milano' && selectedCity !== 'Ostrawa' && selectedCity !== 'Wiedeń' && selectedCity !== 'Wien') {
    return (
      <div id="schedules_panel" className={`w-full h-full flex flex-col items-center justify-center p-8 transition-colors duration-200 ${wrapperBg}`}>
        <div className="flex flex-col items-center justify-center gap-4 text-center max-w-sm select-none">
          <div className="relative flex items-center justify-center">
            <RefreshCw className="h-10 w-10 text-rose-500 animate-spin" />
            <i className="fa-solid fa-bus-simple text-rose-500 text-sm absolute"></i>
          </div>
          <div className="space-y-1.5">
            <h2 className={`text-base font-black tracking-wide uppercase ${textHeading}`}>
              {st('Trwa ładowanie...', 'Loading...', 'Načítání...')}
            </h2>
            <p className="text-xs text-zinc-400 font-medium leading-relaxed">
              {st(
                'Pobieranie bazy danych przystanków, linii i rozkładów jazdy. Proszę czekać.',
                'Downloading stops, lines, and schedules database. Please wait.',
                'Stahování databáze zastávek, linek a jízdních řádů. Prosím čekejte.'
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="schedules_panel" className={`w-full h-full flex flex-col md:flex-row transition-colors duration-200 ${wrapperBg}`}>
      
      {/* Category Selection Grid (Main View) */}
      {!selectedLine ? (
        <div className={`flex-1 p-6 flex flex-col overflow-y-auto custom-scrollbar relative transition-colors duration-200 ${contentBg}`}>
          <div className="w-full max-w-4xl mx-auto flex flex-col pb-10">
            
            {/* Header section with back to map button */}
            <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4 mb-6 ${borderLight}`}>
              <div className="flex items-center gap-3">
                <button
                  onClick={onToggleSidebar}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                  }`}
                  title="Menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="flex flex-col text-left">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className={`text-2xl font-black tracking-tight ${textHeading}`}>
                      {st('Rozkłady Jazdy', 'Schedules', 'Jízdní řády')}
                    </h1>
                  </div>

                  {/* Subtitle bar with Agency selector dropdown moved to the left */}
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    {selectedCity === 'Wiedeń' || selectedCity === 'Wien' ? (
                      <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-black border shadow-sm select-none ${
                        isLight
                          ? 'bg-red-500/10 text-red-800 border-red-500/30'
                          : 'bg-red-500/15 text-red-300 border-red-500/30'
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                        <span>Wiener Linien (Wiedeń)</span>
                      </div>
                    ) : selectedCity === 'Roma' ? (
                      <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-black border shadow-sm select-none ${
                        isLight
                          ? 'bg-amber-500/10 text-amber-800 border-amber-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                        <span>ATAC Roma (Roma Mobilità)</span>
                      </div>
                    ) : selectedCity === 'Praha' ? (
                      <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-black border shadow-sm select-none ${
                        isLight
                          ? 'bg-rose-500/10 text-rose-800 border-rose-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                        <span>Praha (PID)</span>
                      </div>
                    ) : selectedCity === 'Milano' ? (
                      <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-black border shadow-sm select-none ${
                        isLight
                          ? 'bg-amber-500/10 text-amber-800 border-amber-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                        <span>ATM Milano</span>
                      </div>
                    ) : selectedCity === 'Ostrawa' ? (
                      <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-black border shadow-sm select-none ${
                        isLight
                          ? 'bg-sky-500/10 text-sky-800 border-sky-500/30'
                          : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse shrink-0" />
                        <span>DPO Ostrava</span>
                      </div>
                    ) : (
                      <div className="relative inline-block text-left">
                        <button
                          onClick={() => setIsAgencyMenuOpen(!isAgencyMenuOpen)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer border shadow-xs ${
                            isLight
                              ? 'bg-emerald-500/10 text-emerald-800 border-emerald-500/30 hover:bg-emerald-500/20'
                              : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                          }`}
                          title="Wybierz organizatora z rozwijanego menu"
                        >
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            {selectedAgency === 'rome' && 'ATAC Roma (Roma Mobilità)'}
                            {selectedAgency === 'prague' && 'PID Praha (DPP)'}
                            {selectedAgency === 'milano' && 'ATM Milano'}
                            {selectedAgency === 'ostrava' && 'DPO Ostrava'}
                            {selectedAgency === 'vienna' && 'Wiener Linien (Wien)'}
                            {selectedAgency === 'all' && 'Wszystkie rozkłady'}
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 transition-transform duration-200 ${isAgencyMenuOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Floating Dropdown Menu */}
                        {isAgencyMenuOpen && (
                          <>
                            {/* Backdrop to close on click outside */}
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => setIsAgencyMenuOpen(false)}
                            />

                            <div
                              className={`absolute left-0 top-full mt-2 w-72 rounded-2xl shadow-2xl border p-2 z-50 transition-all ${
                                isLight
                                  ? 'bg-white border-slate-200 text-slate-800'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-100'
                              }`}
                            >
                              <div className="px-3 py-1.5 border-b border-zinc-500/10 mb-1 flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                                  Wybierz organizatora
                                </span>
                                <button onClick={() => setIsAgencyMenuOpen(false)} className="text-zinc-400 hover:text-zinc-200">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Option 1: PID Praha */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('prague');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'prague'
                                    ? isLight ? 'bg-red-50 text-red-900 font-bold border border-red-200' : 'bg-red-500/15 text-red-300 font-bold border border-red-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    PID Praha
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">Metro, tramvaje, autobusy i pociągi Esko</span>
                                </div>
                                {selectedAgency === 'prague' && <CheckCircle2 className="w-4 h-4 text-red-500 shrink-0" />}
                              </button>

                              {/* Option: Roma ATAC */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('rome');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'rome'
                                    ? isLight ? 'bg-amber-50 text-amber-900 font-bold border border-amber-200' : 'bg-amber-500/15 text-amber-300 font-bold border border-amber-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    Roma (ATAC)
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">Metropolitana, tramwaje i autobusy</span>
                                </div>
                                {selectedAgency === 'rome' && <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />}
                              </button>

                              {/* Option: Milano ATM */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('milano');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'milano'
                                    ? isLight ? 'bg-rose-50 text-rose-900 font-bold border border-rose-200' : 'bg-rose-500/15 text-rose-300 font-bold border border-rose-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    Milano (ATM)
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">Metropolitana (M1-M5), tramwaje, autobusy</span>
                                </div>
                                {selectedAgency === 'milano' && <CheckCircle2 className="w-4 h-4 text-rose-500 shrink-0" />}
                              </button>

                              {/* Option: Ostrava DPO */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('ostrava');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'ostrava'
                                    ? isLight ? 'bg-sky-50 text-sky-900 font-bold border border-sky-200' : 'bg-sky-500/15 text-sky-300 font-bold border border-sky-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    Ostrava (DPO)
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">Tramvaje, trolejbusy i autobusy miejskie</span>
                                </div>
                                {selectedAgency === 'ostrava' && <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0" />}
                              </button>

                              {/* Option: Vienna Wiener Linien */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('vienna');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'vienna'
                                    ? isLight ? 'bg-red-50 text-red-900 font-bold border border-red-200' : 'bg-red-500/15 text-red-300 font-bold border border-red-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    Wien (Wiener Linien)
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">U-Bahn, Straßenbahn, Autobusy</span>
                                </div>
                                {selectedAgency === 'vienna' && <CheckCircle2 className="w-4 h-4 text-red-500 shrink-0" />}
                              </button>

                              {/* Option: Wszystkie rozkłady */}
                              <button
                                onClick={() => {
                                  setSelectedAgency('all');
                                  setIsAgencyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selectedAgency === 'all'
                                    ? isLight ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30'
                                    : isLight ? 'hover:bg-slate-100' : 'hover:bg-zinc-800'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="flex items-center gap-1.5 font-bold">
                                    Wszystkie sieci
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-normal">Wszystkie linie i rozkłady</span>
                                </div>
                                {selectedAgency === 'all' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    <span className="text-xs text-zinc-400 font-medium">
                      • {st('Wybierz linię z poniższej listy', 'Choose a route from the list below', 'Vyberte linku ze seznamu níže')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Search line input */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <input
                    ref={schedulesSearchInputRef}
                    autoFocus
                    type="text"
                    placeholder={st('Wpisz numer linii...', 'Search line number...', 'Zadejte číslo linky...')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`w-full pl-9 pr-4 py-2 rounded-xl text-xs font-semibold focus:outline-none transition-all ${inputBg}`}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-3 top-2.5 text-zinc-400 hover:text-zinc-200">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Main Categories matching the requested image layout */}
            <div className="space-y-8 max-w-3xl mx-auto w-full text-left">

              {/* Ostrava Quick Navigation Buttons */}
              {(selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedAgency === 'all') && (
                <div className="mb-6 w-full scroll-mt-20">
                  <p className={`text-[11px] uppercase tracking-wider font-extrabold mb-2.5 ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {st('Szybka nawigacja po kategoriach (DPO & ODIS Ostrawa):', 'Quick category navigation (DPO & ODIS Ostrava):', 'Rychlá navigace po kategoriích (DPO & ODIS Ostrava):')}
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                    {ostravaCategories.map((cat) => {
                      const routes = ostravaCategorizedAndFiltered[cat.id];
                      const hasRoutes = routes && routes.length > 0;
                      if (!hasRoutes) return null;

                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            const element = document.getElementById(cat.id);
                            if (element) {
                              element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shadow-sm cursor-pointer hover:scale-102 active:scale-98 shrink-0 ${
                            isLight
                              ? 'bg-white border-zinc-200 text-zinc-700 hover:bg-slate-50 hover:border-zinc-300'
                              : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:bg-zinc-850 hover:border-zinc-750'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st(cat.labelPl, cat.labelEn, cat.labelCs)}</span>
                          <span className={`text-[9px] px-1 py-0.2 rounded-md ${
                            isLight ? 'bg-zinc-100 text-zinc-600' : 'bg-zinc-800/60 text-zinc-400'
                          }`}>
                            {routes.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ostrava Categories List */}
              {(selectedCity === 'Ostrawa' || (selectedAgency as string) === 'ostrava' || selectedAgency === 'all') && ostravaCategories.map((cat) => {
                const routes = ostravaCategorizedAndFiltered[cat.id];
                if (!routes || routes.length === 0) return null;

                const Icon = cat.icon;

                return (
                  <div key={cat.id} id={cat.id} className="flex flex-col mb-8 relative scroll-mt-16">
                    <div className="flex items-center gap-2 mb-3 border-b border-zinc-500/15 pb-1.5">
                      <span className={`${cat.color} text-white text-[10px] uppercase font-black px-1.5 py-0.5 rounded shadow-sm flex items-center gap-1`}>
                        <Icon className="h-3 w-3 text-white" />
                        {st(cat.labelPl, cat.labelEn, cat.labelCs).toUpperCase()}
                      </span>
                      <h2 className={`text-xs font-bold uppercase tracking-wider opacity-60 ${textHeading}`}>
                        DPO OSTRAVA (ODIS)
                      </h2>
                    </div>

                    <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 gap-2">
                      {routes.map((route) => {
                        const effColor = route.color || (cat.id === 'ostrava-trams' ? '#009ad5' : cat.id === 'ostrava-trolleys' ? '#006699' : '#0284c7');

                        return (
                          <button
                            key={route.id}
                            onClick={() => {
                              setSelectedLine({
                                id: route.id,
                                name: route.name,
                                customRouteName: route.title,
                                category: cat.id === 'ostrava-trams' ? 'tram' : (cat.id === 'ostrava-trolleys' ? 'trolleybus' : 'bus'),
                                isOstrava: true,
                                color: effColor
                              });
                              setSelectedVariantId('variant-0');
                            }}
                            style={{ borderColor: effColor, color: effColor }}
                            className={`h-11 rounded-lg flex items-center justify-center font-black text-xs transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none ${
                              isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                            }`}
                            title={`Linka ${route.name} - ${route.title || ''}`}
                          >
                            <span>{route.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Vienna Quick Navigation Buttons */}
              {(selectedCity === 'Wiedeń' || selectedCity === 'Wien' || selectedAgency === 'vienna' || selectedAgency === 'all') && (
                <div className="mb-6 w-full scroll-mt-20">
                  <p className={`text-[11px] uppercase tracking-wider font-extrabold mb-2.5 ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {st('Szybka nawigacja po kategoriach (Wiener Linien):', 'Quick category navigation (Wiener Linien):', 'Rychlá navigace po kategoriích (Wiener Linien):')}
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                    {viennaCategories.map((cat) => {
                      const routes = viennaCategorizedAndFiltered[cat.id];
                      const hasRoutes = routes && routes.length > 0;
                      if (!hasRoutes) return null;

                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            const element = document.getElementById(cat.id);
                            if (element) {
                              element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shadow-sm cursor-pointer hover:scale-102 active:scale-98 shrink-0 ${
                            isLight
                              ? 'bg-white border-zinc-200 text-zinc-700 hover:bg-slate-50 hover:border-zinc-300'
                              : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:bg-zinc-850 hover:border-zinc-750'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st(cat.labelPl, cat.labelEn, cat.labelCs)}</span>
                          <span className={`text-[9px] px-1 py-0.2 rounded-md ${
                            isLight ? 'bg-zinc-100 text-zinc-600' : 'bg-zinc-800/60 text-zinc-400'
                          }`}>
                            {routes.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Vienna Categories List */}
              {(selectedCity === 'Wiedeń' || selectedCity === 'Wien' || selectedAgency === 'vienna' || selectedAgency === 'all') && viennaCategories.map((cat) => {
                const routes = viennaCategorizedAndFiltered[cat.id];
                if (!routes || routes.length === 0) return null;

                const Icon = cat.icon;
                const isMetro = cat.id === 'vienna-ubahn';

                return (
                  <div key={cat.id} id={cat.id} className="flex flex-col mb-8 relative scroll-mt-16">
                    <div className="flex items-center gap-2 mb-3 border-b border-zinc-500/15 pb-1.5">
                      <span className={`${cat.color} text-white text-[10px] uppercase font-black px-1.5 py-0.5 rounded shadow-sm flex items-center gap-1`}>
                        <Icon className="h-3 w-3 text-white" />
                        {st(cat.labelPl, cat.labelEn, cat.labelCs).toUpperCase()}
                      </span>
                      <h2 className={`text-xs font-bold uppercase tracking-wider opacity-60 ${textHeading}`}>
                        WIENER LINIEN (WIEDEŃ)
                      </h2>
                    </div>

                    <div className={isMetro ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3' : 'grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 gap-2'}>
                      {routes.map((route) => {
                        const effColor = route.color || (cat.id === 'vienna-ubahn' ? (route.name === 'U1' ? '#e2001a' : route.name === 'U2' ? '#a55c9e' : route.name === 'U3' ? '#ee7d00' : route.name === 'U4' ? '#009640' : '#9d6932') : cat.id === 'vienna-trams' ? '#dc2626' : cat.id === 'vienna-night' ? '#4f46e5' : '#2563eb');

                        return (
                          <button
                            key={route.id}
                            onClick={() => {
                              setSelectedLine({
                                id: route.id,
                                name: route.name,
                                customRouteName: route.title,
                                category: cat.id === 'vienna-ubahn' ? 'metro' : (cat.id === 'vienna-trams' ? 'tram' : 'bus'),
                                isVienna: true,
                                color: effColor
                              });
                              setSelectedVariantId('variant-0');
                            }}
                            style={{ borderColor: effColor, color: effColor }}
                            className={isMetro ? (
                              `h-16 rounded-xl flex flex-col items-center justify-center font-black transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none p-2 ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            ) : (
                              `h-11 rounded-lg flex items-center justify-center font-black text-xs transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            )}
                            title={`Linie ${route.name} - ${route.title || ''}`}
                          >
                            {isMetro ? (
                              <>
                                <span className="text-base font-black">{route.name}</span>
                                <span className="text-[10px] text-zinc-400 font-normal truncate max-w-full">{route.title}</span>
                              </>
                            ) : (
                              <span>{route.name}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Rome Quick Navigation Buttons */}
              {(selectedCity === 'Roma' || selectedAgency === 'rome' || selectedAgency === 'all') && (
                <div className="mb-6 w-full scroll-mt-20">
                  <p className={`text-[11px] uppercase tracking-wider font-extrabold mb-2.5 ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {st('Szybka nawigacja po kategoriach (ATAC Roma):', 'Quick category navigation (ATAC Roma):', 'Rychlá navigace po kategoriích (ATAC Roma):')}
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                    {romeCategories.map((cat) => {
                      const routes = romeCategorizedAndFiltered[cat.id];
                      const hasRoutes = routes && routes.length > 0;
                      if (!hasRoutes) return null;

                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            const element = document.getElementById(cat.id);
                            if (element) {
                              element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shadow-sm cursor-pointer hover:scale-102 active:scale-98 shrink-0 ${
                            isLight
                              ? 'bg-white border-zinc-200 text-zinc-700 hover:bg-slate-50 hover:border-zinc-300'
                              : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:bg-zinc-850 hover:border-zinc-750'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st(cat.labelPl, cat.labelEn, cat.labelCs)}</span>
                          <span className={`text-[9px] px-1 py-0.2 rounded-md ${
                            isLight ? 'bg-zinc-100 text-zinc-600' : 'bg-zinc-800/60 text-zinc-400'
                          }`}>
                            {routes.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Rome Categories List */}
              {(selectedCity === 'Roma' || selectedAgency === 'rome' || selectedAgency === 'all') && romeCategories.map((cat) => {
                const routes = romeCategorizedAndFiltered[cat.id];
                if (!routes || routes.length === 0) return null;

                const Icon = cat.icon;
                const isMetro = cat.id === 'rome-metro';

                return (
                  <div key={cat.id} id={cat.id} className="flex flex-col mb-8 relative scroll-mt-16">
                    <div className="flex items-center gap-2 mb-3 border-b border-zinc-500/15 pb-1.5">
                      <span className={`${cat.color} text-white text-[10px] uppercase font-black px-1.5 py-0.5 rounded shadow-sm flex items-center gap-1`}>
                        <Icon className="h-3 w-3 text-white" />
                        {st(cat.labelPl, cat.labelEn, cat.labelCs).toUpperCase()}
                      </span>
                      <h2 className={`text-xs font-bold uppercase tracking-wider opacity-60 ${textHeading}`}>
                        ATAC ROMA
                      </h2>
                    </div>

                    <div className={isMetro ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3' : 'grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 gap-2'}>
                      {routes.map((route) => {
                        const effColor = route.color || (cat.id === 'rome-metro' ? (route.name === 'A' ? '#E24A1F' : route.name === 'B' ? '#0072BC' : route.name === 'B1' ? '#00A3E0' : '#008D46') : cat.id === 'rome-trams' ? '#0d9488' : cat.id === 'rome-filobus' ? '#0284C7' : cat.id === 'rome-night' ? '#6366f1' : '#e11d48');

                        return (
                          <button
                            key={route.id}
                            onClick={() => {
                              setSelectedLine({
                                id: route.id,
                                name: route.name,
                                customRouteName: route.title,
                                category: cat.id === 'rome-metro' ? 'metro' : (cat.id === 'rome-trams' ? 'tram' : 'bus'),
                                isRome: true,
                                color: effColor
                              });
                              setSelectedVariantId('variant-0');
                            }}
                            style={{ borderColor: effColor, color: effColor }}
                            className={isMetro ? (
                              `h-16 rounded-xl flex flex-col items-center justify-center font-black transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none p-2 ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            ) : (
                              `h-11 rounded-lg flex items-center justify-center font-black text-xs transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            )}
                            title={`Linea ${route.name} - ${route.title || ''}`}
                          >
                            {isMetro ? (
                              <>
                                <span className="text-base font-black">Metro {route.name}</span>
                                <span className="text-[10px] text-zinc-400 font-normal truncate max-w-full">{route.title}</span>
                              </>
                            ) : (
                              <span>{route.name}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Prague Quick Navigation Buttons */}
              {(selectedCity === 'Praha' || selectedAgency === 'prague' || selectedAgency === 'all') && (
                <div className="mb-6 w-full scroll-mt-20">
                  <p className={`text-[11px] uppercase tracking-wider font-extrabold mb-2.5 ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {st('Szybka nawigacja po kategoriach:', 'Quick category navigation:', 'Rychlá navigace po kategoriích:')}
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
                    {pragueCategories.map((cat) => {
                      const routes = pragueCategorizedAndFiltered[cat.id];
                      const hasRoutes = routes && routes.length > 0;
                      if (!hasRoutes) return null;

                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            const element = document.getElementById(cat.id);
                            if (element) {
                              element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shadow-sm cursor-pointer hover:scale-102 active:scale-98 shrink-0 ${
                            isLight
                              ? 'bg-white border-zinc-200 text-zinc-700 hover:bg-slate-50 hover:border-zinc-300'
                              : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:bg-zinc-850 hover:border-zinc-750'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${cat.color}`} />
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st(cat.labelPl, cat.labelEn, cat.labelCs)}</span>
                          <span className={`text-[9px] px-1 py-0.2 rounded-md ${
                            isLight ? 'bg-zinc-100 text-zinc-600' : 'bg-zinc-800/60 text-zinc-400'
                          }`}>
                            {routes.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Prague 12 Categories List */}
              {(selectedCity === 'Praha' || selectedAgency === 'prague' || selectedAgency === 'all') && pragueCategories.map((cat) => {
                const routes = pragueCategorizedAndFiltered[cat.id];
                if (!routes || routes.length === 0) return null;

                const Icon = cat.icon;
                const isPromo = cat.id === 'prague-metro' || cat.id === 'prague-funicular';

                return (
                  <div key={cat.id} id={cat.id} className="flex flex-col mb-8 relative scroll-mt-16">
                    <div className="flex items-center gap-2 mb-3 border-b border-zinc-500/15 pb-1.5">
                      <span className={`${cat.color} text-white text-[10px] uppercase font-black px-1.5 py-0.5 rounded shadow-sm flex items-center gap-1`}>
                        <Icon className="h-3 w-3 text-white" />
                        {st(cat.labelPl, cat.labelEn, cat.labelCs).toUpperCase()}
                      </span>
                      <h2 className={`text-xs font-bold uppercase tracking-wider opacity-60 ${textHeading}`}>
                        {st('PID PRAHA', 'PID PRAGUE', 'PID PRAHA')}
                      </h2>
                    </div>

                    <div className={isPromo ? 'grid grid-cols-1 sm:grid-cols-3 gap-3' : 'grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 gap-2'}>
                      {routes.map((route) => {
                        const effColor = route.color || (cat.id === 'prague-metro' ? (route.name === 'A' ? '#00A562' : route.name === 'B' ? '#F8B322' : '#CF003D') : cat.id === 'prague-trams' ? '#C41230' : cat.id === 'prague-trolleybuses' ? '#0284C7' : cat.id === 'prague-buses-city' ? '#2563EB' : cat.id === 'prague-buses-suburban' ? '#4F46E5' : cat.id === 'prague-trains' ? '#06B6D4' : cat.id === 'prague-funicular' ? '#0D9488' : cat.id === 'prague-ferries' ? '#14B8A6' : cat.id === 'prague-replacement' ? '#EA580C' : cat.id === 'prague-school' ? '#7C3AED' : cat.id === 'prague-special' ? '#D97706' : '#64748B');

                        return (
                          <button
                            key={route.id}
                            onClick={() => {
                              setSelectedLine({
                                id: route.id,
                                name: route.name,
                                customRouteName: route.title,
                                category: getBasePragueCategory(route),
                                isPrague: true,
                                color: effColor
                              });
                              setSelectedVariantId('variant-0');
                            }}
                            style={{ borderColor: effColor, color: effColor }}
                            className={isPromo ? (
                              `h-14 rounded-xl flex flex-col items-center justify-center font-black transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none p-2 ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            ) : (
                              `h-11 rounded-lg flex items-center justify-center font-black text-xs transition-all duration-200 border-2 shadow hover:scale-105 active:scale-95 cursor-pointer relative select-none ${
                                isLight ? 'bg-white hover:bg-slate-50' : 'bg-[#111318]'
                              }`
                            )}
                            title={`Linka ${route.name} - ${route.title || ''}`}
                          >
                            {isPromo ? (
                              <>
                                <span className="text-base font-black">Linka {route.name}</span>
                                <span className="text-[10px] text-zinc-400 font-normal truncate max-w-full">{route.title}</span>
                              </>
                            ) : (
                              <span>{route.name}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}


                          </div>
          </div>
        </div>
      ) : (
        
        /* Interactive Route Detail View Screen (When a line is selected) */
        <div className="flex-1 flex flex-col overflow-hidden relative">
          
          {isLoadingRoute && (
            <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-md transition-all duration-300 ${
              isLight ? 'bg-white/85' : 'bg-slate-950/85'
            }`}>
              <div className="flex flex-col items-center gap-4 animate-pulse text-center max-w-xs px-6">
                <div className="relative flex items-center justify-center w-12 h-12">
                  <RefreshCw className="h-10 w-10 text-rose-500 animate-spin" />
                  <i className="fa-solid fa-bus-simple text-rose-500 text-sm absolute"></i>
                </div>
                <div className="space-y-1.5">
                  <h3 className={`text-base font-black tracking-wide uppercase ${textHeading}`}>
                    {st('Trwa ładowanie...', 'Loading...', 'Načítání...')}
                  </h3>
                  <p className="text-xs text-zinc-400 font-medium leading-relaxed">
                    {st(
                      'Pobieranie rozkładu linii i trasy. Proszę czekać.',
                      'Downloading route and schedule data. Please wait.',
                      'Stahování jízdního řádu a trasy. Prosím čekejte.'
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}
          
          {/* Sub Header for selected Line detail */}
          <div className={`p-4 border-b flex flex-col gap-3.5 pointer-events-auto shrink-0 ${headerBg}`}>
            
            {/* Top row: Back arrow & Title information */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <button
                  onClick={() => {
                    setSelectedLine(null);
                    setSelectedDirection(0);
                  }}
                  className={`p-2 rounded-xl border transition-all cursor-pointer ${
                    isLight 
                      ? 'bg-white text-slate-700 hover:text-black border-slate-200 hover:bg-slate-50' 
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border-zinc-800 hover:bg-zinc-850'
                  }`}
                  title="Wróć do listy linii"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>

                <div className="flex flex-col text-left">
                  <div className="flex items-center gap-2 flex-wrap">
                    {(() => {
                      const isCustomLineSel = selectedLine?.category === 'custom' || selectedLine?.isCustomRoute;
                      const isNight = isNightLine(activeRoute?.name || '');
                      const rawColor = isCustomLineSel 
                        ? (selectedLine?.color || activeRoute?.color || '#38bdf8') 
                        : ((activeRoute?.color && activeRoute?.color !== '#0d9488') ? activeRoute.color : '#bd202e');
                      
                      let borderColor = rawColor;
                      let textColor = rawColor;
                      let bgColor = isLight ? 'bg-white' : 'bg-[#111318]';
                      
                      if (isNight) {
                        borderColor = isDarkOrAmoled ? '#ffffff' : effNightColor;
                        textColor = isDarkOrAmoled ? '#ffffff' : effNightColor;
                        bgColor = isLight ? 'bg-white' : (theme === 'amoled' ? 'bg-black' : 'bg-zinc-950/60');
                      }
                      
                      return (
                        <span 
                          className={`text-[10px] font-black px-1.5 py-0.5 rounded border-2 shadow-sm ${bgColor}`}
                          style={{ borderColor, color: textColor }}
                        >
                          {isCustomLineSel ? 'LINIA WŁASNA' : (((activeRoute as any)?.type === 'train' || (activeRoute as any)?.type === 'rail' || (activeRoute as any)?.category === 'rail') ? 'POCIĄG' : (activeRoute?.type === 'tram' ? 'TRAMWAJ' : 'AUTOBUS'))} LINIA {activeRoute?.name || selectedLine?.name}
                        </span>
                      );
                    })()}
                    <div className="relative inline-block text-left">
                      <button
                        onClick={() => setIsAgencyMenuOpen(!isAgencyMenuOpen)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer transition-all ${
                          isLight
                            ? 'bg-emerald-500/10 text-emerald-800 border-emerald-500/30 hover:bg-emerald-500/20'
                            : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                        }`}
                        title="Zmień organizatora rozkładu"
                      >
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {selectedAgency === 'prague' && 'PID Praha (DPP)'}
                          {selectedAgency === 'rome' && 'ATAC Roma'}
                          {selectedAgency === 'milano' && 'ATM Milano'}
                          {selectedAgency === 'ostrava' && 'DPO Ostrava'}
                          {selectedAgency === 'vienna' && 'Wiener Linien (Wien)'}
                          {selectedAgency === 'all' && 'Wszystkie rozkłady'}
                        </span>
                        <ChevronDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      </button>

                      {isAgencyMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={() => setIsAgencyMenuOpen(false)}
                          />
                          <div
                            className={`absolute left-0 mt-1 w-64 rounded-xl shadow-2xl border p-2 z-50 transition-all ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-800'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-100'
                            }`}
                          >
                            <button
                              onClick={() => { setSelectedAgency('prague'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'prague' ? (isLight ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>PID Praha</span>
                              {selectedAgency === 'prague' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                            </button>
                            <button
                              onClick={() => { setSelectedAgency('rome'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'rome' ? (isLight ? 'bg-amber-50 text-amber-900 font-bold' : 'bg-amber-500/15 text-amber-300 font-bold') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>ATAC Roma</span>
                              {selectedAgency === 'rome' && <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />}
                            </button>
                            <button
                              onClick={() => { setSelectedAgency('milano'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'milano' ? (isLight ? 'bg-rose-50 text-rose-900 font-bold' : 'bg-rose-500/15 text-rose-300 font-bold') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>ATM Milano</span>
                              {selectedAgency === 'milano' && <CheckCircle2 className="w-3.5 h-3.5 text-rose-500" />}
                            </button>
                            <button
                              onClick={() => { setSelectedAgency('ostrava'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'ostrava' ? (isLight ? 'bg-sky-50 text-sky-900 font-bold' : 'bg-sky-500/15 text-sky-300 font-bold') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>DPO Ostrava</span>
                              {selectedAgency === 'ostrava' && <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" />}
                            </button>
                            <button
                              onClick={() => { setSelectedAgency('vienna'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'vienna' ? (isLight ? 'bg-red-50 text-red-900 font-bold' : 'bg-red-500/15 text-red-300 font-bold') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>Wiener Linien (Wien)</span>
                              {selectedAgency === 'vienna' && <CheckCircle2 className="w-3.5 h-3.5 text-red-500" />}
                            </button>
                            <button
                              onClick={() => { setSelectedAgency('all'); setIsAgencyMenuOpen(false); }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                selectedAgency === 'all' ? (isLight ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30') : 'hover:bg-zinc-800'
                              }`}
                            >
                              <span>Wszystkie rozkłady</span>
                              {selectedAgency === 'all' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <h2 className={`text-lg font-black mt-1 flex items-center gap-1.5 ${textHeading}`}>
                    <span>{activeRoute?.origin}</span>
                    <ArrowRight className="h-4 w-4 text-zinc-500" />
                    <span>{activeRoute?.destination}</span>
                  </h2>
                </div>
              </div>

              {/* Right side controls: Live vehicles pill + Raw API Diagnostics button */}
              <div className="flex items-center gap-2 shrink-0">

                {/* Live vehicles indicator pill */}
                <div className="flex flex-col items-end shrink-0">
                  {vehicles && vehicles.length > 0 ? (
                    <>
                      <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Pojazdy online</span>
                       <span className="text-sm font-black text-emerald-400 flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full mt-0.5 animate-pulse">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        {activeRoute?.vehicles.length || 0}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[10px] uppercase font-bold text-rose-400 tracking-wider">Status GPS</span>
                      <span className="text-[10px] font-black text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-1 rounded-lg mt-0.5 text-right leading-tight select-none">
                        brak połączenia z serwerem<br />ostatnia aktualizacja {lastUpdatedTime}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {selectedVehicle && (
              <div className="mt-2 flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs animate-fade-in shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-emerald-400 shrink-0">⚡</span>
                  <span className={`truncate ${isLight ? 'text-slate-700' : 'text-zinc-300'}`}>
                    {st('Kształt trasy dla pojazdu:', 'Route shape for vehicle:', 'Tvar trasy pro vozidlo:')} <strong>#{selectedVehicle.sideNumber}</strong> ({selectedVehicle.direction || (selectedCity === 'Milano' ? 'ATM Milano' : selectedCity === 'Roma' ? 'ATAC Roma' : selectedCity === 'Praha' ? 'PID Praha' : selectedCity === 'Ostrawa' ? 'DPO Ostrava' : 'Wiener Linien')})
                  </span>
                </div>
                <button 
                  onClick={() => setSelectedVehicleId(null)}
                  className="text-[10px] font-extrabold text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 px-2.5 py-1 rounded-lg transition-all cursor-pointer shrink-0"
                >
                  {st('Anuluj', 'Reset', 'Zrušit')}
                </button>
              </div>
            )}

            {/* Bottom row: Direction switcher with quick direction pills and select dropdown */}
            <div className="flex flex-col gap-2.5">
              {uniqueVariants.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                  {uniqueVariants.map((v: any, idx: number) => {
                    const isSelected = selectedVariantId === v.id || selectedVariant?.id === v.id;
                    return (
                      <button
                        key={`var-btn-${v.id}-${idx}`}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 shrink-0 shadow-xs ${
                          isSelected
                            ? (isLight ? 'bg-sky-600 text-white shadow-sm ring-2 ring-sky-600/30' : 'bg-sky-500 text-white shadow-sm ring-2 ring-sky-500/30')
                            : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700')
                        }`}
                      >
                        <span className="opacity-70 text-[10px]">#{idx + 1}</span>
                        <span className="truncate max-w-[220px]">{v.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <div className={`relative border rounded-xl p-2.5 flex-1 flex items-center gap-2 ${selectBg}`}>
                  <label className={`absolute -top-2.5 left-3 px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 select-none z-10 ${
                    isLight ? 'bg-white' : isMidnight ? 'bg-zinc-950' : isGray ? 'bg-[#3b4249]' : 'bg-[#181a21]'
                  }`}>
                    {st('Kierunek', 'Direction', 'Směr')}
                  </label>
                  <select 
                    value={selectedVariantId} 
                    onChange={(e) => setSelectedVariantId(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold focus:outline-none focus:ring-0 border-0 outline-none appearance-none -webkit-appearance-none shadow-none cursor-pointer text-left text-inherit font-sans pr-7 pl-1 py-0.5"
                  >
                    {uniqueVariants.map((v: any, idx: number) => (
                      <option key={`uvar-${v.id}-${idx}`} value={v.id} className={`${selectOptionBgClass} font-bold`}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-4 w-4 text-zinc-400 shrink-0 pointer-events-none absolute right-3" />
                </div>
              </div>
            </div>

          </div>

          {/* Interactive Leaflet Route Map (Splits upper-half screen) */}
          <div 
            style={{ height: `${routeMapHeight}px` }} 
            className={`w-full border-b shrink-0 relative pointer-events-auto transition-all duration-75 ${
              isLight ? 'border-zinc-200' : 'border-zinc-850'
            }`}
          >
            <div ref={mapContainerRef} className="w-full h-full z-0 bg-zinc-900" />
            
            {/* Custom overlay badge with simulation note if procedurally drawn */}
            {activeRoute?.isSimulated && (
              <div className="absolute top-3 left-3 bg-amber-400 border border-black/10 text-black px-2.5 py-1 rounded-lg text-[10px] font-bold shadow-lg z-[400] flex items-center gap-1 select-none leading-none">
                <Sparkles className="h-3 w-3 animate-spin text-black" />
                <span>{st('Trasa symulowana rozkładowo', 'Schedule-simulated route', 'Trasa simulovaná podle jízdního řádu')}</span>
              </div>
            )}
          </div>

          {/* Interactive Resizable Header Bar with integrated drag functionality (Pasek zmiana wysokości mapy) */}
          <div
            onPointerDown={(e) => {
              setIsDraggingRouteMap(true);
              startRouteMapYRef.current = e.clientY;
              startRouteMapHRef.current = routeMapHeight;
              try {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              } catch {}
            }}
            onPointerMove={(e) => {
              if (!isDraggingRouteMap) return;
              const deltaY = e.clientY - startRouteMapYRef.current;
              const newH = Math.max(120, Math.min(650, startRouteMapHRef.current + deltaY));
              setRouteMapHeight(newH);
            }}
            onPointerUp={(e) => {
              setIsDraggingRouteMap(false);
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {}
            }}
            onPointerCancel={(e) => {
              setIsDraggingRouteMap(false);
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {}
            }}
            className={`w-full px-4 py-2.5 flex items-center justify-between border-b shrink-0 cursor-row-resize select-none touch-none transition-colors ${
              isLight 
                ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/80' 
                : 'bg-zinc-850/90 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
            }`}
            title={st('Przeciągnij, aby zmienić wysokość mapy', 'Drag to resize map height', 'Táhnięte pro změnu výšky mapy')}
          >
            <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5 pointer-events-none select-none">
              <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: activeRoute?.color || '#bd202e' }} />
              <span>{st('Kolejne przystanki na trasie linii', 'Sequential stops on the line route', 'Následující zastávky na trase linky')}</span>
            </h3>

            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-500/10 border border-zinc-500/20 pointer-events-none shrink-0">
              <GripHorizontal className="h-3.5 w-3.5 text-zinc-400" />
            </div>
          </div>

          {/* Timetable Timeline Stop List (Splits lower-half screen) */}
          <div className={`flex-1 overflow-y-auto custom-scrollbar p-4 text-left pointer-events-auto ${
            isLight ? 'bg-slate-50' : 'bg-transparent'
          }`}>
            <div className="space-y-0.5 w-full">
              {activeRoute?.stops.map((stop: any, idx: number) => {
                const isFirst = idx === 0;
                const isLast = idx === activeRoute.stops.length - 1;

                return (
                  <div 
                    key={`${stop.id}-${idx}`}
                    id={`route_stop_row_${stop.id}`}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('.odjazdy-btn')) return;
                      setActiveTimetableStop(stop);
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl transition-all duration-200 hover:bg-zinc-500/5 group border cursor-pointer"
                    style={{ borderColor: activeRoute?.color ? `${activeRoute.color}40` : 'transparent' }}
                  >
                    
                    {/* Left Column: Timing, Bullet timeline & Name */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      
                      {/* Transit timing indicator column */}
                      <span className="w-11 text-right font-mono text-[11px] font-bold text-zinc-400 group-hover:text-zinc-300 transition-colors shrink-0">
                        {stop.timeMinutes}min
                      </span>

                      {/* Numbered bullet node attached to timeline indicator */}
                      <div className="relative flex flex-col items-center justify-center h-8 shrink-0">
                        {/* Connecting Line segment */}
                        {!isLast && (
                          <div className="absolute top-4 bottom-[-16px] w-[3px]" style={{ backgroundColor: activeRoute?.color || '#10b981' }} />
                        )}
                        {/* Number bullet circle */}
                        <div className="w-5 h-5 rounded-full border border-white text-white font-extrabold text-[9px] flex items-center justify-center shadow-sm select-none z-10 group-hover:scale-110 transition-transform" style={{ backgroundColor: activeRoute?.color || '#10b981' }}>
                          {idx + 1}
                        </div>
                      </div>

                      {/* Stop name detail information */}
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[13px] font-bold truncate ${textHeading} flex items-center gap-1.5`}>
                            <span>{stop.name}</span>
                            
                            {/* Code Badge */}
                            {shouldDisplayStopCode(stop.stopCode) && (
                              <span className="font-mono text-[9px] bg-zinc-500/10 border border-zinc-500/20 px-1 rounded text-zinc-400 font-medium">
                                {stop.stopCode}
                              </span>
                            )}

                            {/* Request Stop Badge */}
                            {isStopOnDemand(stop, selectedLine?.name, stops) && (
                              <div className="flex items-center gap-1 select-none shrink-0" title="Przystanek na żądanie">
                                <PulsingHandIcon className="w-4 h-4 text-red-500 animate-pulse" />
                                <span className="bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded border border-red-500 shrink-0">
                                  N/Ż
                                </span>
                              </div>
                            )}
                          </span>

                          {/* Live vehicles associated with this stop */}
                          {!hideSchedulesLiveVehicles && stop?.id && vehiclesByStop[stop.id]?.map((v, idx) => {
                            const vDelayHex = getDelayColorHex(v.delayMinutes, colorMarkersByDelay, invertedPunctuality);
                            
                            const delayText = v.delayMinutes > 0 
                              ? `+${v.delayMinutes} min` 
                              : v.delayMinutes < 0 
                                ? `${v.delayMinutes} min` 
                                : '0 min';

                            const isSelected = selectedVehicleId === v.id;
                            const badgeStyleClass = isSelected
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400 font-extrabold ring-1 ring-emerald-500/20 shadow-md shadow-emerald-500/5 animate-pulse'
                              : (isLight 
                                ? 'bg-slate-50 border-slate-200 text-slate-800' 
                                : 'bg-zinc-900 border-zinc-800 text-zinc-100');

                            return (
                              <button 
                                key={`${stop.id}-${v.id}-${idx}`} 
                                onClick={() => setSelectedVehicleId(prev => prev === v.id ? null : v.id)}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black border shadow-sm cursor-pointer transition-all hover:scale-105 active:scale-95 ${badgeStyleClass}`}
                                title={st(`Pojazd #${v.sideNumber}, opóźnienie: ${v.delayMinutes} min (Kliknij, aby podświetlić trasę)`, `Vehicle #${v.sideNumber}, delay: ${v.delayMinutes} min (Click to highlight route)`, `Vozidlo #${v.sideNumber}, zpoždění: ${v.delayMinutes} min (Kliknutím zvýrazníte trasu)`)}
                              >
                                <span>{(activeRoute.type === 'train' || activeRoute.type === 'rail' || (activeRoute as any).category === 'rail') ? '🚆' : (activeRoute.type === 'tram' ? '🚋' : '🚌')}</span>
                                <span className="font-mono text-[9.5px]">#{v.sideNumber}</span>
                                <span 
                                  className="text-[8.5px] px-1 py-px rounded-md font-mono border font-bold"
                                  style={{ backgroundColor: `${vDelayHex}20`, color: vDelayHex, borderColor: `${vDelayHex}40` }}
                                >
                                  {delayText}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                    </div>

                    {/* Right Column: Interaction Action Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0 pl-2">
                      
                      {/* Button 1: Full schedule timetable hours grid trigger */}
                      <button
                        onClick={() => setActiveTimetableStop(stop)}
                        className={`p-2 sm:px-3 sm:py-1.5 rounded-lg border text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                          isLight 
                            ? 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 hover:text-black' 
                            : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white'
                        }`}
                        title="Wyświetl rozkład jazdy"
                      >
                        <Calendar className="h-4 w-4 sm:h-3 sm:w-3 text-red-400" />
                        <span className="hidden sm:inline">{st('Rozkład', 'Timetable', 'Jízdní řád')}</span>
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>

          </div>

        </div>
      )}

      {/* Hourly Timetable Grid Modal (Slide-over or Overlay Modal) */}
      {activeTimetableStop && timetableGrid && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[2000] p-4 backdrop-blur-sm pointer-events-auto">
          <div className={`w-full max-w-xl rounded-2xl border flex flex-col p-5 shadow-2xl relative animate-fade-in ${cardBg}`}>
            
            {/* Modal header details */}
            <div className={`flex items-center gap-3 border-b pb-3.5 mb-4 select-none ${
              isLight ? 'border-slate-200' : 'border-zinc-850'
            }`}>
              {/* Back Arrow button */}
              <button
                onClick={() => {
                  setActiveTimetableStop(null);
                  const d = new Date().getDay();
                  setTimetableDayTab(d === 0 ? 'sunday' : d === 6 ? 'saturday' : 'weekday');
                }}
                className={`transition-colors cursor-pointer ${
                  isLight ? 'text-slate-600 hover:text-black' : 'text-zinc-400 hover:text-white'
                }`}
                title={st('Wróć', 'Back', 'Zpět')}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              {/* Route badge with icon matching Image 2 */}
              {(() => {
                const isNight = isNightLine(activeRoute?.name || '');
                const rawColor = activeRoute?.color || '#bd202e';
                const isTram = activeRoute?.type === 'tram';
                
                let borderColor = rawColor;
                let textColor = rawColor;
                let bgColor = isLight ? 'bg-white' : 'bg-[#111318]';
                
                if (isNight) {
                  borderColor = isDarkOrAmoled ? '#ffffff' : effNightColor;
                  textColor = isDarkOrAmoled ? '#ffffff' : effNightColor;
                  bgColor = isLight ? 'bg-white' : (theme === 'amoled' ? 'bg-black' : 'bg-zinc-950/60');
                }
                
                return (
                  <div 
                    className={`h-8 px-2.5 rounded-md flex items-center gap-1.5 shrink-0 font-black text-xs border-2 shadow-sm ${bgColor}`}
                    style={{ borderColor, color: textColor }}
                  >
                    {isTram ? '🚋' : '🚌'}
                    <span>{activeRoute?.name}</span>
                  </div>
                );
              })()}

              {/* Title: Rozkład jazdy [Stop name] [Stop code] */}
              <div className="flex flex-col text-left min-w-0 flex-1">
                <h4 className={`text-sm font-black truncate flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  <span>
                    {st('Rozkład jazdy', 'Timetable', 'Jízdní řád')} {activeTimetableStop.name} {shouldDisplayStopCode(activeTimetableStop.stopCode) ? activeTimetableStop.stopCode : ''}
                  </span>
                </h4>
                <p className={`text-[10px] font-bold leading-none mt-0.5 ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
                  {st('Kierunek:', 'Direction:', 'Směr:')} <strong className={isLight ? 'text-slate-800' : 'text-zinc-300'}>{activeRoute?.destination}</strong>
                </p>
              </div>

              {/* Toggle Hide Highlights & Strikethroughs Button (Oczko) */}
              <button
                onClick={() => setHideTimetableHighlights(prev => !prev)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 mr-1 ${
                  hideTimetableHighlights
                    ? 'text-amber-500 hover:text-amber-600 bg-amber-500/10'
                    : isLight 
                      ? 'hover:bg-slate-100 text-slate-400 hover:text-slate-800' 
                      : 'hover:bg-zinc-800 text-zinc-500 hover:text-white'
                }`}
                title={hideTimetableHighlights
                  ? st('Pokaż wykreślenia i najbliższy odjazd', 'Show strikethroughs and closest departure', 'Zobrazit přeškrtnutí a nejbližší odjezd')
                  : st('Ukryj wykreślenia i najbliższy odjazd', 'Hide strikethroughs and closest departure', 'Skrýt přeškrtnutí a nejbližší odjezd')
                }
              >
                {hideTimetableHighlights ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
              </button>

              {/* Close Button as a fallback on the right */}
              <button
                onClick={() => {
                  setActiveTimetableStop(null);
                  const d = new Date().getDay();
                  setTimetableDayTab(d === 0 ? 'sunday' : d === 6 ? 'saturday' : 'weekday');
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ml-auto shrink-0 ${
                  isLight 
                    ? 'hover:bg-slate-100 text-slate-500 hover:text-slate-900' 
                    : 'hover:bg-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Day segment switcher tabs */}
            <div className={`grid grid-cols-3 gap-1.5 p-1 rounded-xl mb-4 text-xs font-bold shrink-0 border ${
              isLight 
                ? 'bg-slate-100 border-slate-200' 
                : 'bg-zinc-950 border-zinc-800'
            }`}>
              <button
                onClick={() => setTimetableDayTab('weekday')}
                className={`py-2 rounded-lg transition-all cursor-pointer ${
                  timetableDayTab === 'weekday'
                    ? 'bg-red-600 text-white shadow-sm'
                    : isLight 
                      ? 'text-slate-600 hover:text-slate-900' 
                      : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {st('Dni powszednie', 'Weekdays', 'Pracovní dny')}
              </button>
              <button
                onClick={() => setTimetableDayTab('saturday')}
                className={`py-2 rounded-lg transition-all cursor-pointer ${
                  timetableDayTab === 'saturday'
                    ? 'bg-red-600 text-white shadow-sm'
                    : isLight 
                      ? 'text-slate-600 hover:text-slate-900' 
                      : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {st('Soboty', 'Saturdays', 'Soboty')}
              </button>
              <button
                onClick={() => setTimetableDayTab('sunday')}
                className={`py-2 rounded-lg transition-all cursor-pointer ${
                  timetableDayTab === 'sunday'
                    ? 'bg-red-600 text-white shadow-sm'
                    : isLight 
                      ? 'text-slate-600 hover:text-slate-900' 
                      : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {st('Niedziele i święta', 'Sundays', 'Neděle a svátky')}
              </button>
            </div>

            {/* Hour-minute timetable grid board */}
            {isLoadingRealTimetable ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 gap-3.5 select-none">
                <RefreshCw className="h-8 w-8 text-rose-500 animate-spin" />
                <span className={`text-xs font-bold tracking-wider uppercase animate-pulse ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                  {language === 'pl' ? 'Trwa ładowanie rozkładu...' : 'Loading timetable...'}
                </span>
              </div>
            ) : (() => {
              const now = new Date();
              const currentHour = now.getHours();
              const currentMinute = now.getMinutes();
              const todayDay = now.getDay();
              
              const isTabToday = (timetableDayTab === 'sunday' && todayDay === 0) ||
                                 (timetableDayTab === 'saturday' && todayDay === 6) ||
                                 (timetableDayTab === 'weekday' && todayDay >= 1 && todayDay <= 5);

              const isNight = isNightLine(activeRoute?.name || '');
              const rawColor = activeRoute?.color || selectedLine?.color || '#bd202e';
              const lineColor = isNight ? effNightColor : rawColor;

              const lineHasAnyDepartures = (timetableGrid.weekday && timetableGrid.weekday.some((item: any) => item.minutes.length > 0)) ||
                                           (timetableGrid.saturday && timetableGrid.saturday.some((item: any) => item.minutes.length > 0)) ||
                                           (timetableGrid.sunday && timetableGrid.sunday.some((item: any) => item.minutes.length > 0));

              const hasNoDepartures = !timetableGrid[timetableDayTab] || timetableGrid[timetableDayTab].length === 0 || timetableGrid[timetableDayTab].every(item => item.minutes.length === 0);

              const showNoDeparturesScreen = hasNoDepartures && !lineHasAnyDepartures;

              if (showNoDeparturesScreen) {
                return (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                    <Info className="h-8 w-8 text-zinc-500 mb-2" />
                    <p className={`text-sm font-semibold ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                      {language === 'pl' 
                        ? 'Brak rozkładu w oficjalnym API dla tej linii' 
                        : 'No schedule in official API for this line'}
                    </p>
                    <p className={`text-xs mt-1 max-w-[280px] ${isLight ? 'text-slate-400' : 'text-zinc-600'}`}>
                      {language === 'pl'
                        ? 'Ta linia nie posiada zaplanowanych odjazdów z tego przystanku w bazie danych przewoźnika.'
                        : 'This line has no scheduled departures from this stop in the operator API database.'}
                    </p>
                  </div>
                );
              }

              if (hasNoDepartures) {
                return (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                    <Info className="h-8 w-8 text-zinc-500 mb-2" />
                    <p className={`text-sm font-semibold ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                      {language === 'pl' 
                        ? 'Brak zaplanowanych kursów w tym dniu' 
                        : 'No departures scheduled on this day'}
                    </p>
                    <p className={`text-xs mt-1 max-w-[280px] ${isLight ? 'text-slate-400' : 'text-zinc-600'}`}>
                      {language === 'pl'
                        ? 'Wybierz inny segment u góry, aby zobaczyć godziny odjazdów.'
                        : 'Select another segment above to see departure times.'}
                    </p>
                  </div>
                );
              }

              return (
                <div className="flex-1 overflow-y-auto max-h-[350px] custom-scrollbar space-y-2 pr-1">
                  <div className={`grid grid-cols-1 overflow-hidden border rounded-xl ${
                    isLight 
                      ? 'divide-y divide-slate-200 border-slate-200 bg-slate-50/50' 
                      : 'divide-y divide-zinc-800 border-zinc-800 bg-zinc-950/40'
                  }`}>
                    {timetableGrid[timetableDayTab]
                      .filter(({ minutes }) => minutes.length > 0)
                      .map(({ hour, minutes }) => (
                        <div 
                          key={hour} 
                          className={`flex items-stretch border-b last:border-0 min-h-[44px] ${
                            isLight ? 'border-slate-200/60' : 'border-zinc-800/40'
                          }`}
                        >
                          {/* Hour Column */}
                          <div className={`w-12 flex items-center justify-center shrink-0 border-r ${
                            isLight 
                              ? 'bg-slate-100/80 border-slate-200' 
                              : 'bg-zinc-900/60 border-zinc-800'
                          }`}>
                            <span className={`font-black font-mono text-[14px] ${isLight ? 'text-slate-800' : 'text-zinc-400'}`}>
                              {String(hour).padStart(2, '0')}
                            </span>
                          </div>
                          {/* Minutes Column */}
                          <div className={`flex-1 flex flex-wrap gap-2 px-4 py-2 ${isLight ? 'bg-white' : 'bg-zinc-950/20'}`}>
                            {minutes.map((mObj, mIdx) => {
                              const m = typeof mObj === 'object' ? mObj.minute : mObj;
                              const isClosest = !hideTimetableHighlights &&
                                                upcomingInfo &&
                                                timetableDayTab === upcomingInfo.targetTab &&
                                                hour === upcomingInfo.hour &&
                                                m === upcomingInfo.min;

                              const displayBrigade = typeof mObj === 'object' ? mObj.brigade : '';
                              const depHeadsign = (typeof mObj === 'object' && (mObj as any).headsign)
                                ? (mObj as any).headsign
                                : (selectedVariant?.name || activeRoute?.destination || 'Chełm Witosa');

                              const suffixCode = displayBrigade || (shouldDisplayStopCode(activeTimetableStop.stopCode) ? activeTimetableStop.stopCode : '');
                              const suffix = getDestinationSuffix(activeRoute?.name || selectedLine?.name || '126', depHeadsign, suffixCode);

                              const hasPassed = !hideTimetableHighlights && isTabToday && (hour < currentHour || (hour === currentHour && m < currentMinute));

                              return (
                                <span 
                                  key={mIdx} 
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded transition-all ${
                                    isClosest 
                                      ? 'border font-black scale-105 shadow-[0_0_8px_rgba(255,255,255,0.15)] bg-white/5 text-white' 
                                      : hasPassed
                                        ? 'line-through opacity-35 font-normal'
                                        : isLight
                                          ? 'text-slate-800 font-bold'
                                          : 'text-zinc-300 font-medium'
                                  }`}
                                  style={isClosest ? { 
                                    borderColor: isDarkOrAmoled && isNight ? '#ffffff' : lineColor, 
                                    color: isNight ? (isLight ? '#4b5563' : '#ffffff') : lineColor,
                                    backgroundColor: isLight ? `${lineColor}15` : (isNight ? 'rgba(255,255,255,0.1)' : undefined)
                                  } : {}}
                                >
                                  <span className="font-mono text-sm font-bold">{String(m).padStart(2, '0')}</span>
                                  <span className={`text-[9.5px] font-sans ml-1 font-normal ${
                                    hasPassed ? 'text-zinc-400' : isLight ? 'text-slate-400' : 'text-zinc-500'
                                  }`}>{suffix}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })()}

            {/* Footer warning legend */}
            {(() => {
              const isNight = isNightLine(activeRoute?.name || '');
              const rawColor = activeRoute?.color || selectedLine?.color || '#bd202e';
              const lineColor = isNight ? effNightColor : rawColor;

              return (
                <div className={`border-t pt-3.5 mt-4 text-[10px] font-medium text-left leading-relaxed flex items-center justify-between ${
                  isLight ? 'border-slate-200 text-slate-400' : 'border-zinc-850 text-zinc-500'
                }`}>
                  <span>* {st('Czas przejazdu jest orientacyjny.', 'Transit times are approximate.', 'Doba jízdy je orientační.')} API przewoźnika.</span>
                  {!hideTimetableHighlights && upcomingInfo && (
                    <span className="flex items-center gap-1.5 font-bold">
                      <span 
                        className="inline-block w-2.5 h-2.5 rounded border shadow-sm align-middle"
                        style={{
                          borderColor: isDarkOrAmoled && isNight ? '#ffffff' : lineColor,
                          backgroundColor: isDarkOrAmoled && isNight ? 'rgba(255,255,255,0.2)' : `${lineColor}25`
                        }}
                      ></span>
                      <span style={{ color: isLight ? '#334155' : '#cbd5e1' }}>
                        {st('Najbliższy odjazd', 'Closest departure', 'Nejbližší odjezd')}
                      </span>
                    </span>
                  )}
                </div>
              );
            })()}

          </div>
        </div>
      )}

    </div>
  );
}
