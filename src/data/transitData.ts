/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { getPragueVehicleSpecs } from './pragueTransitData';
import { getRomeVehicleSpecs } from './romeTransitData';
import { getOstravaVehicleSpecs } from './ostravaTransitData';
import { getViennaVehicleSpecs } from './viennaTransitData';

export interface TransitStop {
  id: string;
  rawId?: string;
  dbStopId?: string;
  name: string;
  lat: number;
  lng: number;
  stopCode?: string;
  type?: string;
  onDemand?: boolean;
  stopDirection?: number;
  zone?: string;
  zoneId?: string;
  companyId?: number;
  cityName?: string;
  carrier?: string;
  passingLines?: string[];
  secondaryIds?: string[];
  aliasIds?: string[];
  isMergedAlias?: boolean;
  primaryStopId?: string;
}

export interface TransitLine {
  id: string;
  name: string;
  type: 'tram' | 'bus' | 'metro' | 'train';
  color: string;
  origin: string;
  destination: string;
  stops: string[]; // references stop IDs
  path: [number, number][]; // list of coordinate pairs
  tripStops?: Record<string, string[]>;
  tripHeadsigns?: Record<string, string>;
  variants?: any[];
  isSimulated?: boolean;
}


export interface Vehicle {
  id: string;
  lineId: string;
  type: 'tram' | 'bus' | 'metro' | 'train';
  model: string;
  sideNumber: string;
  speed: number;
  delayMinutes: number;
  direction: string;
  bearing?: number;
  lat: number;
  lng: number;
  carrier?: string;
  operator?: string;
  statusState?: 'przed_czasem' | 'punktualny' | 'opozniony' | 'przerwa' | 'brak_linii';
  wheelchairRamp?: boolean;
  airConditioning?: boolean;
  transportBicycles?: boolean;
  occupancy?: number;
  dataGenerated?: string;
  line?: string;
  vehicleType?: string;
  vehicleCode?: string;
  companyCode?: string;
  organizerCode?: string;
  vehicleKey?: string;
  pathIndex: number;
  movingForward: boolean;
  brigade?: string;
  tripId?: string | number;
  routeId?: string | number;
  isNoCourse?: boolean;
  regionId?: string;
  regionName?: string;
  companyId?: number;
  cityName?: string;
  isOffline?: boolean;
  customColor?: string;
  isDummy?: boolean;
  isSimulated?: boolean;
  isNoGps?: boolean;
  // Barcelona stage 1: 'gps' = reported position, 'estimated' = interpolated
  // from TripUpdates predictions (AMB buses). Never present estimated as GPS.
  sourceQuality?: 'gps' | 'estimated';
  estimated?: boolean;
  source?: string;
  isGpsOffline?: boolean;
  vehicleEmoji?: string;
}

export const FRIENDLY_STOPS_MAP: Record<string, TransitStop> = {};
export const STOPS: Record<string, TransitStop> = {};
export const LINES: Record<string, TransitLine> = {};


export function updateVehiclePositions(vehicles: Vehicle[]): Vehicle[] {
  return vehicles.map(vehicle => {
    const line = LINES[vehicle.lineId];
    if (!line) return vehicle;

    const path = line.path;
    let nextIndex = vehicle.pathIndex;
    let nextMoving = vehicle.movingForward;

    if (nextMoving) {
      if (nextIndex < path.length - 1) {
        nextIndex++;
      } else {
        nextMoving = false;
        nextIndex--;
      }
    } else {
      if (nextIndex > 0) {
        nextIndex--;
      } else {
        nextMoving = true;
        nextIndex++;
      }
    }

    const currentCoords = path[vehicle.pathIndex] || [vehicle.lat, vehicle.lng];
    const targetCoords = path[nextIndex] || currentCoords;

    const newLat = currentCoords[0] + (targetCoords[0] - currentCoords[0]) * 0.2;
    const newLng = currentCoords[1] + (targetCoords[1] - currentCoords[1]) * 0.2;

    const dy = targetCoords[0] - currentCoords[0];
    const dx = targetCoords[1] - currentCoords[1];
    let bearing = Math.round((Math.atan2(dx, dy) * 180) / Math.PI);
    if (bearing < 0) bearing += 360;

    return {
      ...vehicle,
      lat: newLat,
      lng: newLng,
      pathIndex: nextIndex,
      movingForward: nextMoving,
      bearing: (dx !== 0 || dy !== 0) ? bearing : vehicle.bearing,
      direction: nextMoving ? line.destination : line.origin,
    };
  });
}

