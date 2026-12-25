import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Star, 
  X, 
  Plus, 
  Search, 
  Navigation, 
  Clock, 
  Trash2, 
  ArrowUpRight, 
  FolderPlus, 
  MapPin, 
  Bus, 
  Route, 
  SlidersHorizontal,
  ChevronRight,
  Info,
  Check,
  Edit2,
  Train
} from 'lucide-react';
import { getVehicleSpecs } from '../data/transitData';
import { getLocalHistoryCache, fetchVehicleLastSeen } from '../data/vehicleHistoryStore';

export interface VehiclePrefixMeta {
  type?: 'tram' | 'bus' | 'trolleybus' | 'train';
  carrier?: string;
}

const CARRIERS_LIST = [
  'DPP Praha',
  'DPO Ostrava',
  'ATAC Roma',
  'ATM Milano',
  'Wiener Linien',
  'ČD',
  'ÖBB',
  'Inny'
];

function isSameLine(a: any, b: any): boolean {
  if (!a || !b) return false;
  return String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
}

function getVehicleStatusHex(delayMinutes: number | undefined | null): string {
  if (delayMinutes === undefined || delayMinutes === null) {
    return '#64748b'; // Gray (Brak danych)
  }
  if (delayMinutes <= -2) {
    return '#2563eb'; // Dark Blue (Przyśpieszony dużo, <= -2 min)
  }
  if (delayMinutes < 0) {
    return '#38bdf8'; // Light Blue (Przyśpieszony mało, -2 do 0 min)
  }
  if (delayMinutes === 0) {
    return '#10b981'; // Green (Punktualny, 0 min)
  }
  if (delayMinutes <= 2) {
    return '#eab308'; // Yellow (Opóźniony mało, 1 do 2 min)
  }
  if (delayMinutes <= 5) {
    return '#f97316'; // Orange (Opóźniony średnio, 3 do 5 min)
  }
  if (delayMinutes <= 10) {
    return '#ef4444'; // Red (Opóźniony bardzo, 6 do 10 min)
  }
  if (delayMinutes <= 14) {
    return '#ef4444'; // Red (Opóźniony bardzo, 10 do 14 min)
  }
  if (delayMinutes <= 19) {
    return '#991b1b'; // Dark Red (Opóźniony krytycznie, 15 do 19 min)
  }
  if (delayMinutes <= 25) {
    return '#800020'; // Burgundy (Opóźniony ekstremalnie, 20 do 25 min)
  }
  return '#000000'; // Black (Katastrofalne opóźnienie, >= 26 min)
}

interface FavoritesDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  favorites: string[]; // stop IDs
  favoriteLines: string[]; // line IDs (e.g., '10', '12', '210')
  favoriteVehicles: string[]; // vehicle side numbers (e.g., '2130', '1011')
  stopsList: Record<string, any>;
  toggleFavorite: (stopId: string) => void;
  toggleFavoriteLine: (lineId: string) => void;
  toggleFavoriteVehicle: (sideNumber: string) => void;
  language: 'pl' | 'en' | 'cs';
  isLightUi: boolean;
  userLocation: [number, number] | null;
  calculateDistance: (lat1: number, lng1: number, lat2: number, lng2: number) => number;
  getLinesForStop: (stopId: string, stopName: string) => string[];
  onSelectStop: (stop: any) => void;
  onSelectLine: (lineId: string | null) => void;
  onSelectVehicle: (v: any) => void;
  vehicles: any[];
  linesList: Record<string, any>; // lines database
  setFollowing: (val: boolean) => void;
  allDeparturesMap?: Record<string, any[]>;
  selectedLinesForStop?: Record<string, string[]>;
  setSelectedLinesForStop?: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  selectedCity?: string;
}

interface FavGroup {
  id: string;
  name: string;
  stops: string[];
  lines: string[];
  vehicles: string[];
}

