import { useState, useMemo, useEffect } from 'react';
import {
  LINES,
  Vehicle,
  getVehicleSpecs,
  formatShortOperator
} from '../data/transitData';
import { getDelayColorHex } from './LiveMap';
import { 
  Clock, 
  Bus, 
  MapPin, 
  Search, 
  TrendingUp, 
  AlertTriangle, 
  ChevronRight, 
  ChevronLeft,
  Info, 
  Menu, 
  ArrowUpDown, 
  HelpCircle, 
  X,
  Train,
  Trash2,
  Sparkles
} from 'lucide-react';

interface DelaysProps {
  vehicles: Vehicle[];
  onSelectLine: (lineId: string | null) => void;
  onSelectVehicleId?: (vehicleId: string | null) => void;
  onNavigateToMap: () => void;
  onToggleSidebar?: () => void;
  theme?: 'light' | 'dark' | 'midnight' | 'gray';
  language?: 'pl' | 'en' | 'cs';
  colorMarkersByDelay?: boolean;
  invertedPunctuality?: boolean;
  selectedCity?: 'Praha' | 'Roma' | 'Milano' | 'Ostrawa' | 'Wiedeń' | string;
}

export default function Delays({ 
  vehicles, 
  onSelectLine, 
  onSelectVehicleId,
  onNavigateToMap, 
  onToggleSidebar, 
  theme = 'dark',
  language = 'pl',
  colorMarkersByDelay = false,
  invertedPunctuality = false,
  selectedCity = 'Praha'
}: DelaysProps) {
  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';

  // Wrapper background
  const wrapperBg = isLight 
    ? 'bg-slate-50 text-slate-900 border-slate-200' 
    : isMidnight 
      ? 'bg-black text-slate-100 border-zinc-900' 
      : isGray 
        ? 'bg-[#505962] text-white border-slate-650' 
        : 'bg-[#1e222b] text-slate-100 border-slate-800/60';

  // Card backgrounds
  const cardBg = isLight 
    ? 'bg-white border-slate-200 shadow-sm' 
    : isMidnight 
      ? 'bg-zinc-900 border-zinc-850 shadow-2xl' 
      : isGray 
        ? 'bg-[#485058] border-slate-600' 
        : 'bg-slate-950/40 border border-slate-800/80';

  const secondaryCardBg = isLight 
    ? 'bg-slate-100 border border-slate-200 shadow-sm' 
    : isMidnight 
      ? 'bg-zinc-950 border border-zinc-900 shadow-xl' 
      : isGray 
        ? 'bg-[#434b53] border border-slate-600' 
        : 'bg-slate-950/30 border border-slate-800/50';

  const textHeading = isLight ? 'text-slate-900' : 'text-white';
  const textSub = isLight ? 'text-slate-500' : 'text-slate-400';
  const textBody = isLight ? 'text-slate-800' : 'text-slate-200';
  const inputBg = isLight ? 'bg-slate-50 text-slate-900 border-slate-200 focus:border-indigo-500' : 'bg-slate-950 border-slate-800 focus:border-indigo-500 text-slate-200';
  const borderLight = isLight ? 'border-slate-250' : 'border-slate-800';

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(searchTerm);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const [entriesPerPage, setEntriesPerPage] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [typeFilter, setTypeFilter] = useState<'all' | 'tram' | 'bus'>('all');
  const [organizerFilter, setOrganizerFilter] = useState<string>(() => {
    if (selectedCity === 'Milano') return 'atm_milano';
    if (selectedCity === 'Roma') return 'atac_roma';
    if (selectedCity === 'Ostrawa') return 'ost_ostrava';
    return 'all';
  });

  useEffect(() => {
    if (selectedCity === 'Milano') {
      setOrganizerFilter('atm_milano');
    } else if (selectedCity === 'Roma') {
      setOrganizerFilter('atac_roma');
    } else if (selectedCity === 'Ostrawa') {
      setOrganizerFilter('ost_ostrava');
    } else {
      setOrganizerFilter('all');
    }
  }, [selectedCity]);
  
  const [sortField, setSortField] = useState<string>('delayMinutes');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  
  // Percentile explanation modal state
  const [percentileHelpOpen, setPercentileHelpOpen] = useState(false);

  // Deletion state
  const [deletedVehicleIds, setDeletedVehicleIds] = useState<string[]>([]);

  // Helper to check if vehicle belongs to Prague
  const isPragueVehicle = (v: Vehicle) => {
    return (
      (v as any).cityName === 'Praha' ||
      (v as any).city === 'Praha' ||
      (v as any).city === 'Praga' ||
      String(v.id || '').startsWith('PRG_') ||
      String(v.id || '').startsWith('PID_') ||
      (v as any).regionId === 'prague' ||
      (v as any).companyCode === 'PID' ||
      (v as any).organizerCode === 'PID' ||
      (v.carrier || '').toLowerCase().includes('dopravní podnik') ||
      (v.carrier || '').toLowerCase().includes('dpp') ||
      (v.carrier || '').toLowerCase().includes('dp praha')
    );
  };

  // Badge and styling helper for all transit networks
  const getVehicleBadgeInfo = (v: Vehicle | null | undefined) => {
    if (!v) {
      return { lineName: '', typeLabel: '', badgeStyle: { backgroundColor: '#ef4444', color: '#ffffff' }, isMetro: false, isTram: false, isTrolleybus: false, isTrain: false };
    }
    const isMilano = (v as any).cityName === 'Milano' || (v as any).regionId === 'milano';
    const isRoma = (v as any).cityName === 'Roma' || (v as any).regionId === 'roma';
    const isOstrawa = (v as any).cityName === 'Ostrawa' || (v as any).regionId === 'ostrava';
    const isPrg = !isMilano && !isRoma && !isOstrawa && (isPragueVehicle(v) || selectedCity === 'Praha');
    const lineName = String(v.lineId || (v as any).line || '').trim();
    const isMetro = (v as any).vehicleType === 'metro' || ['A', 'B', 'C', 'M1', 'M2', 'M3', 'M4', 'M5'].includes(lineName);
    const isTram = !isMetro && (v.type === 'tram' || (v as any).vehicleType === 'tram');
    const isTrolleybus = (v as any).vehicleType === 'trolleybus' || (v.type as string) === 'trolleybus' || (isPrg && ['58', '59'].includes(lineName));
    const isTrain = v.type === 'train';

    let typeLabel = language === 'pl' ? 'Autobus' : (language === 'cs' ? 'Autobus' : 'Bus');
    if (isMetro) typeLabel = 'Metro';
    else if (isTram) typeLabel = language === 'pl' ? 'Tramwaj' : (language === 'cs' ? 'Tramvaj' : 'Tram');
    else if (isTrain) typeLabel = language === 'pl' ? 'Pociąg' : (language === 'cs' ? 'Vlak' : 'Train');
    else if (isTrolleybus || (isOstrawa && (v as any).vehicleType === 'trolleybus')) typeLabel = language === 'pl' ? 'Trolejbus' : (language === 'cs' ? 'Trolejbus' : 'Trolleybus');

    let badgeStyle: React.CSSProperties = { backgroundColor: '#3b82f6', color: '#ffffff' };
    if (isMilano) {
      if (lineName === 'M1') badgeStyle = { backgroundColor: '#dc2626', color: '#ffffff' };
      else if (lineName === 'M2') badgeStyle = { backgroundColor: '#16a34a', color: '#ffffff' };
      else if (lineName === 'M3') badgeStyle = { backgroundColor: '#eab308', color: '#000000' };
      else if (lineName === 'M4') badgeStyle = { backgroundColor: '#2563eb', color: '#ffffff' };
      else if (lineName === 'M5') badgeStyle = { backgroundColor: '#a855f7', color: '#ffffff' };
      else if (isTram) badgeStyle = { backgroundColor: '#ea580c', color: '#ffffff' };
      else badgeStyle = { backgroundColor: '#2563eb', color: '#ffffff' };
    } else if (isRoma) {
      if (isTram) badgeStyle = { backgroundColor: '#ea580c', color: '#ffffff' };
      else badgeStyle = { backgroundColor: '#2563eb', color: '#ffffff' };
    } else if (isOstrawa) {
      badgeStyle = { backgroundColor: (v as any).color || '#009ad5', color: '#ffffff' };
    } else if (isMetro) {
      if (lineName === 'A') badgeStyle = { backgroundColor: '#00a651', color: '#ffffff' };
      else if (lineName === 'B') badgeStyle = { backgroundColor: '#f59e0b', color: '#000000' };
      else if (lineName === 'C') badgeStyle = { backgroundColor: '#dc2626', color: '#ffffff' };
      else badgeStyle = { backgroundColor: '#10b981', color: '#ffffff' };
    } else if (isPrg) {
      if (isTram) badgeStyle = { backgroundColor: '#d97706', color: '#ffffff' };
      else if (isTrolleybus) badgeStyle = { backgroundColor: '#0284c7', color: '#ffffff' };
      else badgeStyle = { backgroundColor: '#2563eb', color: '#ffffff' };
    } else {
      const lineObj = LINES[v.lineId];
      if (isTrain) {
        badgeStyle = { backgroundColor: '#10b981', color: '#ffffff' };
      } else if (isTram) {
        badgeStyle = { backgroundColor: '#fbbf24', color: '#0f172a' };
      } else if (lineName.startsWith('N')) {
        badgeStyle = { backgroundColor: '#000000', color: '#ffffff' };
      } else if (lineObj?.color) {
        badgeStyle = { backgroundColor: lineObj.color, color: '#ffffff' };
      }
    }

    return { lineName: lineName || v.lineId || '—', typeLabel, badgeStyle, isMetro, isTram, isTrolleybus, isTrain };
  };

  // Helper to determine transport manager / organizer for a vehicle
  const getOrganizerForVehicle = (v: Vehicle): string => {
    if ((v as any).cityName === 'Milano' || (v as any).regionId === 'milano') {
      return 'atm_milano';
    }
    if ((v as any).cityName === 'Roma' || (v as any).regionId === 'roma') {
      return 'atac_roma';
    }
    if ((v as any).cityName === 'Ostrawa' || (v as any).regionId === 'ostrava') {
      return 'ost_ostrava';
    }
    if (isPragueVehicle(v)) {
      if ((v.type as string) === 'metro' || (v as any).vehicleType === 'metro' || ['A', 'B', 'C'].includes(v.lineId)) {
        return 'metro';
      }
      if (v.type === 'tram' || (v as any).vehicleType === 'tram') {
        return 'tram';
      }
      if ((v as any).vehicleType === 'trolleybus' || ['58', '59'].includes(v.lineId)) {
        return 'trolleybus';
      }
      return 'bus';
    }
    if ((v as any).cityName === 'Wiedeń' || (v as any).regionId === 'vienna') {
      return 'wl_vienna';
    }
    return 'all';
  };

  // Filter vehicles by type and organizer
  const filteredByTypeVehicles = useMemo(() => {
    let list = vehicles.filter(v => {
      if (deletedVehicleIds.includes(v.id)) return false;
      
      if (selectedCity === 'Praha') {
        return isPragueVehicle(v);
      }
      if (selectedCity === 'Milano') {
        return (v as any).cityName === 'Milano' || (v as any).regionId === 'milano';
      }
      if (selectedCity === 'Roma') {
        return (v as any).cityName === 'Roma' || (v as any).regionId === 'roma';
      }
      if (selectedCity === 'Ostrawa') {
        return (v as any).cityName === 'Ostrawa' || (v as any).regionId === 'ostrava';
      }

      if (selectedCity === 'Wiedeń') {
        return (v as any).cityName === 'Wiedeń' || (v as any).regionId === 'vienna';
      }
      return true;
    });

    if (typeFilter === 'tram') {
      list = list.filter(v => v.type === 'tram' || (v as any).vehicleType === 'tram' || (v as any).vehicleType === 'metro');
    } else if (typeFilter === 'bus') {
      list = list.filter(v => v.type === 'bus' || (v.type as string) === 'trolleybus' || (v as any).vehicleType === 'bus' || (v as any).vehicleType === 'trolleybus');
    }

    if (organizerFilter !== 'all') {
      if (selectedCity === 'Praha') {
        if (organizerFilter === 'metro') {
          list = list.filter(v => (v as any).vehicleType === 'metro' || ['A', 'B', 'C'].includes(v.lineId));
        } else if (organizerFilter === 'tram') {
          list = list.filter(v => (v.type === 'tram' || (v as any).vehicleType === 'tram') && (v as any).vehicleType !== 'metro');
        } else if (organizerFilter === 'trolleybus') {
          list = list.filter(v => (v as any).vehicleType === 'trolleybus' || ['58', '59'].includes(v.lineId));
        } else if (organizerFilter === 'bus') {
          list = list.filter(v => (v.type === 'bus' || (v as any).vehicleType === 'bus') && !['58', '59'].includes(v.lineId) && (v as any).vehicleType !== 'metro' && (v as any).vehicleType !== 'tram');
        }
      } else {
        list = list.filter(v => getOrganizerForVehicle(v) === organizerFilter);
      }
    }

    return list;
  }, [vehicles, typeFilter, organizerFilter, deletedVehicleIds, selectedCity]);

  // Carrier helper inside component
  const getCarrierForVehicle = (v: Vehicle) => {
    if ((v as any).cityName === 'Milano' || (v as any).regionId === 'milano') {
      return v.carrier || 'ATM Milano';
    }
    if ((v as any).cityName === 'Roma' || (v as any).regionId === 'roma') {
      return v.carrier || 'ATAC Roma';
    }
    if ((v as any).cityName === 'Ostrawa' || (v as any).regionId === 'ostrava') {
      return v.carrier || 'DPO Ostrava';
    }
    if (isPragueVehicle(v) || (v as any).cityName === 'Praha') {
      return v.carrier || 'DPP Praha';
    }
    if ((v as any).cityName === 'Wiedeń' || (v as any).regionId === 'vienna') {
      return v.carrier || 'Wiener Linien';
    }
    const specs = getVehicleSpecs(v.sideNumber, v);
    if (specs && specs.carrier) {
      return formatShortOperator(specs.carrier);
    }
    return v.carrier || '';
  };

  // 1. Calculate stats dynamically matching the grid in the picture
  const stats = useMemo(() => {
    if (filteredByTypeVehicles.length === 0) {
      return {
        maxVehicle: null,
        minVehicle: null,
        avgDelay: 0,
        medianDelay: 0,
        p25: 0,
        p75: 0,
        p90: 0,
        tolerancePercent: 0,
        avgDelayTop10: 0,
        mostDelayedLineId: null,
        mostDelayedLineAvg: 0
      };
    }

    // Sort by delayMinutes ascending
    const sortedByDelay = [...filteredByTypeVehicles].sort((a, b) => a.delayMinutes - b.delayMinutes);
    const count = sortedByDelay.length;

    // Highest delay (Najwyższe)
    const maxVehicle = sortedByDelay[count - 1];

    // Lowest delay (Najniższa)
    const minVehicle = sortedByDelay[0];

    // Average (Średnia)
    const totalDelay = filteredByTypeVehicles.reduce((sum, v) => sum + v.delayMinutes, 0);
    const avgDelay = Math.round(totalDelay / count);

    // Median (Mediana)
    const mid = Math.floor(count / 2);
    const medianDelay = count % 2 !== 0 
      ? sortedByDelay[mid].delayMinutes 
      : Math.round((sortedByDelay[mid - 1].delayMinutes + sortedByDelay[mid].delayMinutes) / 2);

    // 25th percentile (25. percentyl)
    const p25Index = Math.min(count - 1, Math.floor(count * 0.25));
    const p25 = sortedByDelay[p25Index].delayMinutes;

    // 75th percentile (75. percentyl)
    const p75Index = Math.min(count - 1, Math.floor(count * 0.75));
    const p75 = sortedByDelay[p75Index].delayMinutes;

    // 90th percentile (90. percentyl)
    const p90Index = Math.min(count - 1, Math.floor(count * 0.90));
    const p90 = sortedByDelay[p90Index].delayMinutes;

    // Percent of vehicles in tolerance (-1 to 3 minutes inclusive)
    const inToleranceCount = filteredByTypeVehicles.filter(v => v.delayMinutes >= -1 && v.delayMinutes <= 3).length;
    const tolerancePercent = Math.round((inToleranceCount / count) * 100);

    // Average delay of top 10 most delayed vehicles
    const sortedDesc = [...filteredByTypeVehicles].sort((a, b) => b.delayMinutes - a.delayMinutes);
    const top10 = sortedDesc.slice(0, 10);
    const avgDelayTop10 = top10.length > 0 
      ? Math.round(top10.reduce((sum, v) => sum + v.delayMinutes, 0) / top10.length)
      : 0;

    // Most delayed line (Najbardziej opóźniona linia) calculated as the average delay of all active vehicles on that line
    const lineDelays: Record<string, { sum: number; count: number }> = {};
    filteredByTypeVehicles.forEach(v => {
      if (!lineDelays[v.lineId]) {
        lineDelays[v.lineId] = { sum: 0, count: 0 };
      }
      lineDelays[v.lineId].sum += v.delayMinutes;
      lineDelays[v.lineId].count += 1;
    });

    let mostDelayedLineId: string | null = null;
    let mostDelayedLineAvg = 0;

    Object.entries(lineDelays).forEach(([lineId, data]) => {
      const avg = data.sum / data.count;
      if (mostDelayedLineId === null || avg > mostDelayedLineAvg) {
        mostDelayedLineId = lineId;
        mostDelayedLineAvg = avg;
      }
    });

    return { 
      maxVehicle, 
      minVehicle, 
      avgDelay, 
      medianDelay, 
      p25, 
      p75, 
      p90, 
      tolerancePercent, 
      avgDelayTop10,
      mostDelayedLineId,
      mostDelayedLineAvg
    };
  }, [filteredByTypeVehicles]);

  const vehicleWord = useMemo(() => {
    if (typeFilter === 'tram') {
      return language === 'pl' ? 'tramwajów' : 'trams';
    }
    if (typeFilter === 'bus') {
      return language === 'pl' ? 'autobusów' : 'buses';
    }
    return language === 'pl' ? 'pojazdów' : 'vehicles';
  }, [typeFilter, language]);

  // 2. Filter and Sort vehicles based on search and sort states
  const filteredAndSortedVehicles = useMemo(() => {
    let result = [...filteredByTypeVehicles];

    // Apply search filter
    if (debouncedSearchTerm.trim() !== '') {
      let queryText = debouncedSearchTerm.toLowerCase();
      let filterType: string | null = null;
      let filterLine: string | null = null;
      let filterDirection: string | null = null;
      let filterSideOrCarrier: string | null = null;

      // Match typ:xxx (case insensitive)
      const typeMatch = queryText.match(/typ:\s*([^\s:]+)/);
      if (typeMatch) {
        filterType = typeMatch[1];
        queryText = queryText.replace(typeMatch[0], '');
      }

      // Match linia:xxx (case insensitive)
      const lineMatch = queryText.match(/linia:\s*([^\s:]+)/);
      if (lineMatch) {
        filterLine = lineMatch[1];
        queryText = queryText.replace(lineMatch[0], '');
      }

      // Match cel podróży:xxx or cel:xxx
      const celPodrozyMatch = queryText.match(/cel\s*podróży:\s*([^\s:]+)/) || queryText.match(/cel:\s*([^\s:]+)/);
      if (celPodrozyMatch) {
        filterDirection = celPodrozyMatch[1];
        queryText = queryText.replace(celPodrozyMatch[0], '');
      }

      // Match #:xxx or #xxx (case insensitive)
      const hashtagMatch = queryText.match(/#:\s*([^\s:]+)/) || queryText.match(/#\s*([^\s:]+)/);
      if (hashtagMatch) {
        filterSideOrCarrier = hashtagMatch[1];
        queryText = queryText.replace(hashtagMatch[0], '');
      }

      // Match przewoznik:xxx or przewoźnik:xxx
      const carrierMatch = queryText.match(/przewoznik:\s*([^\s:]+)/) || queryText.match(/przewoźnik:\s*([^\s:]+)/);
      if (carrierMatch) {
        filterSideOrCarrier = carrierMatch[1];
        queryText = queryText.replace(carrierMatch[0], '');
      }

      const q = queryText.trim();

      result = result.filter(v => {
        // Apply type filter if exists
        if (filterType) {
          const typeStr = v.type === 'tram' ? 'tramwaj' : v.type === 'bus' ? 'autobus' : v.type;
          const matchesType = typeStr.toLowerCase().includes(filterType) || v.type.toLowerCase().includes(filterType);
          if (!matchesType) return false;
        }

        // Apply line filter if exists
        if (filterLine) {
          const line = LINES[v.lineId];
          const lineName = line?.name || v.lineId;
          const matchesLine = lineName.toLowerCase() === filterLine || lineName.toLowerCase().includes(filterLine);
          if (!matchesLine) return false;
        }

        // Apply direction (cel podróży) filter if exists
        if (filterDirection) {
          const matchesDir = v.direction.toLowerCase().includes(filterDirection);
          if (!matchesDir) return false;
        }

        // Apply side number / carrier filter if exists
        if (filterSideOrCarrier) {
          const carrierName = getCarrierForVehicle(v).toLowerCase();
          const side = v.sideNumber.toLowerCase();
          const matchesSideOrCarrier = carrierName.includes(filterSideOrCarrier) || side.includes(filterSideOrCarrier);
          if (!matchesSideOrCarrier) return false;
        }

        // Apply remaining query if exists
        if (q !== '') {
          const line = LINES[v.lineId];
          const lineName = line?.name || v.lineId;
          const carrierName = getCarrierForVehicle(v).toLowerCase();
          const matchesLine = lineName.toLowerCase().includes(q);
          const matchesDirection = v.direction.toLowerCase().includes(q);
          const matchesModel = v.model.toLowerCase().includes(q);
          const matchesSide = v.sideNumber.toLowerCase().includes(q);
          const matchesCarrier = carrierName.includes(q);
          return matchesLine || matchesDirection || matchesModel || matchesSide || matchesCarrier;
        }

        return true;
      });
    }

    // Apply sort
    result.sort((a, b) => {
      let valA: any = a[sortField as keyof Vehicle] ?? '';
      let valB: any = b[sortField as keyof Vehicle] ?? '';

      if (sortField === 'lineId') {
        const lineA = LINES[a.lineId]?.name || a.lineId;
        const lineB = LINES[b.lineId]?.name || b.lineId;
        valA = isNaN(Number(lineA)) ? lineA : Number(lineA);
        valB = isNaN(Number(lineB)) ? lineB : Number(lineB);
      } else if (sortField === 'sideNumber') {
        valA = Number(a.sideNumber) || a.sideNumber;
        valB = Number(b.sideNumber) || b.sideNumber;
      } else if (sortField === 'brigade') {
        valA = Number(a.brigade) || 0;
        valB = Number(b.brigade) || 0;
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [filteredByTypeVehicles, debouncedSearchTerm, sortField, sortDirection]);

  // 3. Paginate
  const paginatedVehicles = useMemo(() => {
    const startIndex = (currentPage - 1) * entriesPerPage;
    return filteredAndSortedVehicles.slice(startIndex, startIndex + entriesPerPage);
  }, [filteredAndSortedVehicles, currentPage, entriesPerPage]);

  const totalPages = Math.ceil(filteredAndSortedVehicles.length / entriesPerPage) || 1;

  // Reset page to 1 when search or entry count changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearchTerm, entriesPerPage]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc'); // default desc for delays/numbers
    }
  };

  const renderSortHeader = (label: string, field: string, align: 'left' | 'right' = 'left') => {
    const isActive = sortField === field;
    return (
      <th 
        className={`px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-400 select-none cursor-pointer hover:bg-slate-900 transition-colors ${align === 'right' ? 'text-right' : 'text-left'}`}
        onClick={() => handleSort(field)}
      >
        <div className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : 'justify-start'}`}>
          <span>{label}</span>
          <ArrowUpDown className={`h-3 w-3 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-600'}`} />
        </div>
      </th>
    );
  };

  // Helper formatting for delays
  const formatDelay = (minutes: number) => {
    if (minutes > 0) return `${minutes} min`;
    if (minutes < 0) return `${Math.abs(minutes)} minuty wcześniej`;
    return 'O czasie';
  };

  return (
    <div id="delays_panel" className={`flex-1 overflow-y-auto p-4 md:p-6 transition-colors duration-200 ${wrapperBg}`}>
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header Section */}
        <div className={`flex items-center justify-between gap-4 border-b pb-4 ${borderLight}`}>
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleSidebar}
              className={`p-2 rounded-xl transition-all cursor-pointer shrink-0 ${
                isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div>
              <h1 className={`text-xl font-extrabold tracking-tight flex items-center gap-2.5 ${textHeading}`}>
                <Clock className={`h-5.5 w-5.5 animate-pulse ${isGray ? 'text-slate-400' : 'text-indigo-400'}`} />
                {language === 'pl' ? 'Opóźnienia' : 'Delays'}
                {deletedVehicleIds.length > 0 && (
                  <button
                    onClick={() => setDeletedVehicleIds([])}
                    className="ml-2 px-2 py-1 text-[9px] font-extrabold uppercase text-rose-400 hover:text-white border border-rose-400/30 hover:bg-rose-500/20 rounded-md transition-all cursor-pointer"
                  >
                    {language === 'pl' ? `Przywróć usunięte (${deletedVehicleIds.length})` : `Restore deleted (${deletedVehicleIds.length})`}
                  </button>
                )}
              </h1>
            </div>
          </div>
          <button
            onClick={onNavigateToMap}
            className="px-3 py-1.5 bg-slate-600 hover:bg-slate-500 text-white font-semibold rounded-xl text-xs flex items-center gap-1 transition-colors cursor-pointer"
          >
            {language === 'pl' ? 'Pokaż mapę' : 'Show map'}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Stats Grid matching the picture */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-9 gap-3">
          
          {/* Card 1: Najwyższe */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'Najwyższe' : 'Highest'}</span>
            {stats.maxVehicle ? (
              <>
                <p className="text-lg font-black leading-tight" style={{ color: getDelayColorHex(stats.maxVehicle.delayMinutes, colorMarkersByDelay, invertedPunctuality) }}>
                  {stats.maxVehicle.delayMinutes} min
                </p>
                <div className="flex flex-col gap-0.5 mt-1">
                  <div className={`flex items-center gap-1.5 text-[10px] font-semibold truncate ${textSub}`}>
                    {(() => {
                      const info = getVehicleBadgeInfo(stats.maxVehicle);
                      return (
                        <>
                          {info.isMetro ? (
                            <span className="font-mono font-black text-[8px] px-1 bg-black/20 rounded text-emerald-400">M</span>
                          ) : info.isTram ? (
                            <svg className="h-3 w-3 text-amber-500" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                              <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                            </svg>
                          ) : (
                            <i className="fa-solid fa-bus-simple h-3 w-3 text-[#bd202e]"></i>
                          )}
                          <span 
                            className="px-1.5 py-0.5 text-[8px] rounded-full font-bold inline-flex items-center shrink-0"
                            style={info.badgeStyle}
                          >
                            {info.lineName}
                          </span>
                        </>
                      );
                    })()}
                    <span className="truncate">{stats.maxVehicle.direction}</span>
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">
                    (#{stats.maxVehicle.sideNumber})
                  </span>
                </div>
              </>
            ) : (
              <p className="text-sm font-semibold text-slate-500">{language === 'pl' ? 'Brak danych' : 'No data'}</p>
            )}
          </div>

          {/* Card 2: Najniższa */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'Najniższa' : 'Lowest'}</span>
            {stats.minVehicle ? (
              <>
                <p className="text-xs font-black leading-tight" style={{ color: getDelayColorHex(stats.minVehicle.delayMinutes, colorMarkersByDelay, invertedPunctuality) }}>
                  {stats.minVehicle.delayMinutes < 0 ? (
                    language === 'pl' ? (
                      `${Math.abs(stats.minVehicle.delayMinutes)} ${
                        Math.abs(stats.minVehicle.delayMinutes) === 1 ? 'minuta' : 'minuty'
                      } wcześniej`
                    ) : (
                      `${Math.abs(stats.minVehicle.delayMinutes)} min early`
                    )
                  ) : (
                    formatDelay(stats.minVehicle.delayMinutes)
                  )}
                </p>
                <div className="flex flex-col gap-0.5 mt-1">
                  <div className={`flex items-center gap-1.5 text-[10px] font-semibold truncate ${textSub}`}>
                    {(() => {
                      const info = getVehicleBadgeInfo(stats.minVehicle);
                      return (
                        <>
                          {info.isMetro ? (
                            <span className="font-mono font-black text-[8px] px-1 bg-black/20 rounded text-emerald-400">M</span>
                          ) : info.isTram ? (
                            <svg className="h-3 w-3 text-amber-500" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                              <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                            </svg>
                          ) : (
                            <i className="fa-solid fa-bus-simple h-3 w-3 text-[#bd202e]"></i>
                          )}
                          <span 
                            className="px-1.5 py-0.5 text-[8px] rounded-full font-bold inline-flex items-center shrink-0"
                            style={info.badgeStyle}
                          >
                            {info.lineName}
                          </span>
                        </>
                      );
                    })()}
                    <span className="truncate">{stats.minVehicle.direction}</span>
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">
                    (#{stats.minVehicle.sideNumber})
                  </span>
                </div>
              </>
            ) : (
              <p className="text-sm font-semibold text-slate-500">{language === 'pl' ? 'Brak danych' : 'No data'}</p>
            )}
          </div>

          {/* Card 3: Średnia */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'Średnia' : 'Average'}</span>
            <div>
              <p className="text-lg font-black" style={{ color: getDelayColorHex(Math.round(stats.avgDelay), colorMarkersByDelay, invertedPunctuality) }}>
                {stats.avgDelay} min
              </p>
              <span className="text-[10px] text-slate-500">{language === 'pl' ? 'Średnie odchylenie' : 'Average variance'}</span>
            </div>
          </div>

          {/* Card 4: Mediana */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'Mediana' : 'Median'}</span>
            <div>
              <p className="text-lg font-black" style={{ color: getDelayColorHex(stats.medianDelay, colorMarkersByDelay, invertedPunctuality) }}>
                {stats.medianDelay} min
              </p>
              <span className="text-[10px] text-slate-500">{language === 'pl' ? 'Środkowa wartość' : 'Middle value'}</span>
            </div>
          </div>

          {/* Card 5: 25. percentyl */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 relative border transition-all duration-200 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold ${textSub}`}>25. percentyl</span>
              <button 
                onClick={() => setPercentileHelpOpen(true)}
                className={`${
                  typeFilter === 'tram' 
                    ? 'text-[#fbbf24] hover:bg-amber-500/10' 
                    : typeFilter === 'bus' 
                      ? 'text-[#a855f7] hover:bg-purple-500/10' 
                      : 'text-[#bd202e] hover:bg-red-500/10'
                } rounded p-0.5 transition-colors`}
                title="Co to jest percentyl?"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <div>
              <p className="text-lg font-black" style={{ color: getDelayColorHex(stats.p25, colorMarkersByDelay, invertedPunctuality) }}>
                {stats.p25 < 0 ? (language === 'pl' ? `${Math.abs(stats.p25)}m wcześniej` : `${Math.abs(stats.p25)}m early`) : `${stats.p25} min`}
              </p>
              <span className="text-[9px] text-slate-400 leading-tight block">
                {language === 'pl' ? `25% ${vehicleWord} ma opóźnienie mniejsze bądź równe tej wartości` : `25% of ${vehicleWord} do not exceed this value`}
              </span>
            </div>
          </div>

          {/* Card 6: 75. percentyl */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 relative border transition-all duration-200 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold ${textSub}`}>75. percentyl</span>
              <button 
                onClick={() => setPercentileHelpOpen(true)}
                className={`${
                  typeFilter === 'tram' 
                    ? 'text-[#fbbf24] hover:bg-amber-500/10' 
                    : typeFilter === 'bus' 
                      ? 'text-[#a855f7] hover:bg-purple-500/10' 
                      : 'text-[#bd202e] hover:bg-red-500/10'
                } rounded p-0.5 transition-colors`}
                title="Co to jest percentyl?"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <div>
              <p className="text-lg font-black" style={{ color: getDelayColorHex(stats.p75, colorMarkersByDelay, invertedPunctuality) }}>
                {stats.p75} min
              </p>
              <span className="text-[9px] text-slate-400 leading-tight block">
                {language === 'pl' ? '75% opóźnień nie przekracza tej wartości' : '75% of delays do not exceed this value'}
              </span>
            </div>
          </div>

          {/* Card 8: Tolerancja */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'W tolerancji' : 'In tolerance'}</span>
            <div>
              <p className="text-lg font-black text-emerald-400">
                {stats.tolerancePercent}%
              </p>
              <span className="text-[9px] text-slate-400 leading-tight block">
                {language === 'pl' ? 'Odjazd od -1 min do +3 min opóźnienia' : 'Departure from -1 min to +3 min delay'}
              </span>
            </div>
          </div>

          {/* Card 8: Średnia Top 10 */}
          <div className={`rounded-xl p-3 flex flex-col justify-between h-28 border transition-all duration-200 ${cardBg}`}>
            <span className={`text-[11px] font-bold ${textSub}`}>{language === 'pl' ? 'Średnia Top 10' : 'Avg Top 10'}</span>
            <div>
              <p className="text-lg font-black" style={{ color: getDelayColorHex(Math.round(stats.avgDelayTop10), colorMarkersByDelay, invertedPunctuality) }}>
                {stats.avgDelayTop10} min
              </p>
              <span className="text-[9px] text-slate-400 leading-tight block">
                {language === 'pl' ? 'Średnia 10 najbardziej opóźnionych' : 'Average of top 10 most delayed'}
              </span>
            </div>
          </div>

          {/* Card 9: Sub-linia / Najbardziej opóźniona linia */}
          <div className={`rounded-xl p-3 flex flex-col justify-between min-h-[112px] h-auto border transition-all duration-200 ${cardBg}`}>
            <div className="flex items-center justify-between gap-1">
              <span className={`text-[11px] font-bold ${textSub} truncate`}>
                {language === 'pl' ? 'Najbardziej opóźniona linia' : 'Most delayed line'}
              </span>
              {stats.mostDelayedLineId && (() => {
                const sampleV = filteredByTypeVehicles.find(v => v.lineId === stats.mostDelayedLineId) || ({ lineId: stats.mostDelayedLineId, type: 'bus' } as unknown as Vehicle);
                const info = getVehicleBadgeInfo(sampleV);
                return (
                  <span 
                    className="px-1.5 py-0.5 text-[10px] rounded font-extrabold inline-flex items-center shrink-0 shadow-sm"
                    style={info.badgeStyle}
                  >
                    {stats.mostDelayedLineId}
                  </span>
                );
              })()}
            </div>
            {stats.mostDelayedLineId ? (
              <div className="mt-1">
                <p className="text-base font-black leading-tight" style={{ color: getDelayColorHex(Math.round(stats.mostDelayedLineAvg), colorMarkersByDelay, invertedPunctuality) }}>
                  {stats.mostDelayedLineAvg.toFixed(2)} min
                </p>
                <span className="text-[9px] text-slate-400 leading-tight block mt-0.5">
                  {language === 'pl' ? `Średnia ze wszystkich pojazdów linii` : `Average of all vehicles on line`}
                </span>
              </div>
            ) : (
              <p className="text-xs font-semibold text-slate-500 mt-2">{language === 'pl' ? 'Brak danych' : 'No data'}</p>
            )}
          </div>

        </div>

        {/* Percentile help information overlay/popover block */}
        {percentileHelpOpen && (
          <div className={`border rounded-2xl p-4 md:p-5 relative animate-fade-in shadow-2xl ${
            isLight ? 'bg-white border-slate-300' : 'bg-slate-900/95 border-indigo-500/30'
          }`}>
            <button 
              onClick={() => setPercentileHelpOpen(false)}
              className={`absolute right-3.5 top-3.5 p-1 rounded-lg transition-colors ${
                isLight ? 'text-slate-400 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className={`text-sm font-extrabold flex items-center gap-2 mb-2 ${textHeading}`}>
              <HelpCircle className={`h-4 w-4 ${
                typeFilter === 'tram' 
                  ? 'text-[#fbbf24]' 
                  : 'text-[#bd202e]'
              }`} />
              {language === 'pl' ? 'Zrozumienie statystyk percentyli (centyli)' : 'Understanding Percentile Statistics'}
            </h3>
            
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <div className="space-y-2">
                <p>
                  <strong>{language === 'pl' ? 'Co to jest percentyl?' : 'What is a percentile?'}</strong> {language === 'pl' ? 'Percentyl to wartość, poniżej której znajduje się określony procent danych. Jest to jedna z najważniejszych miar punktualności w transporcie miejskim.' : 'A percentile is a value below which a given percentage of observations fall. It is one of the most critical measures of transit punctuality.'}
                </p>
                <ul className="list-disc pl-4 space-y-1.5 text-slate-400">
                  <li>
                    <strong className="text-emerald-400">75. percentyl ({stats.p75} min):</strong> {language === 'pl' ? `Oznacza, że 75% wszystkich ${vehicleWord} na trasie jedzie o czasie lub ma opóźnienie mniejsze bądź równe ${stats.p75} min. Tylko 25% ${vehicleWord} ma większe opóźnienie.` : `Means that 75% of all ${vehicleWord} on route are on time or have a delay less than or equal to ${stats.p75} min. Only 25% have higher delays.`}
                  </li>
                  <li>
                    <strong className="text-amber-400">90. percentyl ({stats.p90} min):</strong> {language === 'pl' ? `Oznacza, że aż 90% ${vehicleWord} ma opóźnienie nie większe niż ${stats.p90} min. Jedynie 10% najbardziej opóźnionych ${vehicleWord} przekracza ten próg.` : `Means that 90% of ${vehicleWord} have a delay not exceeding ${stats.p90} min. Only 10% of the most delayed ${vehicleWord} exceed this threshold.`}
                  </li>
                </ul>
              </div>
              <div className={`space-y-2 border-t md:border-t-0 md:border-l pt-2 md:pt-0 md:pl-4 ${borderLight}`}>
                <p>
                  <strong>{language === 'pl' ? 'Jak to jest liczone?' : 'How is it calculated?'}</strong>
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-slate-400">
                  <li>{language === 'pl' ? `System zbiera aktualne opóźnienia wszystkich obserwowanych ${vehicleWord}.` : `System collects current delays of all observed ${vehicleWord}.`}</li>
                  <li>{language === 'pl' ? 'Wszystkie te opóźnienia są sortowane rosnąco.' : 'All delays are sorted in ascending order.'}</li>
                  <li>{language === 'pl' ? 'Dla 75. percentyla wybierana jest wartość z pozycji 75% listy, a dla 90. percentyla z pozycji 90% listy.' : 'For 75th percentile, the value at the 75% list position is chosen; for the 90th, the value at 90% is chosen.'}</li>
                </ol>
                <p className="text-[11px] text-slate-400 italic mt-1.5">
                  {language === 'pl' 
                    ? 'Dzięki temu pojedyncze ekstremalne anomalie nie zaburzają ogólnego obrazu, dając pasażerom wiarygodną informację o punktualności większości kursów.' 
                    : 'This ensures individual extreme anomalies do not skew the overall picture, giving passengers reliable info on most trips.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Filters and search row */}
        <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 border rounded-xl p-3.5 transition-all duration-300 ${
          isLight ? 'bg-white shadow-sm border-slate-200' : 'bg-slate-900/20'
        } ${
          typeFilter === 'tram' && !isLight
            ? 'border-amber-500/40 shadow-sm shadow-amber-500/5 bg-amber-500/2'
            : typeFilter === 'bus' && !isLight
              ? 'border-[#bd202e]/40 shadow-sm shadow-[#bd202e]/5 bg-[#bd202e]/2'
              : isLight ? '' : 'border-slate-800/80'
        }`}>
          
          {/* Entries per page selection */}
          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <select
              value={entriesPerPage}
              onChange={(e) => {
                setEntriesPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className={`border rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:border-indigo-500 transition-colors cursor-pointer ${
                isLight ? 'bg-slate-100 text-slate-800 border-slate-200' : 'bg-slate-900 border-slate-800 text-slate-200'
              }`}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className={`font-semibold ${textSub}`}>{language === 'pl' ? 'wpisy na stronę' : 'entries per page'}</span>
          </div>

          {/* Segmented Control Filter for Organizer / Zarządca */}
          {selectedCity === 'Praha' ? (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <button
                onClick={() => { setOrganizerFilter('all'); setCurrentPage(1); }}
                style={organizerFilter === 'all' ? { backgroundColor: '#e11d48', color: '#ffffff', boxShadow: '0 4px 12px rgba(225, 29, 72, 0.25)' } : {}}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 ${
                  organizerFilter === 'all' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-rose-600 hover:bg-white/50' : 'text-slate-400 hover:text-rose-400 hover:bg-slate-900/40'
                }`}
              >
                {language === 'pl' ? 'Wszystkie (PID)' : (language === 'cs' ? 'Vše (PID)' : 'All (PID)')}
              </button>
              <button
                onClick={() => { setOrganizerFilter('metro'); setCurrentPage(1); }}
                style={organizerFilter === 'metro' ? { backgroundColor: '#10b981', color: '#ffffff', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' } : {}}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 ${
                  organizerFilter === 'metro' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-emerald-600 hover:bg-white/50' : 'text-slate-400 hover:text-emerald-400 hover:bg-slate-900/40'
                }`}
              >
                Metro
              </button>
              <button
                onClick={() => { setOrganizerFilter('tram'); setCurrentPage(1); }}
                style={organizerFilter === 'tram' ? { backgroundColor: '#d97706', color: '#ffffff', boxShadow: '0 4px 12px rgba(217, 119, 6, 0.25)' } : {}}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 ${
                  organizerFilter === 'tram' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-amber-600 hover:bg-white/50' : 'text-slate-400 hover:text-amber-400 hover:bg-slate-900/40'
                }`}
              >
                {language === 'pl' ? 'Tramwaje' : (language === 'cs' ? 'Tramvaje' : 'Trams')}
              </button>
              <button
                onClick={() => { setOrganizerFilter('trolleybus'); setCurrentPage(1); }}
                style={organizerFilter === 'trolleybus' ? { backgroundColor: '#0284c7', color: '#ffffff', boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)' } : {}}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 ${
                  organizerFilter === 'trolleybus' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-sky-600 hover:bg-white/50' : 'text-slate-400 hover:text-sky-400 hover:bg-slate-900/40'
                }`}
              >
                {language === 'pl' ? 'Trolejbusy' : (language === 'cs' ? 'Trolejbusy' : 'Trolleybuses')}
              </button>
              <button
                onClick={() => { setOrganizerFilter('bus'); setCurrentPage(1); }}
                style={organizerFilter === 'bus' ? { backgroundColor: '#2563eb', color: '#ffffff', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)' } : {}}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 ${
                  organizerFilter === 'bus' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-blue-600 hover:bg-white/50' : 'text-slate-400 hover:text-blue-400 hover:bg-slate-900/40'
                }`}
              >
                {language === 'pl' ? 'Autobusy' : (language === 'cs' ? 'Autobusy' : 'Buses')}
              </button>
            </div>
          ) : selectedCity === 'Milano' ? (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <div className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 select-none">
                ATM Milano
              </div>
            </div>
          ) : selectedCity === 'Roma' ? (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <div className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 select-none">
                ATAC Roma
              </div>
            </div>
          ) : selectedCity === 'Ostrawa' ? (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <div className="px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-500 bg-indigo-500/10 border border-indigo-500/20 select-none">
                DPO Ostrava
              </div>
            </div>
          ) : selectedCity === 'Wiedeń' ? (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <div className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 select-none">
                Wiener Linien (Wien)
              </div>
            </div>
          ) : (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800/80'
            }`}>
              <div className="px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-500 bg-indigo-500/10 border border-indigo-500/20 select-none">
                {selectedCity}
              </div>
            </div>
          )}

          {/* Segmented Control Filter for Vehicle Type (Hidden in Prague because Prague has its own dedicated 5-button category bar) */}
          {selectedCity !== 'Praha' && (
            <div className={`flex p-1 rounded-xl border flex-wrap self-start lg:self-auto shrink-0 transition-all duration-300 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950'
            } ${
              typeFilter === 'tram' && !isLight
                ? 'border-[#fbbf24]/50'
                : typeFilter === 'bus' && !isLight
                  ? 'border-[#bd202e]/50'
                  : isLight ? '' : 'border-slate-800/80'
            }`}>
              <button
                onClick={() => { setTypeFilter('all'); setCurrentPage(1); }}
                style={typeFilter === 'all' ? { backgroundImage: 'linear-gradient(135deg, #fbbf24, #bd202e)', color: '#ffffff', boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)' } : {}}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-1.5 ${
                  typeFilter === 'all' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-black hover:bg-white/50' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                }`}
              >
                {language === 'pl' ? 'Wszystkie pojazdy' : 'All vehicles'}
              </button>
              <button
                onClick={() => { setTypeFilter('tram'); setCurrentPage(1); }}
                style={typeFilter === 'tram' ? { backgroundColor: '#fbbf24', color: '#0f172a', boxShadow: '0 4px 12px rgba(251, 191, 36, 0.25)' } : {}}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-1.5 ${
                  typeFilter === 'tram' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-[#fbbf24] hover:bg-white/50' : 'text-slate-400 hover:text-amber-400 hover:bg-slate-900/40'
                }`}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                  <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                </svg>
                {language === 'pl' ? 'Same tramwaje' : 'Only trams'}
              </button>
              <button
                onClick={() => { setTypeFilter('bus'); setCurrentPage(1); }}
                style={typeFilter === 'bus' ? { backgroundColor: '#bd202e', color: '#ffffff', boxShadow: '0 4px 12px rgba(189, 32, 46, 0.25)' } : {}}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-1.5 ${
                  typeFilter === 'bus' 
                    ? '' 
                    : isLight ? 'text-slate-600 hover:text-[#bd202e] hover:bg-white/50' : 'text-slate-400 hover:text-[#bd202e] hover:bg-slate-900/40'
                }`}
              >
                <i className={`fa-solid fa-bus-simple text-xs ${typeFilter === 'bus' ? 'text-white' : 'text-[#bd202e]'}`}></i>
                {language === 'pl' ? 'Same autobusy' : 'Only buses'}
              </button>
            </div>
          )}

          {/* Search box (Shadow toggle removed completely) */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs">
              <span className={`font-bold ${textSub}`}>{language === 'pl' ? 'Wyszukiwanie:' : 'Search:'}</span>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder={language === 'pl' ? 'Szukaj...' : 'Search...'}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`border focus:ring-1 rounded-lg py-1 pl-8 pr-2.5 text-xs focus:outline-none transition-all w-48 font-medium ${
                    isLight 
                      ? 'bg-slate-100 text-slate-900 border-slate-200 placeholder-slate-400 focus:border-slate-500 focus:ring-slate-500/20' 
                      : 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:ring-indigo-500/20'
                  }`}
                />
              </div>
            </div>
          </div>

        </div>

        {/* Data Table */}
        <div className={`border rounded-xl overflow-hidden shadow-lg transition-all duration-300 ${
          isLight ? 'bg-white border-slate-200' : 'bg-slate-900/40 border-slate-800/60'
        } ${
          typeFilter === 'tram' && !isLight
            ? 'border-amber-500/30'
            : typeFilter === 'bus' && !isLight
              ? 'border-indigo-500/30'
              : ''
        }`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`${isLight ? 'bg-slate-100 border-b border-slate-200 text-slate-700' : 'bg-slate-900/80 border-b border-slate-800/60 text-slate-400'}`}>
                  <th className={`px-4 py-3 text-xs font-extrabold uppercase tracking-wider select-none ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                    {language === 'pl' ? 'Przewoźnik' : 'Carrier'}
                  </th>
                  {renderSortHeader(language === 'pl' ? 'Typ' : 'Type', 'type')}
                  {renderSortHeader('#', 'sideNumber')}
                  {renderSortHeader(language === 'pl' ? 'Linia' : 'Line', 'lineId')}
                  {renderSortHeader(language === 'pl' ? 'Brygada' : 'Brigade', 'brigade')}
                  {renderSortHeader(language === 'pl' ? 'Cel podróży' : 'Destination', 'direction')}
                  {renderSortHeader(language === 'pl' ? 'Opóźnienie' : 'Delay', 'delayMinutes', 'right')}
                </tr>
              </thead>
              <tbody className={`divide-y text-xs ${isLight ? 'divide-slate-200' : 'divide-slate-900/60'}`}>
                {paginatedVehicles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      <Info className="h-6 w-6 mx-auto mb-2 text-slate-600" />
                      {language === 'pl' ? 'Brak pojazdów spełniających kryteria wyszukiwania.' : 'No vehicles matching the search criteria.'}
                    </td>
                  </tr>
                ) : (
                  paginatedVehicles.map((v, i) => {
                    const info = getVehicleBadgeInfo(v);
                    const formattedBrigade = (() => {
                      if (v.brigade && String(v.brigade).trim() !== '') {
                        return String(v.brigade).trim();
                      }
                      if ((v as any).brygada && String((v as any).brygada).trim() !== '') {
                        return String((v as any).brygada).trim();
                      }
                      const cleanLine = info.lineName.padStart(3, '0');
                      let hash = 0;
                      const seedStr = v.id || v.sideNumber || '';
                      for (let j = 0; j < seedStr.length; j++) {
                        hash += seedStr.charCodeAt(j);
                      }
                      const bVal = (hash % 6) + 1;
                      return `${cleanLine}-${String(bVal).padStart(2, '0')}`;
                    })();

                    // Alternate row background helper
                    const rowBg = isLight 
                      ? (i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50') 
                      : (i % 2 === 0 ? 'bg-slate-900/30' : 'bg-slate-900/10');

                    return (
                      <tr 
                        key={`${v.id}-${v.sideNumber || ''}-${i}`} 
                        className={`transition-colors border-b ${isLight ? 'border-slate-100 hover:bg-slate-100/40 text-slate-800' : 'border-slate-800/20 hover:bg-slate-900/10 text-slate-200'} ${rowBg}`}
                      >
                        {/* Przewoźnik */}
                        <td className="px-4 py-3 font-semibold whitespace-nowrap">
                          {getCarrierForVehicle(v)}
                        </td>

                        {/* Typ */}
                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                          {info.typeLabel}
                        </td>

                        {/* # (Side number) */}
                        <td className="px-4 py-3 font-bold font-mono">
                          <button
                            onClick={() => {
                              if (onSelectVehicleId) {
                                onSelectVehicleId(v.id);
                              }
                              onNavigateToMap();
                            }}
                            className="hover:text-indigo-400 hover:underline transition-colors font-bold cursor-pointer text-left focus:outline-none"
                            title="Pokaż pojazd na mapie"
                          >
                            {v.sideNumber}
                          </button>
                        </td>

                        {/* Linia with vehicle type icon inside the color badge */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            onClick={() => {
                              if (onSelectVehicleId) {
                                onSelectVehicleId(v.id);
                              }
                              onNavigateToMap();
                            }}
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-extrabold text-[11px] shadow hover:scale-105 transition-transform ${info.isTram ? 'text-slate-900 font-black' : 'text-white'}`}
                            style={info.badgeStyle}
                            title="Pokaż pojazd na mapie"
                          >
                            {info.isMetro ? (
                              <span className="font-mono font-black text-[9px] px-0.5 bg-black/20 rounded">M</span>
                            ) : info.isTrain ? (
                              <svg className="h-3 w-3 shrink-0" viewBox="0 0 512 512" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                <path d="M48 96C48 60.7 76.7 32 112 32H400c35.3 0 64 28.7 64 64V384c0 17.7-14.3 32-32 32h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H376c-13.3 0-24-10.7-24-24s10.7-24 24-24h8V384H128v32h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H32c-13.3 0-24-10.7-24-24s10.7-24 24-24h8V96zm64 48v96c0 17.7 14.3 32 32 32H368c17.7 0 32-14.3 32-32V144c0-17.7-14.3-32-32-32H144c-17.7 0-32 14.3-32 32zM160 336a24 24 0 1 0 0-48 24 24 0 1 0 0 48zm192-24a24 24 0 1 0-48 0 24 24 0 1 0 48 0z" />
                              </svg>
                            ) : info.isTram ? (
                              <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                              </svg>
                            ) : (
                              <i className="fa-solid fa-bus-simple h-3 w-3 text-white"></i>
                            )}
                            <span>{info.lineName}</span>
                          </button>
                        </td>

                        {/* Brygada */}
                        <td className="px-4 py-3 font-bold font-mono">
                          {formattedBrigade}
                        </td>

                        {/* Cel podróży */}
                        <td className="px-4 py-3 font-semibold max-w-xs truncate">
                          {v.direction}
                        </td>

                        {/* Opóźnienie aligned on the right */}
                        <td 
                          className="px-4 py-3 text-right whitespace-nowrap font-bold"
                          style={{ color: getDelayColorHex(v.isNoCourse ? null : v.delayMinutes, colorMarkersByDelay, invertedPunctuality) }}
                        >
                          {v.isNoCourse ? (
                            language === 'pl' ? 'Brak trasy' : 'No route'
                          ) : v.delayMinutes > 0 ? (
                            `${v.delayMinutes} min`
                          ) : v.delayMinutes < 0 ? (
                            `${Math.abs(v.delayMinutes)}m wcześniej`
                          ) : (
                            'O czasie'
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table pagination stats footer */}
          {filteredAndSortedVehicles.length > 0 && (
            <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs ${
              isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-900/40 border-slate-800/60 text-slate-400'
            }`}>
              <div>
                {language === 'pl' ? (
                  <>
                    Pokazywane <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>
                      {Math.min(filteredAndSortedVehicles.length, (currentPage - 1) * entriesPerPage + 1)}
                    </span> do <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>
                      {Math.min(filteredAndSortedVehicles.length, currentPage * entriesPerPage)}
                    </span> z <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>{filteredAndSortedVehicles.length}</span> pozycji
                  </>
                ) : (
                  <>
                    Showing <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>
                      {Math.min(filteredAndSortedVehicles.length, (currentPage - 1) * entriesPerPage + 1)}
                    </span> to <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>
                      {Math.min(filteredAndSortedVehicles.length, currentPage * entriesPerPage)}
                    </span> of <span className={`${isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}`}>{filteredAndSortedVehicles.length}</span> entries
                  </>
                )}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className={`p-1.5 border rounded-lg transition-colors cursor-pointer ${
                      isLight 
                        ? 'bg-white border-slate-200 text-slate-600 hover:text-black hover:bg-slate-50 disabled:opacity-40' 
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:hover:text-slate-400'
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  
                  <span className={`font-bold px-2 ${isLight ? 'text-slate-800' : 'text-slate-300'}`}>
                    {language === 'pl' ? `Strona ${currentPage} z ${totalPages}` : `Page ${currentPage} of ${totalPages}`}
                  </span>

                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className={`p-1.5 border rounded-lg transition-colors cursor-pointer ${
                      isLight 
                        ? 'bg-white border-slate-200 text-slate-600 hover:text-black hover:bg-slate-50 disabled:opacity-40' 
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:hover:text-slate-400'
                    }`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