export interface VehicleInfoEmojis {
  ac: string;
  lowFloor: string;
  usb: string;
  ticketMachine: string;
  voice: string;
  bike: string;
  aed: string;
  monitoring: string;
  kneeling: string;
  ramp: string;
  headerNumber?: string;
  vehicleType?: string;
  brand?: string;
  model?: string;
  year?: string;
  carrier?: string;
  floor?: string;
}

export const DEFAULT_VEHICLE_INFO_EMOJIS: VehicleInfoEmojis = {
  ac: '❄️',
  lowFloor: '♿',
  usb: '🔌',
  ticketMachine: '🎫',
  voice: '🔊',
  bike: '🚲',
  aed: '🚑',
  monitoring: '📹',
  kneeling: '🧎',
  ramp: '♿',
  headerNumber: '🔢',
  vehicleType: '🚌',
  brand: '🏭',
  model: '🚍',
  year: '📅',
  carrier: '🏢',
  floor: '♿',
};

export interface VehicleSpecs {
  sideNumber: string;
  type: 'tram' | 'bus' | 'train' | 'metro' | string;
  brand: string;
  model: string;
  year: number;
  hasAc: boolean;
  hasLowFloor: boolean;
  status: string;
  photo?: string;
  photos?: Array<{ url: string; copyright?: string }>;
  url?: string;
  carrier?: string;
  transportationType?: string;
  vehicleCharacteristics?: string;
  bidirectional?: boolean;
  historicVehicle?: boolean;
  length?: number;
  seats?: number;
  standingPlaces?: number;
  monitoring?: boolean;
  internalMonitor?: boolean;
  floorHeight?: string;
  kneelingMechanism?: boolean;
  wheelchairsRamp?: boolean;
  usb?: boolean;
  voiceAnnouncements?: boolean;
  aed?: boolean;
  bikeHolders?: number;
  ticketMachine?: boolean;
  patron?: string;
  passengersDoors?: number;
  driveType?: string;
  trivia?: string;
  description?: string;
  externalDatabaseUrl?: string;
  externalDatabaseName?: string;
}

export const VEHICLE_SPECS_DATABASE: VehicleSpecs[] = [];

export let dynamicVehicleSpecssMap = new Map<string, VehicleSpecs>();

export function setGlobalVehicleSpecss(vehicles: VehicleSpecs[]) {
  dynamicVehicleSpecssMap.clear();
  vehicles.forEach(v => {
    if (v && v.sideNumber) {
      dynamicVehicleSpecssMap.set(v.sideNumber, v);
    }
  });
}

export function registerCustomVehicles(customVehicles: Record<string, any> | any[]) {
  if (!customVehicles) return;
  const list = Array.isArray(customVehicles) ? customVehicles : Object.values(customVehicles);
  list.forEach(v => {
    if (!v) return;
    const sNum = String(v.sideNumber || v.targetId || v.key || '').trim();
    if (!sNum) return;
    const item: VehicleSpecs = {
      sideNumber: sNum,
      type: v.type || v.vehicleType || 'bus',
      brand: v.brand || '',
      model: v.model || '',
      year: v.year || 2022,
      carrier: v.carrier || '',
      hasAc: v.hasAc !== undefined ? Boolean(v.hasAc) : true,
      hasLowFloor: v.hasLowFloor !== undefined ? Boolean(v.hasLowFloor) : true,
      trivia: v.trivia || '',
      status: v.status || 'Aktywny',
      photo: v.photoUrl || (v.photos && v.photos[0]?.url) || '',
      photos: v.photos || (v.photoUrl ? [{ url: v.photoUrl, copyright: v.photoCopyright || '' }] : [])
    };
    dynamicVehicleSpecssMap.set(sNum, item);
  });
}

