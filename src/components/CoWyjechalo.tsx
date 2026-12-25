/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { Vehicle, LINES, TransitStop, VehicleSpecs } from '../data/transitData';
import { ref, get } from 'firebase/database';
import { rtdb } from '../firebase';
import { 
  getLocalTime, 
  formatDateStr, 
  trackCoWyjechalo, 
  cleanSideNumber, 
  isSameVehicle, 
  getCompanyCodeForVehicle, 
  getVehicleUniqueKey 
} from '../utils/coWyjechaloTracker';
import { 
  Activity, 
  ShieldAlert, 
  Bus, 
  Clock, 
  Search, 
  ExternalLink, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle, 
  Menu, 
  Database, 
  Check, 
  X, 
  Server,
  Filter,
  ArrowLeft,
  Calendar,
  Play,
  ChevronDown,
  Sparkles,
  Award,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown
} from 'lucide-react';

interface CoWyjechaloProps {
  vehicles: Vehicle[];
  stops: Record<string, TransitStop>;
  onSelectLine: (lineId: string | null) => void;
  onNavigateToMap: () => void;
  onToggleSidebar?: () => void;
  theme?: 'light' | 'dark' | 'midnight' | 'gray';
  language?: 'pl' | 'en' | 'cs';
  mode?: 'new' | 'old';
  showBrigadeNumber?: boolean;
  onSelectVehicleId?: (id: string | null) => void;
  selectedCity?: string;
}

interface ActivityLog {
  id: string;
  time: string;
  text: string;
  type: 'tram' | 'bus' | 'metro' | 'train' | 'trolleybus';
  lineName: string;
}