export default function FavoritesDashboard({
  isOpen,
  onClose,
  favorites,
  favoriteLines,
  favoriteVehicles,
  stopsList,
  toggleFavorite,
  toggleFavoriteLine,
  toggleFavoriteVehicle,
  language,
  isLightUi,
  userLocation,
  calculateDistance,
  getLinesForStop,
  onSelectStop,
  onSelectLine,
  onSelectVehicle,
  vehicles,
  linesList,
  setFollowing,
  allDeparturesMap,
  selectedLinesForStop = {},
  setSelectedLinesForStop,
  selectedCity = 'Praha'
}: FavoritesDashboardProps) {
  const st = (plVal: string, enVal: string, csVal?: string) => {
    if (language === 'pl') return plVal;
    if (language === 'cs') return csVal || enVal;
    return enVal;
  };

  const getLocalTime = (): Date => {
    const now = new Date();
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Europe/Prague',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: false
      });
      const parts = formatter.formatToParts(now);
      const getPart = (type: string) => Number(parts.find(p => p.type === type)?.value || 0);
      return new Date(
        getPart('year'),
        getPart('month') - 1,
        getPart('day'),
        getPart('hour'),
        getPart('minute'),
        getPart('second')
      );
    } catch (e) {
      return now;
    }
  };

  const parseLocalDate = (timeStr: string | Date): Date => {
    if (timeStr instanceof Date) return timeStr;
    if (!timeStr) return new Date(NaN);

    try {
      const dateStr = typeof timeStr === 'string' ? timeStr : String(timeStr);
      if (!dateStr.trim()) return new Date(NaN);
      
      // If it contains timezone information (e.g. Z or +02:00), format it to Europe/Prague first
      const hasTimezone = dateStr.includes('Z') || /\+\d{2}/.test(dateStr) || /-\d{2}/.test(dateStr);
      let depDate: Date;

      if (hasTimezone) {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return new Date(NaN);
        const formatter = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Europe/Prague',
          year: 'numeric', month: 'numeric', day: 'numeric',
          hour: 'numeric', minute: 'numeric', second: 'numeric',
          hour12: false
        });
        const parts = formatter.formatToParts(d);
        const getPart = (type: string) => Number(parts.find(p => p.type === type)?.value || 0);
        depDate = new Date(
          getPart('year'),
          getPart('month') - 1,
          getPart('day'),
          getPart('hour'),
          getPart('minute'),
          getPart('second')
        );
      } else {
        const cleaned = dateStr.replace(' ', 'T');
        if (!cleaned.includes('T')) {
          const timeParts = cleaned.split(':').map(Number);
          if (timeParts.some(isNaN)) return new Date(NaN);
          const now = getLocalTime();
          let depHour = timeParts[0];
          let addDays = 0;
          if (depHour >= 24) {
            depHour = depHour % 24;
            addDays = 1;
          }
          depDate = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + addDays,
            depHour,
            timeParts[1] || 0,
            timeParts[2] || 0
          );
        } else {
          const parts = cleaned.split('T');
          const dateParts = parts[0].split('-').map(Number);
          const timeParts = parts[1].split(':').map(Number);
          if (dateParts.some(isNaN) || timeParts.some(isNaN)) return new Date(NaN);
          let depHour = timeParts[0];
          let addDays = 0;
          if (depHour >= 24) {
            depHour = depHour % 24;
            addDays = 1;
          }
          depDate = new Date(
            dateParts[0],
            dateParts[1] - 1,
            dateParts[2] + addDays,
            depHour,
            timeParts[1] || 0,
            timeParts[2] || 0
          );
        }
      }

      if (isNaN(depDate.getTime())) return new Date(NaN);

      const now = getLocalTime();
      const diffMs = depDate.getTime() - now.getTime();
      const depHour = depDate.getHours();

      if (diffMs < -2 * 3600 * 1000 && depHour < 6) {
        depDate.setDate(depDate.getDate() + 1);
      } else if (diffMs > 18 * 3600 * 1000 && depHour >= 20 && now.getHours() < 4) {
        depDate.setDate(depDate.getDate() - 1);
      }

      return depDate;
    } catch (e) {
      const fallback = new Date(timeStr);
      return isNaN(fallback.getTime()) ? new Date(NaN) : fallback;
    }
  };

  const [favoritesScheduleMap, setFavoritesScheduleMap] = useState<Record<string, any[]>>({});

  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
    const t1 = setTimeout(() => {
      if (searchInputRef.current) searchInputRef.current.focus();
    }, 50);
    const t2 = setTimeout(() => {
      if (searchInputRef.current) searchInputRef.current.focus();
    }, 150);
    const t3 = setTimeout(() => {
      if (searchInputRef.current) searchInputRef.current.focus();
    }, 300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [groups, setGroups] = useState<FavGroup[]>(() => {
    const saved = localStorage.getItem('albatrosova_favorite_groups');
    return saved ? JSON.parse(saved) : [
      {
        id: 'default',
        name: language === 'pl' ? 'Moje Ulubione' : (language === 'cs' ? 'Moje oblíbené' : 'My Favorites'),
        stops: [],
        lines: [],
        vehicles: []
      }
    ];
  });
  const [selectedGroupId, setSelectedGroupId] = useState('default');
  const [lastSeenMap, setLastSeenMap] = useState<Record<string, any>>({});

  // Group Create / Edit Modal State
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<FavGroup | null>(null);
  const [modalGroupName, setModalGroupName] = useState('');
  const [modalActiveTab, setModalActiveTab] = useState<'stops' | 'lines' | 'vehicles'>('vehicles');
  const [modalStops, setModalStops] = useState<string[]>([]);
  const [modalLines, setModalLines] = useState<string[]>([]);
  const [modalVehicles, setModalVehicles] = useState<string[]>([]);

  // Manual vehicle input fields in modal
  const [vehSearch, setVehSearch] = useState('');
  const [manualVehType, setManualVehType] = useState<'tram' | 'bus' | 'trolleybus' | 'train'>('bus');
  const [manualVehCarrier, setManualVehCarrier] = useState('DPP Praha');
  const [manualVehNumber, setManualVehNumber] = useState('');

  // Stops and lines search in modal
  const [modalStopSearch, setModalStopSearch] = useState('');
  const [modalLineSearch, setModalLineSearch] = useState('');

  // Direct vehicle addition input in dashboard
  const [directVehInput, setDirectVehInput] = useState('');

  const handleAddDirectVehicle = () => {
    const cleanNum = directVehInput.trim().replace('#', '');
    if (!cleanNum) return;

    if (activeGroup.id === 'default') {
      if (!favoriteVehicles.includes(cleanNum)) {
        toggleFavoriteVehicle(cleanNum);
      }
    } else {
      const updated = groups.map(g => {
        if (g.id !== activeGroup.id) return g;
        const vList = g.vehicles || [];
        if (!vList.includes(cleanNum)) {
          return { ...g, vehicles: [...vList, cleanNum] };
        }
        return g;
      });
      saveGroups(updated);
      if (!favoriteVehicles.includes(cleanNum)) {
        toggleFavoriteVehicle(cleanNum);
      }
    }
    setDirectVehInput('');
  };
  const [vehiclePrefixMap, setVehiclePrefixMap] = useState<Record<string, VehiclePrefixMeta>>(() => {
    try {
      const saved = localStorage.getItem('albatrosova_vehicle_prefixes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const saveVehiclePrefix = (sideNum: string, meta: VehiclePrefixMeta) => {
    setVehiclePrefixMap(prev => {
      const clean = String(sideNum).trim().replace('#', '');
      const next = { ...prev, [clean]: meta, [sideNum]: meta };
      localStorage.setItem('albatrosova_vehicle_prefixes', JSON.stringify(next));
      return next;
    });
  };

  const openCreateGroupModal = () => {
    setEditingGroup(null);
    setModalGroupName('');
    setModalActiveTab('vehicles');
    setModalStops([]);
    setModalLines([]);
    setModalVehicles([]);
    setVehSearch('');
    setManualVehNumber('');
    setIsGroupModalOpen(true);
  };

  const openEditGroupModal = (group: FavGroup, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingGroup(group);
    setModalGroupName(group.name);
    setModalActiveTab('vehicles');
    setModalStops([...(group.stops || [])]);
    setModalLines([...(group.lines || [])]);
    setModalVehicles([...(group.vehicles || [])]);
    setVehSearch('');
    setManualVehNumber('');
    setIsGroupModalOpen(true);
  };

  const handleSaveModalGroup = () => {
    const nameToUse = modalGroupName.trim() || (editingGroup ? editingGroup.name : 'Nowa Grupa');
    if (editingGroup) {
      const updated = groups.map(g => g.id === editingGroup.id ? {
        ...g,
        name: nameToUse,
        stops: modalStops,
        lines: modalLines,
        vehicles: modalVehicles
      } : g);
      saveGroups(updated);
    } else {
      const newGroup: FavGroup = {
        id: `group-${Date.now()}`,
        name: nameToUse,
        stops: modalStops,
        lines: modalLines,
        vehicles: modalVehicles
      };
      const updated = [...groups, newGroup];
      saveGroups(updated);
      setSelectedGroupId(newGroup.id);
    }
    // Sync items to global favorites if not yet starred
    modalStops.forEach(s => { if (!favorites.includes(s)) toggleFavorite(s); });
    modalLines.forEach(l => { if (!favoriteLines.includes(l)) toggleFavoriteLine(l); });
    modalVehicles.forEach(v => { if (!favoriteVehicles.includes(v)) toggleFavoriteVehicle(v); });

    setIsGroupModalOpen(false);
  };

  const handleAddManualVehicle = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanNum = manualVehNumber.trim();
    if (!cleanNum) return;
    if (!modalVehicles.includes(cleanNum)) {
      setModalVehicles(prev => [...prev, cleanNum]);
    }
    saveVehiclePrefix(cleanNum, {
      type: manualVehType,
      carrier: manualVehCarrier
    });
    if (!favoriteVehicles.includes(cleanNum)) {
      toggleFavoriteVehicle(cleanNum);
    }
    setManualVehNumber('');
  };

  const vehicleSuggestions = useMemo(() => {
    if (!vehSearch.trim()) return [];
    const query = vehSearch.trim().toLowerCase();
    const seen = new Set<string>();
    const matches: Array<{ sideNum: string; line?: string; carrier?: string; type?: string }> = [];
    
    vehicles.forEach(v => {
      const side = String(v.sideNumber || v.id || '').trim();
      if (!side || seen.has(side)) return;
      if (side.toLowerCase().includes(query) || (v.line && String(v.line).toLowerCase().includes(query))) {
        seen.add(side);
        matches.push({
          sideNum: side,
          line: v.line,
          carrier: (v as any).carrier || '',
          type: v.type || (v.isTram ? 'tram' : 'bus')
        });
      }
    });

    const cleanQuery = query.replace('#', '').trim();
    if (cleanQuery && !seen.has(cleanQuery)) {
      matches.unshift({
        sideNum: cleanQuery,
        carrier: 'Numer taborowy (offline/ręcznie)',
        type: 'bus'
      });
    }

    return matches.slice(0, 10);
  }, [vehicles, vehSearch]);

  useEffect(() => {
    if (!isOpen || !favoriteVehicles || favoriteVehicles.length === 0) return;
    favoriteVehicles.forEach(async (sideNum) => {
      const cleanTarget = String(sideNum).trim().replace('#', '').replace(/^0+/, '');
      const rec = await fetchVehicleLastSeen(cleanTarget);
      if (rec) {
        setLastSeenMap(prev => ({ ...prev, [sideNum]: rec, [cleanTarget]: rec }));
      }
    });
  }, [isOpen, favoriteVehicles]);

  // Fetch scheduled departures for favorites stops to prevent "nie kursuje" status
  const favoritesJoin = favorites.join(',');
  const groupsStopsJoin = useMemo(() => {
    return groups.map(g => (g.stops || []).join(',')).join('|');
  }, [groups]);

  useEffect(() => {
    if (!isOpen) return;
    
    const allStopIds = new Set<string>(favorites);
    groups.forEach(g => {
      if (g.stops) {
        g.stops.forEach(id => allStopIds.add(id));
      }
    });

    if (allStopIds.size === 0) {
      setFavoritesScheduleMap({});
      return;
    }

    let isMounted = true;
    const fetchSchedulesForFavorites = async () => {
      try {
        const pNow = getLocalTime();
        const todayStr = `${pNow.getFullYear()}-${String(pNow.getMonth() + 1).padStart(2, '0')}-${String(pNow.getDate()).padStart(2, '0')}`;
        const promises = Array.from(allStopIds).map(async (stopId) => {
          try {
            const cleanSId = String(stopId).split('_')[0];
            const res = await fetch(`/api/stoptimes-schedule?stopId=${cleanSId}&date=${todayStr}&exact=true`);
            if (res.ok) {
              const data = await res.json();
              return { stopId, departures: data.departures || [] };
            }
          } catch (e) {
            console.error(`Error fetching schedule for stop ${stopId}:`, e);
          }
          return { stopId, departures: [] };
        });

        const results = await Promise.all(promises);
        if (isMounted) {
          const newMap: Record<string, any[]> = {};
          results.forEach(r => {
            newMap[r.stopId] = r.departures;
            const cleanSId = String(r.stopId).split('_')[0];
            if (!newMap[cleanSId]) {
              newMap[cleanSId] = r.departures;
            }
          });
          setFavoritesScheduleMap(newMap);
        }
      } catch (err) {
        console.error("Error fetching schedules for favorites:", err);
      }
    };

    fetchSchedulesForFavorites();

    return () => {
      isMounted = false;
    };
  }, [isOpen, favoritesJoin, groupsStopsJoin]);

  const getDepartureText = (stopId: string, lineId: string) => {
    const rawId = String(stopId || '').trim();
    const cleanId = rawId.includes('_') ? rawId.split('_')[0] : rawId;
    const stopDeps = allDeparturesMap?.[rawId] || allDeparturesMap?.[cleanId] || [];
    const lineDeps = stopDeps.filter((d: any) => isSameLine(d.routeShortName || d.routeId || d.line || d.lineId, lineId));
    let bestDep = null;
    let bestDiffMs = Infinity;
    
    if (lineDeps.length > 0) {
      const now = getLocalTime();
      const processedDeps = lineDeps.map((d: any) => {
        // Find matching vehicle with normalized side numbers
        let matchingVehicle = null;
        const normCode = d.vehicleCode ? String(d.vehicleCode).trim().replace('#', '').replace(/^0+/, '') : '';
        if (normCode) {
          matchingVehicle = vehicles?.find(v => {
            const sideNum = String(v.sideNumber || v.id || '').trim().replace('#', '').replace(/^0+/, '');
            return sideNum === normCode;
          });
        }
        
        if (!matchingVehicle) {
          const lineName = String(d.routeShortName || d.routeId || d.line || d.lineId || '').trim().toLowerCase();
          const brig = String(d.brigade || '').trim().toLowerCase().replace(/^0+/, '');
          if (lineName && brig) {
            matchingVehicle = vehicles?.find(v => {
              const vLine = String(v.lineId || '').trim().toLowerCase();
              const vBrig = String(v.brigade || '').trim().toLowerCase().replace(/^0+/, '');
              if (vLine !== lineName || vBrig !== brig) return false;
              if (v.isOffline) return false;
              
              // Verify vehicle tripId or time difference if tripId available
              if (d.tripId && v.tripId) {
                return String(v.tripId) === String(d.tripId);
              }
              return true;
            });
          }
        }

        // Apply delay from matched live vehicle if present
        let depTime: Date;
        if (matchingVehicle && typeof matchingVehicle.delayMinutes === 'number') {
          const baseTime = parseLocalDate(d.theoreticalTime || d.scheduledTime || d.departureTime || d.time);
          depTime = !isNaN(baseTime.getTime()) ? new Date(baseTime.getTime() + matchingVehicle.delayMinutes * 60 * 1000) : new Date(NaN);
        } else {
          depTime = parseLocalDate(d.estimatedTime || d.theoreticalTime || d.departureTime || d.scheduledTime || d.time);
        }

        return {
          ...d,
          adjustedDepTime: depTime,
          diffMs: !isNaN(depTime.getTime()) ? depTime.getTime() - now.getTime() : -Infinity
        };
      }).filter((d: any) => !isNaN(d.adjustedDepTime.getTime()));

      // Sort by adjusted departure time ascending
      processedDeps.sort((a, b) => a.adjustedDepTime.getTime() - b.adjustedDepTime.getTime());

      // Find first departure that hasn't fully passed (grace period of 40 seconds)
      const found = processedDeps.find(d => d.diffMs >= -40000);
      if (found) {
        bestDep = found;
        bestDiffMs = found.diffMs;
      }
    }

    // Fallback: Scheduled departures
    const offlineDeps = favoritesScheduleMap?.[stopId] || favoritesScheduleMap?.[cleanId] || favoritesScheduleMap?.[rawId] || [];
    const lineOfflineDeps = offlineDeps.filter((d: any) => isSameLine(d.routeShortName || d.routeId || d.line || d.lineId, lineId));
    let bestOfflineDep = null;
    let bestOfflineDiffMs = Infinity;
    
    if (lineOfflineDeps.length > 0) {
      const now = getLocalTime();
      const processedOffline = lineOfflineDeps.map((d: any) => {
        const rawTime = d.departureTime || d.time || d.departure_time || d.scheduledTime || d.estimatedTime || d.theoreticalTime;
        const depTime = parseLocalDate(rawTime);
        return {
          ...d,
          parsedDepTime: depTime,
          diffMs: !isNaN(depTime.getTime()) ? depTime.getTime() - now.getTime() : -Infinity
        };
      }).filter((d: any) => !isNaN(d.parsedDepTime.getTime()));

      // Sort by departure time ascending
      processedOffline.sort((a, b) => a.parsedDepTime.getTime() - b.parsedDepTime.getTime());

      // Find first departure that hasn't fully passed (grace period of 40 seconds)
      const foundOffline = processedOffline.find(d => d.diffMs >= -40000);
      if (foundOffline) {
        bestOfflineDep = foundOffline;
        bestOfflineDiffMs = foundOffline.diffMs;
      }
    }

    const upcomingDep = bestDep || bestOfflineDep;
    let isSoon = false;
    if (upcomingDep) {
      const now = getLocalTime();
      const depTime = (upcomingDep as any).adjustedDepTime || (upcomingDep as any).parsedDepTime || parseLocalDate(upcomingDep.estimatedTime || upcomingDep.theoreticalTime || upcomingDep.departureTime || upcomingDep.scheduledTime || upcomingDep.time);
      if (!isNaN(depTime.getTime())) {
        const diffMs = depTime.getTime() - now.getTime();
        const diffMin = diffMs / 60000;
        if (diffMin >= -5 && diffMin <= 90) {
          isSoon = true;
        }
      }
    }

    if (bestDep) {
      const diffMin = Math.round(bestDiffMs / 60000);
      const depTime = (bestDep as any).adjustedDepTime;
      const hrs = String(depTime.getHours()).padStart(2, '0');
      const mins = String(depTime.getMinutes()).padStart(2, '0');
      const timeStr = `${hrs}:${mins}`;
      
      if (diffMin <= 0 && bestDiffMs >= -40000) {
        return language === 'pl' ? 'teraz' : language === 'cs' ? 'teď' : 'now';
      } else if (diffMin > 0 && diffMin <= 59) {
        return language === 'pl' 
          ? `za ${diffMin} min` 
          : language === 'cs' 
          ? `za ${diffMin} min` 
          : `in ${diffMin} min`;
      } else {
        return language === 'pl' 
          ? `odjazd o ${timeStr}` 
          : language === 'cs' 
          ? `odjezd v ${timeStr}` 
          : `departure at ${timeStr}`;
      }
    }

    if (bestOfflineDep) {
      const diffMin = Math.round(bestOfflineDiffMs / 60000);
      const hrs = String(bestOfflineDep.parsedDepTime.getHours()).padStart(2, '0');
      const mins = String(bestOfflineDep.parsedDepTime.getMinutes()).padStart(2, '0');
      const timeStr = bestOfflineDep.departureTime || `${hrs}:${mins}`;
      
      if (diffMin <= 0 && bestOfflineDiffMs >= -40000) {
        return language === 'pl' ? 'teraz' : language === 'cs' ? 'teď' : 'now';
      } else if (diffMin > 0 && diffMin <= 59) {
        return language === 'pl' 
          ? `za ${diffMin} min` 
          : language === 'cs' 
          ? `za ${diffMin} min` 
          : `in ${diffMin} min`;
      } else {
        return language === 'pl' 
          ? `odjazd o ${timeStr}` 
          : language === 'cs' 
          ? `odjezd v ${timeStr}` 
          : `departure at ${timeStr}`;
      }
    }

    // Active Vehicle GPS online tracking fallback - ONLY IF UPCOMING IS SOON!
    if (upcomingDep && isSoon) {
      const normUpcomingBrigade = upcomingDep.brigade ? String(upcomingDep.brigade).trim().toLowerCase().replace(/^0+/, '') : '';
      const activeVehicle = vehicles?.find(v => {
        const sameLine = String(v.lineId) === String(lineId);
        if (!sameLine) return false;
        
        if (upcomingDep.vehicleCode || upcomingDep.vehicleId) {
          const vCode = String(upcomingDep.vehicleCode || upcomingDep.vehicleId).trim().replace('#', '');
          const sideNum = String(v.sideNumber || v.id || '').trim().replace('#', '');
          if (vCode && sideNum === vCode) return true;
        }

        if (normUpcomingBrigade) {
          const vBrig = String(v.brigade || '').trim().toLowerCase().replace(/^0+/, '');
          return vBrig === normUpcomingBrigade;
        }
        
        return false;
      });

      if (activeVehicle) {
        const delay = activeVehicle.delayMinutes;
        if (delay !== undefined && delay !== null) {
          if (delay > 0) {
            return language === 'pl' 
              ? `w trasie (+${delay} min)` 
              : language === 'cs' 
                ? `na trase (+${delay} min)` 
                : `en route (+${delay} min)`;
          } else if (delay < 0) {
            return language === 'pl' 
              ? `w trasie (${delay} min)` 
              : language === 'cs' 
                ? `na trase (${delay} min)` 
                : `en route (${delay} min)`;
          } else {
            return language === 'pl' 
              ? 'w trasie (punkt.)' 
              : language === 'cs' 
                ? 'na trase (včas)' 
                : 'en route (on time)';
          }
        }
        return language === 'pl' ? 'w trasie' : (language === 'cs' ? 'na trase' : 'en route');
      }
    }
    
    return null;
  };

  // Save groups to localStorage
  const saveGroups = (updated: FavGroup[]) => {
    setGroups(updated);
    localStorage.setItem('albatrosova_favorite_groups', JSON.stringify(updated));
  };

  const handleDeleteGroup = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (groupId === 'default') return;
    const updated = groups.filter(g => g.id !== groupId);
    saveGroups(updated);
    if (selectedGroupId === groupId) {
      setSelectedGroupId('default');
    }
  };

  // Helper to get group items
  const activeGroup = groups.find(g => g.id === selectedGroupId) || groups[0];

  // If items in active group are empty, they default to showing ALL global favorites.
  // This provides a seamless out-of-the-box experience where "Moje Ulubione" is pre-populated with whatever was starred!
  const currentStops = useMemo(() => {
    if (activeGroup.id === 'default') {
      return favorites;
    }
    return activeGroup.stops || [];
  }, [favorites, activeGroup, selectedGroupId]);

  const currentLines = useMemo(() => {
    if (activeGroup.id === 'default') {
      return favoriteLines;
    }
    return activeGroup.lines || [];
  }, [favoriteLines, activeGroup, selectedGroupId]);

  const currentVehicles = useMemo(() => {
    if (activeGroup.id === 'default') {
      return favoriteVehicles;
    }
    return activeGroup.vehicles || [];
  }, [favoriteVehicles, activeGroup, selectedGroupId]);

  // Handle adding/removing items to specific groups
  const toggleItemInGroup = (groupId: string, type: 'stops' | 'lines' | 'vehicles', itemId: string) => {
    const updated = groups.map(g => {
      if (g.id !== groupId) return g;
      const list = g[type];
      const nextList = list.includes(itemId) ? list.filter(id => id !== itemId) : [...list, itemId];
      return { ...g, [type]: nextList };
    });
    saveGroups(updated);
  };

  // Filter content by search query
  const filteredStops = useMemo(() => {
    return currentStops.filter(id => {
      const stop = stopsList[id];
      if (!stop) return false;
      const nameMatch = stop.name.toLowerCase().includes(searchQuery.toLowerCase());
      const codeMatch = stop.stopCode ? stop.stopCode.includes(searchQuery) : false;
      return nameMatch || codeMatch;
    });
  }, [currentStops, stopsList, searchQuery]);

  const filteredLines = useMemo(() => {
    return currentLines.filter(id => {
      const line = linesList[id];
      const nameMatch = id.toLowerCase().includes(searchQuery.toLowerCase());
      const routeMatch = line ? (line.origin + line.destination).toLowerCase().includes(searchQuery.toLowerCase()) : false;
      return nameMatch || routeMatch;
    });
  }, [currentLines, linesList, searchQuery]);

  const filteredVehicles = useMemo(() => {
    return currentVehicles.filter(sideNum => {
      const cleanTarget = String(sideNum).trim().replace('#', '');
      const vehicleObj = vehicles.find(v => {
        const vSide = String(v.sideNumber || v.id || '').trim().replace('#', '');
        const vCode = String((v as any).vehicleCode || '').trim().replace('#', '');
        const vId = String(v.id || '').trim();
        return vSide === cleanTarget || vCode === cleanTarget || vId === String(sideNum).trim();
      });
      const specs = getVehicleSpecs(sideNum, vehicleObj);
      
      const sideMatch = String(sideNum).toLowerCase().includes(searchQuery.toLowerCase());
      const brandMatch = specs.brand.toLowerCase().includes(searchQuery.toLowerCase());
      const modelMatch = specs.model.toLowerCase().includes(searchQuery.toLowerCase());
      const lineMatch = vehicleObj ? String(vehicleObj.lineId).toLowerCase().includes(searchQuery.toLowerCase()) : false;
      const dummyMatch = vehicleObj && (vehicleObj as any).isDummy ? true : false;
      
      return sideMatch || brandMatch || modelMatch || lineMatch || dummyMatch;
    });
  }, [currentVehicles, vehicles, searchQuery]);

  const totalItemsCount = currentStops.length + currentLines.length + currentVehicles.length;

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-0 z-[2000] flex flex-col overflow-hidden font-sans select-none md:p-6 ${
        isLightUi ? 'bg-slate-50 text-slate-950' : 'bg-[#0b0f14] text-slate-100'
      }`}
    >
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.02] bg-[radial-gradient(#4f46e5_1px,transparent_1px)] [background-size:16px_16px]" />

      {/* Phone Safe Area Spacer */}
      <div 
        className={`shrink-0 md:hidden h-[max(env(safe-area-inset-top,0px),48px)] ${
          isLightUi ? 'bg-white' : 'bg-[#0b0f14]'
        }`}
      />

      {/* Primary Header */}
      <header className={`flex items-center justify-between p-4.5 border-b shrink-0 relative z-10 ${
        isLightUi ? 'bg-white border-slate-200' : 'bg-slate-900/40 border-slate-800/80'
      }`}>
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shadow-sm border border-amber-500/20">
            <Star className="h-5 w-5 fill-current" />
          </div>
          <div className="text-left">
            <h1 className="text-base md:text-lg font-black tracking-tight flex items-center gap-2">
              {st('Ulubione', 'Favorites', 'Oblíbené')}
            </h1>

          </div>
        </div>
        
        <button
          onClick={onClose}
          className={`p-2.5 rounded-xl transition-all border cursor-pointer ${
            isLightUi 
              ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 hover:text-black text-slate-600' 
              : 'bg-slate-950 border-slate-800/80 hover:bg-slate-900 hover:text-white text-slate-400'
          }`}
          title={st('Zamknij panel', 'Close panel', 'Zavřít panel')}
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Main Grid Content Area */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative z-10 w-full">
        
        {/* Mobile Groups Bar (Slim, horizontally scrollable, + UTWÓRZ button pinned at far right) */}
        <div className={`md:hidden border-b px-3 py-2 flex items-center justify-between gap-2 shrink-0 ${
          isLightUi ? 'bg-slate-100/60 border-slate-200' : 'bg-slate-950/30 border-slate-800/60'
        }`}>
          {/* Scrollable Group Pills */}
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 pr-1">
            {groups.map(group => {
              const isSelected = selectedGroupId === group.id;
              let count = 0;
              if (group.id === 'default') {
                count = favorites.length + favoriteLines.length + favoriteVehicles.length;
              } else {
                count = (group.stops.filter(id => favorites.includes(id)).length) + 
                        (group.lines.filter(id => favoriteLines.includes(id)).length) + 
                        (group.vehicles.filter(num => favoriteVehicles.includes(num)).length);
              }

              return (
                <div
                  key={group.id}
                  onClick={() => setSelectedGroupId(group.id)}
                  className={`flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer select-none shrink-0 border ${
                    isSelected 
                      ? (isLightUi 
                          ? 'bg-white border-indigo-200 text-indigo-600 shadow-sm font-black' 
                          : 'bg-indigo-600/20 border-indigo-500/40 text-indigo-400 shadow-sm font-black')
                      : (isLightUi 
                          ? 'bg-slate-50 border-slate-200 hover:bg-white text-slate-700' 
                          : 'bg-slate-950/60 border-slate-900/80 hover:bg-slate-900 text-slate-400')
                  }`}
                >
                  <span className="truncate max-w-[110px]">{group.name}</span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md shrink-0 ${
                    isSelected 
                      ? (isLightUi ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/30 text-indigo-300')
                      : (isLightUi ? 'bg-slate-200/70 text-slate-600' : 'bg-slate-900 text-slate-500')
                  }`}>
                    {count}
                  </span>
                  {group.id !== 'default' && (
                    <button
                      onClick={(e) => openEditGroupModal(group, e)}
                      className="p-1 rounded hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 transition-colors"
                      title={st('Edytuj grupę', 'Edit group', 'Upravit skupinu')}
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                  )}
                  {group.id !== 'default' && (
                    <button
                      onClick={(e) => handleDeleteGroup(group.id, e)}
                      className={`p-1 rounded hover:bg-red-500/10 text-slate-500 hover:text-red-500 transition-colors ${
                        isSelected ? 'text-indigo-400/60' : 'text-slate-600'
                      }`}
                      title={st('Usuń grupę', 'Delete group', 'Smazat skupinu')}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* UTWÓRZ Button pinned on the far right at the exact same height as pills */}
          <button
            onClick={openCreateGroupModal}
            className="flex items-center gap-1.5 text-xs font-black px-3 h-9 rounded-xl text-white bg-[#00a854] hover:bg-[#009148] transition-all cursor-pointer shadow-sm shrink-0"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>{st('UTWÓRZ', 'CREATE', 'VYTVOŘIT')}</span>
          </button>
        </div>

        {/* Desktop Groups Sidebar */}
        <aside className={`hidden md:flex w-64 border-r p-4 flex-col gap-3 shrink-0 ${
          isLightUi ? 'bg-slate-100/50 border-slate-200' : 'bg-slate-950/20 border-slate-800/60'
        }`}>
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
              {st('Grupy Ulubionych', 'Favorite Groups', 'Oblíbené skupiny')}
            </span>
            <button
              onClick={openCreateGroupModal}
              className="flex items-center gap-1.5 text-xs font-black px-2.5 py-1.5 rounded-lg text-white bg-[#00a854] hover:bg-[#009148] transition-all cursor-pointer shadow-sm"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>{st('UTWÓRZ', 'CREATE', 'VYTVOŘIT')}</span>
            </button>
          </div>

          {/* List of Groups */}
          <div className="flex flex-col gap-1.5 overflow-y-auto custom-scrollbar shrink">
            {groups.map(group => {
              const isSelected = selectedGroupId === group.id;
              
              // Compute dynamic count
              let count = 0;
              if (group.id === 'default') {
                count = favorites.length + favoriteLines.length + favoriteVehicles.length;
              } else {
                count = (group.stops?.length || 0) + (group.lines?.length || 0) + (group.vehicles?.length || 0);
              }

              return (
                <div
                  key={group.id}
                  onClick={() => setSelectedGroupId(group.id)}
                  className={`flex items-center justify-between gap-2 text-left px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer select-none shrink-0 w-full border ${
                    isSelected 
                      ? (isLightUi 
                          ? 'bg-white border-indigo-200 text-indigo-600 shadow-sm font-black' 
                          : 'bg-indigo-600/10 border-indigo-500/30 text-indigo-400 shadow-sm font-black')
                      : (isLightUi 
                          ? 'bg-slate-50 border-slate-200 hover:bg-white text-slate-700' 
                          : 'bg-slate-950/40 border-slate-900/60 hover:bg-slate-900 text-slate-400')
                  }`}
                >
                  <span className="truncate max-w-[120px]">{group.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                      isSelected 
                        ? (isLightUi ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-500/20 text-indigo-400')
                        : (isLightUi ? 'bg-slate-200/60 text-slate-600' : 'bg-slate-900 text-slate-500')
                    }`}>
                      {count}
                    </span>
                    {group.id !== 'default' && (
                      <button
                        onClick={(e) => openEditGroupModal(group, e)}
                        className="p-1 rounded hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 transition-colors"
                        title={st('Edytuj grupę', 'Edit group', 'Upravit skupinu')}
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                    )}
                    {group.id !== 'default' && (
                      <button
                        onClick={(e) => handleDeleteGroup(group.id, e)}
                        className={`p-1 rounded hover:bg-red-500/10 text-slate-500 hover:text-red-500 transition-colors ${
                          isSelected ? 'text-indigo-400/60' : 'text-slate-600'
                        }`}
                        title={st('Usuń grupę', 'Delete group', 'Smazat skupinu')}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Side: Favorites Content Dashboard */}
        <main className="flex-1 flex flex-col overflow-hidden">
          
          {/* Internal Dashboard Header */}
          <div className={`px-4 py-3 border-b flex items-center justify-between shrink-0 ${
            isLightUi ? 'bg-white border-slate-200' : 'bg-slate-900/10 border-slate-800/40'
          }`}>
            <h2 className="text-sm font-black tracking-tight text-left">
              <span>{activeGroup.name}</span>
            </h2>
          </div>

          {/* Grid of Favorites Lists */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar text-left">
            
            {totalItemsCount === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                <div className={`h-16 w-16 border rounded-2xl flex items-center justify-center text-amber-400 shadow-xl mb-4 ${
                  isLightUi ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-900'
                }`}>
                  <Star className="h-8 w-8 fill-current animate-pulse" />
                </div>
                <h3 className="text-sm font-black tracking-wide">
                  {st('Brak ulubionych w tej grupie', 'No favorites in this group', 'V této skupině nejsou žádné oblíbené položky')}
                </h3>
                <p className={`text-xs mt-1.5 max-w-md leading-relaxed ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                  {st(
                    'Kliknij gwiazdkę ★ na przystankach, liniach lub pojazdach na mapie, aby pojawiły się w tym panelu podglądu.',
                    'Click the star ★ icon on stops, route schedules, or live vehicles on the map to add them to your dashboard.',
                    'Klikněte na hvězdičku ★ u zastávek, linek nebo vozidel na mapě, aby se objevily v tomto panelu.'
                  )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start h-full pb-10">
                
                {/* COLUMN 1: STOPS */}
                <section className="flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-500/10">
                    <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-indigo-400" />
                      <span>{st('Ulubione Przystanki', 'Favorite Stops', 'Oblíbené zastávky')}</span>
                    </h3>
                    <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-500/5 px-2 py-0.5 rounded-full">
                      {filteredStops.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    {filteredStops.length === 0 ? (
                      <div className={`text-xs p-4 rounded-xl text-center border border-dashed ${
                        isLightUi ? 'border-slate-200 text-slate-400' : 'border-slate-850 text-slate-500'
                      }`}>
                        {st('Brak dopasowań przystanków', 'No matching stops', 'Žádné odpovídající zastávky')}
                      </div>
                    ) : (
                      filteredStops.map((id, idx) => {
                        const stop = stopsList[id];
                        if (!stop) return null;
                        const stopLines = getLinesForStop(stop.id, stop.name);
                        
                        // Distance calculation
                        const userLatLng = userLocation || [54.3721, 18.6019];
                        const dist = calculateDistance(userLatLng[0], userLatLng[1], stop.lat, stop.lng);
                        const distanceText = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1)} km`;

                        return (
                          <div
                            key={`dash-stop-${id}-${idx}`}
                            className={`p-4 rounded-2xl border flex flex-col gap-3.5 transition-all relative group hover:shadow-md ${
                              isLightUi 
                                ? 'bg-white border-slate-250 hover:border-slate-350' 
                                : 'bg-[#121820] border-slate-800/50 hover:border-slate-700/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <button
                                  onClick={() => {
                                    setFollowing(false);
                                    onSelectStop(stop);
                                    onClose();
                                  }}
                                  className={`text-left text-sm font-black leading-tight hover:text-indigo-500 flex items-center gap-1.5 truncate cursor-pointer ${
                                    isLightUi ? 'text-slate-900' : 'text-slate-100'
                                  }`}
                                >
                                  {stop.onDemand && (
                                    <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500 shrink-0 self-center" />
                                  )}
                                  <span className="truncate">{stop.name}</span>
                                  {stop.stopCode && (
                                    <span className={`text-[10px] font-black font-mono shrink-0 px-1 py-0.5 rounded ${
                                      isLightUi ? 'bg-slate-100 text-slate-600' : 'bg-slate-950 text-slate-400'
                                    }`}>
                                      #{stop.stopCode}
                                    </span>
                                  )}
                                </button>
                                
                                <span className="text-[10px] font-medium text-slate-500 mt-1 flex items-center gap-1">
                                  <Navigation className="h-3 w-3 text-indigo-500 rotate-45 shrink-0" />
                                  <span>{distanceText} {st('od Ciebie', 'from you', 'od vás')}</span>
                                </span>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => toggleFavorite(id)}
                                  className={`p-1.5 rounded-lg border hover:text-red-500 transition-colors cursor-pointer ${
                                    isLightUi ? 'bg-slate-50 border-slate-200 text-slate-400' : 'bg-slate-950 border-slate-850 text-slate-500'
                                  }`}
                                  title={st('Usuń', 'Remove', 'Odebrat')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setFollowing(false);
                                    onSelectStop(stop);
                                    onClose();
                                  }}
                                  className="p-1.5 rounded-lg border border-indigo-500/25 text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer bg-indigo-500/5"
                                  title={st('Pokaż na mapie', 'Show on map', 'Zobrazit na mapě')}
                                >
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Lines list serving this stop */}
                            <div className="flex flex-wrap gap-1 mt-1">
                              {stopLines.map(lineName => {
                                const hasFilter = !!selectedLinesForStop?.[id];
                                const isSelected = !hasFilter || (selectedLinesForStop[id] && selectedLinesForStop[id].includes(lineName));
                                const depText = isSelected ? getDepartureText(id, lineName) : null;
                                const lineObj = linesList[lineName] || { color: '#3b82f6' };

                                return (
                                  <button
                                    key={`stop-line-${id}-${lineName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!setSelectedLinesForStop) return;
                                      setSelectedLinesForStop(prev => {
                                        const isAlreadyFilterDefined = !!prev[id];
                                        const current = prev[id] || [];
                                        let next: string[];
                                        if (!isAlreadyFilterDefined) {
                                          next = stopLines.filter(l => l !== lineName);
                                        } else {
                                          if (current.includes(lineName)) {
                                            next = current.filter(l => l !== lineName);
                                            if (next.length === 0) {
                                              const { [id]: _, ...rest } = prev;
                                              return rest;
                                            }
                                          } else {
                                            next = [...current, lineName];
                                          }
                                        }
                                        const updated = { ...prev, [id]: next };
                                        return updated;
                                      });
                                    }}
                                    className={`text-[9px] font-black px-2 py-0.5 rounded-md border transition-all duration-200 cursor-pointer ${
                                      isSelected
                                        ? 'text-white shadow-sm'
                                        : isLightUi
                                          ? 'opacity-40 hover:opacity-75 text-slate-500 border-slate-200 bg-slate-100'
                                          : 'opacity-40 hover:opacity-75 text-zinc-400 border-zinc-850 bg-zinc-950/60'
                                    }`}
                                    style={{
                                      backgroundColor: isSelected ? lineObj.color : undefined,
                                      borderColor: isSelected ? lineObj.color : undefined
                                    }}
                                  >
                                    {depText ? `${lineName} • ${depText}` : lineName}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                {/* COLUMN 2: ROUTES (LINES) */}
                <section className="flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-500/10">
                    <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Route className="h-4 w-4 text-emerald-400" />
                      <span>{st('Ulubione Linie', 'Favorite Routes', 'Oblíbené linky')}</span>
                    </h3>
                    <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-500/5 px-2 py-0.5 rounded-full">
                      {filteredLines.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    {filteredLines.length === 0 ? (
                      <div className={`text-xs p-4 rounded-xl text-center border border-dashed ${
                        isLightUi ? 'border-slate-200 text-slate-400' : 'border-slate-850 text-slate-500'
                      }`}>
                        {st('Brak dopasowań linii', 'No matching routes', 'Žádné odpovídající linky')}
                      </div>
                    ) : (
                      filteredLines.map((lineId, idx) => {
                        const line = linesList[lineId];
                        const lineVehs = vehicles.filter(v => v.lineId === lineId);
                        const lineCol = line?.color || '#000000';

                        return (
                          <div
                            key={`dash-line-${lineId}-${idx}`}
                            className={`p-4 rounded-2xl border flex flex-col gap-3.5 transition-all relative group hover:shadow-md ${
                              isLightUi 
                                ? 'bg-white border-slate-250 hover:border-slate-350' 
                                : 'bg-[#121820] border-slate-800/50 hover:border-slate-700/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-slate-950 text-xs shadow-sm"
                                  style={{ backgroundColor: lineCol }}
                                >
                                  {lineId}
                                </div>
                                <div className="text-left flex-1 min-w-0">
                                  <button
                                    onClick={() => {
                                      onSelectLine(lineId);
                                      onClose();
                                    }}
                                    className={`text-sm font-black truncate block cursor-pointer hover:text-indigo-500 ${
                                      isLightUi ? 'text-slate-950' : 'text-slate-100'
                                    }`}
                                  >
                                    {line ? `${line.origin} → ${line.destination}` : (st('Trasa Nieznana', 'Unknown Route', 'Neznámá trasa'))}
                                  </button>
                                  <span className="text-[10px] font-bold text-slate-500 mt-1 flex items-center gap-1">
                                    <Clock className="h-3 w-3 text-indigo-500" />
                                    <span>
                                      {st(`Pojazdy na linii: ${lineVehs.length}`, `Vehicles online: ${lineVehs.length}`, `Vozidla na lince: ${lineVehs.length}`)}
                                    </span>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => toggleFavoriteLine(lineId)}
                                  className={`p-1.5 rounded-lg border hover:text-red-500 transition-colors cursor-pointer ${
                                    isLightUi ? 'bg-slate-50 border-slate-200 text-slate-400' : 'bg-slate-950 border-slate-850 text-slate-500'
                                  }`}
                                  title={st('Usuń', 'Remove', 'Odebrat')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    onSelectLine(lineId);
                                    onClose();
                                  }}
                                  className="p-1.5 rounded-lg border border-indigo-500/25 text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer bg-indigo-500/5"
                                  title={st('Pokaż na mapie', 'Show on map', 'Zobrazit na mapě')}
                                >
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                {/* COLUMN 3: VEHICLES */}
                <section className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2 pb-1 border-b border-slate-500/10">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Bus className="h-4 w-4 text-amber-400" />
                        <span>{st('Ulubione Pojazdy', 'Favorite Vehicles', 'Oblíbená vozidla')}</span>
                      </h3>
                      <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-500/5 px-2 py-0.5 rounded-full">
                        {filteredVehicles.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <input
                        type="text"
                        placeholder={st('Dodaj nr taborowy (np. 3001)...', 'Add side # (e.g. 3001)...', 'Přidat ev. č. (např. 3001)...')}
                        value={directVehInput}
                        onChange={(e) => setDirectVehInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddDirectVehicle();
                        }}
                        className={`w-full px-2.5 py-1.5 text-xs rounded-xl border font-mono transition-colors focus:outline-none focus:ring-1 focus:ring-amber-500/50 ${
                          isLightUi ? 'bg-slate-50 border-slate-250 text-slate-800 placeholder:text-slate-400' : 'bg-slate-950/60 border-slate-800 text-slate-200 placeholder:text-slate-500'
                        }`}
                      />
                      <button
                        onClick={handleAddDirectVehicle}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shrink-0 flex items-center gap-1 transition-colors"
                        title={st('Dodaj po taborowym', 'Add by fleet number', 'Přidat dle ev. č.')}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{st('Dodaj', 'Add', 'Přidat')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {filteredVehicles.length === 0 ? (
                      <div className={`text-xs p-4 rounded-xl text-center border border-dashed ${
                        isLightUi ? 'border-slate-200 text-slate-400' : 'border-slate-850 text-slate-500'
                      }`}>
                        {st('Brak dopasowań pojazdów', 'No matching vehicles', 'Žádná odpovídající vozidla')}
                      </div>
                    ) : (
                      filteredVehicles.map((sideNum, idx) => {
                        const cleanTarget = String(sideNum).trim().replace('#', '').replace(/^0+/, '');
                        const vehicleObj = vehicles.find(v => {
                          const vSide = String(v.sideNumber || v.id || '').trim().replace('#', '').replace(/^0+/, '');
                          const vCode = String((v as any).vehicleCode || '').trim().replace('#', '').replace(/^0+/, '');
                          const vId = String(v.id || '').trim();
                          return vSide === cleanTarget || vCode === cleanTarget || vId === String(sideNum).trim();
                        });
                        const specs = getVehicleSpecs(sideNum, vehicleObj);
                        
                        // Specs fallback
                        const isN_A = !specs.brand || specs.brand === 'N/A';
                        let vehicleLabel = isN_A ? `Pojazd #${sideNum}` : `${specs.brand} ${specs.model}`.trim();
                        if (vehicleObj && (vehicleObj as any).isDummy) {
                          vehicleLabel = (vehicleObj as any).model || (vehicleObj as any).label || (vehicleObj as any).name || `Wóz Dummy #${sideNum}`;
                        } else if (vehicleObj && ((vehicleObj as any).model || (vehicleObj as any).label)) {
                          vehicleLabel = (vehicleObj as any).model || (vehicleObj as any).label;
                        }
                        
                        // Real-time details
                        const currentLineId = vehicleObj?.lineId;
                        const directionName = vehicleObj?.destination || vehicleObj?.headsign;
                        const delayMin = vehicleObj?.delayMinutes || 0;
                        const isTram = vehicleObj?.type === 'tram';

                        // Delay badge styling
                        const badgeColor = vehicleObj ? getVehicleStatusHex(delayMin) : '#64748b';

                        const cleanSideTarget = String(sideNum).trim().replace('#', '').replace(/^0+/, '');
                        const lastSeenRec = lastSeenMap[sideNum] || lastSeenMap[cleanSideTarget] || getLocalHistoryCache()[cleanSideTarget];

                        const customMeta = vehiclePrefixMap[sideNum] || vehiclePrefixMap[cleanTarget];
                        const defaultCarrier = selectedCity === 'Ostrawa' || selectedCity === 'Ostrava' 
                          ? 'DPO Ostrava' 
                          : selectedCity === 'Rzym' || selectedCity === 'Roma' 
                            ? 'ATAC Roma' 
                            : selectedCity === 'Praha' || selectedCity === 'Praga' 
                              ? 'DPP Praha' 
                              : selectedCity === 'Wiedeń' || selectedCity === 'Wien' || selectedCity === 'Vienna' 
                                ? 'Wiener Linien'
                                : selectedCity === 'Milano'
                                  ? 'ATM Milano'
                                  : '';
                        const carrierName = customMeta?.carrier || (vehicleObj as any)?.carrier || specs.carrier || (isTram ? defaultCarrier : '');
                        const displayVehType = customMeta?.type || (vehicleObj?.type === 'tram' || isTram ? 'tram' : (vehicleObj?.type === 'trolleybus' ? 'trolleybus' : 'bus'));
                        const typeLabel = displayVehType === 'tram' ? (st('Tramwaj', 'Tram', 'Tramvaj')) : (displayVehType === 'trolleybus' ? 'Trolejbus' : (displayVehType === 'train' ? 'Pociąg' : (st('Autobus', 'Bus', 'Autobus'))));
                        const typeEmoji = displayVehType === 'tram' ? '🚋' : (displayVehType === 'trolleybus' ? '🚎' : (displayVehType === 'train' ? '🚆' : '🚌'));

                        return (
                          <div
                            key={`dash-vehs-${sideNum}-${idx}`}
                            className={`p-4 rounded-2xl border flex flex-col gap-3.5 transition-all relative group hover:shadow-md ${
                              isLightUi 
                                ? 'bg-white border-slate-250 hover:border-slate-350' 
                                : 'bg-[#121820] border-slate-800/50 hover:border-slate-700/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/15 text-indigo-400 shrink-0 flex flex-col items-center gap-0.5">
                                  <span className="text-[10px] leading-none">{typeEmoji}</span>
                                  <span className="text-xs font-black font-mono">#{sideNum}</span>
                                </div>
                                <div className="text-left flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                    {carrierName && (
                                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-500 shrink-0">
                                        {carrierName}
                                      </span>
                                    )}
                                    <button
                                      onClick={() => {
                                        if (vehicleObj) {
                                          setFollowing(true);
                                          onSelectVehicle(vehicleObj);
                                          onClose();
                                        }
                                      }}
                                      className={`text-sm font-black truncate block leading-tight cursor-pointer hover:text-indigo-500 text-left ${
                                        isLightUi ? 'text-slate-950' : 'text-slate-100'
                                      }`}
                                      disabled={!vehicleObj}
                                    >
                                      {vehicleLabel}
                                    </button>
                                    {vehicleObj ? (
                                      <button
                                        onClick={() => {
                                          setFollowing(true);
                                          onSelectVehicle(vehicleObj);
                                          onClose();
                                        }}
                                        className="text-[9px] font-extrabold px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded text-emerald-600 dark:text-emerald-400 shrink-0 select-none font-mono flex items-center gap-1 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                                        title={st('Teleportuj i śledź na mapie', 'Center and follow on map', 'Sledovat na mapě')}
                                      >
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                        <span>sygnał</span>
                                      </button>
                                    ) : (
                                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 bg-rose-500/10 border border-rose-500/20 rounded text-rose-500 dark:text-rose-400 shrink-0 select-none font-mono flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                        <span>brak sygnału</span>
                                      </span>
                                    )}
                                  </div>
                                  <span className={`text-[10px] font-bold ${isLightUi ? 'text-slate-500' : 'text-slate-400'} mt-1 flex items-center gap-1`}>
                                    <Info className="h-3 w-3 text-indigo-400" />
                                    <span>
                                      {specs.year || 2018} • {typeLabel}
                                    </span>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => toggleFavoriteVehicle(sideNum)}
                                  className={`p-1.5 rounded-lg border hover:text-red-500 transition-colors cursor-pointer ${
                                    isLightUi ? 'bg-slate-50 border-slate-200 text-slate-400' : 'bg-slate-950 border-slate-850 text-slate-500'
                                  }`}
                                  title={st('Usuń', 'Remove', 'Odebrat')}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                {vehicleObj && (
                                  <button
                                    onClick={() => {
                                      setFollowing(true);
                                      onSelectVehicle(vehicleObj);
                                      onClose();
                                    }}
                                    className="p-1.5 rounded-lg border border-indigo-500/25 text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer bg-indigo-500/5"
                                    title={st('Śledź na mapie', 'Follow on map', 'Sledovat na mapě')}
                                  >
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Live Service Status */}
                            {vehicleObj ? (
                              <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850/60'
                              }`}>
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-black font-mono shrink-0">
                                    {currentLineId}
                                  </div>
                                  <span className="truncate font-semibold text-slate-400">
                                    {directionName || (st('W trasie', 'En route', 'Na trase'))}
                                  </span>
                                </div>

                                <div 
                                  className="px-2 py-0.5 border rounded text-[10px] font-bold shrink-0"
                                  style={{
                                    color: badgeColor,
                                    borderColor: `${badgeColor}40`, // 25% opacity
                                    backgroundColor: `${badgeColor}1a` // 10% opacity
                                  }}
                                >
                                  {delayMin > 0 
                                    ? `+${delayMin} min` 
                                    : delayMin < 0 
                                      ? `${delayMin} min` 
                                      : (st('w czasie', 'on time', 'včas'))}
                                </div>
                              </div>
                            ) : (
                              <div className={`p-3 rounded-xl border flex flex-col gap-2 text-xs ${
                                isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/40 border-slate-850/60'
                              }`}>
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-slate-400 font-bold">Stan pojazdu:</span>
                                  <span className="text-rose-400 font-extrabold flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                    brak sygnału
                                  </span>
                                </div>
                                {lastSeenRec ? (
                                  <div className="space-y-1 text-[11px] pt-1.5 border-t border-slate-700/20">
                                    <div className="flex items-center justify-between">
                                      <span className="text-slate-400 font-medium">Ostatnia linia:</span>
                                      <span className="font-extrabold text-slate-200">{lastSeenRec.line || '?'} (brygada {lastSeenRec.brigade || '1'})</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="text-slate-400 font-medium">Ostatnio aktywny:</span>
                                      <span className="font-bold text-slate-300">{lastSeenRec.lastSeen || 'Brak danych'}</span>
                                    </div>
                                    {lastSeenRec.stopName && (
                                      <div className="flex items-center justify-between">
                                        <span className="text-slate-400 font-medium">Ostatnia pozycja:</span>
                                        <span className="font-bold text-indigo-400 truncate max-w-[170px]">{lastSeenRec.stopName}</span>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] font-semibold text-slate-500 text-center py-0.5">
                                    {st('Brak sygnału • Brak danych w bazie', 'No signal • No DB history', 'Bez signálu')}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

              </div>
            )}

          </div>
        </main>

      </div>

      {/* CREATE / EDIT GROUP MODAL */}
      <AnimatePresence>
        {isGroupModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={`w-full max-w-xl max-h-[85vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden text-left ${
                isLightUi ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#151c26] border-slate-800 text-slate-100'
              }`}
            >
              {/* Modal Header */}
              <div className={`p-4 border-b flex items-center justify-between shrink-0 ${
                isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}>
                <h3 className="text-base font-black flex items-center gap-2">
                  <FolderPlus className="h-5 w-5 text-emerald-500" />
                  <span>{editingGroup ? st('Edytuj grupę', 'Edit Group', 'Upravit skupinu') : st('Utwórz grupę', 'Create Group', 'Vytvořit skupinu')}</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveModalGroup}
                    className="p-1.5 rounded-lg bg-[#00a854] hover:bg-[#009148] text-white transition-colors cursor-pointer"
                    title={st('Zapisz', 'Save', 'Uložit')}
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                  </button>
                  <button
                    onClick={() => setIsGroupModalOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-slate-700/20 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    title={st('Zamknij', 'Close', 'Zavřít')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 md:p-5 flex flex-col gap-4 custom-scrollbar">
                {/* Group Name Field */}
                <div className="flex flex-col gap-1.5">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${isLightUi ? 'text-slate-500' : 'text-slate-400'}`}>
                    {st('Nazwa grupy', 'Group name', 'Název skupiny')}
                  </span>
                  <input
                    type="text"
                    value={modalGroupName}
                    onChange={(e) => setModalGroupName(e.target.value)}
                    placeholder={st('np. Dojazd do pracy, Tramwaje...', 'e.g. Work commute...', 'např. Do práce...')}
                    className={`w-full text-sm font-semibold px-3.5 py-2.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all ${
                      isLightUi ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-750 text-white'
                    }`}
                  />
                </div>

                {/* Sub-Tabs: PRZYSTANKI / LINIE / POJAZDY */}
                <div className={`grid grid-cols-3 p-1 rounded-xl border gap-1 text-center font-bold text-xs ${
                  isLightUi ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}>
                  <button
                    onClick={() => setModalActiveTab('stops')}
                    className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      modalActiveTab === 'stops'
                        ? (isLightUi ? 'bg-white text-emerald-600 shadow-sm font-black' : 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 font-black')
                        : (isLightUi ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200')
                    }`}
                  >
                    <span>PRZYSTANKI</span>
                    <span className="text-[10px] font-mono opacity-80">({modalStops.length})</span>
                  </button>
                  <button
                    onClick={() => setModalActiveTab('lines')}
                    className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      modalActiveTab === 'lines'
                        ? (isLightUi ? 'bg-white text-emerald-600 shadow-sm font-black' : 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 font-black')
                        : (isLightUi ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200')
                    }`}
                  >
                    <span>LINIE</span>
                    <span className="text-[10px] font-mono opacity-80">({modalLines.length})</span>
                  </button>
                  <button
                    onClick={() => setModalActiveTab('vehicles')}
                    className={`py-2 px-1 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                      modalActiveTab === 'vehicles'
                        ? (isLightUi ? 'bg-white text-emerald-600 shadow-sm font-black' : 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 font-black')
                        : (isLightUi ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200')
                    }`}
                  >
                    <span>POJAZDY</span>
                    <span className="text-[10px] font-mono opacity-80">({modalVehicles.length})</span>
                  </button>
                </div>

                {/* TAB 1: VEHICLES */}
                {modalActiveTab === 'vehicles' && (
                  <div className="flex flex-col gap-4">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Dodaj pojazd do ulubionych:
                    </span>

                    {/* Quick Search Vehicle */}
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-400">Pojazdy</span>
                      <div className="relative">
                        <input
                          type="text"
                          value={vehSearch}
                          onChange={(e) => setVehSearch(e.target.value)}
                          placeholder="Szukaj pojazdu po numerze taborowym"
                          className={`w-full text-xs px-3 py-2 rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                            isLightUi ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-750 text-white'
                          }`}
                        />
                        <Search className="h-4 w-4 absolute right-3 top-2.5 text-slate-500" />
                      </div>
                      
                      {/* Vehicle Suggestions */}
                      {vehicleSuggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border border-slate-700/40 bg-slate-900/40">
                          {vehicleSuggestions.map((sug) => (
                            <button
                              key={sug.sideNum}
                              onClick={() => {
                                if (!modalVehicles.includes(sug.sideNum)) {
                                  setModalVehicles((prev) => [...prev, sug.sideNum]);
                                }
                                saveVehiclePrefix(sug.sideNum, {
                                  type: sug.type as any || 'bus',
                                  carrier: sug.carrier || ''
                                });
                                if (!favoriteVehicles.includes(sug.sideNum)) {
                                  toggleFavoriteVehicle(sug.sideNum);
                                }
                                setVehSearch('');
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer flex items-center gap-1.5"
                            >
                              <span>+{sug.sideNum}</span>
                              {sug.line && <span className="text-[9px] px-1 bg-slate-800 rounded text-slate-300">L:{sug.line}</span>}
                              {sug.carrier && <span className="text-[9px] text-amber-400 font-sans">[{sug.carrier}]</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Add Vehicle Manually */}
                    <div className={`p-3.5 rounded-xl border flex flex-col gap-3 ${
                      isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
                    }`}>
                      <span className="text-xs font-bold text-slate-400">Dodaj pojazd ręcznie:</span>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {/* Typ Dropdown */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-slate-400">Typ:</span>
                          <select
                            value={manualVehType}
                            onChange={(e) => setManualVehType(e.target.value as any)}
                            className={`p-2 rounded-lg border text-xs font-bold ${
                              isLightUi ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                            }`}
                          >
                            <option value="tram">🚋 Tramwaj</option>
                            <option value="trolleybus">🚎 Trolejbus</option>
                            <option value="bus">🚌 Autobus</option>
                            <option value="train">🚆 Pociąg</option>
                          </select>
                        </div>

                        {/* Przewoźnik Dropdown */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-slate-400">Przewoźnik:</span>
                          <select
                            value={manualVehCarrier}
                            onChange={(e) => setManualVehCarrier(e.target.value)}
                            className={`p-2 rounded-lg border text-xs font-bold ${
                              isLightUi ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                            }`}
                          >
                            {CARRIERS_LIST.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>

                        {/* Side Number Input */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-slate-400">Nr taborowy:</span>
                          <input
                            type="text"
                            value={manualVehNumber}
                            onChange={(e) => setManualVehNumber(e.target.value)}
                            placeholder="np. 3001"
                            className={`p-2 rounded-lg border text-xs font-mono font-bold ${
                              isLightUi ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-white'
                            }`}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddManualVehicle}
                        className="self-end px-4 py-2 bg-[#00a854] hover:bg-[#009148] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                        <span>DODAJ</span>
                      </button>
                    </div>

                    {/* Currently Added Vehicles in Group */}
                    <div className="flex flex-col gap-2">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Pojazdy w grupie ({modalVehicles.length}):
                      </span>
                      {modalVehicles.length === 0 ? (
                        <div className="text-xs text-slate-500 italic p-3 text-center border border-dashed rounded-xl border-slate-700/50">
                          Brak pojazdów w tej grupie
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {modalVehicles.map((vNum) => {
                            const meta = vehiclePrefixMap[vNum];
                            const tIcon = meta?.type === 'tram' ? '🚋' : (meta?.type === 'trolleybus' ? '🚎' : (meta?.type === 'train' ? '🚆' : '🚌'));
                            const cName = meta?.carrier || 'Pojazd';

                            return (
                              <div
                                key={vNum}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                  isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-base leading-none">{tIcon}</span>
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-xs font-mono font-black text-emerald-400">#{vNum}</span>
                                    <span className="text-[9px] font-bold text-slate-400 truncate">[{cName}]</span>
                                  </div>
                                </div>
                                <button
                                  onClick={() => setModalVehicles((prev) => prev.filter((x) => x !== vNum))}
                                  className="p-1 rounded hover:bg-red-500/10 text-slate-400 hover:text-red-400 transition-colors"
                                  title="Usuń z grupy"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: STOPS */}
                {modalActiveTab === 'stops' && (
                  <div className="flex flex-col gap-3">
                    <div className="relative">
                      <input
                        type="text"
                        value={modalStopSearch}
                        onChange={(e) => setModalStopSearch(e.target.value)}
                        placeholder="Szukaj przystanku po nazwie lub kodzie..."
                        className={`w-full text-xs px-3 py-2 rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                          isLightUi ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-750 text-white'
                        }`}
                      />
                      <Search className="h-4 w-4 absolute right-3 top-2.5 text-slate-500" />
                    </div>

                    <div className="flex flex-col gap-2 max-h-48 overflow-y-auto custom-scrollbar">
                      {Object.values(stopsList)
                        .filter((s: any) => {
                          if (!modalStopSearch.trim()) return favorites.includes(s.id);
                          const q = modalStopSearch.toLowerCase();
                          return s.name?.toLowerCase().includes(q) || s.stopCode?.includes(q) || s.id?.includes(q);
                        })
                        .slice(0, 15)
                        .map((stop: any) => {
                          const isIn = modalStops.includes(stop.id);
                          return (
                            <button
                              key={stop.id}
                              onClick={() => {
                                if (isIn) setModalStops((prev) => prev.filter((id) => id !== stop.id));
                                else setModalStops((prev) => [...prev, stop.id]);
                              }}
                              className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isIn
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-bold'
                                  : (isLightUi ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-900/50 border-slate-800 text-slate-300')
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <span className="text-xs truncate">{stop.name}</span>
                                {stop.stopCode && (
                                  <span className="text-[10px] font-mono px-1 bg-slate-800 rounded text-slate-400">
                                    {stop.stopCode}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-black shrink-0">{isIn ? '✓' : '+'}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* TAB 3: LINES */}
                {modalActiveTab === 'lines' && (
                  <div className="flex flex-col gap-3">
                    <div className="relative">
                      <input
                        type="text"
                        value={modalLineSearch}
                        onChange={(e) => setModalLineSearch(e.target.value)}
                        placeholder="Szukaj linii..."
                        className={`w-full text-xs px-3 py-2 rounded-xl border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                          isLightUi ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-750 text-white'
                        }`}
                      />
                      <Search className="h-4 w-4 absolute right-3 top-2.5 text-slate-500" />
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto custom-scrollbar p-1">
                      {Object.keys(linesList)
                        .filter((l) => {
                          if (!modalLineSearch.trim()) return favoriteLines.includes(l);
                          return l.toLowerCase().includes(modalLineSearch.toLowerCase());
                        })
                        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                        .slice(0, 40)
                        .map((lineId) => {
                          const isIn = modalLines.includes(lineId);
                          return (
                            <button
                              key={lineId}
                              onClick={() => {
                                if (isIn) setModalLines((prev) => prev.filter((id) => id !== lineId));
                                else setModalLines((prev) => [...prev, lineId]);
                              }}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${
                                isIn
                                  ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                                  : (isLightUi ? 'bg-slate-100 border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-800 text-slate-300')
                              }`}
                            >
                              {lineId} {isIn ? '✓' : ''}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className={`p-4 border-t flex items-center justify-end gap-2 shrink-0 ${
                isLightUi ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}>
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isLightUi ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  ANULUJ
                </button>
                <button
                  type="button"
                  onClick={handleSaveModalGroup}
                  className="px-5 py-2 rounded-xl text-xs font-black bg-[#00a854] hover:bg-[#009148] text-white transition-colors cursor-pointer shadow-sm flex items-center gap-1.5"
                >
                  <Check className="h-4 w-4 stroke-[3]" />
                  <span>ZAPISZ</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