export function getVehicleSpecs(sideNumber: string, vehicleContext?: any): VehicleSpecs {
  let ctxCarrier = '';
  let ctxOperator = '';
  let ctxCompany = '';
  let ctxOrganizer = '';
  let ctxType = '';
  let ctxCity = '';
  let ctxModel = '';
  let ctxBrand = '';

  if (typeof vehicleContext === 'string') {
    ctxCarrier = vehicleContext;
    ctxOperator = vehicleContext;
  } else if (vehicleContext && typeof vehicleContext === 'object') {
    ctxCarrier = String(vehicleContext.carrier || vehicleContext.przewoznik || vehicleContext.companyName || vehicleContext.carrierName || '').trim();
    ctxOperator = String(vehicleContext.operator || vehicleContext.operatorName || vehicleContext.operatorId || '').trim();
    ctxCompany = String(vehicleContext.companyCode || vehicleContext.companyId || vehicleContext.company || vehicleContext.company_code || '').trim();
    ctxOrganizer = String(vehicleContext.organizerCode || vehicleContext.organizerId || vehicleContext.organizer || vehicleContext.organizer_code || '').trim();
    ctxType = String(vehicleContext.type || vehicleContext.vehicleType || '').trim().toLowerCase();
    ctxCity = String(vehicleContext.city || vehicleContext.cityName || '').trim().toLowerCase();
    ctxModel = String(vehicleContext.model || vehicleContext.vehicleModel || '').trim();
    ctxBrand = String(vehicleContext.brand || vehicleContext.vehicleBrand || vehicleContext.make || '').trim();
  }

  const allContextStr = (ctxCarrier + ' ' + ctxOperator + ' ' + ctxCompany + ' ' + ctxOrganizer + ' ' + ctxCity).toLowerCase();

  // Check if Prague / PID
  const isPrague = allContextStr.includes('praha') || 
    allContextStr.includes('praga') || 
    allContextStr.includes('pid') || 
    allContextStr.includes('dopravní podnik hl. m. prahy') ||
    allContextStr.includes('dpp') ||
    (vehicleContext && typeof vehicleContext === 'object' && ((vehicleContext.cityName === 'Praha' || vehicleContext.regionId === 'prague' || vehicleContext.companyCode === 'PID' || String(vehicleContext.id || '').startsWith('PRG_'))));

  if (isPrague) {
    return getPragueVehicleSpecs(sideNumber, vehicleContext);
  }

  // Check if Rome / ATAC
  const isRome = allContextStr.includes('roma') ||
    allContextStr.includes('rzym') ||
    allContextStr.includes('atac') ||
    allContextStr.includes('roma mobilità') ||
    allContextStr.includes('roma tpl') ||
    (vehicleContext && typeof vehicleContext === 'object' && ((vehicleContext.cityName === 'Roma' || vehicleContext.regionId === 'rome' || vehicleContext.companyCode === 'ATAC' || String(vehicleContext.id || '').startsWith('RM_'))));

  if (isRome) {
    return getRomeVehicleSpecs(sideNumber, vehicleContext);
  }

  // Check if Ostrava / DPO
  const isOstrava = allContextStr.includes('ostrava') ||
    allContextStr.includes('ostrawa') ||
    allContextStr.includes('dpo') ||
    allContextStr.includes('dopravní podnik ostrava') ||
    allContextStr.includes('odis') ||
    (vehicleContext && typeof vehicleContext === 'object' && ((vehicleContext.cityName === 'Ostrawa' || vehicleContext.cityName === 'Ostrava' || vehicleContext.regionId === 'ostrava' || vehicleContext.companyCode === 'DPO' || String(vehicleContext.id || '').startsWith('OST_') || String(vehicleContext.id || '').startsWith('OSTRAVA_'))));

  if (isOstrava) {
    return getOstravaVehicleSpecs(sideNumber, vehicleContext);
  }

  // Check if Vienna / Wiener Linien
  const isVienna = allContextStr.includes('wien') ||
    allContextStr.includes('wiedeń') ||
    allContextStr.includes('wieden') ||
    allContextStr.includes('vienna') ||
    allContextStr.includes('wiener linien') ||
    allContextStr.includes('vor') ||
    (vehicleContext && typeof vehicleContext === 'object' && ((vehicleContext.cityName === 'Wiedeń' || vehicleContext.cityName === 'Wien' || vehicleContext.regionId === 'vienna' || vehicleContext.companyCode === 'WL' || String(vehicleContext.id || '').startsWith('WIEN_') || String(vehicleContext.id || '').startsWith('VIENNA_'))));

  if (isVienna) {
    return getViennaVehicleSpecs(sideNumber, vehicleContext);
  }

  // Check if Milan / ATM
  const isMilan = allContextStr.includes('milano') ||
    allContextStr.includes('mediolan') ||
    allContextStr.includes('atm') ||
    (vehicleContext && typeof vehicleContext === 'object' && ((vehicleContext.cityName === 'Milano' || vehicleContext.regionId === 'milano' || vehicleContext.companyCode === 'ATM' || String(vehicleContext.id || '').startsWith('MIL_'))));

  if (isMilan) {
    const isMetro = ctxType === 'metro' || ctxType === 'train' || ctxCarrier.includes('Metro');
    const isTram = ctxType === 'tram';
    return {
      sideNumber,
      type: isMetro ? 'metro' : isTram ? 'tram' : 'bus',
      brand: ctxBrand || (isMetro ? 'AnsaldoBreda / Hitachi' : isTram ? 'Bombardier / Sirio' : 'Solaris'),
      model: ctxModel || (isMetro ? 'Meneghino / Leonardo' : isTram ? 'Sirio 7100' : 'Urbino 12 Electric'),
      year: (vehicleContext && vehicleContext.year) || 2020,
      carrier: 'ATM Milano',
      hasAc: true,
      hasLowFloor: true,
      status: 'online',
      transportationType: isMetro ? 'Metro' : isTram ? 'Tramwaj' : 'Autobus'
    };
  }

  const isTram = ctxType === 'tram';
  const isTrain = ctxType === 'train' || ctxType === 'metro';
  return {
    sideNumber,
    type: isTram ? 'tram' : isTrain ? 'train' : 'bus',
    brand: ctxBrand || 'Transport Publiczny',
    model: ctxModel || '',
    year: (vehicleContext && vehicleContext.year) || 2022,
    hasAc: true,
    hasLowFloor: true,
    status: 'online',
    carrier: ctxCarrier || 'Operator Miejski',
    transportationType: isTram ? 'Tramwaj' : isTrain ? 'Pociąg / Metro' : 'Autobus'
  };
}