export default function CoWyjechalo({
  vehicles,
  stops,
  onSelectLine,
  onNavigateToMap,
  onToggleSidebar,
  theme = 'dark',
  language = 'pl',
  mode = 'old',
  showBrigadeNumber = false,
  onSelectVehicleId,
  selectedCity
}: CoWyjechaloProps) {
  const isSystemHealthy = vehicles && vehicles.length > 0;
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  // New layout states
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [loadedDate, setLoadedDate] = useState<string>('');
  const [isLoadingDates, setIsLoadingDates] = useState<boolean>(false);
  const [isLoadingDayData, setIsLoadingDayData] = useState<boolean>(false);
  const [activeDayData, setActiveDayData] = useState<any>(null);
  const [selectedOperator, setSelectedOperator] = useState<string>('all');

  useEffect(() => {
    setSelectedOperator('all');
  }, [selectedCity]);
  const [clockTime, setClockTime] = useState<string>('');
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [showHealthPopup, setShowHealthPopup] = useState<boolean>(false);

  const [isMobile, setIsMobile] = useState<boolean>(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Categories & Outings After Break states
  const [activeCategoryTab, setActiveCategoryTab] = useState<'all_outings' | 'brigade_schedules' | 'break_outings' | 'vehicle_run_table'>('all_outings');
  const [selectedBrigadeRoute, setSelectedBrigadeRoute] = useState<string | null>(null);
  const [previousDaysData, setPreviousDaysData] = useState<any[]>([]);
  const [allDatesData, setAllDatesData] = useState<Record<string, any>>({});
  const [isLoadingAllDatesData, setIsLoadingAllDatesData] = useState<boolean>(false);
  const [isLoadingPrevious, setIsLoadingPrevious] = useState<boolean>(false);
  const [allScheduledBrigades, setAllScheduledBrigades] = useState<any[]>([]);
  const [isLoadingAllBrigades, setIsLoadingAllBrigades] = useState<boolean>(false);

  const [selectedBrigade, setSelectedBrigade] = useState<{ routeId: string; brigade: string; date: string } | null>(null);
  const [brigadeScheduleData, setBrigadeScheduleData] = useState<any[]>([]);
  const [isLoadingBrigade, setIsLoadingBrigade] = useState<boolean>(false);
  const [brigadeError, setBrigadeError] = useState<string | null>(null);

  type SortField = 'sideNumber' | 'model' | 'year' | 'brigade' | 'fromTime' | 'toTime';
  type SortDirection = 'asc' | 'desc';
  const [sortField, setSortField] = useState<SortField>('sideNumber');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 text-slate-500 opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-sky-500 font-extrabold shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 text-sky-500 font-extrabold shrink-0" />
    );
  };

  const parseBrigadeId = (brigadeIdStr: string) => {
    if (!brigadeIdStr || !brigadeIdStr.includes('-')) {
      return { routeId: '', brigade: '' };
    }
    const parts = brigadeIdStr.split('-');
    return {
      routeId: parts[0].replace(/#/g, '').trim(),
      brigade: parts[1].replace(/#/g, '').trim()
    };
  };

  const getActiveCourseIndex = (schedule: any[]) => {
    const pDate = getLocalTime();
    const currentMin = pDate.getHours() * 60 + pDate.getMinutes();
    
    let bestIdx = -1;
    let minDiff = Infinity;
    
    for (let i = 0; i < schedule.length; i++) {
      const course = schedule[i];
      if (!course.startTime || !course.endTime) continue;
      const [sh, sm] = course.startTime.split(':').map(Number);
      const [eh, em] = course.endTime.split(':').map(Number);
      const sMin = sh * 60 + sm;
      const eMin = eh * 60 + em;
      
      if (currentMin >= sMin && currentMin <= eMin) {
        return i;
      }
      
      const diff = Math.abs(sMin - currentMin);
      if (diff < minDiff) {
        minDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const handleSelectBrigade = async (brigadeIdStr: string) => {
    const parsed = parseBrigadeId(brigadeIdStr);
    if (!parsed.routeId || !parsed.brigade) return;
    
    setSelectedBrigade({
      routeId: parsed.routeId,
      brigade: parsed.brigade,
      date: selectedDate || formatDateStr(getLocalTime())
    });
    
    setIsLoadingBrigade(true);
    setBrigadeError(null);
    setBrigadeScheduleData([]);
    
    try {
      const url = `/api/brigade-schedule?routeId=${encodeURIComponent(parsed.routeId)}&brigade=${encodeURIComponent(parsed.brigade)}&date=${encodeURIComponent(selectedDate)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Nie udało się pobrać rozkładu.');
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) throw new Error('Nieprawidłowy format odpowiedzi.');
      const data = await res.json();
      if (data.success) {
        setBrigadeScheduleData(data.schedule || []);
      } else {
        setBrigadeError(data.error || (language === 'pl' ? 'Nie znaleziono rozkładu brygadowego' : 'No schedule found for this brigade.'));
      }
    } catch (err: any) {
      console.error('Error fetching brigade schedule in CoWyjechalo:', err);
      setBrigadeError(language === 'pl' 
        ? 'Wystąpił błąd podczas ładowania rozkładu brygady.' 
        : 'An error occurred while loading the brigade schedule.');
    } finally {
      setIsLoadingBrigade(false);
    }
  };

  // Operator of the currently selected city (foreign operators only)
  const cityOperatorName = selectedCity === 'Praha' ? 'DPP'
    : selectedCity === 'Ostrawa' ? 'DPO'
    : selectedCity === 'Roma' ? 'ATAC'
    : selectedCity === 'Milano' ? 'ATM'
    : selectedCity === 'Wiedeń' ? 'Wiener Linien'
    : '';

  // Operator comes from the vehicle data itself; fall back to the city operator.
  const getOperatorBySideNumber = (_sideNumber: string, dbOperator?: string, vehicleObj?: any): string => {
    const fromVehicle = vehicleObj?.carrier || vehicleObj?.operator || vehicleObj?.operatorName || vehicleObj?.companyName || '';
    return String(dbOperator || fromVehicle || cityOperatorName || '').trim();
  };

  const getCarrierBadgeStyles = (_sideNumber: string, _dbOperator: string, isLightMode: boolean, _vehicleObj?: any) => {
    return isLightMode
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
  };

  // Clock updater (local timezone)
  useEffect(() => {
    if (mode !== 'new') return;
    const updateClock = () => {
      const pDate = getLocalTime();
      setClockTime(
        `${String(pDate.getHours()).padStart(2, '0')}:${String(pDate.getMinutes()).padStart(2, '0')}:${String(pDate.getSeconds()).padStart(2, '0')}`
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [mode]);

  // Load Day and Previous 7 Days Data Helper
  const loadDayAndPreviousData = async (dateStr: string, allDates: string[] = availableDates) => {
    setIsLoadingDayData(true);
    setIsLoadingPrevious(true);
    setIsLoadingAllBrigades(true);
    try {
      // 1. Load active day data and scheduled brigades in parallel
      const snapPromise = get(ref(rtdb, `co_wyjechalo/${dateStr}`)).catch(err => {
        console.warn(`Failed to load co_wyjechalo/${dateStr} snapshot:`, err);
        return null;
      });
      const schedPromise = fetch(`/api/all-processed-brigades?date=${dateStr}`)
        .then(res => res.ok ? res.json() : null)
        .catch(err => {
          console.warn(`Failed to fetch scheduled brigades for date ${dateStr}:`, err);
          return null;
        });

      const [snap, schedData] = await Promise.all([snapPromise, schedPromise]);

      let currentData = { date: dateStr, vehicles: [] };
      if (snap && typeof snap.exists === 'function' && snap.exists()) {
        currentData = snap.val();
      }
      setActiveDayData(currentData);
      setLoadedDate(dateStr);

      if (schedData && schedData.success && schedData.brigades) {
        setAllScheduledBrigades(schedData.brigades);
      } else {
        setAllScheduledBrigades([]);
      }

      // 2. Load up to 7 previous days
      const targetDates = allDates.length > 0 ? allDates : availableDates;
      const currentIndex = targetDates.indexOf(dateStr);
      if (currentIndex !== -1) {
        const previousDates = targetDates.slice(currentIndex + 1, currentIndex + 8);
        const prevResults: any[] = [];
        await Promise.all(previousDates.map(async (dStr) => {
          try {
            const pSnap = await get(ref(rtdb, `co_wyjechalo/${dStr}`));
            if (pSnap.exists()) {
              prevResults.push(pSnap.val());
            }
          } catch (e) {
            console.error(`Error loading previous day data for ${dStr}:`, e);
          }
        }));
        setPreviousDaysData(prevResults);
      } else {
        setPreviousDaysData([]);
      }
    } catch (err) {
      console.error('Error loading day and previous data:', err);
    } finally {
      setIsLoadingDayData(false);
      setIsLoadingPrevious(false);
      setIsLoadingAllBrigades(false);
    }
  };

  // Fetch Dates List and initial Day Data
  useEffect(() => {
    if (mode !== 'new') return;
    async function loadDates() {
      setIsLoadingDates(true);
      try {
        const snap = await get(ref(rtdb, 'co_wyjechalo_dates'));
        const datesList: string[] = [];
        if (snap.exists()) {
          const val = snap.val();
          if (val && typeof val === 'object') {
            Object.keys(val).forEach(key => {
              datesList.push(key);
            });
          }
        }
        
        const todayStr = formatDateStr(getLocalTime());
        if (!datesList.includes(todayStr)) {
          datesList.push(todayStr);
        }
        
        datesList.sort((a, b) => b.localeCompare(a));
        setAvailableDates(datesList);
        setSelectedDate(todayStr);
        
        await loadDayAndPreviousData(todayStr, datesList);
      } catch (e) {
        console.error('Error loading available dates:', e);
      } finally {
        setIsLoadingDates(false);
      }
    }
    loadDates();
  }, [mode]);

  // Periodic Auto-Refresh for Today (Live Mode)
  useEffect(() => {
    if (mode !== 'new' || !selectedDate) return;
    const todayStr = formatDateStr(getLocalTime());
    let intervalId: any;
    if (selectedDate === todayStr) {
      intervalId = setInterval(() => {
        loadDayAndPreviousData(selectedDate);
      }, 30000); // 30s auto-refresh
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [selectedDate, mode, availableDates]);

  // Trigger tracker on live vehicles update if today is selected
  useEffect(() => {
    if (selectedCity === 'Praha' || selectedCity === 'Roma') {
      // Prague and Rome are strictly live - no saving or tracking in Co Wyjechało
      return;
    }
    if (mode === 'new' && vehicles && vehicles.length > 0) {
      const todayStr = formatDateStr(getLocalTime());
      if (selectedDate === todayStr || !selectedDate) {
        trackCoWyjechalo(vehicles).then(() => {
          loadDayAndPreviousData(todayStr);
        }).catch(() => null);
      }
    }
  }, [vehicles, mode, selectedDate, selectedCity]);

  // Load all dates data for vehicle run matrix
  useEffect(() => {
    if (mode !== 'new' || activeCategoryTab !== 'vehicle_run_table' || availableDates.length === 0) return;
    async function loadAllDates() {
      setIsLoadingAllDatesData(true);
      try {
        const results: Record<string, any> = {};
        await Promise.all(
          availableDates.map(async (dStr) => {
            try {
              const snap = await get(ref(rtdb, `co_wyjechalo/${dStr}`));
              if (snap.exists()) {
                results[dStr] = snap.val();
              } else {
                results[dStr] = { date: dStr, vehicles: [] };
              }
            } catch (e) {
              results[dStr] = { date: dStr, vehicles: [] };
            }
          })
        );
        setAllDatesData(results);
      } catch (e) {
        console.error('Error loading all dates data for vehicle run table:', e);
      } finally {
        setIsLoadingAllDatesData(false);
      }
    }
    loadAllDates();
  }, [activeCategoryTab, availableDates, mode]);

  const formatDayHeader = (dateStr: string) => {
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const dateObj = new Date(year, month, day);
        const dayOfWeekNames = ['nd', 'pn', 'wt', 'śr', 'czw', 'pt', 'sob'];
        const dayOfWeek = dayOfWeekNames[dateObj.getDay()] || '';
        const formattedDate = `${String(day).padStart(2, '0')}.${String(month + 1).padStart(2, '0')}.${year}`;
        return `${dayOfWeek} , ${formattedDate}`;
      }
    } catch (e) {}
    return dateStr;
  };

  const vehicleRunMatrix = useMemo(() => {
    if (activeCategoryTab !== 'vehicle_run_table') {
      return { sortedDates: [], vehiclesMatrix: [] };
    }

    const sortedDates = [...availableDates].sort((a, b) => a.localeCompare(b));
    const vehicleMap = new Map<string, { sideNumber: string; companyCode?: string; vehicleKey?: string; model: string; operator: string; year?: string }>();

    const registerVehicle = (v: any) => {
      if (!v) return;
      const rawSide = String(v.sideNumber || v.vehicleCode || v.id || '').trim();
      const cleanSide = cleanSideNumber(rawSide);
      if (!cleanSide) return;
      const comp = String(v.companyCode || getCompanyCodeForVehicle(v, v.operator)).trim();
      const op = getOperatorBySideNumber(cleanSide, v.operator, v);
      const vKey = v.vehicleKey || `${comp}_${cleanSide}`;

      if (!vehicleMap.has(vKey)) {
        vehicleMap.set(vKey, {
          sideNumber: cleanSide,
          companyCode: comp,
          vehicleKey: vKey,
          model: v.model || '',
          operator: op || v.operator || '',
          year: v.year ? String(v.year) : ''
        });
      }
    };

    const activeVehicles = activeDayData?.vehicles || [];
    activeVehicles.forEach(registerVehicle);

    Object.values(allDatesData).forEach((dayDoc: any) => {
      const dayVehs = dayDoc?.vehicles || [];
      dayVehs.forEach(registerVehicle);
    });

    let vehiclesList = Array.from(vehicleMap.values());
    if (selectedOperator !== 'all') {
      vehiclesList = vehiclesList.filter(v => getOperatorBySideNumber(v.sideNumber, v.operator, v) === selectedOperator);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase().trim();
      vehiclesList = vehiclesList.filter(v => 
        v.sideNumber.toLowerCase().includes(q) || 
        v.model.toLowerCase().includes(q) ||
        v.operator.toLowerCase().includes(q)
      );
    }

    vehiclesList.sort((a, b) => {
      const numA = parseInt(a.sideNumber, 10);
      const numB = parseInt(b.sideNumber, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        if (numA !== numB) return numA - numB;
      }
      const sideComp = a.sideNumber.localeCompare(b.sideNumber);
      if (sideComp !== 0) return sideComp;
      return (a.operator || '').localeCompare(b.operator || '');
    });

    const vehiclesMatrix = vehiclesList.map(veh => {
      const runsPerDate: Record<string, { hasCourses: boolean; lines: string[] }> = {};

      sortedDates.forEach(dStr => {
        const dayDoc = allDatesData[dStr] || (dStr === loadedDate ? activeDayData : null);
        const dayVehs = dayDoc?.vehicles || [];
        const match = dayVehs.find((v: any) => isSameVehicle(v, veh));

        if (match) {
          const linesList: string[] = [];
          const brigades = match.brigades || [];
          if (Array.isArray(brigades) && brigades.length > 0) {
            brigades.forEach((b: any) => {
              const bId = (b.getBrigadeId || b.brigadeId || '').trim();
              if (bId) {
                const formatted = bId.replace('-', '/');
                if (!linesList.includes(formatted)) {
                  linesList.push(formatted);
                }
              } else if (b.lineName || b.routeId) {
                const str = String(b.lineName || b.routeId);
                if (!linesList.includes(str)) linesList.push(str);
              }
            });
          }
          if (linesList.length === 0 && match.lastLine) {
            linesList.push(String(match.lastLine));
          }

          runsPerDate[dStr] = {
            hasCourses: true,
            lines: linesList
          };
        } else {
          runsPerDate[dStr] = {
            hasCourses: false,
            lines: []
          };
        }
      });

      return {
        vehicle: veh,
        runsPerDate
      };
    });

    return { sortedDates, vehiclesMatrix };
  }, [activeCategoryTab, availableDates, allDatesData, activeDayData, loadedDate, selectedOperator, searchQuery]);

  // Helper to determine a vehicle's break status (7 days or debut)
  const getVehicleStatus = (vehicleOrSideNumber: any) => {
    const currentIndex = availableDates.indexOf(selectedDate);
    const hasOlderDays = currentIndex !== -1 && currentIndex < availableDates.length - 1;

    if (!hasOlderDays) {
      return {
        type: 'debut',
        labelPl: 'Debiut na linii',
        labelEn: 'Debut on line',
        color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
      };
    }

    const currentVeh = typeof vehicleOrSideNumber === 'object' && vehicleOrSideNumber !== null
      ? vehicleOrSideNumber
      : { sideNumber: vehicleOrSideNumber };

    const appearedInPrevious = previousDaysData.some((dayDoc: any) => {
      const dayVehicles = dayDoc?.vehicles || [];
      return dayVehicles.some((pv: any) => isSameVehicle(pv, currentVeh));
    });

    if (!appearedInPrevious) {
      return {
        type: 'break',
        labelPl: 'Powrót po przerwie',
        labelEn: 'Return from break',
        color: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
      };
    }

    return null;
  };

  // Memoized count of vehicles that are debuts/returns after break for the selected operator
  const breakOutingsVehiclesCount = useMemo(() => {
    const currentVehicles = activeDayData?.vehicles || [];
    let operatorVehicles = currentVehicles;
    if (selectedOperator !== 'all') {
      operatorVehicles = currentVehicles.filter((v: any) => getOperatorBySideNumber(v.sideNumber, v.operator, v) === selectedOperator);
    }

    const currentIndex = availableDates.indexOf(selectedDate);
    const hasOlderDays = currentIndex !== -1 && currentIndex < availableDates.length - 1;

    if (!hasOlderDays) {
      return operatorVehicles.length;
    }

    return operatorVehicles.filter((v: any) => {
      const appearedInPrevious = previousDaysData.some((dayDoc: any) => {
        const dayVehicles = dayDoc?.vehicles || [];
        return dayVehicles.some((pv: any) => isSameVehicle(pv, v));
      });
      return !appearedInPrevious;
    }).length;
  }, [activeDayData, previousDaysData, selectedOperator, availableDates, selectedDate, selectedCity]);

  // Filtered and Sorted Vehicles for Table
  const filteredNewVehicles = useMemo(() => {
    let list = activeDayData?.vehicles || [];

    // Filter by operator / city
    if (selectedCity === 'Praha') {
      if (list.length === 0 && vehicles && vehicles.length > 0) {
        list = vehicles.map(v => ({
          sideNumber: v.sideNumber,
          model: v.model,
          operator: v.carrier || 'DPP',
          line: v.lineId,
          vehicleType: (v as any).vehicleType,
          brigades: [{ brigadeId: `${v.lineId}/${v.sideNumber}`, from: '05:00', to: '23:30' }]
        }));
      }
      if (selectedOperator === 'Metro') {
        list = list.filter((v: any) => v.vehicleType === 'metro' || ['A', 'B', 'C'].includes(String(v.line || v.lineId)));
      } else if (selectedOperator === 'Tramvaje') {
        list = list.filter((v: any) => v.vehicleType === 'tram' || (!['A', 'B', 'C', '58', '59'].includes(String(v.line || v.lineId)) && parseInt(String(v.line || v.lineId), 10) < 100));
      } else if (selectedOperator === 'Trolejbusy') {
        list = list.filter((v: any) => v.vehicleType === 'trolleybus' || ['58', '59'].includes(String(v.line || v.lineId)));
      } else if (selectedOperator === 'Autobusy') {
        list = list.filter((v: any) => v.vehicleType === 'bus' || parseInt(String(v.line || v.lineId), 10) >= 100);
      }
    } else if (selectedOperator !== 'all') {
      list = list.filter((v: any) => getOperatorBySideNumber(v.sideNumber, v.operator, v) === selectedOperator);
    }

    // Enrich vehicle brigades with GTFS scheduled working hours if available
    if (allScheduledBrigades && allScheduledBrigades.length > 0) {
      list = list.map((v: any) => {
        if (!v.brigades || !Array.isArray(v.brigades)) return v;
        const enrichedBrigades = v.brigades.map((b: any) => {
          const brigadeId = (b.getBrigadeId || b.brigadeId || '').trim();
          const parsed = parseBrigadeId(brigadeId);
          const match = allScheduledBrigades.find((sb: any) => {
            const sbRoute = String(sb.routeId || '').trim();
            const sbBrigade = String(sb.brigade || '').trim();
            return sbRoute === parsed.routeId &&
                   (parseInt(sbBrigade, 10) === parseInt(parsed.brigade, 10));
          });
          return {
            ...b,
            from: (match && match.from) ? match.from : b.from,
            to: (match && match.to) ? match.to : b.to
          };
        });
        return {
          ...v,
          brigades: enrichedBrigades
        };
      });
    }

    // If active category is break_outings, filter by lack of appearance in previous 7 days
    if (activeCategoryTab === 'break_outings') {
      const currentIndex = availableDates.indexOf(selectedDate);
      const hasOlderDays = currentIndex !== -1 && currentIndex < availableDates.length - 1;

      if (hasOlderDays) {
        list = list.filter((v: any) => {
          const appearedInPrevious = previousDaysData.some((dayDoc: any) => {
            const dayVehicles = dayDoc?.vehicles || [];
            return dayVehicles.some((pv: any) => isSameVehicle(pv, v));
          });
          return !appearedInPrevious;
        });
      }
    }

    // Filter by search query
    if (searchQuery) {
      const queryStr = searchQuery.toLowerCase().trim();
      list = list.filter((v: any) => {
        const matchesSide = String(v.sideNumber || '').toLowerCase().includes(queryStr);
        const matchesModel = String(v.model || '').toLowerCase().includes(queryStr);
        return matchesSide || matchesModel;
      });
    }

    // Dynamic custom sorting
    return [...list].sort((a: any, b: any) => {
      let comparison = 0;

      if (sortField === 'sideNumber') {
        const numA = parseInt(a.sideNumber, 10);
        const numB = parseInt(b.sideNumber, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          comparison = numA - numB;
        } else {
          comparison = String(a.sideNumber || '').localeCompare(String(b.sideNumber || ''));
        }
      } else if (sortField === 'model') {
        comparison = String(a.model || '').localeCompare(String(b.model || ''));
      } else if (sortField === 'year') {
        const yrA = parseInt(a.year || '0', 10);
        const yrB = parseInt(b.year || '0', 10);
        comparison = yrA - yrB;
      } else if (sortField === 'brigade') {
        const valA = a.brigades?.[0]?.getBrigadeId || a.brigades?.[0]?.brigadeId || '';
        const valB = b.brigades?.[0]?.getBrigadeId || b.brigades?.[0]?.brigadeId || '';
        const getBrigNum = (str: string) => {
          if (!str) return 0;
          const parts = str.split('-');
          const numPart = parts[parts.length - 1];
          const parsed = parseInt(numPart, 10);
          return isNaN(parsed) ? 0 : parsed;
        };
        const brigNumA = getBrigNum(valA);
        const brigNumB = getBrigNum(valB);
        if (brigNumA !== 0 || brigNumB !== 0) {
          comparison = brigNumA - brigNumB;
        } else {
          comparison = valA.localeCompare(valB);
        }
      } else if (sortField === 'fromTime') {
        const valA = a.brigades?.[0]?.from || '';
        const valB = b.brigades?.[0]?.from || '';
        comparison = valA.localeCompare(valB);
      } else if (sortField === 'toTime') {
        const valA = a.brigades?.[0]?.to || '';
        const valB = b.brigades?.[0]?.to || '';
        comparison = valA.localeCompare(valB);
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [activeDayData, allScheduledBrigades, selectedOperator, searchQuery, activeCategoryTab, previousDaysData, availableDates, selectedDate, sortField, sortDirection]);

  // Compute Brigade Schedules list when the specific tab is selected
  const brigadeSchedulesList = useMemo(() => {
    if (activeCategoryTab !== 'brigade_schedules') return [];

    const currentVehicles = activeDayData?.vehicles || [];
    const list: any[] = [];
    const processedBrigadeIds = new Set<string>();

    // 1. First, map tracked vehicles to their brigades
    const trackedMap = new Map<string, any[]>();
    currentVehicles.forEach((v: any) => {
      if (activeCategoryTab !== 'brigade_schedules' && selectedOperator !== 'all') {
        if (getOperatorBySideNumber(v.sideNumber, v.operator, v) !== selectedOperator) {
          return;
        }
      }
      const brigades = v.brigades || [];
      brigades.forEach((b: any) => {
        const brigadeId = (b.getBrigadeId || b.brigadeId || '').trim();
        if (brigadeId) {
          if (!trackedMap.has(brigadeId)) {
            trackedMap.set(brigadeId, []);
          }
          trackedMap.get(brigadeId)!.push({
            sideNumber: v.sideNumber,
            model: v.model,
            year: v.year,
            operator: v.operator,
            from: b.from,
            to: b.to,
            rawBrigade: b
          });
        }
      });
    });

    // 2. Add all scheduled brigades
    allScheduledBrigades.forEach((sb: any) => {
      const bNum = sb.brigade || '';
      const rId = sb.routeId || '';
      const brigadeId = `${rId}-${bNum}`;

      processedBrigadeIds.add(brigadeId);

      // Check if this brigade has any tracked vehicles
      const trackedList = trackedMap.get(brigadeId) || [];
      if (trackedList.length > 0) {
        trackedList.forEach((t: any) => {
          list.push({
            id: `${t.sideNumber}-${brigadeId}`,
            brigadeId,
            routeId: rId,
            brigadeNum: bNum,
            sideNumber: t.sideNumber,
            model: t.model,
            year: t.year,
            operator: t.operator,
            from: sb.from || t.from,
            to: sb.to || t.to,
            rawBrigade: t.rawBrigade,
            isTracked: true
          });
        });
      } else {
        // Not tracked yet (no vehicle sideNumber)
        list.push({
          id: `scheduled-${brigadeId}`,
          brigadeId,
          routeId: rId,
          brigadeNum: bNum,
          sideNumber: '',
          model: '',
          year: '',
          operator: '',
          from: sb.from,
          to: sb.to,
          isTracked: false
        });
      }
    });

    // 3. Add any remaining tracked brigades that weren't in the scheduled list
    trackedMap.forEach((trackedList, brigadeId) => {
      if (!processedBrigadeIds.has(brigadeId)) {
        const parsed = parseBrigadeId(brigadeId);
        const sb = allScheduledBrigades.find((s: any) => String(s.routeId) === String(parsed.routeId) && String(s.brigade) === String(parsed.brigade));
        trackedList.forEach((t: any) => {
          list.push({
            id: `${t.sideNumber}-${brigadeId}`,
            brigadeId,
            routeId: parsed.routeId || '',
            brigadeNum: parsed.brigade || '',
            sideNumber: t.sideNumber,
            model: t.model,
            year: t.year,
            operator: t.operator,
            from: (sb && sb.from) ? sb.from : t.from,
            to: (sb && sb.to) ? sb.to : t.to,
            rawBrigade: t.rawBrigade,
            isTracked: true
          });
        });
      }
    });

    // Filter by search query
    let filtered = list;
    if (searchQuery) {
      const q = searchQuery.toLowerCase().trim();
      filtered = list.filter((item: any) => {
        return (
          item.brigadeId.toLowerCase().includes(q) ||
          item.routeId.toLowerCase().includes(q) ||
          item.sideNumber.toLowerCase().includes(q) ||
          item.model.toLowerCase().includes(q)
        );
      });
    }

    // Sort by line, then by brigade number
    return [...filtered].sort((a, b) => {
      const routeA = a.routeId;
      const routeB = b.routeId;
      const numA = parseInt(routeA, 10);
      const numB = parseInt(routeB, 10);
      let routeCompare = 0;
      if (!isNaN(numA) && !isNaN(numB)) {
        routeCompare = numA - numB;
      } else {
        routeCompare = routeA.localeCompare(routeB);
      }
      if (routeCompare !== 0) return routeCompare;

      const brigNumA = parseInt(a.brigadeNum, 10);
      const brigNumB = parseInt(b.brigadeNum, 10);
      if (!isNaN(brigNumA) && !isNaN(brigNumB)) {
        return brigNumA - brigNumB;
      }
      return a.brigadeNum.localeCompare(b.brigadeNum);
    });
  }, [activeDayData, selectedOperator, searchQuery, activeCategoryTab, allScheduledBrigades]);

  // Get unique routeIds from brigadeSchedulesList, sorted
  const uniqueBrigadeRoutes = useMemo(() => {
    const routesSet = new Set<string>();
    brigadeSchedulesList.forEach((item: any) => {
      if (item.routeId) {
        routesSet.add(item.routeId);
      }
    });
    return Array.from(routesSet).sort((a, b) => {
      const numA = parseInt(a, 10);
      const numB = parseInt(b, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numA - numB;
      }
      return a.localeCompare(b);
    });
  }, [brigadeSchedulesList]);

  // Count map of unique brigades for each route
  const routeBrigadesCountMap = useMemo(() => {
    const counts: Record<string, number> = {};
    const routeToBrigades = new Map<string, Set<string>>();
    
    // Add scheduled
    allScheduledBrigades.forEach((sb: any) => {
      const rId = sb.routeId || '';
      const bNum = sb.brigade || '';
      if (rId && bNum) {
        if (!routeToBrigades.has(rId)) {
          routeToBrigades.set(rId, new Set());
        }
        routeToBrigades.get(rId)!.add(bNum);
      }
    });

    // Add tracked
    const currentVehicles = activeDayData?.vehicles || [];
    currentVehicles.forEach((v: any) => {
      const brigades = v.brigades || [];
      brigades.forEach((b: any) => {
        const bId = (b.getBrigadeId || b.brigadeId || '').trim();
        if (bId) {
          const parts = bId.split('-');
          const rId = parts[0] || '';
          const bNum = parts[1] || '';
          if (rId && bNum) {
            if (!routeToBrigades.has(rId)) {
              routeToBrigades.set(rId, new Set());
            }
            routeToBrigades.get(rId)!.add(bNum);
          }
        }
      });
    });

    routeToBrigades.forEach((set, rId) => {
      counts[rId] = set.size;
    });

    return counts;
  }, [allScheduledBrigades, activeDayData]);

  // Filtered brigades for the selected route (pure schedule, no live vehicle data)
  const routeBrigades = useMemo(() => {
    if (!selectedBrigadeRoute) return [];
    
    const map = new Map<string, any>();
    
    // Add all scheduled brigades first
    allScheduledBrigades.forEach((sb: any) => {
      if (sb.routeId === selectedBrigadeRoute) {
        const bNum = sb.brigade || '';
        const key = `${selectedBrigadeRoute}-${bNum}`;
        if (!map.has(key)) {
          map.set(key, {
            id: key,
            routeId: selectedBrigadeRoute,
            brigadeNum: bNum,
            from: sb.from || '',
            to: sb.to || '',
            vehicle_type: sb.vehicle_type || ''
          });
        }
      }
    });

    // Fallback/Supplement with tracked brigades if they aren't in scheduled database
    const currentVehicles = activeDayData?.vehicles || [];
    currentVehicles.forEach((v: any) => {
      const brigades = v.brigades || [];
      brigades.forEach((b: any) => {
        const bId = (b.getBrigadeId || b.brigadeId || '').trim();
        if (bId) {
          const parts = bId.split('-');
          const rId = parts[0] || '';
          const bNum = parts[1] || '';
          if (rId === selectedBrigadeRoute && bNum) {
            const key = `${selectedBrigadeRoute}-${bNum}`;
            if (!map.has(key)) {
              map.set(key, {
                id: key,
                routeId: selectedBrigadeRoute,
                brigadeNum: bNum,
                from: b.from || '',
                to: b.to || '',
                vehicle_type: ''
              });
            }
          }
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      return a.brigadeNum.localeCompare(b.brigadeNum, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [allScheduledBrigades, activeDayData, selectedBrigadeRoute]);

  // Reset selected route only if it is no longer valid/available in the list
  useEffect(() => {
    if (selectedBrigadeRoute && !uniqueBrigadeRoutes.includes(selectedBrigadeRoute)) {
      setSelectedBrigadeRoute(null);
    }
  }, [uniqueBrigadeRoutes, selectedBrigadeRoute]);

  const isLight = theme === 'light';
  const isMidnight = theme === 'midnight';
  const isGray = theme === 'gray';

  // Wrapper bg
  const wrapperBg = isLight 
    ? 'bg-slate-50 text-slate-900 border-slate-200' 
    : isMidnight 
      ? 'bg-black text-slate-100 border-zinc-900' 
      : isGray 
        ? 'bg-[#505962] text-white border-slate-650' 
        : 'bg-[#111318] text-slate-100 border-slate-800/60';

  // Card backgrounds
  const cardBg = isLight 
    ? 'bg-white border-slate-200 shadow-sm' 
    : isMidnight 
      ? 'bg-zinc-900 border-zinc-850 shadow-2xl' 
      : isGray 
        ? 'bg-[#485058] border-slate-600' 
        : 'bg-slate-950/40 border border-slate-800';

  const secondaryCardBg = isLight 
    ? 'bg-slate-100 border-slate-200' 
    : isMidnight 
      ? 'bg-zinc-950 border-zinc-900 shadow-xl' 
      : isGray 
        ? 'bg-[#434b53] border-slate-600' 
        : 'bg-slate-950/30 border border-slate-800';

  const textHeading = isLight ? 'text-slate-900' : 'text-white';
  const textSub = isLight ? 'text-slate-500' : 'text-slate-400';
  const textBody = isLight ? 'text-slate-800' : 'text-slate-200';
  const inputBg = isLight ? 'bg-slate-50 text-slate-900 border-slate-200 focus:border-indigo-500' : 'bg-slate-950 border-slate-800 focus:border-indigo-500 text-slate-200';
  const borderLight = isLight ? 'border-slate-200' : 'border-slate-800';

  const [statusFilter, setStatusFilter] = useState<'all' | 'delayed' | 'ontime'>('all');

  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    const handleScroll = () => {
      if (containerRef.current) {
        setScrollTop(containerRef.current.scrollTop);
      }
    };
    const ref = containerRef.current;
    if (ref) {
      ref.addEventListener('scroll', handleScroll);
    }
    return () => {
      if (ref) {
        ref.removeEventListener('scroll', handleScroll);
      }
    };
  }, []);

  // Compute fleet stats
  const stats = useMemo(() => {
    const trams = vehicles.filter(v => v.type === 'tram').length;
    const buses = vehicles.filter(v => v.type === 'bus').length;
    
    const delays = vehicles.map(v => v.delayMinutes);
    const avgDelay = delays.length > 0 
      ? (delays.reduce((sum, d) => sum + d, 0) / delays.length).toFixed(1)
      : '0';

    const severelyDelayed = vehicles.filter(v => v.delayMinutes > 3).length;

    return { trams, buses, avgDelay, severelyDelayed };
  }, [vehicles]);

  // Handle rolling live logs simulator
  useEffect(() => {
    const initialLogs: ActivityLog[] = [];
    const stopKeys = Object.keys(stops);
    const now = new Date();

    for (let i = 0; i < 6; i++) {
      const v = vehicles[Math.floor(Math.random() * vehicles.length)];
      if (!v) continue;

      const randomStop = stops[stopKeys[Math.floor(Math.random() * stopKeys.length)]];
      const timePast = new Date(now.getTime() - i * 3 * 60000);
      const timeStr = timePast.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      
      const line = LINES[v.lineId];
      const lineName = line?.name || v.lineId;

      initialLogs.push({
        id: `log_${i}_${Date.now()}`,
        time: timeStr,
        text: `Pojazd #${v.sideNumber} (Linia ${lineName}) ${Math.random() > 0.5 ? 'odjechał z przystanku' : 'dojeżdża do przystanku'} ${randomStop.name}. Opóźnienie: ${v.delayMinutes > 0 ? `+${v.delayMinutes} min` : 'o czasie'}.`,
        type: v.type,
        lineName
      });
    }

    setLogs(initialLogs);
  }, []);

  // Periodically add new rolling reports dynamically
  useEffect(() => {
    const interval = setInterval(() => {
      if (vehicles.length === 0) return;

      const randomVehicle = vehicles[Math.floor(Math.random() * vehicles.length)];
      const stopKeys = Object.keys(stops);
      const randomStop = stops[stopKeys[Math.floor(Math.random() * stopKeys.length)]];
      const line = LINES[randomVehicle.lineId];
      const lineName = line?.name || randomVehicle.lineId;
      const timeStr = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      const newLog: ActivityLog = {
        id: `log_${Date.now()}`,
        time: timeStr,
        text: `Pojazd #${randomVehicle.sideNumber} (Linia ${lineName}) zameldował się na przystanku ${randomStop.name}. Prędkość: ${randomVehicle.speed} km/h, status: ${randomVehicle.delayMinutes > 0 ? `opóźniony o ${randomVehicle.delayMinutes} min` : 'zgodny z rozkładem'}.`,
        type: randomVehicle.type,
        lineName
      };

      setLogs(prev => [newLog, ...prev.slice(0, 15)]);
    }, 9000);

    return () => clearInterval(interval);
  }, [vehicles]);

  // Filter live active fleet vehicles
  const filteredVehicles = useMemo(() => {
    return vehicles.filter(v => {
      const line = LINES[v.lineId];
      const matchesSearch = v.model.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) || 
                            v.sideNumber.includes(debouncedSearchQuery) ||
                            (line && line.name.includes(debouncedSearchQuery));

      if (!matchesSearch) return false;

      if (statusFilter === 'ontime') return v.delayMinutes <= 1;
      if (statusFilter === 'delayed') return v.delayMinutes > 1;

      return true;
    });
  }, [vehicles, debouncedSearchQuery, statusFilter]);



  if (mode === 'new') {
    const todayStr = formatDateStr(getLocalTime());
    const isToday = selectedDate === todayStr;

    if (selectedBrigade) {
      const activeCourseIdx = getActiveCourseIndex(brigadeScheduleData);

      return (
        <div 
          id="brigade_schedule_view" 
          className={`transition-colors duration-200 ${
            isFullScreen 
              ? 'fixed inset-0 z-[2500] p-6 space-y-6 overflow-y-auto ' + (isLight ? 'bg-slate-50' : isMidnight ? 'bg-black' : isGray ? 'bg-[#505962]' : 'bg-[#111318]')
              : 'w-full h-full flex flex-col p-6 space-y-6 overflow-y-auto ' + wrapperBg
          }`}
        >
          {/* Top bar */}
          <div className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-200 shadow-sm ${cardBg}`}>
            <button
              onClick={() => setSelectedBrigade(null)}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl font-bold font-sans text-xs sm:text-sm uppercase transition-all hover:scale-105 active:scale-95 cursor-pointer border ${
                isLight 
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200' 
                  : 'bg-zinc-900 hover:bg-zinc-800 text-slate-100 border-zinc-800'
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black">
                <ArrowLeft className="h-4 w-4 stroke-[2.5]" />
              </div>
              <span>{language === 'pl' ? 'WSTECZ' : 'BACK'}</span>
            </button>

            <h2 className={`text-2xl sm:text-3xl font-extrabold tracking-tight font-display text-center ${textHeading}`}>
              {selectedBrigade.routeId}-{selectedBrigade.brigade}
            </h2>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
                  {language === 'pl' ? 'Dzień:' : 'Date:'}
                </span>
                <span className={`text-xs font-mono font-bold ${textHeading}`}>
                  {selectedBrigade.date}
                </span>
              </div>
              <button
                onClick={() => setIsFullScreen(!isFullScreen)}
                className={`p-1.5 rounded-xl border transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center ${
                  isLight 
                    ? 'bg-white border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-slate-50' 
                    : 'bg-slate-950 border-slate-850 text-slate-400 hover:text-indigo-400 hover:bg-slate-900'
                }`}
                title={isFullScreen ? (language === 'pl' ? 'Wyjdź z pełnego ekranu' : 'Exit Full Screen') : (language === 'pl' ? 'Pełny ekran' : 'Full Screen')}
              >
                {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Content Area */}
          <div className={`flex-1 rounded-2xl border p-4 transition-all duration-200 overflow-hidden flex flex-col ${secondaryCardBg}`}>
            {isLoadingBrigade ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
                <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin" />
                <p className={`text-xs ${textSub}`}>{language === 'pl' ? 'Wczytywanie rozkładu brygady...' : 'Loading brigade schedule...'}</p>
              </div>
            ) : brigadeError ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
                <AlertCircle className="h-8 w-8 text-rose-500 opacity-60" />
                <p className={`text-sm font-semibold ${textHeading}`}>{brigadeError}</p>
                <button
                  onClick={() => handleSelectBrigade(`${selectedBrigade.routeId}-${selectedBrigade.brigade}`)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-950/20 transition-all cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{language === 'pl' ? 'Spróbuj ponownie' : 'Retry'}</span>
                </button>
              </div>
            ) : brigadeScheduleData.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
                <AlertCircle className="h-8 w-8 text-amber-500 opacity-60" />
                <p className={`text-sm font-semibold ${textHeading}`}>
                  {language === 'pl' ? 'Brak kursów dla tej brygady' : 'No trips for this brigade'}
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-x-auto pb-4 pt-2 flex gap-6 items-start scrollbar-thin snap-x">
                {brigadeScheduleData.map((course: any, idx: number) => {
                  const isActive = idx === activeCourseIdx;
                  const isPassed = idx < activeCourseIdx;

                  let borderStyle = borderLight;
                  let bgStyle = cardBg;
                  if (isActive) {
                    borderStyle = 'border-2 border-emerald-500 shadow-md shadow-emerald-500/10';
                    bgStyle = isLight 
                      ? 'bg-emerald-50/20 border-emerald-300' 
                      : 'bg-emerald-950/10 border-emerald-500/40';
                  } else if (isPassed) {
                    bgStyle = isLight ? 'bg-slate-50 opacity-70' : 'bg-slate-900/30 opacity-60';
                  }

                  return (
                    <div 
                      key={idx} 
                      className={`w-[280px] sm:w-[320px] shrink-0 rounded-2xl border p-4 flex flex-col gap-3 snap-start transition-all duration-200 ${bgStyle} ${borderStyle}`}
                    >
                      {/* Course Header */}
                      <div className="border-b border-dashed border-slate-500/20 pb-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-mono font-extrabold tracking-wider text-indigo-500 uppercase">
                            {language === 'pl' ? `Kurs nr ${idx}` : `Trip #${idx}`}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 animate-pulse">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                              {language === 'pl' ? 'obecny kurs' : 'current'}
                            </span>
                          )}
                        </div>
                        <h3 className={`text-sm font-black font-sans leading-tight line-clamp-2 ${textHeading}`}>
                          {course.headsign || course.endStop || '—'}
                        </h3>
                        <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400 font-bold font-mono">
                          <span>{course.startTime || '—'}</span>
                          <span>&rarr;</span>
                          <span>{course.endTime || '—'}</span>
                        </div>
                      </div>

                      {/* Stops List */}
                      <div className="flex-1 max-h-[380px] overflow-y-auto pr-1 flex flex-col gap-1 custom-scrollbar">
                        {course.stops?.map((stop: any, sIdx: number) => {
                          return (
                            <div 
                              key={sIdx} 
                              className="flex justify-between items-center py-1.5 border-b border-dashed border-slate-500/10 text-xs font-semibold"
                            >
                              <span className={`truncate pr-4 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                                {stop.name}
                              </span>
                              <span className={`font-mono text-xs font-black shrink-0 ${
                                isActive ? 'text-emerald-500' : isLight ? 'text-slate-900' : 'text-slate-100'
                              }`}>
                                {stop.departureTime || stop.arrivalTime || stop.time || '—'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div 
        id="cowyjechalo_panel" 
        className={`transition-colors duration-200 min-w-0 ${
          isFullScreen 
            ? 'fixed inset-0 z-[2500] flex flex-col overflow-hidden ' + (isLight ? 'bg-slate-50' : isMidnight ? 'bg-black' : isGray ? 'bg-[#505962]' : 'bg-[#111318]')
            : 'w-full h-full flex flex-col p-3 sm:p-6 space-y-5 overflow-y-auto min-w-0 ' + wrapperBg
        }`}
      >
        {/* Sticky Top Bar for Full-Screen Mode */}
        {isFullScreen && (
          <div className={`w-full border-b p-4 px-6 flex items-center justify-between shadow-md backdrop-blur-md shrink-0 ${
            isLight 
              ? 'bg-slate-50/90 border-slate-200' 
              : isMidnight 
                ? 'bg-black/90 border-zinc-900' 
                : isGray 
                  ? 'bg-[#505962]/90 border-slate-650' 
                  : 'bg-[#111318]/90 border-slate-800'
          }`}>
            <div className="flex items-center gap-4">
              <button
                onClick={() => {
                  if (onToggleSidebar) onToggleSidebar();
                }}
                className={`p-2 rounded-xl transition-all cursor-pointer ${
                  isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
                title="Menu"
              >
                <Menu className="h-6 w-6" />
              </button>
              <h2 className={`text-xl font-bold font-display ${textHeading}`}>
                {language === 'pl' ? 'Co wyjechało' : language === 'cs' ? 'Vypravenost' : 'What Departed'}
              </h2>
            </div>
            
            <div className="flex items-center gap-4">
              {clockTime && (
                <div className={`px-3 py-1 rounded-xl font-mono text-sm font-extrabold border shadow-sm flex items-center gap-2 ${
                  isLight 
                    ? 'bg-white border-slate-200 text-slate-800' 
                    : 'bg-slate-950/80 border-slate-850 text-slate-100'
                }`}>
                  <Clock className="h-4 w-4 text-indigo-400 shrink-0" />
                  <span>{clockTime}</span>
                </div>
              )}
              
              <button
                onClick={() => setIsFullScreen(false)}
                className={`p-1.5 rounded-xl border transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center ${
                  isLight 
                    ? 'bg-white border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-slate-50' 
                    : 'bg-slate-950/80 border-slate-850 text-slate-400 hover:text-indigo-400 hover:bg-slate-900'
                }`}
                title={language === 'pl' ? 'Wyjdź z pełnego ekranu' : 'Exit Full Screen'}
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Content wrapper */}
        <div className={isFullScreen ? "flex-1 overflow-y-auto p-6 space-y-6" : "contents"}>

        {/* Header Block */}
        {!isFullScreen && (
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3">
              {onToggleSidebar && (
                <button
                  onClick={onToggleSidebar}
                  className={`-ml-3 p-2 rounded-xl transition-all cursor-pointer ${
                    isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                  title="Menu"
                >
                  <Menu className="h-6 w-6" />
                </button>
              )}
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className={`text-2xl font-bold font-display flex items-center gap-2 ${textHeading}`}>
                    <span>{language === 'pl' ? 'Co wyjechało?' : language === 'cs' ? 'Vypravenost' : 'What Departed?'}</span>
                  </h2>
                  {clockTime && (
                    <button
                      onClick={() => setShowHealthPopup(true)}
                      className={`px-2.5 py-1 rounded-xl font-mono text-xs font-extrabold border shadow-sm flex items-center gap-2 cursor-pointer transition-all hover:scale-105 active:scale-95 ${
                        isLight 
                          ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50' 
                          : 'bg-slate-950/80 border-slate-850 text-slate-100 hover:bg-slate-900'
                      }`}
                      title={language === 'pl' ? 'Kliknij, aby sprawdzić status systemu' : 'Click to check system status'}
                    >
                      <span className="relative flex h-2 w-2">
                        {isSystemHealthy ? (
                          <>
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </>
                        ) : (
                          <>
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                          </>
                        )}
                      </span>
                      <Clock className="h-3.5 w-3.5 text-indigo-400" />
                      <span>{clockTime}</span>
                    </button>
                  )}

                  {/* Full screen toggle button */}
                  <button
                    onClick={() => setIsFullScreen(!isFullScreen)}
                    className={`p-1.5 rounded-xl border transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center ${
                      isLight 
                        ? 'bg-white border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-slate-50' 
                        : 'bg-slate-950/80 border-slate-850 text-slate-400 hover:text-indigo-400 hover:bg-slate-900'
                    }`}
                    title={isFullScreen ? (language === 'pl' ? 'Wyjdź z pełnego ekranu' : 'Exit Full Screen') : (language === 'pl' ? 'Pełny ekran' : 'Full Screen')}
                  >
                    {isFullScreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className={`text-xs mt-1 ${textSub}`}>
                  {language === 'pl' 
                    ? 'Ewidencja pracy przewozowej i wyjazdów taboru z zajezdni.' 
                    : 'Registry of transit operations and depot vehicle rollout logs.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Filters Panel: Date selection & "Otwórz" button */}
        {activeCategoryTab !== 'brigade_schedules' && (
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 transition-all duration-200 ${cardBg}`}>
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {language === 'pl' ? 'Wybierz dzień:' : 'Select day:'}
                </span>
              </div>
              
              <div className="relative">
                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className={`appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer ${
                    isLight ? 'bg-slate-100 text-slate-800 border border-slate-200' : 'bg-slate-900 text-slate-200 border border-slate-800'
                  }`}
                >
                  {availableDates.map(d => (
                    <option key={d} value={d}>
                      {d} {d === todayStr ? (language === 'pl' ? ' (Na żywo)' : ' (Live)') : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-2.5 h-3 w-3 opacity-60 pointer-events-none" />
              </div>

              {selectedDate !== loadedDate && (
                <button
                  onClick={() => loadDayAndPreviousData(selectedDate)}
                  disabled={isLoadingDayData}
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-3.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:bg-indigo-850 text-white font-black text-base sm:text-lg rounded-2xl shadow-xl shadow-indigo-950/25 transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95"
                >
                  <Play className="h-4 w-4 fill-current animate-pulse shrink-0" />
                  <span>{language === 'pl' ? 'Otwórz!' : 'Open!'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
              {!isToday && (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                  {language === 'pl' ? 'Archiwalny dzień' : 'Archival day'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Category Selection Tabs - hidden when viewing a specific line's brigades */}
        {selectedBrigadeRoute === null && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-1 p-1 rounded-2xl border max-w-4xl w-full self-center sm:self-start ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900/40 border-slate-800/60'
          }`}>
            <button
              onClick={() => setActiveCategoryTab('all_outings')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black tracking-wide uppercase transition-all flex items-center justify-center gap-2 cursor-pointer w-full text-center ${
                activeCategoryTab === 'all_outings'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/20'
                  : isLight 
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Activity className="h-4 w-4 shrink-0" />
              <span>{language === 'pl' ? 'Wszystkie wyjazdy' : 'All Outings'}</span>
            </button>
            <button
              onClick={() => setActiveCategoryTab('brigade_schedules')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black tracking-wide uppercase transition-all flex items-center justify-center gap-2 cursor-pointer w-full text-center ${
                activeCategoryTab === 'brigade_schedules'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/20'
                  : isLight 
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Database className="h-4 w-4 shrink-0" />
              <span>{language === 'pl' ? 'Rozkłady brygadowe' : 'Brigade Schedules'}</span>
            </button>
            <button
              onClick={() => setActiveCategoryTab('break_outings')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black tracking-wide uppercase transition-all flex items-center justify-center gap-2 cursor-pointer relative w-full text-center ${
                activeCategoryTab === 'break_outings'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/20'
                  : isLight 
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span className="truncate">{language === 'pl' ? 'Wyjazdy po czasie (min. 7 dni)' : 'Outings after break (min. 7 days)'}</span>
              {breakOutingsVehiclesCount > 0 && (
                <span className={`absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-extrabold h-4 px-1.5 rounded-full flex items-center justify-center border animate-pulse ${
                  isLight ? 'border-white' : 'border-slate-900'
                }`}>
                  {breakOutingsVehiclesCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveCategoryTab('vehicle_run_table')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black tracking-wide uppercase transition-all flex items-center justify-center gap-2 cursor-pointer w-full text-center ${
                activeCategoryTab === 'vehicle_run_table'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/20'
                  : isLight 
                    ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
              }`}
            >
              <Calendar className="h-4 w-4 shrink-0" />
              <span>{language === 'pl' ? 'Tabela jazdy pojazdów' : 'Vehicle Run Matrix'}</span>
            </button>
          </div>
        )}

        {/* Depot Tabs & Active Operator Header */}
        {activeCategoryTab !== 'brigade_schedules' && (
          <>
            <div className={`grid gap-2 ${selectedCity === 'Praha' ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2'}`}>
              {(selectedCity === 'Praha'
                ? [
                    { id: 'all', namePl: 'PID (Wszyscy)', nameEn: 'PID (All)', subPl: 'Wszystkie pojazdy', subEn: 'All Vehicles', activeBg: 'bg-rose-600 border-rose-500 text-white shadow-rose-950/20' },
                    { id: 'Metro', namePl: 'Metro Praha', nameEn: 'Metro', subPl: 'Linie A, B, C', subEn: 'Lines A, B, C', activeBg: 'bg-emerald-600 border-emerald-500 text-white shadow-emerald-950/20' },
                    { id: 'Tramvaje', namePl: 'Tramwaje', nameEn: 'Tramways', subPl: 'Tramvaje DPP (1-99)', subEn: 'DPP Trams', activeBg: 'bg-amber-600 border-amber-500 text-white shadow-amber-950/20' },
                    { id: 'Trolejbusy', namePl: 'Trolejbusy', nameEn: 'Trolleybuses', subPl: 'Linie 58, 59', subEn: 'Lines 58, 59', activeBg: 'bg-sky-600 border-sky-500 text-white shadow-sky-950/20' },
                    { id: 'Autobusy', namePl: 'Autobusy', nameEn: 'Buses', subPl: 'Autobusy PID / DPP', subEn: 'City & Suburban Buses', activeBg: 'bg-blue-600 border-blue-500 text-white shadow-blue-950/20' }
                  ]
                : [
                    { id: 'all', namePl: 'Wszyscy', nameEn: 'All', subPl: 'Wszystkie wyjazdy', subEn: 'All outings', activeBg: 'bg-indigo-600 border-indigo-500 text-white shadow-indigo-950/20' },
                    { id: cityOperatorName, namePl: cityOperatorName, nameEn: cityOperatorName, subPl: 'Przewoźnik miejski', subEn: 'City operator', activeBg: 'bg-rose-600 border-rose-500 text-white shadow-rose-950/20' }
                  ]
              ).map(op => {
                const isActive = selectedOperator === op.id;
                return (
                  <button
                    key={op.id}
                    onClick={() => setSelectedOperator(op.id as any)}
                    className={`py-3 px-3 rounded-xl font-bold font-display text-xs sm:text-sm border shadow-sm transition-all cursor-pointer hover:scale-[1.01] active:scale-[0.99] flex flex-col items-center justify-center gap-0.5 ${
                      isActive 
                        ? op.activeBg 
                        : isLight 
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50' 
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-850'
                    }`}
                  >
                    <span>{language === 'pl' ? op.namePl : op.nameEn}</span>
                    <span className="text-[9px] sm:text-[10px] opacity-75 font-normal line-clamp-1">
                      {language === 'pl' ? op.subPl : op.subEn}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full text-white font-extrabold uppercase py-3 text-center rounded-xl tracking-wider text-xs sm:text-sm shadow-md transition-all duration-300 bg-indigo-600 shadow-indigo-950/10">
              {selectedOperator === 'all'
                ? (language === 'pl' ? 'Wszyscy przewoźnicy' : 'All Carriers')
                : selectedOperator}
            </div>
          </>
        )}

        {/* Table Controls (Search filter) */}
        {activeCategoryTab !== 'brigade_schedules' && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={language === 'pl' ? 'Wyszukaj pojazd (nr boczny, model)...' : 'Search vehicle (side number, model)...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full pl-10 pr-4 py-2 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
              />
            </div>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className={`px-3 py-2 text-xs rounded-xl border font-bold cursor-pointer transition-all ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
              >
                {language === 'pl' ? 'Wyczyść' : 'Clear'}
              </button>
            )}
          </div>
        )}

        {/* Table Content */}
        <div className={`w-full min-w-0 rounded-2xl border p-3 sm:p-5 transition-all duration-200 flex flex-col ${secondaryCardBg}`}>
          {isLoadingDayData ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
              <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin" />
              <p className={`text-xs ${textSub}`}>{language === 'pl' ? 'Wczytywanie ewidencji wyjazdów...' : 'Loading rollout logs...'}</p>
            </div>
          ) : (activeCategoryTab === 'brigade_schedules' ? brigadeSchedulesList.length === 0 : filteredNewVehicles.length === 0) ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
              <AlertCircle className="h-8 w-8 text-amber-500 opacity-60" />
              <p className={`text-sm font-semibold ${textHeading}`}>
                {language === 'pl' ? 'Brak danych dla wybranego filtru' : 'No logs found for selected criteria'}
              </p>
              <p className={`text-xs ${textSub}`}>
                {language === 'pl' 
                  ? 'W wybranym dniu żaden kurs tego przewoźnika nie został zarejestrowany.' 
                  : 'No operations recorded for this operator on the chosen date.'}
              </p>
            </div>
          ) : activeCategoryTab === 'brigade_schedules' ? (
            selectedBrigadeRoute === null ? (
              /* State A: Select line screen ("pierw ma być samo") */
              <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                <div className="flex flex-col gap-1 shrink-0">
                  <h3 className={`text-sm sm:text-base font-black uppercase tracking-wider flex items-center gap-2 ${textHeading}`}>
                    <Database className="h-5 w-5 text-indigo-500 animate-pulse" />
                    <span>
                      {language === 'pl' ? 'Wybierz linię' : 'Select a line'}
                    </span>
                  </h3>
                  <p className={`text-xs ${textSub}`}>
                    {language === 'pl' 
                      ? 'Kliknij wybraną linię, aby zobaczyć spis i godziny pracy wszystkich jej zaplanowanych brygad.' 
                      : 'Click a line to view the list and working hours of all its scheduled brigades.'}
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto pr-1">
                  {uniqueBrigadeRoutes.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-2">
                      <AlertCircle className="h-8 w-8 text-amber-500 opacity-60" />
                      <p className={`text-sm font-semibold ${textHeading}`}>
                        {language === 'pl' ? 'Brak zaplanowanych linii' : 'No scheduled lines'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-3 pb-6">
                      {uniqueBrigadeRoutes.map(route => {
                        const bCount = routeBrigadesCountMap[route] || 0;
                        return (
                          <button
                            key={route}
                            onClick={() => setSelectedBrigadeRoute(route)}
                            className={`p-4 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm hover:border-indigo-500 hover:bg-indigo-500/5 ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-800'
                                : 'bg-slate-900 border-slate-800/60 text-slate-200'
                            }`}
                          >
                            <span className="text-2xl font-black tracking-tight">{route}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              isLight 
                                ? 'bg-slate-100 text-slate-500' 
                                : 'bg-slate-800/80 text-slate-400'
                            }`}>
                              {bCount} {language === 'pl' ? 'bryg.' : 'brig.'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* State B: Brigades of selected line screen ("kolejna strona") */
              <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                {/* Header with Back button */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-200/10 shrink-0">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setSelectedBrigadeRoute(null)}
                      className={`p-2.5 rounded-xl border transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm flex items-center gap-2 text-xs font-black uppercase tracking-wider ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-800/80 text-slate-300 hover:bg-slate-800/40'
                      }`}
                    >
                      <ArrowLeft className="h-4 w-4 text-indigo-500" />
                      <span>{language === 'pl' ? 'Wróć do linii' : 'Back to lines'}</span>
                    </button>
                    <div className="h-6 w-px bg-slate-200/15 hidden sm:block" />
                    <div className="flex flex-col">
                      <h3 className={`text-base sm:text-lg font-black uppercase tracking-wide flex items-center gap-2 ${textHeading}`}>
                        <Database className="h-4 w-4 text-indigo-500 animate-pulse" />
                        <span>
                          {language === 'pl' 
                            ? `Linia ${selectedBrigadeRoute} — Rozkład Brygadowy` 
                            : `Line ${selectedBrigadeRoute} — Brigade Schedule`}
                        </span>
                      </h3>
                      <p className={`text-[10px] sm:text-xs ${textSub}`}>
                        {language === 'pl' 
                          ? `Spis wszystkich zaplanowanych brygad dla linii ${selectedBrigadeRoute} (bez danych pojazdów).` 
                          : `List of all planned brigades for line ${selectedBrigadeRoute} (without vehicle data).`}
                      </p>
                    </div>
                  </div>
                  
                  <span className="text-xs font-bold text-slate-400 self-start sm:self-center bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full border border-indigo-500/15">
                    {routeBrigades.length} {language === 'pl' ? 'brygad(y)' : 'brigade(s)'}
                  </span>
                </div>

                {routeBrigades.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-2">
                    <AlertCircle className="h-8 w-8 text-amber-500 opacity-60 animate-pulse" />
                    <p className={`text-sm font-bold ${textHeading}`}>
                      {language === 'pl' ? 'Brak brygad dla tej linii' : 'No brigades found for this line'}
                    </p>
                    <p className={`text-xs ${textSub}`}>
                      {language === 'pl' 
                        ? 'W bazie danych nie znaleziono żadnej zaplanowanej brygady dla tej linii.' 
                        : 'No scheduled brigades were found in the database for this line.'}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 pb-6">
                      {routeBrigades.map((item: any, itemIdx: number) => {
                        const isTram = item.vehicle_type === 'tram' || ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '60', '63'].includes(item.routeId);
                        const displayLabel = `${item.routeId}-${item.brigadeNum}${isTram ? '' : ' NP'}`;
                        return (
                          <button
                            key={item.id ? `${item.id}-${itemIdx}` : `brigade-${item.routeId}-${item.brigadeNum}-${itemIdx}`}
                            onClick={() => handleSelectBrigade(`${item.routeId}-${item.brigadeNum}`)}
                            className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col items-start gap-2 transition-all duration-200 hover:scale-[1.03] active:scale-98 hover:border-indigo-500 hover:shadow-lg shadow-sm cursor-pointer text-left ${
                              isLight
                                ? 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                                : 'bg-slate-900 border-slate-800/80 text-slate-200 hover:bg-slate-850'
                            }`}
                          >
                            <div className="flex items-center justify-between w-full">
                              <span className="text-base font-black font-mono tracking-tight text-indigo-500 dark:text-indigo-400">
                                {displayLabel}
                              </span>
                            </div>
                            
                            <div className={`h-px w-full ${isLight ? 'bg-slate-100' : 'bg-slate-800/60'}`} />

                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[10px] font-bold uppercase tracking-wider ${textSub}`}>
                                {language === 'pl' ? 'Czas pracy:' : 'Working hours:'}
                              </span>
                              {item.from && item.to ? (
                                <span className={`text-sm font-extrabold font-mono ${textHeading}`}>
                                  {item.from} — {item.to}
                                </span>
                              ) : (
                                <span className="text-xs font-semibold italic text-slate-400 dark:text-slate-500">
                                  {language === 'pl' ? 'brak godzin' : 'no hours info'}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          ) : activeCategoryTab === 'vehicle_run_table' ? (
            isLoadingAllDatesData ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
                <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin" />
                <p className={`text-xs ${textSub}`}>
                  {language === 'pl' ? 'Generowanie tabeli jazdy pojazdów ze wszystkich dni...' : 'Building vehicle run matrix across all available dates...'}
                </p>
              </div>
            ) : vehicleRunMatrix.vehiclesMatrix.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-24 gap-3">
                <AlertCircle className="h-8 w-8 text-amber-500 opacity-60" />
                <p className={`text-sm font-semibold ${textHeading}`}>
                  {language === 'pl' ? 'Brak danych pojazdów w wybranym zakresie' : 'No vehicle data in selected range'}
                </p>
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-3 overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 shrink-0">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-indigo-500 animate-pulse shrink-0" />
                    <h3 className={`text-base font-black uppercase tracking-wider ${textHeading}`}>
                      Tabela jazdy pojazdów
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-slate-400 bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full border border-indigo-500/15">
                    {vehicleRunMatrix.vehiclesMatrix.length} {language === 'pl' ? 'pojazdów' : 'vehicles'} • {vehicleRunMatrix.sortedDates.length} {language === 'pl' ? 'dni' : 'days'}
                  </span>
                </div>

                <div className={`flex-1 overflow-auto rounded-xl border ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                  <table className="w-full text-center border-collapse min-w-[700px]">
                    <thead>
                      <tr className={`font-extrabold text-xs uppercase tracking-wider border-b ${
                        isLight ? 'bg-slate-100 text-slate-800 border-slate-300' : 'bg-slate-900 text-slate-200 border-slate-800'
                      }`}>
                        <th className={`px-6 py-4 text-left border-r min-w-[220px] ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                          {language === 'pl' ? 'POJAZD' : 'VEHICLE'}
                        </th>
                        {vehicleRunMatrix.sortedDates.map(dStr => (
                          <th 
                            key={dStr} 
                            className={`px-6 py-4 text-center border-r min-w-[170px] whitespace-nowrap ${
                              isLight ? 'border-slate-300' : 'border-slate-800'
                            }`}
                          >
                            {formatDayHeader(dStr)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300 dark:divide-slate-800">
                      {vehicleRunMatrix.vehiclesMatrix.map(({ vehicle, runsPerDate }, vIdx) => (
                        <tr 
                          key={`matrix-veh-${vehicle.sideNumber || 'v'}-${vehicle.operator || ''}-${vIdx}`} 
                          className={`transition-colors ${
                            isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-850/60'
                          }`}
                        >
                          {/* Left Column: Vehicle side number, operator, model */}
                          <td className={`px-6 py-4 text-left border-r ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                            <div className="flex flex-col gap-0.5">
                              <span className="text-lg font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
                                {vehicle.sideNumber}
                              </span>
                              <span className="text-xs font-semibold text-emerald-700/80 dark:text-emerald-500/80">
                                {getOperatorBySideNumber(vehicle.sideNumber, vehicle.operator, vehicle)}
                              </span>
                              <span className="text-[11px] font-bold text-emerald-700/70 dark:text-emerald-500/70 uppercase">
                                {vehicle.model || 'MAN LIONS CITY'}
                              </span>
                            </div>
                          </td>

                          {/* Date Columns */}
                          {vehicleRunMatrix.sortedDates.map(dStr => {
                            const runInfo = runsPerDate[dStr] || { hasCourses: false, lines: [] };
                            return (
                              <td 
                                key={dStr} 
                                className={`px-4 py-4 text-center border-r align-middle ${
                                  isLight ? 'border-slate-300' : 'border-slate-800'
                                }`}
                              >
                                {runInfo.hasCourses ? (
                                  <div className="inline-flex flex-col items-center justify-center px-6 py-2.5 rounded-full bg-emerald-600 text-white font-extrabold text-xs shadow-md shadow-emerald-950/30 border border-emerald-500/50 min-w-[130px]">
                                    {runInfo.lines.length > 0 ? (
                                      runInfo.lines.map((lStr, idx) => (
                                        <span key={idx} className="block leading-tight font-mono tracking-tight text-center">
                                          {lStr}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="block leading-tight font-mono tracking-tight text-center">aktywny</span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-red-600 text-white font-extrabold text-xs shadow-md shadow-red-950/30 border border-red-500/50 min-w-[130px]">
                                    bez kursów!
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : (
            <div className={`w-full max-w-full overflow-x-auto rounded-xl border ${isLight ? 'border-slate-300 bg-white' : 'border-slate-800/40'}`}>
              <table className={`w-full text-center border-collapse ${isMobile ? 'min-w-0' : 'min-w-[750px]'}`}>
                <thead>
                  <tr className={`font-extrabold text-xs uppercase tracking-wider border-b-2 ${
                    isLight ? 'bg-white text-[#005b96] border-slate-300' : 'bg-slate-900 text-[#54a1ff] border-slate-800'
                  }`}>
                    <th colSpan={isMobile ? 1 : 3} className={`px-3 py-3 text-center border-r font-extrabold ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                      {language === 'pl' ? 'POJAZD' : 'VEHICLE'}
                    </th>
                    <th rowSpan={2} className={`px-3 py-3 text-center border-r font-extrabold align-middle ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                      {language === 'pl' ? 'BRYGADA' : 'BRIGADE'}
                    </th>
                    <th colSpan={2} className={`px-3 py-3 text-center ${activeCategoryTab === 'break_outings' ? 'border-r' : ''} ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                      {language === 'pl' ? 'GODZINY' : 'HOURS'}
                    </th>
                    {activeCategoryTab === 'break_outings' && (
                      <th rowSpan={2} className={`px-3 py-3 text-center font-extrabold align-middle ${isLight ? 'border-slate-300' : 'border-slate-800'}`}>
                        STATUS
                      </th>
                    )}
                  </tr>
                  <tr className={`font-bold text-[9px] sm:text-[10px] uppercase border-b ${
                    isLight ? 'bg-white text-slate-600 border-slate-250' : 'bg-slate-900/60 text-slate-400 border-slate-800/80'
                  }`}>
                    <th 
                      onClick={() => handleSort('sideNumber')}
                      className={`px-3 py-2 text-center border-r cursor-pointer hover:bg-slate-100/10 active:bg-slate-100/20 transition-all group select-none ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>{language === 'pl' ? 'Numer pojazdu' : 'Side number'}</span>
                        {renderSortIndicator('sideNumber')}
                      </div>
                    </th>
                    {!isMobile && (
                      <>
                        <th 
                          onClick={() => handleSort('model')}
                          className={`px-3 py-2 text-center border-r cursor-pointer hover:bg-slate-100/10 active:bg-slate-100/20 transition-all group select-none ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>{language === 'pl' ? 'Model' : 'Model'}</span>
                            {renderSortIndicator('model')}
                          </div>
                        </th>
                        <th 
                          onClick={() => handleSort('year')}
                          className={`px-3 py-2 text-center border-r cursor-pointer hover:bg-slate-100/10 active:bg-slate-100/20 transition-all group select-none ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>{language === 'pl' ? 'Rok' : 'Year'}</span>
                            {renderSortIndicator('year')}
                          </div>
                        </th>
                      </>
                    )}
                    <th 
                      onClick={() => handleSort('fromTime')}
                      className={`px-3 py-2 text-center border-r cursor-pointer hover:bg-slate-100/10 active:bg-slate-100/20 transition-all group select-none ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>{language === 'pl' ? 'Od' : 'From'}</span>
                        {renderSortIndicator('fromTime')}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleSort('toTime')}
                      className={`px-3 py-2 text-center ${activeCategoryTab === 'break_outings' ? 'border-r' : ''} cursor-pointer hover:bg-slate-100/10 active:bg-slate-100/20 transition-all group select-none ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>{language === 'pl' ? 'Do' : 'To'}</span>
                        {renderSortIndicator('toTime')}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-slate-300 bg-white' : 'divide-slate-800 bg-slate-950/30'}`}>
                  {filteredNewVehicles.flatMap((vehicle: any, vIdx: number) => {
                      const brigades = vehicle.brigades || [];
                      const rowSpan = brigades.length || 1;
                      const liveVehicle = vehicles.find(v => isSameVehicle(v, vehicle));
                      const isLiveNow = !!liveVehicle;

                      return brigades.map((brig: any, bIdx: number) => {
                        const rowBg = vIdx % 2 === 0 
                          ? isLight ? 'bg-zinc-100/70' : 'bg-slate-900/40' 
                          : isLight ? 'bg-white' : 'bg-transparent';
                        
                        const isLastBrigadeOfVehicle = bIdx === rowSpan - 1;
                        const isLastVehicle = vIdx === filteredNewVehicles.length - 1;
                        const cellBorderBottom = (isLastBrigadeOfVehicle && !isLastVehicle)
                          ? isLight ? 'border-b-2 border-slate-400' : 'border-b-2 border-slate-700'
                          : isLight ? 'border-b border-slate-200/50' : 'border-b border-slate-800/20';

                        return (
                          <tr 
                            key={`veh-row-${vehicle.sideNumber || 'v'}-${vehicle.operator || 'op'}-${vIdx}-${bIdx}`} 
                            className={`hover:bg-indigo-500/5 transition-colors duration-150 text-xs ${rowBg}`}
                          >
                            {bIdx === 0 && (
                              <>
                                {/* Side number cell (Merged & Centered) */}
                                <td 
                                  rowSpan={rowSpan} 
                                  className={`px-3 py-3 text-center align-middle border-r font-sans ${
                                    isLight ? 'border-slate-300' : 'border-slate-800'
                                  } ${(isLastBrigadeOfVehicle && !isLastVehicle) ? (isLight ? 'border-b-2 border-slate-400' : 'border-b-2 border-slate-700') : (isLight ? 'border-b border-slate-200/50' : 'border-b border-slate-800/20')}`}
                                >
                                  <div className="flex justify-center items-center">
                                    {isLiveNow ? (
                                      <button
                                        onClick={() => {
                                          if (onSelectVehicleId) {
                                            onSelectVehicleId(liveVehicle.id);
                                          }
                                          onSelectLine(null);
                                          onNavigateToMap();
                                        }}
                                        className="font-extrabold text-[15px] text-[#1d63b8] dark:text-[#54a1ff] hover:underline cursor-pointer flex items-center justify-center gap-1 mx-auto"
                                        title="Pojazd na żywo! Kliknij, aby śledzić na mapie"
                                      >
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                                        <span>{cleanSideNumber(vehicle.sideNumber)}</span>
                                      </button>
                                    ) : (
                                      <span className="font-extrabold text-[15px] text-[#1d63b8] dark:text-[#54a1ff]">
                                        {cleanSideNumber(vehicle.sideNumber)}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                {/* Model cell (Merged & Centered) - Hidden on Mobile */}
                                {!isMobile && (
                                  <>
                                    <td 
                                      rowSpan={rowSpan} 
                                      className={`px-3 py-3 font-semibold text-center border-r align-middle ${
                                        isLight ? 'border-slate-300 text-slate-700 font-bold' : 'border-slate-800 text-slate-300'
                                      } ${(isLastBrigadeOfVehicle && !isLastVehicle) ? (isLight ? 'border-b-2 border-slate-400' : 'border-b-2 border-slate-700') : (isLight ? 'border-b border-slate-200/50' : 'border-b border-slate-800/20')}`}
                                    >
                                      {vehicle.model || 'N/A'}
                                    </td>

                                    {/* Year cell (Merged & Centered) - Hidden on Mobile */}
                                    <td 
                                      rowSpan={rowSpan} 
                                      className={`px-3 py-3 font-mono font-medium text-center border-r align-middle ${
                                        isLight ? 'border-slate-300 text-slate-500' : 'border-slate-800 text-slate-400'
                                      } ${(isLastBrigadeOfVehicle && !isLastVehicle) ? (isLight ? 'border-b-2 border-slate-400' : 'border-b-2 border-slate-700') : (isLight ? 'border-b border-slate-200/50' : 'border-b border-slate-800/20')}`}
                                    >
                                      {vehicle.year || '—'}
                                    </td>
                                  </>
                                )}
                              </>
                            )}

                            {/* Brigade column (Centered) */}
                            <td className={`px-3 py-3 font-mono font-extrabold text-sm text-center border-r ${
                              isLight ? 'border-slate-300 text-slate-800' : 'border-slate-800 text-slate-200'
                            } ${cellBorderBottom}`}>
                              <button
                                onClick={() => handleSelectBrigade(brig.getBrigadeId || brig.getBrigadeId || brig.brigadeId || '')}
                                className="font-mono font-extrabold hover:underline cursor-pointer transition-all hover:scale-105 active:scale-95 text-slate-800 dark:text-slate-200"
                                title={language === 'pl' ? 'Kliknij, aby otworzyć pełny rozkład tej brygady' : 'Click to view full schedule of this brigade'}
                              >
                                {brig.getBrigadeId || brig.brigadeId || '—'}
                              </button>
                            </td>

                            {/* From column (Centered) */}
                            <td className={`px-3 py-3 font-mono font-semibold text-center border-r ${
                              isLight ? 'border-slate-300 text-slate-700' : 'border-slate-800 text-slate-300'
                            } ${cellBorderBottom}`}>
                              {brig.from || '—'}
                            </td>

                            {/* To column (Centered) */}
                            <td className={`px-3 py-3 font-mono font-semibold text-center ${activeCategoryTab === 'break_outings' ? 'border-r' : ''} ${
                              isLight ? 'border-slate-300 text-slate-700' : 'border-slate-800 text-slate-300'
                            } ${cellBorderBottom}`}>
                              {brig.to || '—'}
                            </td>

                            {activeCategoryTab === 'break_outings' && bIdx === 0 && (
                              <td 
                                rowSpan={rowSpan} 
                                className={`px-3 py-3 text-center align-middle ${
                                  isLight ? 'border-b-4 border-slate-300' : 'border-b-4 border-slate-800'
                                }`}
                              >
                                {(() => {
                                  const status = getVehicleStatus(vehicle);
                                  if (status) {
                                    return (
                                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold border uppercase tracking-wider ${status.color}`}>
                                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse"></span>
                                        <span>{language === 'pl' ? status.labelPl : status.labelEn}</span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                                      {language === 'pl' ? 'Normalny' : 'Regular'}
                                    </span>
                                  );
                                })()}
                              </td>
                            )}
                          </tr>
                        );
                      });
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
    );
  }

  const itemHeight = 44;
  const containerHeight = 450;
  const overscan = 6;
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(filteredVehicles.length, Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan);

  const visibleVehicles = filteredVehicles.slice(startIndex, endIndex);
  const totalHeight = filteredVehicles.length * itemHeight;

  return (
    <div id="cowyjechalo_panel" className={`w-full h-full flex flex-col overflow-y-auto p-6 space-y-6 transition-colors duration-200 ${wrapperBg}`}>
      
      {/* Title Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                isLight ? 'text-slate-600 hover:text-black hover:bg-slate-200' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Menu"
            >
              <Menu className="h-6 w-6" />
            </button>
          )}
          <div>
            <h2 className={`text-2xl font-bold font-display flex items-center gap-2 ${textHeading}`}>
              <Activity className="text-indigo-400 h-6 w-6 animate-pulse" />
              <span>{language === 'pl' ? 'Co wyjechało?!' : 'What Departed?'}</span>
              {/* Polish custom szlaczek */}
              {language === 'pl' && (
                <div className="flex items-center gap-1 ml-1 h-5 shrink-0 select-none overflow-hidden rounded-md border border-red-500/20 bg-red-600/5 px-1.5 py-0.5">
                  <div className="w-2 h-3.5 bg-red-600 transform skew-x-12 rounded-sm shadow-sm animate-pulse"></div>
                  <div className="w-2 h-3.5 bg-slate-300 transform skew-x-12 rounded-sm shadow-sm"></div>
                  <div className="w-2 h-3.5 bg-red-600 transform skew-x-12 rounded-sm shadow-sm"></div>
                  <div className="w-2 h-3.5 bg-slate-300 transform skew-x-12 rounded-sm shadow-sm"></div>
                  <div className="w-2 h-3.5 bg-red-600 transform skew-x-12 rounded-sm shadow-sm"></div>
                </div>
              )}
            </h2>
            <p className={`text-xs mt-1 ${textSub}`}>
              {language === 'pl' 
                ? 'Podgląd floty przewoźnika oraz oficjalna baza taboru.' 
                : 'Preview of the operator fleet and official depot registry.'}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`p-4 rounded-2xl flex items-center gap-4 border transition-all duration-200 ${cardBg}`}>
          <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400 shrink-0">
            <span className="font-bold text-lg font-display">T</span>
          </div>
          <div>
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
              {language === 'pl' ? 'Tramwaje w ruchu' : 'Active trams'}
            </span>
            <span className={`text-2xl font-bold font-mono ${textHeading}`}>{stats.trams}</span>
          </div>
        </div>

        <div className={`p-4 rounded-2xl flex items-center gap-4 border transition-all duration-200 ${cardBg}`}>
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-400 shrink-0">
            <i className="fa-solid fa-bus-simple text-lg"></i>
          </div>
          <div>
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
              {language === 'pl' ? 'Autobusy w ruchu' : 'Active buses'}
            </span>
            <span className={`text-2xl font-bold font-mono ${textHeading}`}>{stats.buses}</span>
          </div>
        </div>

        <div className={`p-4 rounded-2xl flex items-center gap-4 border transition-all duration-200 ${cardBg}`}>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400 shrink-0">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
              {language === 'pl' ? 'Średnie opóźnienie' : 'Average delay'}
            </span>
            <span className={`text-2xl font-bold font-mono ${textHeading}`}>+{stats.avgDelay}m</span>
          </div>
        </div>

        <div className={`p-4 rounded-2xl flex items-center gap-4 border transition-all duration-200 ${cardBg}`}>
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-400 shrink-0">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${textSub}`}>
              {language === 'pl' ? 'Duże opóźnienia (>3m)' : 'High delays (>3m)'}
            </span>
            <span className={`text-2xl font-bold font-mono ${textHeading}`}>{stats.severelyDelayed}</span>
          </div>
        </div>
      </div>

      {/* Main Sections Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Left Column: Live logs dispatch ticker */}
        <div className={`xl:col-span-1 rounded-2xl p-4 flex flex-col h-[560px] border transition-all duration-200 ${secondaryCardBg}`}>
          <div className={`flex items-center justify-between mb-3 border-b pb-3 ${borderLight}`}>
            <h3 className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${textHeading}`}>
              <span className="h-2 w-2 rounded-full bg-indigo-500 animate-ping"></span>
              Live-Ticker
            </h3>
            <span className={`text-[10px] font-medium ${textSub}`}>
              {language === 'pl' ? 'Raportuje na żywo' : 'Reporting live'}
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
            {logs.map((log) => (
              <div key={log.id} className={`p-3 rounded-xl border text-xs flex gap-2.5 items-start ${cardBg}`}>
                <span className={`font-mono font-medium mt-0.5 shrink-0 ${textSub}`}>{log.time}</span>
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <span 
                      className="px-1.5 py-0.5 text-[8px] font-bold rounded uppercase shrink-0 text-white"
                      style={{ backgroundColor: log.type === 'tram' ? '#f97316' : '#0ea5e9' }}
                    >
                      {language === 'pl' ? 'Linia' : 'Line'} {log.lineName}
                    </span>
                  </div>
                  <p className={`leading-relaxed font-sans ${textBody}`}>{log.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Live Active Fleet */}
        <div className={`xl:col-span-2 rounded-2xl p-4 flex flex-col h-[560px] border transition-all duration-200 ${secondaryCardBg}`}>
          
          <div className={`flex items-center justify-between border-b pb-3 mb-4 flex-wrap gap-2 ${borderLight}`}>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-400" />
              <h3 className={`text-sm font-bold uppercase tracking-wider ${textHeading}`}>
                {language === 'pl' ? 'Aktywne pojazdy' : 'Active vehicles'} ({filteredVehicles.length})
              </h3>
            </div>
          </div>

          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Filter controls */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${textSub}`}>
                  {language === 'pl' ? 'Tabor aktualnie realizujący rozkłady' : 'Fleet currently operating schedules'}
                </span>
              </div>
              
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {/* Search bar */}
                <div className="relative w-full sm:w-48">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder={language === 'pl' ? 'Model, nr boczny...' : 'Model, side nr...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 ${inputBg}`}
                  />
                </div>

                {/* Delay filters */}
                <div className={`flex gap-1 p-1 rounded-lg border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-850'}`}>
                  <button
                    onClick={() => setStatusFilter('all')}
                    className={`px-2.5 py-1 text-[10px] font-semibold rounded cursor-pointer transition-colors ${
                      statusFilter === 'all' 
                        ? isLight ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'bg-slate-800 text-white' 
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {language === 'pl' ? 'Wszystkie' : 'All'}
                  </button>
                  <button
                    onClick={() => setStatusFilter('ontime')}
                    className={`px-2.5 py-1 text-[10px] font-semibold rounded cursor-pointer transition-colors ${
                      statusFilter === 'ontime' 
                        ? 'bg-emerald-500/15 text-emerald-500 font-bold' 
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {language === 'pl' ? 'O czasie' : 'On-time'}
                  </button>
                  <button
                    onClick={() => setStatusFilter('delayed')}
                    className={`px-2.5 py-1 text-[10px] font-semibold rounded cursor-pointer transition-colors ${
                      statusFilter === 'delayed' 
                        ? 'bg-rose-500/15 text-rose-500 font-bold' 
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {language === 'pl' ? 'Opóźnione' : 'Delayed'}
                  </button>
                </div>
              </div>
            </div>

            {/* Vehicle list */}
            <div 
              ref={containerRef} 
              className="flex-1 overflow-y-auto pr-1 relative"
            >
              {filteredVehicles.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs">
                  {language === 'pl' ? 'Brak aktywnych pojazdów spełniających filtry wyszukiwania.' : 'No active vehicles matching search criteria.'}
                </div>
              ) : (
                <div style={{ height: `${totalHeight}px`, position: 'relative', width: '100%' }}>
                  {visibleVehicles.map((vehicle, index) => {
                    const actualIndex = startIndex + index;
                    const line = LINES[vehicle.lineId];
                    const onTime = vehicle.delayMinutes <= 1;
                    const isTram = vehicle.type === 'tram';

                    return (
                      <div 
                        key={`active-v-${vehicle.id || vehicle.sideNumber}-${actualIndex}`}
                        onClick={() => {
                          if (onSelectVehicleId) {
                            onSelectVehicleId(vehicle.id);
                          }
                          onSelectLine(null);
                          onNavigateToMap();
                        }}
                        style={{
                          position: 'absolute',
                          top: `${actualIndex * itemHeight}px`,
                          left: 0,
                          right: 0,
                          height: `${itemHeight - 4}px`,
                        }}
                        className={`px-3 flex items-center justify-between gap-3 transition-all cursor-pointer rounded-xl select-none text-xs sm:text-sm ${
                          isLight 
                            ? 'hover:bg-slate-100/80 text-slate-800' 
                            : isMidnight 
                              ? 'hover:bg-zinc-900/50 text-zinc-200' 
                              : isGray 
                                ? 'hover:bg-[#434b53]/50 text-slate-100' 
                                : 'hover:bg-white/5 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {/* Vehicle Icon */}
                          <div className="shrink-0" style={{ color: line?.color || '#5d60aa' }}>
                            {isTram ? (
                              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                                <path d="M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z" />
                              </svg>
                            ) : (
                              <i className="fa-solid fa-bus-simple text-xs shrink-0"></i>
                            )}
                          </div>

                          {/* Line number and optional brigade */}
                          <div className="font-extrabold text-sm sm:text-base shrink-0 text-left" style={{ color: line?.color || '#5d60aa' }}>
                            <span>{line?.name || vehicle.lineId}</span>
                            {showBrigadeNumber && vehicle.brigade && (
                              <span className="text-[10px] font-medium opacity-85 ml-1">({vehicle.brigade})</span>
                            )}
                          </div>

                          {/* Separator */}
                          <span className="opacity-30 font-light shrink-0 text-slate-400">|</span>

                          {/* Direction and side number */}
                          <div className="min-w-0 flex-1 truncate font-semibold">
                            <span className={isLight ? 'text-slate-900' : 'text-slate-100'}>{vehicle.direction}</span>
                            <span className="text-[10px] opacity-40 font-mono ml-2">#{vehicle.sideNumber}</span>
                          </div>
                        </div>

                        {/* Right side: Speed and Delay info */}
                        <div className="flex items-center gap-3.5 shrink-0 font-mono font-bold text-right text-[11px] sm:text-xs">
                          {vehicle.speed > 0 && (
                            <span className="opacity-55 font-medium hidden sm:inline">{vehicle.speed} km/h</span>
                          )}
                          <span className={onTime ? 'text-emerald-500' : 'text-rose-400'}>
                            {vehicle.delayMinutes === 0 ? (language === 'pl' ? 'O czasie' : 'On time') : `+${vehicle.delayMinutes} min`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

        {/* Health Popup Modal */}
        {showHealthPopup && (
          <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div 
              className={`w-full max-w-md p-6 rounded-3xl border shadow-2xl relative transition-all transform scale-100 ${
                isLight 
                  ? 'bg-white border-slate-200 text-slate-800' 
                  : 'bg-slate-900 border-slate-800 text-slate-100'
              }`}
            >
              <button 
                onClick={() => setShowHealthPopup(false)}
                className={`absolute right-4 top-4 p-1.5 rounded-lg border transition-all cursor-pointer ${
                  isLight 
                    ? 'border-slate-100 text-slate-400 hover:text-slate-600 hover:bg-slate-50' 
                    : 'border-slate-800 text-slate-500 hover:text-slate-300 hover:bg-slate-850'
                }`}
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className={`p-2 rounded-2xl ${isSystemHealthy ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                  <Activity className="h-6 w-6" />
                </div>
                <div>
                  <h3 className={`text-lg font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {language === 'pl' ? 'Status systemowy' : 'System Status'}
                  </h3>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${isSystemHealthy ? 'text-emerald-500' : 'text-rose-500'}`}>
                    <span className={`h-2 w-2 rounded-full ${isSystemHealthy ? 'bg-emerald-500' : 'bg-rose-500'} animate-pulse`}></span>
                    {isSystemHealthy 
                      ? (language === 'pl' ? 'POŁĄCZONO • LIVE' : 'CONNECTED • LIVE')
                      : (language === 'pl' ? 'BRAK SYGNAŁU' : 'NO SIGNAL')
                    }
                  </span>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div className={`p-3 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-100' : 'bg-slate-950/40 border-slate-850'}`}>
                  <p className="font-bold text-slate-400 uppercase tracking-wider text-[10px] mb-1.5">
                    {language === 'pl' ? 'Szczegóły połączenia' : 'Connection Details'}
                  </p>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-400">{language === 'pl' ? 'Źródło danych:' : 'Data source:'}</span>
                      <span className="font-semibold text-right">Real-time API przewoźnika</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">{language === 'pl' ? 'Pojazdy na mapie:' : 'Live vehicles:'}</span>
                      <span className="font-mono font-bold text-indigo-400">{vehicles?.length || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">{language === 'pl' ? 'Aktualizacja:' : 'Update interval:'}</span>
                      <span>Co 30 sekund (Automatycznie)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">{language === 'pl' ? 'Strefa czasowa:' : 'Timezone:'}</span>
                      <span>Europe/Prague (CET/CEST)</span>
                    </div>
                  </div>
                </div>

                <div className="text-slate-400 leading-relaxed space-y-1">
                  <p>
                    {language === 'pl' 
                      ? '● Zielona kropka oznacza stabilne odbieranie pozycji GPS z floty pojazdów na żywo.'
                      : '● Green dot indicates stable receipt of live GPS positions from the vehicle fleet.'}
                  </p>
                  <p>
                    {language === 'pl' 
                      ? '● Czerwona kropka pojawia się, gdy serwery przewoźnika nie zwracają aktualnych koordynatów.'
                      : '● Red dot appears when operator servers do not return fresh coordinates.'}
                  </p>
                </div>
              </div>

              <button 
                onClick={() => setShowHealthPopup(false)}
                className="mt-6 w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-950/20 transition-all cursor-pointer"
              >
                {language === 'pl' ? 'Zamknij' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