export function formatVehicleBrandModel(brand?: string, model?: string): string {
  const b = (brand || '').trim();
  const m = (model || '').trim();
  if (!b || b === 'N/A') return m || 'N/A';
  if (!m || m === 'N/A') return b;
  const bLower = b.toLowerCase();
  const mLower = m.toLowerCase();
  if (mLower.startsWith(bLower)) return m;
  const knownBrands = ['solaris', 'man', 'mercedes', 'mercedes-benz', 'skoda', 'škoda', 'iveco', 'volvo', 'scania', 'sor', 'alstom', 'hitachi', 'ansaldobreda', 'bombardier'];
  if (knownBrands.some(kb => mLower.startsWith(kb))) return m;
  return `${b} ${m}`;
}

export function formatShortOperator(name?: string): string {
  if (!name) return 'Operator Miejski';
  return name.trim();
}

export function formatLineName(lineId: string): string {
  if (!lineId) return '';
  return String(lineId).trim().replace(/#/g, '');
}

export function normalizeLineId(id: string): string {
  if (!id) return '';
  return String(id).trim().toUpperCase().replace(/#/g, '');
}

export function compareLineId(id1: any, id2: any): boolean {
  if (id1 == null || id2 == null) return false;
  const s1 = String(id1).trim();
  const s2 = String(id2).trim();
  if (!s1 || !s2) return false;
  if (s1 === s2 || s1.toLowerCase() === s2.toLowerCase()) return true;
  const n1 = normalizeLineId(s1);
  const n2 = normalizeLineId(s2);
  if (n1 && n2 && n1 === n2) return true;
  return false;
}

export function shouldDisplayStopCode(code: string | undefined): boolean {
  if (!code) return false;
  return code.trim().length > 0;
}

export function getLinesForStop(stopId: string, stopName?: string): string[] {
  if (!stopId) return [];

  const matchedLines: string[] = [];
  const targetId = String(stopId).trim();

  for (const lineId of Object.keys(LINES)) {
    const line = LINES[lineId];
    if (!line) continue;
    if (line.stops && line.stops.some((s: any) => {
      const id = (s && typeof s === 'object') ? (s.id || s.stopId || s.rawId) : s;
      return id && String(id) === targetId;
    })) {
      matchedLines.push(lineId);
    } else if (line.tripStops) {
      for (const tripStopIds of Object.values(line.tripStops)) {
        if (tripStopIds && tripStopIds.some((s: any) => {
          const id = (s && typeof s === 'object') ? (s.id || s.stopId || s.rawId) : s;
          return id && String(id) === targetId;
        })) {
          matchedLines.push(lineId);
          break;
        }
      }
    }
  }

  return matchedLines;
}

export function applyTransitColors(customTramColor?: string, customBusColor?: string, customNightColor?: string, customSeasonalColor?: string) {
  const selectedCity = typeof window !== 'undefined' ? localStorage.getItem('selectedCity') : null;
  const isRomeCity = selectedCity === 'Roma';
  const isPragueCity = selectedCity === 'Praha';

  Object.keys(LINES).forEach(key => {
    const line = LINES[key];
    const clean = String(line.name || key).trim().toUpperCase();

    if (isRomeCity) {
      if (clean === 'MA' || clean === 'A') {
        line.color = '#ea580c'; // Metro A Orange-Red
      } else if (clean === 'MB' || clean === 'B' || clean === 'MB1' || clean === 'B1') {
        line.color = '#1d4ed8'; // Metro B Blue
      } else if (clean === 'MC' || clean === 'C') {
        line.color = '#15803d'; // Metro C Green
      } else if (['2', '3', '5', '8', '14', '19'].includes(clean) || line.type === 'tram') {
        line.color = '#16a34a'; // Tram Green
      } else if (clean === '74' || clean === '90') {
        line.color = '#0f766e'; // Filobus Teal
      } else {
        line.color = '#b91c1c'; // Bus Red
      }
      return;
    }

    if (isPragueCity) {
      if (clean === 'A') {
        line.color = '#15803d'; // Metro A Green
      } else if (clean === 'B') {
        line.color = '#eab308'; // Metro B Yellow
      } else if (clean === 'C') {
        line.color = '#b91c1c'; // Metro C Red
      } else if (/^\d+$/.test(clean) && parseInt(clean, 10) < 100) {
        line.color = '#ef4444'; // Tram Red
      } else {
        line.color = '#3b82f6'; // Bus Blue
      }
      return;
    }

    if (line.type === 'tram') {
      line.color = customTramColor || '#ef4444';
    } else if (line.type === 'bus') {
      line.color = customBusColor || '#3b82f6';
    } else if (line.type === 'metro' || line.type === 'train') {
      line.color = '#8b5cf6';
    }
  });
}

export function updateGlobalLines(newLines: Record<string, TransitLine>, clearAll: boolean = false) {
  if (clearAll) {
    Object.keys(LINES).forEach(key => {
      delete LINES[key];
    });
  }

  Object.keys(newLines).forEach(key => {
    const existing = LINES[key];
    const incoming = newLines[key];
    if (existing && incoming) {
      LINES[key] = {
        ...existing,
        ...incoming,
        path: (incoming.path && incoming.path.length > 0) ? incoming.path : (existing.path || []),
        stops: (incoming.stops && incoming.stops.length > 0) ? incoming.stops : (existing.stops || []),
        tripStops: (incoming.tripStops && Object.keys(incoming.tripStops).length > 0) ? incoming.tripStops : (existing.tripStops || {}),
        tripHeadsigns: (incoming.tripHeadsigns && Object.keys(incoming.tripHeadsigns).length > 0) ? incoming.tripHeadsigns : (existing.tripHeadsigns || {})
      };
    } else {
      LINES[key] = incoming;
    }
  });

  applyTransitColors();
}

export function generateSimulationVehicles(): Vehicle[] {
  return [];
}

export function isSeasonalLine(lineId: string): boolean {
  return false;
}

export function getLineTypeTag(lineId: string): { isSeasonal: boolean; isNight: boolean; tagLabel?: string } {
  if (!lineId) return { isSeasonal: false, isNight: false };
  const id = String(lineId).trim().toUpperCase();
  const isNight = id.startsWith('N') || (id.length === 3 && id.startsWith('9'));
  return { isSeasonal: false, isNight };
}
